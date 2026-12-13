import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CATALOG} from '../public/engine/schedule.js';
import {reconcileTimes,utc} from '../scripts/city-time.mjs';
const load=name=>JSON.parse(readFileSync(new URL('../public/'+name,import.meta.url)));
test('all listed IDs reconcile to a plan or an explicit exclusion, never silent drops',()=>{
 const data=load('city/data.json'),ids=load('listing/index.json').rows.map(r=>r.id);
 assert.deepEqual([...new Set(data.sessions.map(s=>s.eventId))].sort(),ids.sort());
 assert.equal(data.sessions.length,new Set(data.sessions.map(s=>s.id)).size);
 assert.equal(data.sessions.length,128);
 for(const s of data.sessions){
  const evidence=data.records[s.eventId];
  assert.match(evidence.digest,/^[0-9a-f]{64}$/);
  assert.ok(evidence.pageMatch&&evidence.calendarText);
  assert.equal(s.ready,!s.gaps.length);
  if(s.ready)assert.ok(s.start<s.end&&s.startUtc<s.endUtc&&s.booking!=='unknown'&&s.audienceType!=='unknown');
 }
});
test('all five original sessions retain timing, booking and access evidence',()=>{
 const city=load('city/data.json');
 for(const orig of CATALOG.sessions){
  const s=city.sessions.find(x=>x.id===orig.id);
  for(const k of ['pmr','deaf','blind','signLanguage','startUtc','endUtc','booking','minAge','maxAge'])assert.equal(s[k],orig[k],orig.id+' '+k);
 }
});
test('a reversed clock and an unconfirmed date do not become valid calendar times',()=>{
 const [time]=reconcileTimes({date_description:'samedi de 12h00 à 02h00',occurrences:'2027-01-23T12:00:00+02:00_2027-01-23T02:00:00+02:00'});
 assert.equal(time.sane,false);assert.equal(time.pageMatch,false);
 assert.equal(utc('10:30'),'2027-01-23T09:30:00Z');
});
