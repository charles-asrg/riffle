// Drives the studio in a real browser. Needs Playwright:  node studio/test/e2e.js http://localhost:8000/ outdir
// Leaves saved .riffle files in outdir, which test_core --check then opens with the firmware's reader.
const { chromium } = require('playwright'), assert = require('assert/strict'), path = require('path');
const [url, out, video] = process.argv.slice(2);

// Runs in the page before anything else: hear what the speaker gets.
function listen() {
  window.heard = { n: 0, loud: 0 };
  const make = AudioContext.prototype.createScriptProcessor;
  const { set } = Object.getOwnPropertyDescriptor(ScriptProcessorNode.prototype, 'onaudioprocess');
  AudioContext.prototype.createScriptProcessor = function (...a) {
    const node = make.apply(this, a);
    Object.defineProperty(node, 'onaudioprocess', { set(f) {
      set.call(node, (e) => { f(e); heard.n++; for (const s of e.outputBuffer.getChannelData(0)) heard.loud = Math.max(heard.loud, Math.abs(s)); });
    } });
    return node;
  };
}
const eq = assert.equal;
const where = (p) => p.textContent('#where');
const pageNo = async (p) => +(await where(p)).match(/\d+/)[0];
const save = async (p, name) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#save')]); await d.saveAs(path.join(out, name)); };
const press = async (p, n) => { await p.click(`#reels button:nth-child(${n})`); };

// A WAV file of a plain tone.
function song(seconds) {
  const n = seconds * 8000, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.sin(i * 0.3) * 12000, 44 + i * 2);
  return b;
}

