import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, DEFAULTS, evaluate } from '../public/engine/schedule.js';
import { MAX_BUSY, analyzePlan, evaluatePlan } from '../public/engine/planning.js';

const now = Date.parse('2026-12-13T15:00:00Z');
const [early, late, cabin, music, workshop] = CATALOG.sessions;
const block = (start,end) => ({start,end});
const first = block('18:15','19:15');
const second = block('21:05','22:00');
const options = { now };
const prefs = { ...DEFAULTS, busy:[first, second] };
const review = (s,busy,props={}) => evaluatePlan(s,{...DEFAULTS,busy,...props},now);

test('legacy single commitment preserves the original decision and reasons for all sessions',()=>{
  for(const s of CATALOG.sessions){
    const { conflicts,...legacy } = evaluatePlan(s,DEFAULTS,now);
    assert.deepEqual(legacy,evaluate(s,DEFAULTS,now));
    assert.deepEqual(review(s,[first]),{...legacy,conflicts});
  }
  assert.deepEqual(analyzePlan(DEFAULTS,options).fits,[late]);
});
test('no busy intervals removes only the time constraint',()=>{
  assert.deepEqual(review(late,[]),{eligible:true,overlapMinutes:0,gapMinutes:null,reasons:[],conflicts:[]});
  assert.deepEqual(analyzePlan({...prefs,busy:[]},options).fits,[early,late,music]);
  assert.equal(review(workshop,[]).eligible,false);
  assert.equal(review(cabin,[]).eligible,false);
  assert.equal(review(late,[],{childAge:8}).eligible,false);
  assert.equal(review(music,[],{signLanguage:true}).eligible,false);
});
test('overlap is measured once across nested and duplicate intervals, with original indexes',()=>{
  const blocks=[block('20:10','20:40'),block('19:00','20:15'),block('20:10','20:40'),block('21:01','23:00')];
  const result=review(late,blocks);
  assert.equal(result.overlapMinutes,40);
  assert.equal(result.gapMinutes,0);
  assert.deepEqual(result.conflicts.map(c=>[c.index,c.code,c.overlapMinutes,c.gapMinutes]),[
    [0,'overlap',30,0],[1,'overlap',15,0],[2,'overlap',30,0],[3,'buffer',0,16]
  ]);
  assert.deepEqual(analyzePlan({...prefs,busy:blocks},options).changes.filter(c=>c.session===late),[]);
});
test('closest gap considers commitments before and after a session',()=>{
  const result=review(late,prefs.busy);
  assert.equal(result.gapMinutes,20);
  assert.deepEqual(result.conflicts,[{index:1,code:'buffer',overlapMinutes:0,gapMinutes:20}]);
  assert.ok(review(late,[block('00:00','19:30'),block('21:15','24:00')]).eligible);
  assert.ok(review(late,[block('19:59','20:00'),block('20:45','24:00')],{bufferMinutes:0}).eligible);
  assert.equal(review(late,[block('00:00','24:00')]).overlapMinutes,45);
});
test('minimal boundary options are sorted, recertified and never mutate a preference',()=>{
  const original = structuredClone(prefs);
  const {fits,changes}=analyzePlan(prefs,options);
  assert.deepEqual(fits,[]);
  assert.deepEqual(changes.map(c=>[c.session.id,c.index,c.edge,c.from,c.to,c.minutes,c.reason]),[
    [late.id,1,'start','21:05','21:15',10,'buffer'],
    [music.id,0,'end','19:15','19:00',15,'buffer']
  ]);
  for (const c of changes) {
    assert.equal(c.before.eligible,false);assert.ok(c.after.eligible);
    assert.deepEqual(c.after,review(c.session,c.busy));
    assert.ok(c.busy[c.index].start<c.busy[c.index].end);
    assert.deepEqual(c.busy.filter((_,i)=>i!==c.index),prefs.busy.filter((_,i)=>i!==c.index));
    assert.ok(c.after.gapMinutes>=prefs.bufferMinutes);
  }
  changes[0].busy[0].start='09:00';
  assert.deepEqual(prefs,original);
});
test('children, access, required reservations, stale city records and current time override convenience',()=>{
  for(const condition of [{childAge:8},{allowReservation:false}]){
    assert.deepEqual(analyzePlan({...prefs,...condition},options).changes.map(c=>c.session),[music]);
  }
  assert.equal(analyzePlan({...prefs,signLanguage:true},options).changes.length,0);
  const blocked=analyzePlan(prefs,{now,blockedEventIds:[late.eventId]});
  assert.deepEqual(blocked.changes.map(c=>c.session),[music]);
  assert.equal(analyzePlan(prefs,{now:Date.parse(late.startUtc)}).changes.length,0);
  assert.equal(analyzePlan(prefs,{now,maxMinutes:9}).changes.length,0);
  assert.equal(analyzePlan(prefs,{now,maxMinutes:10}).changes.length,1);
  assert.equal(analyzePlan({...prefs,busy:[]},{now,blockedEventIds:[late.eventId]}).fits.includes(late),false);
});
test('a locked calendar item can block a session but cannot be edited by a suggestion',()=>{
  const busy=[first,{...second,locked:true}];
  const {fits,changes}=analyzePlan({...prefs,busy},options);
  assert.equal(fits.length,0);
  assert.deepEqual(changes.map(c=>[c.session,c.minutes]),[[music,15]]);
  assert.equal(changes[0].busy[1].locked,true);
  assert.deepEqual(analyzePlan({...prefs,busy:busy.map(b=>({...b,locked:true}))},options).changes,[]);
});
test('partial overlap can be shortened but an entire commitment cannot disappear',()=>{
  const forLate=busy=>analyzePlan({...prefs,busy,bufferMinutes:5},options).changes.filter(c=>c.session===late);
  assert.deepEqual(forLate([block('19:00','20:02')]).map(c=>[c.to,c.minutes,c.reason]),[['19:55',7,'overlap']]);
  assert.deepEqual(forLate([block('20:42','21:45')]).map(c=>[c.to,c.minutes,c.reason]),[['20:50',8,'overlap']]);
  assert.deepEqual(forLate([block('19:55','20:02')]),[]);
  assert.deepEqual(forLate([block('20:38','20:50')]),[]);
  assert.deepEqual(forLate([block('20:12','20:13')]),[]);
  const missed=analyzePlan({...prefs,busy:[block('19:00','19:35')]},{now: Date.parse('2027-01-23T18:31:00Z')});
  assert.ok(!missed.changes.some(c=>c.session===late));
});
test('malformed, oversized or sparse schedules and invalid access settings fail closed',()=>{
  for(const busy of [null,{},[{}],[null],new Array(2),[block('24:00','24:00')],[block('09:00','09:00')],
    [block('13:00','12:59')],[block('09:00','24:01')],[block('9:00','11:00')],[{...first,locked:'no'}],Array(MAX_BUSY+1).fill(first)]){
    const result = review(late,busy);
    assert.equal(result.eligible,false);
    assert.equal(result.reasons[0].code,'invalid');
    assert.deepEqual(analyzePlan({...prefs,busy},options).changes,[]);
  }
  for(const invalid of [{allowReservation:'no'},{adultAge:null},{pmr:0},{childAge:'7'}]){
    assert.equal(review(late,[],invalid).eligible,false);
  }
  assert.equal(review({...late,minAge:0},[]).eligible,false);
});
test('a brute force search over 1–30 minute edits finds no option better than the analytic boundary',()=>{
  const stamp=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  for (const bufferMinutes of [0,5,30]) {
    for (let a=1110;a<=1290;a+=11) {
      const b=a+53;
      const p={...prefs,bufferMinutes,busy:[block(stamp(a),stamp(b))]};
      const changes=analyzePlan(p,options).changes.filter(c=>c.session===late);
      const possible=[];
      if (!review(late,p.busy,p).eligible) {
        for(let n=1;n<=30;n++) {
          for (const [start,end] of [[a+n,b],[a,b-n]]) {
            if (evaluate(late,{...DEFAULTS,bufferMinutes,busyStart:stamp(start),busyEnd:stamp(end)},now).eligible) possible.push(n);
          }
        }
      }
      assert.equal(changes[0]?.minutes,possible[0]);
    }
  }
});
