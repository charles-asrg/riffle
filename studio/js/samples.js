// The reels that come with the book. Drawn in code, page by page.
export const W = 320, H = 240;
const tau = Math.PI * 2, { sin, cos, PI, min, max } = Math;

const shape = (c, fill, path) => { c.fillStyle = fill; c.beginPath(); path(c); c.fill(); };
const dot = (c, x, y, r, fill) => shape(c, fill, () => c.arc(x, y, max(0, r), 0, tau));
const hash = (n) => { const s = sin(n * 127.1) * 43758.5; return s - Math.floor(s); };

function wave(c, y, amp, len, shift, fill) {
  shape(c, fill, () => {
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) c.lineTo(x, y + sin((x / len) * tau + shift) * amp);
    c.lineTo(W, H);
  });
}

function whale(c, i, n) {
  const p = i / n, t = p * tau;
  c.fillStyle = '#ff9a76'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#ffb98a'; c.fillRect(0, 84, W, 90);
  dot(c, 236, 92, 46, '#fff0c2');
  for (const [x, y, s] of [[40, 46, 1], [150, 30, 0.7], [290, 38, 0.8]]) {
    const d = ((x + p * 40) % 360) - 20;
    for (const [a, b, r] of [[0, 0, 13], [16, -5, 16], [33, 1, 12]]) dot(c, d + a * s, y + b * s, r * s, '#ffd7b0');
  }
  wave(c, 160, 5, 160, t, '#2f8f9d');
  // One leap: up through the surface at page 5, back in at page 19.
  const u = p * 1.35 - 0.12, x = 46 + u * 215, y = 262 - 185 * sin(max(0, min(1, u)) * PI);
  const tilt = Math.atan2(-185 * PI * cos(u * PI), 215);
  if (u > 0 && u < 1) {
    c.save(); c.translate(x, y); c.rotate(tilt); c.scale(1.12, 1.12);
    const flap = sin(t * 2) * 7;
    shape(c, '#12305e', () => { c.moveTo(-58, 0); c.quadraticCurveTo(-78, -6 + flap, -92, -24 + flap); c.quadraticCurveTo(-76, -22 + flap, -72, -8 + flap); c.quadraticCurveTo(-84, 6 + flap, -88, 20 + flap); c.quadraticCurveTo(-68, 14 + flap, -52, 8); });
    shape(c, '#1d4a86', () => { c.moveTo(-64, 0); c.bezierCurveTo(-30, -36, 34, -40, 62, -8); c.bezierCurveTo(68, 4, 60, 16, 44, 20); c.bezierCurveTo(6, 30, -36, 20, -64, 4); });
    shape(c, '#eef4ec', () => { c.moveTo(64, 0); c.bezierCurveTo(60, 16, 48, 20, 40, 21); c.bezierCurveTo(8, 29, -20, 22, -38, 13); c.bezierCurveTo(-8, 16, 34, 14, 64, 0); });
    c.strokeStyle = '#9fc0cf'; c.lineWidth = 1.4;
    for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(50 - k * 4, 10 + k * 3); c.quadraticCurveTo(22, 17 + k * 2.4, -8 - k * 4, 17 + k); c.stroke(); }
    shape(c, '#12305e', () => { c.moveTo(14, 12); c.quadraticCurveTo(4, 34 - flap, -18, 40 - flap); c.quadraticCurveTo(-14, 22, -4, 10); });
    dot(c, 42, -2, 3, '#0b1b38'); dot(c, 43, -3, 1, '#fff');
    c.restore();
  }
  for (const [at, sx, size] of [[0.2, 92, 0.7], [0.76, 238, 1.15]]) {
    const q = (p - at) / 0.24;
    if (q > 0 && q < 1) for (let k = 0; k < 26; k++) {
      const a = -PI * (0.12 + 0.76 * hash(k)), v = (50 + 85 * hash(k + 40)) * size;
      dot(c, sx + cos(a) * v * q * 1.1, 172 + sin(a) * v * q * 1.8 + 150 * q * q * size, (5.5 - 4 * q) * (0.6 + hash(k + 9)) * size, k % 3 ? '#e4f6f0' : '#8fd3d0');
    }
  }
  wave(c, 178, 6, 107, -t * 2, '#1d6f86');
  wave(c, 204, 7, 160, t * 2 + 1, '#154f70');
  wave(c, 226, 5, 80, -t, '#12305e');
}

