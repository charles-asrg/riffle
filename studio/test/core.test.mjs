import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode, encode, from565, pickPalette, toIndexes, toInk } from '../js/reel.js';
import { Glide, PageClock } from '../js/clock.js';
import { Scrub } from '../js/scrub.js';
import { fixture } from './write_fixture.mjs';

test('a reel survives the trip to a file and back', () => {
  for (const bits of [4, 1]) {
    const reel = { ...fixture(), bits, song: bits === 1, whole: bits === 4 };
    if (bits === 1) reel.frames = reel.frames.map((f) => f.map((p) => p & 1));
    const back = decode(encode(reel));
    for (const k of ['title', 'width', 'height', 'bits', 'ends', 'song', 'whole', 'rate', 'palette', 'frames', 'track', 'clips', 'cues'])
      assert.deepEqual(back[k], reel[k], k);
  }
});

test('long titles are cut between characters', () => {
  const t = decode(encode({ ...fixture(), title: '🐋'.repeat(20) })).title;
  assert.equal(t, '🐋'.repeat(11));
});

test('damaged files are refused', () => {
  const good = encode(fixture());
  for (const at of [0, 5, 45, 60, 200, good.length - 1]) {
    const bad = good.slice(); bad[at] ^= 1;
    assert.throws(() => decode(bad), /Not a usable/);
  }
  assert.throws(() => decode(good.slice(0, -4)), /Not a usable/);
});

test('the page clock matches the firmware', () => {
  let c = new PageClock(1, false, false);
  for (const line of readFileSync(new URL('../../firmware/test/clock_trace.txt', import.meta.url), 'utf8').split('\n')) {
    const [op, ...n] = line.split(' '), [a, b, d, want] = n.map(Number);
    if (op === 'set') { c = new PageClock(a, !!b, !!d); continue; }
    if (op === 'glide') { assert.equal(new Glide(a, b, 5000, 200).at(5000 + d * 2), want, line); continue; }
    if (op === 'move') c.move(a);
    else if (op === 'rewind') assert.equal(c.rewind(), !!a, line);
    else continue;
    assert.deepEqual([c.position, c.frame], [b, d], line);
  }
});

test('sound follows the pages', () => {
  const s = new Scrub(), out = new Float32Array(900), at = (i) => Math.round(out[i] * 32768);
  s.load(fixture());
  s.page(1, 1 / 16); s.render(out);
  assert.equal(at(500), 500);
  s.render(out);
  assert.equal(at(899), 0);
  s.jump(2); s.page(1, 1 / 16); s.render(out);
  assert.equal(at(500), 1500);
  s.jump(1); s.page(2, 0.1); s.jump(2); s.render(out);
  assert.deepEqual([at(0), at(4), at(5)], [-100, -500, 0]);
  s.load(fixture()); s.page(5, 0.1); s.jump(5); s.render(out);
  assert.deepEqual([at(0), at(4)], [-199, -1000], 'cues on pictures in between');
});

test('a song keeps its own speed and carries on after a stop', () => {
  const s = new Scrub(), out = new Float32Array(1000), at = (i) => Math.round(out[i] * 32768);
  s.load({ ...fixture(), song: true });
  s.page(1, 0.01); s.render(out);
  assert.deepEqual([at(500), at(999)], [500, 999]);
  s.jump(0); s.render(out);
  assert.equal(at(50), 1050);
  s.render(new Float32Array(16000)); s.render(out);
  assert.equal(at(999), 0);
  const stopped = s.head;
  s.page(2, 0.1); s.render(out);
  assert.equal(at(300), Math.floor(stopped) + 300);
});

test('colours are kept when there are few enough of them', () => {
  const w = 16, h = 4, px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([(i % 4) * 80, 40, 255 - (i % 4) * 80, 255], i * 4);
  const pal = pickPalette([px]), ix = toIndexes(px, w, h, pal);
  ix.forEach((p, i) => from565(pal[p]).forEach((c, k) =>
    assert.ok(Math.abs(c - px[i * 4 + k]) <= 10, `${c} for ${px[i * 4 + k]}`)));
});

test('ink is solid for black and white, mixed for grey', () => {
  const fill = (v) => toInk(new Uint8ClampedArray(64 * 4).fill(v), 8, 8).reduce((a, b) => a + b);
  assert.deepEqual([fill(0), fill(255)], [64, 0]);
  assert.ok(fill(128) > 20 && fill(128) < 44);
});
