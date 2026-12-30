// The .riffle format (docs/format.md) and the colour reduction that feeds it.
// No DOM in here, so it runs in Node tests as well as in the page.

export const HEADER = 128;
export const MAX_BYTES = 3 * 1024 * 1024; // one flash slot on the device
export const RATE = 16000;

const crcTable = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const to565 = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
export const from565 = (c) => {
  const r = c >> 11, g = (c >> 5) & 63, b = c & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2)];
};

const align4 = (n) => (n + 3) & ~3;
export const frameBytes = (w, h, bits) => Math.ceil((w * bits) / 8) * h;

/**
 * reel: {title, width, height, bits: 1|4, ends, palette: Uint16Array(16),
 *        frames: Uint8Array[] (one palette index per pixel),
 *        track: Int16Array, song: bool, whole: bool, clips: Int16Array[], cues: [{frame, clip}], rate}
 */
export function encode(reel) {
  const { width: w, height: h, bits, frames } = reel;
  const track = reel.track ?? new Int16Array(0);
  const clips = reel.clips ?? [], cues = reel.cues ?? [];
  const fb = frameBytes(w, h, bits), stride = fb / h;

  let at = HEADER;
  const place = (n) => { const o = at; at = align4(at + n); return o; };
  const framesAt = place(fb * frames.length);
  const trackAt = place(track.length * 2);
  const clipTable = place(clips.length * 8);
  const cueTable = place(cues.length * 4);
  const clipAt = clips.map((c) => place(c.length * 2));

  const out = new Uint8Array(at), v = new DataView(out.buffer);
  out.set([82, 70, 76, 49]); // RFL1
  v.setUint16(4, w, true); v.setUint16(6, h, true);
  v.setUint8(8, bits); v.setUint8(9, (reel.ends ? 1 : 0) | (reel.song ? 2 : 0) | (reel.whole ? 4 : 0));
  v.setUint16(10, frames.length, true);
  v.setUint32(12, framesAt, true);
  v.setUint32(16, trackAt, true); v.setUint32(20, track.length, true);
  v.setUint32(24, reel.rate ?? RATE, true);
  v.setUint32(28, clipTable, true);
  v.setUint16(32, clips.length, true); v.setUint16(34, cues.length, true);
  v.setUint32(36, cueTable, true);
  v.setUint32(40, at, true);
  for (let i = 0; i < 16; i++) v.setUint16(48 + i * 2, reel.palette[i] ?? 0, true);
  out.set(titleBytes(reel.title ?? ''), 80);

  frames.forEach((px, f) => {
    let o = framesAt + f * fb;
    for (let y = 0; y < h; y++, o += stride)
      for (let x = 0; x < w; x++) {
        const p = px[y * w + x];
        if (bits === 4) out[o + (x >> 1)] |= x & 1 ? p : p << 4;
        else if (p) out[o + (x >> 3)] |= 128 >> (x & 7);
      }
  });
  const putPcm = (pcm, o) => { for (let i = 0; i < pcm.length; i++) v.setInt16(o + i * 2, pcm[i], true); };
  putPcm(track, trackAt);
  clips.forEach((c, i) => {
    v.setUint32(clipTable + i * 8, clipAt[i], true);
    v.setUint32(clipTable + i * 8 + 4, c.length, true);
    putPcm(c, clipAt[i]);
  });
  cues.forEach((c, i) => {
    v.setUint16(cueTable + i * 4, c.frame, true);
    v.setUint16(cueTable + i * 4 + 2, c.clip, true);
  });
  v.setUint32(44, crc32(out), true);
  return out;
}

// Cut to 47 bytes without leaving half a character behind.
function titleBytes(s) {
  const enc = new TextEncoder();
  let chars = [...s], b = enc.encode(s);
  while (b.length > 47) { chars.pop(); b = enc.encode(chars.join('')); }
  return b;
}