function rocket(c, i, n) {
  const p = i / (n - 1), up = max(0, p - 0.1) / 0.9, alt = up * up * 1500;
  const mix = (a, b, k) => `rgb(${a.map((v, j) => Math.round((v + (b[j] - v) * k) / 10) * 10)})`;
  c.fillStyle = mix([110, 200, 230], [30, 20, 60], min(1, alt / 700)); c.fillRect(0, 0, W, H);
  if (alt > 220) for (let k = 0; k < 60; k++) {
    const y = (hash(k + 3) * 520 + alt * (0.25 + 0.3 * hash(k))) % 520 - 20;
    if (alt > 300 + 300 * hash(k + 7)) dot(c, hash(k) * W, y, 0.8 + 1.1 * hash(k + 1), '#fff6d8');
  }
  // The planet it is heading for.
  const py = -330 + alt * 0.262;
  if (py > -80) {
    dot(c, 236, py, 44, '#ff7f6b'); 
    c.save(); c.beginPath(); c.arc(236, py, 44, 0, tau); c.clip();
    dot(c, 262, py + 12, 46, '#d9516b'); dot(c, 220, py - 12, 9, '#ffb08a'); dot(c, 244, py + 14, 6, '#ffb08a'); c.restore();
    c.strokeStyle = '#ffd98a'; c.lineWidth = 5; c.beginPath(); c.ellipse(236, py, 72, 15, -0.3, 0.1, PI - 0.1); c.stroke();
  }
  for (const [x, y, s] of [[50, -40, 1.2], [270, -150, 1], [100, -300, 1.4], [250, 60, 0.9]]) {
    const cy = y + alt * 0.9; if (cy < H + 40 && cy > -40)
      for (const [a, b, r] of [[0, 0, 16], [20, -7, 20], [42, 1, 15]]) dot(c, x + a * s - 20, cy + b * s, r * s, '#f4fbff');
  }
  const g = 196 + alt;
  if (g < H + 90) {
    shape(c, '#3f9b6d', () => { c.moveTo(0, H); c.lineTo(0, g - 14); c.quadraticCurveTo(80, g - 44, 170, g - 10); c.quadraticCurveTo(250, g - 34, W, g - 12); c.lineTo(W, H); });
    c.fillStyle = '#2c6e55'; c.fillRect(0, g, W, 200);
    c.fillStyle = '#e8b04a'; c.fillRect(196, g - 96, 9, 96); for (let k = 0; k < 4; k++) c.fillRect(182, g - 92 + k * 23, 18, 4);
    c.fillStyle = '#50506a'; c.fillRect(126, g - 4, 68, 8);
  }
  const shake = p > 0.04 && p < 0.5 ? (i % 2 ? 1.5 : -1.5) : 0;
  const x = 160 + shake - 26 * max(0, p - 0.55), y = 134 - 26 * min(1, up * 2.5) + sin(p * 12) * 3 * up;
  if (p > 0.03) {
    for (let k = 0; k < 22; k++) {
      const a = hash(k), age = (p * 9 + a) % 1;
      const sy = y + 62 + age * 120, floor = g - 8;
      const spread = sy > floor ? (sy - floor) * (a > 0.5 ? 1 : -1) * 1.7 : (hash(k + 5) - 0.5) * 34 * age;
      dot(c, x + spread, min(sy, floor), 6 + 17 * age, k % 3 ? '#ffffff' : '#dbe4ee');
    }
    const f = 26 + (i % 3) * 8;
    shape(c, '#ff7a2f', () => { c.moveTo(x - 13, y + 50); c.quadraticCurveTo(x - 13, y + 60 + f * 0.5, x, y + 62 + f); c.quadraticCurveTo(x + 13, y + 60 + f * 0.5, x + 13, y + 50); });
    shape(c, '#ffe27a', () => { c.moveTo(x - 7, y + 50); c.quadraticCurveTo(x - 7, y + 60, x, y + 54 + f * 0.6); c.quadraticCurveTo(x + 7, y + 60, x + 7, y + 50); });
  }
  c.save(); c.translate(x, y); c.rotate(-0.12 * max(0, p - 0.55) * 2);
  for (const s of [-1, 1]) shape(c, '#c93a4c', () => { c.moveTo(s * 15, 18); c.quadraticCurveTo(s * 36, 30, s * 33, 58); c.lineTo(s * 13, 46); });
  c.fillStyle = '#50506a'; c.fillRect(-11, 44, 22, 9);
  const body = () => { c.moveTo(-15, 46); c.bezierCurveTo(-25, 6, -18, -36, 0, -58); c.bezierCurveTo(18, -36, 25, 6, 15, 46); };
  shape(c, '#f6f2e6', body);
  c.save(); c.beginPath(); body(); c.clip();
  c.fillStyle = '#d3d6df'; c.fillRect(8, -60, 30, 120);
  c.fillStyle = '#e4485a'; c.fillRect(-30, -62, 60, 32); c.fillStyle = '#c93a4c'; c.fillRect(8, -62, 30, 32); c.restore();
  dot(c, 0, -8, 10, '#50506a'); dot(c, 0, -8, 7, '#6ec8e6'); dot(c, -2, -10, 2.4, '#ffffff');
  c.restore();
}

