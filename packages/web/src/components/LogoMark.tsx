export function LogoMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/vibe-mark.png"
      alt="Vibe"
      width={size}
      height={size}
      className={`shrink-0 object-contain select-none ${className}`}
      draggable={false}
    />
  );
}
