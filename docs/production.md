# Path to production

Six gates between today and selling books. Each one answers a question. Do not spend the next
stage's money until the answer is yes, and write down what happened either way.

**We are at gate 0.** The studio is live. Nothing physical has been built, and the firmware has
never run on a board.

| Gate | The question | Passes when | Rough cost |
|---|---|---|---|
| **0. Want it** | Do people care, before there is an object? | 7 of 10 testers make a second reel without being asked, and 3 ask to buy one | $0 |
| **1. Count pages** | Can cheap sensors follow a real flick? | The count is right on 48 of 50 flicks | about $65 in parts |
| **2. Hold it** | Is the real thing a joy? | 7 of 10 people flick it again unprompted, and keep it in their hands | about $65 a book. Make one, then five |
| **3. Live with it** | Does it survive real homes? | 5 loaned books, 30 days, no repairs, and people still pick it up in week four | the five from gate 2 |
| **4. Make it properly** | Can it be built, legally sold, and earn money? | Passes the checks below, and costs a third of its price or less to make and deliver | thousands: get quotes |
| **5. First batch** | Can strangers buy it and be happy? | 100 sold, under 5% returned | depends on gate 4 |

Pass marks are our judgement, set before the results so we cannot talk ourselves into it later.

## What to sell first

**Recommendation: a wedding and family keepsake for adults, sold as a finished gift.**

- **There is a price gap.** Printed flipbooks made from your own video sell for
  [about $35](https://www.videotoflip.com/order). Wedding video books with a screen are listed at
  around [$140 to $190](https://www.etsy.com/market/motion_video_wedding_book). Neither can be
  flicked *and* changed.
- **It keeps us out of toy rules.** A product meant mainly for children of 12 or under needs
  [outside lab testing and a certificate](https://www.cpsc.gov/Business--Manufacturing/Business-Education/Childrens-Products).
  How it is described, packaged and advertised counts, so choose the audience before the wording.
- **The buyer already has the video and the song.** The studio does the rest.

What would change our mind: gate 0 testers light up at something else, such as kids' drawings,
pets or sport.

### The sum that has to work

Our rule of thumb: parts, assembly, packing and delivery come to a third of the price or less.

| Price | Most it can cost us | Window pages (about $63 in one-off parts today) | True pages (about $335 in displays alone) |
|---:|---:|---|---|
| $99 | $33 | Needs parts to halve | No |
| $149 | $50 | Close. Volume prices should help | No |
| $199 | $66 | Parts fit, but labour and shipping do not yet | No |

So version 1 is window pages. True e-paper pages stay the long-term idea until the price of a
flexible panel falls a long way.

## Gate 4 checklist: before anyone pays

This is a map for asking good questions, not legal advice.

- [ ] **Radio and interference (US).** Build on a certified module such as the ESP32-S3-WROOM-1,
  not a dev board. The module's approval covers its radio, but the finished book still needs its
  own emissions test (FCC Part 15B). Published estimates run from
  [$1,900](https://esp32.com/viewtopic.php?p=74911) to about
  [$8,000](https://markready.pages.dev/guides/fcc-certification-cost). These are a forum post and a
  small guide site, so get two lab quotes.
- [ ] **No selling before that test.** US rules
  [generally bar selling a radio device before it is authorised](https://www.ecfr.gov/current/title-47/chapter-I/subchapter-A/part-2/subpart-I/section-2.803),
  with narrow exceptions. Ask a lab or lawyer before taking preorders or deposits. That is why
  gate 3 lends books and does not sell them.
- [ ] **Battery.** Buy cells that come with a UN 38.3
  [test summary](https://www.phmsa.dot.gov/training/hazmat/new-un-requirement-test-summaries), and
  check the carrier's rules for shipping devices with batteries inside.
- [ ] **Small magnet.** It must not be able to come loose. Ask the test lab which rules apply.
- [ ] **Music.** People loading their own song is different from us loading one for them. Wedding
  music licences often
  [do not cover other uses](https://uppbeat.io/blog/royalty-free-and-copyright-free-music/music-licensing-for-wedding-videos-what-videographers-need-to-check).
  Sell presets with music that is ours or out of copyright, and get advice before offering to
  load customers' songs.
- [ ] **Patents.** See [hardware.md](hardware.md#earlier-patents-to-read). For protecting our own idea: the US
  [allows a year](https://www.uspto.gov/web/offices/pac/mpep/s2153.html) from an inventor's own
  disclosure. This repo and site went public on **29 December 2026**, so treat **29 December 2027**
  as the last possible date and talk to an attorney well before it. Many other countries allow no
  such year. Filing a provisional application is listed at
  [$65 to $325](https://feeguides.com/service-cost/provisional-patent-cost/) in fees, before attorney costs.
- [ ] **Name.** "Riffle" is a working name. Nobody has searched trademarks.
- [ ] **Wear.** 10,000 flicks on one book, which is ten a day for nearly three years. Then drops,
  a hot car and a full charge cycle.
- [ ] **Selling outside the US.** Different rules. Leave until after the first batch.

## Software before a stranger owns one

In this order. The first four matter as soon as a book leaves our hands.

1. **Run the firmware on a board.** Confirm the pins, colours and sound.
2. **A Wi-Fi password for each book.** Today every book shares `flipflip`, which is printed in this
   public repo. Make one per book and show it on the screen.
3. **Power.** Sleep when still, wake on a flick, show a low battery, turn off safely. None of this
   exists yet, and battery life is unmeasured.
4. **Say what went wrong on the screen.** Errors only go to the serial log today.
5. **Updates.** There is one firmware slot, so a book can only be updated by cable. Move to two
   slots with signed updates before the first batch.
6. **Easier sending.** Saving a file, joining the book's Wi-Fi and opening an address is too much
   for a wedding guest. Try Bluetooth or a QR code on the screen.
7. **Studio on real phones.** Test iPhone and Android with camera-roll video. Let people move and
   zoom the crop, because upright phone video loses its top and bottom.
8. **Browser test on every push.** `studio/test/e2e.js` is run by hand today.

## Results

Add a line whenever something is tested. Failures are the useful ones.

| Date | Gate | What we did | What happened | So we will |
|---|---|---|---|---|
| 2026-12-29 | 0 | Put the studio online | Passes automated tests in desktop Chromium at phone size | Test on real phones |
| 2026-12-30 | 0 | First outside tester added videos and flicked the wedding on a phone | "24 pages doesn't leave much space for animation." The wedding "just reflips the first 24 pages". **Our bug:** a thumb flick jumped back to the start, so the ending never showed. Our tests had only used the button | Fixed, with a test that swipes. Each page now plays several pictures, so a flick can hold 72. Ask the tester to try again before deciding between presets and people's own videos |
