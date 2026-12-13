import { CATALOG,verifyEvent } from './engine/schedule.js';
import {auditCatalogue} from './agent/audit.mjs';

// One scoped grant covers a fixed list of public IDs. No profile is accepted here.
export async function reconcile({consent,signal,onStep}){
 const city=[], seen=new Set(CATALOG.sessions.map(s=>s.eventId));
 let grant=false;
 const peer=await auditCatalogue({
   consent:async info=>{
     if(info.eventIds.length!==seen.size||!info.eventIds.every(x=>seen.has(x)))return false;
     grant=(await consent(info))===true;
     return grant;
   },signal,onStep,timeoutMs:65000
 });
 if(signal.aborted||!grant||!peer.approvedAt||['cancelled','timeout','declined'].includes(peer.status)){
   return {peer,city,ok:false,count:0};
 }
 // Always reconcile the city independently. A failed peer must never be labelled verified.
 let checked=0;
 onStep({phase:'city',completed:0,total:seen.size});
 const fetchCity=async eventId=>{
    const result=await verifyEvent(eventId,{signal});
    if(!signal.aborted)onStep({phase:'city',completed:++checked,total:seen.size,eventId,status:result.status});
    return {eventId,...result};
 };
 city.push(...await Promise.all([...seen].map(fetchCity)));
 const count=city.filter(item=>item.ok&&peer.entries.some(entry=>entry.eventId===item.eventId&&entry.status==='matched')).length;
 return {peer,city,count,ok:!signal.aborted&&peer.ok&&count===seen.size};
}
export function publicReceipt(batch){
 const {peer,city,count}=batch;
 const changes=city.map(({eventId,status,checkedAt})=>({eventId,status,checkedAt}));
 return {
  schema:'accessslot-comparison/v1',checkedBoth:count,
  statement:'Public evidence checks only. This unsigned comparison cannot confirm admission, seats or individual suitability.',
  publication:CATALOG.dataset,license:CATALOG.license,comparison:peer,city:changes
 };
}
