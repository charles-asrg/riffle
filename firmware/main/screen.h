#pragma once
#include "reel.h"

namespace screen {
constexpr int kWidth = 320, kHeight = 240;
void begin();
// Draws a whole picture, centred. Returns once it has been handed to the display.
void draw(const riffle::Reel& reel, int frame);
}  // namespace screen
