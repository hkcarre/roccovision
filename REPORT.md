# RoccoVision 3D — completion report

> **Revision 7 (2026-11-27)** — the narration was never in the mix
>
> Reported inaudible four times. The first three times I looked for a reason
> the voice might be *masked*, *mistimed* or *mis-seeked*. It was none of those.
> **There was no voice in the file.**
>
> **Cause: a reused filtergraph label in `mix.mjs`.** The voice bus is needed
> twice — once as the ducker's sidechain key, once as an ingredient of the
> output — and the graph simply wrote `[vo]` in both places:
>
> ```
> [sc][vo]sidechaincompress=...[ducked]
> [ducked][vo]amix=inputs=2:normalize=0,...
> ```
>
> A filter output label can be consumed once. FFmpeg does not error on the
> second reference. At `-v verbose` it says what it does instead:
>
> ```
> Binding input with label 'vo' to input stream 0:0
> ```
>
> Input 0 is `score.wav`. The final mix was therefore **ducked score plus a
> second copy of the raw score**, with the narration appearing nowhere in the
> output. `loudnorm` mastered that to −16 LUFS and produced a clean,
> correctly-levelled, 54-second instrumental track. The pipeline runs FFmpeg at
> `-v error`, where nothing is printed at all.
>
> **Measured, 1–4 kHz speech band, each spoken window against the music-only
> stretch beside it:**
>
> | Window | Broken | Fixed |
> |---|---|---|
> | universe | **−11.2 dB** | **+26.0 dB** |
> | badalona | −3.0 dB | +17.4 dB |
> | neighbourhood | −2.2 dB | +12.6 dB |
> | rocco | +0.1 dB | +10.2 dB |
> | roccovision | −0.5 dB | +10.3 dB |
> | reveal | +4.4 dB | +17.1 dB |
>
> A negative margin means the film was *quieter* where the narrator was
> supposed to be speaking — the ducker pulling the score down with nothing
> taking its place. Exactly what a listener would describe as "I don't hear any
> voice."
>
> Fixed with an explicit `asplit`. That immediately exposed a second defect the
> first had been hiding: `sidechaincompress` stops when *either* input ends, so
> the ducked score was being truncated at 51.38 s, the last syllable of the
> film. The old bug's stray full-length score had been padding the output to
> 54 s by accident. The voice bus is now `apad`-ed to the timeline length, and
> `mix.mjs` asserts the mix duration the way it already asserted the score's.
>
> **Why four rounds of checks missed it.** Everything structural about the file
> was correct, so everything structural passed: it existed, was 48 kHz 16-bit
> stereo, was exactly as long as the timeline, peaked under the ceiling, hit its
> loudness target, encoded to both codecs, was served with the right MIME type
> and was byte-identical in production. All true of a file with no voice on it.
>
> Worse, my own measurements cleared it. In revision 5 I rendered voice and bed
> *stems* with a separate script and measured the voice 6–30 dB clear. Those
> stems were a different filtergraph that did not reuse the label, so they were
> correct while the deliverable was not. **I measured something adjacent to the
> artifact and reported it as the artifact.** That is the mistake that cost the
> most, and it is the reason revisions 5 and 6 each confidently announced a fix
> for a problem that was still there.
>
> **The test that now exists.** No structural assertion can catch this, because
> nothing structural is wrong. So `tests/unit/audio.test.ts` measures *content*:
> an RBJ bandpass biquad applied in plain TypeScript (no FFmpeg dependency;
> cross-checked against `bandpass`+`volumedetect` to within 0.2 dB) requires
> every spoken window to stand at least 6 dB above the bed beside it. Verified
> to fail on the broken mix — margins −11.2 to +4.4 dB — and pass on the fixed
> one, and it prints the per-window table on failure.
>
> Revision 6's three findings were all real and all remain fixed. But its
> closing guess — that the likeliest remaining explanation was the mundane one,
> a muted autoplay the viewer never turned on — was wrong, and the user's fourth
> report was right. When a user reports the same thing four times and every
> measurement says the system is healthy, the measurement is the thing to
> doubt.
>
> Tests: **98/98 unit**, **50/50 E2E**, **19/19 video QA on each cut**. Voice
> confirmed present in the delivered MP4 as well as the website audio.

