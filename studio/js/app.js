import { HEADER, MAX_BYTES, INK_PALETTE, RATE, decode, encode, frameBytes, from565, pickPalette, toIndexes, toInk } from './reel.js';
import { LEAVES, PageClock } from './clock.js';
import { Scrub } from './scrub.js';
import { SAMPLES, W, H } from './samples.js';
import { PACE, SOUNDS, decodeAudio, makeSound } from './sounds.js';
import { Book } from './book.js';
import { cover, fromImages, fromVideo, openVideo, page } from './importer.js';

const $ = (id) => document.getElementById(id);
const say = (msg = '') => { $('note').textContent = msg; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- Reels ---------------------------------------------------------------------
// {id, title, pages: canvas[] (one for each picture), whole: every flick shows all of them, look: 'colour'|'ink', grain, ends, sound: key|'own',
//  track, clips, cues, song, source: the whole song it was cut from, from: seconds, mine, built: {palette, frames}, shown: canvas[]}

const reels = [];
let reel;

const pixels = (cv) => cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;

/** Work out exactly what the book will show, so the screen never promises more. */
function build(r) {
  cutSong(r);
  const raw = r.pages.map(pixels), ink = r.look === 'ink';
  const palette = ink ? INK_PALETTE : pickPalette(raw);
  const frames = raw.map((p) => (ink ? toInk(p, W, H) : toIndexes(p, W, H, palette, r.grain ? 1 : 0)));
  r.built = { palette, frames };
  r.shown = frames.map((f) => paintIndexes(f, palette));
}
function paintIndexes(ix, palette) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }), img = c.createImageData(W, H);
  const pal = new Uint32Array(Array.from(palette, (p) => { const [r, g, b] = from565(p); return (255 << 24) | (b << 16) | (g << 8) | r; }));
  const out = new Uint32Array(img.data.buffer);
  for (let i = 0; i < ix.length; i++) out[i] = pal[ix[i]];
  c.putImageData(img, 0, 0);
  return cv;
}
const bitsOf = (r) => (r.look === 'ink' ? 1 : 4);
/** Take as much of the chosen song as fits beside the pictures, up to a minute. */
function cutSong(r) {
  if (!r.source) return;
  const room = (MAX_BYTES - HEADER - 64 - r.pages.length * frameBytes(W, H, bitsOf(r))) / 2;
  const n = r.song ? Math.min(room, 60 * RATE) : (turns(r) / PACE) * RATE, at = Math.floor(r.from * RATE);
  r.track = r.source.slice(at, at + Math.max(0, Math.floor(n)));
  const fade = Math.min(RATE / 4, r.track.length / 2); // so it does not click where it loops
  if (r.song) for (let i = 0; i < fade; i++) { r.track[i] *= i / fade; r.track[r.track.length - 1 - i] *= i / fade; }
}
/** Pages it takes to play a reel through. */
const turns = (r) => (r.whole ? LEAVES : r.pages.length);
const setSound = (r, key) => { r.sound = key; r.source = null; Object.assign(r, makeSound(key, r.pages.length, turns(r))); };
const forFile = (r) => ({
  title: r.title, width: W, height: H, bits: bitsOf(r), ends: r.ends, song: r.song, whole: r.whole, rate: RATE,
  palette: r.built.palette, frames: r.built.frames, track: r.track, clips: r.clips, cues: r.cues,
});
function addReel(r) {
  const full = { id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()), look: 'colour', ends: false, song: false, whole: true, track: new Int16Array(0), clips: [], cues: [], sound: 'none', mine: true, ...r };
  if (full.sound !== 'own') setSound(full, full.sound);
  build(full); reels.push(full);
  return full;
}
/** A saved file, back to something you can draw on. */
function fromFile(bytes, extra = {}) {
  const f = decode(bytes);
  const pages = f.frames.map((ix) => { const pic = paintIndexes(ix, f.palette); return page((c) => cover(c, pic, f.width, f.height)); });
  if (f.width !== W || f.height !== H) throw new Error(`That reel is ${f.width} by ${f.height}. This book takes ${W} by ${H}.`);
  return { title: f.title, pages, look: f.bits === 1 ? 'ink' : 'colour', ends: f.ends, song: f.song, whole: f.whole, sound: 'own', track: f.track, clips: f.clips, cues: f.cues, ...extra };
}

