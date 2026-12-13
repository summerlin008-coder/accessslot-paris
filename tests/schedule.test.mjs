import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CATALOG, DEFAULTS, evaluate, calendar, verifyEvent } from '../public/engine/schedule.js';

// Keep these dates fixed so reviewers can reproduce the cases after reading night.
const now = Date.parse('2026-12-13T15:00:00Z');
const [early, late, cabin, music, workshop] = CATALOG.sessions;
const check = (session, overrides = {}, at = now) => evaluate(session, { ...DEFAULTS, ...overrides }, at);
const has = (result, code) => {
  assert.equal(result.eligible, false);
  assert.ok(result.reasons.some(r => r.code === code && r.message), JSON.stringify(result.reasons));
};

test('downloadable ODbL catalog matches the frozen in-app records', async () => {
  const data = JSON.parse(await readFile(new URL('../public/engine/catalog.json', import.meta.url)));
  assert.deepEqual(CATALOG, data);
  assert.match(data.license, /opendatacommons.org\/licenses\/odbl\/1-0/);
  assert.equal(data.timeZone, 'Europe/Paris');
  assert.equal(data.date, '2027-01-23');
  assert.deepEqual(data.sessions.map(s => s.id), ['127757-1830','127757-2000','127775-1830','127396-1930','128506-1830']);
  assert.throws(() => { early.pmr = false; }, TypeError);
  assert.throws(() => { CATALOG.sessions.pop(); }, TypeError);
  assert.doesNotMatch(JSON.stringify(data), /<p |@paris\.fr|mailto:/i);
  for (const session of data.sessions) {
    assert.ok(session.sourceUrl.endsWith(session.eventId));
    assert.ok(session.venueUrl.startsWith('https://www.paris.fr/lieux/'));
    assert.equal(session.updatedAt, data.evidence[session.eventId].fields.updated_at);
    assert.equal(session.bookingRequired, session.booking === 'required');
  }
});

