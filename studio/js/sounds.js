// Sounds made from arithmetic, so there is nothing to license. Each entry returns what a
// reel needs: {track} moves with the pages, {clips, cues} go off when a page appears.
import { RATE } from './reel.js';

export const PACE = 12; // pages a second at which a track plays at its natural speed

const pcm = (seconds, f) => {
  const n = Math.round(seconds * RATE), out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.max(-1, Math.min(1, f(i / RATE, i / n))) * 30000;
  return out;
};
const noise = (seed) => { let s = seed; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff) - 1; };
const tau = Math.PI * 2;
const bell = (x, mid, wide) => Math.exp(-(((x - mid) / wide) ** 2));

const whale = (n) => {
  const hiss = noise(7); let low = 0, a = 0, b = 0;
  return { track: pcm(n / PACE, (t, p) => {
    const x = (p * n / 24) % 1;
    a += (150 + 130 * Math.sin(x * tau * 1.5) + 14 * Math.sin(t * 34)) / RATE;
    b += (96 + 40 * Math.sin(x * tau + 1)) / RATE;
    low += (hiss() - low) * 0.18;
    const song = Math.sin(a * tau) * 0.3 + Math.sin(a * tau * 2) * 0.12 + Math.sin(b * tau) * 0.22;
    return song * (0.35 + 0.65 * Math.sin(x * Math.PI)) + low * 1.5 * (bell(x, 0.24, 0.06) * 0.6 + bell(x, 0.8, 0.09));
  }) };
};
const engine = (n) => {
  const hiss = noise(3); let low = 0, mid = 0, a = 0;
  return { track: pcm(n / PACE, (t, p) => {
    const h = hiss(); low += (h - low) * 0.05; mid += (h - mid) * (0.12 + 0.3 * p);
    a += (45 + 90 * p) / RATE;
    const up = Math.min(1, p * 7) * (1 - 0.6 * Math.max(0, p - 0.6) / 0.4) * Math.min(1, (1 - p) * 30);
    return (low * 3.2 + mid * 0.5 + Math.sin(a * tau) * 0.3) * up * 0.75;
  }) };
};
const footsteps = (n) => {
  const step = (seed, f) => { const h = noise(seed); let l = 0; return pcm(0.11, (t) => {
    l += (h() - l) * 0.35;
    return (Math.sin(tau * f * t * Math.exp(-t * 9)) * 0.9 + l * 0.7) * Math.exp(-t * 48);
  }); };
  return { clips: [step(5, 120), step(9, 95)],
    cues: Array.from({ length: Math.ceil(n / 6) }, (_, i) => ({ frame: i * 6, clip: i & 1 })) };
};
const musicBox = (n) => {
  const tune = [0, 4, 7, 12, 9, 7, 4, 7, 5, 9, 12, 9, 7, 4, 2, -5], beat = 1.5 / PACE;
  return { track: pcm(n / PACE, (t) => {
    let s = 0;
    const now = Math.floor(t / beat);
    for (let k = Math.max(0, now - 5); k <= now; k++) {
      const f = 784 * 2 ** (tune[k % 16] / 12), q = t - k * beat;
      s += (Math.sin(tau * f * q) + 0.35 * Math.sin(tau * f * 3.01 * q) * Math.exp(-q * 14)) * Math.exp(-q * 6);
    }
    return s * 0.3 * Math.min(1, (n / PACE - t) * 60);
  }) };
};
const ratchet = (n) => {
  const h = noise(11);
  return { clips: [pcm(0.03, (t) => (h() * 0.6 + Math.sin(tau * 1900 * t) * 0.5) * Math.exp(-t * 260))],
    cues: Array.from({ length: n }, (_, i) => ({ frame: i, clip: 0 })) };
};