// ---- Your reels are kept in this browser ------------------------------------------
const db = new Promise((yes) => {
  try {
    const q = indexedDB.open('riffle', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('reels');
    q.onsuccess = () => yes(q.result); q.onerror = () => yes(null);
  } catch { yes(null); }
});
const shop = async (mode, f) => {
  const d = await db; if (!d) return null;
  return new Promise((yes) => { try { const q = f(d.transaction('reels', mode).objectStore('reels')); q.onsuccess = () => yes(q.result); q.onerror = () => yes(null); } catch { yes(null); } });
};
const remember = (r) => r.mine && shop('readwrite', (s) => s.put({ bytes: encode(forFile(r)), sound: r.sound, grain: r.grain, made: r.made ??= Date.now() }, r.id));

// ---- Sound -------------------------------------------------------------------------
const scrub = new Scrub();
let audio = null, muted = false;
function wakeAudio() {
  if (muted) return;
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return;
  if (!audio) {
    audio = new AC();
    // Deprecated, but it runs our own Scrub object directly, in every browser and inside a
    // sandboxed frame, where loading a separate worklet file is not always allowed.
    const node = audio.createScriptProcessor(1024, 0, 1), step = RATE / audio.sampleRate;
    let buf = new Float32Array(0), at = 0, last = 0;
    node.onaudioprocess = (e) => {
      const out = e.outputBuffer.getChannelData(0);
      const need = Math.ceil(at + out.length * step) + 1;
      const src = new Float32Array(need + 1); src[0] = last; src.set(buf, 1);
      const fresh = new Float32Array(Math.max(0, need - buf.length)); scrub.render(fresh); src.set(fresh, 1 + buf.length);
      for (let i = 0; i < out.length; i++, at += step) { const k = Math.floor(at); out[i] = (src[k] + (src[k + 1] - src[k]) * (at - k)) * 0.8; }
      const used = Math.floor(at); last = src[used]; buf = src.slice(used + 1, need + 1); at -= used;
    };
    node.connect(audio.destination); audio.keep = node;
  }
  if (audio.state !== 'running') audio.resume();
}

// ---- Turning pages -----------------------------------------------------------------
const book = new Book($('book'), (n) => reel.shown[n % reel.shown.length]), clock = new PageClock(1, false, true);
let intro = false, laps = 0, leaf = 0, reach = 0, flow = 0, speed = 0, auto = false, dragging = false, busyUntil = 0, lastTurn = 0;

// `reach` is where the hand is, in pages. `flow` follows it no faster than pages can fall and
// still be seen, so even the quickest swipe plays the whole story. `leaf` is `flow` in whole pages.
const FASTEST = 24; // pages a second
function turnTo(want, now) {
  want = Math.max(0, Math.min(LEAVES, want));
  const each = (now - lastTurn) / Math.max(1, Math.abs(want - leaf)); // ms for each page
  while (leaf !== want) {
    const from = clock.position, dir = Math.sign(want - leaf);
    clock.move(leaf += dir);
    const to = clock.position;
    if (dir > 0) book.fall(from, to, leaf, now, each); else book.lift(from, to, leaf, now);
    if (to !== from) scrub.page(to, each / 1000);
    where();
  }
  lastTurn = now;
}
function gather(now) {
  const from = clock.position;
  if (clock.rewind()) scrub.jump(0);
  leaf = reach = flow = 0; laps++; busyUntil = now + 300;
  book.gather(from, clock.position, now); where();
}
function where() {
  const n = reel.pages.length, flicks = Math.ceil(n / LEAVES), part = Math.min(flicks, Math.floor((clock.position % n) / LEAVES) + 1);
  $('where').textContent = `${!reel.whole && flicks > 1 ? `Flick ${part} of ${flicks}, picture` : 'Picture'} ${clock.frame + 1} of ${n}`;
}

let prior = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - prior) / 1000); prior = now;
  if (reel && now > busyUntil) {
    if (auto) speed += (+$('speed').value - speed) * Math.min(1, dt * 7);
    else if (!dragging) {
      // Once let go, a flick runs to the last page, as it does in a real book.
      speed *= Math.exp(-dt * 0.9);
      if (speed > 0) speed = Math.max(speed, 8); else if (speed > -2.5) speed = 0;
    }
    if (!dragging && speed) reach = Math.max(0, reach + speed * dt);
    if (!dragging && speed < 0 && reach === 0) speed = 0;
    if (!auto) reach = Math.min(LEAVES, reach);
    const most = FASTEST * dt;
    flow += Math.max(-most, Math.min(most, reach - flow));
    if (Math.abs(reach - flow) < 1e-6) flow = reach;
    const want = Math.floor(flow);
    if (want !== leaf) turnTo(want, now);
    if (intro && laps && leaf >= 11) stop(); // the opening flick ends mid-leap
    if (leaf === LEAVES && reach >= LEAVES) {
      // Rest on the last picture. Only the Flick button goes round again, and not past an ending.
      if (!auto || (reel.ends && clock.position >= reel.pages.length - 1)) { reach = flow = LEAVES; if (!dragging) stop(); }
      else if (flow >= LEAVES + 0.9) gather(now);
    }
  }
  book.draw(now);
  requestAnimationFrame(tick);
}
function stop() { auto = intro = false; speed = 0; $('play').textContent = 'Flick'; }