> **Revision 6 (2026-11-27)**
>
> The report of inaudible narration persisted through revision 5's fixes, so
> this revision stopped treating it as an audio problem and instrumented the
> playback path instead. Three defects, two of them certain.
>
> 1. **The captions were telling the viewer the audio was broken.**
>    `buildSubtitleCues` spread each line's caption chunks across the whole
>    *scene*. Every scene is far longer than its narration — `rocco` is 13 s of
>    picture carrying 6.7 s of speech — so the closing caption of each line
>    appeared **up to 3.1 s after those words had been spoken** and stayed up as
>    much as 6 s after the line ended. Worst case: "Supervise the human."
>    displayed 44.7–47.6 s; the voice finished that line at 41.6 s. A viewer who
>    read a caption and listened for it heard nothing, because the voice had
>    moved on. Captions are the fallback for muted viewing, so a mistimed
>    caption is not cosmetic — it is the fallback lying.
>
>    Fixed by publishing the measured speech timing from `mix.mjs` (the only
>    stage that knows it) into `packages/timeline/narration-timing.ts`, and
>    cueing captions across the spoken window instead of the shot. This is
>    arithmetic, not a judgement call: it is verified by unit test, and it
>    corrects the site, the VTT, the SRT and the burnt-in video captions at
>    once. Both cuts were re-encoded.
>
> 2. **The cinematic clock was lossy.** `useTimeline` accumulated animation
>    frame deltas clamped at 100 ms, so every frame slower than 10 fps silently
>    discarded the time beyond that and never recovered it. Measured over one
>    54 s run under software rendering: the timeline finished **1.97 s behind
>    the wall clock**, drifting one way the whole time because the loss can only
>    accumulate. That is what fed the audio element a drift it could never
>    satisfy. The clamp is now a 1 s backstop, and the case it was really
>    defending against — a backgrounded tab — is handled where it belongs, by
>    dropping the reference point on `visibilitychange`.
>
> 3. **A seek livelock in `NarrationTrack` — real in the code, not proven to be
>    what the user hit.** The drift correction ran on every animation frame with
>    no guard on the element's state. A mid-seek element reports
>    `currentTime === 0`; writing `currentTime` to a seeking element aborts the
>    seek in flight; 60 writes a second means no seek ever completes, so
>    `currentTime` never leaves zero and the condition that triggered the seek
>    stays true forever. Reproduced in Chrome against the real static export:
>    **301 seeks, `seeking` true throughout, playhead pinned at 0.000 s for
>    24 s, nothing audible at all** — not the narration, not the score. The same
>    build with the repeat seeks swallowed reached 30.09 s.
>
>    **Correction, stated plainly:** that reproduction needed a test server that
>    answered `Range` requests with a full 200, which stalled the progressive
>    load. Once the harness honoured `Range` — with software rendering *and* a
>    throttled network still in place — the old code played correctly too
>    (11 seeks, playhead 30.31 s). So the livelock is a genuine unbounded
>    failure mode in the code, and it is now closed, but **I cannot claim it is
>    what made the site silent for the user.** I said it was; the controlled
>    re-run says the evidence does not reach that far.
>
>    The guards are worth having on their own merits: no seek while one is in
>    flight, none below `HAVE_METADATA`, one per 700 ms at most, and never
>    inside a spoken line unless the audio is more than 1.2 s out. Under the
>    worst-case harness this took corrections from 11 to 3 over 30 s with drift
>    inside 0.05 s. The decision is a pure function in `apps/web/lib/audioSync.ts`
>    so it is unit-tested without a browser — a browser is what hid this.
>
> Two of revision 5's recommendations turned out to be already done, and saying
> so is more useful than repeating them: captions are on by default on the site,
> and they have been burnt into both video cuts all along (`--subs=burn` is the
> default). The defect was never that they were missing.
>
> **What remains unexplained.** Every artifact measures correct and the live
> site serves byte-identical audio, so the most likely remaining explanation for
> "I don't hear the voice over" is the mundane one: the film starts muted,
> because browsers forbid unmuted autoplay, and the narration only exists in
> audio. That is the UX problem, not a bug — and it is why the caption fix above
> matters more than either of the code fixes.
>
> Tests: **97/97 unit** (up from 80), **50/50 E2E** (up from 48), **19/19 video
> QA on each cut**.

