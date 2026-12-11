export function LogoMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 text-[var(--text-primary)] select-none ${className}`}
    >
      <rect x="3" y="8" width="2.5" height="8" rx="1.25" fill="currentColor" opacity="0.55" />
      <rect x="7.5" y="4.5" width="2.5" height="15" rx="1.25" fill="currentColor" opacity="0.88" />
      <rect x="12" y="7" width="2.5" height="13" rx="1.25" fill="currentColor" />
      <rect x="16.5" y="4" width="2.5" height="13" rx="1.25" fill="currentColor" opacity="0.72" />
    </svg>
  );
}
