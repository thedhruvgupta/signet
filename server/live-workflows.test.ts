import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { InputError } from './input.ts';

// Run Fog's real arithmetic plan and replay with an offline worker for the encrypted operands.
const transport = new URL('./fog-transport.ts', import.meta.url);
const fogArithmetic = new URL('./fog-arithmetic.ts', import.meta.url);
const offlineWorker = `data:text/javascript,${encodeURIComponent(`
  export { FogError } from ${JSON.stringify(transport.href)};
  export async function computeOnFog(differences, products) {
    return {
      difference: differences.map(([left, right]) => left - right),
      product: products.map(([left, right]) => left * right),
      receipt: { backend: 'fog', jobIds: ['test-worker'], elapsedMs: 0 },
    };
  }
`)}`;
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === fogArithmetic.href && specifier === './fog-transport.ts') {
      return { shortCircuit: true, url: offlineWorker };
    }
    return nextResolve(specifier, context);
  },
});
const { runJob, runFogJob } = await import('./jobs.ts');
hook.deregister();

const setlist = {
  setlistIds: ['First Light', 'catalog-song-7', 'Second Wind', 'catalog-song-7'],
  recordingIds: ['Encore', 'catalog-song-7', 'First Light', 'Encore'],
};
const deal = { gross: 1000.25, guarantee: 100, versusPercent: 25 };

test('live show checks preserve legacy output and disclosure', () => {
  const debut = runJob('live-debut', setlist);
  assert.deepEqual(debut.sealed, ['First Light', 'catalog-song-7']);
  assert.deepEqual(debut.keptSecret, ['Setlist and recording IDs outside the intersection']);
  const settlement = runJob('tour-settlement', deal);
  assert.equal(settlement.sealed, 250.06);
  assert.deepEqual(settlement.keptSecret, ['Gross and negotiated terms']);
  assert.equal(runJob('tour-settlement', { ...deal, guarantee: 300 }).sealed, 300);
});

test('live-debut returns deduplicated setlist differences in input order', async () => {
  const input = { ...setlist, includeBreakdown: true };
  const expected = { matched: ['First Light', 'catalog-song-7'], missing: ['Second Wind'], added: ['Encore'] };
  const result = runJob('live-debut', input);
  assert.deepEqual(result.sealed, expected);
  assert.deepEqual(result.plaintext, expected);
  assert.deepEqual(result.keptSecret, []);
  const fog = await runFogJob('live-debut', input);
  assert.deepEqual(fog.sealed, expected);
  assert.deepEqual(fog.execution?.jobIds, ['test-worker']);
  assert.deepEqual(runJob('live-debut', { ...input, setlistIds: [] }).sealed, {
    matched: [], missing: [], added: ['Encore', 'catalog-song-7', 'First Light'],
  });
});

test('tour-settlement compares the guarantee with the agreed gross or net share', () => {
  const input = { ...deal, deductibleExpenses: 200.23, advance: 50.01, includeBreakdown: true };
  const result = runJob('tour-settlement', { ...input, percentageBasis: 'net' });
  assert.deepEqual(result.sealed, {
    grossDollars: 1000.25,
    deductibleExpensesDollars: 200.23,
    percentageBasis: 'net',
    percentageBaseDollars: 800.02,
    versusPercent: 25,
    guaranteeDollars: 100,
    percentageDollars: 200.01,
    settlementDollars: 200.01,
    advanceDollars: 50.01,
    remainingBalanceDollars: 150,
  });
  assert.deepEqual(result.keptSecret, []);
  const gross = runJob('tour-settlement', { ...input, percentageBasis: 'gross', guarantee: 300, advance: 310.03 });
  assert.deepEqual(gross.sealed, {
    grossDollars: 1000.25,
    deductibleExpensesDollars: 200.23,
    percentageBasis: 'gross',
    percentageBaseDollars: 1000.25,
    versusPercent: 25,
    guaranteeDollars: 300,
    percentageDollars: 250.06,
    settlementDollars: 300,
    advanceDollars: 310.03,
    remainingBalanceDollars: -10.03,
  });
});

test('cue reconciliation keeps both kinds of unmatched entry and supports legacy callers', async () => {
  const input = { licensedCueIds: ['opening', 'main-theme', 'opening'], episodeCueIds: ['opening', 'new-end'] };
  assert.deepEqual(runJob('what-aired', input).sealed, ['opening']);
  const report = { matched: ['opening'], missing: ['main-theme'], added: ['new-end'] };
  assert.deepEqual(runJob('what-aired', { ...input, includeBreakdown: true }).sealed, report);
  assert.deepEqual((await runFogJob('what-aired', { ...input, includeBreakdown: true })).sealed, report);
});

test('booking checks return the exact conflicting dates without showing unrelated busy dates', async () => {
  const input = { holdDates: ['2027-05-16', '2027-05-15', '2027-05-16'], busyDates: ['2027-05-15', '2027-07-19'] };
  assert.equal(runJob('secret-lineup', input).sealed, 'busy');
  assert.equal(runJob('secret-lineup', { ...input, busyDates: [] }).sealed, 'free');
  const report = { conflictingDates: ['2027-05-15'], clearDates: ['2027-05-16'] };
  assert.deepEqual(runJob('secret-lineup', { ...input, includeBreakdown: true }).sealed, report);
  assert.deepEqual((await runFogJob('secret-lineup', { ...input, includeBreakdown: true })).sealed, report);
  assert.throws(() => runJob('secret-lineup', { ...input, holdDates: ['2027-02-29'] }), /real date/);
});

test('tour-settlement rounds the half-cent once, with the same Fog result', async () => {
  const input = { gross: 0.12, guarantee: 0, deductibleExpenses: 0.02, percentageBasis: 'net', advance: 0.01, includeBreakdown: true };
  for (const [versusPercent, share, balance] of [[4.99, 0, -0.01], [5, 0.01, 0]] as const) {
    const body = { ...input, versusPercent };
    const expected = {
      grossDollars: 0.12, deductibleExpensesDollars: 0.02,
      percentageBasis: 'net', percentageBaseDollars: 0.1, versusPercent,
      guaranteeDollars: 0, percentageDollars: share, settlementDollars: share,
      advanceDollars: 0.01, remainingBalanceDollars: balance,
    };
    const result = runJob('tour-settlement', body);
    assert.deepEqual(result.plaintext, expected);
    assert.deepEqual(result.sealed, expected);
    const fog = await runFogJob('tour-settlement', body);
    assert.deepEqual(fog.sealed, expected);
    assert.deepEqual(fog.execution?.jobIds, ['test-worker']);
  }
});

test('live show checks reject malformed or ambiguous terms', () => {
  for (const body of [
    { ...setlist, includeBreakdown: 'true' },
    { ...setlist, includeBreakdown: true, recordingIds: [9] },
    { ...setlist, includeBreakdown: true, setlistIds: [' '] },
  ]) assert.throws(() => runJob('live-debut', body), InputError);
  for (const body of [
    { ...deal, includeBreakdown: null },
    { ...deal, deductibleExpenses: 5 },
    { ...deal, deductibleExpenses: 0.001, percentageBasis: 'net' },
    { ...deal, deductibleExpenses: 1100, percentageBasis: 'net' },
    { ...deal, percentageBasis: 'adjusted' },
    { ...deal, advance: null },
    { ...deal, advance: -0.01 },
  ]) assert.throws(() => runJob('tour-settlement', body), InputError);
});
