import { Anton, Barlow, Barlow_Condensed } from 'next/font/google';

/**
 * Design DNA "Mediterrani" - Catalan poster modernism.
 *
 * Anton: a heavy condensed grotesque. It is the letterform of mid-century
 * Spanish travel and civic posters - set huge and tight, it does the work that
 * a gradient and a glow were doing before, without either.
 *
 * Barlow: a low-contrast grotesque with slightly squared terminals, drawn in
 * the spirit of signage. It carries body copy without competing with Anton.
 *
 * Barlow Condensed: labels, coordinates and telemetry. Tabular figures so the
 * numbers do not jitter as the camera descends.
 *
 * Self-hosted at build time by next/font: no render-blocking CDN request, no
 * font-swap layout shift, and no third party learns who visits.
 */
export const display = Anton({
  subsets: ['latin'],
  weight: ['400'],
  display: 'swap',
  variable: '--font-display',
  fallback: ['Impact', 'Haettenschweiler', 'sans-serif'],
});

export const body = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-body',
  fallback: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
});

export const label = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-label',
  fallback: ['Arial Narrow', 'system-ui', 'sans-serif'],
});
