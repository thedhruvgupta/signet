// Test cases and their expected public outputs.
export const cases = {
  'takedown': {
    expected: { status: 'match', bounceId: 'bounce-v2' },
    changed: {
    upload: [[10, 64], [10.8, 67], [12.4, 71], [13.2, 70]],
  },
    changedExpected: { status: 'match', bounceId: 'original' },
  },
  'sync': {
    expected: { trackIds: ['track-a'], clearance: 'blocked' },
    changed: { brief: [0, 5] },
    changedExpected: { trackIds: ['track-b'], clearance: 'cleared' },
  },
  'samples': {
    expected: 'contains',
    changed: { stem: [5, -5, 5] },
    changedExpected: 'absent',
  },
  'mastering': {
    expected: 'warm',
    changed: { clip: [2, 2, 2] },
    changedExpected: 'flat',
  },
  'royalties': {
    expected: [{ id: 'artist', dollars: 6 }, { id: 'writer', dollars: 2 }],
    changed: { units: 1250 },
    changedExpected: [{ id: 'artist', dollars: 7.5 }, { id: 'writer', dollars: 2.5 }],
  },
  'vault': {
    expected: ['Night Ride'],
    changed: { heirMode: false },
    changedExpected: ['Night Ride', 'After Hours'],
  },
  'sealed-offer': {
    expected: 'deal',
    changed: { labelMaximum: 1200 },
    changedExpected: 'no-deal',
  },
  'royalty-audit': {
    expected: 'underpaid',
    changed: { statementTotal: 3 },
    changedExpected: 'correct',
  },
  'split-check': {
    expected: 'balanced',
    changed: { percents: [33.33, 33.33, 33.33] },
    changedExpected: 'unbalanced',
  },
  'lawsuit': {
    expected: 80,
    changed: { second: [3, 4] },
    changedExpected: 100,
  },
  'voice-clone': {
    expected: 'clone',
    changed: { upload: [1, 5] },
    changedExpected: 'human',
  },
  'ai-training': {
    expected: ['m2', 'm1'],
    changed: { trainingSetIds: ['m1'] },
    changedExpected: ['m1'],
  },
  'unclaimed-money': {
    expected: 27.1,
    changed: { writerSongIds: ['s2'] },
    changedExpected: 12,
  },
  'live-debut': {
    expected: ['s1'],
    changed: { recordingIds: ['s1', 's2'] },
    changedExpected: ['s2', 's1'],
  },
  'catalog-loan': {
    expected: 3200,
    changed: { monthlyStreams: 100000 },
    changedExpected: 5000,
  },
  'stream-fraud': {
    expected: 'bot',
    changed: { uniqueListeners: 70, meanGapSeconds: 40 },
    changedExpected: 'human',
  },
  'what-aired': {
    expected: ['b'],
    changed: { episodeCueIds: ['a'] },
    changedExpected: ['a'],
  },
  'tour-settlement': {
    expected: 6000,
    changed: { gross: 10000 },
    changedExpected: 5000,
  },
  'radius-clause': {
    expected: 'blocked',
    changed: { date: '2026-06-01' },
    changedExpected: 'allowed',
  },
  'societies': {
    expected: ['w2'],
    changed: { secondWorkIds: ['w1'] },
    changedExpected: ['w1'],
  },
  'ar-pass': {
    expected: { decision: 'pass', retained: false },
    changed: { demoScore: 80 },
    changedExpected: { decision: 'keep', retained: true },
  },
  'secret-lineup': {
    expected: 'busy',
    changed: { busyDates: ['2026-07-12'] },
    changedExpected: 'free',
  },
  'session-proof': {
    expected: 'in-master',
    changed: { masterPartHashes: ['stem-b'] },
    changedExpected: 'absent',
  },
  'sealed-ghost': {
    expected: 'sealed',
    changed: { dispute: true },
    changedExpected: 'Ada Doe',
  },
  'bootleg-merch': {
    expected: 'bootleg',
    changed: { photoHash: '5a00' },
    changedExpected: 'official',
  },
  'permission-check': {
    expected: 'allowed',
    changed: { licenseId: 'lic-42' },
    changedExpected: 'denied',
  },
} as const;
