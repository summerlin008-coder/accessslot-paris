import { CATALOG } from './schedule.js';

export const MAX_ICS_BYTES = 1024 * 1024;
const DAY = 86400000;
const MAX_EVENTS = 2048;
export const MAX_BUSY = 256;
const messages = {
  invalid: 'This calendar is incomplete or malformed. Export a valid iCalendar 2.0 file.',
  too_large: 'Choose a UTF-8 calendar smaller than or equal to 1 MiB.',
  too_many: 'Too many events. Export a smaller date range.',
  timezone: 'Unsupported or ambiguous time zone. Export these times in UTC.',
  recurrence: 'Recurring events are unsupported. Export individual occurrences.',
  unsupported: 'Unsupported calendar feature. Export single events with explicit start and end times.'
};

function reject(code = 'invalid') {
  // Never interpolate event text, identifiers, URLs or the name of a file.
  throw Object.assign(new Error(messages[code]), {code});
}

function dateParts(value, allDay) {
  const match = (allDay ? /^(\d{4})(\d{2})(\d{2})$/ : /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i).exec(value);
  if (!match) reject();
  const [,year,month,day,hour='00',minute='00',second='00'] = match;
  const epoch = Date.UTC(+year,+month-1,+day,+hour,+minute,+second);
  if (+year < 1000 || +month < 1 || +month > 12 || +hour > 23 || +minute > 59 ||
      +second > 59 || new Date(epoch).getUTCDate() !== +day) reject();
  return epoch;
}

// Interpret a local wall clock using the runtime's IANA database. A gap or fold is
// ambiguous for scheduling, so the file must give an explicit UTC instant instead.
function clockResolver() {
  const formatters = new Map();
  return (wall,zone) => {
    if (zone === 'UTC') return wall;
    if (!formatters.has(zone)) {
      if (formatters.size >= 32) reject('too_many');
      if (!/^(GMT|[a-z_]+(?:\/[a-z0-9_+.-]+)+)$/i.test(zone) || zone.length > 96) reject('timezone');
      try {
        formatters.set(zone,new Intl.DateTimeFormat('en-GB',{
          timeZone:zone, hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',
          hour:'2-digit',minute:'2-digit',second:'2-digit'
        }));
      } catch { reject('timezone'); }
    }
    const formatter = formatters.get(zone);
    function local(instant) {
      const p=Object.fromEntries(formatter.formatToParts(instant).map(({type,value})=>[type,Number(value)]));
      return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
    }
    const possible = new Set();
    for (const probe of [wall-DAY,wall,wall+DAY]) {
      const instant = wall - (local(probe)-probe);
      if (local(instant) === wall) possible.add(instant);
    }
    if (possible.size !== 1) reject('timezone');
    return possible.values().next().value;
  };
}

function readDate({params,value},resolve) {
  const {VALUE, TZID} = params;
  const allDay = VALUE?.toUpperCase() === 'DATE';
  if (VALUE && !allDay && VALUE.toUpperCase() !== 'DATE-TIME') reject('unsupported');
  if (Object.keys(params).some(key=>key !== 'VALUE' && key !== 'TZID')) reject('unsupported');
  if (TZID && (allDay || /Z$/i.test(value))) reject();
  const wall = dateParts(value,allDay);
  const zone = /Z$/i.test(value) ? 'UTC' : TZID || CATALOG.timeZone;
  return {allDay,wall,zone,instant:resolve(wall,zone)};
}

function durationEnd(value,start,resolve) {
  const match = /^\+?P(?:(\d+)W|(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?)$/i.exec(value);
  if (!match || /T$/i.test(value) || (start.allDay && /T/i.test(value))) reject();
  const [,weeks,days,hours,minutes,seconds] = match.map(x => Number(x || 0));
  const calendarDays = weeks*7 + days;
  const elapsed = ((hours*60+minutes)*60+seconds)*1000;
  if (!Number.isSafeInteger(calendarDays) || !Number.isSafeInteger(elapsed) ||
      calendarDays > 366000 || elapsed > 366000*DAY) reject();
  return resolve(start.wall+calendarDays*DAY,start.zone)+elapsed;
}

function bounds(fields,resolve,method,zoneHint) {
  const status = fields.STATUS?.value.toUpperCase();
  const transparency = fields.TRANSP?.value.toUpperCase();
  if (status && !['CONFIRMED','TENTATIVE','CANCELLED'].includes(status)) reject();
  if (transparency && !['OPAQUE','TRANSPARENT'].includes(transparency)) reject();
  if (method === 'CANCEL') {
    if (status && status !== 'CANCELLED') reject();
    return null;
  }
  if (status==='CANCELLED' || transparency==='TRANSPARENT') return null;
  if (!fields.DTSTART || (fields.DTEND && fields.DURATION)) reject();
  if (zoneHint && zoneHint !== CATALOG.timeZone) {
    const floating = entry => entry && !entry.params.TZID && entry.params.VALUE?.toUpperCase() !== 'DATE' && !/Z$/i.test(entry.value);
    if (floating(fields.DTSTART) || floating(fields.DTEND)) reject('timezone');
  }
  const start = readDate(fields.DTSTART,resolve);
  let end;
  if (fields.DTEND) {
    const last = readDate(fields.DTEND,resolve);
    if (start.allDay !== last.allDay) reject();
    end = last.instant;
  } else if (fields.DURATION) end = durationEnd(fields.DURATION.value,start,resolve);
  else if (start.allDay) end = resolve(start.wall+DAY,start.zone);
  else reject('unsupported');
  if (!(end > start.instant)) reject();
  return [start.instant,end];
}

const timeFields = new Set(['DTSTART','DTEND','DURATION','STATUS','TRANSP']);
const repeats = new Set(['RRULE','EXRULE','RDATE','EXDATE','RECURRENCE-ID']);
const clock = minute => String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');

function readParams(parts,name) {
  const params = Object.create(null);
  if (parts.length && name !== 'DTSTART' && name !== 'DTEND') reject('unsupported');
  for (const part of parts) {
    const match = /^([a-z-]+)=(?:"([^"]+)"|([^"]+))$/i.exec(part);
    if (!match) reject();
    const key=match[1].toUpperCase();
    if (Object.hasOwn(params,key)) reject();
    params[key]=match[2] ?? match[3];
  }
  return params;
}

