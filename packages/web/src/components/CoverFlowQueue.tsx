import { Pause, Play, Search, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTime, itemArtistText } from '@/lib/api';
import { usePlayerStore } from '@/state/store';
import { Artwork } from './Artwork';

const SCROLL_GRACE_MS = 3400;
const LEAVE_GRACE_MS = 1800;
const WHEEL_THRESHOLD = 48;

export function CoverFlowQueue() {
  const queue = usePlayerStore((s) => s.queue);
  const queueIndex = usePlayerStore((s) => s.queueIndex);
  const playing = usePlayerStore((s) => s.playing);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue);

  const [focusIndex, setFocusIndex] = useState(queueIndex);
  const [filter, setFilter] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const wheelAccumRef = useRef(0);
  const dragStartXRef = useRef<number | null>(null);
  const draggedRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);
  const pointerInsideRef = useRef(false);
  const searchFocusedRef = useRef(false);
  const filterRef = useRef('');
  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  filterRef.current = filter;

  useEffect(() => {
    setFocusIndex(queueIndex);
  }, [queueIndex]);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoTuck = useCallback(
    (delayMs: number) => {
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (!pointerInsideRef.current && !searchFocusedRef.current && !filterRef.current.trim()) {
          setDrawerOpen(false);
        }
      }, delayMs);
    },
    [clearHideTimer],
  );

  const revealFinderTemporarily = useCallback(() => {
    setDrawerOpen(true);
    if (!pointerInsideRef.current && !searchFocusedRef.current && !filterRef.current.trim()) {
      scheduleAutoTuck(SCROLL_GRACE_MS);
    } else {
      clearHideTimer();
    }
  }, [scheduleAutoTuck, clearHideTimer]);

  useEffect(() => {
    return () => clearHideTimer();
  }, [clearHideTimer]);

  const filteredList = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return queue
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          itemArtistText(item).toLowerCase().includes(q)
        );
      });
  }, [queue, filter]);

  if (!queue.length) {
    return (
      <div className="flex flex-1 items-center justify-center text-[14px] text-white/60">
        Queue is empty
      </div>
    );
  }

  const clampedFocus = Math.max(0, Math.min(queue.length - 1, focusIndex));
  const focusedTrack = queue[clampedFocus]!;
  const isFocusedPlaying = clampedFocus === queueIndex;
  const upcomingCount = Math.max(0, queue.length - queueIndex - 1);

  const stepFocus = (delta: number) => {
    setFocusIndex((prev) => {
      const next = Math.max(0, Math.min(queue.length - 1, prev + delta));
      rowRefs.current[next]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return next;
    });
  };

  // Smooth delta-accumulated scrolling: avoids jerky jumps and never moves the Cover Flow box horizontally
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const primaryDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(primaryDelta) < 2) return;
    revealFinderTemporarily();
    wheelAccumRef.current += primaryDelta;
    if (Math.abs(wheelAccumRef.current) >= WHEEL_THRESHOLD) {
      const dir = wheelAccumRef.current > 0 ? 1 : -1;
      wheelAccumRef.current = 0;
      stepFocus(dir);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartXRef.current = e.clientX;
    draggedRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartXRef.current === null) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) >= 44) {
      draggedRef.current = true;
      dragStartXRef.current = e.clientX;
      revealFinderTemporarily();
      stepFocus(dx < 0 ? 1 : -1);
    }
  };

  const handlePointerUp = () => {
    dragStartXRef.current = null;
    window.setTimeout(() => {
      draggedRef.current = false;
    }, 50);
  };

  const handleSelectTrack = (idx: number) => {
    if (draggedRef.current) return;
    setFocusIndex(idx);
    if (idx === queueIndex) {
      void togglePlay();
    } else {
      void jumpToQueueIndex(idx);
    }
  };

  const visibleStart = Math.max(0, clampedFocus - 3);
  const visibleEnd = Math.min(queue.length - 1, clampedFocus + 3);
  const visibleItems: Array<{ item: (typeof queue)[number]; idx: number }> = [];
  for (let i = visibleStart; i <= visibleEnd; i++) {
    visibleItems.push({ item: queue[i]!, idx: i });
  }

  return (
    <div className="relative flex w-full flex-1 min-h-0 items-center justify-center px-4 select-none overflow-hidden py-2">
      {/* Main Centered Stage: Locked in Place (Overlay Drawer Never Shifts Vinyls) */}
      <div
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex w-full max-w-5xl flex-col items-center justify-center cursor-grab active:cursor-grabbing"
      >
        <div
          className="relative flex w-full items-center justify-center h-[290px] sm:h-[340px] lg:h-[360px]"
          style={{ perspective: '1300px', transformStyle: 'preserve-3d' }}
        >
          {visibleItems.map(({ item, idx }) => {
            const offset = idx - clampedFocus;
            const abs = Math.abs(offset);
            const sign = offset < 0 ? -1 : 1;
            const isCenter = offset === 0;
            const isCurrent = idx === queueIndex;

            const translateX = isCenter ? 0 : sign * (158 + (abs - 1) * 54);
            const translateZ = isCenter ? 52 : -88 - (abs - 1) * 56;
            const rotateY = isCenter ? 0 : sign * -45;
            const scale = isCenter ? 1.04 : Math.max(0.7, 0.86 - abs * 0.05);
            const opacity = isCenter ? 1 : Math.max(0.24, 0.84 - abs * 0.18);
            const zIndex = 30 - abs;

            return (
              <button
                key={`${item.id}-${item.bestPartMeta?.partId ?? idx}-${idx}`}
                type="button"
                onClick={() => handleSelectTrack(idx)}
                aria-label={isCurrent ? `${item.title} (Now playing)` : `Play ${item.title}`}
                style={{
                  transform: `translate3d(${translateX}px, 0px, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                  zIndex,
                  opacity,
                  transformStyle: 'preserve-3d',
                }}
                className="group/cf absolute flex flex-col items-center cursor-pointer transition-[transform,opacity] duration-300 ease-[var(--ease-out)] focus:outline-none"
              >
                <div className="relative size-[220px] sm:size-[254px] lg:size-[276px] flex items-center justify-center">
                  {/* Grooved Vinyl Disc */}
                  <div
                    className={`absolute right-[-28px] top-1/2 -translate-y-1/2 size-[86%] rounded-full border border-white/15 vibe-vinyl-grooves shadow-[0_16px_40px_rgba(0,0,0,0.75)] flex items-center justify-center transition-transform duration-500 ease-[var(--ease-out)] ${
                      isCenter
                        ? isCurrent && playing
                          ? 'translate-x-5'
                          : 'translate-x-1.5 group-hover/cf:translate-x-5'
                        : '-translate-x-7 opacity-75 group-hover/cf:-translate-x-1.5'
                    }`}
                  >
                    <div
                      className={`relative size-[42%] rounded-full overflow-hidden border border-white/25 ${
                        isCurrent && playing ? 'vibe-vinyl-spin' : 'vibe-vinyl-paused'
                      }`}
                    >
                      <Artwork src={item.artworkUrl} alt="" eager sizeClass="w-full h-full" className="rounded-full border-0" />
                      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-3 rounded-full bg-[#0a0a0c] border border-white/30" />
                    </div>
                  </div>

                  {/* Album Cover Sleeve */}
                  <div
                    className={`relative z-10 size-full overflow-hidden rounded-2xl bg-[#101014] border transition-all duration-300 shadow-[0_24px_58px_rgba(0,0,0,0.8)] ${
                      isCenter
                        ? 'border-white/16'
                        : 'border-white/[0.07] brightness-75 group-hover/cf:brightness-100 group-hover/cf:-translate-y-1.5'
                    }`}
                  >
                    <Artwork src={item.artworkUrl} alt={item.title} eager sizeClass="w-full h-full" className="rounded-2xl border-0" />

                    <span
                      className={`absolute right-3 bottom-3 flex size-10 items-center justify-center rounded-full bg-white text-[#08080a] shadow-lg transition-all duration-200 ${
                        isCenter
                          ? 'opacity-0 group-hover/cf:opacity-100 scale-95 group-hover/cf:scale-100'
                          : 'opacity-0 group-hover/cf:opacity-95'
                      }`}
                    >
                      {isCurrent && playing ? (
                        <Pause size={16} strokeWidth={1.75} fill="currentColor" />
                      ) : (
                        <Play size={16} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
                      )}
                    </span>
                  </div>
                </div>

                {/* Subtle Apple Floor Reflection */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none mt-2 h-7 w-[86%] rounded-b-2xl bg-gradient-to-b from-white/[0.07] to-transparent opacity-45 blur-[2px]"
                />
              </button>
            );
          })}
        </div>

        {/* Clean Caption + Scroll Affordance & Anchored Find Action (No Mid-Air Chevrons) */}
        <div className="relative z-40 flex flex-col items-center gap-1.5 px-4 text-center mt-1 max-w-md">
          <span className="text-[11px] font-medium text-white/50 tabular-nums">
            {isFocusedPlaying
              ? 'Now Spinning'
              : clampedFocus > queueIndex
                ? `Up Next · #${clampedFocus - queueIndex}`
                : `Played · ${clampedFocus + 1} of ${queue.length}`}
          </span>
          <h2 className="truncate text-[19px] sm:text-[21px] font-semibold tracking-tight text-white max-w-[340px] sm:max-w-[440px]">
            {focusedTrack.title}
          </h2>
          <p className="truncate text-[13px] text-white/60 max-w-[340px] sm:max-w-[440px]">
            {itemArtistText(focusedTrack)}
          </p>

          <div className="flex items-center gap-2.5 pt-2 text-[11.5px] text-white/40">
            <span>Scroll or drag to flip</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                pointerInsideRef.current = false;
                setDrawerOpen((open) => !open);
                if (!drawerOpen) scheduleAutoTuck(SCROLL_GRACE_MS);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5 py-1 text-[11.5px] font-medium text-white/75 hover:bg-white/[0.14] hover:text-white transition-colors"
            >
              <Search size={11} strokeWidth={1.6} />
              <span>Find in {queue.length}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Overlay Floating Right-Side "Find Songs" Drawer (zero Cover Flow horizontal jitter) */}
      <aside
        aria-label="Find songs in Up Next"
        aria-hidden={!drawerOpen}
        inert={!drawerOpen}
        onMouseEnter={() => {
          pointerInsideRef.current = true;
          clearHideTimer();
        }}
        onMouseLeave={() => {
          pointerInsideRef.current = false;
          if (!searchFocusedRef.current && !filterRef.current.trim()) {
            scheduleAutoTuck(LEAVE_GRACE_MS);
          }
        }}
        className={`absolute right-4 sm:right-6 top-4 bottom-4 z-50 flex w-[300px] sm:w-[328px] max-h-[430px] my-auto flex-col rounded-2xl vibe-glass overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.65)] transition-[opacity,transform] duration-350 ease-[var(--ease-out)] ${
          drawerOpen
            ? 'opacity-100 translate-x-0 pointer-events-auto'
            : 'opacity-0 translate-x-8 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[var(--hairline)] shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <Search size={13} strokeWidth={1.5} className="shrink-0 text-white/45" />
            <input
              type="text"
              inputMode="search"
              value={filter}
              onFocus={() => {
                searchFocusedRef.current = true;
                clearHideTimer();
              }}
              onBlur={() => {
                searchFocusedRef.current = false;
                if (!pointerInsideRef.current && !filterRef.current.trim()) {
                  scheduleAutoTuck(LEAVE_GRACE_MS);
                }
              }}
              onChange={(e) => {
                setFilter(e.currentTarget.value);
                clearHideTimer();
              }}
              placeholder={`Find in ${queue.length} songs…`}
              aria-label="Search Up Next queue"
              className="h-7 w-full min-w-0 bg-transparent text-[12.5px] text-white placeholder:text-white/40 focus:outline-none"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label="Clear queue filter"
                className="flex size-6 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
              >
                <X size={12} strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {upcomingCount > 0 && (
              <button
                type="button"
                onClick={clearUpcomingQueue}
                title="Clear upcoming"
                aria-label="Clear upcoming"
                className="flex size-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/[0.07] hover:text-white transition-colors"
              >
                <Trash2 size={13} strokeWidth={1.5} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearHideTimer();
                pointerInsideRef.current = false;
                setDrawerOpen(false);
              }}
              aria-label="Close queue drawer"
              className="flex size-7 items-center justify-center rounded-lg text-white/45 hover:bg-white/[0.07] hover:text-white transition-colors"
            >
              <X size={13} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="flex flex-1 min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5 shelf-scroll">
          {filteredList.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-white/45">No matching tracks.</p>
          ) : (
            filteredList.map(({ item, idx }) => {
              const isCurrent = idx === queueIndex;
              const isFocused = idx === clampedFocus;
              const isBefore = idx < queueIndex;
              return (
                <div
                  key={`${item.id}-${item.bestPartMeta?.partId ?? idx}-${idx}`}
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  onMouseEnter={() => setFocusIndex(idx)}
                  className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors ${
                    isCurrent
                      ? 'bg-white/[0.12]'
                      : isFocused
                        ? 'bg-white/[0.07]'
                        : isBefore
                          ? 'opacity-45 hover:opacity-90 hover:bg-white/[0.05]'
                          : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTrack(idx)}
                    className="flex flex-1 min-w-0 items-center gap-2.5 text-left"
                  >
                    <Artwork src={item.artworkUrl} alt={item.title} sizeClass="size-8" className="rounded-lg shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[12.5px] font-medium ${isCurrent ? 'text-white' : 'text-white/90'}`}>
                        {item.title}
                      </p>
                      <p className="truncate text-[11px] text-white/50">{itemArtistText(item)}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isCurrent && playing ? (
                      <Play size={10} strokeWidth={1.75} fill="currentColor" className="text-white mr-1" />
                    ) : (
                      item.durationSec !== undefined &&
                      item.durationSec > 0 && (
                        <span className="text-[11px] tabular-nums text-white/40 group-hover:hidden pr-0.5">
                          {formatTime(item.durationSec)}
                        </span>
                      )
                    )}
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => removeFromQueue(idx)}
                        aria-label={`Remove ${item.title} from queue`}
                        className="hidden group-hover:flex size-6 items-center justify-center rounded-full text-white/40 hover:bg-white/10 hover:text-white transition-colors"
                      >
                        <X size={12} strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
