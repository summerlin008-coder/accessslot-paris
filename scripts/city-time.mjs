// Reconcile the dated/weekly human schedule, raw occurrences, and public page sidebar.
export const day='2027-01-23';
const clean=s=>s.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;|&#xA0;/ig,' ').replace(/\s+/g,' ').toLowerCase().trim();
const pair=(a,b,separator=':')=>a.padStart(2,'0')+separator+(b||'00').padStart(2,'0');
const ranges=s=>[...clean(s).matchAll(/de\s*(\d{1,2})\s*h\s*(\d{2})?\s*à\s*(\d{1,2})\s*h\s*(\d{2})?/g)].map(([,a,b,c,d])=>pair(a,b)+'-'+pair(c,d));
const clock=n=>n.replace(':','h');
export function reconcileTimes(row,html=''){
 const prose=clean(row.date_description||'');
 const section=html.split('sidebar-section is-date')[1]?.split('sidebar-section is-')[0]||'';
 const web=ranges(section), list=[];
 for(const range of row.occurrences.split(';')){
  if(!range.trim().startsWith(day+'T'))continue;
  const [s,e]=range.trim().split('_'),start=s.slice(11,16),end=e?.slice(11,16);
  const label=start+'-'+end;
  const written=!!end&&new RegExp('samedi(?: 23 janvier 2027|, dimanche)? de '+clock(start)+' à '+clock(end)+'(?![0-9])').test(prose);
  const pageMatch=web.includes(label);
  const closed=prose.split('fermé').slice(1).some(clause=>clause.includes('23 janvier 2027'));
  const sane=!!e&&e.startsWith(day+'T')&&/^\d{2}:\d{2}$/.test(end)&&start<end;
  list.push({start,end,raw:s,calendarText:written,pageMatch,closed,sane});
 }
 return list;
}
export const utc=hhmm=>new Date(day+'T'+hhmm+':00+01:00').toISOString().replace('.000Z','Z');
