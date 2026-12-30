# Riffle

A handheld flipbook whose pictures and sound can be changed. A web studio makes "reels", and an
ESP32-S3 book plays them. New here? Read `HANDOFF.md`, then `docs/production.md` for the current gate.

## Commands

```sh
make test      # studio logic and firmware core. Node 22 and a C++17 compiler, nothing to install
make studio    # serves the studio on http://localhost:8000
node studio/test/e2e.js http://localhost:8000/ build [clip.webm]   # needs Playwright; run make test first
build/test_core --check build/*.riffle                             # would the book accept these files?
docker run --rm -v "$PWD:/r" -w /r/firmware espressif/idf:v5.5 idf.py build   # device build
```

Before a pull request, run `make test`, plus the browser test if `studio/` changed and the device
build if `firmware/` changed. The browser test skips video import unless you give it a clip about 3
seconds long.

## Where things are

- `studio/`: plain HTML, CSS and ES modules. No framework, no build step, no dependencies. Keep it so.
  `app.js` is the page; `book.js` draws; `samples.js` holds the built-in reels; `sounds.js` makes sounds.
- `firmware/core/`: no ESP code, so it can be tested on a computer. Put logic here, not in `main/`.
- `docs/format.md`: the reel file. `docs/hardware.md`: parts, sensors, pins.

## Rules

- **Pages are not pictures.** The book has 24 pages (`LEAVES`); a reel has 2 to 72 pictures. `Glide` plays
  the pictures between pages. In `app.js`, `reel.pages` holds pictures, for historical reasons.
- **Test with a finger, not only the button.** `e2e.js` has a swipe test because the button hid a real bug.
- **Twins.** `clock.js` and `page_clock.h`, `scrub.js` and `scrub.h`, `reel.js` and `reel.cpp` must
  behave the same. Change both sides and both tests, and update `docs/format.md` if the file changes.
- **Old reels must still open.** People have saved some. Add header flags; do not move fields.
- **The reader takes untrusted files.** Keep every bounds check in `reel.cpp`, and keep the fuzz test.
- **`main` is live.** A push deploys to https://charles-asrg.github.io/riffle/. Work on a branch and
  open a pull request unless you are told otherwise.
- **The repo is public.** No personal names, customer media, private quotes or secrets.
- **Nothing is uploaded.** People's videos and songs stay in their browser. Do not add analytics, a
  server or outside scripts without being asked to.
- Everything built in must be ours or out of copyright, music above all.

## Say what is true

The firmware compiles but **has never run on a board**, and no book has been built. The three sound
pins are unconfirmed. Do not describe any of these as working until someone has seen it, then update
`README.md`, `HANDOFF.md` and the results table in `docs/production.md` together. Mark estimates as
estimates and link the source of any price or rule.

Many readers here are not engineers. Explain changes in plain words.
