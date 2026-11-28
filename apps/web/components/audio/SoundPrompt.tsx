'use client';

import { useEffect, useState } from 'react';

/**
 * The invitation to turn sound on.
 *
 * The film starts muted on purpose — nobody should be ambushed by a narrator,
 * and browsers refuse unmuted autoplay anyway. But "starts muted" quietly
 * became "nobody ever hears it": the only affordance was a `Sound off` button
 * sitting second-from-last in a crowded transport bar, which reads as a status
 * label rather than an invitation. The audio worked perfectly and went unheard,
 * which is the same outcome as being broken.
 *
 * So the offer is made explicitly, once, in the middle of the frame where it
 * cannot be missed, and it removes itself the moment it is answered — by this
 * button, by the transport toggle, or by the M key.
 */
export default function SoundPrompt({
  muted,
  onUnmute,
}: {
  muted: boolean;
  onUnmute: () => void;
}) {
  // Dismissed stays true for the rest of the session once the visitor has
  // answered, so re-muting later does not summon the prompt again. Being asked
  // twice reads as nagging.
  const [dismissed, setDismissed] = useState(false);
  const [visible, setVisible] = useState(false);

  // A beat of delay: appearing on the same frame as the film makes it feel
  // like a cookie banner. Let the first shot land first.
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 900);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!muted) setDismissed(true);
  }, [muted]);

  if (dismissed || !muted || !visible) return null;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        zIndex: 40,
        // Nothing here should intercept a click meant for the film; only the
        // button itself is interactive.
        pointerEvents: 'none',
      }}
    >
      <button
        className="btn btn-loud"
        onClick={() => {
          onUnmute();
          setDismissed(true);
        }}
        style={{
          pointerEvents: 'auto',
          fontSize: 19,
          padding: '20px 34px',
          // Flat ink shadow rather than a blur: the poster DNA has no soft
          // edges anywhere else, and a drop shadow here would be the one
          // glassmorphic thing on the page.
          boxShadow: '7px 7px 0 var(--tinta)',
          animation: 'prompt-in 420ms var(--ease) both',
        }}
      >
        <span aria-hidden="true" style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 19 }}>
          {[7, 15, 11, 19].map((h, i) => (
            <span
              key={i}
              style={{
                width: 4,
                height: h,
                background: 'currentColor',
                animation: `prompt-bar 900ms ${i * 110}ms var(--ease) infinite alternate`,
              }}
            />
          ))}
        </span>
        Turn the sound on
      </button>

      <p
        className="tag"
        style={{
          position: 'absolute',
          // Sits below the button rather than inside it: the button says what
          // to do, this says how else to do it.
          top: 'calc(50% + 52px)',
          fontSize: 12,
          color: 'var(--os)',
          opacity: 0.75,
          margin: 0,
          textAlign: 'center',
          textShadow: '0 1px 3px rgba(0,0,0,0.6)',
        }}
      >
        or press M
      </p>
    </div>
  );
}