$('play').onclick = () => {
  wakeAudio();
  if (auto) return stop();
  if (leaf === LEAVES) gather(performance.now());
  auto = true; speed = 2; $('play').textContent = 'Stop';
};
$('mute').onclick = () => {
  muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted);
  if (muted) audio?.suspend(); else wakeAudio();
};
{
  const cv = $('book'); let x = 0, trail = [], full = false;
  cv.onpointerdown = (e) => {
    if (e.button) return;
    wakeAudio(); stop(); dragging = true; full = leaf === LEAVES; x = e.clientX; trail = [[e.timeStamp, x]];
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = (e) => {
    if (!dragging) return;
    // All the pages are down: moving forwards lifts them for another flick, backwards turns back.
    if (full && Math.abs(e.clientX - trail[0][1]) > 3) { if (e.clientX > trail[0][1]) gather(performance.now()); full = false; }
    if (!full) reach = Math.max(0, Math.min(LEAVES, reach + ((e.clientX - x) / (book.pw * 0.8)) * LEAVES));
    x = e.clientX; trail.push([e.timeStamp, x]); trail = trail.filter(([t]) => e.timeStamp - t < 90);
  };
  const up = (e) => {
    if (!dragging) return;
    dragging = false; wakeAudio();
    const [t, x0] = trail.find(([t]) => e.timeStamp - t < 90) ?? [0, x], v = ((x - x0) / (book.pw * 0.8)) * LEAVES / Math.max(0.016, (e.timeStamp - t) / 1000);
    speed = e.type === 'pointerup' && Math.abs(v) > 5 ? Math.max(-30, Math.min(30, v)) : 0;
  };
  cv.onpointerup = up; cv.onpointercancel = up;
  cv.onkeydown = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); wakeAudio(); stop(); if (d > 0 && leaf === LEAVES) gather(performance.now()); else reach = Math.max(0, leaf + d); }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); $('play').click(); }
  };
}

// ---- Shelf -------------------------------------------------------------------------
const thumb = (pic, w) => { const t = document.createElement('canvas'); t.width = w; t.height = w * 0.75; t.getContext('2d').drawImage(pic, 0, 0, t.width, t.height); return t; };
function drawShelf() {
  $('reels').replaceChildren(...reels.map((r) => {
    const b = document.createElement('button'), s = document.createElement('span');
    s.textContent = r.title || 'Untitled'; b.append(thumb(r.shown[Math.floor(r.pages.length * 0.42)], 288), s);
    b.setAttribute('aria-pressed', r === reel); b.onclick = () => { wakeAudio(); open(r); $('play').click(); $('book').scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }); };
    return b;
  }));
}
function restart() { clock.set(reel.pages.length, reel.ends, reel.whole); leaf = reach = flow = laps = 0; stop(); scrub.load(forFile(reel)); book.still(0, 0); where(); }
/** Come back to this reel next time. */
function bookmark() { try { localStorage.setItem('riffle-reel', reel.id); } catch { /* private window */ } }
function open(r, starting = false) {
  reel = r; now = Math.min(now, r.pages.length - 1); undo.length = 0;
  restart(); drawShelf(); showPage(0); fillStrip(); drawOptions(); weigh();
  if (!starting) bookmark();
}
/** Changing one of the reels that came with the book makes a copy of your own. */
function own() {
  if (reel.mine) return;
  const copy = { ...reel, id: crypto.randomUUID?.() ?? String(Date.now()), title: `My ${reel.title.toLowerCase()}`, mine: true, pages: reel.pages.map((p) => page((c) => c.drawImage(p, 0, 0))) };
  reels.push(copy); reel = copy; drawShelf(); drawOptions(); bookmark();
}
let pending = 0;
function changed(wait = 250) {
  clearTimeout(pending);
  pending = setTimeout(() => {
    build(reel); Object.assign(clock, { frames: reel.pages.length, ends: reel.ends, whole: reel.whole });
    scrub.load(forFile(reel)); scrub.jump(clock.position); book.still(clock.position, leaf);
    drawShelf(); weigh(); where(); remember(reel);
  }, wait);
}

