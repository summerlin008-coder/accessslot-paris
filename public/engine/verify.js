import catalog from './catalog.js';

const ENDPOINT = 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records';
const result = (status, message) => ({
  ok: status === 'verified', status, message, checkedAt: new Date().toISOString()
});

async function digest(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

// Untrusted HTML is hashed, never rendered or sent to an agent.
export async function compareRecord(record, proof) {
  const diffs = Object.keys(proof.fields).filter(key => record[key] !== proof.fields[key]);
  for (const [key, expected] of Object.entries(proof.sha256)) {
    const value = record[key];
    if ((value !== null && typeof value !== 'string') || await digest(value) !== expected) {
      diffs.push(key);
    }
  }
  return diffs;
}

/** Only call after consent. The lookup sends one allowlisted public event ID. */
export async function verifyEvent(eventId, { signal } = {}) {
  if (typeof eventId !== 'string' || !Object.prototype.hasOwnProperty.call(catalog.evidence, eventId)) {
    return result('unavailable', 'Select a reviewed event.');
  }
  const cancelled = () => result('unavailable', 'City data check cancelled.');
  if (signal?.aborted) return cancelled();
  const proof = catalog.evidence[eventId];
  const url = new URL(ENDPOINT);
  url.searchParams.set('where', "id='" + eventId + "'");
  url.searchParams.set('select', [...Object.keys(proof.fields), ...Object.keys(proof.sha256)].join(','));
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, 10000);
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const response = await fetch(url.href, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store'
    });
    if (!response.ok) return result('unavailable', 'Paris Data returned HTTP ' + response.status + '. Retry the check.');
    const data = await response.json();
    if (!Number.isInteger(data?.total_count) || !Array.isArray(data.results)) {
      return result('unavailable', 'Unexpected Paris Data response. Retry the check.');
    }
    if (data.total_count !== 1 || data.results.length !== 1 || data.results[0]?.id !== eventId) {
      return result('changed', 'Paris Data no longer returns one matching record.');
    }
    if (!globalThis.crypto?.subtle) return result('unavailable', 'Use HTTPS or localhost to check city data.');
    const diffs = await compareRecord(data.results[0], proof);
    if (controller.signal.aborted) return cancelled();
    if (diffs.length) return result('changed', 'City record changed (' + diffs.join(', ') + '). Review the listing.');
    return result('verified', 'The reviewed fields match Paris Data. Availability is unconfirmed.');
  } catch (error) {
    if (signal?.aborted) return cancelled();
    if (controller.signal.aborted) return result('unavailable', 'Paris Data timed out. Retry the check.');
    if (error instanceof SyntaxError) return result('unavailable', 'Invalid Paris Data response. Retry the check.');
    return result('unavailable', 'Unable to reach Paris Data. Check your connection and retry.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
