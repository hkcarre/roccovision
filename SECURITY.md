# Security

## Reporting

Report vulnerabilities through **GitHub's private advisory form**:
[Security → Report a vulnerability](../../security/advisories/new). It is
private until a fix exists. Please do not open a public issue for anything
exploitable.

This is a personal project, not a product with an on-call rota. Expect a reply
within a week or so, not within hours.

## What this project handles

It is a static site and a set of local build pipelines. There is no backend,
no database, no user accounts, no analytics, and nothing is collected from
visitors. The deployed artefact is a directory of files on a CDN.

That removes most of the usual surface. What remains:

- **Dependencies.** The interesting risk. Dependabot is enabled, and versions
  are pinned with a committed lockfile.
- **The build pipelines** shell out to FFmpeg and run a headless browser. They
  are developer tools, not services, and they process files you supply.
- **Map tiles and imagery** are fetched at run time from OpenFreeMap. A
  compromise there is a supply-chain risk to what is displayed.

## Credentials

There are none, by design. Every map and imagery source is keyless, and
`.env.example` contains only public URLs. The one optional component that
needs an account — Google Cloud Text-to-Speech, for narration — reads
credentials from `gcloud` at run time and never stores key material in the
repository.

If you fork this and add a provider that does need a key: keep it out of the
source, keep `.env` gitignored, and turn on GitHub secret scanning with push
protection. It blocks hundreds of token formats at `git push`, before the
commit ever lands.
