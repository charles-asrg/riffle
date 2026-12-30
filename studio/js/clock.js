// Which picture is showing. Mirrors firmware/core/page_clock.h; both are checked
// against firmware/test/clock_trace.txt.

export const LEAVES = 24; // physical pages in the book

/**
 * The book has a fixed number of pages, but a reel can have more pictures than that.
 * whole: the reel is spread over the pages, so every flick tells the whole story and each
 *        page plays its share of the pictures (see Glide).
 * otherwise: one picture to a page, and the next flick carries on where this one stopped.
 */
export class PageClock {
  constructor(frames, ends, whole) { this.set(frames, ends, whole); }
  set(frames, ends, whole) { Object.assign(this, { frames, ends, whole, base: 0, leaf: 0 }); }

  /** `leaf` pages have fallen so far in this flick. */
  move(leaf) { this.leaf = leaf; }

  /** All pages are back up, ready for another flick. True if it went back to the first picture. */
  rewind() {
    const again = this.whole ? this.ends || this.leaf < LEAVES : this.ends && this.position >= this.frames - 1;
    this.base = again ? 0 : this.position;
    this.leaf = 0;
    return again;
  }

  /** Pictures travelled in all. Keeps counting up through loops, so sound can follow it. */
  get position() {
    const p = this.base + (this.whole ? Math.floor((this.leaf * this.frames) / LEAVES) : this.leaf);
    return this.ends ? Math.min(p, this.frames - 1) : p;
  }
  get frame() { return this.position % this.frames; }
}

/** The pictures one page plays as it lands: everything after `from`, up to and including `to`. */
export class Glide {
  constructor(from, to, start = 0, ms = 0) {
    Object.assign(this, { from, to, start, ms: Math.max(40, Math.min(300, ms)) });
  }
  at(now) {
    const n = this.to - this.from;
    if (n <= 1) return this.to;
    return this.from + 1 + Math.max(0, Math.min(n - 1, Math.floor(((now - this.start) / this.ms) * n)));
  }
}