function runner(c, i, n) {
  const t = (i / 12) * tau;
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.strokeStyle = c.fillStyle = '#111'; c.lineCap = c.lineJoin = 'round';
  const go = (i / n) * W;
  // Hills, ground and a hurdle, all sliding by. The hurdle meets the runner mid-jump.
  c.fillStyle = '#bbb'; c.beginPath(); c.moveTo(0, 196);
  for (let x = 0; x <= W; x += 5) c.lineTo(x, 158 - 20 * sin(((x + go) / W) * tau) - 9 * sin(((x + go) / W) * tau * 3 + 1));
  c.lineTo(W, 196); c.fill(); c.fillStyle = '#111';
  c.lineWidth = 4; c.beginPath(); c.moveTo(0, 196); c.lineTo(W, 196); c.stroke();
  c.lineWidth = 3;
  for (let k = 0; k < 8; k++) { const x = ((k * 80 - go * 2) % 640 + 640) % 640 - 40; c.beginPath(); c.moveTo(x, 210 + (k % 2) * 12); c.lineTo(x + 26, 210 + (k % 2) * 12); c.stroke(); }
  const hx = 150 + (17.5 - i) * 24;
  c.lineWidth = 5; c.beginPath(); c.moveTo(hx - 3, 194); c.lineTo(hx - 3, 152); c.moveTo(hx + 17, 190); c.lineTo(hx + 17, 148); c.stroke();
  c.lineWidth = 8; c.beginPath(); c.moveTo(hx - 5, 152); c.lineTo(hx + 19, 148); c.stroke();
  const j = max(0, 1 - ((i - 17.5) / 4.5) ** 2), air = Math.sqrt(j);
  const x = 150, y = 124 - j * 36 - Math.abs(sin(t)) * 7 * (1 - air);
  const limb = (x0, y0, a, b, l1, l2) => {
    const kx = x0 + sin(a) * l1, ky = y0 + cos(a) * l1;
    c.lineTo(x0, y0); c.lineTo(kx, ky); c.lineTo(kx + sin(b) * l2, ky + cos(b) * l2);
    return [kx + sin(b) * l2, ky + cos(b) * l2];
  };
  const mix = (a, b) => a + (b - a) * air;
  c.lineWidth = 11;
  for (const s of [0, PI]) {
    const a = mix(sin(t + s) * 0.95 + 0.15, s ? -1.15 : 1.35), bend = mix(max(0, cos(t + s)) * 1.5 + 0.25, s ? 0.5 : 0.15);
    c.beginPath(); const [fx, fy] = limb(x, y, a, a - bend, 34, 36); c.stroke();
    c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + 11 * cos(a - bend), fy - 11 * sin(a - bend)); c.stroke();
  }
  c.lineWidth = 15; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 13, y - 46); c.stroke();
  c.lineWidth = 9;
  for (const s of [0, PI]) { const a = mix(-sin(t + s) * 1.1, s ? 1.7 : -1.2); c.beginPath(); limb(x + 13, y - 42, a, a + 1.4, 24, 24); c.stroke(); }
  dot(c, x + 21, y - 66, 15, '#111');
  // A scarf, because every runner in a flipbook needs one.
  c.lineWidth = 6; c.beginPath(); c.moveTo(x + 12, y - 50);
  c.quadraticCurveTo(x - 12, y - 60 + 8 * sin(t * 2), x - 32, y - 50 + 9 * sin(t * 2 + 1.4)); c.stroke();
}