$('blank').onclick = () => { open(addReel({ title: 'My reel', pages: Array.from({ length: 24 }, () => page()), sound: 'musicBox' })); say('24 blank pictures, ready below.'); $('h-make').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); };
$('pick').onchange = async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  if (!files.length) return;
  const f = files[0], name = f.name.replace(/\.[^.]*$/, '').slice(0, 40);
  try {
    if (/\.riffle$/i.test(f.name)) { const r = addReel(fromFile(new Uint8Array(await f.arrayBuffer()))); open(r); remember(r); say(''); return; }
    if (f.type.startsWith('video/')) return await askClip(f, name);
    say('Making the pages');
    const r = addReel({ title: name, pages: await fromImages(files.filter((x) => x.type.startsWith('image/'))), grain: true, sound: 'musicBox' });
    open(r); remember(r); say(''); wakeAudio(); $('play').click();
  } catch (err) { say(err.message); }
};

// ---- Video -------------------------------------------------------------------------
let clip = null;
async function askClip(file, name) {
  say(''); $('cliperr').textContent = 'Opening the video'; $('useclip').disabled = true; $('clip').showModal();
  try { await openVideo($('video'), file); } catch (err) { $('cliperr').textContent = err.message; return; }
  clip = { file, name, seconds: 2, whole: true };
  $('start').max = Math.max(0, $('video').duration - 0.5); $('start').value = 0; $('start').oninput();
  $('cliperr').textContent = ''; $('useclip').disabled = false; drawPlan();
}
/** All in one flick: 24 a second, up to the 72 that fit. Carrying on: 12 a second, a page each, at real speed. */
const perSecond = (c) => (c.whole ? Math.min(24, 72 / c.seconds) : PACE);
function drawPlan() {
  const { seconds, whole } = clip;
  options($('lengths'), [2, 4, 6].map((s) => [s, `${s} sec`]), seconds, (s) => { clip.seconds = s; if (s === 2) clip.whole = true; drawPlan(); });
  $('ways').hidden = seconds === 2;
  options($('ways'), [[true, 'All in one flick'], [false, `Over ${seconds / 2} flicks`]], whole, (w) => { clip.whole = w; drawPlan(); });
  $('plan').textContent = !whole ? 'Real speed. Each flick carries on from the last.'
    : seconds === 2 ? 'Real speed in a normal flick, and the smoothest.' : `A normal flick plays it about ${seconds / 2} times as fast. Flick slowly to see it at real speed.`;
}
$('start').oninput = () => { $('video').currentTime = +$('start').value; $('startat').textContent = `${(+$('start').value).toFixed(1)} s`; };
$('useclip').onclick = async () => {
  const job = clip; $('useclip').disabled = true; $('busy').hidden = false; $('cliperr').textContent = '';
  try {
    const { pages, track } = await fromVideo($('video'), job.file, +$('start').value, job.seconds, perSecond(job), (p) => { $('busy').value = p; });
    if (clip !== job) return; // cancelled meanwhile
    const r = addReel({ title: job.name, pages, grain: true, whole: job.whole, ends: true, ...(track ? { sound: 'own', track } : { sound: 'none' }) });
    $('clip').close(); open(r); remember(r); wakeAudio(); $('play').click();
  } catch (err) { $('cliperr').textContent = err.message; }
  $('busy').hidden = true; $('useclip').disabled = false;
};
$('clip').onclose = () => { clip = null; const v = $('video'); if (v.src) URL.revokeObjectURL(v.src); v.removeAttribute('src'); };

