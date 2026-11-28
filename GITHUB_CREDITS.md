# Built with open source

Every project RoccoVision 3D actually stands on. Verified 2026-11-22. If a
technology was evaluated and not used, it is not listed.

---

## The stack

**3D and rendering**
- [three.js](https://github.com/mrdoob/three.js) — MIT — the globe, atmosphere shader, starfield, particles
- [React Three Fiber](https://github.com/pmndrs/react-three-fiber) — MIT — React renderer for three.js
- [drei](https://github.com/pmndrs/drei) — MIT — scene helpers

**Geospatial**
- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) — BSD-3-Clause — street-level vector map with 3D buildings
- [OpenFreeMap](https://github.com/hyperknot/openfreemap) — BSD-2-Clause — keyless vector tiles, no registration, no request limits
- [OpenMapTiles](https://github.com/openmaptiles/openmaptiles) — BSD-3-Clause — the vector tile schema
- [OpenStreetMap](https://www.openstreetmap.org/copyright) — ODbL 1.0 — the actual street, coastline and building geometry

**Application**
- [Next.js](https://github.com/vercel/next.js) — MIT — App Router, static export
- [React](https://github.com/facebook/react) — MIT
- [TypeScript](https://github.com/microsoft/TypeScript) — Apache-2.0

**Pipeline and testing**
- [FFmpeg](https://github.com/FFmpeg/FFmpeg) — LGPL/GPL — inspection, score synthesis, subtitle burn-in, encoding
- [Playwright](https://github.com/microsoft/playwright) — Apache-2.0 — deterministic frame capture and browser tests
- [Vitest](https://github.com/vitest-dev/vitest) — MIT — unit tests
- [esbuild](https://github.com/evanw/esbuild) — MIT — lets the Node pipelines import the TypeScript timeline

**Imagery**
- NASA [Blue Marble / Black Marble](https://visibleearth.nasa.gov/collection/1484/blue-marble) — public domain

**Type**
- [Space Grotesk](https://github.com/floriankarsten/space-grotesk) — SIL OFL 1.1
- [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) — SIL OFL 1.1

---

## For a LinkedIn comment

> Full open-source credits for RoccoVision 3D:
>
> 3D — three.js, React Three Fiber, drei (all MIT)
> Maps — MapLibre GL JS (BSD-3), OpenFreeMap (BSD-2), OpenMapTiles (BSD-3)
> Data — OpenStreetMap (ODbL 1.0)
> Imagery — NASA Blue Marble / Black Marble (public domain)
> App — Next.js, React, TypeScript
> Pipeline — FFmpeg, Playwright, Vitest, esbuild
> Type — Space Grotesk, JetBrains Mono (SIL OFL 1.1)
>
> No paid APIs, no API keys, no commercial satellite imagery, no licensed
> music. The score is synthesised from FFmpeg oscillators so there was nothing
> to clear. Total marginal build cost: zero.
>
> Map data (c) OpenStreetMap contributors, ODbL. Tiles (c) OpenFreeMap,
> (c) OpenMapTiles.

---

## Required attributions

These must appear wherever the relevant asset is shown, and they do — in the
map control during the neighbourhood scene, in the site footer, and burnt into
the film:

```
(c) OpenFreeMap (c) OpenMapTiles Data from OpenStreetMap
Data from OpenStreetMap contributors
(c) OpenMapTiles
MapLibre
Imagery courtesy NASA Earth Observatory
```

## Not used

Listed because evaluating something and rejecting it is also a result:

- **CesiumJS** — requires a Cesium ion token for useful imagery and terrain.
  Conflicted with the keyless, static-hosting, zero-cost constraints. Decision
  recorded in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#3-decision-record-why-not-cesiumjs).
- **Piper TTS** — code is MIT but voice models are licensed separately and
  individually. Windows SAPI was a shorter licence chain for a locally rendered
  project. See [docs/LICENSING.md](docs/LICENSING.md#audio).
- **SAM 2** — segmentation would not have improved the final product. The
  footage is a stable overhead shot where simple normalised bounding boxes
  track the subject adequately.
- **GSAP** — the timeline must be a pure function of a timestamp for
  deterministic frame capture. An imperative animation library would have
  worked against that.
- **Ollama / local vision models** — not installed on the build machine. The
  observations were produced by multimodal review instead, and the data says so.
