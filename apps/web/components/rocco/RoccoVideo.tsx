'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { SOURCE, FOOTAGE_GRADE } from '@/lib/media';

export type RoccoVideoHandle = {
  /** Seek to a time in the source footage, in seconds. */
  seek: (seconds: number) => void;
  currentTime: () => number;
  element: () => HTMLVideoElement | null;
};

/**
 * The original footage of Rocco.
 *
 * The clip is the only depiction of Rocco anywhere in this project - no
 * AI-generated stand-in is ever substituted for him.
 *
 * Because the source is 576x1024 and relatively soft, the treatment here is
 * deliberately conservative: a gentle contrast and saturation lift, no
 * sharpening, no upscaling artefacts. A blurred copy of the same frame fills
 * the letterbox so nothing is cropped away.
 */
const RoccoVideo = forwardRef<
  RoccoVideoHandle,
  {
    /** Playhead in the source footage, in seconds. Drives deterministic render. */
    time?: number;
    playing: boolean;
    muted: boolean;
    /** Deterministic mode seeks frame-exactly instead of letting the clip run. */
    deterministic?: boolean;
    showBackdrop?: boolean;
    graded?: boolean;
  }
>(function RoccoVideo(
  { time, playing, muted, deterministic = false, showBackdrop = true, graded = true },
  ref,
) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const backdropRef = useRef<HTMLVideoElement>(null);

  useImperativeHandle(ref, () => ({
    seek(seconds: number) {
      if (videoRef.current) videoRef.current.currentTime = seconds;
      if (backdropRef.current) backdropRef.current.currentTime = seconds;
    },
    currentTime: () => videoRef.current?.currentTime ?? 0,
    element: () => videoRef.current,
  }));

  // Deterministic capture: hold the element paused and seek each frame.
  useEffect(() => {
    const v = videoRef.current;
    const b = backdropRef.current;
    if (!v) return;

    if (deterministic) {
      v.pause();
      b?.pause();
      if (typeof time === 'number' && Math.abs(v.currentTime - time) > 0.012) {
        v.currentTime = time;
        if (b) b.currentTime = time;
      }
      return;
    }

    if (playing) {
      void v.play().catch(() => {
        /* Autoplay can be refused; the UI exposes a manual control. */
      });
      void b?.play().catch(() => {});
    } else {
      v.pause();
      b?.pause();
    }
  }, [playing, time, deterministic]);

  // Keep the playhead in range when a scene re-enters.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || deterministic || typeof time !== 'number') return;
    if (Math.abs(v.currentTime - time) > 0.45) {
      v.currentTime = time;
      if (backdropRef.current) backdropRef.current.currentTime = time;
    }
  }, [time, deterministic]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
    if (backdropRef.current) backdropRef.current.muted = true;
  }, [muted]);

  // Force every text track off: the player renders captions itself.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const hide = () => {
      for (const track of Array.from(v.textTracks)) track.mode = 'hidden';
    };
    hide();
    v.textTracks.addEventListener?.('addtrack', hide);
    return () => v.textTracks.removeEventListener?.('addtrack', hide);
  }, []);

  const grade = graded ? FOOTAGE_GRADE : 'none';

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: '#04060c' }}>
      {showBackdrop && (
        <video
          ref={backdropRef}
          src={SOURCE.src}
          poster={SOURCE.poster}
          muted
          playsInline
          loop
          aria-hidden="true"
          tabIndex={-1}
          style={{
            position: 'absolute',
            inset: '-8%',
            width: '116%',
            height: '116%',
            objectFit: 'cover',
            filter: 'blur(42px) saturate(1.3) brightness(0.52)',
            transform: 'scale(1.12)',
          }}
        />
      )}

      <video
        ref={videoRef}
        src={SOURCE.src}
        poster={SOURCE.poster}
        playsInline
        muted={muted}
        preload="auto"
        crossOrigin="anonymous"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          filter: grade,
        }}
      >
        {/*
          The track is present so the media element is genuinely captioned for
          assistive technology, but it is never rendered natively: the cues are
          timed against the whole 54 s film, not this clip, so letting Chrome
          paint them would show the wrong line. The player draws its own
          captions from the same cue list.
        */}
        <track
          kind="captions"
          src={SOURCE.captions}
          srcLang="en"
          label="English captions"
        />
      </video>
    </div>
  );
});

export default RoccoVideo;
