# Storyboard

54 seconds, six scenes, 9:16 vertical. Defined in
[`packages/timeline/scenes.ts`](../packages/timeline/scenes.ts) — that file is
authoritative; this document explains the choices.

---

## The shape

| # | Scene | Length | Renderer | Transition in |
|---|---|---|---|---|
| 1 | The Universe | 7.0 s | globe | — |
| 2 | Destination: Badalona | 8.0 s | globe | — (continuous descent) |
| 3 | The Neighbourhood | 7.0 s | map | luminance dissolve |
| 4 | Meet Rocco | 13.0 s | video | whip pan |
| 5 | RoccoVision Activated | 13.0 s | video + HUD | portal |
| 6 | The Reveal | 6.0 s | composite | match cut |

Setup is 22 seconds; Rocco gets 32. That ratio was deliberate and it changed
from the brief's first draft. The original storyboard gave the descent 22
seconds and Rocco 26, and the joke is not the planet — the joke is how much
planet it takes to arrive at a very small dog. Every second spent in orbit past
the point of comprehension is a second a social viewer spends scrolling away.

## Scene by scene

### 1 — The Universe (0–7 s)

Earth, lit near the terminator so Europe glows against the night side. A slow
orbital drift, accelerating after 2.6 s. A beacon pulses over the Mediterranean.

> *"Somewhere on this planet, a highly classified mission is underway."*

Titles: **CLASSIFIED** / `ORBITAL SURVEILLANCE // LIVE`

### 2 — Destination: Badalona (7–15 s)

Continuous descent — not a new shot. Europe, then Iberia, then the Catalan
coast. Live telemetry counts down real coordinates and altitude in the corner.

> *"Our intelligence has identified an unusually powerful local figure."*

Titles: **BADALONA, CATALONIA** / `41.4500 N  2.2474 E`

### 3 — The Neighbourhood (15–22 s)

Hand-off to vector tiles at about 365 km, where the globe texture gives out. Real Badalona streets with extruded
buildings, night-graded to match the orbital palette. The reticle converges on
the public reference point.

> *"He controls these streets. He knows every corner."*

Titles: **SECTOR SWEEP** / `OpenStreetMap / approximate public area`

The subtitle is doing honest work: it tells the viewer this is an approximate
public area, inside the shot, where they will actually read it.

### 4 — Meet Rocco (22–35 s)

Whip pan into the original footage. Source range 1.2 s → 14.2 s.

> *"His name is Rocco. His responsibilities are extensive. His salary is paid
> entirely in treats."*

Titles: **ROCCO** / `Chief Neighbourhood Security Officer`

### 5 — RoccoVision Activated (35–48 s)

The analysis layer comes online through a circular portal wipe. Source range
5.0 s → 18.0 s. Tracked boxes, a scanning line, telemetry, and observation
cards tied to real timestamps.

> *"Current mission: inspect the pavement. Identify suspicious leaves.
> Supervise the human."*

Titles: **ROCCOVISION** / `TACTICAL ANALYSIS // FRAME-GROUNDED`

In Comedy mode each card shows the fictional line **labelled `MISSION LOG /
FICTION`**, with the real observation it hangs on printed underneath. The joke
and the evidence are visible in the same card. That was a deliberate design
decision: a funny overlay that looks like a real analysis result, with nothing
distinguishing the two, is the thing this project most wanted to avoid.

### 6 — The Reveal (48–54 s)

Match cut. The frame darkens, particles drift up.

> *"One small dog. One giant world."*

Titles: **ONE SMALL DOG. / ONE GIANT WORLD.** /
`Built with open-source technology, geospatial data and AI.`

No URL or QR code is burnt in, because at build time no public deployment
existed. See [DEPLOYMENT.md](./DEPLOYMENT.md) for how to add one in a single
re-encode once a URL exists — adding a fake one would have been worse than
leaving it out.

---

## Transitions: what was built and what won

Four strategies were implemented in
[`components/effects/TransitionFX.tsx`](../apps/web/components/effects/TransitionFX.tsx)
and compared on the real footage.

| Strategy | Used | Verdict |
|---|---|---|
| **Luminance dissolve** | globe → map | **Chosen.** Both scenes are dark; the dissolve reads as atmosphere thickening rather than as a cut. |
| **Whip pan** | map → footage | **Chosen for the big reveal.** The horizontal smear hides the resolution change between a clean 1080-wide WebGL render and soft 576-wide phone video. A straight cut exposed it badly. |
| **Portal wipe** | footage → RoccoVision | **Chosen.** A circular reveal reads as an instrument coming online, which is what the scene is. |
| **Match cut** | RoccoVision → reveal | **Chosen.** Holds the frame and lets the treatment grow out of it. |
| Motion-blur cut | — | Built, not used. Too similar to the whip pan and less controlled. |

All four collapse to a plain fade under `prefers-reduced-motion`.

## Notes from the edit

- **Titles were holding far too long.** The first cut kept each title up for its
  whole scene, so the ROCCOVISION title sat on top of the ROCCOVISION HUD card
  for thirteen seconds. Titles now punch in, hold ~4 s, and clear. The final
  card is the exception: it is the ending, so it holds.
- **Native video captions had to be suppressed.** The `<track>` element is kept
  for assistive technology, but its cues are timed against the whole 54 s film,
  not the clip, so Chrome was painting scene 1's line over scene 4. The track is
  forced to `hidden` and the player draws captions itself.
- **Caption margin is generous (MarginV=96).** TikTok, Reels and Shorts all
  overlay their own UI on the bottom of a 9:16 frame. A caption at the true
  bottom edge is covered on every one of them.
- **The grade on Rocco's footage is deliberately conservative** — contrast 1.06,
  saturation 1.10, no sharpening. The source is 576×1024 and soft; aggressive
  enhancement would invent detail that is not there.
