import { isDeepStrictEqual } from 'node:util';
import { direct, sealed } from './arithmetic.ts';
import type { Arithmetic, Fingerprint } from './arithmetic.ts';
import { jobs } from './examples.ts';
import { evaluateOnFog } from './fog-arithmetic.ts';
import { FogError } from './fog-transport.ts';
import { evaluateRecording } from './recording.ts';
import {
  InputError, amount, boolean, count, date, list, nonzero, object, percent, rate,
  sameDimension, scaled, text, texts, token, vector,
} from './input.ts';

export type JobId = typeof jobs[number]['id'];
type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Evaluate = (math: Arithmetic) => Json;
type Job = {
  evaluate(body: Record<string, unknown>): Evaluate;
  keptSecret: string[] | ((body: Record<string, unknown>) => string[]);
};

function fingerprint(value: unknown, label: string): Fingerprint {
  const landmarks = list(value, label, 3, 128).map(point => {
    const [time, pitch] = list(point, label, 2, 2);
    return [
      scaled(time, `${label} time`, 100, 0, 86_400),
      scaled(pitch, `${label} pitch`, 100, -120, 240),
    ] as const;
  });
  if (landmarks.some(([time], index) => index > 0 && time <= landmarks[index - 1][0])) {
    throw new InputError(`${label} times must increase`);
  }
  return landmarks;
}

function recording(value: unknown, label: string) {
  const row = object(value, label);
  return { id: text(row.id, `${label} id`), points: fingerprint(row.fingerprint, `${label} fingerprint`) };
}

function sharedIds(leftKey: string, rightKey: string): Job['evaluate'] {
  return body => {
    const left = texts(body[leftKey], leftKey);
    const right = texts(body[rightKey], rightKey);
    return math => math.intersection(left, right);
  };
}

function compareLists(body: Record<string, unknown>, leftKey: string, rightKey: string): Evaluate {
  const left = texts(body[leftKey], leftKey);
  const right = [...new Set(texts(body[rightKey], rightKey))];
  const breakdown = body.includeBreakdown === undefined ? false : boolean(body.includeBreakdown, 'includeBreakdown');
  return math => {
    const matched = math.intersection(left, right);
    if (!breakdown) return matched;
    const shared = new Set(matched);
    return {
      matched,
      missing: [...new Set(left)].filter(value => !shared.has(value)),
      added: right.filter(value => !shared.has(value)),
    };
  };
}

function equalHash(value: unknown, label: string): string {
  const hash = text(value, label);
  if (!/^[\da-f]+$/i.test(hash)) throw new InputError(`${label} must be hexadecimal`);
  return hash;
}

function checkThreshold(value: unknown, fallback: number): number {
  return value === undefined ? fallback : scaled(value, 'minSimilarity', 100, 0.01, 100);
}

function evaluateCatalogLoan(body: Record<string, unknown>): Evaluate {
  const monthlyStreams = count(body.monthlyStreams, 'monthlyStreams');
  return math => {
    const valuation = [
      { startsAt: 100_000, centsPerStream: 5 },
      { startsAt: 10_000, centsPerStream: 4 },
      { startsAt: 0, centsPerStream: 2 },
    ];
    const rate = valuation.find(band => math.atLeast(monthlyStreams, band.startsAt))!.centsPerStream;
    return math.roundProduct(monthlyStreams, rate, 1) / 100;
  };
}

