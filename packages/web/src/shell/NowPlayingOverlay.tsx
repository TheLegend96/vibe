import {
  Bookmark,
  ChevronDown,
  Film,
  Heart,
  ListMusic,
  MessageSquareQuote,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { playerEngine } from '@/audio/playerEngine';
import { Artwork } from '@/components/Artwork';
import { BestPartsStudio } from '@/components/BestPartsStudio';
import { EqualizerStudio } from '@/components/EqualizerStudio';
import { QueueList } from '@/components/QueueList';
import { RangeSlider, type ScrubberMarker } from '@/components/RangeSlider';
import { SyncedLyrics } from '@/components/SyncedLyrics';
import { formatRemaining, formatTime, isDesktopApp, itemArtistText } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { UserBestPart } from '@/types';

const EMPTY_PARTS: UserBestPart[] = [];

export function NowPlayingOverlay() {
  const fullScreen = usePlayerStore((s) => s.fullScreen);
  const tab = usePlayerStore((s) => s.fullScreenTab);
  const track = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const streamInfo = usePlayerStore((s) => s.streamInfo);
  const autoBestPart = usePlayerStore((s) => s.autoBestPart);
  const activeLoop = usePlayerStore((s) => s.activeSectionLoop);

  const setFullScreen = usePlayerStore((s) => s.setFullScreen);
  const setFullScreenTab = usePlayerStore((s) => s.setFullScreenTab);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleVideoMode = usePlayerStore((s) => s.toggleVideoMode);

  const videoEnabled = useLibraryStore((s) => s.videoEnabled);
  const shuffle = useLibraryStore((s) => s.shuffle);
  const repeat = useLibraryStore((s) => s.repeat);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const userParts = useLibraryStore((s) => (track ? s.bestPartsBySong[track.id] ?? EMPTY_PARTS : EMPTY_PARTS));

  const toggleShuffle = useLibraryStore((s) => s.toggleShuffle);
  const cycleRepeat = useLibraryStore((s) => s.cycleRepeat);
  const toggleLike = useLibraryStore((s) => s.toggleLikeLocal);
  const saveBestPart = useLibraryStore((s) => s.saveBestPart);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const desktop = isDesktopApp();
  const isOpen = Boolean(fullScreen && track);
  const showVideo = Boolean(isOpen && videoEnabled && streamInfo?.videoUrl);

  // In Music Video mode, hide side drawer by default so video owns center stage;
  // in Audio mode, show Lyrics cleanly beside the album sleeve.
  const [panelOpen, setPanelOpen] = useState(!videoEnabled);

  useEffect(() => {
    setPanelOpen(!videoEnabled);
  }, [videoEnabled, isOpen]);

  useEffect(() => {
    if (!isOpen) {
      playerEngine.bindVideoElement(null);
      return;
    }
    const el = videoRef.current;
    playerEngine.bindVideoElement(el);
    if (videoEnabled && streamInfo?.videoUrl) {
      playerEngine.loadVideoStream(streamInfo.videoUrl);
    }
    return () => playerEngine.bindVideoElement(null);
  }, [isOpen, videoEnabled, streamInfo?.videoUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (videoEnabled && panelOpen) setPanelOpen(false);
        else setFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, videoEnabled, panelOpen, setFullScreen]);

  const markers = useMemo<ScrubberMarker[]>(() => {
    const out: ScrubberMarker[] = [];
    if (autoBestPart) {
      out.push({
        id: 'fs-auto',
        timeSec: autoBestPart.startMs / 1000,
        kind: 'auto',
        label: autoBestPart.source === 'heatmap' ? 'Popular part' : 'Chorus',
      });
    }
    for (const p of userParts) {
      out.push({ id: p.id, timeSec: p.startMs / 1000, kind: 'user', label: p.label ?? 'Saved moment' });
    }
    return out;
  }, [autoBestPart, userParts]);

  if (!track) return null;

  const isLiked = likedTracks.some((t) => t.id === track.id);
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const artistId = track.artists?.[0]?.id;
  const isMomentsTab = tab === 'best-parts' || tab === 'eq';

  const handleMarkHere = () => {
    const durMs = Math.round((duration || track.durationSec || 0) * 1000);
    saveBestPart(track, { startMs: Math.round(currentTime * 1000) }, durMs);
    setFullScreenTab('best-parts');
    setPanelOpen(true);
  };

  const handleModeTabClick = (targetTab: 'lyrics' | 'queue' | 'moments') => {
    const matchesCurrent = targetTab === 'moments' ? isMomentsTab : tab === targetTab;
    if (matchesCurrent && panelOpen) {
      setPanelOpen(false);
      return;
    }
    if (targetTab === 'moments') setFullScreenTab('best-parts');
    else setFullScreenTab(targetTab);
    setPanelOpen(true);
  };

  const panelTitle = tab === 'queue' ? 'Up Next' : tab === 'eq' ? 'Sound' : 'Saved moments';

  const renderPanelBody = (withHeader: boolean) => (
    <div className="flex h-full min-h-0 flex-col">
      {withHeader && (
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.08]">
          <span className="text-[13px] font-medium text-white">{panelTitle}</span>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            aria-label="Hide side panel"
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X size={15} strokeWidth={1.5} />
          </button>
        </div>
      )}
      <div className="flex-1 min-h-0 flex flex-col">
        {tab === 'lyrics' && <SyncedLyrics fullScreen />}
        {tab === 'queue' && <QueueList />}
        {tab === 'best-parts' && <BestPartsStudio />}
        {tab === 'eq' && <EqualizerStudio />}
      </div>
    </div>
  );

  const controlsCluster = (centeredWide: boolean) => (
    <div className={`flex flex-col ${centeredWide ? 'gap-2.5 w-full max-w-4xl mx-auto' : 'gap-4'}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className={centeredWide ? 'flex items-baseline gap-2.5 min-w-0 flex-wrap' : 'flex flex-col gap-0.5 min-w-0'}>
            <h1 className={`vibe-heading truncate tracking-tight font-semibold text-white ${centeredWide ? 'text-[19px]' : 'text-[22px]'}`}>
              {track.title}
            </h1>
            <div className="flex items-center gap-2 truncate text-[14px] text-white/70">
              {artistId ? (
                <Link
                  to={`/artist/${encodeURIComponent(artistId)}`}
                  onClick={() => setFullScreen(false)}
                  className="inline-flex h-7 items-center truncate hover:text-white hover:underline"
                >
                  {itemArtistText(track)}
                </Link>
              ) : (
                <span className="truncate">{itemArtistText(track)}</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleMarkHere}
            title="Save current moment"
            aria-label="Save current moment"
            className="flex size-9 shrink-0 items-center justify-center rounded-full vibe-glass text-white/80 hover:text-white transition-colors"
          >
            <Bookmark size={15} strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={() => toggleLike(track)}
            aria-label={isLiked ? 'Unlike track' : 'Like track'}
            aria-pressed={isLiked}
            className={`flex size-9 shrink-0 items-center justify-center rounded-full vibe-glass transition-colors ${
              isLiked ? 'text-white' : 'text-white/75 hover:text-white'
            }`}
          >
            <Heart size={15} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <RangeSlider
          value={currentTime}
          max={duration || 1}
          step={0.25}
          alwaysThumb
          label="Playback progress"
          valueText={`${formatTime(currentTime)} of ${formatTime(duration)}`}
          markers={markers}
          activeLoop={activeLoop && activeLoop.videoId === track.id ? activeLoop : null}
          onChange={seekTo}
        />
        <div className="flex justify-between text-[12px] tabular-nums text-white/55">
          <span>{formatTime(currentTime)}</span>
          <span>{formatRemaining(currentTime, duration)}</span>
        </div>
      </div>

      <div className={`flex items-center justify-center ${centeredWide ? 'gap-4' : 'gap-5 pt-1'}`}>
        <button
          type="button"
          onClick={toggleShuffle}
          aria-label="Shuffle"
          aria-pressed={shuffle}
          className={`flex size-9 items-center justify-center rounded-full transition-colors ${
            shuffle ? 'vibe-glass-lens text-white' : 'text-white/60 hover:text-white'
          }`}
        >
          <Shuffle size={17} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => void prevTrack()}
          aria-label="Previous"
          className="flex size-10 items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
        >
          <SkipBack size={22} strokeWidth={1.5} fill="currentColor" />
        </button>
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={playing ? 'Pause' : 'Play'}
          className={`flex items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] active:scale-95 transition-[background-color,transform] ${
            centeredWide ? 'size-12' : 'size-14'
          }`}
        >
          {playing ? (
            <Pause size={centeredWide ? 20 : 24} strokeWidth={1.75} fill="currentColor" />
          ) : (
            <Play size={centeredWide ? 20 : 24} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => void nextTrack(false)}
          aria-label="Next"
          className="flex size-10 items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
        >
          <SkipForward size={22} strokeWidth={1.5} fill="currentColor" />
        </button>
        <button
          type="button"
          onClick={cycleRepeat}
          aria-label="Repeat"
          className={`flex size-9 items-center justify-center rounded-full transition-colors ${
            repeat !== 'off' ? 'vibe-glass-lens text-white' : 'text-white/60 hover:text-white'
          }`}
        >
          <RepeatIcon size={17} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );

  return (
    <section
      aria-label="Now Playing"
      aria-hidden={!isOpen}
      inert={!isOpen}
      data-open={isOpen ? 'true' : 'false'}
      className="vibe-now-playing fixed inset-0 z-50 flex flex-col bg-[#08080a] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Dynamic Artwork Atmosphere (artwork supplies all color) */}
      {track.artworkUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={track.artworkUrl}
            alt=""
            className="h-full w-full object-cover scale-125 blur-[110px] brightness-[0.34] saturate-150 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/20 to-black/65" />
        </div>
      )}

      {/* Top Floating Liquid Glass Bar */}
      {desktop && <div className="relative z-20 h-3 w-full shrink-0 app-drag" aria-hidden="true" />}
      <div className={`relative z-20 flex items-center justify-between gap-3 px-5 ${desktop ? 'pt-0.5' : 'pt-4'}`}>
        <div className="flex items-center gap-2 shrink-0 app-no-drag">
          {desktop && <div className="w-16 h-10 app-drag shrink-0" aria-hidden="true" />}
          <button
            type="button"
            onClick={() => setFullScreen(false)}
            aria-label="Close Now Playing"
            className="flex size-10 items-center justify-center rounded-full vibe-glass text-white transition-colors hover:brightness-110"
          >
            <ChevronDown size={18} strokeWidth={1.5} />
          </button>
        </div>

        <div className={desktop ? 'flex-1 h-10 app-drag min-w-2' : 'flex-1'} aria-hidden="true" />

        {/* Liquid Glass 3-Mode Pill: Lyrics | Up Next | Moments */}
        <div
          role="tablist"
          aria-label="Now Playing views"
          className="app-no-drag flex items-center gap-1 rounded-full vibe-glass p-1 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={panelOpen && tab === 'lyrics'}
            onClick={() => handleModeTabClick('lyrics')}
            className={`inline-flex items-center gap-1.5 h-8 rounded-full px-4 text-[13px] font-medium transition-colors ${
              panelOpen && tab === 'lyrics' ? 'vibe-glass-lens text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <MessageSquareQuote size={14} strokeWidth={1.5} />
            <span>Lyrics</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={panelOpen && tab === 'queue'}
            onClick={() => handleModeTabClick('queue')}
            className={`inline-flex items-center gap-1.5 h-8 rounded-full px-4 text-[13px] font-medium transition-colors ${
              panelOpen && tab === 'queue' ? 'vibe-glass-lens text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <ListMusic size={14} strokeWidth={1.5} />
            <span>Up Next</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={panelOpen && isMomentsTab}
            onClick={() => handleModeTabClick('moments')}
            className={`inline-flex items-center gap-1.5 h-8 rounded-full px-4 text-[13px] font-medium transition-colors ${
              panelOpen && isMomentsTab ? 'vibe-glass-lens text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <Bookmark size={14} strokeWidth={1.5} />
            <span>Moments</span>
          </button>
        </div>

        <div className={desktop ? 'flex-1 h-10 app-drag min-w-2' : 'flex-1'} aria-hidden="true" />

        <button
          type="button"
          onClick={() => void toggleVideoMode()}
          aria-label="Toggle music video"
          aria-pressed={videoEnabled}
          className={`app-no-drag inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full text-[13px] font-medium transition-colors shrink-0 ${
            videoEnabled
              ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
              : 'vibe-glass text-white/85 hover:text-white'
          }`}
        >
          <Film size={15} strokeWidth={1.5} />
          <span className="hidden sm:inline">Video</span>
        </button>
      </div>

      {/* MUSIC VIDEO CENTER-STAGE THEATER */}
      {videoEnabled ? (
        <div className="relative z-10 flex flex-1 min-h-0 flex-col items-center justify-between px-6 pb-5 pt-2">
          <div className="flex flex-1 min-h-0 w-full items-center justify-center py-2">
            <div
              onClick={() => void togglePlay()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  void togglePlay();
                }
              }}
              aria-label={playing ? 'Pause music video' : 'Play music video'}
              style={{ width: 'min(100%, calc((100vh - 236px) * 16 / 9), 1240px)' }}
              className="relative aspect-video w-full cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_28px_84px_rgba(0,0,0,0.85)] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            >
              {showVideo ? (
                <video ref={videoRef} muted playsInline className="h-full w-full object-contain bg-black" />
              ) : (
                <div className="relative flex h-full w-full items-center justify-center">
                  <Artwork
                    src={track.artworkUrl}
                    alt={track.title}
                    eager
                    sizeClass="h-full max-h-[80%] aspect-square"
                    className="rounded-xl border-0 opacity-60"
                  />
                  <span className="absolute rounded-full vibe-glass px-3.5 py-1.5 text-[12px] font-medium text-white">
                    {streamInfo ? 'Video unavailable for this song' : 'Loading video…'}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="w-full shrink-0 pt-2">{controlsCluster(true)}</div>

          {panelOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setPanelOpen(false)}
                className="fixed inset-0 z-25 bg-black/40"
              />
              <div className="fixed right-5 top-16 bottom-36 z-30 flex w-[min(360px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl vibe-glass animate-fade-enter">
                {renderPanelBody(true)}
              </div>
            </>
          )}
        </div>
      ) : (
        /* AUDIO MODE: Album cover on left + Boxless Lyrics directly over ambient art on right */
        <div
          className={`relative z-10 mx-auto w-full max-w-6xl flex-1 min-h-0 px-6 lg:px-10 py-5 ${
            panelOpen
              ? 'grid grid-cols-1 md:grid-cols-[minmax(250px,360px)_minmax(0,1fr)] lg:grid-cols-[minmax(320px,410px)_minmax(0,1fr)] items-center gap-6 lg:gap-12 overflow-y-auto md:overflow-hidden'
              : 'flex items-center justify-center overflow-y-auto'
          }`}
        >
          <div className="flex flex-col items-center md:items-stretch gap-5 w-full max-w-[380px] md:max-w-[400px] mx-auto">
            <div className="relative aspect-square w-full max-h-[38vh] md:max-h-[46vh] lg:max-h-none overflow-hidden rounded-2xl bg-black/35 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
              <Artwork src={track.artworkUrl} alt={track.title} eager sizeClass="w-full h-full" className="rounded-2xl border-0" />
            </div>

            {controlsCluster(false)}
          </div>

          {panelOpen &&
            (tab === 'lyrics' ? (
              <div className="flex min-h-[280px] md:min-h-0 h-full flex-col overflow-hidden">
                {renderPanelBody(false)}
              </div>
            ) : (
              <div className="flex min-h-[280px] md:min-h-0 h-full flex-col overflow-hidden rounded-2xl vibe-glass">
                {renderPanelBody(true)}
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
