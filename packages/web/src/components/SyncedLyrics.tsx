import { Bookmark, Check, MessageSquareQuote } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, itemArtistText } from '@/lib/api';
import { formatTimestampMs } from '@/state/bestPartsMath';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { LyricLine } from '@/types';

function activeLineIndex(lines: LyricLine[], currentMs: number): number {
  if (!lines.length) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startMs <= currentMs + 180) active = i;
    else break;
  }
  return active;
}

export function SyncedLyrics({ fullScreen = false }: { fullScreen?: boolean }) {
  const track = usePlayerStore((s) => s.currentTrack);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const saveBestPart = useLibraryStore((s) => s.saveBestPart);

  const [savedAtMs, setSavedAtMs] = useState<number | null>(null);

  const artist = track ? itemArtistText(track) : '';
  const query = useQuery({
    queryKey: ['lyrics', track?.id],
    enabled: Boolean(track),
    staleTime: 30 * 60_000,
    queryFn: ({ signal }) =>
      api.lyrics(
        {
          videoId: track!.id,
          title: track!.title,
          artist,
          durationSec: track?.durationSec,
        },
        signal,
      ),
  });

  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const currentMs = currentTime * 1000;
  const lines = query.data?.lines ?? [];
  const synced = query.data?.synced ?? false;
  const activeIdx = synced ? activeLineIndex(lines, currentMs) : -1;

  useEffect(() => {
    if (activeIdx < 0) return;
    const el = lineRefs.current[activeIdx];
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx]);

  useEffect(() => {
    if (savedAtMs === null) return;
    const t = window.setTimeout(() => setSavedAtMs(null), 1600);
    return () => window.clearTimeout(t);
  }, [savedAtMs]);

  if (!track) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <MessageSquareQuote size={24} strokeWidth={1.5} />
        <p className="text-[14px]">Play a song to see lyrics</p>
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className={`flex flex-col gap-5 ${fullScreen ? 'py-16 px-4' : 'py-8 px-4'}`}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-7 rounded-md bg-white/8 w-3/4" />
        ))}
      </div>
    );
  }

  if (!lines.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <MessageSquareQuote size={24} strokeWidth={1.5} />
        <p className="text-[14px]">Lyrics not available for this song</p>
      </div>
    );
  }

  const handleSaveLine = (line: LyricLine) => {
    const durMs = Math.round((duration || track.durationSec || 0) * 1000);
    saveBestPart(
      track,
      {
        startMs: line.startMs,
        ...(line.endMs && line.endMs > line.startMs + 1000 ? { endMs: line.endMs } : {}),
        label: line.text.slice(0, 44),
      },
      durMs,
    );
    setSavedAtMs(line.startMs);
  };

  return (
    <div className="relative flex h-full flex-col min-h-0">
      {savedAtMs !== null && (
        <div className="pointer-events-none absolute right-4 top-3 z-10 inline-flex items-center gap-1.5 rounded-full vibe-glass px-3 py-1 text-[12px] font-medium text-white">
          <Check size={13} strokeWidth={1.75} />
          <span>Saved at {formatTimestampMs(savedAtMs)}</span>
        </div>
      )}

      <div
        className={`flex-1 overflow-y-auto shelf-scroll ${
          fullScreen ? 'px-2 py-14 space-y-6' : 'px-4 py-6 space-y-4'
        }`}
        style={{
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 86%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 10%, black 86%, transparent 100%)',
        }}
      >
        {lines.map((line, idx) => {
          const isActive = idx === activeIdx;
          const isPast = synced && activeIdx >= 0 && idx < activeIdx;

          return (
            <div key={`${line.startMs}-${idx}`} className="group/lyric flex items-start gap-2">
              <button
                ref={(el) => {
                  lineRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => synced && seekTo(line.startMs / 1000)}
                disabled={!synced}
                className={`block flex-1 text-left rounded-xl px-2 py-1.5 min-h-9 transition-[color,opacity,transform] duration-300 ${
                  fullScreen ? 'text-[30px] md:text-[36px] leading-[1.26] font-semibold tracking-tight' : 'text-[16px] leading-[1.42] font-medium'
                } ${
                  !synced
                    ? 'text-[var(--text-primary)] cursor-default'
                    : isActive
                      ? 'text-white opacity-100'
                      : isPast
                        ? 'text-white opacity-[0.12] hover:opacity-50'
                        : 'text-white opacity-45 hover:opacity-85'
                }`}
              >
                {line.words?.length ? (
                  <span>
                    {line.words.map((w, wi) => {
                      const lit = currentMs >= w.startMs;
                      return (
                        <span
                          key={`${w.startMs}-${wi}`}
                          className={`transition-opacity duration-100 ${
                            isActive ? (lit ? 'opacity-100' : 'opacity-45') : ''
                          }`}
                        >
                          {w.text}
                        </span>
                      );
                    })}
                  </span>
                ) : (
                  line.text
                )}
              </button>

              {synced && (
                <button
                  type="button"
                  onClick={() => handleSaveLine(line)}
                  aria-label={`Save lyric moment: ${line.text.slice(0, 32)}`}
                  title="Save line to moments"
                  className="mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-full text-white/60 opacity-0 group-hover/lyric:opacity-100 focus-visible:opacity-100 hover:bg-white/12 hover:text-white transition-opacity"
                >
                  <Bookmark size={14} strokeWidth={1.5} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
