#pragma once

// The book's own Wi-Fi network and a one-page site for sending it a reel.
namespace upload {
using Arrived = void (*)(int slot);
void begin(Arrived arrived);
void toggle();
}  // namespace upload
