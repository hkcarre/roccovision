'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const CinematicPlayer = dynamic(() => import('@/components/cinematic/CinematicPlayer'), {
  ssr: false,
});

/**
 * Deterministic capture surface for the video pipeline.
 *
 * Playwright loads this route, sets `window.__roccoRender.ms` for each frame,
 * waits for the scene to settle, and screenshots. Because it mounts the exact
 * same `CinematicPlayer` the website uses, the exported film is a recording of
 * the real product rather than a separate re-implementation of it.
 *
 * `?chrome=0` (the default) hides the transport controls so the capture is clean.
 */
export default function RenderPage() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    window.__roccoRender = { ms: 0, ready: false };
    // Suppress the idle cursor and any scrollbars in the capture.
    document.documentElement.style.overflow = 'hidden';
    document.body.style.cursor = 'none';
    setReady(true);
    window.__roccoRender.ready = true;
  }, []);

  if (!ready) return <div style={{ position: 'fixed', inset: 0, background: '#04060c' }} />;

  return (
    <div
      data-render-root="true"
      style={{ position: 'fixed', inset: 0, background: '#04060c', overflow: 'hidden' }}
    >
      <CinematicPlayer deterministic />
      {/*
        Hide the live transport chrome and lift the captions, which otherwise
        sit where the transport bar used to be. The film carries its own
        titles and burnt-in subtitles.
      */}
      <style>{`
        [data-render-root] [data-transport="true"] { display: none !important; }
        /*
          The player draws its own captions for the website. The film gets its
          captions burnt in by FFmpeg instead, sized and positioned for a
          social feed, so the in-page layer is hidden here - rendering both
          put every line on screen twice, and in 16:9 the page copy collided
          with the scene title.
        */
        [data-render-root] [aria-live="off"] { display: none !important; }
        [data-render-root] ::cue { opacity: 0; }
        [data-render-root] video::-webkit-media-text-track-container { display: none !important; }
      `}</style>
    </div>
  );
}
