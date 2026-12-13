import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {CATALOG,DEFAULTS,calendar} from '../public/engine/schedule.js';
import {analyzePlan,parseBusyICS,MAX_ICS_BYTES} from '../public/engine/planning.js';
const day='20270123';
const wrap=(...items)=>['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Local calendar check//EN',...items,'END:VCALENDAR',''].join('\r\n');
const event=(...lines)=>['BEGIN:VEVENT',...lines,'END:VEVENT'].join('\r\n');
const sample=event('DTSTART:20270123T190000Z','DTEND:20270123T194500Z');
const busy=(start,end)=>({start,end,locked:true});
const check=(str,code)=>assert.throws(()=>parseBusyICS(str),e=>e.code===code && !/private secret/i.test(String(e)));
const now=Date.parse('2026-12-13T15:00Z');
test('only busy boundaries survive parsing and the exported event round-trips',()=>{
  const source=calendar(CATALOG.sessions[1],now);
  assert.deepEqual(parseBusyICS(source),{total:1,ignored:0,busy:[busy('20:00','20:45')]});
  const content=wrap(event('SUMMARY:Private secret','DESCRIPTION:secret\\nBEGIN:VEVENT',' continued','LOCATION:private secret',
    'ATTACH:https://example.org/secret','DTSTART:20270123T190000Z','DTEND:20270123T194500Z',
    'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT5M','DESCRIPTION:private secret','END:VALARM'));
  assert.deepEqual(parseBusyICS(content),parseBusyICS(source));
});
test('different source zones, UTC and Paris floating times resolve to the same local slot',()=>{
  for (const [p,s,e] of [['','190000Z','194500Z'],['','200000','204500'],[';TZID=Europe/Paris','200000','204500'],
    [';TZID=America/New_York','140000','144500'],[';TZID="America/Los_Angeles"','110000','114500'],[';TZID=Asia/Kolkata','003000','011500']]){
    const date=p.includes('Kolkata')?'20270124':day;
    const data=wrap(event('DTSTART'+p+':'+date+'T'+s,'DTEND'+p+':'+date+'T'+e));
    assert.deepEqual(parseBusyICS(data).busy,[busy('20:00','20:45')]);
  }
});
test('whole-day events and over-midnight events are clipped at the exclusive Paris day boundary',()=>{
  for(const end of [[],['DTEND;VALUE=DATE:20270124'],['DURATION:P1D']]){
    const data=wrap(event('DTSTART;VALUE=DATE:'+day,...end));
    assert.deepEqual(parseBusyICS(data).busy,[busy('00:00','24:00')]);
  }
  const span=wrap(event('DTSTART:20270122T225900Z','DTEND:20270123T000001Z'),
    event('DTSTART:20270123T215959Z','DURATION:PT2H'));
  assert.deepEqual(parseBusyICS(span).busy,[busy('00:00','01:01'),busy('22:59','24:00')]);
  assert.equal(parseBusyICS(wrap(event('DTSTART;VALUE=DATE:20270120','DTEND;VALUE=DATE:20270123'))).ignored,1);
});
test('cancelled, transparent and out-of-day entries never block a Paris session',()=>{
  const file=wrap(event('STATUS:CANCELLED','DTSTART:20270123T190000Z'),
    event('TRANSP:TRANSPARENT','DTSTART;VALUE=DATE:20270123'),
    event('DTSTART:20270123T230000Z','DURATION:PT1H'),sample);
  assert.deepEqual(parseBusyICS(file),{total:4,ignored:3,busy:[busy('20:00','20:45')]});
});
test('duration, seconds and folded lines are handled conservatively and overlaps coalesce',()=>{
  const source=wrap(event('DTSTART:20270123T19',' 3010Z','DURATION:PT30M'),sample,sample);
  assert.deepEqual(parseBusyICS('\uFEFF'+source.replaceAll('\r\n','\n')),{total:3,ignored:0,busy:[busy('20:00','21:01')]});
});
test('recurrences and unknown or ambiguous time zones reject the entire calendar',()=>{
  for(const rule of ['RRULE:FREQ=DAILY','RDATE:20270123T190000Z','RECURRENCE-ID:20270123T190000Z','EXDATE:20270123T190000Z','EXRULE:FREQ=DAILY']){
    check(wrap(sample,event('DTSTART:20270101T190000Z','DURATION:PT30M',rule)),'recurrence');
  }
  for(const start of [';TZID=Private secret:20270123T120000',';TZID=No/Zone:20270123T120000',';TZID=Europe/Paris:20270328T023000',';TZID=Europe/Paris:20271031T023000']){
    check(wrap(sample,event('DTSTART'+start,'DURATION:PT1H')),'timezone');
  }
});
test('malformed, unbounded, unsupported or incomplete calendars do not produce partial availability',()=>{
  for(const data of ['',sample,'private secret',wrap(sample).replace('END:VCALENDAR',''),wrap('END:VEVENT'),wrap('BEGIN:VEVENT'),
    wrap(event('DTEND:20270123T190000Z')),wrap(event('DTSTART:20270123T190000Z','DTEND:20270123T180000Z')),
    wrap(event('DTSTART:20270123T190000Z','DURATION:PT1H','DTEND:20270123T203000Z')),
    wrap(event('DTSTART:20270230T190000Z','DURATION:PT1H')),wrap(event('DTSTART:20270123T240000Z','DURATION:PT1H')),
    wrap(event('DTSTART:20270123T191000Z','DTSTART:20270123T195000Z','DURATION:PT1H')),
    wrap(event('DTSTART;VALUE=DATE:20270123','DTEND:20270124T000000Z')),
    wrap(event('DTSTART:20270123T180000Z','DURATION:PT0M')),wrap('BEGIN:VEVENT','private secret','END:VEVENT')])check(data,'invalid');
  check('x'.repeat(MAX_ICS_BYTES+1),'too_large');
  check('界'.repeat(Math.ceil(MAX_ICS_BYTES/3)),'too_large');
  check(wrap('BEGIN:VFREEBUSY','END:VFREEBUSY'),'unsupported');
  check(wrap(...Array(2049).fill(sample)),'too_many');
});
test('bundled synthetic example locks the later slot and leaves exactly one 15-minute adjustment',async()=>{
  const raw=await readFile(new URL('../public/engine/example.ics',import.meta.url),'utf8');
  assert.match(raw,/synthetic/i);
  const result=parseBusyICS(raw);
  assert.deepEqual(result.busy,[busy('21:05','22:00')]);
  const report=analyzePlan({...DEFAULTS,busy:[{start:DEFAULTS.busyStart,end:DEFAULTS.busyEnd},...result.busy]},{now});
  assert.equal(report.fits.length,0);
  assert.deepEqual(report.changes.map(c=>[c.session.id,c.minutes]),[['127396-1930',15]]);
});

