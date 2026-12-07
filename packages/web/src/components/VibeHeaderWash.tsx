/**
 * Whisper-soft twin neon horizon wave adapted from Vibe's obsidian plasma wash,
 * tucked strictly behind the upper page header and fading completely before shelf cards.
 */
export function VibeHeaderWash() {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 h-52 overflow-hidden select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        className="h-full w-full opacity-65"
      >
        <defs>
          <radialGradient id="vibe-aura" cx="18%" cy="22%" r="62%">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.16" />
            <stop offset="48%" stopColor="#d946ef" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#0d0c11" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="vibe-filament" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b388ff" stopOpacity="0.32" />
            <stop offset="45%" stopColor="#d946ef" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#b388ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="1200" height="220" fill="url(#vibe-aura)" />
        <path
          d="M 0 118 Q 300 74, 620 108 T 1200 84"
          fill="none"
          stroke="url(#vibe-filament)"
          strokeWidth="1.25"
        />
        <path
          d="M 0 136 Q 360 94, 700 124 T 1200 102"
          fill="none"
          stroke="url(#vibe-filament)"
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );
}