// ---- Drawing -----------------------------------------------------------------------
const INKS = [['#1c1c20', 'Black'], ['#1b2a8a', 'Blue'], ['#2f9fd0', 'Sky'], ['#2c8f5b', 'Green'], ['#ffd12e', 'Yellow'], ['#ff8a3c', 'Orange'], ['#e0344a', 'Red'], ['#ff9ec0', 'Pink'], ['#8a5a3c', 'Brown'], ['#ffffff', 'White, rubs out']];
let now = 0, colour = INKS[0][0], size = 6;
const undo = [];

function options(box, list, chosen, pick) {
  box.replaceChildren(...list.map(([key, label]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'opt';
    if (label instanceof Node) b.append(label); else b.textContent = label;
    b.setAttribute('aria-pressed', key === chosen); b.onclick = () => pick(key); return b;
  }));
}
function showPage(n) {
  now = Math.max(0, Math.min(reel.pages.length - 1, n));
  const c = $('draw').getContext('2d'); c.drawImage(reel.pages[now], 0, 0);
  const g = $('ghost').getContext('2d'); g.clearRect(0, 0, W, H);
  if ($('onion').checked && now) g.drawImage(reel.pages[now - 1], 0, 0);
  $('pageno').textContent = `${now + 1} of ${reel.pages.length}`;
  $('prev').disabled = !now; $('next').disabled = now === reel.pages.length - 1; $('copy').disabled = !now;
  $('cut').disabled = reel.pages.length <= 2; $('add').disabled = reel.pages.length >= 72;
  [...$('strip').children].forEach((b, i) => b.setAttribute('aria-current', i === now));
  const b = $('strip').children[now];
  if (b) $('strip').scrollLeft = b.offsetLeft - $('strip').offsetLeft - $('strip').clientWidth / 2 + 38;
}
function fillStrip() {
  $('strip').replaceChildren(...reel.pages.map((p, i) => {
    const b = document.createElement('button'); b.append(thumb(p, 152)); b.setAttribute('aria-label', `Picture ${i + 1}`);
    b.onclick = () => showPage(i); return b;
  }));
  showPage(now);
}
const freshThumb = () => $('strip').children[now]?.replaceChildren(thumb(reel.pages[now], 152));
/** Do something to the current page, and be able to take it back. */
function edit(f) {
  own();
  const cv = reel.pages[now], n = now, before = cv.getContext('2d').getImageData(0, 0, W, H);
  undo.push(() => { cv.getContext('2d').putImageData(before, 0, 0); now = n; }); if (undo.length > 40) undo.shift();
  f(cv.getContext('2d')); showPage(now); freshThumb(); changed();
}
{
  const cv = $('draw'); let at = null, pen = null;
  const spot = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const line = (c, a, b) => { c.strokeStyle = colour; c.lineWidth = size; c.lineCap = 'round'; c.beginPath(); c.moveTo(...a); c.lineTo(b[0], b[1] + 0.01); c.stroke(); };
  cv.onpointerdown = (e) => {
    if (e.button || at) return;
    cv.setPointerCapture(e.pointerId); pen = e.pointerId; own();
    const pg = reel.pages[now], n = now, before = pg.getContext('2d').getImageData(0, 0, W, H);
    undo.push(() => { pg.getContext('2d').putImageData(before, 0, 0); now = n; }); if (undo.length > 40) undo.shift();
    at = spot(e); for (const c of [cv, pg]) line(c.getContext('2d'), at, at);
  };
  cv.onpointermove = (e) => {
    if (!at || e.pointerId !== pen) return;
    for (const q of e.getCoalescedEvents?.() ?? [e]) { const b = spot(q); for (const c of [cv, reel.pages[now]]) line(c.getContext('2d'), at, b); at = b; }
  };
  cv.onpointerup = cv.onpointercancel = (e) => { if (!at || e.pointerId !== pen) return; at = null; freshThumb(); changed(); };
}
$('undo').onclick = () => { const f = undo.pop(); if (f) { f(); fillStrip(); changed(); } };
$('wipe').onclick = () => edit((c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); });
$('copy').onclick = () => edit((c) => c.drawImage(reel.pages[now - 1], 0, 0));
const recount = (list, n) => { reel.pages = list; now = n; if (reel.sound !== 'own') setSound(reel, reel.sound); else reel.cues = reel.cues.filter((c) => c.frame < list.length); };
function repage(list, n) {
  own(); const was = [reel.pages, now, reel.cues];
  undo.push(() => { recount(was[0], was[1]); reel.cues = was[2]; });
  recount(list(reel.pages), n); fillStrip(); drawOptions(); changed();
}
$('add').onclick = () => repage((p) => [...p.slice(0, now + 1), page(), ...p.slice(now + 1)], now + 1);
$('cut').onclick = () => repage((p) => p.filter((_, i) => i !== now), Math.max(0, now - 1));
$('prev').onclick = () => showPage(now - 1); $('next').onclick = () => showPage(now + 1); $('onion').onchange = () => showPage(now);

