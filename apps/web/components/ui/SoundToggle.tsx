'use client';

/**
 * Sound starts muted and stays muted until the visitor asks for it.
 * Browsers block unmuted autoplay anyway, but the point is courtesy rather
 * than compliance: nobody should be ambushed by a narrator.
 *
 * The bars are drawn as flat blocks rather than a speaker glyph — it reads as
 * a level meter, which is what the control actually governs.
 */
export default function SoundToggle({
  muted,
  onToggle,
}: {
  muted: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      className="btn"
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      title={muted ? 'Unmute (M)' : 'Mute (M)'}
      style={{ padding: '11px 16px', fontSize: 14, gap: 9 }}
    >
      <span aria-hidden="true" style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 16 }}>
        {[6, 13, 9, 16].map((h, i) => (
          <span
            key={i}
            style={{
              width: 3,
              height: muted ? 3 : h,
              background: 'currentColor',
              transition: 'height 160ms var(--ease)',
            }}
          />
        ))}
      </span>
      {muted ? 'Sound off' : 'Sound on'}
    </button>
  );
}
