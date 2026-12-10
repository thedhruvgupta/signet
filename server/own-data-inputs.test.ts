import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as inputs from '../web/src/work/inputs.ts';
import { jobs } from './examples.ts';
import { runJob } from './jobs.ts';

function form(id: string) {
  const job = jobs.find(job => job.id === id)!;
  const fields = inputs.caseFields(job);
  const draft = Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, inputs.blank(field)]));
  return { fields, draft };
}

test('planned and performed songs keep commas, quotes, and case through to the set report', () => {
  const { fields, draft } = form('live-debut');
  draft.setlistIds = inputs.readListCsv('\uFEFFArtist,TITLE\r\nUs,"Come On, ""Now"""\r\nUs,Opener', ['id', 'title']).join('\n');
  draft.recordingIds = 'Come On, "Now"\nEncore';
  const payload = inputs.readCasePayload('live-debut', draft, fields);
  assert.equal(payload.includeBreakdown, true);
  assert.deepEqual(runJob('live-debut', payload).sealed, {
    matched: ['Come On, "Now"'], missing: ['Opener'], added: ['Encore'],
  });
});

test('cue, society, and training lists prefer IDs and accept editable one-per-line values', () => {
  for (const [id, first, second, headers] of [
    ['what-aired', 'licensedCueIds', 'episodeCueIds', ['id', 'title']],
    ['societies', 'firstWorkIds', 'secondWorkIds', ['id']],
    ['ai-training', 'masterIds', 'trainingSetIds', ['id']],
  ] as const) {
    const { fields, draft } = form(id);
    draft[first] = inputs.readListCsv('title,ID\nTheme,"Work, 1"\nAlternate,like-this', headers).join('\n');
    draft[second] = 'Work, 1\nLike-this';
    const expected = id === 'what-aired' ? { matched: ['Work, 1'], missing: ['like-this'], added: ['Like-this'] } : ['Work, 1'];
    assert.deepEqual(runJob(id, inputs.readCasePayload(id, draft, fields)).sealed, expected);
  }
});

test('booking forms accept dates from CSV and manual entry', () => {
  const { fields, draft } = form('secret-lineup');
  draft.holdDates = inputs.readListCsv('date\n2027-06-10\n2027-06-12', ['date']).join('\n');
  draft.busyDates = '2027-06-10';
  assert.deepEqual(runJob('secret-lineup', inputs.readCasePayload('secret-lineup', draft, fields)).sealed, {
    conflictingDates: ['2027-06-10'], clearDates: ['2027-06-12'],
  });
});

test('single-column imports reject wrong headers, ragged rows, and values spanning lines', () => {
  assert.throws(() => inputs.readListCsv('song\nFirst Light', ['id', 'title']), /id or title/);
  assert.throws(() => inputs.readListCsv('title\nFirst, Light', ['id', 'title']), /data row 1/);
  assert.throws(() => inputs.readListCsv('title\n"First\nLight"', ['id', 'title']), /one line/);
  assert.throws(() => inputs.readListCsv('id,id\n1,2', ['id']), /header/);
  assert.throws(() => inputs.readListCsv('id\n', ['id']), /1 and 128/);
});

test('settlement requires a choice and sends zero for blank optional amounts', () => {
  const { fields, draft } = form('tour-settlement');
  Object.assign(draft, { gross: '1000.25', guarantee: '100', versusPercent: '25' });
  assert.throws(() => inputs.readCasePayload('tour-settlement', draft, fields), /percentage basis/i);
  draft.percentageBasis = 'gross';
  assert.deepEqual(inputs.readCasePayload('tour-settlement', draft, fields), {
    gross: 1000.25, guarantee: 100, versusPercent: 25, deductibleExpenses: 0, advance: 0,
    percentageBasis: 'gross', includeBreakdown: true,
  });
  Object.assign(draft, { percentageBasis: 'net', deductibleExpenses: '200.23', advance: '50.01' });
  const result = runJob('tour-settlement', inputs.readCasePayload('tour-settlement', draft, fields)).sealed;
  assert.deepEqual(result, {
    grossDollars: 1000.25, deductibleExpensesDollars: 200.23, percentageBasis: 'net', percentageBaseDollars: 800.02,
    versusPercent: 25, guaranteeDollars: 100, percentageDollars: 200.01, settlementDollars: 200.01,
    advanceDollars: 50.01, remainingBalanceDollars: 150,
  });
});

test('existing statement imports preserve header requirements, row shape, and manual comma lists', () => {
  for (const [id, source, expected] of [
    ['royalties', 'rate,note,id,percent\r\n0.008,example,artist,75', { id: 'artist', percent: '75', rate: '0.008' }],
    ['royalty-audit', 'streams,rate\n1000,0.001', { streams: '1000', rate: '0.001' }],
    ['unclaimed-money', 'id,dollars\ns1,25.03', { id: 's1', dollars: '25.03' }],
  ] as const) {
    const csv = inputs.csvFields[id];
    assert.deepEqual(inputs.readCsv(source, csv.headers), [expected]);
    assert.throws(() => inputs.readCsv('id\nonly-id', csv.headers), /column headers/);
  }
  const { fields, draft } = form('unclaimed-money');
  draft.writerSongIds = 's1,s2\ns3';
  assert.deepEqual(inputs.readCasePayload('unclaimed-money', draft, fields).writerSongIds, ['s1', 's2', 's3']);
});
