# Costs

Measured on the build machine unless marked as an estimate. Build date
**2026-11-22**.

Machine: Windows 11, Node 22.23.2, NVIDIA GTX 1660 Ti with Max-Q, FFmpeg
N-118321, local Chrome.

---

## Marginal cost of this build: **0.00**

| Line item | Cost | Why |
|---|---|---|
| LLM inference | **0.00** | No model is called at build time or at run time. Observations were written during an interactive session and committed as data. |
| Map tiles | **0.00** | OpenFreeMap public instance; no key, no account, no metered requests. |
| Satellite imagery | **0.00** | NASA public domain textures, 2.5 MB, committed to the repo. |
| Text-to-speech | **0.00** | Windows SAPI, already licensed with the OS. No cloud TTS call. |
| Music | **0.00** | Score synthesised from FFmpeg oscillators. No library, no sync licence. |
| Rendering | **0.00** | Local Chrome + FFmpeg. No render farm. |
| Hosting | **0.00** | Static export fits every major free tier (see below). |
| Domain | *not purchased* | The only thing that would cost money. |

There is deliberately **no backend**, no database, no queue and no user-upload
path, so there is no idle infrastructure to pay for.

## Measured build times

| Stage | Time | Notes |
|---|---|---|
| `pnpm install` | ~70 s | Cold, 238 packages |
| Source inspection (ffprobe + 11 stills + contact sheet) | ~4 s | |
| Subtitle generation | <1 s | Derived from the timeline |
| Narration (6 SAPI lines) + score + mix | ~12 s | |
| `next build` (static export) | ~14 s cold, ~4 s warm | |
| Frame capture (1620 frames @ 1080×1920) | **~7 min 30 s** | ~3.6 frames/s, the long pole |
| FFmpeg encode (x264 preset slow + subtitle burn-in) | ~60 s | |
| Video QA | ~25 s | Decodes the file three times |
| Unit tests (70) | ~5 s | |
| **Full `node scripts/setup.mjs`** | **~10 min** | |

Frame capture dominates because it is a screenshot per frame with a settle
window. Dropping `--settle` below ~90 ms starts producing frames where the
video seek has not completed. Capturing at 24 fps instead of 30 would cut it to
about 6 minutes.

## Delivered artefact sizes

| Artefact | Size |
|---|---|
| Vertical MP4 (1080×1920, 54 s) | see `output/reports/video-qa.json` |
| Static site, total | ~8.5 MB (dominated by the 4.1 MB clip and 2.5 MB of Earth textures) |
| **First-load JS** | **117 kB** |
| Three.js chunk | lazy, loaded on demand |
| MapLibre chunk | lazy, loaded only when the neighbourhood scene mounts |

## Hosting estimate

The output is a static directory with no server runtime.

| Host | Fit | Estimate |
|---|---|---|
| Cloudflare Pages | Unlimited bandwidth on the free plan | **0.00** |
| GitHub Pages | 100 GB/month soft limit, 1 GB repo limit | **0.00**; use Git LFS or an external bucket for the MP4 |
| Netlify | 100 GB/month free | **0.00** below the cap |
| Vercel | Hobby tier | **0.00** for non-commercial use |

At roughly 8.5 MB per cold visit, 100 GB of bandwidth is about **12 000
visits/month**. Repeat visits are far cheaper because the video and textures
are immutable and cache well.

**Estimate, not measured:** if this went viral at 1 million views on a host
charging 0.09/GB egress, 8.5 MB × 1 M ≈ 8.5 TB ≈ **765**. The mitigation is
already in place — put the MP4 and the Earth textures on a CDN/object store,
which drops the origin cost by an order of magnitude. On Cloudflare Pages the
figure stays 0.00.

## What would cost money if the brief changed

| Change | Cost |
|---|---|
| Cesium ion terrain + imagery | Free tier exists; paid above it |
| A professional voice actor or commercial TTS | 50-400 per project |
| Licensed music | 20-200 per track |
| High-resolution aerial imagery of Badalona | Commercial licence, hundreds up |
| Cloud GPU rendering | ~1-3/hour, unnecessary here |
| Custom domain | ~10-15/year |

## Cost principles applied

- **No paid model is ever called during playback.** The site makes exactly one
  category of runtime external request: map tiles.
- **Expensive work is done once and committed.** Observations, narration audio,
  the score and subtitles are all build-time artefacts.
- **Nothing is analysed twice.** Frame extraction is deterministic and cached in
  `assets/generated/`.
- **No speculative infrastructure.** User uploads, accounts and a backend were
  all explicitly declined; there is no evidence of demand for them.