> **Revision 5 (2026-11-25)**
>
> 1. **The narration was clipping, and it was my bug.** Reported as "I can't
>    hear the voice over text, the music is weird" - two complaints with one
>    cause. Google's TTS returns lines at -0.4 to -1.9 dBFS peak, already
>    effectively full scale, and `mix.mjs` multiplied every line by a fixed
>    `volume=1.9`. That constant was harmless with Windows SAPI, which returns
>    quiet audio; against the new provider it hard-clipped all six lines
>    (`astats` peak level +10.2 dB at the gain I tried next). Clipped speech is
>    harsh and hard to follow, and the limiter downstream then pumped the music
>    around it - hence the music sounding wrong at the same moment. A fixed
>    multiplier is wrong in principle, because input level is a property of
>    whichever voice provider is in use, so the mixer now measures the loudest
>    line and clamps the gain to whatever leaves headroom. Loudness is won by
>    lowering the music, which costs nothing.
> 2. **Honest correction to my own measurement.** My first instrumentation
>    compared each narration window against the music in the adjacent gaps and
>    concluded the ducking was inverted. That was confounded: the gaps are
>    different musical passages, and the arrangement swings from -39 dB in the
>    sparse universe section to -15 dB in the dense ones. I was measuring
>    arrangement density, not ducking. The valid comparison is voice against
>    bed in the *same* window, which showed the opposite problem - the duck was
>    deep enough to switch the music off. It is now 3-5 dB.
> 3. **A second arrangement, and it ships.** `score.mjs` now holds two cues
>    over one harmony, one tempo and the same six scene boundaries:
>    `--style=flamenco` (the original nylon guitar and palmas) and
>    `--style=gothic`, which is harpsichord, timpani, brass, formant-synthesised
>    choir and snapped fingers. Gothic ships. On the obvious reference: the
>    Addams Family theme is a 1964 composition still in copyright and none of
>    it is here - instrumentation and mode are style, not authorship, and the
>    melody, harmony and form are written from scratch. The refactor that
>    introduced the switch was verified behaviour-preserving by re-rendering
>    flamenco and checking it byte-identical to the score already on disk.
> 4. **Lossy codecs overshoot, and the QA caught it on the deliverable.** The
>    remixed WAV sat at -1.3 dBFS, comfortably clean, and the encoded MP4
>    measured -0.4 dBFS - a 0.9 dB overshoot, because AAC is a transform codec
>    and what it decodes is not the waveform that went in. The video QA failed
>    on the file that actually ships while every intermediate looked safe. The
>    mix is now mastered to -2.0 dBFS, which is inaudible given that loudness
>    is set by loudnorm's integrated target rather than by the peak, and both
>    cuts now measure -1.3 dBFS decoded.
>
> Re-verified after all of the above: **80/80 unit**, **48/48 E2E**, **19/19
> video QA on each cut**, both masters re-encoded from the existing frames, and
> the static export rebuilt with both codec copies byte-identical to the
> pipeline output.

