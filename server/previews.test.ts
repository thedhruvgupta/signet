import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApi } from './index.ts';
import { createPreviewListener, openPreviews, type PreviewWorkspace } from './previews.ts';
import { PreviewStore } from './previews-store.ts';

async function bind(server: Server) {
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  assert(address && typeof address === 'object');
  return `http://127.0.0.1:${address.port}`;
}

function audioFile() {
  const rate = 44_100;
  const bytes = Buffer.alloc(44 + rate * 4);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36); bytes.writeUInt32LE(bytes.length - 44, 40);
  for (let offset = 44; offset < bytes.length; offset += 2) {
    const time = (offset - 44) / (2 * rate);
    bytes.writeInt16LE(Math.round(Math.sin(2 * Math.PI * time * 400) * 5000), offset);
  }
  return bytes;
}

const hasEncoder = spawnSync(process.env.SIGNET_FFMPEG || 'ffmpeg', ['-version']).status === 0;
const skip = !hasEncoder && !process.env.SIGNET_TEST_RECORDING ? 'Install FFmpeg to run the audio upload test' : false;

test('upload, redeem, stream, end, expire, and revoke a private album using both HTTP services', { skip }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'signet-previews-'));
  let now = Date.now();
  const store = new PreviewStore(directory, () => now);
  const workspace: PreviewWorkspace = { store, origin: new URL('http://127.0.0.1'), busy: false };
  const previous = process.env.SIGNET_SERVE_WEB;
  process.env.SIGNET_SERVE_WEB = '1';
  const admin = createApi(undefined, workspace);
  if (previous === undefined) delete process.env.SIGNET_SERVE_WEB;
  else process.env.SIGNET_SERVE_WEB = previous;
  const listener = createPreviewListener(workspace);
  t.after(async () => {
    await Promise.all([admin, listener].map(server => new Promise<void>(done => server.close(() => done()))));
    store.close();
    await rm(directory, { recursive: true, force: true });
  });
  const local = await bind(admin);
  const publicUrl = await bind(listener);
  workspace.origin = new URL(publicUrl);
  const post = (base: string, path: string, value: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(value),
    });

  assert.equal((await fetch(publicUrl + '/api/previews/list')).status, 404);
  assert.equal((await fetch(publicUrl + '/api/jobs')).status, 404);
  assert.equal((await fetch(publicUrl + '/')).status, 200);
  assert.equal((await fetch(publicUrl + '/preview.js')).status, 200);
  assert.equal((await fetch(publicUrl + '/signet.png')).status, 200);
  assert.equal((await post(local, '/api/previews/albums', { title: 'Tour advance', artist: 'Band' }, { Origin: publicUrl })).status, 403);
  const created = await post(local, '/api/previews/albums', { title: 'Tour advance', artist: 'Band' });
  assert.equal(created.status, 201);
  const album = await created.json() as { id: string };
  const albumPath = `/api/previews/albums/${album.id}`;

  const inviteBody = { recipient: 'Promoter', limit: 1, expiresInDays: 7 };
  assert.equal((await post(local, `${albumPath}/invites`, inviteBody)).status, 409);
  const upload = (bytes: Buffer, title: string) => fetch(local + albumPath + '/tracks', {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Track-Title': encodeURIComponent(title) },
    body: bytes,
  });
  const failed = await upload(Buffer.from('invalid audio'), 'Broken');
  assert.equal(failed.status, 422);
  assert(!((await readdir(directory)).some(name => name.startsWith('.upload-'))));
  const source = process.env.SIGNET_TEST_RECORDING ? await readFile(process.env.SIGNET_TEST_RECORDING) : audioFile();
  const uploaded = await upload(source, 'First cut');
  assert.equal(uploaded.status, 201, await uploaded.clone().text());
  const track = await uploaded.json() as { id: string; title: string };
  const encoreUpload = await upload(audioFile(), 'Encore');
  assert.equal(encoreUpload.status, 201);
  const encore = await encoreUpload.json() as typeof track;
  const unusedUpload = await upload(audioFile(), 'Rough take');
  assert.equal(unusedUpload.status, 201);
  const unused = await unusedUpload.json() as typeof track;
  const before = [track, encore, unused];
  const revised = [encore, { ...track, title: 'Final mix' }];
  const edit = (baseline: typeof before, tracks: typeof before) => fetch(local + albumPath + '/tracks', {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ before: baseline, tracks }),
  });
  assert.equal((await edit(before, [encore, encore])).status, 400);
  assert.equal((await edit(before, [{ id: '0f89e66e-8666-4fa8-bae1-3d2792627cee', title: 'Foreign track' }])).status, 400);
  const edited = await edit(before, revised);
  assert.equal(edited.status, 200);
  assert.deepEqual(await edited.json(), { tracks: revised, cleanupPending: false });
  assert(!(await readdir(directory)).includes(`${unused.id}.mp3`));
  assert.equal((await edit(before, before)).status, 409);

  const issued = await post(local, `${albumPath}/invites`, inviteBody);
  assert.equal(issued.status, 201);
  const invite = await issued.json() as { id: string; url: string };
  const url = new URL(invite.url);
  assert.equal(url.origin, publicUrl);
  const token = url.hash.slice(1);
  assert(!JSON.stringify(store.list()).includes(token));
  assert(!(await readFile(join(directory, 'previews.sqlite'))).includes(token.split('.')[1]));
  assert.equal((await upload(audioFile(), 'After release')).status, 409);
  assert.equal((await edit(revised, [track])).status, 409);
  const view = (cookie?: string) => post(publicUrl, '/preview/view', { token }, { Origin: publicUrl, ...(cookie ? { Cookie: cookie } : {}) });
  const start = (cookie: string) => post(publicUrl, '/preview/start', { token }, { Origin: publicUrl, Cookie: cookie });
  const media = publicUrl + `/media/${invite.id}/${track.id}`;
  assert.equal((await fetch(media)).status, 403);
  assert.equal((await post(publicUrl, '/preview/view', { token })).status, 403);
  const firstView = await view();
  const firstCookie = firstView.headers.get('Set-Cookie')?.split(';')[0];
  assert(firstCookie);
  const openedInvite = await firstView.json();
  assert.equal(openedInvite.remaining, 1);
  assert.deepEqual(openedInvite.tracks, revised);
  const secondCookie = (await view()).headers.get('Set-Cookie')?.split(';')[0];
  assert(secondCookie && secondCookie !== firstCookie);
  assert.equal((await fetch(media, { headers: { Cookie: firstCookie } })).status, 403);

  const attempts = await Promise.all([start(firstCookie), start(secondCookie)]);
  assert.deepEqual(attempts.map(attempt => attempt.status).sort(), [200, 409]);
  const winner = attempts.findIndex(attempt => attempt.ok);
  const [active, inactive] = winner === 0 ? [firstCookie, secondCookie] : [secondCookie, firstCookie];
  const started = await attempts[winner].json();
  assert.equal(started.remaining, 0);
  assert.equal(started.tracks.length, 2);
  const resumed = await start(active);
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).remaining, 0);

  const stream = await fetch(media, { headers: { Cookie: active, Range: 'bytes=0-1023' } });
  assert.equal(stream.status, 206);
  assert.equal(stream.headers.get('Content-Type'), 'audio/mpeg');
  assert.match(stream.headers.get('Content-Range') ?? '', /^bytes 0-1023\/\d+$/);
  assert.match(stream.headers.get('Cache-Control') ?? '', /no-store/);
  const preview = Buffer.from(await stream.arrayBuffer());
  assert.equal(preview.length, 1024);
  assert.notDeepEqual(preview, source.subarray(0, 1024));
  assert.equal((await fetch(media, { headers: { Cookie: inactive } })).status, 403);
  assert.equal((await fetch(media, { headers: { Cookie: active, Range: 'bytes=999999999-' } })).status, 416);
  const other = store.createAlbum('Other project', 'Band');
  const otherTrack = store.addTrack(other.id, '0f89e66e-8666-4fa8-bae1-3d2792627cee', 'Other');
  assert.equal((await fetch(publicUrl + `/media/${invite.id}/${otherTrack.id}`, { headers: { Cookie: active } })).status, 403);

  const finish = await post(publicUrl, '/preview/finish', { token, session: started.session }, { Origin: publicUrl, Cookie: active });
  assert.equal(finish.status, 200);
  assert.equal((await start(active)).status, 410);
  assert.equal((await fetch(media, { headers: { Cookie: active } })).status, 403);

  const next = store.issue(album.id, 'Listener 2', 2, now + 60_000);
  const nextBody = { token: next.token };
  const nextView = await post(publicUrl, '/preview/view', nextBody, { Origin: publicUrl });
  const nextCookie = nextView.headers.get('Set-Cookie')?.split(';')[0];
  assert(nextCookie);
  const nextHeaders = { Origin: publicUrl, Cookie: nextCookie };
  const opened = await post(publicUrl, '/preview/start', nextBody, nextHeaders);
  assert.equal(opened.status, 200);
  const { session } = await opened.json();
  assert.equal((await post(publicUrl, '/preview/finish', { ...nextBody, session }, nextHeaders)).status, 200);
  const reopened = await post(publicUrl, '/preview/start', nextBody, nextHeaders);
  assert.equal(reopened.status, 200);
  assert.notEqual((await reopened.json()).session, session);
  assert.equal((await post(publicUrl, '/preview/finish', { ...nextBody, session }, nextHeaders)).status, 409);
  const nextMedia = publicUrl + `/media/${next.id}/${track.id}`;
  const currentStream = await fetch(nextMedia, { method: 'HEAD', headers: { Cookie: nextCookie } });
  assert.equal(currentStream.status, 200);
  now += 60_001;
  assert.equal((await fetch(nextMedia, { headers: { Cookie: nextCookie } })).status, 403);
  now -= 60_001;
  const revoke = await fetch(local + `/api/previews/invites/${next.id}`, { method: 'DELETE' });
  assert.equal(revoke.status, 200);
  assert.equal((await post(publicUrl, '/preview/view', nextBody, { Origin: publicUrl })).status, 410);
  assert.equal((await fetch(nextMedia, { headers: { Cookie: nextCookie } })).status, 403);
  assert.equal((await fetch(local + albumPath, { method: 'DELETE' })).status, 200);
  assert(!(await readdir(directory)).some(name => name.endsWith('.mp3')));
});

test('startup retries queued removal of private playback copies', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'signet-preview-cleanup-'));
  const settings = { directory, port: 8790, origin: new URL('http://127.0.0.1:8790') };
  const id = '08997d24-d06b-4be6-964c-c3c97a331207';
  const path = join(directory, `${id}.mp3`);
  try {
    const initial = openPreviews(settings).store;
    const album = initial.createAlbum('Deleted record', 'Artist');
    initial.addTrack(album.id, id, 'Track');
    await mkdir(path);
    initial.removeAlbum(album.id);
    initial.close();

    const retry = openPreviews(settings).store;
    assert.deepEqual(retry.list(), []);
    assert.deepEqual(retry.cleanupDue(), [id]);
    retry.close();

    await rm(path, { recursive: true });
    await writeFile(path, 'temporary preview fixture');
    const reopened = openPreviews(settings).store;
    assert.deepEqual(reopened.cleanupDue(), []);
    assert(!(await readdir(directory)).includes(`${id}.mp3`));
    reopened.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
