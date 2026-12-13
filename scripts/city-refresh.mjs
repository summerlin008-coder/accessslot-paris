// Only run on an intentional editorial refresh. Raw civic text stays outside published files.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const index=JSON.parse(await readFile('public/listing/index.json','utf8'));
const ids=index.rows.map(r=>r.id);
const target='.checks/expansion';
await mkdir(target,{recursive:true});
const results=[],requests=[];
for(let j=0;j<ids.length;j+=50){
 const part=ids.slice(j,j+50);
 assert(part.every(x=>/^\d+$/.test(x)));
 const url=new URL('https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records');
 url.search=new URLSearchParams({where:"id IN ("+part.map(x=>"'"+x+"'").join(',')+")",limit:'100',order_by:'id',select:'id,url,title,occurrences,date_start,date_end,date_description,pmr,blind,deaf,sign_language,mental,price_type,price_detail,access_type,access_link,access_link_text,address_name,address_street,address_zipcode,address_city,audience,lead_text,description,updated_at'});
 const res=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:'error'});
 if(!res.ok)throw Error('HTTP '+res.status+' '+(await res.text()).slice(0,180));
 const data=await res.json();
 assert.deepEqual(data.results.map(x=>x.id).sort(),part.sort());
 results.push(...data.results);
 requests.push({url:url.href,count:data.results.length,date:res.headers.get('date')});
 console.log(j,data.results.length);
}
await writeFile(target+'/raw.json',JSON.stringify({results,requests,retrievedAt:new Date().toISOString()}));
