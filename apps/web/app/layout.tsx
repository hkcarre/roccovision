import type { Metadata, Viewport } from 'next';
import { display, body, label } from './fonts';
import './globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://roccovision.example';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'RoccoVision 3D - One Small Dog. One Giant World.',
  description:
    'Travel from orbit to a street in Badalona to meet Rocco, Chief Neighbourhood Security Officer. An interactive short film built with open-source 3D, OpenStreetMap data and a frame-grounded AI analysis layer.',
  keywords: [
    'RoccoVision',
    'interactive 3D',
    'three.js',
    'MapLibre',
    'OpenStreetMap',
    'Badalona',
    'cinematic web',
  ],
  authors: [{ name: 'RoccoVision 3D' }],
  openGraph: {
    type: 'website',
    url: SITE_URL,
    title: 'RoccoVision 3D - One Small Dog. One Giant World.',
    description:
      'An interactive short film: orbit to Badalona, then meet the Chihuahua who runs the neighbourhood.',
    images: [{ url: '/posters/rocco-poster.jpg', width: 576, height: 1024, alt: 'Rocco on patrol' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'RoccoVision 3D',
    description: 'One Small Dog. One Giant World.',
    images: ['/posters/rocco-poster.jpg'],
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#04060c',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${label.variable}`}>
      <head>
        {/* Warm up the tile host before the neighbourhood scene needs it. */}
        <link rel="preconnect" href="https://tiles.openfreemap.org" crossOrigin="" />
        <link rel="dns-prefetch" href="https://tiles.openfreemap.org" />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
