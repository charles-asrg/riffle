// Which picture is showing. Mirrors studio/js/clock.js, where the rules are explained.
#pragma once

namespace riffle {

class PageClock {
 public:
  void set(int frames, bool ends) {
    frames_ = frames;
    ends_ = ends;
    base_ = leaf_ = 0;
  }
  void move(int leaf) { leaf_ = leaf; }
  bool rewind() {
    const bool again = ends_ && position() >= frames_ - 1;
    base_ = again ? 0 : position();
    leaf_ = 0;
    return again;
  }
  int position() const {
    const int p = base_ + leaf_;
    return ends_ && p > frames_ - 1 ? frames_ - 1 : p;
  }
  int frame() const { return position() % frames_; }

 private:
  int frames_ = 1, base_ = 0, leaf_ = 0;
  bool ends_ = false;
};

}  // namespace riffle
