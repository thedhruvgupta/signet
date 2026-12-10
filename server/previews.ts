import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, rmSync } from 'node:fs';
import { chmod, mkdtemp, open, readFile, rename, rm, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { InputError, list, object } from './input.ts';
import { PreviewStore } from './previews-store.ts';
import { setWorkspaceHeaders } from './web.ts';

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const secret = '[A-Za-z0-9_-]{43}';
const tokenPattern = new RegExp(`^(${uuid})\\.(${secret})$`);
const trackId = new RegExp(`^${uuid}$`);
const devicePattern = new RegExp(`^${secret}$`);
const sessionPattern = /^[0-9a-f]{32}$/;
const albumRoute = new RegExp(`^/api/previews/albums/(${uuid})(?:/(tracks|invites))?$`);
const inviteRoute = new RegExp(`^/api/previews/invites/(${uuid})$`);
const mediaRoute = new RegExp(`^/media/(${uuid})/(${uuid})$`);
const uploadLimit = 160 * 1024 * 1024;
const mp3Limit = 32 * 1024 * 1024;
const day = 24 * 60 * 60 * 1000;

export type PreviewWorkspace = { store: PreviewStore; origin: URL; busy: boolean };

export function previewSettings() {
  const portText = process.env.SIGNET_PREVIEW_PORT;
  if (!portText) return;
  const port = Number(portText);
  if (!/^\d{1,5}$/.test(portText) || port < 1 || port > 65_535) {
    throw new Error('SIGNET_PREVIEW_PORT must be a port number from 1 to 65535');
  }
  const local = `http://127.0.0.1:${port}`;
  const origin = URL.parse(process.env.SIGNET_PREVIEW_ORIGIN || local);
  if (!origin || (origin.protocol !== 'https:' && origin.origin !== local) || origin.pathname !== '/'
    || origin.username || origin.password || origin.search || origin.hash) {
    throw new Error('SIGNET_PREVIEW_ORIGIN must be an HTTPS origin such as https://listen.example.com');
  }
  return {
    port, origin,
    directory: resolve(process.env.SIGNET_PREVIEW_DIR || join(homedir(), '.signet', 'previews')),
  };
}

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function enteredText(value: unknown, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120 || /[\x00-\x1f\x7f]/.test(value)) {
    throw new InputError(`Enter ${label} using 1 to 120 characters.`);
  }
  return value.trim();
}

function integer(value: unknown, label: string, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > max) {
    throw new InputError(`${label} must be a whole number from 1 to ${max}.`);
  }
  return value;
}

function orderedTracks(value: unknown) {
  return list(value, 'Track list', 0, 50).map(item => {
    const { id, title } = object(item, 'Track');
    if (typeof id !== 'string' || !trackId.test(id)) throw new InputError('Invalid track ID.');
    return { id, title: enteredText(title, 'a track title') };
  });
}

async function* uploadChunks(request: IncomingMessage) {
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > uploadLimit) throw new InputError('Choose a track under 160 MB.', 413);
    yield chunk;
  }
  if (!length) throw new InputError('Choose an audio file.');
}

async function transcode(input: number, output: string, signal: AbortSignal) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.env.SIGNET_FFMPEG || 'ffmpeg', [
      '-v', 'error', '-nostdin', '-xerror', '-protocol_whitelist', 'fd',
      '-format_whitelist', 'wav,mp3,flac,ogg,aiff,mov', '-i', 'fd:',
      '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
      '-ac', '2', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '128k',
      '-fs', String(mp3Limit), '-f', 'mp3', output,
    ], { stdio: [input, 'ignore', 'ignore'], signal, killSignal: 'SIGKILL' });
    let missingEncoder = false;
    child.on('error', (error: NodeJS.ErrnoException) => { missingEncoder = error.code === 'ENOENT'; });
    child.on('close', code => {
      if (code === 0) resolve();
      else if (missingEncoder) reject(new InputError('Install FFmpeg to prepare preview tracks.', 503));
      else reject(new InputError('Could not read this audio file. Try a WAV, MP3, FLAC, Ogg, AIFF or M4A file.', 422));
    });
  });
  const bytes = (await stat(output)).size;
  if (bytes <= 1024) throw new InputError('The track did not contain enough audio.', 422);
  if (bytes >= mp3Limit) throw new InputError('Choose a track shorter than 34 minutes.', 413);
}