test('an adult can swap after a 45-minute overlap to a 45-minute gap', () => {
  has(check(early), 'overlap');
  assert.equal(check(early).overlapMinutes, 45);
  assert.equal(check(early).gapMinutes, 0);
  assert.equal(check(late).gapMinutes, 45);
  assert.equal(check(late).overlapMinutes, 0);
  assert.deepEqual(check(late).reasons, []);
  assert.deepEqual(CATALOG.sessions.filter(s => check(s).eligible), [late]);
});
test('an eight-year-old rules out the later session, leaving no default match', () => {
  const family = { childAge: 8 };
  has(check(late, family), 'age');
  assert.deepEqual(check(early, family).reasons.map(r => r.code), ['overlap']);
  assert.ok(CATALOG.sessions.every(s => !check(s, family).eligible));
});
test('session-specific age limits are inclusive and apply to every attendee', () => {
  const free = { busyStart: '12:00', busyEnd: '13:00' };
  for (const s of [early, late]) {
    assert.ok(check(s, { ...free, childAge: s.minAge, adultAge: s.maxAge }).eligible);
    has(check(s, { ...free, childAge: s.minAge - 1 }), 'age');
    has(check(s, { ...free, adultAge: s.maxAge + 1 }), 'age');
  }
});
test('the story cabin requires both an adult and a child aged 5–11', () => {
  const free = { busyStart: '15:10', busyEnd: '18:00', signLanguage: true };
  has(check(cabin, free), 'child_required');
  for (const childAge of [5, 8, 11]) assert.ok(check(cabin, { ...free, childAge }).eligible);
  for (const childAge of [4, 12]) has(check(cabin, { ...free, childAge }), 'age');
});
test('hearing access cannot substitute for sign-language reception', () => {
  assert.equal(late.deaf, true);
  assert.equal(late.signLanguage, false);
  has(check(late, { signLanguage: true }), 'sign_language');
  assert.equal(music.signLanguage, null);
  assert.equal(music.booking, 'recommended');
  assert.equal(music.deaf, null);
  const result = check(music, { signLanguage: true });
  has(result, 'sign_language_unknown');
  has(result, 'buffer');
  assert.equal(result.gapMinutes, 15);
  assert.ok(check(music, { bufferMinutes: 15 }).eligible);
});
test('explicit PMR denial differs from missing evidence', () => {
  const free = { busyStart: '12:00', busyEnd: '13:00' };
  assert.equal(workshop.pmr, false);
  has(check(workshop, free), 'pmr');
  assert.ok(check(workshop, { ...free, pmr: false }).eligible);
  has(check({ ...late, pmr: null }), 'pmr_unknown');
});
test('overlaps use the intersection, not the entire busy period or session', () => {
  assert.equal(check(late, { busyEnd: '20:02' }).overlapMinutes, 2);
  assert.equal(check(late, { busyStart: '20:03', busyEnd: '20:05' }).overlapMinutes, 2);
  assert.equal(check(late, { busyStart: '20:44', busyEnd: '21:45' }).overlapMinutes, 1);
});
test('buffer is symmetric, with exact boundaries allowed', () => {
  for (const [busyStart, busyEnd] of [['18:15','19:30'], ['21:15','23:00']]) {
    const result = check(late, { busyStart, busyEnd });
    assert.ok(result.eligible);
    assert.equal(result.gapMinutes, 30);
    has(check(late, { busyStart, busyEnd, bufferMinutes: 31 }), 'buffer');
  }
  assert.ok(check(late, { busyEnd: '20:00', bufferMinutes: 0 }).eligible);
  has(check(late, { busyEnd: '20:00' }), 'buffer');
  assert.ok(check(late, { busyStart: '20:45', busyEnd: '21:00', bufferMinutes: 0 }).eligible);
});
test('reject invalid or ambiguous form input instead of weakening constraints', () => {
  for (const invalid of [
    { busyStart: '9:01' }, { busyStart: '18:60' }, { busyEnd: '24:00' },
    { busyEnd: '18:15' }, { busyEnd: '01:00' }, { busyStart: null },
    { bufferMinutes: -1 }, { bufferMinutes: 1441 }, { bufferMinutes: 0.5 },
    { adultAge: 17 }, { adultAge: NaN }, { adultAge: 126 }, { childAge: 18 },
    { childAge: -1 }, { childAge: '8' }, { childAge: undefined },
    { pmr: 'false' }, { signLanguage: 0 }
  ]) has(check(late, invalid), 'invalid');
  has(check(late, {}, Number.NaN), 'invalid');
  has(evaluate(late, {}, now), 'invalid');
});
test('a session closes at start time, even when the event has a later session', () => {
  const atEarlyStart = Date.parse('2027-01-23T17:30Z');
  has(check(early, {}, atEarlyStart), 'expired');
  assert.ok(check(late, {}, atEarlyStart).eligible);
  assert.ok(check(late, {}, Date.parse('2027-01-23T18:59:59Z')).eligible);
  has(check(late, {}, Date.parse('2027-01-23T19:00Z')), 'expired');
});
test('altered local times, source attributes or ages require review before use', () => {
  for (const change of [
    { startUtc: '2027-01-23T18:00:00Z' }, { start: '19:00' }, { minAge: 0 },
    { minAge: null }, { signLanguage: true }, { id: 'unknown' }, { bookingRequired: false },
    { sourceUrl: 'https://example.org/' }, { date: '2027-01-24' }
  ]) {
    const forged = { ...late, ...change };
    has(check(forged), 'unverified');
    assert.throws(() => calendar(forged, now));
  }
});
test('iCalendar exports UTC for the confirmed Paris wall times and no private inputs', () => {
  const text = calendar(late, now);
  const unfolded = text.replace(/\r\n /g, '');
  assert.equal(unfolded.split('BEGIN:VEVENT').length, 2);
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  for (const line of text.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.doesNotMatch(text.replaceAll('\r\n',''), /[\r\n]/);
  for (const fragment of ['DTSTART:20270123T190000Z','DTEND:20270123T194500Z',
    'DTSTAMP:20261213T150000Z', 'STATUS:TENTATIVE', 'CLASS:PRIVATE', 'Europe/Paris',
    late.sourceUrl, late.venue, 'Ville de Paris', 'Reservation required', CATALOG.dataset,
    CATALOG.license, CATALOG.retrievedAt.slice(0,10)]) assert.ok(unfolded.includes(fragment), fragment);
  assert.doesNotMatch(unfolded, /ATTENDEE|ORGANIZER|18:15|19:15|busyStart|childAge|pmr|VALARM/i);
  assert.ok(calendar(music, now).replace(/\r\n /g, '').includes('Reservation recommended'));
  assert.throws(() => calendar(early, Date.parse(early.startUtc)));
  assert.throws(() => calendar(late, NaN));
});
test('online verification rejects unknown identifiers before requesting data', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw Error('Unexpected request'); });
  for (const id of ['127757-1830', 127757, '127757 OR 1', '__proto__', 'toString', null]) {
    const result = await verifyEvent(id);
    assert.equal(result.ok, false);
    assert.equal(result.status, 'unavailable');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('one-minute commitments anywhere in the day block only the session and its requested margins', () => {
  const time = minutes => new Date(minutes * 60000).toISOString().slice(11, 16);
  for (const bufferMinutes of [0, 1, 15, 30, 90, 1440]) {
    for (let start = 0; start < 1439; start++) {
      const prefs = { busyStart: time(start), busyEnd: time(start + 1), bufferMinutes };
      const withinMargin = start >= 1200 - bufferMinutes && start < 1245 + bufferMinutes;
      assert.equal(check(late, prefs).eligible, !withinMargin, JSON.stringify(prefs));
    }
  }
});
test('permission and age filters can remove candidates but cannot invent a new session', () => {
  const free = { busyStart: '10:30', busyEnd: '11:00', pmr: false };
  for (const childAge of [null, 0, 5, 8, 11, 12, 17]) {
    for (const session of CATALOG.sessions) {
      const prefs = { ...free, childAge };
      const unconstrained = check(session, prefs);
      const withPMR = check(session, { ...prefs, pmr: true });
      const withSign = check(session, { ...prefs, signLanguage: true });
      assert.equal(withPMR.eligible, unconstrained.eligible && session.pmr === true);
      assert.equal(withSign.eligible, unconstrained.eligible && session.signLanguage === true);
    }
  }
});
test('calendar UID is stable per slot and no extra fields can be injected', () => {
  const ids = new Set();
  for (const slot of CATALOG.sessions) {
    const uid = calendar(slot, now).match(/^UID:(.*)$/m)[1];
    ids.add(uid);
    const text = calendar({ ...slot, freeText: '\r\nATTENDEE:injected' }, now + 3600000);
    assert.ok(text.includes('UID:' + uid));
    assert.doesNotMatch(text, /injected/);
    assert.throws(() => calendar({ ...slot, title: slot.title + '\r\nATTENDEE:injected' }, now));
  }
  assert.equal(ids.size, CATALOG.sessions.length);
});