function drawPens() {
  $('inks').replaceChildren(...INKS.map(([c, name]) => {
    const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', c === colour);
    b.onclick = () => { colour = c; drawPens(); }; return b;
  }));
  options($('sizes'), [[3, 6], [6, 11], [14, 18], [34, 28]].map(([k, px]) => { const i = document.createElement('i'); i.style.width = i.style.height = `${px}px`; return [k, i]; }), size, (k) => { size = k; drawPens(); });
  ['Fine', 'Medium', 'Thick', 'Very thick'].forEach((t, i) => $('sizes').children[i].setAttribute('aria-label', t));
}

// ---- Sound and look ----------------------------------------------------------------
function drawOptions() {
  const list = Object.entries(SOUNDS).map(([k, [name]]) => [k, name]);
  if (reel.sound === 'own') list.push(['own', 'Its own sound']);
  options($('sounds'), list, reel.sound, (k) => {
    if (k === 'own') return;
    wakeAudio(); own(); setSound(reel, k); drawOptions(); changed(0); if (!auto) $('play').click();
  });
  options($('looks'), [['colour', 'Colour'], ['ink', 'Black ink, like e-paper']], reel.look, (k) => { if (k === reel.look) return; own(); reel.look = k; drawOptions(); changed(0); });
  $('spread').hidden = reel.pages.length <= LEAVES;
  options($('spread'), [[true, 'All in one flick'], [false, 'Carries on each flick']], reel.whole, (k) => { own(); reel.whole = k; if (reel.sound !== 'own') setSound(reel, reel.sound); drawOptions(); changed(0); restart(); $('play').click(); });
  $('how').hidden = reel.sound !== 'own' || !reel.track.length;
  options($('how'), [[true, 'Plays like a song'], [false, 'Bends with your thumb']], reel.song, (k) => { own(); reel.song = k; drawOptions(); changed(0); if (!auto) $('play').click(); });
  $('songbar').hidden = !reel.source;
  if (reel.source) { $('songfrom').max = Math.max(0, Math.floor(reel.source.length / RATE - 2)); $('songfrom').value = reel.from; $('songat').textContent = clockTime(reel.from); }
  $('hint').textContent = reel.song ? 'Drag across the pages. The song plays while they turn.' : 'Drag across the pages. The sound goes as fast as you do.';
  $('title').value = reel.title; $('ends').checked = reel.ends; $('forget').hidden = !reel.mine;
}
const clockTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function useSong(source) {
  own(); Object.assign(reel, { sound: 'own', source, from: 0, song: true, clips: [], cues: [] });
  cutSong(reel); drawOptions(); changed(0); if (!auto) $('play').click();
}
$('songfrom').oninput = () => { $('songat').textContent = clockTime(+$('songfrom').value); };
$('songfrom').onchange = () => { reel.from = +$('songfrom').value; changed(0); if (!auto) $('play').click(); };
$('audio').onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  wakeAudio(); $('songbar').hidden = false; $('songfits').textContent = 'Opening the song';
  const t = await decodeAudio(await f.arrayBuffer());
  if (t) return useSong(t);
  drawOptions(); $('songbar').hidden = false; $('songfits').textContent = 'That file could not be opened. Try an MP3, M4A or WAV. Songs downloaded inside a streaming app are locked.';
};
// A published artifact cannot use the microphone, so only offer it elsewhere.
if (navigator.mediaDevices?.getUserMedia && window.MediaRecorder && !window.claude) {
  let live = null; $('rec').hidden = false;
  $('rec').onclick = async () => {
    if (live) return live.stop();
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true }), bits = [], rec = live = new MediaRecorder(mic), len = 15;
      rec.ondataavailable = (e) => bits.push(e.data);
      rec.onstop = async () => { live = null; mic.getTracks().forEach((t) => t.stop()); $('rec').textContent = 'Record'; const t = await decodeAudio(await new Blob(bits).arrayBuffer(), 0, len); if (t) useSong(t); };
      rec.start(); $('rec').textContent = 'Stop recording'; setTimeout(() => rec.state === 'recording' && rec.stop(), len * 1000);
    } catch { say('The microphone is not available.'); }
  };
}
$('title').oninput = () => { const t = $('title').value; own(); reel.title = t; $('title').value = t; changed(500); };
$('ends').onchange = () => { const v = $('ends').checked; own(); reel.ends = v; drawOptions(); changed(0); };

