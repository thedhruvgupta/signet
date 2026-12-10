type Landmark = readonly [time: number, pitch: number];
export type Fingerprint = readonly Landmark[];

export type Arithmetic = {
  atLeast(left: number, right: number): boolean;
  equals(left: number, right: number): boolean;
  sum(values: number[]): number;
  matches(left: string, right: string): boolean;
  intersection(left: string[], right: string[]): string[];
  fingerprint(source: Fingerprint, upload: Fingerprint): boolean;
  atLeastCosine(left: number[], right: number[], threshold: number): boolean;
  similarity(left: number[], right: number[]): number;
  masteringCost(clip: number[], gains: number[]): number | bigint;
  roundProduct(left: number, right: number, divisor: number): number;
  royaltyCents(units: number, rate: number, share: number): number;
  fraud(plays: number, listeners: number, meanGap: number): boolean;
  inWindow(date: string, start: string, end: string): boolean;
  nearHash(left: string, right: string, maxErrors: number): boolean;
};

function directCosine(left: number[], right: number[]) {
  const dot = left.reduce((sum, value, i) => sum + value * right[i], 0);
  const leftPower = left.reduce((sum, value) => sum + value * value, 0);
  const rightPower = right.reduce((sum, value) => sum + value * value, 0);
  const score = leftPower && rightPower ? dot / Math.sqrt(leftPower * rightPower) : 0;
  return { score, dot, leftPower, rightPower };
}

function directThreshold(metric: ReturnType<typeof directCosine>, numerator: number, denominator: number) {
  if (metric.dot <= 0) return false;
  const boundary = numerator / denominator;
  if (Math.abs(metric.score - boundary) > 1e-13) return metric.score >= boundary;
  // Resolve floating-point ties using the exact integer dot product and powers above.
  return (BigInt(metric.dot) * BigInt(denominator)) ** 2n
    >= BigInt(metric.leftPower) * BigInt(metric.rightPower) * BigInt(numerator) ** 2n;
}

function directSimilarity(left: number[], right: number[]): number {
  const metric = directCosine(left, right);
  const whole = Math.max(0, Math.min(100, Math.floor(metric.score * 100)));
  return whole + Number(whole < 100 && directThreshold(metric, 2 * whole + 1, 200));
}

function directFingerprint(source: Fingerprint, upload: Fingerprint): boolean {
  const [uploadTime, uploadPitch] = upload[0];
  const uploadDuration = upload.at(-1)![0] - uploadTime;
  return source.some(([startTime, startPitch], index) => {
    if (index + upload.length > source.length) return false;
    const duration = source[index + upload.length - 1][0] - startTime;
    return upload.every(([time, pitch], offset) => {
      const [referenceTime, referencePitch] = source[index + offset];
      const positionDelta = (time - uploadTime) * duration - (referenceTime - startTime) * uploadDuration;
      return Math.abs(positionDelta) * 50 <= duration * uploadDuration
        && Math.abs(pitch - uploadPitch - (referencePitch - startPitch)) <= 25;
    });
  });
}

function directRoundProduct(left: number, right: number, divisor: number): number {
  // Split before multiplying so money calculations stay within Number's exact integer range.
  const remainder = (left % divisor) * right;
  const whole = Math.floor(left / divisor) * right + Math.floor(remainder / divisor);
  return whole + Number((remainder % divisor) * 2 >= divisor);
}

function directHash(left: string, right: string, maxErrors: number): boolean {
  let differences = 0;
  for (let i = 0; i < left.length; i++) {
    let bits = Number.parseInt(left[i], 16) ^ Number.parseInt(right[i], 16);
    while (bits) {
      differences++;
      bits &= bits - 1;
    }
  }
  return differences <= maxErrors;
}

export const direct: Arithmetic = {
  atLeast: (left, right) => left >= right,
  equals: (left, right) => left === right,
  sum: values => values.reduce((total, value) => total + value, 0),
  matches: (left, right) => left === right,
  intersection(left, right) {
    const lookup = new Set(right);
    return [...new Set(left)].filter(value => lookup.has(value));
  },
  fingerprint: directFingerprint,
  atLeastCosine: (left, right, threshold) => directThreshold(directCosine(left, right), threshold, 10_000),
  similarity: directSimilarity,
  masteringCost(clip, gains) {
    const adjusted = clip.map((value, index) => value + gains[index]);
    const sum = adjusted.reduce((total, value) => total + value, 0);
    const sumSquares = adjusted.reduce((total, value) => total + value * value, 0);
    return adjusted.length * sumSquares - sum * sum;
  },
  roundProduct: directRoundProduct,
  royaltyCents: (units, rate, share) => directRoundProduct(units * rate, share, 100_000_000),
  fraud: (plays, listeners, meanGap) => plays >= 20 && (listeners * 10 <= plays || meanGap < 500),
  inWindow: (date, start, end) => date >= start && date <= end,
  nearHash: directHash,
};

