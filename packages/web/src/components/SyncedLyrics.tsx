import { BookmarkPlus, Check, MessageSquareQuote } from 'lucide-react';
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

  const [captureMode, setCaptureMode] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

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
    if (activeIdx < 0 || captureMode) return;
    const el = lineRefs.current[activeIdx];
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx, captureMode]);

  useEffect(() => {
    if (!savedToast) return;
    const t = window.setTimeout(() => setSavedToast(null), 1800);
    return () => window.clearTimeout(t);
  }, [savedToast]);

  if (!track) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <MessageSquareQuote size={24} strokeWidth={1.5} />
        <p className="text-[14px]">Play a track to see synced lyrics</p>
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-4 py-8 px-4">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-6 rounded-md bg-white/8 w-3/4 animate-pulse" />
        ))}
      </div>
    );
  }

  if (!lines.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <MessageSquareQuote size={24} strokeWidth={1.5} />
        <p className="text-[14px]">No lyrics found for this track</p>
      </div>
    );
  }

  const handleLineClick = (line: LyricLine) => {
    if (captureMode) {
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
      setSavedToast(`Saved at ${formatTimestampMs(line.startMs)}`);
      setCaptureMode(false);
      return;
    }
    if (synced) seekTo(line.startMs / 1000);
  };

  return (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--hairline)]">
        <span className="text-[11px] text-[var(--text-muted)]">
          {savedToast ? (
            <span className="inline-flex items-center gap-1 text-[var(--accent)] font-medium">
              <Check size={12} /> {savedToast}
            </span>
          ) : (
            `${synced ? (query.data?.wordSynced ? 'Word-synced' : 'Line-synced') : 'Plain text'} · ${query.data?.source}`
          )}
        </span>

        {synced && (
          <button
            type="button"
            onClick={() => setCaptureMode((v) => !v)}
            aria-pressed={captureMode}
            className={`inline-flex items-center gap-1 h-8 px-3 rounded-full text-[11.5px] font-medium transition-colors ${
              captureMode
                ? 'bg-[var(--accent-solid)] text-white'
                : 'bg-white/6 text-[var(--text-secondary)] hover:bg-white/12 hover:text-[var(--text-primary)]'
            }`}
          >
            <BookmarkPlus size={12} strokeWidth={1.75} />
            <span>{captureMode ? 'Tap line to save' : 'Clip lyric'}</span>
          </button>
        )}
      </div>

      <div
        className={`flex-1 overflow-y-auto px-4 shelf-scroll ${fullScreen ? 'py-10 space-y-6' : 'py-6 space-y-4'}`}
        style={
          fullScreen
            ? {
                maskImage: 'linear-gradient(to bottom, transparent 0%, black 8%, black 86%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 8%, black 86%, transparent 100%)',
              }
            : undefined
        }
      >
        {lines.map((line, idx) => {
          const isActive = idx === activeIdx;
          const isPast = synced && activeIdx >= 0 && idx < activeIdx;

          return (
            <button
              key={`${line.startMs}-${idx}`}
              ref={(el) => {
                lineRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => handleLineClick(line)}
              disabled={!synced}
              className={`block w-full text-left rounded-lg px-2.5 py-1.5 min-h-9 transition-[color,opacity,background-color] duration-200 ${
                captureMode ? 'hover:bg-[var(--accent-soft)] cursor-copy' : ''
              } ${fullScreen ? 'text-[27px] leading-[1.32] font-medium' : 'text-[16px] leading-[1.42] font-medium'} ${
                !synced
                  ? 'text-[var(--text-primary)] cursor-default'
                  : isActive
                    ? 'text-[var(--text-primary)] opacity-100'
                    : isPast
                      ? 'text-[var(--text-primary)] opacity-35 hover:opacity-80'
                      : 'text-[var(--text-primary)] opacity-30 hover:opacity-80'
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
          );
        })}
      </div>
    </div>
  );
}