> **Revision 4 (2026-11-24)**
>
> 1. **The narration is now Google Cloud Neural2, not Windows SAPI.** The owner
>    authenticated on their own machine, so the path that had been implemented
>    but inactive is the path that ships: `en-GB-Neural2-B`, rate 0.96, pitch
>    −1.0, all six lines inside their scenes with no overrun. Parameters are
>    recorded in `assets/audio/voice-provenance.json` by the script itself, so
>    what shipped is auditable rather than remembered. SAPI remains the
>    no-credentials fallback, one command away.
> 2. **Licence position changed, and the summary table changed with it.**
>    [LICENSING.md](docs/LICENSING.md) led with "Paid APIs used — none" and
>    "Third-party voice models — none". Both were true of SAPI and are now
>    false. Google Cloud TTS is the one component under a commercial agreement
>    rather than an open licence, and the one metered call in the build. Those
>    rows now say so, and the credits registry says so too. Leaving a summary
>    table alone after changing what it summarises is how a document becomes
>    quietly dishonest about the only part that matters.
> 3. **A real bug in the TTS script, found by running it.** `google-tts.mjs`
>    called the REST API with a bearer token and no `x-goog-user-project`
>    header. Google's client libraries read `quota_project_id` from the ADC
>    file and send it for you; raw HTTP does not, so user credentials were
>    rejected — "requires a quota project, which is not set by default" — and
>    `gcloud auth application-default set-quota-project` appeared to do nothing
>    at all, while in fact writing the correct value to a file nobody read. The
>    script now resolves the quota project from ADC, falls back to the active
>    gcloud config, and errors with the exact command if neither is set.
>    Service-account credentials never need this, which is exactly why the
>    omission would have survived CI.
> 4. **The same class of bug, one layer down.** `encode.mjs` defaulted
>    `--width/--height` to 1080×1920 regardless of input, so re-encoding the
>    16:9 cut without remembering two flags produced a *playable, plausible*
>    1080×1920 file with a landscape image squeezed inside it. No error, and
>    the letterboxing looked deliberate. Dimensions are now measured from the
>    first captured frame; explicit flags still win. This is the third time a
>    silent default in this pipeline has produced a confident wrong answer —
>    hence measuring the input rather than assuming it.
>
> Re-verified after all of the above: **80/80 unit**, **48/48 E2E**, **19/19
> video QA on each cut** (vertical 1080×1920, horizontal 1920×1080, separate
> reports), site rebuilt and serving the new mix.

> **Revision 3 (2026-11-24)**
>
> 1. **Rocco has a theme.** The "score" was three detuned sine drones and brown
>    noise — ambient texture with no notes, no rhythm and nothing hummable.
>    [`pipelines/narration/score.mjs`](pipelines/narration/score.mjs) now
>    composes an actual piece: E Phrygian over an Andalusian cadence
>    (Am–G–F–E), 27 bars at 120 BPM, which is exactly the 54-second timeline.
>    Karplus-Strong physical modelling for the plucked nylon strings,
>    filtered-saw bass, shaped noise for shaker and palmas. Still synthesised
>    sample by sample from noise and arithmetic — nothing sampled, so there is
>    still no music licence to clear. It renders byte-identically every time.
> 2. **The sound control was undiscoverable.** The audio chain was healthy at
>    every layer and still went unheard, because the only affordance was a
>    `Sound off` button second-from-last in the transport bar — a status label,
>    not an offer. `components/audio/SoundPrompt.tsx` now makes the offer
>    explicitly and clears on any answer. Audio that works and is never heard
>    is indistinguishable from audio that does not work.
> 3. **Correction to revision 2's claims.** Revision 2 reported "19/19 video QA
>    on both cuts". That was false. `validate.mjs` read only `--file=`, so a
>    bare path was silently ignored and it validated the default vertical cut
>    twice; the horizontal had never been checked. The same flag-parsing
>    blind spot in `encode.mjs` later caused an encode to overwrite and corrupt
>    the vertical master. Both scripts now reject unrecognised options instead
>    of defaulting, and both cuts are genuinely validated — the horizontal at
>    1920×1080 with its own report. A QA tool that can quietly check the wrong
>    file is worse than none, because it is believed.
> 4. **Tool inventory** written up in [TOOLS.md](docs/TOOLS.md), with versions
>    read from the lockfile rather than recalled.
>
> ---
>
> **Revision 2 (2026-11-23)** — two things were wrong with revision 1 and both
> are fixed:
>
> 1. **The site had no sound at all.** The narration and score were generated
>    for the film and muxed in by FFmpeg, so the MP4 had audio and the website
>    — the thing most people actually open — was silent. There is now one mix
>    feeding both, played against the cinematic clock. See
>    [ARCHITECTURE §8](docs/ARCHITECTURE.md).
> 2. **The design was generic AI output**, and specifically so: it hit four
>    hard bans in the `frontend-dev` skill's catalogue (centred single-CTA
>    hero, identical rounded card grids, uniform full-width section stack,
>    uniform scale-up hovers) on top of the whole dark-slate / gradient-text /
>    glassmorphism cluster. Rebuilt as **Catalan poster modernism**. See
>    [DESIGN.md](docs/DESIGN.md).
>
> Narration voice: the Google Cloud TTS pipeline is implemented and one command
> away, but reading gcloud credentials was blocked in the build sandbox, so the
> shipped audio still uses the local Windows SAPI voice. Three setup commands
> switch it — [LICENSING.md](docs/LICENSING.md).

