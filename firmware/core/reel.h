// Reads a .riffle file in place (docs/format.md). Nothing is copied or allocated:
// point it at memory-mapped flash and use the pictures and sound where they lie.
#pragma once
#include <cstddef>
#include <cstdint>

namespace riffle {

struct Pcm {
  const int16_t* data = nullptr;
  uint32_t samples = 0;
};

class Reel {
 public:
  static constexpr size_t kHeader = 128;

  // Returns nullptr when the file is good, or a short reason when it is not.
  // `data` must be 4-byte aligned and outlive this object. Little-endian CPUs only.
  const char* open(const uint8_t* data, size_t size);

  uint16_t width = 0, height = 0, frames = 0;
  uint8_t bits = 0;
  bool ends = false, song = false, whole = false;
  uint32_t rate = 16000;
  uint16_t palette[16] = {};
  const char* title = "";
  Pcm track;
  uint16_t clipCount = 0, cueCount = 0;

  // Expand one row of a frame to RGB565. `x` and `n` pick part of the row.
  void row(uint16_t frame, uint16_t y, uint16_t x, uint16_t n, uint16_t* out) const;

  Pcm clip(uint16_t i) const;
  // Calls f(clip) for each sound cued on `frame`.
  template <class F>
  void cuesAt(uint16_t frame, F f) const {
    for (uint16_t i = 0; i < cueCount; i++)
      if (cues_[i * 2] == frame) f(clip(cues_[i * 2 + 1]));
  }

 private:
  const uint8_t* data_ = nullptr;
  const uint8_t* pixels_ = nullptr;
  uint32_t stride_ = 0;
  const uint32_t* clips_ = nullptr;
  const uint16_t* cues_ = nullptr;
};

uint32_t crc32(const uint8_t* data, size_t n, uint32_t crc = 0);

}  // namespace riffle
