import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, rm, unlink, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

export type Pair = readonly [left: number, right: number];
type Operation = 'sub' | 'mul';
export type FogReceipt = { backend: 'fog'; jobIds: string[]; elapsedMs: number };

const execute = promisify(execFile);
const binaryDir = fileURLToPath(new URL('../fog/build/', import.meta.url));
const installedFog = join(homedir(), '.local', 'bin', 'fog');
const fog = process.env.SIGNET_FOG_CLI || (existsSync(installedFog) ? installedFog : 'fog');
const client = join(binaryDir, 'signet-fog-client');
const worker = join(binaryDir, 'signet-fog-worker');
const slots = 32768;
let busy = false;

export const fogEnabled = process.env.SIGNET_COMPUTE === 'fog';

export class FogError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

function decode(stdout: string, operands: Pair[], operation: Operation) {
  const fields = stdout.trim().split('\n');
  if (fields.length !== operands.length) throw new FogError('Fog returned the wrong number of values.');
  return fields.map((field, index) => {
    const value = field.trim() ? Number(field) : NaN;
    const [a, b] = operands[index];
    const expected = operation === 'sub' ? a - b : a * b;
    if (!Number.isFinite(value) || Math.abs(value - expected) > 0.1)
      throw new FogError('Fog result disagreed with the exact integer reference.');
    return Math.round(value);
  });
}

const idPattern = '[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const queuedJob = new RegExp(`^\\[fog\\] queued as (${idPattern});`, 'im');
const assignedJob = new RegExp(`^\\[fog\\] assigned (${idPattern}) -> https?://[^\\s]+$`, 'im');

async function runWorker(directory: string, operation: Operation | 'both', signal: AbortSignal) {
  signal.throwIfAborted();
  let stderr = '';
  const child = spawn(fog, ['submit', worker, directory, operation, '--hollow', '--target=FOG'], {
    cwd: directory,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, FOG_JOB_MAXWAIT: '40' },
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (text: string) => {
    // Keep the assignment header and the tail, even if replay streams many progress messages.
    if (stderr.length > 131_072) stderr = stderr.slice(0, 8192) + '\n' + stderr.slice(-8192);
    stderr += text.replaceAll('\r', '\n');
  });
  function stopGroup(kind: NodeJS.Signals) {
    if (!child.pid) return;
    try {
      if (process.platform === 'win32') child.kill(kind);
      else process.kill(-child.pid, kind);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ESRCH') console.warn('Could not stop the Signet Fog helper.');
    }
  }
  let killTimer: NodeJS.Timeout | undefined;
  const abort = () => {
    stopGroup('SIGTERM');
    killTimer = setTimeout(() => stopGroup('SIGKILL'), 1000);
    killTimer.unref();
  };
  signal.addEventListener('abort', abort, { once: true });
  const exit = await new Promise<number | null>(resolve => {
    child.once('error', () => resolve(null));
    child.once('close', resolve);
  }).finally(() => {
    signal.removeEventListener('abort', abort);
    if (killTimer) clearTimeout(killTimer);
  });
  if (signal.aborted) stopGroup('SIGKILL');

  const assigned = assignedJob.exec(stderr)?.[1];
  if (exit === 0 && assigned && !signal.aborted) return assigned;

  const ownedId = assigned ?? queuedJob.exec(stderr)?.[1];
  if (ownedId) {
    await execute(fog, ['cancel', ownedId], { cwd: directory, timeout: 5000 })
      .catch(() => console.warn(`Could not release Signet Fog job ${ownedId}.`));
  }
  signal.throwIfAborted();
  if (/returned HTTP 429/i.test(stderr)) throw new FogError('Fog quota is temporarily unavailable.', 503);
  if (/still queued after/i.test(stderr)) throw new FogError('Fog did not assign a worker in time.', 504);
  if (/returned HTTP (401|403)/i.test(stderr)) throw new FogError('Fog rejected the configured account credentials.', 503);
  throw new FogError('The Fog worker did not return an encrypted result. Try again.');
}

async function batch(sub: Pair[], mul: Pair[], signal: AbortSignal) {
  signal.throwIfAborted();
  const directory = await mkdtemp(join(tmpdir(), 'signet-fog-'));
  try {
    const clientDir = join(directory, 'client');
    const workerDir = join(directory, 'worker');
    await Promise.all([mkdir(clientDir, { mode: 0o700 }), mkdir(workerDir, { mode: 0o700 })]);
    const pairs = [...sub, ...mul];
    const operation = sub.length && mul.length ? 'both' : sub.length ? 'sub' : 'mul';
    const input = join(clientDir, 'operands.txt');
    await writeFile(input, pairs.map(([a, b]) => `${a} ${b}`).join('\n') + '\n', { mode: 0o600 });
    const options = { cwd: clientDir, signal, maxBuffer: 4 * 1024 * 1024 };
    await execute(client, ['encrypt', directory, operation], options);
    await unlink(input);
    const jobId = await runWorker(workerDir, operation, signal);

    async function read(op: Operation) {
      return decode((await execute(client, ['decrypt', directory, op, String(pairs.length)], options)).stdout, pairs, op);
    }
    const difference = sub.length ? (await read('sub')).slice(0, sub.length) : [];
    const product = mul.length ? (await read('mul')).slice(sub.length) : [];
    return { difference, product, jobId };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof FogError) throw error;
    throw new FogError('Signet could not start encryption or decode the returned data.');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export async function computeOnFog(differences: Pair[], products: Pair[], request?: AbortSignal) {
  if (busy) throw new FogError('Another check is running on Fog. Try again when it finishes.', 503);
  busy = true;
  const start = performance.now();
  const timeout = AbortSignal.timeout(105_000);
  const signal = request ? AbortSignal.any([request, timeout]) : timeout;
  try {
    const difference: number[] = [], product: number[] = [], jobIds: string[] = [];
    for (let sub = 0, mul = 0; sub < differences.length || mul < products.length;) {
      const a = differences.slice(sub, sub + (mul < products.length ? slots / 2 : slots));
      const b = products.slice(mul, mul + slots - a.length);
      const result = await batch(a, b, signal);
      if (jobIds.includes(result.jobId)) throw new FogError('Fog repeated a worker job ID.');
      difference.push(...result.difference);
      product.push(...result.product);
      jobIds.push(result.jobId);
      sub += a.length;
      mul += b.length;
    }
    const receipt: FogReceipt = { backend: 'fog', jobIds, elapsedMs: Math.round(performance.now() - start) };
    return { difference, product, receipt };
  } catch (error) {
    if (timeout.aborted && !request?.aborted) throw new FogError('The Fog check took too long. Try again.', 504);
    throw error;
  } finally {
    busy = false;
  }
}
