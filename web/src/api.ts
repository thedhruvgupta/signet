export const apiBase = (import.meta.env.VITE_API_BASE || (import.meta.env.DEV ? "http://[::1]:8787" : "")).replace(/\/$/, "");

export type JsonValue = number | string | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type Payload = Record<string, JsonValue>;

export interface Job {
  id: string;
  title: string;
  example: Payload;
}

export interface JobResult {
  id: string;
  title: string;
  plaintext: unknown;
  sealed: unknown;
  match: boolean;
  keptSecret: unknown;
}

export type MarkTarget = "listener" | "dsp" | "plant";
export type MarkResult = JobResult & { markId: string; target: MarkTarget };

export type FogReceipt = {
  readonly backend: "fog";
  readonly jobIds: readonly string[];
  readonly elapsedMs: number;
  /** What the server kept encrypted for this run, in plain words. */
  readonly keptSecret: readonly string[];
};

export type Load<T> =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; value: T; execution?: FogReceipt };

// Features turn the raw response into view data. Keep provenance with the request that produced it.
const fogReceipts = new WeakMap<AbortSignal, FogReceipt>();

export function takeFogReceipt(signal: AbortSignal): FogReceipt | undefined {
  const receipt = fogReceipts.get(signal);
  fogReceipts.delete(signal);
  return signal.aborted ? undefined : receipt;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJob(value: unknown): value is Job {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    isRecord(value.example);
}

function isResult(value: unknown): value is JobResult {
  return isRecord(value) && typeof value.id === "string" && typeof value.title === "string" &&
    typeof value.match === "boolean" && "plaintext" in value && "sealed" in value && "keptSecret" in value;
}

function readFogReceipt(value: unknown, keptSecret: unknown): FogReceipt | undefined {
  if (!isRecord(value)) return;
  const { backend, elapsedMs, jobIds } = value;
  if (backend !== "fog" || typeof elapsedMs !== "number" || !Number.isFinite(elapsedMs) || elapsedMs < 0 ||
      !Array.isArray(jobIds) || !jobIds.length ||
      !jobIds.every((id: unknown): id is string =>
        typeof id === "string" && id.length > 0 && id.length <= 128 && !/[^a-z\d._:-]/i.test(id))) return;
  const kept = Array.isArray(keptSecret)
    ? keptSecret.filter((item: unknown): item is string => typeof item === "string" && item.length > 0) : [];
  return { backend, jobIds: [...jobIds], elapsedMs, keptSecret: kept };
}

async function request(path: string, signal: AbortSignal, payload?: Payload): Promise<unknown> {
  const timeout = AbortSignal.timeout(payload ? 120_000 : 8_000);
  let response: Response;

  try {
    response = await fetch(`${apiBase}/api/${path}`, {
      signal: AbortSignal.any([signal, timeout]),
      ...(payload ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      } : {}),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    if (timeout.aborted) throw new Error("The compute server took too long to respond. Try again.");
    throw new Error("Can’t reach the Signet compute server. Start it, then try again.");
  }

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = isRecord(data) && (data.message || data.error);
    throw new Error(typeof message === "string" ? message : `The server returned HTTP ${response.status}.`);
  }
  return data;
}

export async function listJobs(signal: AbortSignal): Promise<Job[]> {
  const data = await request("jobs", signal);
  if (!Array.isArray(data) || !data.every(isJob)) {
    throw new Error("The server returned an unreadable job list.");
  }
  return data;
}

export async function runJob(id: string, payload: Payload, signal: AbortSignal): Promise<JobResult> {
  fogReceipts.delete(signal);
  const data = await request(`jobs/${encodeURIComponent(id)}`, signal, payload);
  if (!isResult(data) || data.id !== id) throw new Error("The server returned an unreadable job result.");
  if (!signal.aborted && data.match && "execution" in data) {
    const receipt = readFogReceipt(data.execution, data.keptSecret);
    if (receipt) fogReceipts.set(signal, receipt);
  }
  return data;
}

export async function makeMark(target: MarkTarget, signal: AbortSignal): Promise<MarkResult> {
  const data = await request("marks", signal, { target });
  if (!isResult(data) || !("markId" in data) || typeof data.markId !== "string" ||
      !("target" in data) || data.target !== target) {
    throw new Error("The server returned an unreadable mark.");
  }
  return { ...data, markId: data.markId, target };
}
