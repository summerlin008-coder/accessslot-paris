import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CATALOG, verifyEvent } from '../public/engine/schedule.js';
import { compareRecord } from '../public/engine/verify.js';

const id = '127757';
const proof = CATALOG.evidence[id];
const hashed = ['description', 'lead_text', 'price_detail', 'date_description'];
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const record = { ...proof.fields, ...Object.fromEntries(hashed.map(k => [k, 'sample ' + k])) };
const fixture = { fields: proof.fields, sha256: Object.fromEntries(hashed.map(k => [k, hash(record[k])])) };

test('every public field, including age and booking text, is bound to the review', async () => {
  assert.deepEqual(await compareRecord({ ...record, unrelated: 1 }, fixture), []);
  for (const field of Object.keys(record)) {
    const changed = { ...record, [field]: 'updated' };
    const missing = { ...record };
    delete missing[field];
    assert.deepEqual(await compareRecord(changed, fixture), [field]);
    assert.deepEqual(await compareRecord(missing, fixture), [field]);
  }
});
test('evidence retains actual conflicting offsets while time conversion uses the Paris event page', () => {
  const Paris = new Intl.DateTimeFormat('en-GB', {
    timeZone: CATALOG.timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit'
  });
  for (const s of CATALOG.sessions) {
    const { fields, sha256 } = CATALOG.evidence[s.eventId];
    for (const key of hashed) assert.match(sha256[key], /^[a-f0-9]{64}$/);
    assert.ok(fields.occurrences.includes(s.date + 'T' + s.start + ':00+02:00_' + s.date + 'T' + s.end + ':00+02:00'));
    assert.ok(fields.date_start.endsWith('+00:00'));
    assert.equal(Paris.format(Date.parse(s.startUtc)), s.start);
    assert.equal(Paris.format(Date.parse(s.endUtc)), s.end);
    assert.ok(Date.parse(s.startUtc) < Date.parse(s.endUtc));
    assert.equal(s.venue, fields.address_name);
    assert.equal(s.sourceUrl, fields.url);
    assert.equal(s.titleFr, fields.title);
    assert.equal(s.free, fields.price_type === 'gratuit');
    for (const key of ['pmr', 'deaf', 'blind']) {
      assert.equal(s[key], fields[key] === null ? null : fields[key] === 1, s.id + ' ' + key);
    }
    assert.equal(s.signLanguage, fields.sign_language === null ? null : fields.sign_language === '1');
    assert.equal(s.bookingRequired, fields.access_type === 'obligatoire');
  }
});
test('single-event municipal GET has no cookies, referring page or private preferences', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ total_count: 1, results: [record] }));
  const result = await verifyEvent(id);
  assert.equal(result.status, 'changed');
  assert.equal(result.ok, false);
  assert.ok(Number.isFinite(Date.parse(result.checkedAt)));
  assert.match(result.message, /description/);
  assert.equal(request.mock.callCount(), 1);
  const [target, options] = request.mock.calls[0].arguments;
  const url = new URL(target);
  assert.equal(url.origin, 'https://opendata.paris.fr');
  assert.equal(url.pathname, '/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records');
  assert.equal(url.searchParams.get('where'), "id='127757'");
  assert.deepEqual([...url.searchParams.keys()].sort(), ['select', 'where']);
  assert.deepEqual(url.searchParams.get('select').split(',').sort(), Object.keys(record).sort());
  assert.equal(options.credentials, 'omit');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.redirect, 'error');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.body, undefined);
});
test('a missing, duplicate or mismatched city record cannot authorize a write', async t => {
  for (const envelope of [
    { total_count: 0, results: [] }, { total_count: 2, results: [record] },
    { total_count: 1, results: [record, record] }, { total_count: 1, results: [{ ...record, id: '128506' }] }
  ]) {
    const request = t.mock.method(globalThis, 'fetch', async () => Response.json(envelope));
    const result = await verifyEvent(id);
    assert.equal(result.ok, false);
    assert.equal(result.status, 'changed');
    request.mock.restore();
  }
});
test('API errors and unavailable evidence do not trigger fallback or expose server content', async t => {
  for (const [reply, expected] of [
    [() => new Response('secret text', { status: 429 }), /429/],
    [() => new Response('secret text', { status: 503 }), /503/],
    [() => new Response('secret text'), /response|data/i],
    [() => Response.json({}), /response|data/i],
    [() => { throw Error('secret text'); }, /connect|network|reach/i]
  ]) {
    const request = t.mock.method(globalThis, 'fetch', async () => reply());
    const result = await verifyEvent(id);
    assert.equal(result.status, 'unavailable');
    assert.equal(result.ok, false);
    assert.match(result.message, expected);
    assert.doesNotMatch(result.message, /secret text/);
    assert.equal(request.mock.callCount(), 1);
    request.mock.restore();
  }
});
test('a pre-aborted request makes no remote call', async t => {
  const request = t.mock.method(globalThis, 'fetch', () => {throw Error();});
  const result = await verifyEvent(id, { signal: AbortSignal.abort() });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.ok, false);
  assert.match(result.message, /cancel/i);
  assert.equal(request.mock.callCount(), 0);
});

test('a verification in flight responds to cancellation without a second attempt', async t => {
  const controller = new AbortController();
  const request = t.mock.method(globalThis, 'fetch', async (_url, { signal }) =>
    new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
  const pending = verifyEvent(id, { signal: controller.signal });
  controller.abort();
  const result = await pending;
  assert.equal(result.ok, false);
  assert.match(result.message, /cancel/i);
  assert.equal(request.mock.callCount(), 1);
});
test('a stalled connection has a local deadline and cannot authorize a write', async t => {
  let expire;
  const clock = t.mock.method(globalThis, 'setTimeout', (fn, milliseconds) => {
    assert.equal(milliseconds, 10_000);
    expire = fn;
  });
  t.mock.method(globalThis, 'fetch', async (_url, { signal }) =>
    new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))));
  const pending = verifyEvent(id);
  clock.mock.restore();
  expire();
  const result = await pending;
  assert.equal(result.ok, false);
  assert.equal(result.status, 'unavailable');
  assert.match(result.message, /timed out/i);
});
