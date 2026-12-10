import assert from 'node:assert/strict';
import test from 'node:test';
import { perceptualImageHash } from '../web/src/work/image-fingerprint.ts';

function splitImage(splitOnX: boolean, brightness: number) {
  return Uint8ClampedArray.from({ length: 32 * 32 * 4 }, (_, index) => {
    const pixel = Math.floor(index / 4);
    const position = splitOnX ? pixel % 32 : Math.floor(pixel / 32);
    return index % 4 === 3 ? 255 : (position < 16 ? 25 : 190) + brightness;
  });
}

test('merch hashes keep a design match after a brightness change', () => {
  const artwork = perceptualImageHash(splitImage(true, 0));
  assert.match(artwork, /^[0-9a-f]{16}$/);
  assert.equal(artwork, perceptualImageHash(splitImage(true, 40)));
});

test('merch hashes distinguish simple designs whose layouts differ', () => {
  const first = BigInt(`0x${perceptualImageHash(splitImage(true, 0))}`);
  const second = BigInt(`0x${perceptualImageHash(splitImage(false, 0))}`);
  const differences = (first ^ second).toString(2).replaceAll('0', '').length;
  assert.ok(differences > 6, `Different designs should exceed the 6-bit threshold, got ${differences}.`);
});
