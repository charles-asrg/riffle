#pragma once
#include "reel.h"

// Plays a riffle::Scrub on its own task. Safe to call from any task.
namespace speaker {
void begin();
void load(const riffle::Reel* reel);  // the previous reel is no longer used once this returns
void page(int position, float seconds);
void jump(int position);
}  // namespace speaker