// Each part has its own browser profile, so they run side by side.
const parts = {
  async 'turning pages'(p) {
    eq(await where(p), 'Picture 12 of 24');
    const b = await p.locator('#book').boundingBox(), y = b.y + b.height / 2;
    await p.mouse.move(b.x + 100, y); await p.mouse.down();
    await p.mouse.move(b.x + 190, y, { steps: 20 }); const ahead = await pageNo(p);
    await p.mouse.move(b.x + 130, y, { steps: 20 }); await p.waitForTimeout(200); const back = await pageNo(p);
    await p.mouse.up(); await p.waitForTimeout(300);
    assert.ok(ahead > 15 && back < ahead && back > 12, `${ahead} then ${back}`);
    eq(await pageNo(p), back, 'holds still when let go gently');
    await p.evaluate(() => { heard.loud = 0; }); await p.waitForTimeout(300);
    eq(await p.evaluate(() => heard.loud), 0, 'silent when still');
    await p.click('#play'); await p.waitForTimeout(1500);
    assert.ok(await p.evaluate(() => heard.loud) > 0.1, 'sound while turning');
    await p.click('#play'); await p.focus('#book');
    const k = await pageNo(p); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(500);
    eq(await pageNo(p), (k % 24) + 1);
  },
  // Found by our first tester: a thumb flick jumped back to the start, and the ending never showed.
  async 'a thumb flick tells the whole story and rests on the ending'(p) {
    await press(p, 2); await p.waitForFunction(() => document.getElementById('play').textContent === 'Flick'); eq(await where(p), 'Picture 48 of 48');
    const b = await p.locator('#book').boundingBox(), y = b.y + b.height / 2, touch = await p.context().newCDPSession(p);
    const swipe = async () => {
      const at = (type, x) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] });
      await at('touchStart', b.x + 60); for (let i = 1; i <= 10; i++) { await at('touchMove', b.x + 60 + i * 20); await p.waitForTimeout(12); } await at('touchEnd');
    };
    await p.evaluate(() => { window.seen = new Set(); const el = document.getElementById('where'); new MutationObserver(() => seen.add(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
    for (let i = 0; i < 3; i++) {
      await p.evaluate(() => seen.clear()); await swipe(); await p.waitForTimeout(3200);
      eq(await where(p), 'Picture 48 of 48', `after flick ${i + 1}`);
      const seen = await p.evaluate(() => [...window.seen].map((t) => +t.match(/\d+/)[0]));
      assert.ok(seen.includes(1) && Math.min(...seen.slice(1)) < 10 && seen.length > 15, `flick ${i + 1} showed ${seen}`);
      assert.deepEqual(seen, [...seen].sort((m, n) => m - n), 'never goes back part way');
    }
    await p.click('#spread button:nth-child(2)'); await p.click('#play'); await p.waitForTimeout(300); // carry on instead
    await p.locator('#book').scrollIntoViewIfNeeded(); await press(p, 5); await p.click('#play');
    eq(await p.inputValue('#title'), 'My wedding');
  },
  async 'the other reels'(p) {
    await press(p, 3); await p.waitForFunction(() => document.getElementById('play').textContent === 'Flick'); eq(await where(p), 'Picture 48 of 48');
    await save(p, 'rocket.riffle'); await press(p, 4); await save(p, 'hurdle.riffle');
    await p.waitForTimeout(3200); eq(await p.textContent('#play'), 'Stop', 'a looping reel keeps going');
  },
  async 'drawing and keeping'(p) {
    const ink = () => p.evaluate(() => document.getElementById('draw').getContext('2d').getImageData(60, 40, 1, 1).data[0]);
    await p.click('#blank'); await p.waitForTimeout(500); eq(await ink(), 255);
    const stroke = async () => {
      await p.locator('#draw').scrollIntoViewIfNeeded(); const e = await p.locator('#draw').boundingBox();
      const at = (x, y) => [e.x + (x / 320) * e.width, e.y + (y / 240) * e.height];
      await p.mouse.move(...at(30, 40)); await p.mouse.down(); await p.mouse.move(...at(200, 40), { steps: 5 }); await p.mouse.up();
    };
    await stroke(); assert.ok(await ink() < 60);
    await p.click('#undo'); eq(await ink(), 255); await stroke();
    await p.click('#next'); eq(await ink(), 255); await p.click('#copy'); assert.ok(await ink() < 60);
    await p.click('#add'); eq(await p.textContent('#pageno'), '3 of 25');
    await p.fill('#title', 'Été 🐋'); await p.waitForTimeout(1200); await save(p, 'drawn.riffle');
    await p.reload(); await p.waitForFunction(() => document.querySelectorAll('#reels button').length === 5);
    eq(await p.inputValue('#title'), 'Été 🐋'); assert.ok(await ink() < 60);
    await press(p, 1); await p.click('#looks button:nth-child(2)'); await p.waitForTimeout(600);
    eq(await p.locator('#reels button').count(), 6, 'a built-in reel is copied, not changed');
    eq(await p.inputValue('#title'), 'My whale'); assert.match(await p.textContent('#size'), /^0\.[23] MB/);
    await p.setInputFiles('#pick', path.join(out, 'drawn.riffle')); await p.waitForTimeout(500);
    eq(await p.inputValue('#title'), 'Été 🐋');
    await p.setInputFiles('#pick', { name: 'x.riffle', mimeType: '', buffer: Buffer.from('nope') }); await p.waitForTimeout(200);
    assert.match(await p.textContent('#note'), /Not a usable/);
  },
  async 'your own song on the wedding'(p) {
    const loud = async () => { await p.evaluate(() => { heard.loud = 0; }); await p.waitForTimeout(200); return p.evaluate(() => heard.loud); };
    await p.goto(url + '#wedding'); await p.reload(); await p.waitForSelector('#reels button'); await p.waitForTimeout(400);
    eq(await p.inputValue('#title'), 'Wedding'); await save(p, 'wedding.riffle');
    await p.setInputFiles('#audio', { name: 'song.wav', mimeType: 'audio/wav', buffer: song(90) });
    await p.waitForFunction(() => /fits in the book/.test(document.getElementById('songfits').textContent));
    eq(await p.inputValue('#title'), 'My wedding');
    eq(await p.locator('#songfrom').getAttribute('max'), '88');
    assert.ok(await loud() > 0.1); await p.click('#play'); await p.waitForTimeout(1200); eq(await loud(), 0, 'fades out when the pages stop');
    await p.evaluate(() => { const s = document.getElementById('songfrom'); s.value = 60; s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); });
    await p.waitForTimeout(500); eq(await p.textContent('#songat'), '1:00');
    assert.match(await p.textContent('#songfits'), /^0:30 of it/); await save(p, 'song.riffle');
    await p.click('#how button:nth-child(2)'); await p.waitForTimeout(400); await save(p, 'bent.riffle');
    await p.waitForTimeout(500); await p.goto(url); await p.reload(); await p.waitForFunction(() => document.querySelectorAll('#reels button').length === 5);
    eq(await p.inputValue('#title'), 'My wedding');
    eq(await p.textContent('#how [aria-pressed=true]'), 'Bends with your thumb');
  },
  async 'video with its own sound'(p) {
    if (!video) return;
    await p.setInputFiles('#pick', video); await p.waitForFunction(() => !document.getElementById('useclip').disabled);
    await p.click('#lengths button:nth-child(2)'); await p.click('#useclip');
    await p.waitForFunction(() => !document.getElementById('clip').open, null, { timeout: 40000 }); await p.waitForTimeout(500);
    assert.match(await where(p), /of 54$/); // 18 a second from a clip 3 seconds long
    await p.setInputFiles('#pick', video); await p.waitForFunction(() => !document.getElementById('useclip').disabled);
    await p.click('#lengths button:nth-child(2)'); await p.click('#ways button:nth-child(2)'); await p.click('#useclip');
    await p.waitForFunction(() => /^Flick \d of 2, picture \d+ of 36$/.test(document.getElementById('where').textContent));
    await p.waitForFunction(() => /^Flick 2 of 2, picture 36/.test(document.getElementById('where').textContent)); await p.waitForTimeout(500);
    eq(await p.textContent('#sounds [aria-pressed=true]'), 'Its own sound');
    await save(p, 'video.riffle');
  },
};

(async () => {
  const browser = await chromium.launch(); let bad = 0;
  await Promise.all(Object.entries(parts).map(async ([name, run]) => {
    const p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', hasTouch: true })).newPage(), errors = [];
    p.on('pageerror', (e) => errors.push(e.message)); await p.addInitScript(listen); p.setDefaultTimeout(10000);
    try {
      await p.goto(url); await p.waitForSelector('#reels button'); await p.waitForTimeout(400);
      await run(p);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
      assert.deepEqual(errors, []); console.log('ok   ' + name);
    } catch (e) { bad++; console.log('FAIL ' + name + '\n' + e.stack); }
  }));
  await browser.close(); process.exit(bad ? 1 : 0);
})();
