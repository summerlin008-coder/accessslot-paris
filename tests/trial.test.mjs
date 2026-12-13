import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, record, stop, beginNext, classify, validate, demonstrated, issueDraft, activeClock, allowedToShare } from '../public/trial/study.mjs';
import { aggregate, fingerprint } from '../scripts/trial-report.mjs';

const fresh=(id='aa0123456789abcd')=>createRun('fr',false,id);
function full(id){
 const r=fresh(id);
 record(r,'eleven',true,14);
 beginNext(r);
 record(r,'local',true,21);
 beginNext(r);
 record(r,'unknown',true,11);
 return r;
}

test('The three answers require both interaction and understanding',()=>{
 const r=full();
 assert.ok(validate(r));
 assert.deepEqual(r.tasks.map(demonstrated),[true,true,true]);
 assert.equal(r.mode,'practice');
 const wrong=structuredClone(r);
 wrong.tasks[1].answer='reserved';
 wrong.tasks[2].observed=false;
 assert.ok(validate(wrong));
 assert.deepEqual(wrong.tasks.map(demonstrated),[true,false,false]);
 assert.throws(()=>record(r,'unknown',true,1));
});
test('Skipping and early exit preserve partial results without inventing completion',()=>{
 const r=fresh();
 record(r,null,false,3);beginNext(r);
 stop(r,true,9);
 assert.ok(validate(r));
 assert.equal(r.status,'stopped');
 assert.deepEqual(r.tasks.map(t=>t.status),['skipped','stopped','unseen']);
 assert.deepEqual(r.tasks.map(t=>t.seconds),[3,9,null]);
 assert.throws(()=>beginNext(r));
 assert.ok(!validate(fresh()));
 const allSkipped=fresh();
 for(let i=0;i<3;i++){if(i)beginNext(allSkipped);record(allSkipped,null,false,1);}
 assert.ok(validate(allSkipped));
 assert.ok(allSkipped.tasks.every(t=>!demonstrated(t)));
});
test('Input values outside the small trial schema cannot be exported',()=>{
 for(const fn of [
  r=>r.email='any',r=>r.tasks[0].observed='yes',r=>r.tasks[2].answer='local',
  r=>r.tasks[0].seconds=-5,r=>r.tasks[1].seconds=1.5,r=>r.tasks[1].note='x',
  r=>r.status='stopped',r=>r.mode='human',r=>r.run='identifier',
  r=>r.tasks[0].seconds=null,r=>r.tasks.reverse(),r=>r.tasks.pop(),
  r=>r.locale='es',r=>r.tasks[2].status='unseen',r=>r.tasks[1].status='skipped'
 ]){const r=full();fn(r);assert.equal(validate(r),false);assert.throws(()=>issueDraft(r));}
 assert.throws(()=>record(fresh(),'arbitrary',true,3));
 assert.throws(()=>createRun('zh',false));
});
test('The timer counts visible seconds only and caps extreme values',()=>{
 let now=200;
 const c=activeClock(()=>now);
 c.start();now+=2025;c.pause();now+=300000;c.pause();
 assert.equal(c.seconds(),2);
 c.resume();c.resume();now+=3300;
 assert.equal(c.seconds(),5);
 c.start();now+=8e7;
 assert.equal(c.seconds(),3600);
});
test('Practice and webdriver results cannot enter a public issue',()=>{
 const r=full();assert.throws(()=>issueDraft(r));
 const bot=createRun('en',true,'bf0123456789abcd');
 stop(bot,false,1);classify(bot,true);
 assert.equal(bot.mode,'automation');assert.throws(()=>issueDraft(bot));
 classify(r,true);assert.equal(r.mode,'self-report');
 const draft=new URL(issueDraft(r));
 assert.equal(draft.origin,'https://github.com');
 assert.equal(draft.pathname,'/summerlin008-coder/accessslot-paris/issues/new');
 assert.ok(draft.searchParams.get('body').includes(JSON.stringify(r)));
 assert.ok(!/token|visitor|@|file:|\.ics/.test(draft.searchParams.get('body')));
 classify(r,false);assert.throws(()=>issueDraft(r));
});
test('Zero corroborated observations means zero human evidence',()=>{
 const x=full();classify(x,true);
 const report=aggregate([full('dd0123456789abcd'),x,x]);
 assert.equal(report.duplicates,1);
 assert.equal(report.unverified,1);
 assert.equal(report.practice,1);
 assert.equal(report.observedRuns,0);
 assert.equal(report.tasks[0].medianSeconds,null);
 assert.deepEqual(aggregate([]).tasks.map(t=>t.demonstrated),[0,0,0]);
});
test('Witness list is scoped to exact self-reported rows and excludes conflicting runs',()=>{
 const x=full(),practice=full('bb0123456789abcd');
 const bot=full('cc0123456789abcd');bot.mode='automation';
 classify(x,true);
 const verified=new Set([fingerprint(x),fingerprint(bot),fingerprint(practice)]);
 const conflict=structuredClone(x);conflict.tasks[1].seconds=270;
 const r=aggregate([x,practice,bot],verified);
 assert.equal(r.observedRuns,1);assert.equal(r.automation,1);
 assert.deepEqual(r.tasks.map(t=>t.medianSeconds),[14,21,11]);
 const mismatched=aggregate([x,conflict],verified);
 assert.equal(mismatched.observedRuns,0);assert.equal(mismatched.conflicts,1);
 assert.equal(aggregate([conflict],verified).unverified,1);
 assert.throws(()=>aggregate([{...x,ip:'x'}],verified));
});
test('Reporting retains skipped, interrupted and unseen tasks in separate counts',()=>{
 const r=fresh();
 record(r,null,true,7);beginNext(r);stop(r,true,11);classify(r,true);
 const result=aggregate([r],new Set([fingerprint(r)]));
 assert.equal(result.observedRuns,1);assert.equal(result.finished,0);
 assert.equal(result.tasks[0].skipped,1);assert.equal(result.tasks[1].stopped,1);
 assert.equal(result.tasks[2].unseen,1);assert.equal(result.tasks[2].started,0);
 assert.equal(result.tasks[0].demonstrated,0);
});

test('A draft needs a self-report, an expanded warning and explicit consent',()=>{
 const r=full();
 assert.equal(allowedToShare(r,true,true),false);
 classify(r,true);
 for(const [consent,open] of [[null,true],[false,true],[true,false],['true',true]]){
  assert.equal(allowedToShare(r,consent,open),false);
 }
 assert.equal(allowedToShare(r,true,true),true);
 r.tasks[0].name='unwanted field';
 assert.equal(allowedToShare(r,true,true),false);
});
test('A corrupted result is excluded even when a digest matches other data',()=>{
 const r=full();classify(r,true);
 const verified=new Set([fingerprint(r)]);
 const f=structuredClone(r);f.tasks[0].observed=false;
 assert.equal(aggregate([f],verified).observedRuns,0);
 assert.deepEqual(aggregate([r,r],verified).tasks.map(t=>t.correct),[1,1,1]);
 assert.equal(fingerprint(r),fingerprint(Object.fromEntries(Object.entries(r).reverse())));
});
