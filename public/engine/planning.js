import { CATALOG, evaluate } from './schedule.js';
import { MAX_BUSY } from './busy-calendar.js';
export { MAX_BUSY, MAX_ICS_BYTES, parseBusyICS } from './busy-calendar.js';

const clock = value => String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
function minutes(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? +value.slice(0,2) * 60 + +value.slice(3) : NaN;
}

// Keep the caller's indexes, never copy event descriptions or other metadata.
function normalize(prefs) {
  if (!prefs || typeof prefs !== 'object') return null;
  if ('allowReservation' in prefs && typeof prefs.allowReservation !== 'boolean') return null;
  const list = 'busy' in prefs ? prefs.busy : [{ start: prefs.busyStart, end: prefs.busyEnd }];
  if (!Array.isArray(list) || list.length > MAX_BUSY) return null;
  const busy = [];
  for (const item of list) {
    const { start, end, locked = false } = item ?? {};
    const a = minutes(start), b = end === '24:00' ? 1440 : minutes(end);
    if (!(a < b) || typeof locked !== 'boolean') return null;
    busy.push({ a, b, locked });
  }
  return busy;
}

function inspect(session, prefs, busy, now) {
  const result = { eligible: false, reasons: [], gapMinutes: null, overlapMinutes: 0, conflicts: [] };
  if (!busy) {
    result.reasons.push({code:'invalid',message:'Check all busy intervals. Use one Paris day.'});
    return result;
  }
  // Reuse every single-session invariant. Replace only the time decision below.
  const check = evaluate(session, { ...prefs, busyStart: '00:00', busyEnd: '00:01' }, now);
  result.reasons = check.reasons.filter(r => r.code !== 'buffer' && r.code !== 'overlap');
  if (result.reasons.some(r => r.code === 'invalid' || r.code === 'unverified')) return result;
  if (prefs.allowReservation === false && session.bookingRequired) {
    result.reasons.push({code:'booking',message:'This session requires a reservation.'});
  }
  const start = minutes(session.start), end = minutes(session.end);
  const cuts = [];
  busy.forEach(({a,b}, index) => {
    const left = Math.max(start,a), right = Math.min(end,b);
    const overlapMinutes = Math.max(0,right-left);
    const gapMinutes = Math.max(0,start-b,a-end);
    result.gapMinutes = Math.min(result.gapMinutes ?? Infinity, gapMinutes);
    if (overlapMinutes) cuts.push([left,right]);
    if (overlapMinutes || gapMinutes < prefs.bufferMinutes) {
      result.conflicts.push({index,code:overlapMinutes ? 'overlap' : 'buffer',overlapMinutes,gapMinutes});
    }
  });
  // A minute blocked by two commitments is still one lost minute.
  let cursor = start;
  for (const [left,right] of cuts.sort((a,b) => a[0]-b[0])) {
    result.overlapMinutes += Math.max(0,right - Math.max(cursor,left));
    cursor = Math.max(cursor,right);
  }
  if (result.overlapMinutes) {
    result.reasons.unshift({code:'overlap',message:result.overlapMinutes+' min overlap with your plans.'});
  } else if (result.conflicts.length) {
    result.reasons.unshift({code:'buffer',message:result.gapMinutes+' min free. You need '+prefs.bufferMinutes+' min.'});
  }
  result.eligible = result.reasons.length === 0;
  return result;
}

export function evaluatePlan(session, prefs, now = Date.now()) {
  return inspect(session, prefs, normalize(prefs), now);
}

// On this single reviewed evening Paris has no clock change.
const first = CATALOG.sessions[0];
const midnight = Date.parse(first.startUtc) - minutes(first.start) * 60000;

/** No writes. Return exact matches and independently rechecked, one-boundary counterproposals. */
export function analyzePlan(prefs, { now = Date.now(), blockedEventIds = [], maxMinutes = 30 } = {}) {
  const busy = normalize(prefs);
  const fits = [], changes = [];
  if (!busy || !Number.isInteger(maxMinutes) || maxMinutes < 0 || maxMinutes > 1440) return { fits, changes };
  const blocked = new Set(blockedEventIds);
  for (const session of CATALOG.sessions) {
    if (blocked.has(session.eventId)) continue;
    const before = inspect(session,prefs,busy,now);
    if (before.eligible) { fits.push(session); continue; }
    if (before.reasons.length !== 1 || before.conflicts.length !== 1) continue;
    const {index,code:reason} = before.conflicts[0];
    const {a,b,locked} = busy[index];
    if (locked) continue;
    // A single edited interval can fit only before the padded start or after the padded end.
    const choices = [
      ['end', b, minutes(session.start)-prefs.bufferMinutes],
      ['start', a, minutes(session.end)+prefs.bufferMinutes]
    ];
    for (const [edge,old,next] of choices) {
      const delta = Math.abs(next-old);
      if (next <= a || next >= b || delta > maxMinutes || midnight + Math.min(old,next)*60000 <= now) continue;
      const proposed = busy.map(({a,b,locked}) => locked
        ? { start:clock(a),end:clock(b),locked:true } : { start:clock(a),end:clock(b) });
      proposed[index][edge] = clock(next);
      const after = evaluatePlan(session,{...prefs,busy:proposed},now);
      if (after.eligible) changes.push({
        session,index,edge,from:clock(old),to:clock(next),minutes:delta,reason,before,after,busy:proposed
      });
    }
  }
  changes.sort((a,b) => a.minutes-b.minutes);
  return { fits, changes };
}
