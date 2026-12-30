#include "screen.h"

#include <algorithm>
#include <cstring>

#include "driver/gpio.h"
#include "driver/spi_master.h"
#include "esp_heap_caps.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_vendor.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "sdkconfig.h"

namespace {
constexpr int kRows = 24;  // rows sent at a time
esp_lcd_panel_handle_t panel;
uint16_t* band[2];
SemaphoreHandle_t bandsFree;

bool IRAM_ATTR sent(esp_lcd_panel_io_handle_t, esp_lcd_panel_io_event_data_t*, void*) {
  BaseType_t woke = pdFALSE;
  xSemaphoreGiveFromISR(bandsFree, &woke);
  return woke == pdTRUE;
}
}  // namespace

void screen::begin() {
  constexpr size_t bytes = kWidth * kRows * 2;
  bandsFree = xSemaphoreCreateCounting(2, 2);
  for (auto& b : band) {
    b = static_cast<uint16_t*>(heap_caps_malloc(bytes, MALLOC_CAP_DMA));
    assert(b);
  }

  spi_bus_config_t bus = {};
  bus.mosi_io_num = CONFIG_RIFFLE_LCD_MOSI;
  bus.sclk_io_num = CONFIG_RIFFLE_LCD_SCLK;
  bus.miso_io_num = bus.quadwp_io_num = bus.quadhd_io_num = -1;
  bus.max_transfer_sz = bytes;
  ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO));

  esp_lcd_panel_io_spi_config_t io = {};
  io.cs_gpio_num = static_cast<decltype(io.cs_gpio_num)>(CONFIG_RIFFLE_LCD_CS);
  io.dc_gpio_num = static_cast<decltype(io.dc_gpio_num)>(CONFIG_RIFFLE_LCD_DC);
  io.pclk_hz = CONFIG_RIFFLE_LCD_MHZ * 1000000;
  io.trans_queue_depth = 4;
  io.lcd_cmd_bits = io.lcd_param_bits = 8;
  io.on_color_trans_done = sent;
  esp_lcd_panel_io_handle_t handle;
  ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi(SPI2_HOST, &io, &handle));

  esp_lcd_panel_dev_config_t dev = {};
  dev.reset_gpio_num = static_cast<decltype(dev.reset_gpio_num)>(CONFIG_RIFFLE_LCD_RST);
  dev.rgb_ele_order = LCD_RGB_ELEMENT_ORDER_RGB;
  dev.bits_per_pixel = 16;
  ESP_ERROR_CHECK(esp_lcd_new_panel_st7789(handle, &dev, &panel));
  ESP_ERROR_CHECK(esp_lcd_panel_reset(panel));
  ESP_ERROR_CHECK(esp_lcd_panel_init(panel));
  ESP_ERROR_CHECK(esp_lcd_panel_invert_color(panel, true));  // usual for ST7789 IPS panels
  ESP_ERROR_CHECK(esp_lcd_panel_swap_xy(panel, true));       // landscape
#if CONFIG_RIFFLE_LCD_FLIP
  ESP_ERROR_CHECK(esp_lcd_panel_mirror(panel, false, true));
#else
  ESP_ERROR_CHECK(esp_lcd_panel_mirror(panel, true, false));
#endif
  ESP_ERROR_CHECK(esp_lcd_panel_disp_on_off(panel, true));

  gpio_config_t bl = {};
  bl.pin_bit_mask = 1ull << CONFIG_RIFFLE_LCD_BL;
  bl.mode = GPIO_MODE_OUTPUT;
  ESP_ERROR_CHECK(gpio_config(&bl));
  gpio_set_level(static_cast<gpio_num_t>(CONFIG_RIFFLE_LCD_BL), 1);
}

void screen::draw(const riffle::Reel& reel, int frame) {
  const int left = (kWidth - reel.width) / 2, top = (kHeight - reel.height) / 2;
  static int next = 0;
  for (int y0 = 0; y0 < kHeight; y0 += kRows) {
    const int rows = std::min(kRows, kHeight - y0);
    xSemaphoreTake(bandsFree, portMAX_DELAY);
    uint16_t* px = band[next];
    next ^= 1;
    memset(px, 0, kWidth * rows * 2);
    for (int i = 0; i < rows; i++) {
      const int y = y0 + i - top;
      if (y >= 0 && y < reel.height) reel.row(frame, y, 0, reel.width, px + i * kWidth + left);
    }
    // The panel wants the high byte first.
    for (int i = 0; i < kWidth * rows; i++) px[i] = __builtin_bswap16(px[i]);
    ESP_ERROR_CHECK(esp_lcd_panel_draw_bitmap(panel, 0, y0, kWidth, y0 + rows, px));
  }
}
