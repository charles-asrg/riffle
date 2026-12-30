// Draws the book and its pages in the air. Knows nothing about reels: it asks `picture(n)`
// for the picture at a position. A page falls showing the first of its pictures, and plays
// the rest once it has landed.
import { Glide, LEAVES } from './clock.js';

const HELD = 1.7, STRIPS = 22, FALL = 190; // radians, slices per page, ms
const PAPER = '#fbf7ea';

export class Book {
  constructor(canvas, picture) {
    this.picture = picture;
    this.cv = canvas; this.c = canvas.getContext('2d');
    this.air = []; this.under = new Glide(0, 0); this.shown = -1; this.held = LEAVES; this.dirty = true;
    this.resize = new ResizeObserver(() => this.fit()); this.resize.observe(canvas);
    this.fit();
  }
  fit() {
    const w = this.cv.clientWidth, h = this.cv.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    this.cv.width = w * d; this.cv.height = h * d; this.d = d; this.w = w; this.h = h;
    this.pw = Math.min(w * 0.655, (h * 0.77) / 0.75); this.ph = this.pw * 0.75;
    this.sx = w * 0.5 - this.pw * 0.33; this.cy = h * 0.515; this.dirty = true;
  }
  /** Show a picture with nothing moving. */
  still(at, fallen) { this.under = new Glide(at, at); this.air = []; this.held = LEAVES - fallen; this.dirty = true; }
  /** One page falls on to the pile. The next is expected after `ms`. */
  fall(from, to, fallen, now, ms) { this.air.push({ glide: new Glide(from, to, now + FALL, ms), from: now, dir: 1 }); this.held = LEAVES - fallen; }
  /** One page goes back, showing what was under it. */
  lift(from, to, fallen, now) {
    this.under = new Glide(to, to); this.air = this.air.filter((a) => a.dir < 0);
    this.air.push({ glide: new Glide(from, from), from: now, dir: -1 }); this.held = LEAVES - fallen;
  }
  /** The whole pile swings back, ready for another flick. */
  gather(from, to, now) { this.under = new Glide(to, to); this.air = [{ glide: new Glide(from, from), from: now, dir: -1, thick: true }]; this.held = LEAVES; }

  // Follow a page from the spine to its free edge. The edge trails behind the turn.
  slices(angle, curl) {
    const pts = [[0, 0]]; let x = 0, z = 0;
    for (let i = 0; i < STRIPS; i++) {
      const a = angle + curl * ((i + 0.5) / STRIPS);
      x += Math.cos(a) / STRIPS; z += Math.sin(a) / STRIPS; pts.push([x, z]);
    }
    return pts.map(([x, z]) => {
      const near = 1 + z * 0.17;
      return [this.sx + x * this.pw * near, this.cy - z * this.ph * 0.05, (this.ph / 2) * near];
    });
  }
  leaf(pic, angle, curl, edge = 0) {
    const { c } = this, p = this.slices(angle, curl), snap = (x) => Math.round(x * this.d) / this.d;
    const trace = () => {
      c.beginPath(); p.forEach(([x, y, h], i) => c[i ? 'lineTo' : 'moveTo'](x, y - h));
      for (let i = STRIPS; i >= 0; i--) c.lineTo(p[i][0], p[i][1] + p[i][2]);
      c.closePath();
    };
    if (pic) {
      // Slices start and end on whole pixels, so no seams show; the outline trims their corners.
      c.save(); trace(); c.clip();
      for (let i = 0; i < STRIPS; i++) {
        const [x0, y0, h0] = p[i], [x1, y1, h1] = p[i + 1], front = x1 > x0;
        const l = snap(Math.min(x0, x1)), w = snap(Math.max(x0, x1)) - l, y = Math.min(y0 - h0, y1 - h1) - 1, h = Math.max(y0 + h0, y1 + h1) + 1 - y;
        if (w <= 0) continue;
        if (front) c.drawImage(pic, (i * pic.width) / STRIPS, 0, pic.width / STRIPS, pic.height, l, y, w, h);
        else { c.fillStyle = PAPER; c.fillRect(l, y, w, h); }
        const a = angle + curl * ((i + 0.5) / STRIPS), dark = front ? 0.34 * Math.sin(a) : 0.1;
        c.fillStyle = `rgba(20,20,60,${dark.toFixed(3)})`; c.fillRect(l, y, w, h);
      }
      c.restore();
    } else {
      const g = c.createLinearGradient(this.sx, 0, p[STRIPS][0], 0);
      g.addColorStop(0, '#d9cfb4'); g.addColorStop(0.35, '#f3ecd8'); g.addColorStop(1, PAPER);
      c.fillStyle = g; trace(); c.fill();
    }
    const [x, y, h] = p[STRIPS];
    c.strokeStyle = edge ? '#cfc4a4' : '#fffdf4'; c.lineWidth = edge || 1;
    c.beginPath(); c.moveTo(x, y - h); c.lineTo(x, y + h); c.stroke();
  }
  draw(now) {
    this.air = this.air.filter((a) => {
      if (now - a.from < FALL * (a.thick ? 1.7 : 1)) return true;
      if (a.dir > 0) this.under = a.glide;
      this.dirty = true; return false;
    });
    const under = this.under.at(now);
    if (!this.air.length && !this.dirty && under === this.shown) return;
    this.dirty = false; this.shown = under;
    const { c, d, w, h, sx, cy, pw, ph } = this, m = pw * 0.045;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);

