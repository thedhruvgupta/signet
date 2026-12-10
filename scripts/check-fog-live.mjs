import { isDeepStrictEqual, parseArgs } from 'node:util';
import { cases } from '../server/expected.ts';
import { jobs } from '../server/examples.ts';

const knownExamples = new Map(jobs.map(({ id, example }) => [id, example]));
const sampleIds = [...knownExamples.keys()];
const changedIds = ['takedown', 'split-check', 'sealed-offer'];
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const jobIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

const help = `Usage: node scripts/check-fog-live.mjs [--base-url URL] [--changed] [feature-id ...]

Runs all ${sampleIds.length} published samples through the local API, one at a time.
Pass feature IDs to run only those samples. With --changed, run only the
changed cases for takedown, split-check, and sealed-offer (or a subset).

Default API: http://[::1]:8787. --base-url accepts a loopback HTTP origin.
POSTs to a Fog-enabled API can consume Fog quota. Failed requests stop the run
without retries. Use --help to show this message without making requests.`;

function apiOrigin(value = 'http://[::1]:8787') {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'http:' || !loopbackHosts.has(url.hostname)
      || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('--base-url requires a loopback HTTP origin, such as http://127.0.0.1:8787');
  }
  return url.origin;
}

async function request(origin, path, input) {
  const post = input !== undefined;
  const response = await fetch(origin + path, {
    method: post ? 'POST' : 'GET',
    headers: post ? { 'Content-Type': 'application/json' } : undefined,
    body: post ? JSON.stringify(input) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(post ? 180_000 : 5_000),
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

async function loadSamples(origin, ids, fullRun) {
  const catalog = await request(origin, '/api/jobs');
  if (!Array.isArray(catalog)) throw new Error('GET /api/jobs did not return a catalog array');

  const examples = new Map();
  for (const entry of catalog) {
    if (typeof entry?.id !== 'string' || !entry.example
        || typeof entry.example !== 'object' || Array.isArray(entry.example)) {
      throw new Error('GET /api/jobs returned an invalid sample');
    }
    if (examples.has(entry.id)) throw new Error('GET /api/jobs returned a duplicate feature ID');
    examples.set(entry.id, entry.example);
  }
  for (const id of ids) {
    if (!examples.has(id)) throw new Error(`GET /api/jobs is missing ${id}`);
    if (!isDeepStrictEqual(examples.get(id), knownExamples.get(id))) {
      throw new Error(`GET /api/jobs returned an unexpected example for ${id}`);
    }
  }
  if (fullRun && examples.size !== sampleIds.length) {
    throw new Error(`GET /api/jobs must contain exactly ${sampleIds.length} samples`);
  }
  return examples;
}

function verifyResult(result, id, expected, seenJobIds) {
  if (result?.id !== id) throw new Error('response identified a different or missing feature');
  const receipt = result.execution;
  if (receipt?.backend !== 'fog') throw new Error('missing Fog execution receipt (possible local fallback)');

  const { jobIds, elapsedMs } = receipt;
  if (!Array.isArray(jobIds) || jobIds.length === 0
      || !jobIds.every(jobId => typeof jobId === 'string' && jobIdPattern.test(jobId))
      || !Number.isSafeInteger(elapsedMs) || elapsedMs < 0) {
    throw new Error('invalid Fog execution receipt');
  }
  for (const jobId of jobIds) {
    const normalized = jobId.toLowerCase();
    if (seenJobIds.has(normalized)) throw new Error(`repeated Fog job ID ${jobId}`);
    seenJobIds.add(normalized);
  }

  if (result.match !== true) throw new Error('match must be true');
  if (!isDeepStrictEqual(result.sealed, result.plaintext)) {
    throw new Error('sealed result differs from plaintext');
  }
  if (!isDeepStrictEqual(result.plaintext, expected)) {
    throw new Error('result differs from the fixture answer');
  }
  return receipt;
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      'base-url': { type: 'string' },
      changed: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(help);
    return;
  }

  const allowedIds = values.changed ? changedIds : sampleIds;
  const ids = positionals.length ? [...new Set(positionals)] : allowedIds;
  for (const id of ids) {
    if (!allowedIds.includes(id)) {
      const scope = values.changed ? ` (--changed supports ${changedIds.join(', ')})` : '';
      throw new Error(`Unknown feature ID ${JSON.stringify(id)}${scope}`);
    }
  }

  const origin = apiOrigin(values['base-url']);
  const examples = await loadSamples(origin, ids, !values.changed && positionals.length === 0);
  const seenJobIds = new Set();
  const runStart = performance.now();
  for (const id of ids) {
    const fixture = cases[id];
    const example = examples.get(id);
    const input = values.changed ? { ...example, ...fixture.changed } : example;
    const expected = values.changed ? fixture.changedExpected : fixture.expected;
    const label = values.changed ? `${id} (changed)` : id;
    const start = performance.now();
    try {
      const result = await request(origin, `/api/jobs/${id}`, input);
      const { jobIds, elapsedMs } = verifyResult(result, id, expected, seenJobIds);
      console.log(`${label} OK | Fog ${elapsedMs} ms | HTTP ${Math.round(performance.now() - start)} ms | ${jobIds.join(', ')}`);
    } catch (error) {
      throw new Error(`${label}: ${error.message}`, { cause: error });
    }
  }
  console.log(`FOG LIVE PASS | ${ids.length}/${ids.length} ${values.changed ? 'changed cases' : 'samples'} | ${seenJobIds.size} Fog jobs | ${Math.round(performance.now() - runStart)} ms`);
}

try {
  await main();
} catch (error) {
  console.error(`FOG LIVE FAIL | ${error.message}`);
  process.exitCode = 1;
}
