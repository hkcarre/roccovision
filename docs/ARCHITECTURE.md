# Architecture

RoccoVision 3D is two products built from one source of truth: an interactive
website and a 54-second vertical film. The film is a *recording of the
website*, not a separate render — that constraint drives most of what follows.

---

## 1. The single timeline

```
packages/timeline/scenes.ts     <- six SceneDefinitions, 54 000 ms total
        |
        +--> apps/web                  (interactive playback)
        +--> pipelines/render/capture  (deterministic frame capture)
        +--> pipelines/narration       (voiceover placement, score envelope)
        +--> pipelines/validate        (QA assertions)
```

Every timing decision — scene length, which renderer owns the frame, which
slice of the original footage plays, caption text, music intensity — lives in
one typed array. Nothing downstream re-states it.

The Node pipelines import the same TypeScript via
`pipelines/lib/load-timeline.mjs`, which bundles the package with esbuild at
run time. Duplicating the data in a JSON file would have been simpler for about
a week, and then the film and the site would have drifted.

## 2. Three rendering concerns, never two at once

| Concern | Technology | Owns |
|---|---|---|
| Geospatial, orbital | three.js + React Three Fiber | Earth, atmosphere, starfield, descent camera |
| Geospatial, street | MapLibre GL JS + OpenFreeMap vector tiles | Badalona streets, 3D building extrusions |
| Real world | HTML `<video>` | The original Rocco footage, untouched |
| Analysis + effects | React DOM + 2D canvas | RoccoVision HUD, particles, transitions |

`components/cinematic/SceneController.tsx` mounts exactly one heavy renderer at
a time and unmounts the others. The globe and the vector map never run
simultaneously. On the GTX 1660 Ti this was built on, running both was the
difference between a smooth descent and a stuttering one.

## 3. Decision record: why not CesiumJS

The brief specified CesiumJS. We built the globe in three.js instead. The
reasoning, recorded honestly:

**What we checked.** Cesium's high-resolution imagery and world terrain are
delivered through Cesium ion, which requires an account and an access token,
and its free tier carries usage limits. Without a token, Cesium falls back to a
very limited imagery set. The brief also required *no paid APIs*, *keyless
operation* and *static hosting* — and told us to verify availability and key
requirements rather than assume them.

**What we chose.** A custom three.js globe using NASA Blue Marble and Black
Marble textures (public domain), with real WGS84 coordinate maths in
`packages/geospatial`, handing over to MapLibre GL JS at about 365 km.
MapLibre is explicitly named in the brief's approved stack.

**What this buys.**

- No API key anywhere in the project, so the repository clones and runs.
- 117 kB first-load JS; Cesium's engine bundle is an order of magnitude larger
  and needs its Workers/Assets/ThirdParty directories copied into the static
  output.
- Complete control of the atmosphere shader, terminator and grading, which is
  where the cinematic quality actually comes from.
- Deterministic rendering for frame capture.

**What this costs.**

- No real terrain elevation. The descent is over a sphere, not a heightmap.
- No globe-scale streaming imagery. The descent relies on a single 5400×2700
  texture — about 7 km per texel — so the globe stops carrying useful detail
  from roughly 365 km down, and the vector map takes over there.

  Finding that boundary took three passes and an automated QA failure. The
  first cut flew the globe all the way to 900 m, which put the camera over
  open Mediterranean looking at texels 7 km wide on the dark side of the
  terminator. `blackdetect` flagged it, correctly, as black frames. The
  handover altitude now lives in one constant,
  [`lib/descent.ts`](../apps/web/lib/descent.ts), with the reasoning attached.

If photoreal terrain at 10 km becomes a requirement, Cesium with an ion token
is the right answer and `GlobeScene.tsx` is the only component that changes.

## 4. The descent is real geography

`packages/geospatial/camera-path.ts` defines six keyframes from low Earth orbit
(18 000 km) to Badalona (900 m). Between them:

- **Position** uses great-circle interpolation (`slerpLatLon`). A naive lat/lon
  lerp drifts visibly at these latitudes.
- **Altitude** is interpolated *logarithmically*, so each order of magnitude
  gets roughly equal screen time. This is the single thing that makes an
  18 000 km fall read as continuous motion instead of a zoom.
- **Pitch** shallows from −90° to −55° as we descend, bringing the horizon into
  frame.

`CameraController.ts` converts that geographic state into a three.js camera
position, building a local north/east/up frame at the target and backing the
camera off along the bearing. Near and far planes track altitude, or depth
precision collapses at street level.

## 5. Determinism, and why the film is trustworthy

`/render` mounts the same `CinematicPlayer` the website uses. `useTimeline`
reads `window.__roccoRender.ms` instead of the wall clock when it is present.
Playwright sets a timestamp, waits for React to commit and the video to finish
seeking, and screenshots.

Everything that animates is a pure function of that timestamp:

- Starfield — seeded PRNG (mulberry32), generated once.
- Beacon pulse, HUD sweep, telemetry — derived from the timeline clock.
- Particle field — accepts an explicit `time` prop in deterministic mode.
- Source video — paused and seeked frame-exactly rather than played.

`tests/e2e/experience.spec.ts` asserts this: screenshot at 50.5 s, move away,
return, and the two buffers must be byte-identical.

## 6. Degradation is designed, not accidental

