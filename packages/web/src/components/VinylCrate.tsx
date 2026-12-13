import { Disc3 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Artwork } from './Artwork';

export interface VinylCrateItem {
  id: string;
  title: string;
  subtitle?: string;
  artworkUrl?: string;
  to: string;
}

/**
 * Tactile 3D vinyl/album crate where sleeves stand on edge with visible spines
 * and fan open smoothly as you hover or scroll horizontally.
 */
export function VinylCrate({ items }: { items: VinylCrateItem[] }) {
  const [focusIdx, setFocusIdx] = useState(Math.min(1, Math.max(0, items.length - 1)));
  const wheelAccum = useRef(0);

  if (!items.length) return null;

  const clamped = Math.max(0, Math.min(items.length - 1, focusIdx));
  const focused = items[clamped]!;

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 2) return;
    wheelAccum.current += delta;
    if (Math.abs(wheelAccum.current) >= 42) {
      const dir = wheelAccum.current > 0 ? 1 : -1;
      wheelAccum.current = 0;
      setFocusIdx((prev) => Math.max(0, Math.min(items.length - 1, prev + dir)));
    }
  };

  return (
    <div
      onWheel={handleWheel}
      className="relative flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-card)]/70 py-8 px-4 overflow-hidden select-none"
    >
      <div
        className="relative flex h-[280px] sm:h-[310px] w-full max-w-4xl items-center justify-center"
        style={{ perspective: '1200px' }}
      >
        {items.map((item, idx) => {
          const offset = idx - clamped;
          const abs = Math.abs(offset);
          if (abs > 5) return null;

          const isCenter = offset === 0;
          const rotateY = offset === 0 ? 0 : offset < 0 ? 64 : -64;
          const translateX = offset * 68 + (offset === 0 ? 0 : offset > 0 ? 86 : -86);
          const translateZ = isCenter ? 70 : -abs * 24;
          const scale = isCenter ? 1 : Math.max(0.82, 0.94 - abs * 0.04);

          return (
            <Link
              key={item.id}
              to={item.to}
              onMouseEnter={() => setFocusIdx(idx)}
              style={{
                transform: `translate3d(${translateX}px, 0, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                zIndex: 30 - abs,
                opacity: Math.max(0.45, 1 - abs * 0.14),
                transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out',
              }}
              className="group absolute flex items-center focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              {/* Record Spine */}
              <div
                className={`flex h-[210px] sm:h-[236px] w-5 shrink-0 items-center justify-center rounded-l-md bg-[#1a1a1f] border-r border-white/10 transition-opacity ${
                  isCenter ? 'opacity-90' : 'opacity-100'
                }`}
              >
                <span
                  className="truncate max-h-[180px] text-[10px] font-medium tracking-wide text-white/70"
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  {item.title}
                </span>
              </div>

              {/* Sleeve Front */}
              <div
                className={`relative size-[210px] sm:size-[236px] overflow-hidden rounded-r-xl bg-[#121216] ${
                  isCenter
                    ? 'shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/15'
                    : 'shadow-[0_14px_32px_rgba(0,0,0,0.6)]'
                }`}
              >
                {item.artworkUrl ? (
                  <Artwork src={item.artworkUrl} alt={item.title} sizeClass="w-full h-full" className="rounded-none border-0" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
                    <Disc3 size={42} strokeWidth={1.25} />
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </div>

      {/* Focused Record Caption */}
      <div className="mt-2 flex flex-col items-center gap-0.5 text-center">
        <Link to={focused.to} className="text-[15px] font-semibold text-[var(--text-primary)] hover:underline">
          {focused.title}
        </Link>
        {focused.subtitle && <span className="text-[12px] text-[var(--text-secondary)]">{focused.subtitle}</span>}
      </div>
    </div>
  );
}