const calculators: Record<JobId, Job> = {
  takedown: {
    evaluate(body) {
      if ('referenceFrames' in body || 'clipFrames' in body) return evaluateRecording(body);
      const master = recording(body.master, 'master');
      const bounces = list(body.bounces ?? [], 'bounces', 0, 32).map(item => recording(item, 'bounce'));
      const upload = fingerprint(body.upload, 'upload');
      return math => {
        const match = [...bounces, master].find(candidate => math.fingerprint(candidate.points, upload));
        return match ? { status: 'match', bounceId: match.id } : { status: 'no-match', bounceId: null };
      };
    },
    keptSecret: body => 'referenceFrames' in body || 'clipFrames' in body
      ? ['Reference audio fingerprint', 'Clip audio fingerprint']
      : ['Master landmarks', 'Upload landmarks'],
  },
  sync: {
    evaluate(body) {
      const brief = nonzero(vector(body.brief, 'brief'), 'brief');
      const threshold = checkThreshold(body.minSimilarity, 8000);
      const catalog = list(body.catalog, 'catalog').map(item => {
        const track = object(item, 'track');
        const features = nonzero(vector(track.vector, 'track vector'), 'track vector');
        sameDimension(brief, features, 'brief and track');
        return { id: text(track.id, 'track id'), features, brands: texts(track.brands ?? [], 'brands').map(token) };
      });
      const banned = body.brandBanList === undefined ? undefined : texts(body.brandBanList, 'brandBanList').map(token);
      return (math): Json => {
        const fit = catalog.filter(track => math.atLeastCosine(brief, track.features, threshold));
        const trackIds = fit.map(track => track.id);
        if (banned === undefined) return { trackIds };
        const blocked = fit.some(track => math.intersection(track.brands, banned).length > 0);
        return { trackIds, clearance: blocked ? 'blocked' : 'cleared' };
      };
    },
    keptSecret: ['Brief and track vectors', 'Brand ban list'],
  },
  samples: {
    evaluate(body) {
      if ('referenceFrames' in body || 'clipFrames' in body) return evaluateRecording(body);
      const beat = vector(body.beat, 'beat', 256);
      const stem = nonzero(vector(body.stem, 'stem', 256), 'stem');
      const threshold = checkThreshold(body.minSimilarity, 9800);
      if (boolean(body.includeEvidence ?? false, 'includeEvidence')) {
        const windows = Array.from({ length: Math.max(0, beat.length - stem.length + 1) },
          (_, index) => beat.slice(index, index + stem.length));
        return math => ({
          threshold: threshold / 100,
          windows: windows.map((values, index) => ({ start: index + 1, score: math.similarity(values, stem),
            passes: math.atLeastCosine(values, stem, threshold) })),
        });
      }
      return math => {
        const contains = beat.some((_, index) => index + stem.length <= beat.length
          && math.atLeastCosine(beat.slice(index, index + stem.length), stem, threshold));
        return contains ? 'contains' : 'absent';
      };
    },
    keptSecret: body => 'referenceFrames' in body || 'clipFrames' in body
      ? ['Beat and sample fingerprints'] : ['Beat and stem features'],
  },
  mastering: {
    evaluate(body) {
      const clip = vector(body.clip, 'clip');
      const presets = list(body.presets, 'presets', 3, 3).map(item => {
        const preset = object(item, 'preset');
        const gains = vector(preset.gains, 'preset gains');
        sameDimension(clip, gains, 'clip and preset gains');
        return { id: text(preset.id, 'preset id'), gains };
      });
      return math => {
        const ranked = presets.map(preset => ({ ...preset, cost: math.masteringCost(clip, preset.gains) }));
        return ranked.reduce((winner, preset) => preset.cost < winner.cost ? preset : winner).id;
      };
    },
    keptSecret: ['Clip band energies', 'Preset gains'],
  },
  royalties: {
    evaluate(body) {
      const units = count(body.units, 'units');
      const people = list(body.people, 'people', 1).map(value => {
        const row = object(value, 'person');
        return { id: text(row.id, 'person id'), share: percent(row.percent, 'person percent'), unitRate: rate(row.rate) };
      });
      return math => people.map(person => ({
        id: person.id, dollars: math.royaltyCents(units, person.unitRate, person.share) / 100,
      }));
    },
    keptSecret: ['Shares and per-unit rates'],
  },
  vault: {
    evaluate(body) {
      const query = texts(body.query, 'query', 1).map(token);
      const heirMode = boolean(body.heirMode ?? false, 'heirMode');
      const catalog = list(body.catalog, 'catalog').map(value => {
        const row = object(value, 'catalog entry');
        const approvals = row.heirApprovals === undefined ? [] : list(row.heirApprovals, 'heirApprovals', 3, 3)
          .map(approval => Number(boolean(approval, 'heir approval')));
        return { title: text(row.title, 'title'), tags: texts(row.tags, 'tags').map(token), approvals };
      });
      return math => catalog.filter(item => (!heirMode || math.atLeast(math.sum(item.approvals), 2))
        && query.every(term => item.tags.some(tag => math.matches(term, tag))))
        .map(item => item.title);
    },
    keptSecret: ['Unreleased titles', 'Catalog tags', 'Heir votes'],
  },
  'sealed-offer': {
    evaluate(body) {
      const minimum = amount(body.artistMinimum, 'artistMinimum');
      const maximum = amount(body.labelMaximum, 'labelMaximum');
      return math => math.atLeast(maximum, minimum) ? 'deal' : 'no-deal';
    },
    keptSecret: ['Artist minimum', 'Label maximum'],
  },
  'royalty-audit': {
    evaluate(body) {
      const statement = amount(body.statementTotal, 'statementTotal');
      const breakdown = boolean(body.includeBreakdown ?? false, 'includeBreakdown');
      const lines = list(body.streamCounts, 'streamCounts').map(value => {
        const row = object(value, 'stream count');
        return { streams: count(row.streams, 'streams'), rate: rate(row.rate) };
      });
      return math => {
        const expected = math.sum(lines.map(row => math.roundProduct(row.streams, row.rate, 10_000)));
        const status = math.atLeast(statement, expected) ? 'correct' : 'underpaid';
        return breakdown ? {
          status,
          statementDollars: statement / 100,
          expectedDollars: expected / 100,
          shortfallDollars: Math.max(0, expected - statement) / 100,
        } : status;
      };
    },
    keptSecret: ['Statement total', 'Stream counts and rates'],
  },
  'split-check': {
    evaluate(body) {
      const claims = list(body.percents, 'percents', 1).map(value => percent(value, 'claimed percent'));
      const breakdown = boolean(body.includeBreakdown ?? false, 'includeBreakdown');
      return math => {
        const total = math.sum(claims);
        const status = math.equals(total, 10_000) ? 'balanced' : 'unbalanced';
        return breakdown ? { status, totalPercent: total / 100 } : status;
      };
    },
    keptSecret: ['Individual claimed percentages'],
  },
  lawsuit: {
    evaluate(body) {
      const first = nonzero(vector(body.first, 'first'), 'first');
      const second = nonzero(vector(body.second, 'second'), 'second');
      sameDimension(first, second, 'first and second');
      return math => math.similarity(first, second);
    },
    keptSecret: ['Original feature vectors'],
  },
  'voice-clone': {
    evaluate(body) {
      if ('referenceFrames' in body || 'clipFrames' in body) return evaluateRecording(body);
      const voiceprint = nonzero(vector(body.voiceprint, 'voiceprint'), 'voiceprint');
      const upload = nonzero(vector(body.upload, 'upload'), 'upload');
      sameDimension(voiceprint, upload, 'voiceprint and upload');
      const threshold = checkThreshold(body.minSimilarity, 9500);
      if (boolean(body.includeEvidence ?? false, 'includeEvidence')) {
        return math => ({ score: math.similarity(voiceprint, upload), threshold: threshold / 100,
          passes: math.atLeastCosine(voiceprint, upload, threshold) });
      }
      return math => math.atLeastCosine(voiceprint, upload, threshold) ? 'clone' : 'human';
    },
    keptSecret: body => 'referenceFrames' in body || 'clipFrames' in body
      ? ['Reference vocal and clip fingerprints'] : ['Voiceprint and upload vector'],
  },
  'ai-training': {
    evaluate: sharedIds('masterIds', 'trainingSetIds'),
    keptSecret: ['Master and training IDs outside the intersection'],
  },
  'unclaimed-money': {
    evaluate(body) {
      const writerSongIds = texts(body.writerSongIds, 'writerSongIds');
      const pool = list(body.pool, 'pool').map(value => {
        const entry = object(value, 'pool entry');
        return { id: text(entry.id, 'entry id'), cents: amount(entry.dollars, 'entry dollars') };
      });
      return math => {
        const matchingIds = new Set(math.intersection(writerSongIds, pool.map(row => row.id)));
        return math.sum(pool.filter(row => matchingIds.has(row.id)).map(row => row.cents)) / 100;
      };
    },
    keptSecret: ['Other pool records', 'Writer song list'],
  },
  'live-debut': {
    evaluate: body => compareLists(body, 'setlistIds', 'recordingIds'),
    keptSecret: body => body.includeBreakdown === true ? [] : ['Setlist and recording IDs outside the intersection'],
  },
  'catalog-loan': {
    evaluate: evaluateCatalogLoan,
    keptSecret: ['Monthly streams', 'Valuation table'],
  },
  'stream-fraud': {
    evaluate(body) {
      const plays = count(body.plays, 'plays');
      const listeners = scaled(body.uniqueListeners, 'uniqueListeners', 1, 0, plays);
      const gap = scaled(body.meanGapSeconds, 'meanGapSeconds', 100, 0, 86_400);
      return math => math.fraud(plays, listeners, gap) ? 'bot' : 'human';
    },
    keptSecret: ['Play features'],
  },
  'what-aired': {
    evaluate: body => compareLists(body, 'licensedCueIds', 'episodeCueIds'),
    keptSecret: body => body.includeBreakdown === true ? [] : ['Episode and license IDs outside the intersection'],
  },
  'tour-settlement': {
    evaluate(body) {
      const gross = amount(body.gross, 'gross');
      const guarantee = amount(body.guarantee, 'guarantee');
      const share = percent(body.versusPercent, 'versusPercent');
      const breakdown = body.includeBreakdown === undefined ? false : boolean(body.includeBreakdown, 'includeBreakdown');
      const expenses = body.deductibleExpenses === undefined ? 0 : amount(body.deductibleExpenses, 'deductibleExpenses');
      const advance = body.advance === undefined ? 0 : amount(body.advance, 'advance');
      const basis = body.percentageBasis === undefined && expenses === 0 ? 'gross' : body.percentageBasis;
      if (basis !== 'gross' && basis !== 'net') {
        throw new InputError('percentageBasis must be gross or net. Choose the agreed basis when entering expenses.');
      }
      if (basis === 'net' && expenses > gross) {
        throw new InputError('deductibleExpenses cannot exceed gross for a net deal');
      }
      return math => {
        const percentageBase = basis === 'net' && expenses ? math.sum([gross, -expenses]) : gross;
        const percentageCents = math.roundProduct(percentageBase, share, 10_000);
        const settlement = math.atLeast(guarantee, percentageCents) ? guarantee : percentageCents;
        const balance = advance ? math.sum([settlement, -advance]) : settlement;
        if (!breakdown) return balance / 100;
        return {
          grossDollars: gross / 100,
          deductibleExpensesDollars: expenses / 100,
          percentageBasis: basis,
          percentageBaseDollars: percentageBase / 100,
          versusPercent: share / 100,
          guaranteeDollars: guarantee / 100,
          percentageDollars: percentageCents / 100,
          settlementDollars: settlement / 100,
          advanceDollars: advance / 100,
          remainingBalanceDollars: balance / 100,
        };
      };
    },
    keptSecret: body => body.includeBreakdown === true ? [] : ['Gross and negotiated terms'],
  },
  'radius-clause': {
    evaluate(body) {
      const city = token(text(body.city, 'city'));
      const show = date(body.date, 'date');
      const window = object(body.window, 'window');
      const cities = texts(window.cities, 'window cities').map(token);
      const start = date(window.start, 'window start');
      const end = date(window.end, 'window end');
      if (end < start) throw new InputError('window end must be on or after window start');
      return math => math.inWindow(show, start, end) && cities.some(value => math.matches(city, value))
        ? 'blocked' : 'allowed';
    },
    keptSecret: ['Exclusivity dates and city list'],
  },
  societies: {
    evaluate: sharedIds('firstWorkIds', 'secondWorkIds'),
    keptSecret: ['Work IDs outside the intersection'],
  },
  'ar-pass': {
    evaluate(body) {
      const score = percent(body.demoScore, 'demoScore');
      const threshold = percent(body.threshold, 'threshold');
      return math => {
        const retained = math.atLeast(score, threshold);
        return { decision: retained ? 'keep' : 'pass', retained };
      };
    },
    keptSecret: ['Demo score', 'Private threshold'],
  },
  'secret-lineup': {
    evaluate(body) {
      const holds = list(body.holdDates, 'holdDates').map(value => date(value, 'hold date'));
      const busy = list(body.busyDates, 'busyDates').map(value => date(value, 'busy date'));
      const breakdown = body.includeBreakdown === undefined ? false : boolean(body.includeBreakdown, 'includeBreakdown');
      return math => {
        const conflictingDates = math.intersection(holds, busy);
        if (!breakdown) return conflictingDates.length ? 'busy' : 'free';
        const conflicts = new Set(conflictingDates);
        return { conflictingDates, clearDates: [...new Set(holds)].filter(day => !conflicts.has(day)) };
      };
    },
    keptSecret: body => body.includeBreakdown === true ? ['Other artist calendar dates'] : ['Festival hold dates', 'Artist calendar'],
  },
  'session-proof': {
    evaluate(body) {
      const stems = texts(body.stemHashes, 'stemHashes', 1);
      const parts = texts(body.masterPartHashes, 'masterPartHashes');
      return math => stems.every(stem => parts.some(part => math.matches(stem, part))) ? 'in-master' : 'absent';
    },
    keptSecret: ['Stem and master-part hashes'],
  },
  'sealed-ghost': {
    evaluate(body) {
      const writerName = text(body.writerName, 'writerName');
      const dispute = Number(boolean(body.dispute, 'dispute'));
      return math => math.equals(dispute, 1) ? writerName : 'sealed';
    },
    keptSecret: body => body.dispute === true ? [] : ['Writer name'],
  },
  'bootleg-merch': {
    evaluate(body) {
      const design = equalHash(body.designHash, 'designHash');
      const photo = equalHash(body.photoHash, 'photoHash');
      if (design.length !== photo.length) throw new InputError('designHash and photoHash must have the same length');
      const maxErrors = body.maxBitErrors === undefined ? Math.floor(design.length * 4 * 0.1)
        : scaled(body.maxBitErrors, 'maxBitErrors', 1, 0, design.length * 4);
      return math => math.nearHash(design, photo, maxErrors) ? 'bootleg' : 'official';
    },
    keptSecret: ['Design and photo hashes'],
  },
  'permission-check': {
    evaluate(body) {
      const use = text(body.creatorUseId, 'creatorUseId');
      const license = text(body.licenseId, 'licenseId');
      return math => math.matches(use, license) ? 'allowed' : 'denied';
    },
    keptSecret: ['Use and license IDs', 'Master recording'],
  },
};

