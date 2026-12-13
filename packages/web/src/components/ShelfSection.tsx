import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import type { Shelf } from '@/types';
import { MediaCard } from './MediaCard';
import { TrackRow } from './TrackRow';

export function ShelfSection({ shelf }: { shelf: Shelf }) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  if (!shelf.items.length) return null;

  const scrollByAmount = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(360, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  if (shelf.layout === 'list') {
    const visible = shelf.items.slice(0, 12);
    return (
      <section className="flex flex-col gap-4">
        <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">{shelf.title}</h2>
        <div className="vibe-track-grid">
          {visible.map((item) => (
            <TrackRow key={item.id} track={item} contextQueue={shelf.items} />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">{shelf.title}</h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label={`Scroll ${shelf.title} left`}
            className="flex size-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
          >
            <ChevronLeft size={16} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label={`Scroll ${shelf.title} right`}
            className="flex size-8 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)] transition-colors"
          >
            <ChevronRight size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div ref={scrollerRef} className="shelf-scroll flex gap-4 overflow-x-auto py-1 px-0.5 -mx-1">
        {shelf.items.map((item, idx) => (
          <MediaCard key={`${item.id}-${idx}`} item={item} contextQueue={shelf.items} />
        ))}
      </div>
    </section>
  );
}
