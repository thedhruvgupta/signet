import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseHttpsLink, publicPlatformSource } from '../shared/platform-source.ts';
import { InputError } from './input.ts';

/** Seconds of platform audio to fetch. The matcher accepts clips under 45 seconds. */
export const platformClipSeconds = 40;
const ytDlp = process.env.SIGNET_YT_DLP ?? 'yt-dlp';

/**
 * Fetch the first seconds of a public YouTube or SoundCloud page's audio on this machine,
 * so the browser can fingerprint it like an uploaded clip. Only canonical YouTube and
 * SoundCloud URLs are accepted; the audio never leaves this workstation.
 */
export async function fetchPlatformAudio(input: Record<string, unknown>, signal: AbortSignal) {
  const link = parseHttpsLink(input.url);
  const source = link && publicPlatformSource(link);
  if (!source) throw new InputError('Paste a public YouTube or SoundCloud link.');
  const directory = await mkdtemp(join(tmpdir(), 'signet-link-'));
  try {
    const output = join(directory, 'clip.%(ext)s');
    await new Promise<void>((resolve, reject) => {
      execFile(ytDlp, ['--no-playlist', '--no-warnings', '--quiet', '--no-progress',
        '-f', 'bestaudio/best', '--download-sections', `*0-${platformClipSeconds}`,
        '-x', '--audio-format', 'mp3', '--audio-quality', '5', '--max-filesize', '60M',
        '-o', output, '--', source.url],
      { signal, timeout: 90_000, maxBuffer: 1024 * 1024 }, error => error ? reject(error) : resolve());
    }).catch(error => {
      if (signal.aborted) throw error;
      throw new InputError(`Signet couldn’t get audio from that ${source.platform} link. Check that it is public, or upload the clip instead.`, 502);
    });
    const audio = await readFile(join(directory, 'clip.mp3'));
    return { platform: source.platform, url: source.url, seconds: platformClipSeconds,
      mimeType: 'audio/mpeg', audioBase64: audio.toString('base64') };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
