# RoccoVision 3D

**One small dog. One giant world.**

[![CI](https://github.com/hkcarre/roccovision/actions/workflows/ci.yml/badge.svg)](https://github.com/hkcarre/roccovision/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20.9-brightgreen.svg)](.nvmrc)
[![No API keys](https://img.shields.io/badge/API%20keys-none-success.svg)](NOTICE.md)

An interactive cinematic web experience that falls from low Earth orbit to a
pavement in Badalona, Catalonia, to meet a Chihuahua who takes his
responsibilities extremely seriously — and a 54-second film that is a literal
recording of that website.

Built entirely on open source. No paid APIs, no API keys, no commercial
satellite imagery, no licensed music.

**[Live demo →](https://out-xi-nine.vercel.app)**

![Orbit](docs/media/01-orbit.jpg)

| | |
|---|---|
| ![Descent](docs/media/02-descent.jpg) | ![Neighbourhood](docs/media/03-neighbourhood.jpg) |
| **18,000 km.** Real WGS84 coordinates, logarithmic altitude. | **1.1 km.** OpenStreetMap buildings, extruded and night-graded. |

Three frames from the opening 22 seconds, captured from the running site by
`pipelines/render/capture.mjs` — the same code path that renders the film.
The subject himself is not in this repository; see below.

---

## What this repository is for

It is the complete engineering of the thing: the geodesy, the globe, the
street-level handover, the shared timeline, the original score, the render
pipelines, and the tests. Clone it, run one command, and you get the whole
experience with a stand-in subject.

**What is not here, and will not be:**

- **The filmed footage and photographs of Rocco.** They belong to their owner
  and are not licensed for redistribution. `pnpm placeholder` draws a
  synthetic stand-in with the same technical contract (1024×576, 19.5 s,
  30 fps, H.264), so every downstream stage behaves exactly as it does on the
  real material.
- **The narration audio.** It is text-to-speech output — the one component of
  the original that is neither ours nor openly licensed. A clone builds a film
  with the score and captions and no narrator. Add your own voice and the mix
  stage picks it up automatically.

Everything else is MIT.

## Quick start

Needs **Node 20+**, **pnpm**, and **FFmpeg** on your `PATH`. Nothing else, no
accounts.

```bash
pnpm install
pnpm demo          # placeholder footage, score, audio, static site
pnpm dev           # open the site
```

To render the film as well — this needs Chrome and takes a few minutes, as it
screenshots 1,620 frames:

```bash
pnpm demo --video
```

Output lands in `apps/web/out` (site) and `output/video` (film).

## The idea worth stealing

**The film is a recording of the website.** Not a re-implementation of it.

Both are driven by one typed timeline in `packages/timeline`. The video
pipeline loads the real React application in a headless browser, sets an exact
timestamp, and screenshots. Same scene definitions, same camera path, same
captions, same easing. They cannot drift apart, because there is only one of
them.

That single decision is why a caption fix lands in the film and the site at
once, and why the determinism test can screenshot the site at 50.5 s twice and
require the two buffers to be byte-identical.

## How the descent works

| Altitude | Renderer | Data |
|---|---|---|
| 18,000 km → 46 km | three.js globe, hand-written GLSL atmosphere | NASA Blue Marble / Black Marble textures |
| 46 km → ground | MapLibre GL JS, extruded buildings, night-graded | OpenStreetMap via OpenFreeMap |
| Ground | Filmed footage (or the placeholder) | — |

The camera follows real WGS84 coordinates with great-circle interpolation and
a logarithmic altitude curve, so each order of magnitude of descent gets
roughly equal screen time. Geodesy lives in `packages/geospatial` with its own
tests: monotonic altitude across 100 samples, valid coordinate space across
200, and a pass within 5 km of every named waypoint.

The handover at 46 km is not arbitrary — it is where the Blue Marble texture
runs out of detail, which is also where vector tiles start having any.

## The score

An original composition, synthesised **sample by sample in JavaScript**.
Nothing is sampled or recorded, so there is no music licence anywhere in this
project.

E Phrygian over an Andalusian cadence (Am–G–F–E), 27 bars at 120 BPM — which
is exactly 54 seconds, which is exactly the film. Two arrangements ship:

```bash
node pipelines/narration/score.mjs                  # gothic: harpsichord, timpani, brass, choir
node pipelines/narration/score.mjs --style=flamenco # nylon guitar, palmas, shaker
```

Karplus-Strong physical modelling for the plucked strings, filtered sawtooths
for the bass, shaped noise for the percussion. It is about 700 lines of
arithmetic and it is the part of this project most worth reading if you have
never synthesised audio from scratch.

## Pipelines

```bash
pnpm placeholder          # draw stand-in footage
pnpm pipeline:inspect     # frames, manifest, contact sheet
pnpm pipeline:subtitles   # SRT + VTT from the timeline
pnpm pipeline:score       # render the score
pnpm pipeline:mix         # master the audio (--no-voice for music only)
pnpm pipeline:capture     # screenshot 1,620 frames from the live app
pnpm pipeline:encode      # H.264, both aspect ratios
pnpm pipeline:validate    # 19 automated checks on the MP4
```

## Tests

```bash
pnpm test          # unit (Vitest)
pnpm test:e2e      # browser tests against the static export (Playwright)
pnpm test:perf     # Core Web Vitals, desktop + throttled mobile
pnpm test:visual   # screenshot matrix across seven viewports
```

Tests that need rendered audio **skip** rather than fail on a fresh clone, and
print why in the test name. The distinction is deliberate: a missing artefact
means the pipeline has not been run, which is not a defect. An artefact that
is present but malformed is one, and still fails.

`docs/TESTING.md` has the full inventory, including the known gaps.

## Read this one

[`REPORT.md`](REPORT.md) is the engineering log, including the failures. The
most useful entry is the four consecutive rounds where the shipped audio mix
contained no narration at all, every structural test passed, and the bug was a
single filtergraph label used twice:

```
[sc][vo]sidechaincompress=...[ducked]
[ducked][vo]amix=inputs=2
```

A filter output can be consumed once. FFmpeg does not error on the second
reference — it rebinds it to input 0, which was the music. The result was a
valid, correct-length, correctly-mastered instrumental track, and every check
in the suite was structural, so nothing objected.

If you are building a media pipeline, that is the lesson: **assert on content,
not on shape.** The test that now guards it measures speech-band energy inside
each spoken window against the music-only stretch beside it.

## Architecture

```
apps/web            Next.js static export — the site and the film's source
packages/timeline   scene definitions, captions, narration timing (one truth)
packages/geospatial WGS84 geodesy, interpolation, easing
packages/vision     the "RoccoVision" observation set and its schema
packages/credits    machine-readable licence registry, asserted by tests
pipelines/          inspect, narration, score, placeholder, render, validate
docs/               architecture, testing, licensing, data sources, costs
```

## Stack

| | | Licence |
|---|---|---|
| three.js, React Three Fiber, drei | globe, atmosphere, camera | MIT |
| MapLibre GL JS | street-level descent | BSD-3-Clause |
| OpenFreeMap / OpenMapTiles | keyless vector tiles | BSD-2 / BSD-3 |
| OpenStreetMap | map data | ODbL 1.0 |
| NASA Blue Marble / Black Marble | Earth imagery | Public domain |
| Next.js, React, TypeScript | application, static export | MIT |
| FFmpeg | every frame, mix and encode | LGPL/GPL (external binary) |
| Playwright, Vitest | capture and tests | Apache-2.0 / MIT |

Deliberately **not** CesiumJS, despite it being the obvious choice: its useful
imagery and terrain need an ion token, which conflicted with keyless, static
and zero-cost. The trade-off is no real terrain elevation; the mitigation is
handing over to vector tiles at 46 km.

## Honesty layer

The "RoccoVision" overlay ties every observation to a timestamp and the frame
that proves it. The comedy is labelled as fiction on every card, with the real
observation printed underneath. Confidence values are described as a
reviewer's ordering aid, not calibrated probabilities. The project explicitly
refuses to infer the subject's emotional state or filming location — and those
refusals are stored as data and covered by unit tests.

Because a toy that lies convincingly is still a toy that lies.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for setup, the checks CI runs, and
the three things worth knowing before changing anything. Vulnerabilities go
through the private advisory form described in [`SECURITY.md`](SECURITY.md),
not a public issue.

## Licence

MIT — see [`LICENSE`](LICENSE). Third-party material and its terms are in
[`NOTICE.md`](NOTICE.md). Map data © OpenStreetMap contributors, ODbL.
