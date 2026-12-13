import fs from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
const dir='.checks/expansion/';
fs.mkdirSync(dir+'items',{recursive:true});
const rs=JSON.parse(fs.readFileSync(dir+'raw.json')).results;
for(const r of rs.sort((a,b)=>Number(b.id)-Number(a.id))){
 const path=dir+'items/'+r.id+'.html';if(fs.existsSync(path))continue;
 if(!/^\d+$/.test(r.id))throw Error('Unknown event number');
 if(!r.url.startsWith('https://www.paris.fr/evenements/'))throw Error('source');
 try{
   const response=await fetch(r.url,{redirect:'error',signal:AbortSignal.timeout(15000),credentials:'omit',headers:{'User-Agent':'AccessSlotParis/1.0 public event schedule review'}});
   if(response.status===429||response.status===403){console.log('paused',response.status);break}
   if(response.ok&&new URL(response.url).hostname==='www.paris.fr'){const s=await response.text();if(s.includes('sidebar-section is-date'))fs.writeFileSync(path,s);else console.log('no calendar',r.id);}
   else console.log(r.id,response.status)
 }catch(e){console.log(r.id,e.message)}
 await wait(950);
}
console.log(fs.readdirSync(dir+'items').length)