/**
 * Parse a bounded VEVENT subset locally and atomically. No callbacks, DOM, storage,
 * links or credentials. All-day and floating times belong to the Paris programme day.
 */
export function parseBusyICS(text) {
  if (typeof text !== 'string') reject();
  if (text.length > MAX_ICS_BYTES || new TextEncoder().encode(text).length > MAX_ICS_BYTES) reject('too_large');
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffd]|\r(?!\n)/.test(text)) reject();
  const input = text.replace(/^\ufeff/,'').replace(/\r\n/g,'\n').replace(/\n[ \t]/g,'');
  if ((input.match(/\n/g) || []).length > 40000) reject('too_large');
  const resolve = clockResolver();
  const midnight = dateParts(CATALOG.date.replaceAll('-',''),true);
  const start = resolve(midnight,CATALOG.timeZone), end = resolve(midnight+DAY,CATALOG.timeZone);
  const intervals = [];
  let mode = 'start', version=false, method='', zoneHint='', fields, total=0, ignored=0;
  for (const line of input.split('\n')) {
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon < 1) reject();
    if (colon > 4096) reject('too_large');
    const [token,...params] = line.slice(0,colon).split(';');
    if (!/^[a-z0-9-]+$/i.test(token)) reject();
    const name = token.toUpperCase();
    if (mode === 'end') reject();
    if (name === 'BEGIN' || name === 'END') {
      if (params.length) reject();
      const kind = line.slice(colon+1).toUpperCase();
      if (name === 'BEGIN') {
        if (kind === 'VTIMEZONE') reject('timezone');
        if (kind === 'VCALENDAR' && mode === 'start') mode='calendar';
        else if (kind === 'VEVENT' && mode === 'calendar') {
          if (++total > MAX_EVENTS) reject('too_many');
          fields=Object.create(null);
          mode='event';
        } else if (kind === 'VALARM' && mode === 'event') mode='alarm';
        else if (['VCALENDAR','VEVENT','VALARM'].includes(kind)) reject();
        else reject('unsupported');
      } else if (kind === 'VALARM' && mode === 'alarm') mode='event';
      else if (kind === 'VEVENT' && mode === 'event') {
        const span = bounds(fields,resolve,method,zoneHint);
        if (!span || span[1] <= start || span[0] >= end) ignored++;
        else intervals.push([Math.max(0,Math.floor((span[0]-start)/60000)),Math.min(1440,Math.ceil((span[1]-start)/60000))]);
        fields=null;
        mode='calendar';
      } else if (kind === 'VCALENDAR' && mode === 'calendar') mode='end';
      else reject();
      continue;
    }
    if (mode === 'start') reject();
    if (mode === 'alarm') continue;
    if (repeats.has(name)) reject('recurrence');
    if (name==='FREEBUSY') reject('unsupported');
    if (name==='VERSION') {
      if (mode !== 'calendar' || version || line.slice(colon+1) !== '2.0') reject();
      version=true;
    } else if (name==='METHOD') {
      if (mode !== 'calendar' || method || total) reject();
      method=line.slice(colon+1).toUpperCase();
      if (!['PUBLISH','REQUEST','CANCEL'].includes(method)) reject('unsupported');
    } else if (name === 'X-WR-TIMEZONE') {
      if (mode !== 'calendar' || zoneHint || total || colon+1 === line.length) reject();
      zoneHint = line.slice(colon+1);
    } else if (name==='CALSCALE' && line.slice(colon+1).toUpperCase()!=='GREGORIAN') reject('unsupported');
    else if (timeFields.has(name)) {
      if (mode!=='event' || fields[name] || colon+1===line.length) reject();
      fields[name]={params:readParams(params,name),value:line.slice(colon+1)};
    }
    // All other values, including title, address, notes and attachments, are discarded.
  }
  if (!version || !total || mode!=='end') reject();
  const merged = [];
  for (const [a,b] of intervals.sort((left,right)=>left[0]-right[0])) {
    const tail=merged.at(-1);
    if (tail && a<=tail[1]) tail[1]=Math.max(tail[1],b);
    else merged.push([a,b]);
  }
  if (merged.length>MAX_BUSY) reject('too_many');
  return {total,ignored,busy:merged.map(([a,b])=>({start:clock(a),end:clock(b),locked:true}))};
}
