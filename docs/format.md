# The `.riffle` file

One reel: every picture in the book, plus its sound. The studio writes it and the
firmware reads it in place from flash, with no decoding step and no heap.

All numbers are little-endian. Every offset is from the start of the file and a multiple of 4.

| Offset | Type | Field |
|---:|---|---|
| 0 | 4 bytes | `RFL1` |
| 4 | u16, u16 | width, height |
| 8 | u8 | pixel format: `1` = 1 bit per pixel, `4` = 4 bits per pixel |
| 9 | u8 | flags: bit 0 = the reel has an ending (does not loop); bit 1 = the track is a song; bit 2 = every flick shows the whole reel |
| 10 | u16 | frame count |
| 12 | u32 | frames offset |
| 16 | u32, u32 | track offset, track length in samples (0 = no track) |
| 24 | u32 | sample rate, shared by track and clips |
| 28 | u32 | clip table offset |
| 32 | u16, u16 | clip count, cue count |
| 36 | u32 | cue table offset |
| 40 | u32 | file size |
| 44 | u32 | CRC-32 (zlib) of the whole file with this field set to 0 |
| 48 | 16 × u16 | palette, RGB565 |
| 80 | 48 bytes | title, UTF-8, zero padded, always ends in at least one zero |
| 128 | | data |

**Frames** are stored back to back. A pixel is an index into the palette. Rows are padded to a
whole byte. The leftmost pixel is in the highest bits. 1-bit reels use palette entries 0 and 1.

**Pictures and pages.** The book has a fixed number of pages; a reel can have more pictures. With
bit 2 set, the reel is spread evenly over the pages, and each page that falls plays its share of
pictures in quick succession. Without it, each page shows one picture and the next flick carries on
from there.

**Track** is signed 16-bit mono, and it moves only when the pages do. There are two kinds:

- Without the song flag, it is stretched evenly across all the frames. Flip faster and it plays
  faster and higher.
- With the song flag, it plays at its natural speed while pages are turning, fades out when they
  stop, and carries on from there next time. It can be any length, and it loops.

**Clips and cues** are one-shot sounds. A clip entry is `u32 offset, u32 samples`. A cue entry is
`u16 frame, u16 clip`: when that page appears, that clip plays at normal speed.

A reader must reject a file whose magic, size, CRC, offsets, clip indexes or cue frames do not check out.
