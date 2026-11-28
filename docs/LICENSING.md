# Licensing, attribution and privacy

Verified **2026-11-25**. The machine-readable source of truth is
[`packages/credits/sources.json`](../packages/credits/sources.json); this
document explains the reasoning behind the entries. None of this is legal
advice — re-verify before any commercial use.

---

## Summary

| | |
|---|---|
| Paid APIs used | **one** — Google Cloud Text-to-Speech, for the narration voice (metered, inside the free tier at ~1.2k characters/run) |
| API keys required | none — Google Cloud TTS authenticates through gcloud ADC, so no key exists to leak into client code |
| Commercial satellite imagery | none |
| Third-party music | none |
| Third-party voice models | **one** — Google `en-GB-Neural2-B`, used under the GCP terms, not an open licence |
| AI-generated depictions of Rocco | none |

The first and fifth rows read "none" in earlier revisions of this document,
and were true then: the voice was local Windows SAPI. Switching to Google's
neural voice on 2026-11-24 changed the licence position of exactly one
component, and leaving the summary table alone would have made this file
quietly dishonest about the only part of the project not under an open licence.
A fallback with no such dependency remains one command away.

## Code dependencies

| Project | Licence | Why it is here |
|---|---|---|
| Next.js | MIT | App framework, static export |
| React | MIT | UI runtime |
| three.js | MIT | Globe, atmosphere, starfield, particles |
| React Three Fiber / drei | MIT | React renderer for three.js |
| MapLibre GL JS | BSD-3-Clause | Street-level vector map |
| FFmpeg | LGPL/GPL depending on build | External CLI tool; not linked into the shipped app |
| Playwright | Apache-2.0 | Frame capture and E2E tests |
| Vitest | MIT | Unit tests |
| TypeScript | Apache-2.0 | Types |

All are permissive and none require attribution in the product UI. We credit
them anyway, in the "Built with open source" section, because that section is
part of the point.

## Map data — the important one

**OpenFreeMap** serves the vector tiles. Its public instance requires no API
key, no registration and states no request limits. The software is
BSD-2-Clause.

**The tiles are not the licence that matters.** They are built from
**OpenStreetMap** data, which is **ODbL 1.0**. That obliges us to:

- Credit "Data from OpenStreetMap contributors" wherever the map appears.
- Keep the attribution visible — it is rendered in the map control during the
  neighbourhood scene and in the site footer, and it is burnt into the film.
- Share alike if we were to distribute a derived *database*. We do not; we
  render pictures from it, which is a Produced Work.

> **Open-source software does not mean open data.** OpenFreeMap being
> BSD-licensed says nothing about the tiles it serves. The ODbL obligation
> comes from OpenStreetMap, upstream.

OpenFreeMap's public instance has **no published SLA**. `StreetScene.tsx`
treats it as best-effort: a 12-second timeout and a designed static fallback,
covered by an E2E test that aborts every request to the tile host.

## Imagery