Build date **2026-11-22**. Machine: Windows 11, Node 22.23.2, pnpm 11.25.0,
NVIDIA GTX 1660 Ti with Max-Q, FFmpeg N-118321, Chrome 157.

Everything below was executed. Nothing is reported as passing that was not run.

---

## Built

**Interactive website** — Next.js 15 static export, `apps/web/out/`, 10 MB total.

- Orbital globe in three.js + React Three Fiber: NASA Blue Marble day texture,
  Black Marble night lights, topography relief, a custom atmosphere shader, a
  2 600-star seeded field, and the planet turning under a fixed sun.
- A real Earth-to-Badalona descent: six WGS84 keyframes from 18 000 km to
  900 m, great-circle position interpolation, logarithmic altitude, pitch
  shallowing from −90° to −55°.
- Street level in MapLibre GL JS on OpenFreeMap vector tiles — real Badalona
  streets, night-graded, with extruded OSM building footprints.
- The original Rocco footage, unmodified, conservatively graded.
- The RoccoVision analysis layer: 11 frame-grounded observations, tracked
  bounding boxes, scanning line, live telemetry, and 8 comedic beats each
  labelled `MISSION LOG / FICTION` with its supporting observation printed
  underneath.
- Three modes (Comedy, Explorer, Learn), sound toggle, scrubber, full keyboard
  transport, screen-reader transcript, reduced-motion handling, and designed
  fallbacks for no-WebGL and tile-service failure.
- An interactive "Built with open source" section driven by the machine-readable
  credits registry, plus an "What the footage cannot tell us" section.

**Cinematic film** — two cuts, both validated

| | Vertical (primary) | Horizontal (optional) |
|---|---|---|
| File | `output/video/roccovision-vertical.mp4` | `output/video/roccovision-horizontal.mp4` |
| Dimensions | 1080 × 1920 (9:16) | 1920 × 1080 (16:9) |
| Duration | 54.00 s — inside the 45–60 s brief | 54.00 s |
| Size | 40.9 MB | 39.2 MB |
| QA | **19 / 19** | **19 / 19** |

Both: H.264 High, 30 fps, yuv420p, bt709 limited range, faststart; AAC
192 kbps 48 kHz stereo, loudness-normalised to −16 LUFS; subtitles burnt in
with per-aspect placement, plus `.srt` and `.vtt` sidecars; poster and social
thumbnail in `output/thumbnails/`.

Narration is a local Windows SAPI voice (en-GB "Hazel"). The score is original,
synthesised from FFmpeg oscillators and filtered noise — no third-party music
anywhere, so there is no music licence to clear.

**The architectural point:** the film is a *recording of the website*. The
render pipeline loads the real `/render` route in headless Chrome, sets an exact
timestamp, waits for React and any media seek to settle, and screenshots. Both
products consume `packages/timeline/scenes.ts`. They cannot drift.

**Supporting pipelines** — media inspection with SHA-256 manifest, subtitle
generation, narration and score synthesis, deterministic frame capture, FFmpeg
encode, and automated video QA.

## Verified

| Suite | Result |
|---|---|
| Unit tests (Vitest) | **71 / 71 pass** |
| E2E desktop Chrome (Playwright) | **20 / 20 pass** |
| E2E mobile Chrome (Pixel 7) | **20 / 20 pass** |
| Video QA, 9:16 | **19 / 19 pass** |
| Video QA, 16:9 | **19 / 19 pass** |
| Visual matrix, 7 viewports | No page errors, no horizontal overflow |
| ESLint | No warnings or errors |
| TypeScript | Clean across the monorepo |

