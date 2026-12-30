// Writes the small reel that the firmware tests read. Usage: node write_fixture.mjs out.riffle
import { writeFileSync } from 'node:fs';
import { encode } from '../js/reel.js';

export const fixture = () => ({
  title: 'Fixture é', width: 10, height: 6, bits: 4, ends: true, rate: 16000,
  palette: Uint16Array.from({ length: 16 }, (_, i) => 1000 + i),
  frames: [0, 1, 2].map((f) => Uint8Array.from({ length: 60 }, (_, i) =>
    ((i % 10) + Math.floor(i / 10) * 3 + f * 5) % 16)),
  track: Int16Array.from({ length: 3000 }, (_, i) => i),
  clips: [Int16Array.from([1, 2, 3]), Int16Array.from([-100, -200, -300, -400, -500])],
  cues: [{ frame: 0, clip: 0 }, { frame: 2, clip: 1 }],
});

if (process.argv[2]) writeFileSync(process.argv[2], encode(fixture()));
