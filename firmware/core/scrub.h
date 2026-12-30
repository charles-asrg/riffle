// Sound that is driven by the pages. Mirrors studio/js/scrub.js, where it is explained.
// Not thread-safe: call page() and render() under one lock.
#pragma once
#include <algorithm>
#include <cmath>

#include "reel.h"

namespace riffle {

class Scrub {
 public:
  void load(const Reel* reel) {
    reel_ = reel;
    perPage_ = double(reel->track.samples) / reel->frames;
    for (auto& v : voices_) v = {};
    jump(0);
  }

  void jump(int position) {
    head_ = target_ = position * perPage_;
    speed_ = 0;
    gain_ = 0;
  }

  void page(int position, float seconds) {
    const double t = std::min(0.35, std::max(1.0 / 60, double(seconds)));
    target_ = position * perPage_;
    speed_ = std::max(-4.0, std::min(4.0, (target_ - head_) / (t * reel_->rate)));
    reel_->cuesAt(position % reel_->frames, [this](Pcm c) {
      Voice* pick = voices_;  // a free voice, or else the one that has played longest
      for (auto& v : voices_) {
        if (!v.pcm.data) { pick = &v; break; }
        if (v.at > pick->at) pick = &v;
      }
      if (c.samples) *pick = {c, 0};
    });
  }

  void render(int16_t* out, int count) {
    const Pcm& tr = reel_->track;
    const float fade = 1 / (0.008f * reel_->rate);
    for (int i = 0; i < count; i++) {
      float s = 0;
      if (tr.samples) {
        const bool moving = speed_ != 0;
        gain_ = moving ? std::min(1.f, gain_ + fade) : std::max(0.f, gain_ - fade);
        if (gain_ > 0) {
          double h = std::fmod(head_, double(tr.samples));
          if (h < 0) h += tr.samples;
          uint32_t k = uint32_t(h);
          if (k >= tr.samples) k = 0;
          const float f = float(h - k);
          s = (tr.data[k] * (1 - f) + tr.data[k + 1 == tr.samples ? 0 : k + 1] * f) * gain_;
        }
        if (moving) {
          head_ += speed_;
          if (speed_ > 0 ? head_ >= target_ : head_ <= target_) {
            head_ = target_;
            speed_ = 0;
          }
        }
      }
      for (auto& v : voices_)
        if (v.pcm.data) {
          s += v.pcm.data[v.at++];
          if (v.at >= v.pcm.samples) v = {};
        }
      out[i] = int16_t(std::lround(std::max(-32768.f, std::min(32767.f, s))));
    }
  }

  bool silent() const {
    return speed_ == 0 && gain_ <= 0 &&
           std::none_of(voices_, voices_ + kVoices, [](const Voice& v) { return v.pcm.data; });
  }

 private:
  static constexpr int kVoices = 4;
  struct Voice {
    Pcm pcm;
    uint32_t at = 0;
  };
  const Reel* reel_ = nullptr;
  double perPage_ = 0, head_ = 0, target_ = 0, speed_ = 0;
  float gain_ = 0;
  Voice voices_[kVoices];
};

}  // namespace riffle