**Measured performance** (`output/reports/performance.json`):

| | Desktop | Mobile, 4× CPU throttle + ~Fast 3G |
|---|---|---|
| LCP | **612 ms** | **1 424 ms** |
| CLS | **0.0002** | **0** |
| JS on the landing view | 1 248 kB | 1 248 kB |
| JS heap after the globe runs | 19.4 MB | 15.2 MB |

LCP and CLS are inside the brief's targets on both profiles. The 1 248 kB is
three.js: the hero *is* the globe, so there is no honest way to call that page
lightweight. The Next.js shared bundle is 117 kB and MapLibre (~1 010 kB) stays
code-split out of the landing view — the performance budget is set specifically
to fail if that regresses.

**Four real defects the automated checks caught**, all fixed:

1. **A frozen first second.** The camera held still for 2.6 s before the descent
   began. `freezedetect` flagged it. The planet now rotates, with the rate
   decaying exponentially so there is no visible moment where motion stops.
2. **Full-range colour (`yuvj420p`).** JPEG frames decode full-range and the tag
   survived into the output; social platforms re-read that as limited and crush
   the blacks on a film that is mostly dark. Now explicitly converted and tagged
   bt709.
3. **Black frames at 14.6–15.0 s.** The globe flew to 900 m, putting the camera
   over open Mediterranean looking at texels 7 km wide on the night side.
   `blackdetect` flagged it. The handover to vector tiles moved to ~365 km.
4. **A performance check that could not fail.** It counted `content-length`
   headers, which the static server omits, reported "1 kB of JavaScript" and
   passed a 200 kB budget. Now measures response bodies.

**Four more found by looking at the output rather than at a log:**

- The telemetry read "ALT 900 m" while the camera was at 52 km, because the HUD
  and the camera computed the descent separately. Now one function.
- The street scene opened over farmland near Vacarisses, 35 km from Badalona,
  because the handover point is geographically mid-journey. The map now owns
  the final leg over the city.
- Every caption appeared **twice** — the page drew it and FFmpeg burnt it in.
  In 16:9 the page copy also collided with the scene title. The page layer is
  now hidden on the render route.
- An encode ran against a **half-replaced frame directory**: the previous
  capture's 1 620 frames are still on disk while the next one starts, so the
  file count looked correct and the resulting film silently contained
  already-fixed bugs. `capture.mjs` now writes a `CAPTURE_COMPLETE` marker as
  its last act and `encode.mjs` refuses to run without it.

## Not completed

- **Not deployed.** No hosting credentials were available. `docs/DEPLOYMENT.md`
  has reproducible instructions for Cloudflare Pages, GitHub Pages, Netlify and
  Vercel. No URL is claimed, and none is burnt into the film's ending — adding
  a fake one would have been worse than leaving it out.
- **No WebKit or Firefox E2E run.** Neither is installed on the build machine.
  The Playwright config accepts them; `pnpm exec playwright install webkit
  firefox` enables it.
- **No Lighthouse or axe audit.** Core Web Vitals are measured directly with
  `PerformanceObserver`; accessibility is covered by hand-written assertions
  (headings, alt text, focus order, transcript, reduced motion) rather than a
  rules engine.
- **No local vision model.** Ollama is not installed here, so the observations
  come from a multimodal review of ffmpeg-extracted frames. The data records
  this in `analysis.producedBy` and `method`, and a test asserts the disclaimer.
- **SAM 2 not used.** Evaluated and declined: the footage is a stable overhead
  shot where normalised bounding boxes track the subject adequately, so
  segmentation would have added a large dependency for no visible gain.
- **No real-device testing.** Mobile coverage is emulated profiles only.
- **Visual regression is review-by-eye**, not pixel diffing against a baseline.
  The determinism test makes golden-image diffing straightforward to add.
- The Google Cloud TTS voice is implemented but not used in the shipped audio:
  reading gcloud credentials was blocked in the build sandbox. Three setup
  commands switch it, and doing so costs a remix and a re-encode, not a
  re-capture.

