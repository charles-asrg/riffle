#include "reel.h"

#include <cstring>

namespace riffle {

uint32_t crc32(const uint8_t* data, size_t n, uint32_t crc) {
  static const uint32_t nibble[16] = {
      0x00000000, 0x1db71064, 0x3b6e20c8, 0x26d930ac, 0x76dc4190, 0x6b6b51f4,
      0x4db26158, 0x5005713c, 0xedb88320, 0xf00f9344, 0xd6d6a3e8, 0xcb61b38c,
      0x9b64c2b0, 0x86d3d2d4, 0xa00ae278, 0xbdbdf21c};
  crc = ~crc;
  while (n--) {
    crc ^= *data++;
    crc = nibble[crc & 15] ^ (crc >> 4);
    crc = nibble[crc & 15] ^ (crc >> 4);
  }
  return ~crc;
}

static uint16_t u16(const uint8_t* p) { return uint16_t(p[0] | p[1] << 8); }
static uint32_t u32(const uint8_t* p) {
  return p[0] | uint32_t(p[1]) << 8 | uint32_t(p[2]) << 16 | uint32_t(p[3]) << 24;
}

const char* Reel::open(const uint8_t* d, size_t size) {
  *this = Reel();
  Reel r;
  if (size < kHeader) return "too short";
  if (memcmp(d, "RFL1", 4)) return "wrong type";
  const uint32_t len = u32(d + 40);
  if (len < kHeader || len > size) return "size does not match";

  static const uint8_t zero[4] = {};
  uint32_t crc = crc32(d, 44);
  crc = crc32(zero, 4, crc);
  crc = crc32(d + 48, len - 48, crc);
  if (crc != u32(d + 44)) return "damaged";

  // 64-bit sums, so a huge length cannot wrap round and look small.
  auto inside = [len](uint32_t at, uint64_t bytes) {
    return at % 4 == 0 && at >= kHeader && at + bytes <= len;
  };

  r.width = u16(d + 4);
  r.height = u16(d + 6);
  r.bits = d[8];
  r.ends = d[9] & 1;
  r.song = d[9] & 2;
  r.whole = d[9] & 4;
  r.frames = u16(d + 10);
  if (!r.width || !r.height || !r.frames || (r.bits != 1 && r.bits != 4)) return "bad picture size";
  r.stride_ = (uint32_t(r.width) * r.bits + 7) / 8;
  const uint32_t framesAt = u32(d + 12);
  if (!inside(framesAt, uint64_t(r.stride_) * r.height * r.frames)) return "pictures out of range";

  r.rate = u32(d + 24);
  if (r.rate < 4000 || r.rate > 48000) return "bad sample rate";
  r.track.samples = u32(d + 20);
  if (r.track.samples) {
    if (!inside(u32(d + 16), uint64_t(r.track.samples) * 2)) return "sound out of range";
    r.track.data = reinterpret_cast<const int16_t*>(d + u32(d + 16));
  }

  r.clipCount = u16(d + 32);
  r.cueCount = u16(d + 34);
  if (r.clipCount) {
    if (!inside(u32(d + 28), r.clipCount * 8ull)) return "clip table out of range";
    r.clips_ = reinterpret_cast<const uint32_t*>(d + u32(d + 28));
    for (uint16_t i = 0; i < r.clipCount; i++)
      if (r.clips_[i * 2 + 1] && !inside(r.clips_[i * 2], uint64_t(r.clips_[i * 2 + 1]) * 2))
        return "sound out of range";
  }
  if (r.cueCount) {
    if (!inside(u32(d + 36), r.cueCount * 4ull)) return "cue table out of range";
    r.cues_ = reinterpret_cast<const uint16_t*>(d + u32(d + 36));
    for (uint16_t i = 0; i < r.cueCount; i++)
      if (r.cues_[i * 2] >= r.frames || r.cues_[i * 2 + 1] >= r.clipCount) return "cue out of range";
  }

  for (int i = 0; i < 16; i++) r.palette[i] = u16(d + 48 + i * 2);
  if (!memchr(d + 80, 0, 48)) return "title has no end";
  r.title = reinterpret_cast<const char*>(d + 80);
  r.data_ = d;
  r.pixels_ = d + framesAt;
  *this = r;
  return nullptr;
}

void Reel::row(uint16_t frame, uint16_t y, uint16_t x, uint16_t n, uint16_t* out) const {
  const uint8_t* p = pixels_ + (size_t(frame) * height + y) * stride_;
  if (bits == 4) {
    for (uint16_t i = x; i < x + n; i++) *out++ = palette[i & 1 ? p[i >> 1] & 15 : p[i >> 1] >> 4];
  } else {
    for (uint16_t i = x; i < x + n; i++) *out++ = palette[p[i >> 3] >> (7 - (i & 7)) & 1];
  }
}

Pcm Reel::clip(uint16_t i) const {
  Pcm c;
  c.samples = clips_[i * 2 + 1];
  if (c.samples) c.data = reinterpret_cast<const int16_t*>(data_ + clips_[i * 2]);
  return c;
}

}  // namespace riffle
