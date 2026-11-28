# Deployment

The site is a **static export**. `apps/web/out/` is a plain directory of HTML,
JS, CSS and media with no server runtime, so it deploys anywhere that serves
files.

> **Status:** not deployed at the time of writing. No hosting credentials were
> available during the build, so nothing here is a claim that a live site
> exists. These instructions are reproducible; run them and you get a URL.

---

## Build

```bash
pnpm install
node scripts/verify-assets.mjs     # confirms media and tools are present
pnpm --filter @roccovision/web build
# -> apps/web/out/
```

Test the export locally exactly as it will be served:

```bash
npx serve apps/web/out -l 4321
```

## Cloudflare Pages — recommended

Unlimited bandwidth on the free plan, which matters because each cold visit
pulls roughly 8.5 MB of video and Earth texture.

```bash
npx wrangler pages deploy apps/web/out --project-name=roccovision-3d
```

Or connect the repository in the dashboard:

| Setting | Value |
|---|---|
| Build command | `pnpm install && pnpm --filter @roccovision/web build` |
| Output directory | `apps/web/out` |
| Node version | `22` |

## GitHub Pages

Works, with one caveat: the 4.1 MB source clip plus 2.5 MB of textures push
against the 1 GB repository soft limit over time. Use Git LFS for
`assets/source/` and `output/video/`, or host the MP4 on an object store and
point `apps/web/public/media/` at it.

`.github/workflows/ci.yml` includes a deploy job gated on the tests passing.
Enable Pages with "GitHub Actions" as the source.

## Netlify

```toml
# netlify.toml
[build]
  command = "pnpm install && pnpm --filter @roccovision/web build"
  publish = "apps/web/out"
[build.environment]
  NODE_VERSION = "22"
```

## Vercel

`output: 'export'` means this deploys as a static site with no functions. Set
the output directory to `apps/web/out`. Nothing in the project needs a Vercel
runtime feature.

Deploying the export directly with the CLI works, with two traps worth knowing
because both have already cost a deploy:

```bash
pnpm build                                      # regenerates apps/web/out
cd apps/web/out
npx vercel link --project <project> --yes        # see below
rm -f .env.local                                 # see below
npx vercel --prod --yes
```

1. **`next build` deletes `apps/web/out` and everything in it**, including the
   `.vercel` link the CLI wrote on the previous deploy. An unlinked directory
   makes the CLI create a *new* project named after the folder - which is how
   this project briefly had a second site called `out` serving the same
   content at a different URL while the original link went on serving the old
   build. Re-link before every deploy, explicitly, by project name.
2. **`vercel link` writes a `.env.local` containing a fresh OIDC token** into
   the directory it links. In a normal app that file is gitignored and never
   served; in a *static export* directory every file is a public asset, so
   deploying without deleting it first would publish a credential. Delete it
   between linking and deploying.

A `.vercel.app` alias belongs to one project and cannot be moved to another
with `vercel domains add`. If the production URL and the project have drifted
apart, link to the project that owns the URL rather than re-pointing the URL.

## Environment variables

There are **no secrets**. Everything in `.env.example` is public and optional:

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://roccovision.example` | Canonical URL for Open Graph tags |
| `NEXT_PUBLIC_MAP_STYLE_URL` | OpenFreeMap liberty | Swap in a self-hosted style |

Set `NEXT_PUBLIC_SITE_URL` to the real origin before the production build, or
the Open Graph image URL will point at the placeholder domain.

## Caching headers

Everything under `/_next/static/` is content-hashed and immutable. Media is
stable but not hashed, so give it a shorter max-age.

```
/_next/static/*   Cache-Control: public, max-age=31536000, immutable
/imagery/*        Cache-Control: public, max-age=2592000
/media/*          Cache-Control: public, max-age=2592000
/posters/*        Cache-Control: public, max-age=2592000
/*.html           Cache-Control: public, max-age=0, must-revalidate
```

## Content Security Policy

The site needs exactly one external origin at runtime: the tile host.

```
default-src 'self';
img-src 'self' data: blob: https://tiles.openfreemap.org;
connect-src 'self' https://tiles.openfreemap.org;
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
font-src 'self';
media-src 'self' blob:;
worker-src 'self' blob:;
frame-ancestors 'none';
base-uri 'self';
```

`'unsafe-inline'` is required for script because Next.js inlines its bootstrap,
and for style because the components use inline style objects. Tightening this
to nonces means moving the inline styles into CSS modules — worth doing, not
done here.

If you self-host tiles, the only external origin disappears and
`default-src 'self'` covers everything.

## Adding the URL to the film

The ending deliberately carries no URL or QR code, because no public
destination existed at build time. Once one does:

1. Add the URL to the final scene in `packages/timeline/scenes.ts`:
   ```ts
   overlaySubtitle: 'roccovision.example  ·  Built with open-source technology',
   ```
2. Re-run the render. Only the last 6 seconds change, so capture just that
   range and re-encode:
   ```bash
   node pipelines/render/capture.mjs --from=48000 --to=54000 --out=output/frames/tail
   node pipelines/render/encode.mjs
   ```

## Privacy and analytics

None is configured, by choice. The site sets no cookies and loads no
third-party scripts.

One caveat, for accuracy: Vercel appends a snippet to the webpack runtime
chunk at serve time which would load `vercel.live/_next-live/feedback`. It is
gated on a `__vercel_toolbar=1` cookie that only the project's own team can
have, so an ordinary visitor fetches nothing extra and sets no cookie - but
the bytes served are not identical to the bytes built, and it is platform
injection rather than anything in this repository. It can be turned off in the
project's Vercel settings if byte-for-byte parity matters more than the
toolbar.

If analytics become necessary, use a cookieless,
self-hostable option (Plausible, Umami, Cloudflare Web Analytics) and add the
origin to `connect-src`.

## Pre-flight checklist

- [ ] `node scripts/verify-assets.mjs` passes
- [ ] `pnpm test` passes (98 unit tests)
- [ ] `pnpm test:e2e` passes against the static export
- [ ] `node pipelines/validate/validate.mjs` passes
- [ ] `NEXT_PUBLIC_SITE_URL` points at the real origin
- [ ] The Open Graph image resolves on the live domain
- [ ] OpenStreetMap attribution is visible in the neighbourhood scene and footer
- [ ] The live site has been opened on a real phone, not just an emulator
