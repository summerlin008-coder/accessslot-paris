import {readdir,readFile,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {CATALOG} from '../public/engine/schedule.js';
const read=p=>readFile(p,'utf8');
const json=async p=>JSON.parse(await read(p));
const fail=(f,r)=>{throw Error(f+' failed release check for '+r)};
let count=0;
async function scan(p){
  const st=await lstat(p);
  if(st.isSymbolicLink())fail(p,'link');
  if(st.isDirectory()){for(const item of await readdir(p))await scan(p+'/'+item);return}
  if(/(^|\/)(\.env$|\.checks|\.media|.*\.pem$|.*\.key$|\.DS_Store)/i.test(p))fail(p,'private file');
  if(p.endsWith('.png'))return;
  const s=await read(p);count++;
  for(const [kind,re] of Object.entries({
    secret:/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b|gh[pors]_[\da-zA-Z]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{23,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    personal:/\/Users\/[^/\s]+\/|@gmail\.com\b/i,
    placeholder:/\blorem\s+ipsum\b|\bfake[_]tx\b|\bT[B]D\b/i
  }))if(re.test(s))fail(p,kind);
}
for(const dir of ['public','scripts','integration','tests','docs','README.md','NOTICE.md','.env.example'])await scan(dir);
const provenance=await read('docs/data.md');
assert.match(provenance,/Open Database License/);
const peer=await json('public/partner/events.json');
const config=await json('public/agent/config.json');
for(const [name,hash] of Object.entries(config.integrity))assert.equal(createHash('sha256').update(await readFile('public/partner/'+name)).digest('hex'),hash,name);
assert.equal(peer.retrievedAt,CATALOG.retrievedAt);
assert.equal(peer.sessions.length,CATALOG.sessions.length);
for(const row of peer.sessions){
 const source=CATALOG.sessions.find(s=>s.id===row.id);
 assert.ok(source&&provenance.includes(source.sourceUrl)&&source.startUtc&&source.updatedAt);
 for(const k of Object.keys(row))assert.deepEqual(row[k],source[k]);
}
for(const dir of ['public/','public/partner/']){
 const m=await json(dir+'agent-manifest.json');
 assert.equal(m.llm_router.mock,false);
 assert.ok(m.actions.module&&m.actions.agentTools.length);
}
console.log(count+' release files scanned. Evidence, partner digests and real model configuration checked.');
const dayPlan=await json('public/city/data.json'),reviewIndex=await json('public/listing/index.json');
assert.deepEqual([...new Set(dayPlan.sessions.map(s=>s.eventId))].sort(),reviewIndex.rows.map(s=>s.id).sort());
assert.equal(dayPlan.summary.eligibleSlots,dayPlan.sessions.filter(s=>s.ready).length);
for (const s of dayPlan.sessions) {
 const proof=dayPlan.records[s.eventId];
 assert.ok(proof.pageMatch&&proof.calendarText&&proof.digest.length===64);
 assert.equal(s.ready,s.gaps.length===0);
 assert.ok(!s.ready||s.end>s.start&&s.endUtc>s.startUtc);
 assert.match(s.sourceUrl,/^https:\/\/www\.paris\.fr\/evenements\//);
}
