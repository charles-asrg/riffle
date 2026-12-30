// Which picture is showing. Mirrors firmware/core/page_clock.h; both are checked
// against firmware/test/clock_trace.txt.

export const LEAVES = 24; // physical pages in the book

export class PageClock {
  constructor(frames, ends) { this.set(frames, ends); }
  set(frames, ends) { this.frames = frames; this.ends = ends; this.base = 0; this.leaf = 0; }

  /** `leaf` pages have fallen so far in this flick. */
  move(leaf) { this.leaf = leaf; }

  /**
   * All pages are back at the start, ready for another flick. The story carries on
   * from the picture on show, so a reel can be longer than the book. A reel with an
   * ending starts again only once the ending has been reached.
   * Returns true if it went back to the first picture.
   */
  rewind() {
    const again = this.ends && this.position >= this.frames - 1;
    this.base = again ? 0 : this.position;
    this.leaf = 0;
    return again;
  }

  /** Pages travelled in all. Keeps counting up through loops, so sound can follow it. */
  get position() {
    const p = this.base + this.leaf;
    return this.ends ? Math.min(p, this.frames - 1) : p;
  }
  get frame() { return this.position % this.frames; }
}
