import { readFile, realpath } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

const webDirectory = new URL('../web/', import.meta.url);
const assetName = /^assets\/[a-zA-Z0-9][a-zA-Z0-9_.-]*-[a-zA-Z0-9_-]{8,}\.(css|js|png|svg|webp|woff2)$/;
const mimeTypes: Record<string, string> = {
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
};

export function setWorkspaceHeaders(response: ServerResponse) {
  response.setHeader('Content-Security-Policy', [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '));
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
}

export async function serveWorkspaceFile(request: IncomingMessage, response: ServerResponse, path: string) {
  const index = path === '/' || path === '/index.html';
  const relativeName = index ? 'index.html' : path.slice(1);
  const asset = assetName.exec(relativeName);
  if (!index && (!path.startsWith('/') || !asset)) return false;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return true;
  }

  let bytes: Buffer;
  try {
    const file = join(await realpath(webDirectory), 'dist', relativeName);
    // The build is expected to contain ordinary files in this workspace.
    if (await realpath(file) !== file) return false;
    bytes = await readFile(file);
  } catch {
    if (!index) return false;
    response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : 'Build the Signet web app before opening the workspace.');
    return true;
  }

  response.writeHead(200, {
    'Content-Type': asset ? mimeTypes[asset[1]] : 'text/html; charset=utf-8',
    'Content-Length': bytes.length,
    'Cache-Control': asset ? 'private, max-age=31536000, immutable' : 'no-store',
  });
  response.end(request.method === 'HEAD' ? undefined : bytes);
  return true;
}
