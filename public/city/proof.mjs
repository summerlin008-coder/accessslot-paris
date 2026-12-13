// Dates and audience decisions stay pinned. Never send a calendar or visitor profile.
const endpoint='https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records';
export const fields='id,url,title,occurrences,date_start,date_end,date_description,pmr,blind,deaf,sign_language,mental,price_type,price_detail,access_type,access_link,access_link_text,address_name,address_street,address_zipcode,address_city,audience,lead_text,description,updated_at'.split(',');
export async function sourceHash(row){
 if(!fields.every(k=>Object.hasOwn(row,k)))throw Error('Missing source field');
 const buf=new TextEncoder().encode(JSON.stringify(fields.map(k=>row[k])));
 const bytes=await crypto.subtle.digest('SHA-256',buf);
 return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
export function requestURL(ids){
 if(!ids.length||ids.length>50||ids.some(x=>typeof x!=='string'||!/^[0-9]{1,10}$/.test(x)))throw Error('Invalid public IDs');
 const url=new URL(endpoint);
 url.search=new URLSearchParams({where:"id IN ("+ids.map(x=>"'"+x+"'").join(',')+")",limit:'100',order_by:'id',select:fields.join(',')});
 return url;
}
export async function verifyRecords(data,keys,{signal,onPage=()=>{}}={}){
 const ids=[...new Set(keys)];
 if(!ids.length||ids.some(id=>!Object.hasOwn(data.records,id)))throw Error('Unknown publication');
 const results=new Map();
 for(let i=0;i<ids.length;i+=50){
  const chunk=ids.slice(i,i+50);
  let deadline;
  const insert=(id,status,reason='')=>results.set(id,{status,reason,at:new Date().toISOString()});
  try{
   deadline=AbortSignal.timeout(14000);
   const response=await fetch(requestURL(chunk),{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',
    signal:signal?AbortSignal.any([signal,deadline]):deadline});
   if(!response.ok)throw Error('HTTP '+response.status);
   const page=await response.json();
   if(!Array.isArray(page.results)||page.total_count!==page.results.length||page.results.some(r=>!chunk.includes(r.id)))throw Error('Unexpected response');
   for(const id of chunk){
    const rows=page.results.filter(r=>r.id===id);
    if(rows.length!==1)insert(id,'missing');
    else insert(id,(await sourceHash(rows[0]))===data.records[id].digest?'verified':'changed');
   }
  }catch(e){
   if(signal?.aborted)throw signal.reason;
   for(const id of chunk)insert(id,'unavailable',deadline?.aborted?'Timeout':/^HTTP \d{3}$/.test(e.message)?e.message:'Network or data error');
  }
  signal?.throwIfAborted();
  onPage(results.size,ids.length);
 }
 return results;
}
