import type { PlatformEvidence, PlatformSource } from "../../../shared/platform-source";
import { apiBase } from "../api";

export async function lookupEvidence(source: PlatformSource, signal: AbortSignal): Promise<PlatformEvidence> {
  const timeout = AbortSignal.timeout(8_000);
  let response: Response;
  try {
    response = await fetch(`${apiBase}/api/platform-evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: source.url }),
      signal: AbortSignal.any([signal, timeout]),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(timeout.aborted ? "Metadata lookup timed out. You can enter the title below."
      : "Can’t reach the Signet service for metadata. You can enter the title below.");
  }

  const data = await response.json().catch(() => null) as Partial<PlatformEvidence> & { error?: string; message?: string } | null;
  if (!response.ok) {
    throw new Error(data?.error || data?.message || "Metadata lookup failed. You can enter the title below.");
  }
  if (data?.platform !== source.platform || data.url !== source.url || typeof data.title !== "string" ||
      (data.author !== undefined && typeof data.author !== "string") || typeof data.retrievedAt !== "string" ||
      !Number.isFinite(Date.parse(data.retrievedAt))) {
    throw new Error("Signet returned unreadable source details. You can enter the title below.");
  }
  return { ...source, title: data.title, author: data.author, retrievedAt: data.retrievedAt };
}