    // Cover: a board with a speaker in its left side.
    const L = sx - pw * 0.27, T = cy - ph / 2 - m, CW = sx + pw + m - L, CH = ph + m * 2;
    const board = (x, y, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, CW, CH, m * 0.9); c.fill(); };
    board(L + m * 0.5, T + m * 1.1, 'rgba(27,42,138,.28)');
    board(L, T + m * 0.45, '#a82138'); board(L, T, '#e0344a');
    c.fillStyle = '#c42840'; c.fillRect(sx - pw * 0.05, T, pw * 0.05, CH);
    c.fillStyle = '#8c1a2e';
    for (let y = -3; y <= 3; y++) for (let x = -1; x <= 1; x++) {
      c.beginPath(); c.arc(L + pw * 0.11 + x * pw * 0.03, cy + y * pw * 0.03, pw * 0.008, 0, 7); c.fill();
    }
    // The pages that have fallen, and the picture on top of them.
    const fallen = LEAVES - this.held, deep = 2 + fallen * 0.22;
    c.fillStyle = '#d8d0b8'; c.fillRect(sx, cy - ph / 2, pw + deep, ph + deep);
    c.strokeStyle = '#b9ae90'; c.lineWidth = 0.5;
    for (let k = 1; k < deep; k += 1.1) { c.beginPath(); c.moveTo(sx + pw + k, cy - ph / 2 + k); c.lineTo(sx + pw + k, cy + ph / 2 + k); c.lineTo(sx, cy + ph / 2 + k); c.stroke(); }
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.drawImage(this.picture(under), sx, cy - ph / 2, pw, ph);
    const gutter = c.createLinearGradient(sx, 0, sx + pw * 0.14, 0);
    gutter.addColorStop(0, 'rgba(20,20,60,.4)'); gutter.addColorStop(1, 'rgba(20,20,60,0)');
    c.fillStyle = gutter; c.fillRect(sx, cy - ph / 2, pw * 0.14, ph);

    // The pages still held up.
    const rising = this.air.some((a) => a.thick);
    if (!rising) for (let k = this.held - 1; k >= 0; k -= 2) this.leaf(null, HELD + 0.02 + k * 0.004, 0.22 + k * 0.002, 0.8);

    // The pages in the air, oldest at the bottom.
    for (const a of this.air) {
      const p = Math.min(1, Math.max(0, (now - a.from) / (FALL * (a.thick ? 1.7 : 1))));
      const e = a.dir > 0 ? p * p * (2 - p) : 1 - p * (2 - p), angle = HELD * (1 - e), bend = Math.sin(angle);
      const reach = Math.max(0, Math.cos(angle)) * pw;
      const sh = c.createLinearGradient(sx, 0, sx + Math.max(1, reach + pw * 0.12), 0);
      sh.addColorStop(0, 'rgba(20,20,60,.34)'); sh.addColorStop(1, 'rgba(20,20,60,0)');
      c.fillStyle = sh; c.fillRect(sx, cy - ph / 2, Math.min(pw, reach + pw * 0.12), ph);
      if (a.thick) for (let k = 6; k > 0; k--) this.leaf(null, angle + k * 0.02 * bend, 0.2 * bend, 0.8);
      this.leaf(this.picture(a.glide.at(now)), angle, a.dir * 0.75 * bend);
    }
  }
}
