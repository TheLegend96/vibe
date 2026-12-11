import { Bookmark, Check, Pause, Play, Plus, Repeat, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  PRESET_BEST_PART_LABELS,
  formatRangeMs,
  formatTimestampMs,
  isNearAuto,
  nudgeMs,
  sortedUserParts,
} from '@/state/bestPartsMath';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { UserBestPart } from '@/types';

const EMPTY_PARTS: UserBestPart[] = [];

export function BestPartsStudio({ compact = false }: { compact?: boolean }) {
  const track = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const autoBestPart = usePlayerStore((s) => s.autoBestPart);
  const activeLoop = usePlayerStore((s) => s.activeSectionLoop);

  const seekTo = usePlayerStore((s) => s.seekTo);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const setSectionLoop = usePlayerStore((s) => s.setSectionLoop);

  const userParts = useLibraryStore((s) => (track ? s.bestPartsBySong[track.id] ?? EMPTY_PARTS : EMPTY_PARTS));
  const saveBestPart = useLibraryStore((s) => s.saveBestPart);
  const updateBestPart = useLibraryStore((s) => s.updateBestPart);
  const removeBestPart = useLibraryStore((s) => s.removeBestPart);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [labelEdits, setLabelEdits] = useState<Record<string, string>>({});

  if (!track) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] p-6">
        <Bookmark size={22} strokeWidth={1.5} />
        <p className="text-[13px]">Play a song to save your favorite moments.</p>
      </div>
    );
  }

  const currentMs = Math.round(currentTime * 1000);
  const durationMs = Math.round((duration || track.durationSec || 0) * 1000);
  const ordered = sortedUserParts(userParts);

  const handleSaveNew = () => {
    saveBestPart(track, { startMs: currentMs }, durationMs);
  };

  const handleSaveSuggested = () => {
    if (!autoBestPart) return;
    saveBestPart(
      track,
      {
        startMs: autoBestPart.startMs,
        endMs: autoBestPart.endMs,
        label: autoBestPart.source === 'heatmap' ? 'Popular part' : 'Chorus',
      },
      durationMs,
    );
  };

  const jumpTo = (ms: number) => {
    seekTo(ms / 1000);
    if (!playing) void togglePlay();
  };

  const toggleLoopForPart = (part: UserBestPart) => {
    const isLooping = activeLoop?.videoId === track.id && activeLoop.partId === part.id;
    if (isLooping) {
      setSectionLoop(null);
      return;
    }
    let endMs = part.endMs;
    if (endMs === undefined) {
      const fallbackEnd = durationMs > 0 ? Math.min(durationMs, part.startMs + 15_000) : part.startMs + 15_000;
      endMs = Math.max(part.startMs + 2000, fallbackEnd);
      updateBestPart(track.id, part.id, { endMs }, durationMs);
    }
    setSectionLoop({ videoId: track.id, partId: part.id, startMs: part.startMs, endMs });
    if (!playing) void togglePlay();
  };

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto px-3.5 py-3 shelf-scroll">
      <button
        type="button"
        onClick={handleSaveNew}
        className="flex h-10 w-full shrink-0 items-center justify-between rounded-xl bg-[var(--accent-solid)] px-3.5 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] active:scale-[0.98] transition-[background-color,transform]"
      >
        <span className="flex items-center gap-2">
          <Plus size={15} strokeWidth={1.75} />
          <span>Save this moment</span>
        </span>
        <span className="text-[12px] tabular-nums opacity-70">{formatTimestampMs(currentMs)}</span>
      </button>

      {autoBestPart && (
        <div className="rounded-xl bg-white/[0.04] border border-[var(--hairline)] px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-[var(--text-secondary)]">
              {autoBestPart.source === 'heatmap' ? 'Most replayed' : 'Suggested chorus'}
            </div>
            <div className="mt-0.5 text-[13px] font-medium tabular-nums text-[var(--text-primary)]">
              {formatRangeMs(autoBestPart.startMs, autoBestPart.endMs)}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => jumpTo(autoBestPart.startMs)}
              className="h-8 rounded-lg bg-white/8 px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/14 transition-colors"
            >
              Play
            </button>
            <button
              type="button"
              onClick={handleSaveSuggested}
              className="h-8 rounded-lg bg-white/8 px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/14 transition-colors"
            >
              Save
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {ordered.length > 0 && (
          <div className="px-0.5 text-[12px] font-medium text-[var(--text-muted)]">
            Saved ({ordered.length})
          </div>
        )}

        {!ordered.length ? (
          <div className="rounded-xl border border-dashed border-[var(--hairline-strong)] p-4 text-center text-[12px] text-[var(--text-muted)]">
            Save any part of a song to jump straight back to it later.
          </div>
        ) : (
          ordered.map((part, idx) => {
            const isEditing = editingId === part.id;
            const isLooping = activeLoop?.videoId === track.id && activeLoop.partId === part.id;
            const nearAuto = isNearAuto(part.startMs, autoBestPart?.startMs);
            const isInside =
              currentMs >= part.startMs - 400 && (part.endMs ? currentMs <= part.endMs : currentMs <= part.startMs + 6000);
            const displayLabel = part.label || `Moment ${idx + 1}`;
            const labelDraft = labelEdits[part.id] ?? part.label ?? '';

            return (
              <div
                key={part.id}
                className={`rounded-xl border p-2.5 transition-colors ${
                  isLooping
                    ? 'vibe-glass-lens border-white/25'
                    : isInside
                      ? 'bg-[var(--bg-raised)] border-[var(--hairline-strong)]'
                      : 'bg-white/[0.03] border-[var(--hairline)] hover:border-[var(--hairline-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => jumpTo(part.startMs)}
                    className="flex items-center gap-2 min-w-0 text-left group"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[var(--text-primary)] group-hover:bg-[var(--accent-solid)] group-hover:text-[var(--accent-ink)] transition-colors">
                      {isInside && playing ? (
                        <Pause size={12} fill="currentColor" />
                      ) : (
                        <Play size={12} fill="currentColor" className="ml-0.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">{displayLabel}</div>
                      <div className="flex items-center gap-1.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                        <span>{formatRangeMs(part.startMs, part.endMs)}</span>
                        {nearAuto && <span className="text-[10px] text-[var(--text-muted)]">· Peak</span>}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleLoopForPart(part)}
                      aria-label={isLooping ? 'Stop looping' : 'Loop'}
                      aria-pressed={isLooping}
                      className={`inline-flex items-center justify-center gap-1 h-8 min-w-8 px-2 rounded-lg text-[11px] font-medium transition-colors ${
                        isLooping
                          ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
                          : 'bg-white/6 text-[var(--text-secondary)] hover:bg-white/12 hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Repeat size={13} strokeWidth={1.5} />
                      {!compact && <span>Loop</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(isEditing ? null : part.id)}
                      aria-label={isEditing ? `Done editing ${displayLabel}` : `Edit ${displayLabel}`}
                      className={`inline-flex items-center justify-center h-8 min-w-8 px-2.5 rounded-lg text-[11px] font-medium transition-colors ${
                        isEditing
                          ? 'bg-white/16 text-[var(--text-primary)]'
                          : 'bg-white/6 text-[var(--text-secondary)] hover:bg-white/12'
                      }`}
                    >
                      {isEditing ? <Check size={13} strokeWidth={1.75} /> : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeBestPart(track.id, part.id)}
                      aria-label={`Delete ${displayLabel}`}
                      className="flex size-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/10 hover:text-red-400 transition-colors"
                    >
                      <Trash2 size={14} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-2.5 pt-2.5 border-t border-[var(--hairline)] flex flex-col gap-2.5">
                    <input
                      type="text"
                      maxLength={48}
                      value={labelDraft}
                      onChange={(e) => setLabelEdits((m) => ({ ...m, [part.id]: e.currentTarget.value }))}
                      onBlur={() => updateBestPart(track.id, part.id, { label: labelDraft }, durationMs)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          updateBestPart(track.id, part.id, { label: labelDraft }, durationMs);
                          e.currentTarget.blur();
                        }
                      }}
                      placeholder="Name this moment"
                      className="h-9 w-full rounded-lg bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-white/40"
                    />

                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_BEST_PART_LABELS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setLabelEdits((m) => ({ ...m, [part.id]: preset }));
                            updateBestPart(track.id, part.id, { label: preset }, durationMs);
                          }}
                          className={`h-8 rounded-full px-3 text-[11px] font-medium transition-colors ${
                            part.label === preset
                              ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
                              : 'bg-white/6 text-[var(--text-secondary)] hover:bg-white/12'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[var(--text-secondary)] tabular-nums">
                        Start · {formatTimestampMs(part.startMs)}
                      </span>
                      <div className="flex items-center gap-1">
                        {([-500, 500] as const).map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() =>
                              updateBestPart(
                                track.id,
                                part.id,
                                { startMs: nudgeMs(part.startMs, delta, durationMs) },
                                durationMs,
                              )
                            }
                            className="h-8 rounded-md bg-white/8 px-2.5 tabular-nums text-[var(--text-primary)] hover:bg-white/15"
                          >
                            {delta > 0 ? `+${delta / 1000}s` : `${delta / 1000}s`}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateBestPart(
                              track.id,
                              part.id,
                              { endMs: Math.max(part.startMs + 1500, currentMs) },
                              durationMs,
                            )
                          }
                          className="h-8 rounded-md bg-white/10 px-2.5 font-medium text-[var(--text-primary)] hover:bg-white/18"
                        >
                          Set end
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
