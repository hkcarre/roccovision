# Testing

Four layers, all runnable locally with no cloud service and no account.

```bash
pnpm test           # 98 unit tests (Vitest)
pnpm test:e2e       # browser tests against the static export (Playwright)
pnpm test:perf      # Core Web Vitals, desktop + throttled mobile
pnpm test:visual    # screenshot matrix across viewports
pnpm pipeline:validate   # 19 automated checks on the delivered MP4
node pipelines/validate/validate.mjs output/video/roccovision-horizontal.mp4
```

> Results below are from the run recorded in
> [`output/reports/`](../output/reports/). Nothing here is a claim about tests
> that were not executed.

---

## 1. Unit tests — `tests/unit/`

98 tests over the pure logic that both products depend on.

**`audio.test.ts`** — the score is 48 kHz 16-bit stereo and exactly as long
as the timeline (the composition is written against a fixed bar count, so a
scene-length change would leave music hanging over the end); the final mix
exists at the timeline length; the website's own `.m4a` copy is produced —
the first build generated audio for the film only and left the site silent;
the URL hardcoded in `NarrationTrack.tsx` resolves to a file that exists, so a
pipeline rename that missed the component cannot pass unnoticed; the credits
registry still declares no third-party music; and - the one that matters -
**the mix actually has the narrator on it**.

That last check measures content rather than structure, because the bug it
exists for left nothing structurally wrong. A reused filtergraph label meant
FFmpeg silently substituted `score.wav` for the voice bus, so the shipped mix
was score plus score: a valid, correct-length, correctly-mastered instrumental
track with no narration anywhere in it. Every other assertion in this file
passed for four rounds. The check applies an RBJ bandpass biquad in plain
TypeScript - no FFmpeg dependency, cross-checked against
`bandpass=f=2000:width_type=o:w=2` + `volumedetect` to within 0.2 dB - and
requires every spoken window to stand at least 6 dB above the music-only
stretch beside it. Verified to fail on the broken mix (-11.2 to +4.4 dB) and
pass on the fixed one (+10.2 to +26.0 dB), printing the per-window table when
it fails.

Three of those nine assertions need the rendered WAVs, which `.gitignore`
excludes as ~20 MB of reproducible output. On a fresh clone they **skip** and
the suite reports `6 passed | 3 skipped`, with the reason printed in the test
name. The distinction is deliberate: an absent artefact means the pipeline has
not been run, which is not a defect; an artefact that is present but malformed
is one, and still fails. Run `pnpm pipeline:voice:local && pnpm pipeline:mix`
(no account needed) to get all nine. The checks against committed files — the
served `.m4a`, the URL in `NarrationTrack.tsx`, the credits registry — always
run, so the silent-website regression cannot slip through either way.

**`timeline.test.ts`** — runtime is inside the 45-60 s brief; scene ids are
unique and contiguously indexed; every `sourceVideoRange` stays inside the
19.5 s original; `sceneAt` resolves correctly at boundaries and clamps
out-of-range input; `sceneStartMs` throws on an unknown id rather than
returning a silent zero; caption chunks stay under 46 characters, never
overlap, stay inside the film, and hold long enough to read; **every caption
is cued to the words rather than to the shot** - the previous builder spread a
line's chunks across the whole scene, which put the closing caption of each
line up to 3.1 s after those words were spoken; SRT and VTT timestamp formats
are correct.

**`audio-sync.test.ts`** - the guards that decide when the narration element
may be seeked. A seek is refused while one is already in flight and below
`HAVE_METADATA`, which are the two conditions that let the old per-frame drift
correction livelock the element: a mid-seek element reports `currentTime 0`,
writing `currentTime` to a seeking element aborts the seek in flight, and at
60 writes a second no seek ever completes. Also: corrections are rate-limited,
never interrupt a spoken line unless the audio is more than 1.2 s out, and
always follow a deliberate scrub. The logic is a pure function precisely so
these can be tested without a browser - the browser is what hid the bug.

**`geospatial.test.ts`** — Badalona lands in the Barcelona metropolitan
bounding box; the Badalona-to-Barcelona haversine distance falls in the real
7-13 km range; great-circle interpolation returns its endpoints exactly and
puts the midpoint of (0,0)→(0,90) at (0,45); the descent is **monotonically
decreasing in altitude** across 100 samples; it never leaves valid coordinate
space across 200 samples; it passes within 5 km of every named waypoint;
easing functions pin their endpoints and ease-in-out is symmetric.

**`vision-credits.test.ts`** — the shipped observation set validates; the
schema rejects a missing evidence frame, an out-of-range timestamp, a
duplicate id, an impossible confidence, and a joke not grounded in a real
observation; **every `evidenceFrame` is asserted to exist on disk**; the
disclaimer about uncalibrated confidence is present; the refusals to infer
emotional state and filming location are present; every credit entry has a
licence and version; attribution text exists wherever attribution is required;
OpenStreetMap is credited under ODbL; no third-party music appears anywhere.

## 2. End-to-end — `tests/e2e/experience.spec.ts`

Playwright against the **static export**, not the dev server, so the tests
exercise what actually deploys. Desktop Chrome and a Pixel 7 profile.

Covers the conditions that break cinematic sites in the wild:

