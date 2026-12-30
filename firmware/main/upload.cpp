#include "upload.h"

#include <algorithm>
#include <cstring>
#include <string>

#include "esp_event.h"
#include "esp_http_server.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "sdkconfig.h"
#include "store.h"

extern const char pageStart[] asm("_binary_upload_html_start");
extern const char pageEnd[] asm("_binary_upload_html_end");

namespace {
upload::Arrived arrived;
httpd_handle_t server = nullptr;
static_assert(sizeof(CONFIG_RIFFLE_WIFI_PASSWORD) >= 9, "WPA2 needs a password of 8 characters or more");

esp_err_t getPage(httpd_req_t* req) {
  httpd_resp_set_type(req, "text/html; charset=utf-8");
  return httpd_resp_send(req, pageStart, pageEnd - pageStart);
}

esp_err_t refuse(httpd_req_t* req, const char* why) {
  const std::string msg = std::string("The book could not use that file: ") + why + ". The old reel is still there.";
  httpd_resp_set_status(req, "400 Bad Request");
  httpd_resp_set_hdr(req, "Connection", "close");
  httpd_resp_sendstr(req, msg.c_str());
  return ESP_FAIL;  // closes the connection, dropping anything unread
}

// The server handles one request at a time, so two uploads cannot mix.
esp_err_t postReel(httpd_req_t* req) {
  if (req->content_len > store::kSlotBytes) return refuse(req, "it is over 3 MB");
  if (!store::start(req->content_len)) return refuse(req, "it is not a reel");
  static uint8_t buf[4096];
  int stalls = 0;
  for (size_t left = req->content_len; left;) {
    const int n = httpd_req_recv(req, reinterpret_cast<char*>(buf), std::min(left, sizeof buf));
    if (n == HTTPD_SOCK_ERR_TIMEOUT && ++stalls < 4) continue;
    if (n <= 0) return ESP_FAIL;
    stalls = 0;
    if (!store::write(buf, n)) return refuse(req, "the memory could not be written");
    left -= n;
  }
  int slot;
  if (const char* why = store::finish(&slot)) return refuse(req, why);
  store::makeCurrent(slot);
  arrived(slot);
  return httpd_resp_sendstr(req, "Done. Give it a flick.");
}

void startServer() {
  httpd_config_t cfg = HTTPD_DEFAULT_CONFIG();
  cfg.stack_size = 6144;
  ESP_ERROR_CHECK(httpd_start(&server, &cfg));
  httpd_uri_t page = {};
  page.uri = "/";
  page.method = HTTP_GET;
  page.handler = getPage;
  httpd_uri_t reel = {};
  reel.uri = "/reel";
  reel.method = HTTP_POST;
  reel.handler = postReel;
  ESP_ERROR_CHECK(httpd_register_uri_handler(server, &page));
  ESP_ERROR_CHECK(httpd_register_uri_handler(server, &reel));
}
}  // namespace

void upload::begin(Arrived cb) {
  arrived = cb;
  ESP_ERROR_CHECK(esp_netif_init());
  ESP_ERROR_CHECK(esp_event_loop_create_default());
  esp_netif_create_default_wifi_ap();
  wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
  ESP_ERROR_CHECK(esp_wifi_init(&init));
  ESP_ERROR_CHECK(esp_wifi_set_storage(WIFI_STORAGE_RAM));
  ESP_ERROR_CHECK(esp_wifi_set_mode(WIFI_MODE_AP));
  wifi_config_t cfg = {};
  strlcpy(reinterpret_cast<char*>(cfg.ap.ssid), "Riffle", sizeof cfg.ap.ssid);
  strlcpy(reinterpret_cast<char*>(cfg.ap.password), CONFIG_RIFFLE_WIFI_PASSWORD, sizeof cfg.ap.password);
  cfg.ap.authmode = WIFI_AUTH_WPA2_PSK;
  cfg.ap.max_connection = 2;
  cfg.ap.channel = 6;
  ESP_ERROR_CHECK(esp_wifi_set_config(WIFI_IF_AP, &cfg));
}

void upload::toggle() {
  if (server) {
    httpd_stop(server);
    server = nullptr;
    ESP_ERROR_CHECK(esp_wifi_stop());
    ESP_LOGI("upload", "Wi-Fi off");
  } else {
    ESP_ERROR_CHECK(esp_wifi_start());
    startServer();
    ESP_LOGI("upload", "Wi-Fi on: join \"Riffle\", then open http://192.168.4.1");
  }
}