export function decode(bytes) {
  const bad = (why) => { throw new Error(`Not a usable .riffle file: ${why}`); };
  if (bytes.length < HEADER) bad('too short');
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'RFL1') bad('wrong type');
  if (v.getUint32(40, true) !== bytes.length) bad('size does not match');
  const copy = bytes.slice(); copy.fill(0, 44, 48);
  if (crc32(copy) !== v.getUint32(44, true)) bad('damaged');

  const width = v.getUint16(4, true), height = v.getUint16(6, true), bits = v.getUint8(8);
  const count = v.getUint16(10, true);
  if (!width || !height || !count || (bits !== 1 && bits !== 4)) bad('bad picture size');
  const need = (o, n, what) => { if (o % 4 || o < HEADER || o + n > bytes.length) bad(`${what} out of range`); };

  const fb = frameBytes(width, height, bits), stride = fb / height, framesAt = v.getUint32(12, true);
  need(framesAt, fb * count, 'pictures');
  const frames = Array.from({ length: count }, (_, f) => {
    const px = new Uint8Array(width * height);
    for (let y = 0, o = framesAt + f * fb; y < height; y++, o += stride)
      for (let x = 0; x < width; x++)
        px[y * width + x] = bits === 4
          ? (x & 1 ? bytes[o + (x >> 1)] & 15 : bytes[o + (x >> 1)] >> 4)
          : (bytes[o + (x >> 3)] >> (7 - (x & 7))) & 1;
    return px;
  });
  const pcm = (o, n) => {
    if (n) need(o, n * 2, 'sound');
    return Int16Array.from({ length: n }, (_, i) => v.getInt16(o + i * 2, true));
  };
  const rate = v.getUint32(24, true);
  if (rate < 4000 || rate > 48000) bad('bad sample rate');
  const track = pcm(v.getUint32(16, true), v.getUint32(20, true));
  const clipTable = v.getUint32(28, true), nClips = v.getUint16(32, true);
  const nCues = v.getUint16(34, true), cueTable = v.getUint32(36, true);
  if (nClips) need(clipTable, nClips * 8, 'clip table');
  if (nCues) need(cueTable, nCues * 4, 'cue table');
  const clips = Array.from({ length: nClips }, (_, i) =>
    pcm(v.getUint32(clipTable + i * 8, true), v.getUint32(clipTable + i * 8 + 4, true)));
  const cues = Array.from({ length: nCues }, (_, i) => ({
    frame: v.getUint16(cueTable + i * 4, true), clip: v.getUint16(cueTable + i * 4 + 2, true),
  }));
  if (cues.some((c) => c.frame >= count || c.clip >= nClips)) bad('cue out of range');

  const t = bytes.subarray(80, 128), end = t.indexOf(0);
  if (end < 0) bad('title has no end');
  return {
    title: new TextDecoder().decode(t.subarray(0, end)), width, height, bits,
    ends: !!(v.getUint8(9) & 1), song: !!(v.getUint8(9) & 2), whole: !!(v.getUint8(9) & 4), rate, frames, track, clips, cues,
    palette: Uint16Array.from({ length: 16 }, (_, i) => v.getUint16(48 + i * 2, true)),
  };
}

// ---- Colour reduction ----------------------------------------------------------

/** Pick up to 16 colours that suit every frame (median cut on a 15-bit histogram). */
export function pickPalette(frames) {
  const hist = new Uint32Array(32768);
  for (const f of frames)
    for (let i = 0; i < f.length; i += 4)
      hist[((f[i] >> 3) << 10) | ((f[i + 1] >> 3) << 5) | (f[i + 2] >> 3)]++;
  const all = [];
  for (let k = 0; k < 32768; k++) if (hist[k]) all.push([k >> 10, (k >> 5) & 31, k & 31, hist[k]]);
  const weigh = (list) => {
    let best = 0, axis = 0, n = 0;
    for (const c of list) n += c[3];
    for (let a = 0; a < 3; a++) {
      let lo = 31, hi = 0;
      for (const c of list) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; }
      const d = (hi - lo) * [1, 1.3, 0.8][a];
      if (d > best) { best = d; axis = a; }
    }
    return { list, axis, score: best * Math.pow(n, 0.35) };
  };
  const boxes = [weigh(all)];
  while (boxes.length < 16) {
    boxes.sort((a, b) => b.score - a.score);
    const { list, axis, score } = boxes[0];
    if (!score) break;
    list.sort((a, b) => a[axis] - b[axis]);
    const half = list.reduce((s, c) => s + c[3], 0) / 2;
    let cut = 1;
    for (let s = list[0][3]; cut < list.length - 1 && s < half; cut++) s += list[cut][3];
    boxes.splice(0, 1, weigh(list.slice(0, cut)), weigh(list.slice(cut)));
  }
  const pal = new Uint16Array(16);
  boxes.forEach(({ list }, i) => {
    let r = 0, g = 0, b = 0, n = 0;
    for (const c of list) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; n += c[3]; }
    const up = (s) => Math.round(((s / n) * 255) / 31);
    pal[i] = to565(up(r), up(g), up(b));
  });
  return pal;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16 - 0.5);

/** RGBA frame -> palette indexes. `grain` 0..1 adds an ordered dither, which holds still between pages. */
export function toIndexes(rgba, w, h, palette, grain = 0) {
  const pal = Array.from(palette, from565), cache = new Int8Array(32768).fill(-1);
  const out = new Uint8Array(w * h), clamp = (n) => (n < 0 ? 0 : n > 255 ? 255 : n);
  for (let y = 0, i = 0, o = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4, o++) {
      const d = grain * 48 * BAYER[(y & 3) * 4 + (x & 3)];
      const r = clamp(rgba[i] + d), g = clamp(rgba[i + 1] + d), b = clamp(rgba[i + 2] + d);
      const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      if (cache[k] < 0) {
        let best = 1e9;
        const R = (r & 248) | 4, G = (g & 248) | 4, B = (b & 248) | 4;
        pal.forEach((p, n) => {
          const e = 3 * (p[0] - R) ** 2 + 6 * (p[1] - G) ** 2 + (p[2] - B) ** 2;
          if (e < best) { best = e; cache[k] = n; }
        });
      }
      out[o] = cache[k];
    }
  return out;
}

export const INK_PALETTE = Uint16Array.from([to565(236, 234, 226), to565(28, 28, 32)]);

/** RGBA frame -> 1 bit per pixel, the way an e-paper page would show it. 1 is ink. */
export function toInk(rgba, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0, i = 0, o = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4, o++) {
      const lum = (rgba[i] * 0.3 + rgba[i + 1] * 0.59 + rgba[i + 2] * 0.11) / 255;
      out[o] = lum + BAYER[(y & 3) * 4 + (x & 3)] * 0.9 < 0.5 ? 1 : 0;
    }
  return out;
}