async function upload(workspace: PreviewWorkspace, request: IncomingMessage, response: ServerResponse, albumId: string,
  shutdown?: AbortSignal) {
  if (workspace.busy) throw new InputError('Wait for the current track to finish uploading.', 409);
  workspace.store.assertUploadable(albumId);
  if (Number(request.headers['content-length']) > uploadLimit) throw new InputError('Choose a track under 160 MB.', 413);
  if (request.headers['content-type'] !== 'application/octet-stream') throw new InputError('Choose an audio file.', 415);
  let title: string;
  try { title = decodeURIComponent(String(request.headers['x-track-title'] ?? '')); }
  catch { throw new InputError('Enter a valid track title.'); }
  title = enteredText(title, 'a track title');
  workspace.busy = true;
  const disconnect = new AbortController();
  response.once('close', () => { if (!response.writableEnded) disconnect.abort(); });
  const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(180_000), ...(shutdown ? [shutdown] : [])]);
  const id = randomUUID();
  const destination = join(workspace.store.directory, `${id}.mp3`);
  let staging: string | undefined;
  let installed = false;
  try {
    staging = await mkdtemp(join(workspace.store.directory, '.upload-'));
    const input = join(staging, 'source');
    const output = join(staging, 'preview.mp3');
    const source = await open(input, 'wx+', 0o600);
    try {
      // Unlink before any upload bytes arrive so a process exit cannot leave a source file behind.
      await rm(input);
      await pipeline(uploadChunks(request), createWriteStream(input, { fd: source.fd, autoClose: false, start: 0 }), { signal });
      await transcode(source.fd, output, signal);
    } finally {
      await source.close();
    }
    signal.throwIfAborted();
    await chmod(output, 0o600);
    // After an interrupted file install, another start can remove the orphan without touching a live upload.
    workspace.store.queueCleanup(id, 5 * 60_000);
    await rename(output, destination);
    try {
      const track = workspace.store.addTrack(albumId, id, title);
      installed = true;
      return track;
    } finally {
      if (!installed) {
        workspace.store.queueCleanup(id);
        clearPreviewCopies(workspace.store, [id]);
      }
    }
  } finally {
    try { if (staging) await rm(staging, { recursive: true, force: true }); }
    finally { workspace.busy = false; }
  }
}

function clearPreviewCopies(store: PreviewStore, ids = store.cleanupDue()) {
  let allRemoved = true;
  for (const id of ids) {
    try {
      rmSync(join(store.directory, `${id}.mp3`), { force: true });
      store.clearCleanup(id);
    } catch {
      allRemoved = false;
    }
  }
  return allRemoved;
}

export async function servePreviewAdmin(workspace: PreviewWorkspace | undefined, request: IncomingMessage,
  response: ServerResponse, path: string, json: (request: IncomingMessage) => Promise<unknown>, shutdown?: AbortSignal) {
  if (!path.startsWith('/api/previews/')) return false;
  if (!workspace) throw new InputError('Start Signet with SIGNET_PREVIEW_PORT to enable album previews.', 503);
  const album = albumRoute.exec(path);
  const invite = inviteRoute.exec(path);
  if (request.method === 'GET' && path === '/api/previews/list') {
    clearPreviewCopies(workspace.store);
    send(response, 200, { albums: workspace.store.list(), remote: workspace.origin.protocol === 'https:' });
  } else if (request.method === 'POST' && path === '/api/previews/albums') {
    const body = await json(request) as Record<string, unknown> | null;
    send(response, 201, workspace.store.createAlbum(enteredText(body?.title, 'an album title'), enteredText(body?.artist, 'the artist name')));
  } else if (request.method === 'POST' && album?.[2] === 'tracks') {
    send(response, 201, await upload(workspace, request, response, album[1], shutdown));
  } else if (request.method === 'PUT' && album?.[2] === 'tracks') {
    const body = object(await json(request), 'Track edits');
    const { tracks, removed } = workspace.store.replaceTracks(album[1], orderedTracks(body.before), orderedTracks(body.tracks));
    const cleanupPending = !clearPreviewCopies(workspace.store, removed);
    send(response, 200, { tracks, cleanupPending });
  } else if (request.method === 'POST' && album?.[2] === 'invites') {
    const body = await json(request) as Record<string, unknown> | null;
    const recipient = enteredText(body?.recipient, 'a recipient name');
    const limit = integer(body?.limit, 'The listen limit', 100);
    const expiresAt = Date.now() + integer(body?.expiresInDays, 'The link lifetime in days', 30) * day;
    const { token, ...details } = workspace.store.issue(album[1], recipient, limit, expiresAt);
    send(response, 201, { ...details, url: new URL(`/#${token}`, workspace.origin).href });
  } else if (request.method === 'DELETE' && invite) {
    workspace.store.revoke(invite[1]);
    send(response, 200, {});
  } else if (request.method === 'DELETE' && album && !album[2]) {
    const tracks = workspace.store.removeAlbum(album[1]);
    if (!clearPreviewCopies(workspace.store, tracks)) {
      throw new InputError('Album access ended. Some playback copies are queued for removal when the workspace can reach storage.', 503);
    }
    send(response, 200, {});
  } else {
    throw new InputError('Unknown preview action.', 404);
  }
  return true;
}

