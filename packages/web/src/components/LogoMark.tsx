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
      <rect x="3.5" y="7.5" width="2.8" height="9" rx="1.4" fill="currentColor" opacity="0.56" />
      <rect x="8.2" y="3" width="2.8" height="17.5" rx="1.4" fill="currentColor" opacity="0.84" />
      <rect x="13" y="5.2" width="2.8" height="15.3" rx="1.4" fill="currentColor" />
      <rect x="17.7" y="2.6" width="2.8" height="15.3" rx="1.4" fill="currentColor" opacity="0.88" />
    </svg>
  );
}
