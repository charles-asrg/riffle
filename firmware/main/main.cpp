// Riffle: a book whose pages can become anything.
//
//   sensors -> LeafCounter -> PageClock -> screen (this picture) and speaker (this moment)
#include <algorithm>

#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include "leaf_counter.h"
#include "page_clock.h"
#include "reel.h"
#include "screen.h"
#include "sdkconfig.h"
#include "speaker.h"
#include "store.h"
#include "upload.h"

namespace {
const char* TAG = "riffle";

enum class Kind : uint8_t { EdgeA, EdgeB, Home, Button, NewReel };
struct Event {
  Kind kind;
  int8_t slot;
  int64_t t;
};
QueueHandle_t events;

riffle::Reel reel;          // guarded by reelLock where the screen task can see it
store::Mapped mapped;
SemaphoreHandle_t reelLock;
riffle::Glide glide;        // guarded by reelLock
TaskHandle_t screenTask;

constexpr gpio_num_t kHome = static_cast<gpio_num_t>(CONFIG_RIFFLE_SENSE_HOME);
constexpr gpio_num_t kButton = static_cast<gpio_num_t>(CONFIG_RIFFLE_WIFI_BUTTON);

// The time is taken here, so a busy main loop never misjudges the order of two edges.
void IRAM_ATTR onPin(void* kind) {
  const Event e = {static_cast<Kind>(reinterpret_cast<intptr_t>(kind)), 0, esp_timer_get_time()};
  BaseType_t woke = pdFALSE;
  xQueueSendFromISR(events, &e, &woke);
  if (woke) portYIELD_FROM_ISR();
}

void watch(gpio_num_t pin, gpio_int_type_t edge, Kind kind) {
  gpio_config_t c = {};
  c.pin_bit_mask = 1ull << pin;
  c.mode = GPIO_MODE_INPUT;
  c.pull_up_en = GPIO_PULLUP_ENABLE;
  c.intr_type = edge;
  ESP_ERROR_CHECK(gpio_config(&c));
  ESP_ERROR_CHECK(gpio_isr_handler_add(pin, onPin, reinterpret_cast<void*>(static_cast<intptr_t>(kind))));
}

bool isHome() {
#if CONFIG_RIFFLE_HOME_HIGH
  return gpio_get_level(kHome) == 1;
#else
  return gpio_get_level(kHome) == 0;
#endif
}

// Plays the pictures of the page that just fell, then waits for the next page. It always
// draws the picture that is due now, so if the screen cannot keep up it skips some.
void runScreen(void*) {
  for (;;) {
    ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
    for (int drawn = -1;;) {
      xSemaphoreTake(reelLock, portMAX_DELAY);
      const int due = glide.at(esp_timer_get_time());
      const bool last = due == glide.end();
      if (due != drawn) screen::draw(reel, due % reel.frames);
      xSemaphoreGive(reelLock);
      drawn = due;
      if (last) break;
      vTaskDelay(pdMS_TO_TICKS(2));
    }
  }
}

// Waits at most one picture (about 31 ms) for the screen. Sensor times are taken in the
// interrupt, so a wait here never upsets the page count.
void show(int from, int to, int64_t length) {
  xSemaphoreTake(reelLock, portMAX_DELAY);
  glide = riffle::Glide(from, to, esp_timer_get_time(), length);
  xSemaphoreGive(reelLock);
  xTaskNotifyGive(screenTask);
}
void show(int picture) { show(picture, picture, 0); }

// Slot -1 is the reel built in to the firmware.
bool loadReel(int slot) {
  store::Mapped m = store::builtIn();
  if (slot >= 0 && !store::map(slot, &m)) return false;
  riffle::Reel next;
  const char* why = next.open(m.data, m.size);
  if (!why && (next.width > screen::kWidth || next.height > screen::kHeight)) why = "too big";
  if (why) {
    ESP_LOGW(TAG, "slot %d: %s", slot, why);
    store::unmap(m);
    return false;
  }
  xSemaphoreTake(reelLock, portMAX_DELAY);
  reel = next;
  speaker::load(&reel);
  glide = {};
  xSemaphoreGive(reelLock);
  store::unmap(mapped);
  mapped = m;
  ESP_LOGI(TAG, "\"%s\", %u pictures", reel.title, reel.frames);
  return true;
}

void arrived(int slot) {
  const Event e = {Kind::NewReel, int8_t(slot), esp_timer_get_time()};
  xQueueSend(events, &e, portMAX_DELAY);
}
}  // namespace

extern "C" void app_main() {
  events = xQueueCreate(256, sizeof(Event));
  reelLock = xSemaphoreCreateMutex();
  store::begin();
  screen::begin();
  speaker::begin();
  upload::begin(arrived);

  const int slot = store::currentSlot();
  if (slot < 0 || !loadReel(slot)) ESP_ERROR_CHECK(loadReel(-1) ? ESP_OK : ESP_FAIL);
  xTaskCreatePinnedToCore(runScreen, "screen", 4096, nullptr, 5, &screenTask, 0);

  riffle::LeafCounter leaves(CONFIG_RIFFLE_LEAVES);
  riffle::PageClock clock(CONFIG_RIFFLE_LEAVES);
  clock.set(reel.frames, reel.ends, reel.whole);
  show(0);

  ESP_ERROR_CHECK(gpio_install_isr_service(0));
#if CONFIG_RIFFLE_EDGE_HIGH
  constexpr gpio_int_type_t kEdge = GPIO_INTR_POSEDGE;
#else
  constexpr gpio_int_type_t kEdge = GPIO_INTR_NEGEDGE;
#endif
  watch(static_cast<gpio_num_t>(CONFIG_RIFFLE_SENSE_A), kEdge, Kind::EdgeA);
  watch(static_cast<gpio_num_t>(CONFIG_RIFFLE_SENSE_B), kEdge, Kind::EdgeB);
  watch(kHome, GPIO_INTR_ANYEDGE, Kind::Home);
  watch(kButton, GPIO_INTR_NEGEDGE, Kind::Button);
  leaves.home(isHome(), esp_timer_get_time());

  int64_t lastPage = 0, lastPress = 0;
  for (Event e;;) {
    xQueueReceive(events, &e, portMAX_DELAY);
    bool moved = false;
    switch (e.kind) {
      case Kind::EdgeA:
        moved = leaves.edge(leaves.A, e.t);
        break;
      case Kind::EdgeB:
        moved = leaves.edge(leaves.B, e.t);
        break;
      case Kind::Home: {
        const bool home = isHome();
        moved = leaves.home(home, e.t);
        if (home && moved) {
          clock.move(leaves.finished());
          if (clock.rewind()) speaker::jump(0);
          else speaker::jump(clock.position());
          show(clock.position());
          moved = false;
        }
        break;
      }
      case Kind::Button:
        if (e.t - lastPress > 500000) upload::toggle();
        lastPress = esp_timer_get_time();
        break;
      case Kind::NewReel:
        if (loadReel(e.slot)) {
          clock.set(reel.frames, reel.ends, reel.whole);
          clock.move(leaves.count());
          speaker::jump(clock.position());
          show(clock.position());
        }
        break;
    }
    if (moved) {
      const int from = clock.position();
      clock.move(leaves.count());
      speaker::page(clock.position(), (e.t - lastPage) * 1e-6f);
      show(from, clock.position(), e.t - lastPage);
      lastPage = e.t;
      ESP_LOGD(TAG, "page %d", leaves.count());
    }
  }
}
