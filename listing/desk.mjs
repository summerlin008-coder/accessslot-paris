// Same-origin, snapshot-only inspector for other sites and the public listing desk.
function input(args){
 if(!args||typeof args!=='object'||Reflect.ownKeys(args).length!==1||!Object.hasOwn(args,'eventId')||
    typeof args.eventId!=='string'||!/^\d{1,10}$/.test(args.eventId))throw Error('Supply only the published numeric event ID as a string.');
 return args.eventId;
}
export function reviewListing(index,args){
 const eventId=input(args),r=index.rows.find(x=>x.id===eventId);
 if(!r)throw Error('Event outside this publication. No conclusion is possible.');
 return {eventId,reviewOnly:true,date:index.date,retrievedAt:index.retrievedAt,source:index.source,license:index.license,
   url:r.url,slotCount:r.slotCount,offsetConflict:r.offsetConflict,multipleAllAges:r.multipleAllAges,
   pmr:r.pmr,deaf:r.deaf,blind:r.blind,signLanguage:r.signLanguage,
   hearingWithoutSign:r.deaf===true&&r.signLanguage!==true,
   interpretation:'Review flags only. Null means no affirmative label. Check the city listing for wall times and audience restrictions.'};
}
export async function inspectListing(args){
 const eventId=input(args);
 const response=await fetch(new URL('./index.json',import.meta.url),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(9000)});
 if(!response.ok)throw Error('Public index HTTP '+response.status);
 return reviewListing(await response.json(),{eventId});
}
