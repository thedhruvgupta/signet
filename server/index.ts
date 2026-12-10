import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { InputError, object } from './input.ts';
import { catalog, envelope, runFogJob, runJob } from './jobs.ts';
import { fogEnabled, FogError } from './fog-transport.ts';
import { lookupPlatformEvidence } from './platform-evidence.ts';
import { fetchPlatformAudio } from './platform-audio.ts';
import { createPreviewListener, openPreviews, previewSettings, servePreviewAdmin, type PreviewWorkspace } from './previews.ts';
import { serveWorkspaceFile, setWorkspaceHeaders } from './web.ts';

const maxBody = 128 * 1024;
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

function cors(request: IncomingMessage, response: ServerResponse) {
  response.setHeader('Vary', 'Origin');
  if (!request.headers.origin) return;
  let origin: URL;
  try {
    origin = new URL(request.headers.origin);
  } catch {
    return;
  }
  if (origin.origin !== request.headers.origin || !loopback.has(origin.hostname)
    || (origin.protocol !== 'http:' && origin.protocol !== 'https:')) return;
  response.setHeader('Access-Control-Allow-Origin', origin.origin);
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function json(request: IncomingMessage): Promise<unknown> {
  if (request.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new InputError('Content-Type must be application/json', 415);
  }
  if (Number(request.headers['content-length']) > maxBody) {
    request.resume();
    throw new InputError('Request body exceeds 128 KiB', 413);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBody) {
      request.resume();
      throw new InputError('Request body exceeds 128 KiB', 413);
    }
    chunks.push(bytes);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new InputError('Request body must be valid JSON');
  }
}

function assignMark(input: unknown) {
  const { target } = object(input, 'Request body');
  if (target !== 'listener' && target !== 'dsp' && target !== 'plant') {
    throw new InputError('target must be listener, dsp, or plant');
  }
  const markId = randomUUID();
  const plaintext = { markId, target };
  const hexadecimal = BigInt(`0x${markId.replaceAll('-', '')}`).toString(16).padStart(32, '0');
  const encodedId = [hexadecimal.slice(0, 8), hexadecimal.slice(8, 12), hexadecimal.slice(12, 16),
    hexadecimal.slice(16, 20), hexadecimal.slice(20)].join('-');
  return { ...envelope('marks', 'Marks', plaintext, { markId: encodedId, target }, []), markId, target };
}

async function route(request: IncomingMessage, response: ServerResponse, workspace: boolean, shutdown?: AbortSignal,
  previews?: PreviewWorkspace) {
  response.setHeader('Cache-Control', 'no-store');
  if (workspace) setWorkspaceHeaders(response);
  else cors(request, response);
  const path = request.url?.split('?')[0] ?? '';
  const job = /^\/api\/jobs\/([^/]+)$/.exec(path);
  const allowed = path === '/api/jobs' ? 'GET' : path === '/api/marks' || path === '/api/platform-evidence' || path === '/api/platform-audio' || job ? 'POST' : undefined;
  try {
    const host = request.headers.host ?? '';
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host)) {
      throw new InputError('Host must be local', 403);
    }
    if (workspace) {
      if (!['127.0.0.1', '::1'].includes(request.socket.localAddress ?? '')
        || !['127.0.0.1', '::1'].includes(request.socket.remoteAddress ?? '')) {
        throw new InputError('The workspace is available only on this computer', 403);
      }
      const { origin, 'sec-fetch-site': site } = request.headers;
      const ownOrigin = URL.parse(`http://${host}`)?.origin;
      if ((origin !== undefined && origin !== ownOrigin)
        || (path.startsWith('/api/') && site !== undefined && site !== 'none' && site !== 'same-origin')) {
        throw new InputError('The workspace API requires its own origin', 403);
      }
      if (await servePreviewAdmin(previews, request, response, path, json, shutdown)) return;
      if (!allowed && await serveWorkspaceFile(request, response, path)) return;
    }
    if (!allowed) throw new InputError('Unknown endpoint', 404);
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
      return;
    }
    if (request.method !== allowed) {
      response.setHeader('Allow', `${allowed}, OPTIONS`);
      throw new InputError('Method not allowed', 405);
    }
    if (path === '/api/jobs') {
      send(response, 200, catalog());
      return;
    }
    const input = await json(request);
    if (path === '/api/platform-evidence') {
      send(response, 200, await lookupPlatformEvidence(input));
      return;
    }
    if (path === '/api/platform-audio') {
      const client = new AbortController();
      response.once('close', () => { if (!response.writableEnded) client.abort(); });
      send(response, 200, await fetchPlatformAudio(input, shutdown ? AbortSignal.any([client.signal, shutdown]) : client.signal));
      return;
    }
    if (path === '/api/marks') {
      send(response, 201, assignMark(input));
      return;
    }
    const client = new AbortController();
    response.once('close', () => {
      if (!response.writableEnded) client.abort();
    });
    const signal = shutdown ? AbortSignal.any([client.signal, shutdown]) : client.signal;
    const result = fogEnabled ? await runFogJob(job![1], input, signal) : runJob(job![1], input);
    send(response, 200, result);
  } catch (error) {
    if (response.destroyed) return;
    if (path.startsWith('/api/previews/')) request.resume();
    if (error instanceof InputError || error instanceof FogError) {
      send(response, error.status, { error: error.message });
      return;
    }
    send(response, 500, { error: 'Computation failed' });
  }
}

export function createApi(shutdown?: AbortSignal, previews?: PreviewWorkspace) {
  const workspace = process.env.SIGNET_SERVE_WEB === '1';
  return createServer((request, response) => void route(request, response, workspace, shutdown, previews));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const host = process.env.SIGNET_HOST ?? '::1';
  if (host !== '::1' && host !== '127.0.0.1') throw new Error('SIGNET_HOST must be ::1 or 127.0.0.1');
  const portString = process.env.SIGNET_PORT ?? '8787';
  const port = Number(portString);
  if (!/^\d{1,5}$/.test(portString) || port < 1 || port > 65535) {
    throw new Error('SIGNET_PORT must be a port number from 1 to 65535');
  }
  const shutdown = new AbortController();
  const settings = previewSettings();
  if (settings && process.env.SIGNET_SERVE_WEB !== '1') throw new Error('Album previews require SIGNET_SERVE_WEB=1');
  if (settings?.port === port) throw new Error('Use a different port for the listener service');
  const previews = settings && openPreviews(settings);
  const listener = previews && createPreviewListener(previews);
  const server = createApi(shutdown.signal, previews);
  const stop = () => {
    shutdown.abort();
    const closeWorkspace = new Promise<void>(done => server.close(() => done()));
    const closeListener = new Promise<void>(done => listener ? listener.close(() => done()) : done());
    void Promise.all([closeWorkspace, closeListener]).then(() => previews?.store.close());
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  server.listen(port, host, () => {
    const address = host === '::1' ? '[::1]' : host;
    const service = process.env.SIGNET_SERVE_WEB === '1' ? 'workspace' : 'API';
    console.log(`Signet ${service} listening at http://${address}:${port} (${fogEnabled ? 'Fog' : 'local'} computation)`);
  });
  if (listener && settings) listener.listen(settings.port, '127.0.0.1', () => {
    console.log(`Signet listener listening at 127.0.0.1:${settings.port} (${settings.origin.origin})`);
  });
}
