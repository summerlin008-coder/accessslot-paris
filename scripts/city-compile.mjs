// Explicitly compile reviewed records, never perform a silent production data refresh.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {reconcileTimes,utc,day} from './city-time.mjs';
import {sourceHash} from '../public/city/proof.mjs';
import {eligibility,slotsFor} from './eligibility.mjs';
import {CATALOG as original} from '../public/engine/schedule.js';
const index=JSON.parse(await readFile('public/listing/index.json','utf8'));
const {results,retrievedAt}=JSON.parse(await readFile('.checks/expansion/raw.json','utf8'));
const sessions=[],records={};
const yes=v=>String(v)==='1'?true:null;
const clean=x=>String(x).replace(/\s+/g,' ').trim();
assert.deepEqual(results.map(r=>r.id).sort(),index.rows.map(x=>x.id).sort());
for(const row of results){
 const eventId=row.id,ref=index.rows.find(x=>x.id===eventId);
 assert.equal(ref.url,row.url);assert.equal(row.price_type,'gratuit');assert.equal(row.address_city,'Paris');
 const page=await readFile('.checks/expansion/items/'+eventId+'.html','utf8');
 const listed=reconcileTimes(row,page);
 assert.deepEqual(listed.map(t=>t.raw).sort(),ref.starts.slice().sort());
 assert.ok(listed.length&&listed.every(x=>x.calendarText&&x.pageMatch&&!x.closed),'Recheck Saturday schedule '+eventId);
 records[eventId]={digest:await sourceHash(row),updatedAt:row.updated_at,calendarText:true,pageMatch:true,
  pageSha256:createHash('sha256').update(page).digest('hex'),publishedHours:listed.map(x=>[x.start,x.end])};
 for(const slot of slotsFor(row)||listed){
   const {start,end,split=false}=slot, id=eventId+'-'+start.replace(':','');
   const earlier=original.sessions.find(s=>s.id===id);
   const facts=eligibility(row,start);
   const {eligibleForPlanning,sourceDigest,gaps,gapsFr,...selected}=facts;
   const holds=[...gaps],holdsFr=[...gapsFr];
   if(split)assert.ok(listed.some(r=>r.start<=start&&end<=r.end&&start<end),'Split outside published time');
   if(!split&&!slot.sane){
    holds.push('The end precedes the start on the same source date. Confirm the closing day with the venue.');
    holdsFr.push('La fin précède le début à la même date. Vérifiez le jour de fermeture auprès du lieu.');
   }
   const ready=holds.length===0&&eligibleForPlanning;
   const item={id,eventId,title:clean(row.title),venue:clean(row.address_name),address:clean(row.address_street),postcode:row.address_zipcode,
    date:day,start,end,startUtc:utc(start),endUtc:!split&&!slot.sane?null:utc(end),split,ready,sourceUrl:row.url,
    ...selected,gaps:holds,gapsFr:holdsFr};
   for(const [field,raw] of [['pmr','pmr'],['deaf','deaf'],['blind','blind'],['signLanguage','sign_language']]){
    item[field]=earlier?earlier[field]:yes(row[raw]);
   }
   sessions.push(item);
 }
}
sessions.sort((a,b)=>a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
const valid=sessions.filter(s=>s.ready);
const summary={listings:results.length,rawStarts:index.summary.starts,slots:sessions.length,
 eligibleEvents:new Set(valid.map(s=>s.eventId)).size,eligibleSlots:valid.length,
 flaggedSlots:sessions.length-valid.length,extraConfirmation:valid.filter(s=>s.requiresConfirmation).length,
 postcodes:new Set(valid.map(s=>s.postcode)).size};
const publication={date:day,timeZone:'Europe/Paris',retrievedAt,source:index.source,license:index.license,
 attribution:index.attribution,
 changes:'Wall times checked against the Paris calendar text and event page. Programme-specific times and admission rules take precedence. Non-affirmative access labels remain unknown unless separately verified. No seat or route information.',
 summary,sessions,records};
await writeFile(process.argv[2]||'public/city/data.json',JSON.stringify(publication,null,2)+'\n');
console.log(summary);