function deviceCookie(request: IncomingMessage, inviteId: string) {
  const prefix = `signet_${inviteId}=`;
  const value = request.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(prefix))?.slice(prefix.length);
  return value && devicePattern.test(value) ? value : undefined;
}

function fingerprint(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

async function inviteToken(request: IncomingMessage) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new InputError('Open the preview link in your browser.', 415);
  }
  let text = '';
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    text += chunk.toString();
    if (text.length > 2048) throw new InputError('Preview request is too large.', 413);
  }
  let body: { token?: unknown; session?: unknown } | null = null;
  try { body = JSON.parse(text); } catch { /* invalid request */ }
  const token = body?.token;
  const match = typeof token === 'string' && tokenPattern.exec(token);
  if (!match) throw new InputError('This preview link is invalid.', 404);
  return { token: match[0], inviteId: match[1], session: body?.session };
}

function range(header: string | undefined, size: number): [number, number] | undefined {
  if (header === undefined) return [0, size - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (Number.isSafeInteger(start) && start <= end && start < size) return [start, end];
}

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/preview.js', ['preview.js', 'text/javascript; charset=utf-8']],
  ['/preview.css', ['preview.css', 'text/css; charset=utf-8']],
  ['/signet.png', ['../../web/src/assets/signet-wordmark.png', 'image/png']],
]);

async function serveListener(workspace: PreviewWorkspace, request: IncomingMessage, response: ServerResponse) {
  setWorkspaceHeaders(response);
  response.setHeader('Cache-Control', 'private, no-store');
  response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  const path = request.url?.split('?')[0] ?? '';
  try {
    if (request.headers.host !== workspace.origin.host) throw new InputError('Unknown listener address.', 403);
    const media = mediaRoute.exec(path);
    if ((request.method === 'GET' || request.method === 'HEAD') && media) {
      const device = deviceCookie(request, media[1]);
      if (!device) throw new InputError('Start a listen to play this track.', 403);
      workspace.store.authorizedTrack(media[1], fingerprint(device), media[2]);
      const file = join(workspace.store.directory, `${media[2]}.mp3`);
      const { size } = await stat(file);
      const selected = range(request.headers.range, size);
      if (!selected) {
        response.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }
      const [start, end] = selected;
      response.writeHead(request.headers.range ? 206 : 200, {
        'Content-Type': 'audio/mpeg',
        'Content-Length': end - start + 1,
        'Accept-Ranges': 'bytes',
        ...(request.headers.range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
      });
      if (request.method === 'HEAD') response.end();
      else await pipeline(createReadStream(file, { start, end }), response);
      return;
    }
    const asset = assets.get(path);
    if ((request.method === 'GET' || request.method === 'HEAD') && asset) {
      const bytes = await readFile(new URL(`./listener/${asset[0]}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': asset[1], 'Content-Length': bytes.length });
      response.end(request.method === 'HEAD' ? undefined : bytes);
      return;
    }
    if (request.method !== 'POST' || !['/preview/view', '/preview/start', '/preview/finish'].includes(path)) {
      throw new InputError('Unknown listener page.', 404);
    }
    if (request.headers.origin !== workspace.origin.origin) throw new InputError('Open the preview link in your browser.', 403);
    const { token, inviteId, session } = await inviteToken(request);
    const existing = deviceCookie(request, inviteId);
    if (path === '/preview/view') {
      const device = existing || randomBytes(32).toString('base64url');
      const view = workspace.store.inspect(token, fingerprint(device));
      const secure = workspace.origin.protocol === 'https:' ? '; Secure' : '';
      if (!existing) response.setHeader('Set-Cookie', `signet_${inviteId}=${device}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}`);
      send(response, 200, view);
    } else {
      if (!existing) throw new InputError('Open the preview link and enable first-party cookies.', 403);
      if (path === '/preview/start') send(response, 200, workspace.store.start(token, fingerprint(existing)));
      else {
        if (typeof session !== 'string' || !sessionPattern.test(session)) throw new InputError('Check the link again before ending this listen.', 409);
        send(response, 200, workspace.store.finish(token, fingerprint(existing), session));
      }
    }
  } catch (error) {
    if (response.destroyed || response.headersSent) return;
    request.resume();
    if (error instanceof InputError) send(response, error.status, { error: error.message });
    else send(response, 500, { error: 'The preview service could not finish that request.' });
  }
}

export function createPreviewListener(workspace: PreviewWorkspace) {
  return createServer((request, response) => void serveListener(workspace, request, response));
}

export function openPreviews(settings: NonNullable<ReturnType<typeof previewSettings>>): PreviewWorkspace {
  const store = new PreviewStore(settings.directory);
  clearPreviewCopies(store);
  return { store, origin: settings.origin, busy: false };
}
