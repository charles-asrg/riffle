#include "store.h"

#include "esp_partition.h"
#include "nvs.h"
#include "nvs_flash.h"
#include "reel.h"
#include "screen.h"

extern const uint8_t firstStart[] asm("_binary_first_riffle_start");
extern const uint8_t firstEnd[] asm("_binary_first_riffle_end");

namespace {
const esp_partition_t* part;
nvs_handle_t nvs;
int spare = 0;
size_t at = 0, expected = 0;
}  // namespace

void store::begin() {
  esp_err_t e = nvs_flash_init();
  if (e == ESP_ERR_NVS_NO_FREE_PAGES || e == ESP_ERR_NVS_NEW_VERSION_FOUND) {
    ESP_ERROR_CHECK(nvs_flash_erase());
    e = nvs_flash_init();
  }
  ESP_ERROR_CHECK(e);
  ESP_ERROR_CHECK(nvs_open("riffle", NVS_READWRITE, &nvs));
  part = esp_partition_find_first(ESP_PARTITION_TYPE_DATA, ESP_PARTITION_SUBTYPE_ANY, "reels");
  assert(part && part->size >= 2 * kSlotBytes);
}

int store::currentSlot() {
  int8_t s = -1;
  nvs_get_i8(nvs, "slot", &s);
  return s == 0 || s == 1 ? s : -1;
}

void store::makeCurrent(int slot) {
  ESP_ERROR_CHECK(nvs_set_i8(nvs, "slot", int8_t(slot)));
  ESP_ERROR_CHECK(nvs_commit(nvs));
}

bool store::map(int slot, Mapped* out) {
  const void* p;
  esp_partition_mmap_handle_t h;
  if (esp_partition_mmap(part, slot * kSlotBytes, kSlotBytes, ESP_PARTITION_MMAP_DATA, &p, &h) != ESP_OK)
    return false;
  *out = {static_cast<const uint8_t*>(p), kSlotBytes, h};
  return true;
}

store::Mapped store::builtIn() { return {firstStart, size_t(firstEnd - firstStart), 0}; }

void store::unmap(const Mapped& m) {
  if (m.handle) esp_partition_munmap(m.handle);
}

bool store::start(size_t size) {
  if (size < riffle::Reel::kHeader || size > kSlotBytes) return false;
  spare = currentSlot() == 0 ? 1 : 0;
  at = 0;
  expected = size;
  const size_t sector = part->erase_size;
  return esp_partition_erase_range(part, spare * kSlotBytes, (size + sector - 1) / sector * sector) == ESP_OK;
}

bool store::write(const uint8_t* data, size_t n) {
  if (at + n > expected) return false;
  if (esp_partition_write(part, spare * kSlotBytes + at, data, n) != ESP_OK) return false;
  at += n;
  return true;
}

const char* store::finish(int* slot) {
  if (at != expected) return "it did not all arrive";
  Mapped m;
  if (!map(spare, &m)) return "it could not be read back";
  riffle::Reel r;
  const char* why = r.open(m.data, expected);
  if (!why && (r.width > screen::kWidth || r.height > screen::kHeight)) why = "too big for this screen";
  unmap(m);
  *slot = spare;
  return why;
}
