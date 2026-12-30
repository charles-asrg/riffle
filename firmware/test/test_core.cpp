// Runs on a normal computer. `make test` passes in a reel written by the studio's encoder.
#include <cstdio>
#include <cstring>
#include <fstream>
#include <iterator>
#include <sstream>
#include <string>
#include <vector>

#include "leaf_counter.h"
#include "page_clock.h"
#include "reel.h"
#include "scrub.h"

using namespace riffle;
static int failed = 0, checked = 0;
#define CHECK(x) (checked++, (x) ? 0 : (failed++, printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #x)))

static void reseal(std::vector<uint8_t>& f) {
  memset(&f[44], 0, 4);
  const uint32_t c = crc32(f.data(), f.size());
  memcpy(&f[44], &c, 4);
}

static void testReel(std::vector<uint8_t> file) {
  Reel r;
  const char* err = r.open(file.data(), file.size());
  CHECK(err == nullptr);
  if (err) { printf("  %s\n", err); return; }
  // These values are set in studio/test/write_fixture.mjs.
  CHECK(r.width == 10 && r.height == 6 && r.frames == 3 && r.bits == 4 && r.ends);
  CHECK(!strcmp(r.title, "Fixture é"));
  CHECK(r.track.samples == 3000 && r.track.data[7] == 7 && r.track.data[2999] == 2999);
  bool pixels = true;
  for (int f = 0; f < 3; f++)
    for (int y = 0; y < 6; y++) {
      uint16_t row[10];
      r.row(f, y, 0, 10, row);
      for (int x = 0; x < 10; x++) pixels &= row[x] == 1000 + (x + y * 3 + f * 5) % 16;
    }
  CHECK(pixels);
  uint16_t part[3];
  r.row(1, 2, 3, 3, part);
  CHECK(part[0] == 1000 + (3 + 6 + 5) % 16);
  int cued = 0;
  r.cuesAt(2, [&](Pcm c) { cued++; CHECK(c.samples == 5 && c.data[4] == -500); });
  CHECK(cued == 1);

  // Damage anywhere is caught, and so is a bad file with a good checksum.
  for (size_t at : {5ul, 44ul, 60ul, 200ul, file.size() - 1}) {
    auto bad = file;
    bad[at] ^= 1;
    CHECK(r.open(bad.data(), bad.size()) != nullptr);
  }
  CHECK(r.open(file.data(), 50) != nullptr);
  CHECK(r.open(file.data(), file.size() - 4) != nullptr);
  auto patched = [&](size_t at, uint32_t v) {
    auto bad = file;
    memcpy(&bad[at], &v, 4);
    reseal(bad);
    return r.open(bad.data(), bad.size());
  };
  CHECK(patched(12, 0xfffffff0) != nullptr);  // pictures past the end
  CHECK(patched(20, 0x80000001) != nullptr);  // length that would wrap in 32 bits
  CHECK(patched(16, 130) != nullptr);         // misaligned
  CHECK(patched(28, uint32_t(file.size())) != nullptr);
  CHECK(patched(24, 0) != nullptr);

  // Any header field set to anything must be refused or safe to read.
  // Built with the address sanitizer, so a stray read fails the run.
  uint32_t seed = 1;
  auto rnd = [&] { return seed = seed * 1664525 + 1013904223; };
  for (int i = 0; i < 20000; i++) {
    auto bad = file;
    for (int k = 0; k < 2; k++) bad[4 + (rnd() >> 8) % 124] = uint8_t(rnd() >> 16);
    reseal(bad);
    if (r.open(bad.data(), bad.size())) continue;
    std::vector<uint16_t> row(r.width);
    r.row(r.frames - 1, r.height - 1, 0, r.width, row.data());
    Scrub s;
    s.load(&r);
    int16_t out[64];
    s.page(r.frames - 1, .01f);
    s.render(out, 64);
  }
}

static void testClock(const std::string& path) {
  std::ifstream in(path);
  CHECK(in.good());
  PageClock c(24);
  for (std::string line; std::getline(in, line);) {
    std::istringstream s(line);
    std::string op;
    int a = 0, b = 0, d = 0;
    if (!(s >> op) || op[0] == '#') continue;
    s >> a >> b >> d;
    if (op == "set") { c.set(a, b, d); continue; }
    if (op == "glide") {
      int want = -1;
      s >> want;
      CHECK(Glide(a, b, 5000000, 200000).at(5000000 + d * 2000) == want);
      continue;
    }
    if (op == "move") c.move(a);
    if (op == "rewind") CHECK(c.rewind() == bool(a));
    CHECK(c.position() == b && c.frame() == d);
  }
}

