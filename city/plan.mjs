export const defaults=()=>({adultAge:35,childAge:null,months:0,buffer:30,pmr:false,signLanguage:false,deaf:false,blind:false,noBooking:false,busy:[]});
export const mins=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):v==='24:00'?1440:NaN;
const within=(v,a,b)=>Number.isInteger(v)&&a<=v&&v<=b;
export function validate(p){
 return p&&within(p.adultAge,18,125)&&(p.childAge===null||within(p.childAge,0,17)&&within(p.months,0,11))
   &&within(p.buffer,0,180)&&['pmr','deaf','signLanguage','blind','noBooking'].every(k=>typeof p[k]==='boolean')
   &&Array.isArray(p.busy)&&p.busy.length<=256&&p.busy.every(t=>mins(t.start)<mins(t.end));
}
export const apart=(a,b,gap)=>mins(a.end)+gap<=mins(b.start)||mins(b.end)+gap<=mins(a.start);
export function assess(s,p,existing=[],now=Date.now()){
 if(!s?.ready||!s.endUtc||!s.startUtc||!(mins(s.start)<mins(s.end)))return {fits:false,reasons:['hold']};
 if(!validate(p))return {fits:false,reasons:['input']};
 const reasons=[];
 if(!(Date.parse(s.startUtc)>now))reasons.push('past');
 const ok=m=>(s.minMonths===null||m>=s.minMonths)&&(s.maxMonthsInclusive===null||m<=s.maxMonthsInclusive);
 if(s.adultOnly&&p.childAge!==null)reasons.push('adult');
 if(s.childOnly&&p.childAge===null)reasons.push('child');
 if(!s.childOnly&&!ok(12*p.adultAge)||p.childAge!==null&&!ok(12*p.childAge+p.months))reasons.push('age');
 for(const field of ['pmr','signLanguage','deaf','blind'])if(p[field]&&s[field]!==true)reasons.push(field+(s[field]===null?'?':''));
 if(p.noBooking&&s.bookingRequired)reasons.push('reserve');
 if(p.busy.some(b=>!apart(s,b,p.buffer)))reasons.push('busy');
 if(existing.some(b=>b.id!==s.id&&!apart(s,b,p.buffer)))reasons.push('clash');
 return {fits:!reasons.length,reasons};
}
// A deterministic earliest-finish suggestion. Avoid repeats, holds and any special eligibility that needs confirmation.
export function suggest(rows,p,locked=[],now=Date.now()){
 const plan=[];
 const sorted=[...rows].sort((a,b)=>mins(a.end)-mins(b.end)||mins(a.start)-mins(b.start)||a.id.localeCompare(b.id));
 for(const s of sorted){
  const prior=[...locked,...plan];
  if(prior.length>=8)break;
  if(s.requiresConfirmation||prior.some(x=>x.eventId===s.eventId))continue;
  if(assess(s,p,prior,now).fits)plan.push(s);
 }
 return plan;
}
// An explicit opt-in for personal visits at selected exhibitions. Fixed performances always keep their full duration.
const galleries=new Set(['111062','116801','117197','117942','117992','118002','118193','125276','125750','125931','126834','126867','126898','127125','127131','127326','127412','127504','127878','128246','128559','128581','128852','128899','128983']);
export const allowsVisit=s=>!!s?.ready&&galleries.has(s.eventId)&&!s.bookingRequired;
export function visitInside(s,start,end){
 if(!allowsVisit(s)||s.opening||!(mins(s.start)<=mins(start)&&mins(start)<mins(end)&&mins(end)<=mins(s.end)))throw Error('Outside opening window');
 const iso=time=>new Date(Date.parse(s.startUtc)+(mins(time)-mins(s.start))*60000).toISOString().replace('.000Z','Z');
 return {...s,start,end,startUtc:iso(start),endUtc:iso(end),opening:[s.start,s.end]};
}
const stamp=ms=>new Date(ms).toISOString().replace(/\.\d{3}Z$/,'Z').replaceAll('-','').replaceAll(':','');
const escape=v=>String(v).replaceAll('\\','\\\\').replace(/[\r\n]+/g,'\\n').replace(/[,;]/g,'\\$&');
const fold=line=>{
 let out='',n=0;const enc=new TextEncoder();
 for(const ch of line){const size=enc.encode(ch).length;if(n+size>75){out+='\r\n ';n=1}out+=ch;n+=size}
 return out;
};
export function calendarFile(data,visits,p,checked,confirmed,now=Date.now()){
 if(!visits?.length||visits.length>8||new Set(visits.map(s=>s.id)).size!==visits.length)throw Error('Invalid plan');
 const lines=['BEGIN:VCALENDAR','PRODID:-//AccessSlot Paris//Paris day planner//EN','VERSION:2.0','CALSCALE:GREGORIAN'];
 for(const s of [...visits].sort((a,b)=>a.start.localeCompare(b.start))){
  const base=data.sessions.find(a=>a.id===s.id),saved=s.opening?visitInside(base,s.start,s.end):base;
  if(!saved||JSON.stringify(saved)!==JSON.stringify(s)||!assess(s,p,visits,now).fits||s.requiresConfirmation&&!confirmed.has(s.id))throw Error('Session requires review');
  const receipt=checked.get(s.eventId),age=now-Date.parse(receipt?.at);
  if(receipt?.status!=='verified'||!(age>=0&&age<=90000))throw Error('New source check required');
  const terms=s.booking==='none'?'No reservation listed':'Reservation '+s.booking;
  lines.push('BEGIN:VEVENT','UID:'+s.date+'-'+s.id+'@accessslot.invalid','DTSTAMP:'+stamp(now),'DTSTART:'+stamp(s.startUtc),'DTEND:'+stamp(s.endUtc),
   'SUMMARY:'+escape(s.title),'LOCATION:'+escape([s.venue,s.address,s.postcode+' Paris'].join(', ')),
   'DESCRIPTION:'+escape([s.start+'–'+s.end+' Europe/Paris'+(s.opening?' · Personal visit within published hours '+s.opening.join('–'):''),terms+'. No booking made. Check with the venue.',...s.conditions,
   'Ville de Paris • Que Faire à Paris ?',data.source,'ODbL 1.0 '+data.license,'Published snapshot '+data.retrievedAt].join('\n')),
   'URL:'+s.sourceUrl,'STATUS:TENTATIVE','CLASS:PRIVATE','END:VEVENT');
 }
 return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
}
