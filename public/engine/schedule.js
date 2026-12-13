import catalog from './catalog.js';

function freezeData(data) {
  if (!data || typeof data !== 'object') return data;
  for (const value of Object.values(data)) freezeData(value);
  return Object.freeze(data);
}

export const CATALOG = freezeData(catalog);
export const DEFAULTS = Object.freeze({
  busyStart: '18:15', busyEnd: '19:15', bufferMinutes: 30,
  adultAge: 35, childAge: null, pmr: true, signLanguage: false
});

export { verifyEvent } from './verify.js';

// A partner can point to a reviewed ID. It cannot replace any of its facts.
function reviewed(session) {
  const saved = CATALOG.sessions.find(s => s.id === session?.id);
  return saved && Object.keys(saved).every(k => saved[k] === session[k]) ? saved : null;
}

function minutes(time) {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

const integer = (x, min, max) => Number.isInteger(x) && min <= x && x <= max;
const validNow = now => Number.isFinite(now) && Number.isFinite(new Date(now).getTime());

/** Pure check for a single Paris evening. Booking and online availability are separate checks. */
export function evaluate(session, prefs, now = Date.now()) {
  const reasons = [];
  const result = { eligible: false, reasons, overlapMinutes: 0, gapMinutes: 0 };
  const reject = (code, message) => reasons.push({ code, message });
  const { busyStart, busyEnd, adultAge, childAge, bufferMinutes, pmr, signLanguage } = prefs ?? {};
  const from = minutes(busyStart);
  const to = minutes(busyEnd);
  if (!(from < to) || !integer(bufferMinutes, 0, 1440) || !integer(adultAge, 18, 125)
    || !(childAge === null || integer(childAge, 0, 17))
    || typeof pmr !== 'boolean' || typeof signLanguage !== 'boolean' || !validNow(now)) {
    reject('invalid', 'Check the times, ages, access settings and buffer. Use one Paris day.');
    return result;
  }

  if (pmr && session?.pmr == null) reject('pmr_unknown', 'Reduced-mobility access is unconfirmed.');
  if (signLanguage && session?.signLanguage == null) reject('sign_language_unknown', 'Sign-language reception is unconfirmed.');
  const slot = reviewed(session);
  if (!slot) {
    reject('unverified', 'The session no longer matches the reviewed data.');
    return result;
  }
  if (now >= Date.parse(slot.startUtc)) reject('expired', 'This session has already started.');

  // Same calendar day with no clock change. Touching endpoints have a zero-minute gap.
  const start = minutes(slot.start);
  const end = minutes(slot.end);
  result.overlapMinutes = Math.max(0, Math.min(to, end) - Math.max(from, start));
  result.gapMinutes = Math.max(0, start - to, from - end);
  if (result.overlapMinutes > 0) {
    reject('overlap', result.overlapMinutes + ' min overlap with your plans.');
  } else if (result.gapMinutes < bufferMinutes) {
    reject('buffer', result.gapMinutes + ' min free. You need ' + bufferMinutes + ' min.');
  }

  const { minAge, maxAge, childOnly } = slot;
  const allowed = age => age >= minAge && (maxAge === null || age <= maxAge);
  if (childOnly && childAge === null) {
    reject('child_required', 'For children aged ' + minAge + '–' + maxAge + ' with an adult.');
  } else if ((!childOnly && !allowed(adultAge)) || (childAge !== null && !allowed(childAge))) {
    const range = maxAge === null ? minAge + '+' : minAge + '–' + maxAge;
    reject('age', (childOnly ? 'Children must be aged ' : 'For ages ') + range + '.');
  }
  if (pmr && slot.pmr === false) reject('pmr', 'The venue lists no reduced-mobility access.');
  if (signLanguage && slot.signLanguage === false) reject('sign_language', 'Sign-language reception is unavailable.');
  result.eligible = reasons.length === 0;
  return result;
}

function escapeText(text) {
  return text.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');
}

// RFC 5545 §3.1 counts UTF-8 octets, including continuation spaces.
function fold(line) {
  const encoder = new TextEncoder();
  let out = '';
  let width = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (width + bytes > 75) {
      out += '\r\n ';
      width = 1;
    }
    out += ch;
    width += bytes;
  }
  return out;
}

const stamp = value => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

/** Serialize a local plan only. The caller owns user confirmation and a fresh source check. */
export function calendar(session, now = Date.now()) {
  const slot = reviewed(session);
  if (!slot || !validNow(now) || now >= Date.parse(slot.startUtc)) {
    throw new RangeError('Choose a reviewed session that has not started.');
  }
  const { timeZone, publisher, datasetName, dataset, license, retrievedAt } = CATALOG;
  const description = [
    slot.titleFr, slot.start + '–' + slot.end + ' ' + timeZone,
    'Reservation ' + slot.booking + '. No booking made. Confirm details with the venue.',
    publisher + ' • ' + datasetName, dataset, 'ODbL 1.0 ' + license,
    'Source snapshot ' + retrievedAt
  ].join('\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AccessSlot Paris//Reading night//EN',
    'BEGIN:VEVENT', 'UID:' + slot.date + '-' + slot.id + '@accessslot.invalid',
    'DTSTAMP:' + stamp(now), 'DTSTART:' + stamp(slot.startUtc), 'DTEND:' + stamp(slot.endUtc),
    'SUMMARY:' + escapeText(slot.title), 'LOCATION:' + escapeText(slot.venue + ', ' + slot.address),
    'DESCRIPTION:' + escapeText(description), 'URL:' + slot.sourceUrl, 'STATUS:TENTATIVE',
    'CLASS:PRIVATE', 'END:VEVENT', 'END:VCALENDAR', ''
  ].map(fold).join('\r\n');
}
