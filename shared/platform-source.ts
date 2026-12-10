export type PlatformSource = { platform: 'YouTube' | 'SoundCloud'; url: string };
export type PlatformEvidence = PlatformSource & { title: string; author?: string; retrievedAt: string };

const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const soundcloudHosts = new Set(['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com']);

export function parseHttpsLink(value: unknown): URL | undefined {
  if (typeof value !== 'string' || value.length > 2048) return;
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    return;
  }
}

function youtubeId(url: URL): string | undefined {
  if (url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be') {
    return /^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
  }
  if (url.hostname.endsWith('youtube-nocookie.com')) return /^\/embed\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
  if (url.pathname === '/watch') {
    const ids = url.searchParams.getAll('v');
    if (ids.length === 1 && /^[\w-]{11}$/.test(ids[0])) return ids[0];
    return;
  }
  return /^\/(?:shorts|live|embed|v)\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
}

export function publicPlatformSource(url: URL): PlatformSource | undefined {
  if (url.port) return;
  if (youtubeHosts.has(url.hostname)) {
    const id = youtubeId(url);
    if (id) return { platform: 'YouTube', url: `https://www.youtube.com/watch?v=${id}` };
    return;
  }
  if (url.hostname === 'on.soundcloud.com' && /^\/[a-z\d]{1,128}\/?$/i.test(url.pathname)) {
    return { platform: 'SoundCloud', url: `https://on.soundcloud.com${url.pathname.replace(/\/$/, '')}` };
  }
  if (soundcloudHosts.has(url.hostname) &&
    /^\/[\w-]{1,128}(?:\/(?:sets\/)?[\w-]{1,128})?\/?$/.test(url.pathname)) {
    return { platform: 'SoundCloud', url: `https://soundcloud.com${url.pathname.replace(/\/$/, '')}` };
  }
}