static void testLeaves() {
  LeafCounter l(24);
  int64_t t = 1000000;
  auto fall = [&](int gap) { t += gap; l.edge(l.A, t); return l.edge(l.B, t + 3000); };
  auto lift = [&](int gap) { t += gap; l.edge(l.B, t); return l.edge(l.A, t + 3000); };
  CHECK(fall(40000));
  l.home(false, t);
  CHECK(l.count() == 1);
  for (int i = 0; i < 9; i++) fall(20000);  // 50 pages a second
  CHECK(l.count() == 10);
  lift(300000);
  CHECK(l.count() == 9);
  // Chatter on one edge is still one page.
  t += 100000;
  l.edge(l.A, t); l.edge(l.A, t + 400); l.edge(l.B, t + 3000); l.edge(l.B, t + 3300);
  CHECK(l.count() == 10);
  // One missed sensor loses one page, not the direction of the ones after it.
  t += 100000;
  l.edge(l.A, t);
  fall(100000);
  CHECK(l.count() == 11);
  for (int i = 0; i < 40; i++) fall(40000);
  CHECK(l.count() == 24);
  // Lifting the whole book smears the edges together. Home still gives a true zero, and
  // the story carries on from where the flick ended.
  for (int i = 0; i < 6; i++) lift(8000);
  CHECK(l.home(true, t + 20000) && l.count() == 0 && l.isHome());
  CHECK(l.finished() == 24);
  CHECK(!l.home(true, t));
  CHECK(l.home(false, t) && l.count() == 1);  // first page seen by the magnet alone
  // Turning pages back one at a time does go back.
  fall(100000); fall(100000); fall(100000);
  CHECK(l.count() == 4);
  for (int i = 0; i < 4; i++) lift(500000);
  l.home(true, t + 5000);
  CHECK(l.finished() == 0);
}

static void testScrub(const std::vector<uint8_t>& file) {
  Reel r;
  if (r.open(file.data(), file.size())) return;
  Scrub s;
  s.load(&r);
  int16_t out[16000];
  s.render(out, 100);
  CHECK(s.silent() && out[99] == 0);
  // 1000 samples to a page. In 1/16 s at 16 kHz that is exactly natural speed.
  s.page(1, 1.f / 16);
  s.render(out, 900);
  CHECK(out[500] == 500 && out[899] == 899);
  s.render(out, 400);
  CHECK(s.silent());  // arrived, and stopped
  // Twice as fast is an octave up.
  s.load(&r);
  s.page(1, 1.f / 32);
  s.render(out, 400);
  CHECK(out[300] == 600);
  // Backwards runs the track backwards.
  s.jump(2);
  s.page(1, 1.f / 16);
  s.render(out, 600);
  CHECK(out[500] == 1500);
  // A cue plays through at its own speed.
  s.jump(1);
  s.page(2, .1f);
  s.jump(2);
  s.render(out, 8);
  CHECK(out[0] == -100 && out[4] == -500 && out[5] == 0);

  // A page that carries several pictures sets off the cues of all of them.
  s.load(&r);
  s.page(2 + 3, .1f);  // from picture 0, past the cues on 2 and 3 (which is 0 again)
  s.jump(5);
  s.render(out, 8);
  CHECK(out[0] == -100 * 2 + 1 && out[4] == -500 * 2);

  // A song keeps its own speed however fast the pages go, and carries on after a stop.
  auto asSong = file;
  asSong[9] |= 2;
  reseal(asSong);
  CHECK(r.open(asSong.data(), asSong.size()) == nullptr && r.song);
  for (float gap : {.01f, .3f}) {
    s.load(&r);
    s.page(1, gap);
    s.render(out, 1000);
    CHECK(out[500] == 500 && out[999] == 999);
  }
  s.jump(0);  // lifting the pages back does not disturb it
  s.render(out, 100);
  CHECK(out[50] == 1050);
  s.render(out, 16000);
  CHECK(s.silent() && out[15999] == 0);
  s.page(2, .1f);
  s.render(out, 400);
  CHECK(out[399] != 399 && out[300] == out[299] + 1);
}

static std::vector<uint8_t> readFile(const char* path) {
  std::ifstream in(path, std::ios::binary);
  return {std::istreambuf_iterator<char>(in), {}};
}

// test_core --check a.riffle b.riffle ...  says whether the book would accept each file.
static int check(int n, char** paths) {
  for (int i = 0; i < n; i++) {
    const auto f = readFile(paths[i]);
    Reel r;
    const char* why = r.open(f.data(), f.size());
    printf("%s: %s", paths[i], why ? why : "good");
    if (!why)
      printf(", \"%s\", %d pages, %dx%d, %d-bit, %.1f s %s, %d cues", r.title, r.frames, r.width, r.height,
             r.bits, double(r.track.samples) / r.rate, r.song ? "song" : "track", r.cueCount);
    puts("");
    failed += why != nullptr;
  }
  return failed != 0;
}

int main(int argc, char** argv) {
  if (argc > 2 && !strcmp(argv[1], "--check")) return check(argc - 2, argv + 2);
  if (argc < 3) return puts("usage: test_core fixture.riffle clock_trace.txt"), 2;
  const auto file = readFile(argv[1]);
  testReel(file);
  testClock(argv[2]);
  testLeaves();
  testScrub(file);
  printf("%d checks, %d failed\n", checked, failed);
  return failed != 0;
}