function integerText(value: string): bigint {
  // Sentinel preserves leading zero code units. UTF-16 preserves JavaScript string equality.
  return BigInt(`0x01${Buffer.from(value, 'utf16le').toString('hex')}`);
}

function integerFingerprint(source: Fingerprint, upload: Fingerprint): boolean {
  const sourcePoints = source.map(([time, pitch]) => [BigInt(time), BigInt(pitch)] as const);
  const uploadPoints = upload.map(([time, pitch]) => [BigInt(time), BigInt(pitch)] as const);
  const [uploadStart, uploadPitch] = uploadPoints[0];
  const uploadDuration = uploadPoints.at(-1)![0] - uploadStart;
  for (let index = 0; index + uploadPoints.length <= sourcePoints.length; index++) {
    const [startTime, startPitch] = sourcePoints[index];
    const duration = sourcePoints[index + uploadPoints.length - 1][0] - startTime;
    const positionLimit = 2n * duration * uploadDuration;
    const matches = uploadPoints.every(([time, pitch], offset) => {
      const [referenceTime, referencePitch] = sourcePoints[index + offset];
      const position = ((time - uploadStart) * duration - (referenceTime - startTime) * uploadDuration) * 100n;
      const interval = (pitch - uploadPitch) - (referencePitch - startPitch);
      return position >= -positionLimit && position <= positionLimit && interval >= -25n && interval <= 25n;
    });
    if (matches) return true;
  }
  return false;
}

function integerCosine(left: number[], right: number[]) {
  let dot = 0n;
  let leftPower = 0n;
  let rightPower = 0n;
  for (let i = 0; i < left.length; i++) {
    const a = BigInt(left[i]);
    const b = BigInt(right[i]);
    dot += a * b;
    leftPower += a * a;
    rightPower += b * b;
  }
  return { dot, powerProduct: leftPower * rightPower };
}

function integerThreshold(
  { dot, powerProduct }: ReturnType<typeof integerCosine>, numerator: bigint, denominator: bigint,
) {
  return numerator === 0n || (dot > 0n && powerProduct > 0n
    && (dot * denominator) ** 2n >= powerProduct * numerator ** 2n);
}

function integerSimilarity(left: number[], right: number[]): number {
  const cosine = integerCosine(left, right);
  let low = 0;
  let high = 100;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    // The half-point boundary rounds ties up without taking a square root.
    if (integerThreshold(cosine, BigInt(2 * middle - 1), 200n)) low = middle;
    else high = middle - 1;
  }
  return low;
}

function integerHash(left: string, right: string, maxErrors: number): boolean {
  let bits = BigInt(`0x${left}`) ^ BigInt(`0x${right}`);
  let differences = 0n;
  while (bits) {
    differences += bits & 1n;
    bits >>= 1n;
  }
  return differences <= BigInt(maxErrors);
}

export const sealed: Arithmetic = {
  atLeast: (left, right) => BigInt(left) - BigInt(right) >= 0n,
  equals: (left, right) => BigInt(left) - BigInt(right) === 0n,
  sum: values => Number(values.reduce((total, value) => total + BigInt(value), 0n)),
  matches: (left, right) => integerText(left) - integerText(right) === 0n,
  intersection(left, right) {
    const lookup = new Set(right.map(integerText));
    const result = new Map<bigint, string>();
    for (const value of left) {
      const key = integerText(value);
      if (lookup.has(key)) result.set(key, value);
    }
    return [...result.values()];
  },
  fingerprint: integerFingerprint,
  atLeastCosine: (left, right, threshold) => integerThreshold(integerCosine(left, right), BigInt(threshold), 10_000n),
  similarity: integerSimilarity,
  masteringCost(clip, gains) {
    const adjusted = clip.map((value, index) => BigInt(value) + BigInt(gains[index]));
    // Sum pairwise differences, which equals length * sumSquares - sum².
    let score = 0n;
    for (let left = 0; left < adjusted.length; left++) {
      for (let right = left + 1; right < adjusted.length; right++) {
        score += (adjusted[left] - adjusted[right]) ** 2n;
      }
    }
    return score;
  },
  roundProduct: (left, right, divisor) =>
    Number((2n * BigInt(left) * BigInt(right) + BigInt(divisor)) / (2n * BigInt(divisor))),
  royaltyCents: (units, rate, share) =>
    Number((BigInt(units) * BigInt(rate) * BigInt(share) + 50_000_000n) / 100_000_000n),
  fraud: (plays, listeners, meanGap) => BigInt(plays) >= 20n
    && (BigInt(listeners) * 10n - BigInt(plays) <= 0n || 500n - BigInt(meanGap) > 0n),
  inWindow(date, start, end) {
    const value = BigInt(date.replaceAll('-', ''));
    return value >= BigInt(start.replaceAll('-', '')) && value <= BigInt(end.replaceAll('-', ''));
  },
  nearHash: integerHash,
};
