idf_component_register(
  SRCS "main.cpp" "screen.cpp" "speaker.cpp" "store.cpp" "upload.cpp"
  EMBED_FILES "first.riffle" "upload.html"
  REQUIRES core driver esp_driver_gpio esp_driver_i2s esp_driver_spi esp_lcd esp_timer
           esp_partition nvs_flash esp_wifi esp_netif esp_event esp_http_server)
