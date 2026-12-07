import {
  Bookmark,
  Film,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useId, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { RangeSlider, type ScrubberMarker } from '@/components/RangeSlider';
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
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleSidePanel = usePlayerStore((s) => s.toggleSidePanel);
  const toggleVideoMode = usePlayerStore((s) => s.toggleVideoMode);
  const setFullScreen = usePlayerStore((s) => s.setFullScreen);
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const clearError = usePlayerStore((s) => s.clearError);

  const shuffle = useLibraryStore((s) => s.shuffle);
  const repeat = useLibraryStore((s) => s.repeat);
  const volume = useLibraryStore((s) => s.volume);
  const muted = useLibraryStore((s) => s.muted);
  const videoEnabled = useLibraryStore((s) => s.videoEnabled);
  const eqPreset = useLibraryStore((s) => s.equalizer.preset);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const userParts = useLibraryStore((s) => (currentTrack ? s.bestPartsBySong[currentTrack.id] ?? EMPTY_PARTS : EMPTY_PARTS));

  const toggleShuffle = useLibraryStore((s) => s.toggleShuffle);
  const cycleRepeat = useLibraryStore((s) => s.cycleRepeat);
  const setVolume = useLibraryStore((s) => s.setVolume);
  const toggleMute = useLibraryStore((s) => s.toggleMute);
  const toggleLike = useLibraryStore((s) => s.toggleLikeLocal);
  const saveBestPart = useLibraryStore((s) => s.saveBestPart);

  const studioPopId = useId();
  const studioPopRef = useRef<HTMLDivElement | null>(null);

  const isLiked = currentTrack ? likedTracks.some((t) => t.id === currentTrack.id) : false;
  const hasTrack = Boolean(currentTrack);
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const artistId = currentTrack?.artists?.[0]?.id;
  const studioActive = sidePanel === 'best-parts' || sidePanel === 'eq' || videoEnabled;

  const markers = useMemo<ScrubberMarker[]>(() => {
    const out: ScrubberMarker[] = [];
    if (autoBestPart) {
      out.push({
        id: 'auto-best-part',
        timeSec: autoBestPart.startMs / 1000,
        endSec: autoBestPart.endMs ? autoBestPart.endMs / 1000 : undefined,
        kind: 'auto',
        label: autoBestPart.source === 'heatmap' ? 'Most replayed' : 'Detected chorus',
      });
    }
    for (const p of userParts) {
      out.push({
        id: p.id,
        timeSec: p.startMs / 1000,
        endSec: p.endMs ? p.endMs / 1000 : undefined,
        kind: 'user',
        label: p.label ?? 'Saved Best Part',
      });
    }
    return out;
  }, [autoBestPart, userParts]);

  const handleQuickMark = () => {
    if (!currentTrack) return;
    const durMs = Math.round((duration || currentTrack.durationSec || 0) * 1000);
    saveBestPart(currentTrack, { startMs: Math.round(currentTime * 1000) }, durMs);
  };

  const closeStudioPopover = () => {
    try {
      (studioPopRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
    } catch {
      // Ignore if already dismissed.
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center gap-2 px-4 pt-8 pb-3 bg-gradient-to-t from-[var(--bg-page)] via-[var(--bg-page)]/88 to-transparent">
      {error && (
        <div
          role="alert"
          className="pointer-events-auto flex items-center gap-3 rounded-xl bg-[var(--bg-card)] border border-[var(--hairline-strong)] px-3.5 py-2 text-[13px] shadow-xl max-w-xl"
        >
          <span className="text-[var(--text-primary)]">{error}</span>
          {(errorCode === 'bot_gate' || errorCode === 'age_gate') && (
            <button
              type="button"
              onClick={() => {
                clearError();
                setAuthModalOpen(true);
              }}
              className="shrink-0 rounded-lg bg-[var(--accent-solid)] px-2.5 py-1 text-[12px] font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            onClick={clearError}
            aria-label="Dismiss error"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X size={14} strokeWidth={1.5} />
          </button>
        </div>
      )}

      <footer
        aria-label="Player"
        className="pointer-events-auto w-full max-w-4xl rounded-2xl bg-[var(--bg-float)] backdrop-blur-2xl border border-[var(--hairline-strong)] px-3.5 py-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
      >
        <div className="vibe-dock-grid">
          {/* Left: Primary Transport */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={toggleShuffle}
              aria-label="Shuffle"
              aria-pressed={shuffle}
              className={`vibe-dock-secondary-transport size-9 items-center justify-center rounded-lg transition-colors ${
                shuffle ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shuffle size={15} strokeWidth={1.5} />
            </button>

            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => void prevTrack()}
              aria-label="Previous"
              className="flex size-9 items-center justify-center rounded-lg text-[var(--text-primary)] disabled:opacity-35 hover:bg-white/8 transition-colors"
            >
              <SkipBack size={16} strokeWidth={1.5} fill="currentColor" />
            </button>

            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => void togglePlay()}
              aria-label={playing ? 'Pause' : 'Play'}
              className="flex size-10 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--bg-page)] disabled:opacity-35 hover:opacity-90 active:scale-95 transition-[opacity,transform]"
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
              className="flex size-9 items-center justify-center rounded-lg text-[var(--text-primary)] disabled:opacity-35 hover:bg-white/8 transition-colors"
            >
              <SkipForward size={16} strokeWidth={1.5} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={cycleRepeat}
              aria-label={repeat === 'one' ? 'Repeat one' : repeat === 'all' ? 'Repeat all' : 'Repeat'}
              className={`vibe-dock-secondary-transport size-9 items-center justify-center rounded-lg transition-colors ${
                repeat !== 'off' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <RepeatIcon size={15} strokeWidth={1.5} />
            </button>
          </div>

          {/* Center: Clean Track Identity + Single Quick Mark + Scrubber */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              disabled={!hasTrack}
              onClick={() => hasTrack && setFullScreen(true)}
              aria-label="Open Now Playing"
              className="group relative shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              <Artwork src={currentTrack?.artworkUrl} alt={currentTrack?.title ?? 'No track'} sizeClass="size-11" className="rounded-lg" />
              {hasTrack && (
                <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 size={14} strokeWidth={1.5} />
                </span>
              )}
            </button>

            <div className="min-w-0 flex-1 flex flex-col">
              {currentTrack ? (
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]">
                    <button type="button" onClick={() => setFullScreen(true)} className="inline-flex h-7 items-center hover:underline text-left truncate">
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

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleQuickMark}
                      title="Bookmark current timestamp to Best Parts (B)"
                      aria-label="Bookmark current moment to Best Parts"
                      className="inline-flex items-center gap-1 h-7 rounded-full bg-white/6 px-2.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] transition-colors"
                    >
                      <Bookmark size={11} strokeWidth={1.75} />
                      <span className="vibe-dock-mark-label">Mark</span>
                    </button>

                    <div className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {formatTime(currentTime)} <span className="opacity-60">/</span> {formatRemaining(currentTime, duration)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[13px] text-[var(--text-muted)]">Choose a track to start listening</div>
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

          {/* Right: Core Secondary Controls + Single Studio Popover Menu + Volume */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              disabled={!currentTrack}
              onClick={() => currentTrack && toggleLike(currentTrack)}
              aria-label={isLiked ? 'Unlike current track' : 'Like current track'}
              aria-pressed={isLiked}
              className={`vibe-dock-secondary-action flex size-9 items-center justify-center rounded-lg disabled:opacity-35 transition-colors ${
                isLiked ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Heart size={16} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={() => toggleSidePanel('lyrics')}
              aria-label="Lyrics"
              aria-pressed={sidePanel === 'lyrics'}
              title="Lyrics (L)"
              className={`flex size-9 items-center justify-center rounded-lg transition-colors ${
                sidePanel === 'lyrics'
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/6'
              }`}
            >
              <MessageSquareQuote size={16} strokeWidth={1.5} />
            </button>

            <button
              type="button"
              onClick={() => toggleSidePanel('queue')}
              aria-label="Up Next"
              aria-pressed={sidePanel === 'queue'}
              title="Queue"
              className={`vibe-dock-secondary-action flex size-9 items-center justify-center rounded-lg transition-colors ${
                sidePanel === 'queue'
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/6'
              }`}
            >
              <ListMusic size={16} strokeWidth={1.5} />
            </button>

            <button
              type="button"
              popoverTarget={studioPopId}
              aria-label="Studio tools"
              title="Best Parts, EQ & Video"
              className={`flex size-9 items-center justify-center rounded-lg transition-colors ${
                studioActive
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/6'
              }`}
            >
              <MoreHorizontal size={16} strokeWidth={1.5} />
            </button>

            <div id={studioPopId} ref={studioPopRef} popover="auto" className="vibe-dock-popover">
              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    toggleSidePanel('best-parts');
                    closeStudioPopover();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-white/8"
                >
                  <span className="flex items-center gap-2">
                    <Bookmark size={15} strokeWidth={1.5} className={sidePanel === 'best-parts' ? 'text-[var(--accent)]' : ''} />
                    <span>Best Parts Studio</span>
                  </span>
                  <kbd className="text-[11px] font-mono text-[var(--text-muted)]">B</kbd>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleSidePanel('eq');
                    closeStudioPopover();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-white/8"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal size={15} strokeWidth={1.5} className={sidePanel === 'eq' ? 'text-[var(--accent)]' : ''} />
                    <span>Audio Equalizer</span>
                  </span>
                  <span className="text-[11px] capitalize text-[var(--text-muted)]">
                    {eqPreset === 'flat' ? 'E' : eqPreset.replace('-', ' ')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void toggleVideoMode();
                    if (!videoEnabled && currentTrack) setFullScreen(true);
                    closeStudioPopover();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-white/8"
                >
                  <span className="flex items-center gap-2">
                    <Film size={15} strokeWidth={1.5} className={videoEnabled ? 'text-[var(--accent)]' : ''} />
                    <span>{videoEnabled ? 'Audio only' : 'Music Video'}</span>
                  </span>
                  <kbd className="text-[11px] font-mono text-[var(--text-muted)]">V</kbd>
                </button>
              </div>
            </div>

            <div className="vibe-dock-volume items-center gap-1 pl-1 w-22">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/6"
              >
                {muted || volume === 0 ? <VolumeX size={15} strokeWidth={1.5} /> : <Volume2 size={15} strokeWidth={1.5} />}
              </button>
              <RangeSlider
                value={muted ? 0 : volume * 100}
                max={100}
                step={1}
                label="Volume"
                valueText={`${Math.round((muted ? 0 : volume) * 100)}%`}
                onChange={(v) => setVolume(v / 100)}
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