| | |
|---|---|
| **No WebGL** | `getContext` stubbed to null — the designed fallback must hold and nothing may crash |
| **Dead tile service** | every request to `tiles.openfreemap.org` aborted — the neighbourhood scene must still hold the frame |
| **Reduced motion** | `prefers-reduced-motion: reduce` emulated through a full launch |
| **Blocked autoplay** | starts muted, with an obvious control carrying correct `aria-pressed` |
| **Keyboard only** | skip link is the first tab stop; the film is reachable and operable by keyboard alone |
| **Scene sweep** | keys 1-6 pressed in sequence, asserting **zero page errors** |
| **Determinism** | screenshot at 50.5 s, move away, return — the two buffers must be byte-identical |
| **Privacy** | the rendered page is scanned for coordinates; only the public Badalona reference may appear |
| **Metadata** | Open Graph title and image, document title, required attributions in the footer |
| **Accessibility** | one `h1`, sensible heading order, alt text on every image, a screen-reader transcript of the full narration |
| **Audio actually plays** | not just `currentTime > 0` — six seconds of wall clock must buy four seconds of playhead, while the number of seeks issued to the element stays under 20. An element that is being dragged back to the start every frame clears the old bar and is silent; this one it does not clear |

## 3. Performance — `tests/performance/measure.mjs`

Measured with real Core Web Vitals observers on two profiles: desktop, and a
Pixel 7 with 4× CPU throttling and ~Fast-3G network.

Budget for the **lightweight landing experience** (the immersive film is
progressive enhancement and is allowed to cost more):

| Metric | Budget |
|---|---|
| LCP | under 2500 ms |
| CLS | under 0.1 |
| First-load JS | under 200 kB |

The measured figures are in `output/reports/performance.json`.

Design decisions that protect these numbers:

- Three.js and MapLibre are **dynamic imports** — neither is in the initial
  bundle. First-load JS is 117 kB.
- Fonts are **self-hosted at build time** by `next/font`, so there is no
  render-blocking CDN request and no font-swap layout shift.
- `useWebGLSupport` returns `null` while unknown so the hero holds its layout
  instead of flashing a fallback and replacing it — which would have cost CLS.
- Only one heavy renderer is mounted at a time; `SceneController` unmounts the
  others.

## 4. Video QA — `pipelines/validate/validate.mjs`

19 automated checks on the delivered MP4. Full results in
`output/reports/video-qa.json`.

- Container: H.264 video, AAC stereo audio, `yuv420p`, faststart
- Dimensions exactly 1080×1920
- Duration inside the 45-60 s brief **and** within 1 s of the timeline
- `blackdetect` — no black frames in the body (head and tail fades allowed)
- `freezedetect` — no unintended frozen sequences (the reveal hold is expected)
- `volumedetect` — no clipping, and audibly above −32 dB mean
- `silencedetect` — no gap longer than 3.5 s
- Subtitles exist, match the timeline count, never overlap, end inside the
  film, and stay under 46 characters per line

**A guard the pipeline now enforces.** `capture.mjs` writes a
`CAPTURE_COMPLETE` marker only after the final frame lands, and `encode.mjs`
refuses to run without it. This exists because of a real incident: the
previous run's 1 620 frames are still on disk while the next capture starts
up, so "the right number of files exist" proves nothing. An encode kicked off
in that window produced a film from the *old* capture — complete with a
caption bug that had already been fixed — and nothing complained. The frame
count looked perfect in every log.

**Failures the video QA caught, all real:**

1. **`yuvj420p` instead of `yuv420p`.** JPEG frames decode full-range, and that
   tag survived into the output. Social platforms re-interpret it as limited,
   which crushes blacks on a film that is mostly dark. Fixed with an explicit
   `in_range=full:out_range=tv` conversion and bt709 tagging.

2. **A frozen first second.** The camera held still for 2.6 s before the
   descent began, so the opening was a genuinely static frame — it read as a
   broken video, not a dramatic pause. Fixed by rotating the planet, with the
   rate decaying exponentially so there is no visible moment where the motion
   switches off as the dive takes over. The beacon rides inside the rotating
   group and the camera's longitude is offset by the same angle, so it stays
   locked on the real Badalona coordinate.

Both are the kind of thing that ships unnoticed without automated checks.

## 5. Visual QA — `tests/visual/capture-matrix.mjs`

Screenshots the landing page and all six scenes across seven viewport and
preference combinations (desktop, laptop, tablet, Pixel 7, 360 px phone,
reduced-motion, and the 9:16 film frame), builds a contact sheet per case, and
fails if any viewport has **horizontal overflow** or logs a page error.

## Known gaps

Stated plainly rather than left for someone to discover:

- **No WebKit or Firefox run.** Neither browser was installed on the build
  machine and the brief ruled out unnecessary downloads. The Playwright config
  accepts them; `pnpm exec playwright install webkit firefox` enables it.
- **No Lighthouse score.** Core Web Vitals are measured directly with
  `PerformanceObserver`, which is the same data Lighthouse reports for those
  metrics, but the accessibility and best-practice audits were not run.
- **No automated axe/WCAG audit.** Accessibility is covered by hand-written
  assertions (headings, alt text, focus order, transcript, reduced motion),
  not by a rules engine.
- **Visual regression is review-by-eye**, not pixel diffing against a baseline.
  The determinism test makes adding golden-image diffing straightforward.
- **No real-device testing.** Mobile coverage is emulated profiles only.
