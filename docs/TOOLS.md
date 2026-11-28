# Every tool used to build RoccoVision 3D

Versions below are the ones resolved on the build machine on **2026-11-23**,
read from the lockfile and the installed packages — not from memory. Licence
reasoning lives in [LICENSING.md](LICENSING.md); this is the inventory.

**Totals: no paid APIs, no API keys, no commercial imagery, no third-party
music, no third-party voice models, no analytics, no trackers.**

---

## 1. Runtime and package management

| Tool | Version | Licence | Why |
|---|---|---|---|
| Node.js | 22.23.2 | MIT | Runs every build pipeline |
| pnpm | 11.25.0 | MIT | Workspace monorepo, strict dependency resolution |
| TypeScript | 5.7.3 | Apache-2.0 | Types across app, packages and tests |
| esbuild | 0.24.2 | MIT | Bundles shared TS packages so Node pipelines import the same source the app does |

## 2. Website

| Tool | Version | Licence | Why |
|---|---|---|---|
| Next.js | 15.5.29 | MIT | App Router, `output: 'export'` — static files, no server runtime |
| React | 19.3.1 | MIT | UI runtime |
| ESLint | 8.57.1 | MIT | With `eslint-config-next` 15.5.29 |

## 3. 3D and geospatial

| Tool | Version | Licence | Why |
|---|---|---|---|
| three.js | 0.172.0 | MIT | Globe, custom GLSL atmosphere and Earth shaders, seeded starfield, particles |
| React Three Fiber | 9.8.2 | MIT | React renderer for three.js |
| drei | 10.7.9 | MIT | Helpers for the R3F scene |
| MapLibre GL JS | 5.24.1 | BSD-3-Clause | Street-level vector map and 3D building extrusions |

**Why not CesiumJS**, which the brief named: Cesium's high-resolution imagery
and world terrain come through Cesium ion, which needs an account and an access
token and has free-tier limits. The brief also required keyless operation and
static hosting. Full reasoning and what it costs us in
[ARCHITECTURE.md §3](ARCHITECTURE.md).

## 4. Data and imagery

| Source | Licence | Obligation |
|---|---|---|
| OpenStreetMap | **ODbL 1.0** | Attribution required, on screen and burnt into the film |
| OpenFreeMap | BSD-2-Clause (software) | Keyless public tile service, no registration, no stated request limits |
| OpenMapTiles schema | BSD-3-Clause | Vector tile schema the style targets |
| NASA Blue Marble / Black Marble | Public domain | None required; credited anyway |

> The one that catches people out: OpenFreeMap being BSD-licensed says nothing
> about the tiles. The ODbL obligation comes from OpenStreetMap, upstream.

**Provenance note:** `eoimages.gsfc.nasa.gov` was unreachable from the build
machine, so the NASA textures came from the `three-globe` (MIT) example assets
mirrored on jsDelivr. The upstream source is NASA Visible Earth. Anyone
re-verifying should fetch from NASA directly.

## 5. Media pipeline

| Tool | Version | Licence | Why |
|---|---|---|---|
| FFmpeg / ffprobe | N-118321-g4c96d6bf75 | LGPL/GPL by build | Inspection, frame extraction, encoding, mixing, subtitle burn-in, QA analysis |
| Playwright | 1.49.1 | Apache-2.0 | Deterministic headless frame capture, and the E2E suite |
| Vitest | 2.1.8 | MIT | 71 unit tests |

FFmpeg is called as an external CLI tool and is never linked into the shipped
application, which keeps its GPL/LGPL terms out of the distributed web bundle.

### FFmpeg filters doing real work

`sidechaincompress` (ducks music under narration) · `loudnorm` (EBU R128,
I=−16 LUFS) · `alimiter` · `blackdetect`, `freezedetect`, `volumedetect`,
`silencedetect` (automated QA) · `subtitles` (burn-in) · `scale` with
`in_range=full:out_range=tv` (the fix for a `yuvj420p` tag that QA caught).

## 6. Audio — all original