test('entire cancellation files never reoccupy time and mixed cancellation state is refused',()=>{
  assert.deepEqual(parseBusyICS(wrap('METHOD:CANCEL',sample)),{total:1,ignored:1,busy:[]});
  check(wrap('METHOD:CANCEL',event('STATUS:CONFIRMED','DTSTART:20270123T190000Z','DURATION:PT1H')),'invalid');
});
test('a declared calendar zone cannot silently move an unzoned event',()=>{
  const floating=event('DTSTART:20270123T103000','DURATION:PT45M');
  check(wrap('X-WR-TIMEZONE:Private secret',floating),'timezone');
  check(wrap('X-WR-TIMEZONE:America/New_York',floating),'timezone');
  assert.deepEqual(parseBusyICS(wrap('X-WR-TIMEZONE:Europe/Paris',floating)).busy,[busy('10:30','11:15')]);
  assert.deepEqual(parseBusyICS(wrap('X-WR-TIMEZONE:America/New_York',sample)).busy,[busy('20:00','20:45')]);
});
test('embedded definitions and calendar components are never mistaken for supported VEVENT times',()=>{
  check(wrap('BEGIN:VTIMEZONE','TZID:Europe/Paris','END:VTIMEZONE',sample),'timezone');
  check(wrap(sample,'BEGIN:VTODO','END:VTODO'),'unsupported');
  check(wrap(sample,'BEGIN:VEVENT','DTSTART:20270123T190000Z','END:VEVENT'),'unsupported');
  check(wrap(sample,'BEGIN:VEVENT','DTSTART;TZID=UTC:20270123T190000Z','DURATION:PT1H','END:VEVENT'),'invalid');
  check(wrap(sample,'BEGIN:VEVENT','DTSTART:20270123T190000Z','DTEND:20270123T190000Z','END:VEVENT'),'invalid');
  check(wrap(sample,'BEGIN:VEVENT','DTSTART:20270123T190000Z','DURATION:P2DT','END:VEVENT'),'invalid');
  check(wrap(sample,'BEGIN:VEVENT','DTSTART;VALUE=DATE:20270123','DURATION:PT1H','END:VEVENT'),'invalid');
});
test('ingestion bounds property headers and rejects malformed syntax without retaining event content',()=>{
  check(wrap(sample,'X-DETAIL;'+';'.repeat(40000)+':private secret'),'too_large');
  check(wrap(sample,'RRULE:FREQ=YEARLY'),'recurrence');
  check(wrap(sample,'\u0000private secret'),'invalid');
  check(wrap(sample,'\ufffdprivate secret'),'invalid');
});
test('no external reads, no private text, and no file mutation during matching or error reporting',t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw new Error('Unexpected external request');});
  const file=wrap(event('DTSTART:20270123T200500Z','DURATION:PT55M','UID:private secret',
    'SUMMARY:private secret','ATTACH:https://example.invalid/collect','LOCATION:private secret'));
  const parsed=parseBusyICS(file);
  const report=analyzePlan({...DEFAULTS,busy:[{start:'18:15',end:'19:15',note:'private secret'},...parsed.busy]},{now});
  assert.doesNotMatch(JSON.stringify({parsed,report}),/private secret|example\.invalid/);
  assert.equal(fetch.mock.callCount(),0);
});