export function envelope(id: string, title: string, plaintext: Json, sealed: Json, keptSecret: string[]) {
  return { id, title, plaintext, sealed, match: isDeepStrictEqual(plaintext, sealed), keptSecret };
}

export function catalog() {
  return jobs.map(({ id, title, example }) => ({ id, title, example }));
}

function prepareJob(id: string, input: unknown) {
  const entry = jobs.find(job => job.id === id);
  if (!entry) throw new InputError('Unknown job', 404);
  const job = calculators[entry.id];
  const body = object(input, 'Request body');
  const evaluate = job.evaluate(body);
  const hidden = typeof job.keptSecret === 'function' ? job.keptSecret(body) : job.keptSecret;
  return { entry, evaluate, hidden };
}

export function runJob(id: string, input: unknown) {
  const { entry, evaluate, hidden } = prepareJob(id, input);
  return envelope(entry.id, entry.title, evaluate(direct), evaluate(sealed), hidden);
}

export async function runFogJob(id: string, input: unknown, signal?: AbortSignal) {
  const { entry, evaluate, hidden } = prepareJob(id, input);
  const plaintext = evaluate(direct);
  const encrypted = await evaluateOnFog(evaluate, signal);
  const result = envelope(entry.id, entry.title, plaintext, encrypted.result, hidden);
  if (!result.match) throw new FogError('Fog and the local reference returned different answers.');
  return { ...result, execution: encrypted.execution };
}
