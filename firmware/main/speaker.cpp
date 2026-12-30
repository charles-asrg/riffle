#include "speaker.h"

#include "driver/i2s_std.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"
#include "scrub.h"
#include "sdkconfig.h"

namespace {
constexpr int kBlock = 128;  // 8 ms at 16 kHz
i2s_chan_handle_t tx;
SemaphoreHandle_t lock;
riffle::Scrub scrub;
bool loaded = false;
uint32_t wantRate = 16000;

struct Guard {
  Guard() { xSemaphoreTake(lock, portMAX_DELAY); }
  ~Guard() { xSemaphoreGive(lock); }
};

void run(void*) {
  uint32_t rate = 16000;
  int16_t mono[kBlock], stereo[kBlock * 2];
  for (;;) {
    uint32_t want;
    {
      Guard g;
      want = wantRate;
      if (loaded) scrub.render(mono, kBlock);
      else std::fill(mono, mono + kBlock, 0);
    }
    if (want != rate) {
      i2s_std_clk_config_t clk = I2S_STD_CLK_DEFAULT_CONFIG(want);
      ESP_ERROR_CHECK(i2s_channel_disable(tx));
      ESP_ERROR_CHECK(i2s_channel_reconfig_std_clock(tx, &clk));
      ESP_ERROR_CHECK(i2s_channel_enable(tx));
      rate = want;
    }
    for (int i = 0; i < kBlock; i++)
      stereo[i * 2] = stereo[i * 2 + 1] = int16_t(mono[i] * CONFIG_RIFFLE_VOLUME / 100);
    size_t done;
    i2s_channel_write(tx, stereo, sizeof stereo, &done, portMAX_DELAY);
  }
}
}  // namespace

void speaker::begin() {
  lock = xSemaphoreCreateMutex();
  i2s_chan_config_t chan = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_AUTO, I2S_ROLE_MASTER);
  chan.dma_desc_num = 3;  // short, so sound lands with the page
  chan.dma_frame_num = kBlock;
  chan.auto_clear = true;
  ESP_ERROR_CHECK(i2s_new_channel(&chan, &tx, nullptr));
  i2s_std_config_t std = {};
  std.clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(16000);
  std.slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO);
  std.gpio_cfg.mclk = I2S_GPIO_UNUSED;
  std.gpio_cfg.din = I2S_GPIO_UNUSED;
  std.gpio_cfg.bclk = static_cast<gpio_num_t>(CONFIG_RIFFLE_I2S_BCK);
  std.gpio_cfg.ws = static_cast<gpio_num_t>(CONFIG_RIFFLE_I2S_WS);
  std.gpio_cfg.dout = static_cast<gpio_num_t>(CONFIG_RIFFLE_I2S_DOUT);
  ESP_ERROR_CHECK(i2s_channel_init_std_mode(tx, &std));
  ESP_ERROR_CHECK(i2s_channel_enable(tx));
  xTaskCreatePinnedToCore(run, "speaker", 6144, nullptr, 10, nullptr, 1);
}

void speaker::load(const riffle::Reel* reel) {
  Guard g;
  scrub.load(reel);
  wantRate = reel->rate;
  loaded = true;
}
void speaker::page(int position, float seconds) {
  Guard g;
  if (loaded) scrub.page(position, seconds);
}
void speaker::jump(int position) {
  Guard g;
  if (loaded) scrub.jump(position);
}