// ---- Saving ------------------------------------------------------------------------
function weigh() {
  const n = encode(forFile(reel)).length, big = n > MAX_BYTES;
  $('size').textContent = `${(n / 1048576).toFixed(1)} MB of the 3 MB the book can hold.${big ? ' Remove some pages or switch to black ink.' : ''}`;
  $('save').disabled = big;
  if (reel.source) $('songfits').textContent = reel.song ? `${clockTime(reel.track.length / RATE)} of it fits in the book beside these pages.` : '';
}
$('save').onclick = async () => {
  clearTimeout(pending); build(reel); if (reel.mine) remember(reel);
  const data = new Blob([encode(forFile(reel))], { type: 'application/octet-stream' });
  const filename = `${reel.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'reel'}.riffle`;
  if (window.claude?.use) {
    const d = await window.claude.use('downloads');
    if (!d) { $('size').textContent = 'Saving files is not available in this view.'; return; }
    try { await d.save({ filename, data }); } catch { $('size').textContent = 'The file was not saved.'; }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
let sure = 0;
$('forget').onclick = () => {
  if (!sure) { $('forget').textContent = 'Tap again to delete'; sure = setTimeout(() => { sure = 0; $('forget').textContent = 'Delete this reel'; }, 3000); return; }
  clearTimeout(sure); sure = 0; clearTimeout(pending); $('forget').textContent = 'Delete this reel';
  const r = reel; shop('readwrite', (s) => s.delete(r.id)); reels.splice(reels.indexOf(r), 1); open(reels[0]);
};

// ---- Begin -------------------------------------------------------------------------
let last; // read before the first open() writes over it
try { last = localStorage.getItem('riffle-reel'); } catch { /* private window */ }
for (const s of SAMPLES) addReel({ ...s, song: false, mine: false, pages: Array.from({ length: s.pages }, (_, i) => page((c) => s.draw(c, i, s.pages))) });
const asked = () => reels.find((r) => r.id === location.hash.slice(1)); // a link can open on one reel: #wedding
drawPens(); open(asked() ?? reels[0], true);
addEventListener('hashchange', () => { const r = asked(); if (r && r !== reel) open(r); });
if (calm) { reach = 11; } else { reach = 6; auto = intro = true; speed = 8; $('play').textContent = 'Stop'; }
requestAnimationFrame(tick);
(async () => {
  const keys = (await shop('readonly', (s) => s.getAllKeys())) ?? [], vals = (await shop('readonly', (s) => s.getAll())) ?? [];
  keys.map((id, i) => ({ id, ...vals[i] })).sort((a, b) => a.made - b.made).forEach((v) => {
    try { addReel(fromFile(v.bytes, { id: v.id, grain: v.grain, made: v.made, sound: v.sound })); } catch { /* skip a damaged one */ }
  });
  if (keys.length) drawShelf();
  const r = reels.find((x) => x.id === last); if (r?.mine && reel === reels[0] && !asked()) open(r);
})();
