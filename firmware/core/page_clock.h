// Which picture is showing. Mirrors studio/js/clock.js, where the rules are explained.
#pragma once
#include <algorithm>
#include <cstdint>

namespace riffle {

class PageClock {
 public:
  explicit PageClock(int leaves) : leaves_(leaves) {}
  void set(int frames, bool ends, bool whole) {
    frames_ = frames;
    ends_ = ends;
    whole_ = whole;
    base_ = leaf_ = 0;
  }
  void move(int leaf) { leaf_ = leaf; }
  bool rewind() {
    const bool again = whole_ ? ends_ || leaf_ < leaves_ : ends_ && position() >= frames_ - 1;
    base_ = again ? 0 : position();
    leaf_ = 0;
    return again;
  }
  int position() const {
    const int p = base_ + (whole_ ? leaf_ * frames_ / leaves_ : leaf_);
    return ends_ ? std::min(p, frames_ - 1) : p;
  }
  int frame() const { return position() % frames_; }

 private:
  int leaves_, frames_ = 1, base_ = 0, leaf_ = 0;
  bool ends_ = false, whole_ = false;
};

// The pictures one page plays as it lands. Times are in microseconds.
class Glide {
 public:
  Glide() = default;
  Glide(int from, int to, int64_t start, int64_t length)
      : from_(from), to_(to), start_(start), length_(std::clamp<int64_t>(length, 40000, 300000)) {}
  int at(int64_t now) const {
    const int64_t n = to_ - from_;
    if (n <= 1) return to_;
    return int(from_ + 1 + std::clamp<int64_t>((now - start_) * n / length_, 0, n - 1));
  }
  int end() const { return to_; }

 private:
  int from_ = 0, to_ = 0;
  int64_t start_ = 0, length_ = 40000;
};

}  // namespace riffle
