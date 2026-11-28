# Design DNA — "Mediterrani"

The first build of this site looked like AI output, and it looked like AI
output for specific, nameable reasons. This document records what was wrong,
what replaced it, and why.

---

## What was wrong

Checked against the `frontend-dev` skill's banned-pattern catalogue, the
original build hit four hard bans:

| Ban | What the build did |
|---|---|
| **BP9** | Centred headline + subhead + single CTA hero, with no other structural idea |
| **BP10** | Identical rounded-corner cards in uniform grids — scene cards, credits cards and uncertainty cards all the same component with different text |
| **BP11** | One unbroken vertical stack of full-width sections, identical padding throughout, no asymmetry anywhere |
| **BP22** | Every interactive element hovering the same way: a slight `translateY` plus a shadow |

Plus the whole visual cluster that reads as default-AI on sight: near-black
slate background, teal-and-amber accent pair, gradient-filled headline text,
`backdrop-filter` glass panels, Space Grotesk, soft glows on everything.

None of it was *bad* — it was **anonymous**. The same palette and the same
hero would have fitted a developer-tools landing page or a crypto dashboard
equally well, which is precisely the problem.

## The direction

**Catalan poster modernism.** Mid-century Spanish and Catalan travel and civic
posters: flat saturated colour, heavy condensed type set very large, hard
geometry, strong diagonals, and no rendering tricks at all. The subject is a
dog in Badalona, so the design language comes from where he lives rather than
from a generic "cinematic tech" mood board.

## The DNA

| Axis | Choice |
|---|---|
| Palette | Saturated duotone — Mediterranean blue field, bone paper, ochre and signal red as accents |
| Layout skeleton | Asymmetric split, with a diagonal flat colour field |
| Hero composition | Type block left, live globe right inside a hard circular plate |
| Signature element | The plate: the single circle in a system that is otherwise entirely square |
| Geometry | Sharp rectilinear, `border-radius: 0` everywhere else |
| Motion | Subtle; colour inversion on hover, never scale |
| Texture | Flat colour with a 5% paper grain, no gradients |
| Imagery | Full-colour photography with hard ink borders; the footage itself untouched |

### Palette

```
--blau      #0B4F9E   Mediterranean blue — the dominant field
--blau-nit  #07295A   deep blue — weight, map ground, globe clear colour
--os        #F2EBDC   bone paper
--vermell   #D8402F   signal red — stamps, the fiction label, the primary CTA
--groc      #F2A71B   sun ochre — data, highlights, arterial roads
--mar       #0E6B6B   sea green — secondary
--tinta     #14110D   ink — rules, borders, type
```

Checked against the catalogue: not BP1 (the base is a blue field, not cream
with a terracotta accent), not BP2, not BP3 (there is no gradient anywhere in
the system), not BP4 (no framework defaults).

### Type

**Anton** for display, **Barlow** for body, **Barlow Condensed** for labels and
telemetry. Anton is the letterform of printed civic signage — set at 130px with
0.92 leading it does the work that a gradient and a glow were doing before.
Barlow Condensed carries coordinates with tabular figures so numbers do not
jitter as the camera descends.

Not BP6 (not Inter, and genuinely paired), not BP7 (three faces with distinct
roles, not one face at different sizes).

### Structure

- **Hero**: a diagonal `clip-path` splits the blue field; type sits left, the
  globe right inside a bone-bordered circle. Not a centred stack.
- **Run sheet**: the six scenes are a numbered ledger with hard rules and
  oversized red numerals — not cards.
- **Rocco**: an asymmetric split on a full red field, with the photograph
  breaking its own frame via an offset caption tag.
- **Uncertainties**: a ledger where alternate rows are inset, so it never
  settles into a uniform stack.
- **Descent**: a timetable on deep blue.
- **Credits**: a grid that deliberately breaks — the lead entry spans two
  tracks.

Each section uses a different structural idea and a different background
colour, which is what kills BP11.

### Interaction

Buttons invert — background and foreground swap — rather than lifting and
glowing. Links wipe a red underline up to a full fill. There is no uniform
scroll-reveal.

## How the film relates

The film keeps its dark surveillance look, because diegetically it *is* a
feed: the site is the poster, the film is the footage. What changed inside the
film is the typography and the overlay language — ochre kicker blocks, Anton
titles with a hard ink outline, bone-and-red cards for the RoccoVision layer.
Both read as the same project without the site having to go dark.

## Accessibility floor

Held throughout, and it outranks distinctiveness wherever the two conflict:

- Responsive to 360px with no horizontal overflow (checked across seven
  viewport profiles).
- Visible keyboard focus: a 4px red outline, not a removed one.
- Contrast: bone on blue, ink on bone and ink on ochre all clear WCAG AA at
  body size; the red CTA carries bone text at AA for large text.
- `prefers-reduced-motion` collapses transitions and freezes the idle orbit.
- The one circle in the system is decorative; no information depends on it.