| Element | How | Licence |
|---|---|---|
| **"Rocco's Theme"** | Composed note by note in [`score.mjs`](../pipelines/narration/score.mjs) and synthesised sample by sample in JavaScript | Original work, MIT with this repo |
| Narration (shipped) | Google Cloud Text-to-Speech, `en-GB-Neural2-B`, rate 0.96, pitch −1.0 | GCP commercial terms — **not** an open licence |
| Narration (fallback) | Windows SAPI 5, voice "Microsoft Hazel Desktop" (en-GB) | Licensed as a Windows component |

The score uses **Karplus-Strong physical modelling** for the harpsichord and
plucked strings, subtractive synthesis (filtered sawtooth) for bass, brass and
pad, two resonant bandpasses near an open vowel's formants for the choir, and
shaped noise for timpani transients, snaps and cymbal swells. E Phrygian over an
Andalusian cadence (Am–G–F–E), 27 bars at 120 BPM, which is exactly the
54-second timeline.

Two arrangements share that harmony, tempo and all six scene boundaries:
`--style=gothic` (shipped) and `--style=flamenco` (the earlier nylon-guitar
cue). Either renders a drop-in `score.wav`, so changing the music costs a
remix and a re-encode but never a frame re-capture.

**Nothing is sampled and no recording is used**, so there is no music licence to
clear anywhere in this project. That was the cheapest way to be certain.

## 7. Fonts

| Font | Licence | Role |
|---|---|---|
| Anton | SIL OFL 1.1 | Display — the poster headlines |
| Barlow | SIL OFL 1.1 | Body |
| Barlow Condensed | SIL OFL 1.1 | Labels, telemetry, tabular numbers |

Self-hosted at build time by `next/font`, so there is no runtime request to a
font CDN and no third party learns who visits the site.

## 8. Written for this project

Not third-party tools, but the pieces that do the actual work:

| Module | Does |
|---|---|
| `packages/timeline` | Six scene definitions, 54 000 ms — the single source of truth for site, film, narration and QA |
| `packages/geospatial` | WGS84 coordinates, great-circle interpolation, **logarithmic altitude**, haversine, the descent path |
| `packages/vision` | Observation schema and the 11 frame-grounded observations, with the honesty contract enforced in code |
| `packages/credits` | Machine-readable dependency and licence registry, asserted by unit tests |
| `pipelines/inspect` | ffprobe media manifest, contact sheet, key frames |
| `pipelines/narration` | Score composition, voice synthesis, mixing, SRT/VTT subtitles |
| `pipelines/render` | Playwright frame capture, FFmpeg encode, both aspect ratios |
| `pipelines/validate` | 19 automated video QA assertions |

## 9. What was deliberately not used

| Not used | Why |
|---|---|
| Cesium ion | Needs an account and a token; brief required keyless |
| Google Maps / Mapbox | Paid APIs with keys |
| Commercial satellite or street imagery | Licensing, and the brief forbade scraping |
| Stock or library music | A licence to clear; writing one was cheaper and better |
| Piper TTS | Code is MIT but **voice models are separately licensed and vary**; clearing a specific model is real work |
| Ollama / local vision model | Not installed on the build machine — recorded honestly in `analysis.producedBy` rather than implied |
| Analytics, cookies, trackers | None. The only runtime external request is for map tiles |

---

## Honest notes

- **Frame observations** were produced by a multimodal review of extracted
  frames, not by a local vision model. The data says so in
  `analysis.producedBy`, and a unit test asserts the disclaimer is present.
- **`confidence` values are a reviewer's ordering aid, not calibrated
  probabilities.** The interface says so next to every number.
- **Google Cloud TTS is active, and is the one thing here not under an open
  licence.** The narration ships as `en-GB-Neural2-B`, generated 2026-11-24.
  Usage is governed by GCP's commercial terms — a different kind of permission
  from the MIT and ODbL grants everywhere else here, and worth re-checking
  before commercial use. It is also the only metered API call in the build
  (~1,200 characters per run, inside the free monthly tier). No API key exists
  anywhere: authentication is through gcloud Application Default Credentials.
  Earlier revisions of this file recorded the voice as local Windows SAPI,
  which was accurate until the owner authenticated on their own machine; SAPI
  is still the fallback and needs no account.
- **The project is not deployed.** No hosting credentials were available, so no
  claim is made about a live site.