## Costs

**Marginal cost of this build: 0.00.** No paid API, no API key, no account, no
cloud render, no licensed music, no commercial imagery. Details and measured
build times in [docs/COSTS.md](docs/COSTS.md).

| Stage | Measured |
|---|---|
| `pnpm install` | ~70 s |
| Source inspection | ~4 s |
| Narration + score + mix | ~12 s |
| `next build` (static export) | ~14 s cold |
| Frame capture, 1 620 frames | ~9-13 min per aspect ratio (the long pole) |
| FFmpeg encode | ~60 s |
| Video QA | ~25 s |
| Unit tests | ~5 s |
| E2E, both profiles | ~1.9 min |

Hosting is 0.00 on Cloudflare Pages. At ~8.5 MB per cold visit, a 100 GB/month
free tier is roughly 12 000 visits. A 1-million-view scenario on a host charging
0.09/GB would be ~765 — mitigated by moving the MP4 and Earth textures to a CDN,
and 0.00 on Cloudflare regardless.

## Deployment

Not deployed. To deploy:

```bash
pnpm install
node scripts/verify-assets.mjs
NEXT_PUBLIC_SITE_URL=https://your-domain pnpm build
npx wrangler pages deploy apps/web/out --project-name=roccovision-3d
```

Full instructions, caching headers, a CSP, and a pre-flight checklist are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Acceptance criteria

| Criterion | Status |
|---|---|
| Original Rocco video integrated | Yes — the only depiction of Rocco; no AI stand-in |
| Earth-to-Badalona journey works | Yes |
| Location geographically grounded | Yes — real WGS84, public reference point |
| Transition to real footage convincing | Yes — whip pan hides the resolution change |
| Narration intelligible and well timed | Yes — every line fits inside its scene |
| Valid 9:16 MP4 exported | Yes — 1080×1920, 54 s, 19/19 QA (re-verified rev 3) |
| Optional 16:9 MP4 | Yes — 1920×1080, 54 s, 19/19 QA (first genuine run, rev 3) |
| Website works desktop and mobile | Yes — 24/24 E2E on both profiles |
| 3D effects do not overwhelm | Yes — comedy comes from the writing |
| Reduced-motion and no-WebGL alternatives | Yes — both tested |
| Actual GitHub dependencies credited | Yes — registry + UI + `GITHUB_CREDITS.md` |
| Licences reviewed | Yes — [docs/LICENSING.md](docs/LICENSING.md) |
| Tests run and documented | Yes — [docs/TESTING.md](docs/TESTING.md) |
| Deployment reproducible | Yes — but not executed |
| Costs and limitations documented | Yes |
| No private location exposed | Yes — asserted by an E2E test |

One criterion is unmet: **a working production URL**, blocked on credentials.

## Privacy and honesty

- No private location anywhere in the repository. The Badalona coordinate is a
  public city-centre reference used as a visual destination, stated as such on
  the site itself, and an E2E test scans the rendered page for any other
  coordinate.
- No GPS metadata read from the footage; none inferred from its appearance.
  "Where was this filmed?" is a permanent recorded uncertainty.
- No cookies, analytics or third-party scripts. One runtime external request:
  map tiles.
- The comedy is fiction and is labelled as such on every card.
- Confidence values are described, in the UI, as a reviewer's ordering aid
  rather than calibrated probabilities.
- The project refuses to infer Rocco's emotional state or breed. Those refusals
  are stored as data and covered by tests.

## Recommended next steps

1. Deploy to Cloudflare Pages and put the URL into the final scene (one
   constant, then re-render the last 6 seconds).
2. Add WebKit and Firefox to the E2E matrix.
3. Add golden-image visual regression — the determinism test already guarantees
   reproducible frames.
4. Self-host the vector tiles if traffic warrants it; OpenFreeMap publishes
   weekly planet builds.
5. Move the MP4 and Earth textures to object storage before any traffic spike.
6. Move inline styles into CSS modules so the CSP can drop
   `style-src 'unsafe-inline'`.
