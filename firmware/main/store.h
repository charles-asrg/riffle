#pragma once
#include <cstddef>
#include <cstdint>

// Two flash slots for reels. A new one is written to the spare slot and only becomes the
// current one after it has been checked, so a failed upload never loses the old reel.
namespace store {
constexpr size_t kSlotBytes = 3 * 1024 * 1024;

struct Mapped {
  const uint8_t* data = nullptr;
  size_t size = 0;
  uint32_t handle = 0;  // 0 when there is nothing to unmap
};

void begin();
int currentSlot();  // -1 before the first upload
bool map(int slot, Mapped* out);
Mapped builtIn();
void unmap(const Mapped& m);

// Write a new reel to the spare slot: start, then write in order, then finish.
bool start(size_t size);
bool write(const uint8_t* data, size_t n);
const char* finish(int* slot);  // checks the reel; nullptr when good
void makeCurrent(int slot);
}  // namespace store
