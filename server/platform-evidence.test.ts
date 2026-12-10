import assert from 'node:assert/strict';
import { test } from 'node:test';
import { InputError } from './input.ts';
import { lookupPlatformEvidence } from './platform-evidence.ts';

const video = 'jNQXAC9IVRw';
const youtube = `https://www.youtube.com/watch?v=${video}`;
const soundcloud = 'https://soundcloud.com/forss/flickermood';

function assertStatus(status: number) {
  return (error: unknown) => error instanceof InputError && error.status === status;
}

test('looks up public YouTube video links at the fixed endpoint and strips unrelated parameters', async () => {
  const expectedEndpoint = new URL('https://www.youtube.com/oembed');
  expectedEndpoint.searchParams.set('url', youtube);
  expectedEndpoint.searchParams.set('format', 'json');
  const links = [youtube, `https://youtu.be/${video}`, `https://m.youtube.com/shorts/${video}`,
    `https://youtube.com/live/${video}`, `https://music.youtube.com/watch?v=${video}`,
    `https://www.youtube-nocookie.com/embed/${video}`];

  for (const link of links) {
    const result = await lookupPlatformEvidence({ url: `${link}${link.includes('?') ? '&' : '?'}token=private#anchor` },
      async (input, options) => {
        assert.equal(String(input), expectedEndpoint.href);
        assert.equal(options?.redirect, 'error');
        assert.ok(options?.signal instanceof AbortSignal);
        return Response.json({ title: 'Me at the zoo', author_name: 'jawed', html: '<iframe></iframe>',
          thumbnail_url: 'https://example.com/photo' });
      });
    assert.deepEqual(result, { platform: 'YouTube', url: youtube, title: 'Me at the zoo', author: 'jawed',
      retrievedAt: new Date(result.retrievedAt).toISOString() });
  }
});

test('passes public SoundCloud tracks, sets, and app links only to SoundCloud oEmbed', async () => {
  for (const url of [soundcloud, 'https://soundcloud.com/forss/sets/soulhack', 'https://on.soundcloud.com/kdCgz']) {
    const result = await lookupPlatformEvidence({ url: `${url}?si=private#anchor` }, async (input, options) => {
      const endpoint = new URL(String(input));
      assert.equal(`${endpoint.origin}${endpoint.pathname}`, 'https://soundcloud.com/oembed');
      assert.equal(endpoint.searchParams.get('url'), url);
      assert.equal(options?.redirect, 'error');
      return Response.json({ title: 'Flickermood by Forss' });
    });
    assert.equal(result.platform, 'SoundCloud');
    assert.equal(result.url, url);
    assert.equal(result.title, 'Flickermood by Forss');
    assert.ok(!Object.hasOwn(result, 'author'));
  }
});

test('rejects generic, malformed, and private link paths without a provider request', async () => {
  for (const url of [null, `http://youtube.com/watch?v=${video}`, `https://youtube.com.evil.test/watch?v=${video}`,
    `https://private@youtube.com/watch?v=${video}`, `https://youtube.com:444/watch?v=${video}`,
    `https://youtube.com/watch?v=${video}&v=invalid`, `https://youtu.be/${video}/extra`,
    'https://example.test/song', `${soundcloud}/s-key`, `${soundcloud}/s%2Dkey`,
    'https://soundcloud.com/forss/sets/soulhack/s-key', 'https://on.soundcloud.com/kdCgz/extra']) {
    let called = false;
    await assert.rejects(() => lookupPlatformEvidence({ url }, async () => {
      called = true;
      return Response.json({ title: 'Unexpected request' });
    }), assertStatus(400));
    assert.equal(called, false);
  }
});

test('maps upstream failures to actionable errors and bounds provider responses', async () => {
  for (const [response, status] of [
    [Response.redirect('https://example.test'), 502],
    [new Response(null, { status: 403 }), 404],
    [new Response(null, { status: 429 }), 429],
    [Response.json({ html: '<iframe></iframe>' }), 502],
    [Response.json({ title: 'x', html: 'a'.repeat(70_000) }), 502],
  ] as const) {
    await assert.rejects(() => lookupPlatformEvidence({ url: youtube }, async () => response), assertStatus(status));
  }
  await assert.rejects(() => lookupPlatformEvidence({ url: youtube }, async () => {
    throw new DOMException('Timed out', 'TimeoutError');
  }), assertStatus(504));
});
