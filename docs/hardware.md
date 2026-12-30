# Building the book

Prices were looked up in December 2026 and leave out shipping. Check them before ordering.

## The choice that shapes everything

**True pages.** Every page is its own bendable e-paper sheet. E-paper keeps its picture with no
power, so the pages do not need to be fast. They change once, before you flick, and then your
thumb does the animating. This is the real idea.

**Window pages.** Real pages with the middle cut out, falling one by one over a single colour
screen. Your thumb feels a flipbook, and the screen changes picture each time a page lands. It is
a stand-in, but it is cheap, in colour, and can be built now.

| | Window pages | True pages |
|---|---|---|
| Display cost, 24 pages | [$26 board](https://www.waveshare.com/esp32-s3-touch-lcd-2.8.htm), one screen | about $335 in panels ([24 at $13.96](https://www.seeedstudio.com/2-9-Flexible-Monochrome-ePaper-Display-with-296x128-Pixels-p-5780.html)) |
| Thickness of the pages | whatever card you choose | about 8 mm bare ([0.34 mm each](https://www.good-display.com/product/209.html)) |
| Picture | 320 × 240, colour | 296 × 128, black and white |
| Pictures in one flick | up to 72 today: each page can play several | 24: one to a page, whatever the reel |
| Changing the reel | instant | [0.3 s partial, 3 s full](https://www.good-display.com/product/209.html) for each panel |
| Hardest part | sensing each page | 24 ribbon cables that bend at the spine on every flick |

**The pages do not limit the animation, as long as there is one screen.** With window pages, a
falling page is a trigger, not a picture. Three pictures to a page makes a 24-page book as smooth as
a 72-page one and no thicker. It also means the book could have *fewer* pages. Try 12 and 16 at gate 1.
With true pages this trick is gone, and reels have to be designed for 24 pictures.

What does limit it: a flick lasts about two seconds, and the 3 MB reel space holds 72 colour
pictures. The board has a memory card slot, which could hold minutes, but the firmware does not use it yet.

**Build window pages first.** The big unknown is whether people enjoy flicking a book that can
change. That costs under $100 to find out. The studio, reel file, page counting and sound all
carry over to true pages.

## Prototype 1: window pages

| Part | Notes | About |
|---|---|---|
| Waveshare ESP32-S3-Touch-LCD-2.8 | screen, processor, speaker amplifier, battery charger | $26 |
| Battery | small lithium cell that fits the board's connector. Not included with the board | $8 * |
| 2 reflective infrared sensors | QRE1113 or similar, each through a Schmitt-trigger buffer so the signal is a clean edge | $6 * |
| Hall switch and a thin magnet | a 3.3 V type | $3 * |
| 24 pages | 0.3 mm polypropylene, white edges, windows cut by laser or craft knife | $10 * |
| Case and binding | 3D printed, with a clamp at the spine | $10 * |

\* Our estimates, not quotes.

### How it senses a page

- The two infrared sensors sit one above the other beside the free edge of the pages. A falling
  page passes the top one (A) and then the bottom one (B). A lifted page passes them the other
  way round.
- The magnet is in the first page to fall, with the Hall switch under where it lands. When it is
  gone, every page is up, and the count returns to zero. Any miscount lasts one flick at most.

### Wiring

| Signal | Default pin | How sure |
|---|---|---|
| Screen | MOSI 45, SCLK 40, CS 42, DC 41, RST 39, light 5 | Two published pinouts agree |
| Edge sensors A and B | 15 and 18 | Listed by Waveshare as spare on the header |
| Hall switch | 44 | The serial RX pin, unused here. Check that it is on your header |
| Sound | BCK 48, LRCK 38, DATA 47 | **Not confirmed. Check the [schematic](https://files.waveshare.com/wiki/ESP32-S3-LCD-2.8/ESP32-S3-Touch-LCD-2.8.pdf) before powering on** |

All of them can be changed in `idf.py menuconfig`, under Riffle. The 2.8B and 2.8C boards are
different and will not work with these pins.

## Order of work

1. **Sense real pages.** Clamp 24 pages, add the sensors, and flick. It passes if 50 normal flicks
   give the right count at least 48 times. This is the riskiest part, so do it before the case.
2. **Put it over the screen** and hand it to ten people. Do they flick it again without being asked?
3. **Make four true pages.** Four e-paper panels on one spine, flicked 1,000 times. Watch the
   ribbon cables.
4. **Only then** price a 24-page book with a display maker. At $14 a panel it cannot be a toy. The
   cost per page has to fall a long way, or the book needs fewer pages or a higher price.

## Earlier patents to read

A quick search found these. It was not a legal search. Talk to a patent attorney before selling
anything.

- [US6525706, Electronic picture book](https://patents.google.com/patent/US6525706B1/en): a book with
  real pages that senses the open page and plays a matching animation and sound. The closest one.
  Google Patents lists it as **expired**, for unpaid fees in 2011. Confirm that with the patent office.
- [US6943773, Page flicking mechanism](https://patents.google.com/patent/US6943773): bending part
  of a device to flick through pages on a screen. We could not confirm whether it is still in force.
