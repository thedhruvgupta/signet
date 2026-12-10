import { createHmac, randomBytes } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { sealed, type Arithmetic, type Fingerprint } from './arithmetic.ts';
import { computeOnFog, FogError, type Pair } from './fog-transport.ts';

type Read<T> = () => T;
type Call = { method: keyof Arithmetic; operands: unknown[]; read: Read<unknown> };

const radix = 128n;

function digits(value: bigint) {
  const sign = value < 0n ? -1 : 1;
  let remaining = value < 0n ? -value : value;
  const result: number[] = [];
  do {
    result.push(sign * Number(remaining % radix));
    remaining /= radix;
  } while (remaining);
  return result;
}

function sum(values: readonly bigint[]) {
  return values.reduce((total, value) => total + value, 0n);
}

function moneyProduct(product: bigint, denominator: bigint) {
  return Number((2n * product + denominator) / (2n * denominator));
}

function dateNumber(date: string) {
  return BigInt(date.replaceAll('-', ''));
}

export async function evaluateOnFog<Result>(evaluate: (math: Arithmetic) => Result, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const differences: Pair[] = [], products: Pair[] = [], calls: Call[] = [];
  const salt = randomBytes(32);
  let values: { difference: number[]; product: number[] };

  function delta(left: number, right: number) {
    const index = differences.push([left, right]) - 1;
    return () => BigInt(values.difference[index]);
  }

  function subtract(left: bigint, right: bigint): Read<bigint> {
    if (left > -radix && left < radix && right > -radix && right < radix)
      return delta(Number(left), Number(right));
    const a = digits(left), b = digits(right);
    const parts = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => delta(a[i] ?? 0, b[i] ?? 0));
    return () => parts.reduceRight((total, part) => total * radix + part(), 0n);
  }

  function multiply(left: bigint, right: bigint): Read<bigint> {
    const second = digits(right);
    const terms = digits(left).flatMap((a, x) => second.map((b, y) => {
      const index = products.push([a, b]) - 1;
      return { index, weight: radix ** BigInt(x + y) };
    }));
    return () => terms.reduce((total, { index, weight }) => total + BigInt(values.product[index]) * weight, 0n);
  }

  function digest(text: string) {
    // Use UTF-16 code units so the keyed encoding follows JavaScript string equality.
    const hash = createHmac('sha256', salt).update(text, 'utf16le').digest().subarray(0, 16);
    return BigInt(`0x${hash.toString('hex')}`);
  }

  function matchDigest(left: bigint, right: bigint) {
    const difference = subtract(left, right);
    return () => difference() === 0n;
  }

  function cosine(left: number[], right: number[]) {
    const cross = left.map((value, index) => multiply(BigInt(value), BigInt(right[index])));
    // Each side's norm can be computed independently by the input holder.
    const power = (vector: number[]) => sum(vector.map(value => BigInt(value) ** 2n));
    const norm = power(left) * power(right);
    return (numerator: bigint, denominator: bigint) => {
      const dot = sum(cross.map(term => term()));
      return numerator === 0n || (dot > 0n && norm > 0n && (dot * denominator) ** 2n >= norm * numerator ** 2n);
    };
  }

  function fingerprint(reference: Fingerprint, clip: Fingerprint) {
    const clipLength = clip.length;
    const [clipStart, clipPitch] = clip[0].map(BigInt);
    const clipDuration = BigInt(clip[clipLength - 1][0]) - clipStart;
    const positions = Array.from({ length: Math.max(0, reference.length - clipLength + 1) }, (_, offset) => {
      const [start, firstPitch] = reference[offset].map(BigInt);
      const duration = BigInt(reference[offset + clipLength - 1][0]) - start;
      const limit = duration * clipDuration;
      return clip.map(([timestamp, pitch], index) => {
        const [referenceTime, referencePitch] = reference[offset + index].map(BigInt);
        const scaledClipTime = multiply(BigInt(timestamp) - clipStart, duration);
        const scaledReferenceTime = multiply(referenceTime - start, clipDuration);
        const pitchError = subtract(BigInt(pitch) - clipPitch, referencePitch - firstPitch);
        return () => {
          const timeError = (scaledClipTime() - scaledReferenceTime()) * 50n;
          const tone = pitchError();
          return timeError >= -limit && timeError <= limit && tone >= -25n && tone <= 25n;
        };
      });
    });
    return () => positions.some(window => window.every(read => read()));
  }

  function remember<Key extends keyof Arithmetic>(
    method: Key, operands: Parameters<Arithmetic[Key]>, read: Read<ReturnType<Arithmetic[Key]>>,
  ): ReturnType<Arithmetic[Key]> {
    calls.push({ method, operands, read });
    // The reference pass determines which operands the existing synchronous evaluator will need.
    return Reflect.apply(sealed[method], undefined, operands);
  }

  const plan: Arithmetic = {
    atLeast(left, right) {
      const result = subtract(BigInt(left), BigInt(right));
      return remember('atLeast', [left, right], () => result() >= 0n);
    },
    equals(left, right) {
      const result = subtract(BigInt(left), BigInt(right));
      return remember('equals', [left, right], () => result() === 0n);
    },
    sum(entries) {
      const parts: Read<bigint>[] = [];
      for (let index = 0; index < entries.length; index += 2)
        parts.push(subtract(BigInt(entries[index]), -BigInt(entries[index + 1] ?? 0)));
      return remember('sum', [entries], () => Number(sum(parts.map(read => read()))));
    },
    matches(left, right) {
      return remember('matches', [left, right], matchDigest(digest(left), digest(right)));
    },
    intersection(left, right) {
      const rightIds = right.map(digest);
      const comparisons = [...new Set(left)].map(value => {
        const encoded = digest(value);
        return { value, tests: rightIds.map(operand => matchDigest(encoded, operand)) };
      });
      return remember('intersection', [left, right], () =>
        comparisons.filter(({ tests }) => tests.some(read => read())).map(({ value }) => value));
    },
    fingerprint(reference, clip) {
      return remember('fingerprint', [reference, clip], fingerprint(reference, clip));
    },
    atLeastCosine(left, right, threshold) {
      const metric = cosine(left, right);
      return remember('atLeastCosine', [left, right, threshold], () => metric(BigInt(threshold), 10_000n));
    },
    similarity(left, right) {
      const metric = cosine(left, right);
      return remember('similarity', [left, right], () => {
        let low = 0, high = 100;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (metric(BigInt(2 * middle - 1), 200n)) low = middle;
          else high = middle - 1;
        }
        return low;
      });
    },
    masteringCost(clip, gains) {
      const bands = clip.map((value, index) => subtract(BigInt(value), -BigInt(gains[index])));
      return remember('masteringCost', [clip, gains], () => {
        const adjusted = bands.map(read => read());
        return BigInt(adjusted.length) * sum(adjusted.map(value => value ** 2n)) - sum(adjusted) ** 2n;
      });
    },
    roundProduct(left, right, divisor) {
      const product = multiply(BigInt(left), BigInt(right));
      return remember('roundProduct', [left, right, divisor], () => moneyProduct(product(), BigInt(divisor)));
    },
    royaltyCents(units, rate, share) {
      const product = multiply(BigInt(units), BigInt(rate) * BigInt(share));
      return remember('royaltyCents', [units, rate, share], () => moneyProduct(product(), 100_000_000n));
    },
    fraud(plays, listeners, gap) {
      const minimum = subtract(BigInt(plays), 20n);
      const volume = subtract(BigInt(plays), BigInt(listeners) * 10n);
      const timing = subtract(500n, BigInt(gap));
      return remember('fraud', [plays, listeners, gap], () => minimum() >= 0n && (volume() >= 0n || timing() > 0n));
    },
    inWindow(date, start, end) {
      const afterStart = subtract(dateNumber(date), dateNumber(start));
      const beforeEnd = subtract(dateNumber(end), dateNumber(date));
      return remember('inWindow', [date, start, end], () => afterStart() >= 0n && beforeEnd() >= 0n);
    },
    nearHash(left, right, limit) {
      const bits = [...left].flatMap((digit, index) => {
        const a = Number.parseInt(digit, 16), b = Number.parseInt(right[index], 16);
        return [0, 1, 2, 3].map(bit => delta((a >> bit) & 1, (b >> bit) & 1));
      });
      return remember('nearHash', [left, right, limit], () => bits.filter(read => read() !== 0n).length <= limit);
    },
  };

  evaluate(plan);
  if (!differences.length && !products.length) return { result: evaluate(sealed) };
  const worker = await computeOnFog(differences, products, signal);
  values = worker;
  let next = 0;
  const replay = new Proxy(sealed, {
    get(_target, method: keyof Arithmetic) {
      return (...operands: unknown[]) => {
        const call = calls[next++];
        if (!call || call.method !== method || !isDeepStrictEqual(call.operands, operands))
          throw new FogError('The encrypted result changed the computation path.');
        return call.read();
      };
    },
  });
  const result = evaluate(replay);
  if (next !== calls.length) throw new FogError('The encrypted result did not use the expected computation path.');
  return { result, execution: worker.receipt };
}
