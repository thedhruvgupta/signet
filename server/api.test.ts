import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { jobs } from './examples.ts';
import { cases } from './expected.ts';
import { createApi } from './index.ts';
import { envelope } from './jobs.ts';

const server = createApi();
let base: string;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  base = `http://127.0.0.1:${address.port}`;
});
after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

function post(path: string, body: unknown) {
  return fetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

test('GET /api/jobs publishes all templates and no expected results', async () => {
  const response = await fetch(`${base}/api/jobs`);
  assert.equal(response.status, 200);
  assert.equal(jobs.length, 26);
  assert.deepEqual(await response.json(), jobs.map(({ id, title, example }) => ({ id, title, example })));
});

for (const entry of jobs) {
  const job = { ...entry, ...cases[entry.id] };
  test(`POST /api/jobs/${job.id} computes both paths for original and changed input`, async () => {
    assert.notDeepEqual(job.expected, job.changedExpected);
    const inputs = [[job.example, job.expected], [{ ...job.example, ...job.changed }, job.changedExpected]] as const;
    for (const [body, expected] of inputs) {
      const response = await post(`/api/jobs/${job.id}`, body);
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.deepEqual(Object.keys(result).sort(), ['id', 'keptSecret', 'match', 'plaintext', 'sealed', 'title'].sort());
      assert.equal(result.id, job.id);
      assert.equal(result.title, job.title);
      assert.deepEqual(result.plaintext, expected);
      assert.deepEqual(result.sealed, expected);
      assert.equal(result.match, true);
      if (job.id === 'sealed-ghost' && expected !== 'sealed') assert.deepEqual(result.keptSecret, []);
      else assert(result.keptSecret.length > 0);
      assert(result.keptSecret.every((item: unknown) => typeof item === 'string'));
    }
  });
}

test('takedown survives time scaling, pitch shifts and excerpts and rejects another fingerprint', async () => {
  const { example } = jobs[0];
  for (const upload of [
    [[5, 61], [5.7, 66], [7.1, 68], [7.8, 65]],
    [[0, 56], [1, 61], [3, 63], [4, 60]],
    [[9, 75], [11.4, 77], [12.6, 74]],
  ]) {
    const result = await (await post('/api/jobs/takedown', { ...example, upload })).json();
    assert.deepEqual(result.plaintext, { status: 'match', bounceId: 'bounce-v2' });
    assert.deepEqual(result.sealed, result.plaintext);
  }
  const result = await (await post('/api/jobs/takedown', { ...example, upload: [[0, 61], [1, 61], [3, 61]] })).json();
  assert.deepEqual(result.plaintext, { status: 'no-match', bounceId: null });
  assert.deepEqual(result.sealed, result.plaintext);
});

test('match is false when the two result values disagree', () => {
  assert.equal(envelope('test', 'Test', { items: [1] }, { items: [2] }, []).match, false);
  assert.equal(envelope('test', 'Test', { items: [1] }, { items: [1] }, []).match, true);
});

test('both paths agree at similarity thresholds and half-cent rounding boundaries', async () => {
  const first = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
  const second = [1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1];
  const examples = [
    ['lawsuit', { first, second }, 13],
    ['voice-clone', { voiceprint: [3, 4], upload: [0, 5], minSimilarity: 80 }, 'clone'],
    ['voice-clone', { voiceprint: [3, 4], upload: [0, 5], minSimilarity: 80.01 }, 'human'],
    ['royalties', { units: 1, people: [{ id: 'artist', percent: 50, rate: 0.01 }] }, [{ id: 'artist', dollars: 0.01 }]],
    ['royalties', { units: 1, people: [{ id: 'artist', percent: 49.99, rate: 0.01 }] }, [{ id: 'artist', dollars: 0 }]],
    ['tour-settlement', { gross: 0.1, guarantee: 0, versusPercent: 5 }, 0.01],
  ] as const;
  for (const [id, input, expected] of examples) {
    const response = await post(`/api/jobs/${id}`, input);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.plaintext, expected);
    assert.deepEqual(result.sealed, expected);
    assert.equal(result.match, true);
  }
});

test('private job responses expose decisions and omit protected inputs', async () => {
  const cases = [
    ['sealed-offer', { artistMinimum: 12345.67, labelMaximum: 76543.21 }, ['12345.67', '76543.21']],
    ['catalog-loan', { monthlyStreams: 77123 }, ['77123']],
    ['sealed-ghost', { writerName: 'Private Writer', dispute: false }, ['Private Writer']],
    ['permission-check', { creatorUseId: 'unique-license', licenseId: 'unique-license', master: 'protected-master' },
      ['unique-license', 'protected-master']],
  ] as const;
  for (const [id, input, forbidden] of cases) {
    const response = await post(`/api/jobs/${id}`, input);
    assert.equal(response.status, 200);
    const body = await response.text();
    for (const value of forbidden) assert(!body.includes(value));
  }
  const disclosed = await (await post('/api/jobs/sealed-ghost', { writerName: 'Private Writer', dispute: true })).json();
  assert(!disclosed.keptSecret.includes('Writer name'));
});

test('marks assigns distinct identifiers across recipients and repeated target types', async () => {
  const targets = ['listener', 'dsp', 'plant', 'listener'];
  const results = await Promise.all(targets.map(async target => {
    const response = await post('/api/marks', { target });
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.equal(result.id, 'marks');
    assert.equal(result.target, target);
    assert.equal(result.match, true);
    assert.deepEqual(result.plaintext, { markId: result.markId, target });
    assert.deepEqual(result.sealed, result.plaintext);
    assert.match(result.markId, /^[a-f0-9-]{36}$/);
    return result.markId;
  }));
  assert.equal(new Set(results).size, targets.length);
});

test('localhost preflights work and arbitrary origins receive no CORS permission', async () => {
  for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:5173']) {
    const response = await fetch(`${base}/api/jobs/takedown`, { method: 'OPTIONS', headers: { Origin: origin } });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-methods'), 'GET, POST, OPTIONS');
  }
  const outside = await fetch(`${base}/api/jobs`, { headers: { Origin: 'https://example.com' } });
  assert.equal(outside.headers.get('access-control-allow-origin'), null);
});

test('bad JSON, values, paths, and methods produce JSON errors', async () => {
  const invalidJson = await fetch(`${base}/api/jobs/split-check`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
  });
  const responses = [
    [invalidJson, 400],
    [await post('/api/jobs/split-check', { percents: [999] }), 400],
    [await post('/api/jobs/lawsuit', { first: [0, 0], second: [1, 1] }), 400],
    [await post('/api/jobs/radius-clause', { ...jobs[18].example, date: '2026-02-30' }), 400],
    [await post('/api/marks', { target: 'website' }), 400],
    [await post('/api/jobs/missing', {}), 404],
    [await fetch(`${base}/api/jobs/split-check`), 405],
  ] as const;
  for (const [response, status] of responses) {
    assert.equal(response.status, status);
    assert.equal(typeof (await response.json()).error, 'string');
  }
});