// Wagner's Bridal Chorus (1850, long out of copyright), arranged here for music box and organ.
// Pairs of note and beats, in half steps above C.
const BRIDE = [-5, 1, 0, 0.75, 0, 0.25, 0, 2, -5, 1, 2, 0.75, -1, 0.25, 0, 2,
  -5, 1, 0, 0.75, 5, 0.25, 5, 1, 4, 0.5, 2, 0.5, 0, 1, -1, 0.75, 0, 0.25, 2, 2,
  -5, 1, 0, 0.75, 0, 0.25, 0, 2, -5, 1, 2, 0.75, -1, 0.25, 0, 2,
  -5, 1, 0, 0.75, 4, 0.25, 7, 1, 4, 0.5, 0, 0.5, -3, 1, 2, 0.75, 4, 0.25, 0, 2];
const CHORDS = 'C C G C C F C G C C G C C C G C'.split(' '); // one for every two beats
const bridal = () => {
  const beat = 60 / 88, hz = (n) => 261.63 * 2 ** (n / 12), notes = [];
  for (let i = 0, t = 0; i < BRIDE.length; t += BRIDE[i + 1] * beat, i += 2) notes.push([t, hz(BRIDE[i] + 12)]);
  const triad = { C: [-12, 4, 7], F: [-7, 5, 9], G: [-17, 2, 7] }, phase = [0, 0, 0], now = [0, 0, 0];
  let next = 0;
  return { song: true, track: pcm(32 * beat, (t, p) => {
    while (next < notes.length && notes[next][0] <= t) next++;
    let s = 0;
    for (let k = Math.max(0, next - 5); k < next; k++) {
      const q = t - notes[k][0], w = tau * notes[k][1] * q;
      s += (Math.sin(w) + 0.3 * Math.sin(w * 2) * Math.exp(-q * 3) + 0.2 * Math.sin(w * 4.02) * Math.exp(-q * 12)) * Math.exp(-q * 2.4) * Math.min(1, q * 400);
    }
    const chord = triad[CHORDS[Math.min(15, Math.floor(t / (2 * beat)))]];
    let pad = 0;
    chord.forEach((n, i) => {
      now[i] = now[i] ? now[i] + (hz(n) - now[i]) * 0.002 : hz(n);
      phase[i] += now[i] / RATE; pad += Math.sin(phase[i] * tau) + 0.25 * Math.sin(phase[i] * tau * 2);
    });
    return (s * 0.34 + pad * 0.085) * Math.min(1, t * 20, (1 - p) * 60);
  }) };
};

export const SOUNDS = {
  none: ['Silent', () => ({})],
  musicBox: ['Music box', musicBox],
  bridal: ['Wedding march', bridal],
  whale: ['Whale song', whale],
  engine: ['Rocket', engine],
  footsteps: ['Footsteps', footsteps],
  ratchet: ['Clicks', ratchet],
};
/** `pages` is how many pages it takes to play the reel through, which sets how long a track is. */
export const makeSound = (key, frames, pages) => {
  const s = { track: new Int16Array(0), clips: [], cues: [], song: false, ...SOUNDS[key][1](pages) };
  s.cues = s.cues.map((c) => ({ ...c, frame: Math.min(frames - 1, Math.round((c.frame * frames) / pages)) }));
  return s;
};

/** Any audio file the browser can play -> 16 kHz mono. Null if there is no sound in it. */
export async function decodeAudio(buffer, from = 0, seconds = 600) {
  const AC = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
  let audio;
  try { audio = await new AC(1, 1, 44100).decodeAudioData(buffer); } catch { return null; }
  const len = Math.min(seconds, audio.duration - from);
  if (len <= 0.05) return null;
  const off = new AC(1, Math.ceil(len * RATE), RATE), src = off.createBufferSource();
  src.buffer = audio; src.connect(off.destination); src.start(0, from, len);
  const data = (await off.startRendering()).getChannelData(0);
  let peak = 0;
  for (const s of data) peak = Math.max(peak, Math.abs(s));
  if (peak < 0.002) return null;
  return Int16Array.from(data, (s) => (s / peak) * 29000);
}
