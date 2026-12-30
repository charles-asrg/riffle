# Firmware

For an ESP32-S3 with 8 MB of flash or more and an ST7789 screen. Built with ESP-IDF 5.5.
It compiles without warnings, but **it has not been run on a board yet**.

```sh
idf.py menuconfig     # Riffle: check the pins, above all the three sound pins
idf.py build flash monitor
```

It starts with a reel already inside (`main/first.riffle`). To change it, press the BOOT button,
join the Wi-Fi called `Riffle` (password `flipflip`; change it in menuconfig), open
`http://192.168.4.1` and pick a file from the studio. Press again to turn Wi-Fi off.

| | |
|---|---|
| `core/` | Page counting, picture choice, sound and the reel reader. No ESP code, so it is tested on a normal computer |
| `main/main.cpp` | Sensors in, picture and sound out |
| `main/screen.cpp`, `speaker.cpp` | The display and the I2S amplifier |
| `main/store.cpp` | Two flash slots. A new reel replaces the old one only after it has been checked |
| `main/upload.cpp` | The Wi-Fi network and upload page |

## First time on a board

1. No picture, or wrong colours: check `esp_lcd_panel_invert_color` and the RGB order in `screen.cpp`.
2. Upside down: turn on "Turn the picture upside down" in menuconfig.
3. No pages counted: watch the sensor pins with a meter, then try "Edge sensors go high".
4. Pages count backwards: swap A and B.
