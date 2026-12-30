// Sound that is driven by the pages. Mirrors firmware/core/scrub.h.
//
// The track is laid evenly across the frames. Each page that falls sets a new target
// one page further along, and the playhead travels there in about the time the next page
// should take. Flip fast and it plays fast and high; stop and it stops.
//
// A song is different: bending it would spoil it. Each page buys it a moment of playing at
// its natural speed. When the pages stop it fades, and the next page picks it up from there,
// even in a new flick. So a long song keeps going however short the reel is.

const MAX_SPEED = 4, SLOWEST = 0.35, FASTEST = 1 / 60, MOMENT = 0.5;

export class Scrub {
  constructor() { this.load({ track: new Int16Array(0), clips: [], cues: [], rate: 16000, frames: [0] }); }

  load(reel) {
    this.reel = reel;
    this.perPage = reel.track.length / reel.frames.length;
    this.voices = [];
    this.head = this.target = this.speed = this.gain = this.left = this.last = 0;
  }

  jump(position) {
    this.last = position;
    if (this.reel.song) return; // a song does not care which page it is
    this.head = this.target = position * this.perPage;
    this.speed = 0; this.gain = 0;
  }

  /** The book is now at `position`, `seconds` after the previous page. */
  page(position, seconds) {
    const t = Math.min(SLOWEST, Math.max(FASTEST, seconds));
    if (this.reel.song) this.left = Math.round(MOMENT * this.reel.rate);
    this.target = position * this.perPage;
    const s = (this.target - this.head) / (t * this.reel.rate);
    this.speed = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, s));
    // One page can carry several pictures, and any of them may have a cue.
    let p = position > this.last ? Math.max(this.last + 1, position - 15) : position;
    for (this.last = position; p <= position; p++)
      for (const c of this.reel.cues) if (c.frame === p % this.reel.frames.length) {
        if (this.voices.length === 4) this.voices.shift();
        this.voices.push({ pcm: this.reel.clips[c.clip], at: 0 });
      }
  }

  /** Fill `out` with samples from -1 to 1 at the reel's own rate. */
  render(out) {
    const { track } = this.reel, n = track.length, { song, rate } = this.reel;
    const up = 1 / (0.008 * rate), down = song ? 1 / (0.3 * rate) : up;
    for (let i = 0; i < out.length; i++) {
      let s = 0;
      if (n) {
        const moving = song ? this.left > 0 : this.speed !== 0;
        this.gain = moving ? Math.min(1, this.gain + up) : Math.max(0, this.gain - down);
        if (this.gain > 0) {
          const h = ((this.head % n) + n) % n, k = Math.floor(h), f = h - k;
          s = (track[k] * (1 - f) + track[(k + 1) % n] * f) * this.gain;
        }
        if (song) {
          if (this.left > 0) this.left--;
          if (this.gain > 0) this.head = (this.head + 1) % n;
        } else if (moving) {
          this.head += this.speed;
          if (this.speed > 0 ? this.head >= this.target : this.head <= this.target) {
            this.head = this.target; this.speed = 0;
          }
        }
      }
      for (const v of this.voices) if (v.at < v.pcm.length) s += v.pcm[v.at++];
      out[i] = Math.max(-1, Math.min(1, s / 32768));
    }
    this.voices = this.voices.filter((v) => v.at < v.pcm.length);
  }
}