**NASA Blue Marble / Black Marble**, public domain under NASA's media usage
policy. Attribution is not required but is given anyway ("Imagery courtesy NASA
Earth Observatory").

**Provenance note, stated plainly:** `eoimages.gsfc.nasa.gov` was unreachable
from the build machine, so the textures were taken from the `three-globe`
(MIT) example assets mirrored on jsDelivr. The upstream source is NASA Visible
Earth. Anyone re-verifying should fetch from NASA directly.

We use **no commercial satellite or street imagery**, and nothing was scraped.

## Audio

**Narration — as shipped** — Google Cloud Text-to-Speech, voice
`en-GB-Neural2-B`, speaking rate 0.96, pitch −1.0, generated 2026-11-24. The
exact parameters are recorded in
[`assets/audio/voice-provenance.json`](../assets/audio/voice-provenance.json),
written by the script itself, so whatever shipped is auditable rather than
remembered.

This is the one component under a **commercial agreement rather than an open
licence** — see "the Google Cloud TTS route" below, which states that position
plainly instead of letting the MIT/ODbL framing of everything else imply it.

**The fallback, and why it exists** — `pipelines/narration/synthesize.mjs`
uses Windows SAPI 5, voice "Microsoft Hazel Desktop" (en-GB). It needs no
account, no network and no credentials, and it is what the first several builds
of this project shipped.

Piper was the brief's suggestion. We checked it and chose SAPI for the fallback
instead, because the licensing question Piper raises is real: Piper's *code* is
MIT, but its *voice models* are separately licensed and vary one to the next.
Clearing a specific voice model's terms is a genuine piece of work, and the
brief warned against assuming the software licence covers the models. SAPI
voices ship as a component of an already-licensed operating system, which is a
shorter chain.

> **Caveat on the fallback:** SAPI is a sound basis for a personal project
> rendered on the owner's own machine. For broad commercial distribution,
> re-check the Windows licence terms or swap in a Piper voice with an explicit
> permissive licence. Either way the choice is isolated to one script, and
> reverting is a single command — `node pipelines/narration/synthesize.mjs`
> followed by a re-mix and re-encode. No frames need re-capturing.

**Score** — "Rocco's Theme", entirely original, composed and synthesised sample
by sample in [`pipelines/narration/score.mjs`](../pipelines/narration/score.mjs).

E Phrygian over an Andalusian cadence (Am–G–F–E), 27 bars at 120 BPM — exactly
the 54-second timeline. The shipped arrangement is harpsichord, timpani, brass,
choir and snapped fingers: Karplus-Strong physical modelling for the plucked
strings, subtractive synthesis for bass, brass and pad, formant filtering for
the choir, and shaped noise for the percussion.

The arrangement is in the kooky-gothic idiom, and that distinction matters
legally. The obvious reference — the Addams Family theme, Vic Mizzy, 1964 — is
still in copyright, and none of it appears here. Instrumentation and mode are
style, not authorship; the melody, harmony and form below are written from
scratch. The earlier nylon-guitar arrangement is still in the same file under
`--style=flamenco` and renders byte-identically to the version that shipped
before it.

**Nothing is sampled and no recording is used.** Every sound is computed from
noise and arithmetic, and the composition is written out as note data in that
file. There is no music licence to clear anywhere in this project, which is the
cheapest way to be certain.

> This replaced a v1 "score" of three detuned sine drones plus brown noise.
> That was ambient texture, not music — no notes, no rhythm, nothing hummable.
> The licence position was identical; the music was not.

## Fonts

Space Grotesk and JetBrains Mono, both **SIL Open Font License 1.1**,
self-hosted at build time by `next/font` — so no runtime request to a font CDN,
and no third party learns who visits the site.

## Rocco's footage and photographs

**All rights reserved by the owner.** Supplied for this project; not
redistributable without permission. They are the only depiction of Rocco
anywhere in the project.

## Privacy

This was treated as a hard constraint, not a checkbox.

- **No private location is stored anywhere in this repository.** The Badalona
  coordinate (41.4500 N, 2.2474 E) is a public city-centre reference point,
  chosen as a visual destination.
- **No GPS metadata was read from the footage**, and none was inferred from its
  appearance. `packages/vision/observations.ts` records "Where exactly was this
  filmed?" as an explicit, permanent uncertainty.
- **No walking route is depicted.** The map scene is a descent onto a public
  civic area, not a path.
- **No analytics, cookies or third-party trackers.** The only runtime external
  request is for map tiles.
- The site states all of this in plain language, in the "Geography" section,
  rather than burying it here.

An E2E test asserts that no coordinate other than the public Badalona reference
appears in the rendered page.

## Honesty about AI

- The comedic narration is **fiction** and is labelled as such in the interface
  on every card.
- The observations in `packages/vision/observations.ts` were produced by a
  **multimodal review of extracted frames**, not by a local vision model —
  Ollama was not installed on the build machine. The data records this in
  `analysis.producedBy` and `analysis.method`, and a unit test asserts the
  disclaimer is present.
- `confidence` values are a **reviewer's ordering aid, not calibrated
  probabilities**. The UI says so next to every number.
- The project makes **no claim** about Rocco's emotional state. That refusal is
  encoded as data and tested.

## Narration: the Google Cloud TTS route

**This is now the route that ships.** Earlier revisions of this document said
the audio used the local SAPI voice because reading Google Cloud credentials
was blocked in the build sandbox — true at the time, and no longer. The owner
authenticated on their own machine on 2026-11-24 and the narration was
regenerated. These are the steps, kept here because they are also how to
reproduce the build:

```bash
gcloud auth application-default login
gcloud config set project YOUR_PROJECT_ID
gcloud auth application-default set-quota-project YOUR_PROJECT_ID
gcloud services enable texttospeech.googleapis.com

node pipelines/narration/google-tts.mjs     # regenerate the voice
node pipelines/narration/mix.mjs            # rebuild the mix
node pipelines/render/encode.mjs            # re-encode (no re-capture needed)
```

The third line is the one that is easy to omit and the hardest to diagnose.
`application-default login` yields *user* credentials, and a user account is
not a billable entity, so Google cannot decide which project to meter the
request against and refuses the call: "The texttospeech.googleapis.com API
requires a quota project, which is not set by default." Google's client
libraries read `quota_project_id` from the ADC file and send it as an
`x-goog-user-project` header; this project speaks raw HTTP through curl, so it
now reads that value itself and sends the same header. Service-account
credentials never need it, which is precisely why the omission survives CI.

On Windows, write `gcloud.cmd` for those first three. PowerShell resolves the
bare `gcloud` to `gcloud.ps1`, which the default `Restricted` execution policy
will not load — it reports "running scripts is disabled on this system", which
looks like a gcloud or credentials fault and is neither. The `.cmd` batch
launcher is not a PowerShell script, so no policy change is needed. The `node`
steps are unaffected: `google-tts.mjs` spawns through `cmd.exe` on win32 and
resolves the launcher itself.

Licence position, stated rather than assumed: audio generated through Google
Cloud Text-to-Speech is usable in production under the Google Cloud Platform
terms, which are a commercial agreement with Google rather than an open
licence. That is a different kind of permission from the MIT and ODbL grants
elsewhere in this project, and it should be re-checked against the current GCP
terms before any commercial distribution. `pipelines/narration/google-tts.mjs`
writes `assets/audio/voice-provenance.json` recording the exact voice, rate and
date, so whatever shipped is auditable.

The script is deliberately isolated: swapping the voice touches the audio mix
and a re-encode only. It does not require re-capturing the 1620 frames, because
the picture and the sound are separate stages.
