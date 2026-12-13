import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ELIGIBILITY, eligibility, slotsFor} from '../scripts/eligibility.mjs';
import {CATALOG} from '../public/engine/schedule.js';
const listing=JSON.parse(readFileSync(new URL('../public/listing/index.json',import.meta.url)));
const at=(id,start)=>eligibility({id:String(id)},start);
test('review covers every one of the listing starts and all additional performance times',()=>{
 const ids=[];
 for(const r of listing.rows){
  for(const stamp of r.starts)assert.ok(eligibility(r,stamp));
  for(const t of slotsFor(r)??r.starts.map(s=>({start:s.slice(11,16)}))){
   const facts=eligibility(r,t.start);
   assert.ok(facts);assert.ok(/^[a-z0-9-]+$/.test(facts.slug));
   assert.equal(facts.conditions.length,facts.conditionsFr.length);
   assert.equal(facts.gaps.length,facts.gapsFr.length);
   assert.equal(facts.bookingRequired,facts.booking==='unknown'?null:facts.booking==='required');
   assert.equal(facts.eligibleForPlanning,facts.gaps.length===0);
   assert.ok(facts.basis.includes('access_type')&&facts.basis.includes('audience'));
   assert.match(facts.sourceDigest,/^[a-f0-9]{64}$/);
   assert.doesNotMatch(JSON.stringify(facts),/@|mailto:|<\w+|\b0[1-9][ .-]\d\d[ .-]\d\d/i);
   ids.push(r.id+'-'+t.start.replace(':',''));
  }
 }
 assert.equal(listing.rows.length,121);
 assert.equal(ids.length,128);
 assert.deepEqual(ids.sort(),Object.keys(ELIGIBILITY).sort());
});
test('the original five reviewed slots retain exact ages and booking terms',()=>{
 for(const slot of CATALOG.sessions){
  const facts=at(slot.eventId,slot.start);
  for(const key of ['minAge','maxAge','childOnly','booking','bookingRequired'])assert.equal(facts[key],slot[key],slot.id+' '+key);
  assert.ok(facts.eligibleForPlanning);
 }
});
test('municipal descriptions take precedence over broad labels when the specific event is explicit',()=>{
 const nurseries=listing.rows.filter(r=>r.title.startsWith('Les Samedis en Famille'));
 assert.equal(nurseries.length,33);
 for(const event of nurseries) {
  const facts=at(event.id,'09:30');
  assert.equal(facts.maxAge,5);
  assert.equal(facts.maxMonthsInclusive,71);
  assert.ok(facts.childOnly);
  assert.equal(facts.booking,'none');
 }
 assert.equal(at(124890,'14:30').maxAge,5);
 assert.equal(at(128874,'10:15').minAge,0);
 assert.equal(at(126902,'16:00').minAge,15);
 assert.equal(at(127661,'16:00').minAge,3);
});
test('split sessions preserve the specific breaks and child month limits',()=>{
 assert.deepEqual(slotsFor({id:'128205'}),[{start:'10:30',end:'11:15',split:true},{start:'11:30',end:'12:15',split:true}]);
 assert.equal(at(128205,'10:30').maxAge,4);
 assert.equal(at(128205,'11:30').minAge,5);
 assert.equal(at(127493,'10:30').minMonths,6);
 assert.equal(at(127493,'10:30').maxMonthsInclusive,35);
 assert.equal(at(127493,'11:00').minAge,3);
 assert.equal(at(76279,'18:30').minAge,8);
 assert.ok(!at(76279,'20:00').eligibleForPlanning);
 assert.equal(slotsFor({id:'127757'}),null);
});
test('unresolved, duplicated, conflicting and multi-visit conditions are visible',()=>{
 for(const [id,start] of [[34183,'10:00'],[126896,'10:00'],[77626,'10:30'],[77626,'15:00'],[128405,'18:00'],[127969,'17:30'],[128801,'11:00'],[127835,'13:00']]){
  assert.ok(at(id,start).gaps.length,id+' '+start);
 }
 assert.ok(at(108693,'10:30').requiresConfirmation);
 assert.ok(at(129216,'10:30').conditions.some(s=>s.includes('participant')));
 assert.equal(at(127772,'18:00').booking,'none');
 assert.ok(at(127772,'18:00').adultOnly);
 assert.ok(at(127775,'18:30').childOnly);
});
test('refuse unreviewed IDs and starting times, unexpected dates and changed original text',()=>{
 assert.throws(()=>at('999999','10:00'));
 assert.throws(()=>at('127757','10:00'));
 assert.throws(()=>at('127757','2027-01-24T18:30:00+01:00'));
 assert.throws(()=>eligibility({id:'127757',description:'New restrictions'},'18:30'));
});

test('all start keys have explicit booking and condition policies',()=>{
 const records=Object.values(ELIGIBILITY);
 const cohort=key=>Object.fromEntries(Object.entries(Object.groupBy(records,r=>r[key])).map(([name,rows])=>[name,rows.length]));
 assert.deepEqual(cohort('booking'),{none:88,required:29,recommended:9,unknown:2});
 assert.equal(records.filter(r=>r.eligibleForPlanning).length,117);
 assert.equal(records.filter(r=>r.eligibleForPlanning&&r.requiresConfirmation).length,21);
 for(const facts of records) {
  if(facts.eligibleForPlanning)assert.notEqual(facts.booking,'unknown');
  if(facts.requiresConfirmation)assert.ok(facts.conditions.length>0);
  if(facts.minAge===null&&facts.eligibleForPlanning)assert.ok(facts.adultOnly||facts.requiresConfirmation);
  if(facts.minMonths!==null)assert.ok(facts.minMonths>=0);
  if(facts.maxMonthsInclusive!==null)assert.ok(facts.minMonths<=facts.maxMonthsInclusive);
  assert.ok(!facts.adultOnly||!facts.childOnly);
  assert.ok(Object.isFrozen(facts)&&Object.isFrozen(facts.conditions));
 }
});
test('different registration conditions remain distinguishable at the same venue',()=>{
 const open=at(127772,'18:00'),workshop=at(127835,'13:00');
 assert.equal(workshop.bookingRequired,true);
 assert.equal(workshop.eligibleForPlanning,false);
 assert.equal(open.bookingRequired,false);
 assert.equal(open.eligibleForPlanning,true);
 assert.equal(at(127955,'16:00').requiresConfirmation,true);
 assert.equal(at(127955,'16:00').booking,'recommended');
 assert.equal(at(127396,'19:30').booking,'recommended');
 assert.ok(at(127396,'19:30').basis.includes('description'));
});
