// Turns files into pages.
import { W, H } from './samples.js';
import { PACE, decodeAudio } from './sounds.js';

export const page = (paint) => {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); paint?.(c);
  return cv;
};
/** Fill the page with a picture, cropping what does not fit. */
export const cover = (c, src, sw, sh, zoom = 1) => {
  const k = Math.max(W / sw, H / sh) * zoom;
  c.imageSmoothingQuality = 'high';
  c.drawImage(src, (W - sw * k) / 2, (H - sh * k) / 2, sw * k, sh * k);
};

export async function fromImages(files) {
  const pics = [];
  for (const f of files) {
    if (f.type === 'image/gif' && files.length === 1 && 'ImageDecoder' in window) {
      const got = await fromGif(f); if (got) return got;
    }
    try { pics.push(await createImageBitmap(f)); } catch { /* counted below */ }
  }
  if (!pics.length) throw new Error('That picture could not be opened. Try a JPEG or PNG.');
  if (pics.length === 1) // one photo: move slowly in and out
    return Array.from({ length: 24 }, (_, i) => page((c) => cover(c, pics[0], pics[0].width, pics[0].height, 1.15 - 0.15 * Math.cos((i / 24) * 6.2832))));
  const n = Math.min(72, Math.max(24, pics.length));
  return Array.from({ length: n }, (_, i) => { const b = pics[Math.floor((i * pics.length) / n)]; return page((c) => cover(c, b, b.width, b.height)); });
}

async function fromGif(file) {
  try {
    const dec = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type });
    await dec.tracks.ready;
    const total = dec.tracks.selectedTrack.frameCount;
    if (total < 2) return null;
    const n = Math.min(72, Math.max(24, total)), out = [];
    for (let i = 0; i < n; i++) {
      const { image } = await dec.decode({ frameIndex: Math.floor((i * total) / n) });
      out.push(page((c) => cover(c, image, image.displayWidth, image.displayHeight))); image.close();
    }
    return out;
  } catch { return null; }
}

const once = (el, ok, ms = 8000) => new Promise((yes, no) => {
  const t = setTimeout(() => done(no), ms), done = (f) => { clearTimeout(t); el.removeEventListener(ok, good); el.removeEventListener('error', bad); f(); };
  const good = () => done(yes), bad = () => done(no);
  el.addEventListener(ok, good); el.addEventListener('error', bad);
});

/** Load a video into an element that is already on the page. */
export async function openVideo(video, file) {
  const ready = once(video, 'loadeddata');
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  video.src = URL.createObjectURL(file); video.load();
  try { await ready; } catch { throw new Error('This browser cannot open that video. An MP4 usually works.'); }
}

/** Pages at the pace of real life, so a natural flick plays the clip at its real speed. */
export async function fromVideo(video, file, start, flicks, progress) {
  const pages = Math.max(2, Math.min(flicks * 24, Math.floor((video.duration - start) * PACE))), out = [];
  for (let i = 0; i < pages; i++) {
    const at = Math.min(video.duration - 0.01, start + i / PACE);
    if (Math.abs(video.currentTime - at) > 0.001) {
      const there = once(video, 'seeked', 4000); video.currentTime = at;
      try { await there; } catch { throw new Error('The video stopped loading. Try a shorter clip.'); }
    }
    out.push(page((c) => cover(c, video, video.videoWidth, video.videoHeight)));
    progress((i + 1) / pages);
  }
  return { pages: out, track: await decodeAudio(await file.arrayBuffer(), start, pages / PACE) };
}
