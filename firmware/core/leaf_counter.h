// Turns sensor edges into "how many pages have fallen".
//
// Two edge sensors, A above B, look at the free edge of the pages. A page that falls
// passes A then B; a page that is lifted passes B then A. One edge on each sensor,
// close together, is one page, and the order gives the direction.
//
// Counting alone drifts if a page is missed, so there is a third sensor: a magnet in the
// first page and a Hall switch under where it lands. When that page is up, every page is
// up, and the count goes back to a true zero.
//
// Getting ready for the next flick means lifting the whole book, which looks like flipping
// backwards very fast. finished() tells the two apart: a quick lift leaves the story where
// the flick ended, and turning pages back one at a time really does go back.
#pragma once
#include <cstdint>

namespace riffle {

class LeafCounter {
 public:
  enum Sensor : uint8_t { A, B };

  explicit LeafCounter(int leaves) : leaves_(leaves) {}

  // A page edge reached a sensor. `t` is in microseconds. True if the count changed.
  bool edge(Sensor s, int64_t t) {
    if (seen_[s] && t - last_[s] < kBounce) return false;
    seen_[s] = true;
    last_[s] = t;
    if (waiting_ && first_ != s && t - firstAt_ < kPair) {
      waiting_ = false;
      return step(s == B ? 1 : -1, t);
    }
    waiting_ = true;
    first_ = s;
    firstAt_ = t;
    return false;
  }

  // The Hall switch changed. `home` means every page is up. True if the count changed.
  bool home(bool home, int64_t t) {
    if (home == home_) return false;
    home_ = home;
    const int before = count_;
    if (home) {
      finished_ = !retreating_ ? count_ : t - retreatAt_ < kLift ? furthest_ : 0;
      retreating_ = false;
      count_ = 0;
      waiting_ = false;
    } else if (count_ == 0) {
      count_ = 1;  // the first page is down, even if the edge sensors missed it
    }
    return count_ != before;
  }

  bool isHome() const { return home_; }
  int count() const { return count_; }
  // After home(true): the page the last flick got to.
  int finished() const { return finished_; }

 private:
  static constexpr int64_t kBounce = 1500;  // the same edge, seen twice
  static constexpr int64_t kPair = 60000;   // slowest believable trip from A to B
  static constexpr int64_t kLift = 1000000;  // slower than this is turning pages back

  bool step(int d, int64_t t) {
    const int n = count_ + d;
    if (n < 0 || n > leaves_) return false;
    if (d < 0 && !retreating_) {
      retreatAt_ = t;
      furthest_ = count_;
    }
    retreating_ = d < 0;
    count_ = n;
    return true;
  }

  int leaves_, count_ = 0, furthest_ = 0, finished_ = 0;
  bool home_ = true, waiting_ = false, retreating_ = false;
  int64_t retreatAt_ = 0;
  Sensor first_ = A;
  int64_t firstAt_ = 0, last_[2] = {};
  bool seen_[2] = {};
};

}  // namespace riffle
