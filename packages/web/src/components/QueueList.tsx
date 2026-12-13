import { ArrowDown, ArrowUp, Bookmark, ChevronDown, ListMusic, Pause, Play, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { formatTime, itemArtistText } from '@/lib/api';
import { formatRangeMs } from '@/state/bestPartsMath';
import { usePlayerStore } from '@/state/store';
import { Artwork } from './Artwork';

export function QueueList({ variant = 'list' }: { variant?: 'list' | 'vinyl-crate' }) {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const playing = usePlayerStore((s) => s.playing);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueueItem = usePlayerStore((s) => s.reorderQueueItem);
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue);
  const [expandedCrate, setExpandedCrate] = useState(false);

  if (!queue.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <ListMusic size={24} strokeWidth={1.5} />
        <p className="text-[14px]">Queue is empty</p>
      </div>
    );
  }

  if (variant === 'vinyl-crate') {
    const upcoming = queue
      .map((item, idx) => ({ item, idx }))
      .filter(({ idx }) => idx > queueIndex);
    const visibleUpcoming = expandedCrate ? upcoming : upcoming.slice(0, 5);
    const hiddenCount = Math.max(0, upcoming.length - visibleUpcoming.length);

    return (
      <div className="flex h-full flex-col min-h-0">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--hairline)]">
          <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
            {upcoming.length > 0 ? `${upcoming.length} upcoming` : 'End of queue'}
          </span>
          {upcoming.length > 0 && (
            <button
              type="button"
              onClick={clearUpcomingQueue}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.06] transition-colors"
            >
              <Trash2 size={12} strokeWidth={1.5} />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-3.5 py-3.5 shelf-scroll">
          {upcoming.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
              <p className="text-[13.5px]">No upcoming records in the crate</p>
            </div>
          ) : (
            visibleUpcoming.map(({ item, idx }, pos) => (
              <div
                key={`${item.id}-${item.bestPartMeta?.partId ?? idx}-${idx}`}
                className={`group/vinyl relative flex items-center gap-3.5 rounded-2xl p-2.5 transition-all duration-200 ${
                  pos === 0
                    ? 'bg-white/[0.07] hover:bg-white/[0.11]'
                    : 'bg-white/[0.025] hover:bg-white/[0.08]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void jumpToQueueIndex(idx)}
                  className="flex flex-1 min-w-0 items-center gap-4 text-left"
                >
                  {/* Tactile Vinyl Sleeve + Hover Peek Animation */}
                  <div className="relative flex h-14 w-[74px] shrink-0 items-center">
                    <div className="absolute right-0.5 top-1/2 -translate-y-1/2 size-12 rounded-full border border-white/15 vibe-vinyl-grooves shadow-md flex items-center justify-center transition-transform duration-300 ease-[var(--ease-out)] group-hover/vinyl:translate-x-2.5 group-hover/vinyl:rotate-[36deg]">
                      <div className="size-5 rounded-full overflow-hidden border border-white/25">
                        <Artwork src={item.artworkUrl} alt="" sizeClass="w-full h-full" className="rounded-full border-0" />
                      </div>
                    </div>
                    <div className="relative z-10 size-14 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#141418] shadow-[0_8px_20px_rgba(0,0,0,0.55)] transition-transform duration-300 ease-[var(--ease-out)] group-hover/vinyl:-translate-x-0.5">
                      <Artwork src={item.artworkUrl} alt={item.title} sizeClass="w-full h-full" className="rounded-xl border-0" />
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 group-hover/vinyl:opacity-100 transition-opacity">
                        <Play size={16} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    {pos === 0 && (
                      <span className="inline-block text-[10.5px] font-medium text-white/60 mb-0.5">
                        Spinning next
                      </span>
                    )}
                    <div className="truncate text-[14px] font-medium text-[var(--text-primary)] leading-snug">
                      {item.title}
                    </div>
                    <div className="truncate text-[12px] text-[var(--text-secondary)] mt-0.5">
                      {itemArtistText(item)}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {item.durationSec !== undefined && item.durationSec > 0 && (
                    <span className="text-[11.5px] text-[var(--text-muted)] tabular-nums group-hover/vinyl:hidden pr-1">
                      {formatTime(item.durationSec)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeFromQueue(idx)}
                    aria-label={`Remove ${item.title} from queue`}
                    className="hidden group-hover/vinyl:flex size-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/12 hover:text-white transition-colors"
                  >
                    <X size={13} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))
          )}

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpandedCrate(true)}
              className="mt-1 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-white/[0.09] hover:text-[var(--text-primary)] transition-colors"
            >
              <ChevronDown size={14} strokeWidth={1.5} />
              <span>Show all {upcoming.length} upcoming</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--hairline)]">
        <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
          {queueIndex + 1} / {queue.length} queued
        </span>
        {queue.length > queueIndex + 1 && (
          <button
            type="button"
            onClick={clearUpcomingQueue}
            className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/6"
          >
            <Trash2 size={12} strokeWidth={1.5} />
            <span>Clear upcoming</span>
          </button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2.5 shelf-scroll">
        {queue.map((item, idx) => {
          const isCurrent = idx === queueIndex;
          const isBefore = idx < queueIndex;
          return (
            <div
              key={`${item.id}-${item.bestPartMeta?.partId ?? idx}-${idx}`}
              className={`group flex w-full items-center gap-2 rounded-xl p-1.5 transition-colors ${
                isCurrent
                  ? 'vibe-glass-lens text-[var(--text-primary)]'
                  : isBefore
                    ? 'opacity-45 hover:opacity-85 hover:bg-white/5'
                    : 'hover:bg-white/6'
              }`}
            >
              <button
                type="button"
                onClick={() => void jumpToQueueIndex(idx)}
                className="flex flex-1 min-w-0 items-center gap-2.5 text-left"
              >
                <div className="relative shrink-0">
                  <Artwork src={item.artworkUrl} alt={item.title} sizeClass="size-10" className="rounded-md" />
                  <span
                    className={`absolute inset-0 flex items-center justify-center rounded-md bg-black/55 text-white transition-opacity ${
                      isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {isCurrent && playing ? (
                      <Pause size={14} strokeWidth={1.5} />
                    ) : (
                      <Play size={14} strokeWidth={1.5} fill="currentColor" />
                    )}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-[13px] font-medium ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                    {item.title}
                  </div>
                  <div className="flex items-center gap-1.5 truncate text-[11px] text-[var(--text-secondary)]">
                    <span className="truncate">{itemArtistText(item)}</span>
                    {item.bestPartMeta && (
                      <span className="inline-flex items-center gap-0.5 shrink-0 rounded bg-white/10 px-1.5 py-0.2 text-[10px] font-medium tabular-nums text-[var(--text-primary)]">
                        <Bookmark size={9} strokeWidth={1.75} />
                        {item.bestPartMeta.label ? `${item.bestPartMeta.label} · ` : ''}
                        {formatRangeMs(item.bestPartMeta.startMs, item.bestPartMeta.endMs)}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-0.5 shrink-0">
                {!isCurrent && (
                  <div className="hidden group-hover:flex items-center gap-0.5">
                    {idx > 0 && idx - 1 !== queueIndex && (
                      <button
                        type="button"
                        onClick={() => reorderQueueItem(idx, idx - 1)}
                        aria-label={`Move ${item.title} up`}
                        className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)]"
                      >
                        <ArrowUp size={13} />
                      </button>
                    )}
                    {idx < queue.length - 1 && idx + 1 !== queueIndex && (
                      <button
                        type="button"
                        onClick={() => reorderQueueItem(idx, idx + 1)}
                        aria-label={`Move ${item.title} down`}
                        className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)]"
                      >
                        <ArrowDown size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeFromQueue(idx)}
                      aria-label={`Remove ${item.title} from queue`}
                      className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-white/10 hover:text-red-400"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                {item.durationSec !== undefined && item.durationSec > 0 && (
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums group-hover:hidden pl-1">
                    {formatTime(item.durationSec)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