| Failure | Behaviour |
|---|---|
| No WebGL | `StaticFallback` — a composed CSS planet and street grid, not an error |
| Tile service down | Same fallback holds the frame; a 12 s timeout trips it |
| Autoplay blocked | Starts muted by default; an obvious control is always present |
| `prefers-reduced-motion` | Transitions collapse to fades, map pitch flattens, idle orbit freezes |
| Slow network | Three.js and MapLibre are lazy chunks; the landing view is 117 kB |

## 7. Repository layout

```
apps/web/              Next.js 15 app, static export, no server runtime
packages/timeline/     Scene definitions, caption generation, SRT/VTT
packages/geospatial/   Coordinates, geodesy, the descent path
packages/vision/       Observation schema + the frame-grounded observations
packages/credits/      Machine-readable dependency and licence registry
pipelines/inspect/     ffprobe media manifest, contact sheet, key frames
pipelines/narration/   Google TTS voiceover (SAPI fallback), synthesised score, subtitles
pipelines/render/      Playwright frame capture, FFmpeg encode
pipelines/validate/    Automated video QA
tests/unit/            Vitest - timeline, geodesy, schema, credits
tests/e2e/             Playwright - a11y, resilience, determinism
```

## 8. Sound

The first build had none. The narration and score were generated for the film
and muxed in by FFmpeg, so the exported MP4 had audio and the website — the
thing most people would actually open — was silent. The scene existed, the
captions existed, and nothing spoke.

The fix keeps one mix for both products:

```
packages/timeline (narration text, per-scene intensity)
        |
        +--> pipelines/narration/google-tts.mjs   (Google Cloud TTS)  <-- ships
        |    pipelines/narration/synthesize.mjs   (local SAPI fallback)
        |            |
        |            v
        +--> pipelines/narration/score.mjs        ("Rocco's Theme", synthesised;
        |                                             --style=gothic | flamenco)
        |            |
        |            v
        +--> pipelines/narration/mix.mjs          (ducking, loudnorm, limiter)
        |                                             the voice bus is apad-ed
        |                                             and asplit INTO BOTH the
        |                                             sidechain key and the
        |                                             output mix - writing the
        |                                             same label twice makes
        |                                             FFmpeg silently swap in
        |                                             input 0, which shipped a
        |                                             mix with no voice on it
                     |
                     +--> packages/timeline/narration-timing.ts     -> captions + player
                     +--> assets/audio/mix.wav                     -> FFmpeg mux (film)
                     +--> apps/web/public/media/roccovision-mix.m4a  -> <audio> (AAC: Safari, iOS)
                     +--> apps/web/public/media/roccovision-mix.webm -> <audio> (Opus: everything else)
```

`components/audio/NarrationTrack.tsx` plays that m4a against the cinematic
clock. The audio element is the **follower**, never the leader: the timeline
drives the picture and the track is nudged back into step. Letting audio lead
would mean the globe stuttering whenever the decoder hiccuped.

*When* a nudge is allowed is the subtle part, and it lives in `lib/audioSync.ts`
as a pure function so it can be unit-tested without a browser. The rules, in
order: never while a seek is already in flight, never below `HAVE_METADATA`
(both of those are how the element livelocks - writing `currentTime` to a
seeking element aborts the seek, and a mid-seek element reports 0, so a
per-frame correction can keep an element at zero forever), always follow a
deliberate scrub, at most one correction per 700 ms, and never inside a spoken
line unless the audio is more than 1.2 s out. The spoken lines come from
`narration-timing.ts`, measured by the mix rather than guessed from scene
lengths; the picture absorbs small drift, which nobody can see, instead of the
speech absorbing a seek, which everybody hears.

In deterministic capture the component is disabled outright — the film takes
its audio from FFmpeg, and a playing media element would only add
non-determinism to the frames.

Voice generation and mixing are separate stages on purpose. Changing the voice
is a regenerate, a remix and a re-encode; it never costs a re-capture.

### The second silence

Shipping `NarrationTrack` fixed the technical problem and not the actual one.
The reported symptom came back unchanged — "I can't hear the voices" — so the
chain was instrumented end to end:

| Boundary | Measured | Verdict |
|---|---|---|
| Mix on disk | 54.00 s, mean −14.2 dB, 14–20 dB hotter than the score in every scene window | voice present |
| Static export | `out/media/roccovision-mix.m4a` and `.webm`, both referenced by the built bundle | shipped |
| HTTP | 200, `audio/mp4`, 1 090 488 B, `Accept-Ranges: bytes` | served |
| Media element | `readyState 4`, `error null`, `muted false`, `currentTime` 0.945 → 3.421 | decoding and advancing |
| Exported MP4s | all three carry AAC at −14.2 dB | fine |

Nothing was broken. The player starts muted — correct, since browsers refuse
unmuted autoplay and nobody should be ambushed by a narrator — and the only
way to change that was a button reading `Sound off`, sitting second-from-last
in a crowded transport bar. It states the current state; it does not read as an
offer. A visitor hunting for sound scans straight past it.

**Audio that works and is never heard is indistinguishable from audio that does
not work.** `components/audio/SoundPrompt.tsx` now makes the offer explicitly,
once, in the centre of the frame, 900 ms after the first shot lands so it does
not read as a cookie banner. It clears on any answer — its own button, the
transport toggle, or `M` — and never returns, because being asked twice is
nagging. It is suppressed on `/render` so it is never burnt into a frame.

The lesson worth keeping: every check in that table was a check of the
*mechanism*. Not one of them would have failed if the feature were perfectly
built and completely undiscoverable, which is exactly what had happened. The
four tests in `tests/e2e/experience.spec.ts` under `sound` assert the
affordance, not just the pipeline.
