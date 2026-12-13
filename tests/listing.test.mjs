import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewListing, inspectListing} from '../public/listing/desk.mjs';
const snapshot=JSON.parse(await readFile(new URL('../public/listing/index.json',import.meta.url),'utf8'));
test('Reading night has separate times and an ambiguous general audience label',()=>{
 const r=reviewListing(snapshot,{eventId:'127757'});
 assert.equal(r.slotCount,2);assert.equal(r.multipleAllAges,true);assert.equal(r.offsetConflict,true);
 assert.equal(r.signLanguage,null);assert.equal(r.deaf,true);
 assert.equal(r.reviewOnly,true);
});
test('No private arguments or guessed IDs accepted',async()=>{
 for(const arg of [{eventId:'127757',child:8},{eventId:127757},{eventId:' 127757'},{eventId:'https://www.paris.fr/'},{eventId:'1'.repeat(11)},null]){
   await assert.rejects(inspectListing(arg));
 }
 assert.throws(()=>reviewListing(snapshot,{eventId:'0'}));
});
test('Every row has source, valid flags, unique id and at least one matching start',()=>{
 assert.equal(new Set(snapshot.rows.map(x=>x.id)).size,snapshot.rows.length);
 for(const row of snapshot.rows){
  assert.match(row.url,/^https:\/\/www\.paris\.fr\/evenements\//);
  assert.equal(row.slotCount,row.starts.length);assert.ok(row.slotCount>=1);
  for(const field of ['pmr','deaf','blind','signLanguage'])assert.ok([true,null].includes(row[field]));
  assert.equal(reviewListing(snapshot,{eventId:row.id}).eventId,row.id);
 }
});
