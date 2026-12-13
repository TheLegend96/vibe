import {
  Bookmark,
  Check,
  ListMusic,
  Loader2,
  Maximize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { RangeSlider, type ScrubberMarker } from '@/components/RangeSlider';
import { useUpdateStatus } from '@/components/UpdateDialog';
import { formatRemaining, formatTime, itemArtistText } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { UserBestPart } from '@/types';

const EMPTY_PARTS: UserBestPart[] = [];

export function PlayerDock() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const loading = usePlayerStore((s) => s.loading);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const error = usePlayerStore((s) => s.error);
  const errorCode = usePlayerStore((s) => s.errorCode);
  const sidePanel = usePlayerStore((s) => s.sidePanel);
  const autoBestPart = usePlayerStore((s) => s.autoBestPart);
  const activeLoop = usePlayerStore((s) => s.activeSectionLoop);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleSidePanel = usePlayerStore((s) => s.toggleSidePanel);
  const setFullScreen = usePlayerStore((s) => s.setFullScreen);
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const setUpdateModalOpen = usePlayerStore((s) => s.setUpdateModalOpen);
  const dismissedUpdateVersion = usePlayerStore((s) => s.dismissedUpdateVersion);
  const dismissUpdateNotice = usePlayerStore((s) => s.dismissUpdateNotice);
  const clearError = usePlayerStore((s) => s.clearError);
  const { data: updateState } = useUpdateStatus();

  const updateBannerVersion =
    !error &&
    updateState?.update &&
    (updateState.status === 'available' || updateState.status === 'ready') &&
    dismissedUpdateVersion !== updateState.update.version
      ? updateState.update.version
      : null;

  const volume = useLibraryStore((s) => s.volume);
  const muted = useLibraryStore((s) => s.muted);
  const recentlyPlayed = useLibraryStore((s) => s.recentlyPlayed);
  const userParts = useLibraryStore((s) => (currentTrack ? s.bestPartsBySong[currentTrack.id] ?? EMPTY_PARTS : EMPTY_PARTS));

  const setVolume = useLibraryStore((s) => s.setVolume);
  const toggleMute = useLibraryStore((s) => s.toggleMute);
  const saveBestPart = useLibraryStore((s) => s.saveBestPart);

  const volumePopId = useId();
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!justSaved) return;
    const t = window.setTimeout(() => setJustSaved(false), 1400);
    return () => window.clearTimeout(t);
  }, [justSaved]);

  const hasTrack = Boolean(currentTrack);
  const artistId = currentTrack?.artists?.[0]?.id;

  const markers = useMemo<ScrubberMarker[]>(() => {
    const out: ScrubberMarker[] = [];
    if (autoBestPart) {
      out.push({
        id: 'auto-best-part',
        timeSec: autoBestPart.startMs / 1000,
        endSec: autoBestPart.endMs ? autoBestPart.endMs / 1000 : undefined,
        kind: 'auto',
        label: autoBestPart.source === 'heatmap' ? 'Popular part' : 'Chorus',
      });
    }
    for (const p of userParts) {
      out.push({
        id: p.id,
        timeSec: p.startMs / 1000,
        endSec: p.endMs ? p.endMs / 1000 : undefined,
        kind: 'user',
        label: p.label ?? 'Saved moment',
      });
    }
    return out;
  }, [autoBestPart, userParts]);

  const handleSaveMoment = () => {
    if (!currentTrack) return;
    const durMs = Math.round((duration || currentTrack.durationSec || 0) * 1000);
    saveBestPart(currentTrack, { startMs: Math.round(currentTime * 1000) }, durMs);
    setJustSaved(true);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-4 pb-3.5">
      {updateBannerVersion && (
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-3 rounded-2xl vibe-glass px-3.5 py-2 text-[13px] max-w-xl"
        >
          <span className="text-[var(--text-primary)]">
            {updateState?.status === 'ready'
              ? `Vibe ${updateBannerVersion} is ready to install`
              : `Vibe ${updateBannerVersion} is available`}
          </span>
          <button
            type="button"
            onClick={() => setUpdateModalOpen(true)}
            className="shrink-0 h-8 rounded-full bg-[var(--accent-solid)] px-3.5 text-[12px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
          >
            {updateState?.status === 'ready' ? 'Restart' : 'Update'}
          </button>
          <button
            type="button"
            onClick={() => dismissUpdateNotice(updateBannerVersion)}
            aria-label="Dismiss update notice"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)] transition-colors"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="pointer-events-auto flex items-center gap-3 rounded-2xl vibe-glass px-3.5 py-2 text-[13px] max-w-xl"
        >
          <span className="text-[var(--text-primary)]">{error}</span>
          {(errorCode === 'bot_gate' || errorCode === 'age_gate') && (
            <button
              type="button"
              onClick={() => {
                clearError();
                setAuthModalOpen(true, 'cookie');
              }}
              className="shrink-0 h-8 rounded-lg bg-[var(--accent-solid)] px-3 text-[12px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
            >
              Browser cookie
            </button>
          )}
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss error"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-primary)] transition-colors"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      {!hasTrack ? (
        recentlyPlayed[0] ? (
          <button
            type="button"
            onClick={() => void playTrack(recentlyPlayed[0], recentlyPlayed)}
            className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full vibe-glass pl-2 pr-3.5 py-1.5 text-[13px] text-[var(--text-primary)] hover:bg-white/10 transition-colors group shadow-lg"
          >
            <Artwork src={recentlyPlayed[0].artworkUrl} alt="" sizeClass="size-7" className="rounded-full" />
            <span className="max-w-[220px] truncate text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
              Resume <strong className="font-medium text-[var(--text-primary)]">{recentlyPlayed[0].title}</strong>
            </span>
            <span className="flex size-6 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)]">
              <Play size={11} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
            </span>
          </button>
        ) : null
      ) : (
      <footer
        aria-label="Player"
        className="pointer-events-auto w-full max-w-[780px] rounded-[24px] vibe-glass px-3.5 py-2"
      >
        <div className="vibe-dock-grid">
          {/* Primary Transport: Previous, Play/Pause, Next */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => void prevTrack()}
              aria-label="Previous"
              className="flex size-9 items-center justify-center rounded-full text-[var(--text-primary)] disabled:opacity-35 hover:bg-white/10 transition-colors"
            >
              <SkipBack size={16} strokeWidth={1.5} fill="currentColor" />
            </button>

            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => void togglePlay()}
              aria-label={playing ? 'Pause' : 'Play'}
              className="flex size-10 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)] disabled:opacity-35 hover:bg-[var(--accent-hover)] active:scale-95 transition-[opacity,transform,background-color]"
            >
              {loading ? (
                <Loader2 size={17} strokeWidth={1.75} className="animate-spin" />
              ) : playing ? (
                <Pause size={17} strokeWidth={1.75} fill="currentColor" />
              ) : (
                <Play size={17} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
              )}
            </button>

            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => void nextTrack(false)}
              aria-label="Next"
              className="flex size-9 items-center justify-center rounded-full text-[var(--text-primary)] disabled:opacity-35 hover:bg-white/10 transition-colors"
            >
              <SkipForward size={16} strokeWidth={1.5} fill="currentColor" />
            </button>
          </div>

          {/* Center: Clean Track Identity + Sleek Inline Scrubber */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => hasTrack && setFullScreen(true)}
              aria-label="Open Now Playing"
              className="group relative shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Artwork
                src={currentTrack?.artworkUrl}
                alt={currentTrack?.title ?? 'No track'}
                sizeClass="size-10"
                className="rounded-xl"
              />
              {hasTrack && (
                <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 size={13} strokeWidth={1.5} />
                </span>
              )}
            </button>

            <div className="min-w-0 flex-1 flex flex-col">
              {currentTrack ? (
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]">
                    <button
                      type="button"
                      onClick={() => setFullScreen(true)}
                      className="inline-flex h-7 items-center hover:underline text-left truncate"
                    >
                      {currentTrack.title}
                    </button>
                    {itemArtistText(currentTrack) && (
                      <>
                        <span className="text-[var(--text-muted)]">·</span>
                        {artistId ? (
                          <Link
                            to={`/artist/${encodeURIComponent(artistId)}`}
                            className="inline-flex h-7 items-center truncate text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline font-normal"
                          >
                            {itemArtistText(currentTrack)}
                          </Link>
                        ) : (
                          <span className="truncate text-[var(--text-secondary)] font-normal">
                            {itemArtistText(currentTrack)}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <div className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                    {formatTime(currentTime)} <span className="opacity-50">/</span> {formatRemaining(currentTime, duration)}
                  </div>
                </div>
              ) : (
                <div className="text-[13px] text-[var(--text-muted)]">Choose a song to play</div>
              )}

              <RangeSlider
                value={currentTime}
                max={duration || 1}
                step={0.25}
                label="Playback progress"
                valueText={`${formatTime(currentTime)} of ${formatTime(duration)}`}
                markers={markers}
                activeLoop={activeLoop && currentTrack && activeLoop.videoId === currentTrack.id ? activeLoop : null}
                onChange={seekTo}
              />
            </div>
          </div>

          {/* Right: 3 Essential Utilities (Save Moment, Up Next, Volume Popover) */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={!hasTrack}
              onClick={handleSaveMoment}
              title="Save moment (B)"
              aria-label="Save current moment"
              className={`vibe-dock-bookmark size-9 items-center justify-center rounded-full disabled:opacity-35 transition-colors ${
                justSaved
                  ? 'vibe-glass-lens text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10'
              }`}
            >
              {justSaved ? <Check size={15} strokeWidth={1.75} /> : <Bookmark size={15} strokeWidth={1.5} />}
            </button>

            <button
              type="button"
              onClick={() => toggleSidePanel('queue')}
              aria-label="Up Next"
              aria-pressed={sidePanel === 'queue'}
              title="Up Next"
              className={`flex size-9 items-center justify-center rounded-full transition-colors ${
                sidePanel === 'queue'
                  ? 'vibe-glass-lens text-white'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10'
              }`}
            >
              <ListMusic size={15} strokeWidth={1.5} />
            </button>

            <button
              type="button"
              popoverTarget={volumePopId}
              aria-label="Volume"
              title={`Volume ${Math.round((muted ? 0 : volume) * 100)}%`}
              className="flex size-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors"
            >
              {muted || volume === 0 ? <VolumeX size={15} strokeWidth={1.5} /> : <Volume2 size={15} strokeWidth={1.5} />}
            </button>

            <div id={volumePopId} popover="auto" className="vibe-volume-popover">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute' : 'Mute'}
                  className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)] transition-colors"
                >
                  {muted || volume === 0 ? <VolumeX size={15} strokeWidth={1.5} /> : <Volume2 size={15} strokeWidth={1.5} />}
                </button>
                <RangeSlider
                  value={muted ? 0 : volume * 100}
                  max={100}
                  step={1}
                  alwaysThumb
                  label="Volume slider"
                  valueText={`${Math.round((muted ? 0 : volume) * 100)}%`}
                  onChange={(v) => setVolume(v / 100)}
                />
                <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {Math.round((muted ? 0 : volume) * 100)}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </footer>
      )}
    </div>
  );
}
