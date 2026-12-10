import { InputError, object } from './input.ts';
import { parseHttpsLink, publicPlatformSource, type PlatformEvidence } from '../shared/platform-source.ts';

const endpoints = {
  YouTube: 'https://www.youtube.com/oembed',
  SoundCloud: 'https://soundcloud.com/oembed',
} as const;
async function readMetadata(response: Response): Promise<unknown> {
  const maxBytes = 64 * 1024;
  const reader = response.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let size = 0;
  let json = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(json + decoder.decode());
    size += value.byteLength;
    if (size > maxBytes) {
      void reader.cancel().catch(() => {});
      return;
    }
    json += decoder.decode(value, { stream: true });
  }
}

export async function lookupPlatformEvidence(input: unknown, fetchMetadata: typeof fetch = fetch): Promise<PlatformEvidence> {
  const url = parseHttpsLink(object(input, 'Request body').url);
  const source = url && publicPlatformSource(url);
  if (!source) throw new InputError('Use a public YouTube or SoundCloud link for metadata lookup.');
  const endpoint = new URL(endpoints[source.platform]);
  endpoint.searchParams.set('url', source.url);
  endpoint.searchParams.set('format', 'json');

  let value: unknown;
  try {
    const response = await fetchMetadata(endpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4_000),
      redirect: 'error',
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      if ([401, 403, 404].includes(response.status)) {
        throw new InputError(`${source.platform} could not share metadata for this link. You can add the title yourself.`, 404);
      }
      if (response.status === 429) throw new InputError(`${source.platform} paused lookups. Try again later.`, 429);
      throw new InputError(`${source.platform} metadata is unavailable right now.`, 502);
    }
    value = await readMetadata(response);
  } catch (error) {
    if (error instanceof InputError) throw error;
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new InputError(`${source.platform} took too long to respond.`, 504);
    }
    throw new InputError(`Couldn’t read metadata from ${source.platform}.`, 502);
  }

  const data = value as { title?: unknown; author_name?: unknown } | null | undefined;
  const title = typeof data?.title === 'string' ? data.title.trim().slice(0, 500) : '';
  if (!title) throw new InputError(`${source.platform} did not return a title for this link.`, 502);
  const author = typeof data?.author_name === 'string' ? data.author_name.trim().slice(0, 200) : '';
  return { ...source, title, ...(author ? { author } : {}), retrievedAt: new Date().toISOString() };
}
