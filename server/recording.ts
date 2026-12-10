import type { Arithmetic } from './arithmetic.ts';
import { InputError, boolean, list, scaled } from './input.ts';

const frameSeconds = 0.032;
const maxCandidates = 3;
const maxChecks = 160;
const maxAnchorOccurrences = 80;
const minimumMatches = 16;
const minimumDistinctMatches = 6;
const minimumMatchSpan = 20;
const minimumMatchFraction = 0.55;

type Score = {
  status: 'match' | 'no-match';
  alignmentSeconds: number | null;
  matchingFrames: number;
  comparedFrames: number;
};

const emptyResult: Score = {
  status: 'no-match', alignmentSeconds: null, matchingFrames: 0, comparedFrames: 0,
};

function readFrames(value: unknown, label: string, maxFrames: number) {
  return list(value, label, 1, maxFrames)
    .map(frame => scaled(frame, label + ' entry', 1, 0, 0xffffffff));
}

function candidateOffsets(reference: number[], clip: number[]) {
  const positions = new Map<number, number[]>();
  reference.forEach((token, i) => {
    if (!token) return;
    const same = positions.get(token);
    if (same) same.push(i);
    else positions.set(token, [i]);
  });

  const lastOffset = reference.length - clip.length;
  const votes = new Int32Array(lastOffset + 1);
  clip.forEach((token, i) => {
    const same = positions.get(token);
    if (!same || same.length > maxAnchorOccurrences) return;
    for (const j of same) {
      const offset = j - i;
      if (offset >= 0 && offset <= lastOffset) votes[offset]++;
    }
  });

  const ranked = Array.from(votes, (count, offset) => ({
    offset,
    count,
    nearby: count + (votes[offset - 1] ?? 0) + (votes[offset + 1] ?? 0),
  })).filter(vote => vote.count > 0)
    .sort((a, b) => b.nearby - a.nearby || b.count - a.count || a.offset - b.offset);
  const offsets: number[] = [];
  for (const candidate of ranked) {
    if (offsets.some(offset => Math.abs(offset - candidate.offset) <= 1)) continue;
    offsets.push(candidate.offset);
    if (offsets.length === maxCandidates) break;
  }
  return offsets;
}

export function evaluateRecording(body: Record<string, unknown>) {
  const reference = readFrames(body.referenceFrames, 'Reference fingerprint', 9000);
  const clip = readFrames(body.clipFrames, 'Clip fingerprint', 1400);
  const includeEvidence = boolean(body.includeEvidence ?? false, 'includeEvidence');
  if (clip.length > reference.length) {
    throw new InputError('The clip must be no longer than the reference recording.');
  }

  const informative = clip.flatMap((token, i) => token ? [{ token, i }] : []);
  function report(score: Score, candidateCount: number) {
    return includeEvidence ? { ...score, evidence: {
      referenceFrameCount: reference.length,
      clipFrameCount: clip.length,
      usableClipFrames: informative.length,
      candidateCount,
      minimumMatchingFrames: minimumMatches,
      minimumMatchPercent: Math.round(minimumMatchFraction * 100),
    } } : score;
  }
  if (informative.length < minimumMatches) return () => report(emptyResult, 0);
  const positions = informative.length <= maxChecks ? informative : Array.from({ length: maxChecks }, (_, i) =>
    informative[Math.floor(i * (informative.length - 1) / (maxChecks - 1))]);
  const offsets = candidateOffsets(reference, clip);
  const candidates = offsets.map(offset => ({
    offset,
    comparisons: positions.map(({ token, i }) => ({
      token: String(token), i, neighbors: reference.slice(Math.max(0, offset + i - 1), offset + i + 2)
        .filter(Boolean).map(String),
    })),
  }));

  return (math: Arithmetic) => {
    let best = emptyResult;
    for (const { offset, comparisons } of candidates) {
      let matchingFrames = 0;
      let start = Infinity;
      let end = -1;
      const distinct = new Set<string>();
      for (const { token, i, neighbors } of comparisons) {
        // Check each neighboring frame in Fog even when an earlier neighbor matches.
        const found = neighbors.map(neighbor => math.matches(token, neighbor)).some(Boolean);
        if (!found) continue;
        matchingFrames++;
        distinct.add(token);
        start = Math.min(start, i);
        end = Math.max(end, i);
      }
      const match = matchingFrames >= minimumMatches && distinct.size >= minimumDistinctMatches
        && end - start >= minimumMatchSpan && matchingFrames / comparisons.length >= minimumMatchFraction;
      if (match && best.status !== 'match' || match === (best.status === 'match') && matchingFrames > best.matchingFrames) {
        best = {
          status: match ? 'match' : 'no-match',
          alignmentSeconds: match ? Number((offset * frameSeconds).toFixed(3)) : null,
          matchingFrames,
          comparedFrames: comparisons.length,
        };
      }
    }
    return report(best, candidates.length);
  };
}
