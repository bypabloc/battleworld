# ADR-002: Level of detail by error and cheaper passes

**Status:** accepted, not published · **Date:** 2026/12/29 · **Decision:** D-0027

## Context
A frame drew 2.8 to 3.7 M triangles on the simulated phone, most of them smaller than a pixel, behind the globe or off screen. The goal: at least 3 times fewer triangles and 40 frames per second there, with no visible loss of detail.

## Options considered
| Option | Pros | Cons | Outcome |
|---|---|---|---|
| Hand-made simple versions of each object | Full control | Work for every object, visible swaps | Rejected |
| Automatic lighter versions, chosen by error in pixels | No change in the models, no visible swap | Needs meshoptimizer in workers after load | Chosen |
| Lower resolution or fewer effects | Easy | Visible | Rejected |

## Decision
- `src/web/src/scene/lighten.ts` and `patches.worker.ts` build lighter versions of every mesh. Each pass draws the lightest one that strays less than 0.35 pixels (`detail.ts`).
- Ground and scenery are cut into tiles, so what the globe hides or the screen leaves out is skipped. Once lightened, the tiles share one buffer and go out in a single `WEBGL_multi_draw` call, with a plain loop as fallback.
- Shadow map and reflection take turns between frames.
- After 2.5 s without touch or camera movement the map draws 30 frames per second.
- The size of the stage is kept in memory: asking the page for it inside a frame forced a new layout.
- `public/geo/terrain.bin` replaces `field.bin`: same data, filtered before gzip (`predict.ts`), 839 to 519 KB.

## Consequences
Owner's PC, before and after. Phone: 390x800, pixel ratio 3, CPU slowed 4 times. The phone's graphics chip is **not** simulated, so real devices are still to be tested (T-003).

| Measure | Before | After |
|---|---|---|
| Triangles per frame, phone | 2.8-3.7 M | 0.54-0.79 M |
| Triangles per frame, desktop | 5.6-10.2 M | 0.9-1.6 M |
| Frames per second, phone, zones 0 / 14 / 19 / 41 | 87 / 63 / 53 / 50 | 85 / 67 / 61 / 60 |
| Slowest window, phone | 45 | 50 |
| Script time per frame, phone | 8.3-15.5 ms | 6.6-11.2 ms |
| Draw calls, phone | 56-88 | 38-59 |
| Buffers, phone | 68-88 MB | 74-82 MB |
| Download | 1.46 MB | 1.14 MB |

Pixels that differ by more than 24 of 255: 0.02 to 0.32 % in 16 views, 0.43 % on the whole flat map. They sit on edges and shadows.

Memory did not improve: the lighter versions and the 32-bit index take what the merged vertices save. Lazy loading of parts was not done.

Tools, in `src/web/tests/`: `perf.mjs` (cost per frame), `versus.mjs` (two builds in turns; the only fair frame rate on a busy PC), `compare.mjs` (pixels), `profile.mjs` (main thread).
