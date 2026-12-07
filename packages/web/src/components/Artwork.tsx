import { Music } from 'lucide-react';
import { useEffect, useState } from 'react';

interface ArtworkProps {
  src?: string;
  alt: string;
  round?: boolean;
  eager?: boolean;
  sizeClass?: string;
  className?: string;
}

export function Artwork({ src, alt, round = false, eager = false, sizeClass = 'size-12', className = '' }: ArtworkProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const radius = round ? 'rounded-full' : 'rounded-lg';

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center shrink-0 bg-[var(--bg-raised)] border border-[var(--hairline)] text-[var(--text-muted)] ${radius} ${sizeClass} ${className}`}
        aria-hidden="true"
      >
        <Music size={18} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`shrink-0 object-cover bg-[var(--bg-raised)] border border-[var(--hairline)] ${radius} ${sizeClass} ${className}`}
    />
  );
}
