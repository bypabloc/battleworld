# ADR-001: Procedural geometry for map objects

**Status:** accepted · **Date:** 2026/12/29 · **Decision:** D-0019

## Context
Landmarks and scenery were assembled from primitives (boxes, cones, spheres). Shading already covered most of the 13-technique rendering guide supplied by the owner, so the weak point was shape. The site must stay static, original and usable on phones.

## Options considered
| Option | Pros | Cons | Cost |
|---|---|---|---|
| Modelled glTF assets | Highest detail | Downloads, licensing or modelling work | High |
| More shading on the same primitives | No new geometry | Shapes stay toy-like | Low |
| Sculpted solids generated in code | Original, no downloads | More triangles to build at load | Medium |

## Decision
Generate the solids in code (`src/web/src/scene/shapes.ts`) and share repeated vertices through an index.

How each guide technique reaches the map objects:

| # | Technique | On map objects | Status |
|---|---|---|---|
| 01 | Gerstner waves | None; applies to water only | not applicable |
| 02 | Procedural noise | Relief of mountains, mesas, volcanoes, boulders and tree crowns | new geometry |
| 03 | Normal relief | Masonry, planks, tiles, rock and metal relief, now following each solid's own coordinates | extended |
| 04 | Roughness and metalness | One material per part (stone walls, tiled roofs, metal robots, cloth banners) | extended |
| 05 | Ambient occlusion | Screen-space occlusion at contacts and recesses | already present |
| 06 | Soft shadows | Shadows cast by the new silhouettes | already present |
| 07 | Translucency | Leaves, crystals, cloth and webs | already present |
| 08 | Planar reflection | Objects near the sea are mirrored in it | already present |
| 09 | Caustics | None; seabed only | not applicable |
| 10 | Fresnel and rim light | Edges of metal and crystal | already present |
| 11 | HDR emission and bloom | Windows, lava, robot eyes, crystals | extended |
| 12 | Fog | Distance haze over far landmarks | already present |
| 13 | Tone mapping | Whole frame (ACES) | already present |

## Consequences
Measured on the owner's PC, live version before the change against the new build:

| Level | Triangles | Vertex data | With index | Page ready |
|---|---|---|---|---|
| Desktop | 0.93 M to 1.99 M | 106 to 97 MB | 106 to 121 MB | 3.2 to 2.6 s |
| Phone (emulated, CPU slowed 4x) | 0.48 M to 0.79 M | 54 to 34 MB | 54 to 44 MB | 4.3 to 4.9 s |

The live figure includes network time and the local one does not, so the two "ready" columns are only indicative. Phones draw 66% more map triangles: real devices still have to be tested (T-003). If they struggle, reduce the light level first.
