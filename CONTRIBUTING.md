# Contributing

## Running it

Needs **Node 20+**, **pnpm**, and **FFmpeg** on your `PATH`. No accounts, no keys.

```bash
pnpm install
pnpm demo        # stand-in footage, score, audio, static site
pnpm dev         # open it
pnpm demo --video   # also render the film (needs Chrome, a few minutes)
```

`pnpm demo` is safe to re-run. It leaves real footage alone if you have put
some in `assets/source/`.

## Before you open a pull request

```bash
pnpm test        # unit
pnpm lint
pnpm --filter @roccovision/web exec tsc --noEmit
```

CI runs those plus the browser tests. It also regenerates the subtitles and
fails if the committed `.vtt` differs, so run `pnpm pipeline:subtitles` after
any timeline change.

## Things worth knowing before changing anything

**`packages/timeline` is the single source of truth.** The website and the
film both read it. A scene-duration change moves the camera, the captions and
the music at once — the score is written against a fixed bar count, and a test
asserts the rendered score still matches the timeline length. That test
failing means your change needs a matching edit in `pipelines/narration/score.mjs`.

**Tests that need rendered audio skip rather than fail** on a clone, and say
so in the test name. Do not "fix" a skip by weakening the assertion — run the
pipeline instead.

**Assert on content, not shape.** The most expensive bug in this project's
history passed every structural check: right duration, right loudness, right
codec, right file size, no narrator anywhere on it. If you add a check on
generated media, make it measure what is *in* the file.

**Do not commit media.** `assets/source/`, `assets/generated/`, `output/` and
the `rocco-*` files under `apps/web/public` are gitignored on purpose. If you
add your own footage to experiment, it stays yours.

## Style

No formatter config and no bikeshedding — match the file you are editing.
Comments explain *why*, especially where the obvious approach was tried and
abandoned; several files document a wrong turn so the next person does not
repeat it. That is deliberate. Keep it.
