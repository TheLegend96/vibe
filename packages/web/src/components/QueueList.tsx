import { ArrowDown, ArrowUp, Bookmark, ListMusic, Pause, Play, Trash2, X } from 'lucide-react';
import { formatTime, itemArtistText } from '@/lib/api';
import { formatRangeMs } from '@/state/bestPartsMath';
import { usePlayerStore } from '@/state/store';
import { Artwork } from './Artwork';

export function QueueList() {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const playing = usePlayerStore((s) => s.playing);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const reorderQueueItem = usePlayerStore((s) => s.reorderQueueItem);
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue);

  if (!queue.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <ListMusic size={24} strokeWidth={1.5} />
        <p className="text-[14px]">Queue is empty</p>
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
                  ? 'bg-[var(--accent-soft)] border border-[var(--accent)]/35 text-[var(--text-primary)]'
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
                      <span className="inline-flex items-center gap-0.5 shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.2 text-[10px] font-medium tabular-nums text-[var(--accent)]">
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
