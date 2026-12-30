# Riffle

A flipbook you hold in your hands, whose pages can become anything. Send it a new reel and the
same paper-feeling book plays a different animation, with a different sound. The sound follows
your thumb: flick faster and it plays faster, stop and it stops. Or give it a song, which plays at
its own speed while the pages turn and picks up where it left off.

![The book in the studio, part way through the whale reel](docs/book.png)

**New here? Start with [HANDOFF.md](HANDOFF.md).** The plan to get from here to a product you can
buy is in [docs/production.md](docs/production.md).

## What works today

| Part | State |
|---|---|
| **Studio** (`studio/`): flick the book on screen, draw pages, bring in video or photos, use your own song, save a reel | Works in the browser, tested |
| **Reel file** (`docs/format.md`): one small file holding pictures and sound | Written by the studio, read by the firmware, tested on both sides |
| **Firmware** (`firmware/`): counts real pages, shows the picture, plays the sound, takes new reels over Wi-Fi | Compiles for the ESP32-S3. **Not yet run on a board** |
| **The object** (`docs/hardware.md`): pages, sensors, case | Planned, with parts and prices. **Not yet built** |

## Try it

**On a phone or computer: https://charles-asrg.github.io/riffle/**. It updates after every push to `main`.

To run it yourself:

```sh
make studio     # then open http://localhost:8000
make test       # studio logic and firmware core, on a normal computer
```

`make test` needs Node 22 and a C++17 compiler. There is nothing to install. The browser test
needs Playwright: `node studio/test/e2e.js http://localhost:8000/ build`.

## How it fits together

```
 studio ── whale.riffle ──► book's Wi-Fi page ──► flash
                                                    │
 page falls ─► two edge sensors ─► LeafCounter ─► PageClock ─► screen: this picture
               and a magnet                          └───────► Scrub: this moment of sound
```

A link can open the studio on one of the built-in reels: `#whale`, `#wedding`, `#rocket`, `#runner`.

The book has 24 pages, but a reel can have up to 72 pictures, because the pages fall over one screen.
Each page plays its share as it lands, so one flick can show a whole story smoothly. A reel can also
carry on from flick to flick, one picture to a page.

`PageClock` and `Scrub` exist twice, in JavaScript and C++, so the book on screen behaves like the
book in your hand. If you change one, change the other: the tests compare them.
