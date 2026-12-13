// Explicit refresh only. Never fetch at build time.
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const date='2027-01-23', endpoint='https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records';
const query={
 select:'id,url,title,audience,occurrences,sign_language,pmr,deaf,blind,updated_at',
 where:"address_city='Paris' AND price_type='gratuit' AND occurrences IS NOT NULL AND date_start<date'2027-01-25' AND date_end>=date'2027-01-22'",
 order_by:'id',limit:'100'
};
const rows=[], all=new Set(),pages=[];
const yes=v=>String(v)==='1'?true:null;
let total=1;
for(let offset=0;offset<total;offset+=100){
 const u=new URL(endpoint);u.search=new URLSearchParams({...query,offset:String(offset)});
 const res=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(30000)});
 if(!res.ok)throw Error('Paris Data HTTP '+res.status);
 const text=await res.text(),batch=JSON.parse(text);
 pages.push({url:u.href,count:batch.results.length,sha256:createHash('sha256').update(text).digest('hex')});
 if(offset!==0)assert.equal(total,batch.total_count,'refresh blocked by shifting total');
 total=batch.total_count;
 assert.ok(Number.isSafeInteger(total)&&total>0&&total<=2000);
 for(const r of batch.results){
  assert.ok(!all.has(r.id));all.add(r.id);
  const starts=[...new Set(r.occurrences.split(';').map(x=>x.trim().split('_')[0]).filter(x=>x.startsWith(date+'T')))].sort();
  if(!starts.length)continue;
  assert.match(r.id,/^\d{1,10}$/);assert.match(r.url,/^https:\/\/www\.paris\.fr\/evenements\//);
  assert.ok(starts.every(x=>Number.isFinite(Date.parse(x))));
  const audience=r.audience||null;
  rows.push({id:r.id,url:r.url,title:r.title,audience,starts,slotCount:starts.length,
   offsetConflict:starts.some(x=>!x.endsWith('+01:00')),
   multipleAllAges:starts.length>1&&/^tout public\.?$/i.test(audience?.trim()||''),
   pmr:yes(r.pmr),deaf:yes(r.deaf),blind:yes(r.blind),signLanguage:yes(r.sign_language),updatedAt:r.updated_at});
 }
}
assert.equal(total,all.size);
for(const id of ['127757','127775','127396','128506'])assert.ok(rows.some(s=>s.id===id));
const summary={screened:total,listed:rows.length,starts:rows.reduce((n,r)=>n+r.slotCount,0),
 offsetConflict:rows.filter(x=>x.offsetConflict).length,
 multipleAllAges:rows.filter(x=>x.multipleAllAges).length,
 hearingWithoutSign:rows.filter(x=>x.deaf&&!x.signLanguage).length};
const data={date,retrievedAt:new Date().toISOString(),source:'https://opendata.paris.fr/explore/assets/que-faire-a-paris-/',license:'https://opendatacommons.org/licenses/odbl/1-0/',
 attribution:'Contains information from Ville de Paris, Que Faire à Paris ? Derived database under ODbL 1.0.',
 method:'Free Paris records with a source start dated 23 January 2027, within the specified date window. Distinct raw starts per listing. Offset differs from Paris winter time. Unknown includes all non-affirmative labels. Flags require review and do not certify access or corrected times.',
 summary,pages,rows};
await writeFile(process.argv[2]||'public/listing/index.json',JSON.stringify(data,null,2)+'\n');
console.log(data.retrievedAt,summary);