// She walks in, they take hands, and the picture moves in close.
function wedding(c, i, n) {
  const p = i / (n - 1), ease = (a, b) => { const x = min(1, max(0, (p - a) / (b - a))); return x * x * (3 - 2 * x); };
  const walk = ease(-0.12, 0.62), join = ease(0.56, 0.72), near = ease(0.62, 0.96);
  const skin = ['#c98d66', '#e0ab84'], line = (w, col, pts) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(...pts[0]); if (pts.length === 3) c.quadraticCurveTo(...pts[1], ...pts[2]); else c.lineTo(...pts[1]); c.stroke(); };
  c.fillStyle = '#f9cdb0'; c.fillRect(0, 0, W, H);
  c.save(); c.translate(204, 138); c.scale(1 + near * 0.75, 1 + near * 0.75); c.translate(-204, -138 + near * 2);
  dot(c, 92, 116, 38, '#fff0c9');
  shape(c, '#8fb9a0', () => { c.moveTo(-20, H); c.lineTo(-20, 132); c.bezierCurveTo(60, 96, 120, 140, 180, 122); c.bezierCurveTo(240, 104, 290, 120, 360, 108); c.lineTo(360, H); });
  shape(c, '#5f9379', () => { c.moveTo(-20, H); c.lineTo(-20, 166); c.bezierCurveTo(80, 146, 200, 168, 360, 150); c.lineTo(360, H); });
  shape(c, '#fbf1e0', () => { c.moveTo(-20, 196); c.lineTo(360, 188); c.lineTo(360, 212); c.lineTo(-20, 224); });
  // Arch, with flowers.
  line(6, '#a9744f', [[172, 192], [172, 78]]); line(6, '#a9744f', [[288, 190], [288, 78]]);
  line(6, '#a9744f', [[172, 80], [230, 14], [288, 80]]);
  for (let k = 0; k < 34; k++) {
    const q = k / 33, on = 0.5 - Math.abs(q - 0.5), x = (1 - q) ** 2 * 172 + 2 * q * (1 - q) * 230 + q * q * 288, y = (1 - q) ** 2 * 84 + 2 * q * (1 - q) * 14 + q * q * 84;
    dot(c, x + (hash(k) - 0.5) * 16, y + (hash(k + 50) - 0.5) * 14, 4 + 5 * hash(k + 9) + on * 3, ['#e0596b', '#ffffff', '#f49bab', '#5f9379'][k % 4]);
  }
  // String lights.
  line(1.5, '#a9744f', [[-20, 50], [80, 104], [172, 72]]);
  for (let k = 0; k < 8; k++) { const q = k / 8; dot(c, (1 - q) ** 2 * -20 + 2 * q * (1 - q) * 80 + q * q * 172, (1 - q) ** 2 * 50 + 2 * q * (1 - q) * 104 + q * q * 72 + 4, 3.4, '#fff0c9'); }

  // Groom, turned to her.
  const gx = 238, sway = sin(p * 9) * 0.8;
  c.fillStyle = '#26325c'; c.beginPath(); c.roundRect(gx - 11, 150, 9, 50, 3); c.roundRect(gx + 1, 150, 9, 49, 3); c.fill();
  shape(c, '#26325c', () => { c.moveTo(gx - 13 + sway, 112); c.quadraticCurveTo(gx + sway, 105, gx + 13 + sway, 112); c.lineTo(gx + 13, 164); c.lineTo(gx - 13, 164); });
  shape(c, '#ffffff', () => { c.moveTo(gx - 10 + sway, 109); c.lineTo(gx - 1 + sway, 109); c.lineTo(gx - 8 + sway, 128); });
  dot(c, gx + 5, 122, 3.4, '#e0596b');
  c.fillStyle = skin[0]; c.fillRect(gx - 5 + sway, 98, 8, 12); dot(c, gx - 1 + sway, 92, 11.5, skin[0]);
  shape(c, '#3a2a2c', () => { c.moveTo(gx - 11 + sway, 88); c.bezierCurveTo(gx - 10 + sway, 74, gx + 14 + sway, 74, gx + 12 + sway, 96); c.quadraticCurveTo(gx + 7 + sway, 92, gx + 5 + sway, 85); c.quadraticCurveTo(gx - 4 + sway, 88, gx - 11 + sway, 85); });
  line(1.5, '#3a2a2c', [[gx - 9 + sway, 92], [gx - 7 + sway, 93.5 - join], [gx - 5 + sway, 92]]);
  line(1.5, '#3a2a2c', [[gx - 9 + sway, 97.5], [gx - 6 + sway, 100 + join], [gx - 3 + sway, 97.5]]);

  // Bride: long dress, veil trailing behind.
  const bx = -34 + walk * 208, step = 1 - ease(0.52, 0.62), y = Math.abs(sin(i * 0.62)) * -2.6 * step, trail = 14 * step + 4, lift = sin(i * 0.62) * 3 * step;
  shape(c, '#e4e6ef', () => { c.moveTo(bx - 4, 88 + y); c.bezierCurveTo(bx - 24, 112 + y, bx - 26 - trail, 150, bx - 34 - trail * 1.7, 203 + lift * 0.4); c.lineTo(bx - 6, 203); c.lineTo(bx + 2, 110 + y); });
  shape(c, '#ffffff', () => { c.moveTo(bx - 9, 111 + y); c.quadraticCurveTo(bx, 116 + y, bx + 9, 111 + y); c.lineTo(bx + 8, 136 + y); c.bezierCurveTo(bx + 12, 164, bx + 22 + lift, 184, bx + 26 + lift, 206); c.quadraticCurveTo(bx - 4, 212, bx - 32 - trail, 206); c.bezierCurveTo(bx - 20, 180, bx - 10, 160, bx - 8, 136 + y); });
  shape(c, '#e4e6ef', () => { c.moveTo(bx - 7, 140 + y); c.bezierCurveTo(bx - 6, 165, bx - 10 + lift, 188, bx - 13 + lift, 208); c.lineTo(bx - 21 + lift, 208); c.bezierCurveTo(bx - 14, 184, bx - 9, 164, bx - 7, 140 + y); });
  c.fillStyle = skin[1]; c.fillRect(bx - 3.5, 100 + y, 7, 13); dot(c, bx, 94 + y, 10.5, skin[1]);
  shape(c, '#7a4630', () => { c.moveTo(bx + 9, 88 + y); c.bezierCurveTo(bx + 5, 78 + y, bx - 14, 78 + y, bx - 12, 98 + y); c.bezierCurveTo(bx - 10, 104 + y, bx - 4, 102 + y, bx - 4, 94 + y); c.quadraticCurveTo(bx + 4, 92 + y, bx + 9, 88 + y); });
  dot(c, bx - 10, 95 + y, 6, '#7a4630'); for (const k of [-1, 0, 1]) dot(c, bx - 3 + k * 5, 83.5 + y + Math.abs(k), 2.8, k ? '#ffffff' : '#e0596b');
  line(1.5, '#3a2a2c', [[bx + 4, 94 + y], [bx + 6, 95.5 + y - join], [bx + 8, 94 + y]]);
  line(1.5, '#3a2a2c', [[bx + 2, 99 + y], [bx + 5, 102 + y + join], [bx + 8, 99 + y]]);

  // Their near arms. Both reach out and meet in the middle.
  const mx = (bx + gx) / 2, my = 141, mix = (a, b) => a + (b - a) * join;
  const gh = [mix(gx - 12, mx + 1), mix(156, my)], bh = [mix(bx + 13, mx - 1), mix(136 + y, my)];
  line(8, '#26325c', [[gx - 7 + sway, 117], [mix(gx - 16, gx - 16), mix(138, 137)], [gh[0] + 3 * join, gh[1]]]);
  line(6, skin[1], [[bx + 6, 116 + y], [bx + 6, mix(134, 138) + y], bh]);
  dot(c, gh[0] - 1, gh[1], 4.6, skin[0]); dot(c, bh[0] + 1, bh[1] - 1, 4.2, skin[1]);
  // Her flowers, in the other hand.
  const fx = bx + mix(14, -2), fy = mix(134, 146) + y;
  for (const [a, b, r, col] of [[0, 8, 4, '#5f9379'], [-5, 1, 5, '#f49bab'], [5, 2, 5, '#e0596b'], [0, -4, 5, '#ffffff'], [1, 2, 4, '#f49bab']]) dot(c, fx + a, fy + b, r, col);
  c.restore();

  // Guests in front, who slide away as we move in. Then petals.
  for (let k = 0; k < 7; k++) {
    const x = 22 + k * 46, gy = 232 + 5 * hash(k + 2) + near * 60;
    shape(c, '#3d6553', () => c.ellipse(x, gy + 26, 21, 24, 0, 0, tau)); dot(c, x, gy - 4, 10.5, '#3d6553');
  }
  if (p > 0.64) for (let k = 0; k < 40; k++) {
    const q = (p - 0.64) / 0.36, fall = q * (190 + 130 * hash(k)) - 150 * hash(k + 20);
    if (fall > 0) { c.save(); c.translate(hash(k + 4) * W + sin(q * 8 + k) * 9, fall - 8); c.rotate(q * 9 + k); shape(c, k % 3 ? '#f49bab' : '#ffffff', () => c.ellipse(0, 0, 5.5, 3, 0, 0, tau)); c.restore(); }
  }
}

export const SAMPLES = [
  { id: 'whale', title: 'Whale', pages: 24, sound: 'whale', look: 'colour', draw: whale },
  { id: 'wedding', title: 'Wedding', pages: 48, sound: 'bridal', look: 'colour', ends: true, draw: wedding },
  { id: 'rocket', title: 'Lift-off', pages: 48, sound: 'engine', look: 'colour', ends: true, draw: rocket },
  { id: 'runner', title: 'Hurdle', pages: 24, sound: 'footsteps', look: 'ink', draw: runner },
];
