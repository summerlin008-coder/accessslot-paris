import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {assess,defaults,suggest,calendarFile,mins,validate} from '../public/city/plan.mjs';
const data=JSON.parse(readFileSync(new URL('../public/city/data.json',import.meta.url)));
const now=Date.parse('2026-12-13T12:30Z'),get=k=>data.sessions.find(s=>s.id===k);
const prefs=(childAge=null,months=0)=>({...defaults(),childAge,months});
const why=(id,p)=>assess(get(id),p,[],now);
test('age boundaries are month specific and accompanied children are required',()=>{
 const baby='127493-1030',older='127493-1100';
 for(const [y,m,a,b] of [[0,5,false,false],[0,6,true,false],[2,11,true,false],[3,0,false,true],[6,11,false,true],[7,0,false,false]]){
  assert.equal(why(baby,prefs(y,m)).fits,a);assert.equal(why(older,prefs(y,m)).fits,b)
 }
 assert.equal(why(baby,prefs()).fits,false);
 assert.equal(why('11050-0930',prefs(6)).fits,false);
 assert.equal(why('11050-0930',prefs(5,11)).fits,true);
});
test('time, mobility, missing sign information and booking do not silently relax',()=>{
 const p=prefs(8),slot='127396-1930';
 Object.assign(p,{pmr:true,busy:[{start:'18:15',end:'19:00'},{start:'21:05',end:'22:00'}]});
 assert(why(slot,p).fits);assert(!why(slot,{...p,buffer:31}).fits);
 assert(!why(slot,{...p,signLanguage:true}).fits);
 assert(!why('127757-2000',prefs(8)).fits);
 assert(!why('127757-2000',{...prefs(),noBooking:true}).fits);
 assert(!why('128506-1830',{...prefs(),pmr:true}).fits);
});
test('every admitted slot can be scheduled for at least one eligible profile and every hold stays blocked',()=>{
 const candidates=[prefs(),...Array.from({length:18},(_,i)=>prefs(i,6))];
 for(const slot of data.sessions)assert.equal(candidates.some(p=>assess(slot,p,[],now).fits),slot.ready,slot.id);
});
test('itinerary distinguishes true gaps and orders a unique nonoverlapping day',()=>{
 for(const p of [prefs(),prefs(8),{...prefs(4),pmr:true}, {...prefs(),signLanguage:true}]){
  const plan=suggest(data.sessions,p,[],now);assert.ok(plan.length>0);
  assert.equal(plan.length,new Set(plan.map(s=>s.eventId)).size);
  for(let i=0;i<plan.length;i++){assert(assess(plan[i],p,plan.slice(0,i),now).fits);if(i)assert(mins(plan[i].start)-mins(plan[i-1].end)>=p.buffer)}
 }
});
test('a changed event, forged row, duplicate, unsigned condition or stale decision cannot be exported',()=>{
 const plan=[get('127757-2000')],p=prefs(),ok=new Map([['127757',{status:'verified',at:new Date(now).toISOString()}]]);
 for(const arg of [[],[...plan,...plan],[{...plan[0],title:'X'}],[get('128405-1800')],[get('108693-1030')]])assert.throws(()=>calendarFile(data,arg,p,ok,new Set(),now));
 assert.throws(()=>calendarFile(data,plan,p,new Map(),new Set(),now));
 assert.throws(()=>calendarFile(data,plan,p,ok,new Set(),now+180000));
 assert.throws(()=>calendarFile(data,plan,prefs(8),ok,new Set(),now));
 assert.match(calendarFile(data,plan,p,ok,new Set(),now),/20270123T190000Z/);
});
test('bad input, expired starts, overlapping commitments and full-day imports are closed',()=>{
 const p=prefs(),s=get('127396-1930');
 for(const bad of [{months:-1,childAge:0},{busy:[{start:'20:00',end:'10:00'}]},{adultAge:NaN},{buffer:-1}])assert(!validate({...p,...bad}));
 assert(!assess(s,p,[],Date.parse(s.startUtc)).fits);
 assert(!assess(s,{...p,busy:[{start:'00:00',end:'24:00'}]},[],now).fits);
});
test('whole-day calendar is UTF-8 folded, private, tentative, and does not contain imported labels',()=>{
 const p={...prefs(8),busy:[{start:'05:00',end:'05:30',title:'private-sentinel'}]},plan=suggest(data.sessions,p,[],now);
 const ok=new Map(plan.map(s=>[s.eventId,{status:'verified',at:new Date(now).toISOString()}]));
 const body=calendarFile(data,plan,p,ok,new Set(),now);
 assert.ok(plan.length>1);assert.equal((body.match(/STATUS:TENTATIVE/g)||[]).length,plan.length);
 assert.equal((body.match(/CLASS:PRIVATE/g)||[]).length,plan.length);
 assert.doesNotMatch(body,/private-sentinel|ATTENDEE|ORGANIZER|VALARM/);
 assert.ok(body.split('\r\n').every(l=>Buffer.byteLength(l)<=75));
});

test('a personal gallery visit can use part of the published window, never a story performance',async()=>{
 const {visitInside}=await import('../public/city/plan.mjs');
 const slot=get('111062-0900');
 assert.throws(()=>visitInside(slot,'08:45','09:45'));
 assert.throws(()=>visitInside(slot,'18:30','19:01'));
 assert.throws(()=>visitInside(slot,'11:00','10:00'));
 assert.throws(()=>visitInside(get('127757-2000'),'20:05','20:45'));
 const visit=visitInside(slot,'11:00','12:15');
 const p={...prefs(),busy:[{start:'09:00',end:'10:30'}]},checked=new Map([[slot.eventId,{status:'verified',at:new Date(now).toISOString()}]]);
 assert(!assess(slot,p,[],now).fits);assert(assess(visit,p,[],now).fits);
 assert.match(calendarFile(data,[visit],p,checked,new Set(),now),/DTSTART:20270123T100000Z/);
 assert.throws(()=>calendarFile(data,[{...visit,end:'12:20'}],p,checked,new Set(),now));
});
