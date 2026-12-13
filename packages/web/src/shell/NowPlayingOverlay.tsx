import {
  Bookmark,
  ChevronDown,
  Disc3,
  Film,
  Heart,
  ListMusic,
  Maximize2,
  MessageSquareQuote,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { playerEngine } from '@/audio/playerEngine';
import { Artwork } from '@/components/Artwork';
import { BestPartsStudio } from '@/components/BestPartsStudio';
import { CoverFlowQueue } from '@/components/CoverFlowQueue';
import { EqualizerStudio } from '@/components/EqualizerStudio';
import { QueueList } from '@/components/QueueList';
import { RangeSlider, type ScrubberMarker } from '@/components/RangeSlider';
import { SyncedLyrics } from '@/components/SyncedLyrics';
import { api, formatRemaining, formatTime, isDesktopApp, itemArtistText } from '@/lib/api';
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
  // in Audio mode, show Lyrics when available, otherwise center the Vinyl stage cleanly.
  const [panelOpen, setPanelOpen] = useState(!videoEnabled);
  const manualPanelRef = useRef(false);

  const lyricsProbe = useQuery({
    queryKey: ['lyrics', track?.id],
    enabled: Boolean(isOpen && track),
    staleTime: 30 * 60_000,
    queryFn: ({ signal }) =>
      api.lyrics(
        {
          videoId: track!.id,
          title: track!.title,
          artist: track ? itemArtistText(track) : '',
          durationSec: track?.durationSec,
        },
        signal,
      ),
  });

  useEffect(() => {
    manualPanelRef.current = false;
    setPanelOpen(!videoEnabled);
  }, [videoEnabled, isOpen, track?.id]);

  useEffect(() => {
    if (videoEnabled || !isOpen || manualPanelRef.current) return;
    if (tab === 'lyrics' && lyricsProbe.isFetched && !(lyricsProbe.data?.lines?.length)) {
      setPanelOpen(false);
    }
  }, [videoEnabled, isOpen, tab, lyricsProbe.isFetched, lyricsProbe.data]);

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

  const [hoverControls, setHoverControls] = useState(true);
  const [immersiveVideo, setImmersiveVideo] = useState(true);
  const [vinylMode, setVinylMode] = useState(true);
  const [selectedHeight, setSelectedHeight] = useState<number | null>(null);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  const scheduleHideControls = () => {
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    setHoverControls(true);
    hideTimerRef.current = window.setTimeout(() => {
      setHoverControls(false);
      setQualityMenuOpen(false);
    }, 2400);
  };

  useEffect(() => {
    setSelectedHeight(null);
    setQualityMenuOpen(false);
  }, [track?.id]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  if (!track) return null;

  const isLiked = likedTracks.some((t) => t.id === track.id);
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const artistId = track.artists?.[0]?.id;
  const isMomentsTab = tab === 'best-parts' || tab === 'eq';
  const qualities = streamInfo?.videoQualities ?? [];
  const activeHeight = selectedHeight ?? streamInfo?.videoHeight ?? qualities[0]?.height;

  const handleSelectQuality = (height: number, url: string) => {
    setSelectedHeight(height);
    setQualityMenuOpen(false);
    const el = videoRef.current;
    if (!el) return;
    const t = el.currentTime;
    const wasPlaying = !el.paused;
    el.src = url;
    el.currentTime = t;
    if (wasPlaying) {
      void el.play().catch(() => {});
    }
  };

  const handleMarkHere = () => {
    manualPanelRef.current = true;
    const durMs = Math.round((duration || track.durationSec || 0) * 1000);
    saveBestPart(track, { startMs: Math.round(currentTime * 1000) }, durMs);
    setFullScreenTab('best-parts');
    setPanelOpen(true);
  };

  const handleModeTabClick = (targetTab: 'lyrics' | 'queue' | 'moments') => {
    manualPanelRef.current = true;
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
        {tab === 'queue' && <QueueList variant="vinyl-crate" />}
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
            onClick={() => void toggleVideoMode()}
            aria-label={videoEnabled ? 'Switch to audio mode' : 'Switch to video mode'}
            aria-pressed={videoEnabled}
            title={videoEnabled ? 'Audio mode' : 'Music video'}
            className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors ${
              videoEnabled
                ? 'bg-white text-[#08080a]'
                : 'vibe-glass text-white/75 hover:text-white'
            }`}
          >
            <Film size={15} strokeWidth={1.5} />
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
            className="h-full w-full object-cover scale-125 blur-[110px] brightness-[0.38] saturate-150 transition-opacity duration-500"
          />
          <div className="absolute inset-0 vibe-fluted-columns opacity-55" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/20 to-black/65" />
        </div>
      )}

      {/* Top Floating Liquid Glass Bar */}
      {desktop && <div className="relative z-20 h-3 w-full shrink-0 app-drag" aria-hidden="true" />}
      <div
        className={`relative z-20 flex items-center justify-between gap-3 px-5 transition-opacity duration-200 ${
          desktop ? 'pt-0.5' : 'pt-4'
        } ${
          videoEnabled && immersiveVideo && !hoverControls && playing && !panelOpen
            ? 'opacity-0 pointer-events-none'
            : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-2 shrink-0 app-no-drag">
          {desktop && <div className="w-16 h-9 app-drag shrink-0" aria-hidden="true" />}
          <button
            type="button"
            onClick={() => setFullScreen(false)}
            aria-label="Close Now Playing"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-white/75 hover:bg-white/10 hover:text-white transition-colors"
          >
            <ChevronDown size={16} strokeWidth={1.5} />
            <span className="hidden sm:inline">Minimize</span>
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
        <div className="w-24 shrink-0 hidden sm:block" aria-hidden="true" />
      </div>

      {/* MUSIC VIDEO CENTER-STAGE THEATER (Immersive Edge-to-Edge Default + Fit Toggle) */}
      {videoEnabled ? (
        <div
          className={
            immersiveVideo
              ? 'fixed inset-0 z-10 flex flex-col items-center justify-center'
              : 'relative z-10 flex flex-1 min-h-0 flex-col items-center justify-center px-5 pb-5 pt-2'
          }
        >
          <div
            onMouseMove={scheduleHideControls}
            onMouseEnter={scheduleHideControls}
            onMouseLeave={() => {
              if (playing) setHoverControls(false);
              setQualityMenuOpen(false);
            }}
            onClick={() => {
              scheduleHideControls();
              void togglePlay();
            }}
            onDoubleClick={() => setImmersiveVideo((v) => !v)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                void togglePlay();
              }
            }}
            aria-label={playing ? 'Pause music video' : 'Play music video'}
            className={`group relative flex h-full w-full cursor-pointer items-center justify-center overflow-hidden bg-black focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
              immersiveVideo
                ? ''
                : 'max-w-[1360px] rounded-2xl border border-white/10 shadow-[0_28px_84px_rgba(0,0,0,0.85)]'
            }`}
          >
            {showVideo ? (
              <video
                ref={videoRef}
                muted
                playsInline
                className={`h-full w-full bg-black ${immersiveVideo ? 'object-cover' : 'object-contain'}`}
              />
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

            {/* Hover-Reveal On-Video Controls Overlay */}
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute inset-x-0 bottom-0 z-20 flex flex-col gap-3 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-7 pb-6 pt-16 transition-opacity duration-200 ${
                hoverControls || !playing || qualityMenuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-3">
                {/* Row 1: Title/Artist + Bookmark & Like */}
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-semibold tracking-tight text-white">{track.title}</p>
                    <p className="truncate text-[13px] text-white/70">{itemArtistText(track)}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleMarkHere}
                      aria-label="Save moment at current time"
                      className="flex size-8 items-center justify-center rounded-full text-white/75 hover:bg-white/12 hover:text-white transition-colors"
                    >
                      <Bookmark size={16} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLike(track)}
                      aria-label={isLiked ? 'Unlike track' : 'Like track'}
                      aria-pressed={isLiked}
                      className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                        isLiked ? 'text-[var(--accent)]' : 'text-white/75 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      <Heart size={16} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                {/* Row 2: Scrubber */}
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
                  <div className="flex justify-between text-[11.5px] tabular-nums text-white/55">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatRemaining(currentTime, duration)}</span>
                  </div>
                </div>

                {/* Row 3: Unified 3-column bar (Audio/Video | Transport | Resolution & Fit) */}
                <div className="grid grid-cols-3 items-center gap-2 pt-0.5">
                  <div className="flex items-center justify-start">
                    <button
                      type="button"
                      onClick={() => void toggleVideoMode()}
                      aria-label="Switch to audio mode"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[12px] font-medium text-white/90 hover:bg-white/18 transition-colors"
                    >
                      <Film size={14} strokeWidth={1.5} />
                      <span>Audio</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={toggleShuffle}
                      aria-label="Shuffle"
                      className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                        shuffle ? 'bg-white/16 text-white' : 'text-white/60 hover:text-white'
                      }`}
                    >
                      <Shuffle size={15} strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void prevTrack()}
                      aria-label="Previous"
                      className="flex size-9 items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
                    >
                      <SkipBack size={20} strokeWidth={1.5} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePlay()}
                      aria-label={playing ? 'Pause' : 'Play'}
                      className="flex size-11 items-center justify-center rounded-full bg-white text-[#08080a] hover:scale-[1.03] active:scale-[0.98] transition-transform"
                    >
                      {playing ? (
                        <Pause size={19} strokeWidth={1.75} fill="currentColor" />
                      ) : (
                        <Play size={19} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void nextTrack(false)}
                      aria-label="Next"
                      className="flex size-9 items-center justify-center rounded-full text-white hover:bg-white/10 transition-colors"
                    >
                      <SkipForward size={20} strokeWidth={1.5} fill="currentColor" />
                    </button>
                    <button
                      type="button"
                      onClick={cycleRepeat}
                      aria-label="Repeat"
                      className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                        repeat !== 'off' ? 'bg-white/16 text-white' : 'text-white/60 hover:text-white'
                      }`}
                    >
                      <RepeatIcon size={15} strokeWidth={1.5} />
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    {qualities.length > 0 && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setQualityMenuOpen((v) => !v)}
                          aria-label="Video resolution"
                          className="inline-flex h-8 items-center rounded-lg bg-white/10 px-2.5 text-[12px] font-medium text-white/90 hover:bg-white/18 transition-colors tabular-nums"
                        >
                          <span>{activeHeight ? `${activeHeight}p` : 'Auto'}</span>
                        </button>

                        {qualityMenuOpen && (
                          <div className="absolute right-0 bottom-10 z-30 min-w-[104px] rounded-xl border border-white/12 bg-[#141418]/95 p-1 shadow-xl backdrop-blur-xl">
                            {qualities.map((q) => (
                              <button
                                key={q.height}
                                type="button"
                                onClick={() => handleSelectQuality(q.height, q.url)}
                                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[12px] tabular-nums transition-colors ${
                                  activeHeight === q.height
                                    ? 'bg-white text-[#08080a] font-semibold'
                                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span>{q.height}p</span>
                                {q.height >= 1080 && <span className="text-[10px] opacity-70">HD</span>}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setImmersiveVideo((v) => !v)}
                      aria-label={immersiveVideo ? 'Fit video to window' : 'Fill screen immersively'}
                      title={immersiveVideo ? 'Fit to window' : 'Immersive full-bleed'}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-[12px] font-medium text-white/90 hover:bg-white/18 transition-colors"
                    >
                      {immersiveVideo ? <Minimize2 size={13} strokeWidth={1.5} /> : <Maximize2 size={13} strokeWidth={1.5} />}
                      <span>{immersiveVideo ? 'Fit' : 'Fill'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {panelOpen &&
            (tab === 'queue' ? (
              <div className="fixed inset-0 z-15 flex flex-col justify-between bg-black/80 backdrop-blur-2xl px-6 pt-16 pb-6 animate-fade-enter">
                <CoverFlowQueue />
                <div className="shrink-0">{controlsCluster(true)}</div>
              </div>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  onClick={() => setPanelOpen(false)}
                  className="fixed inset-0 z-25 bg-black/40"
                />
                <div className="fixed right-5 top-16 bottom-24 z-30 flex w-[min(390px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl vibe-glass vibe-slide-in-right">
                  {renderPanelBody(true)}
                </div>
              </>
            ))}
        </div>
      ) : panelOpen && tab === 'queue' ? (
        /* AUDIO MODE UP NEXT: 3D Apple Cover Flow Vinyl Crate */
        <div className="relative z-10 flex flex-1 min-h-0 flex-col justify-between px-6 pb-6 pt-2 animate-fade-enter">
          <CoverFlowQueue />
          <div className="shrink-0">{controlsCluster(true)}</div>
        </div>
      ) : (
        /* AUDIO MODE: Vinyl Sleeve on left + Boxless Lyrics directly over ambient art on right */
        <div
          className={`relative z-10 mx-auto w-full max-w-6xl flex-1 min-h-0 px-6 lg:px-10 py-5 ${
            panelOpen
              ? 'grid grid-cols-1 md:grid-cols-[minmax(250px,360px)_minmax(0,1fr)] lg:grid-cols-[minmax(320px,410px)_minmax(0,1fr)] items-center gap-6 lg:gap-12 overflow-y-auto md:overflow-hidden'
              : 'flex items-center justify-center overflow-y-auto'
          }`}
        >
          <div className="flex flex-col items-center md:items-stretch gap-5 w-full max-w-[380px] md:max-w-[400px] mx-auto">
            {vinylMode ? (
              <div className="group/art relative w-full aspect-[5/4] flex items-center">
                {/* Spinning Translucent Grooved Vinyl Disc */}
                <div
                  className={`absolute right-0 top-1/2 -translate-y-1/2 aspect-square w-[70%] rounded-full border border-white/15 vibe-vinyl-grooves shadow-[0_18px_48px_rgba(0,0,0,0.75)] flex items-center justify-center transition-transform duration-700 ease-out ${
                    playing ? 'translate-x-0' : '-translate-x-12'
                  }`}
                >
                  <div
                    className={`relative aspect-square w-[42%] rounded-full overflow-hidden border border-white/25 shadow-inner ${
                      playing ? 'vibe-vinyl-spin' : 'vibe-vinyl-paused'
                    }`}
                  >
                    <Artwork src={track.artworkUrl} alt="" eager sizeClass="w-full h-full" className="rounded-full border-0" />
                    <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-3 rounded-full bg-[#0a0a0c] border border-white/30" />
                  </div>
                </div>

                {/* Front Album Sleeve */}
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
                  aria-label={playing ? 'Pause playback' : 'Resume playback'}
                  className="relative z-10 aspect-square w-[72%] cursor-pointer overflow-hidden rounded-2xl bg-black/40 border border-white/10 shadow-[0_24px_64px_rgba(0,0,0,0.75)]"
                >
                  <Artwork
                    src={track.artworkUrl}
                    alt={track.title}
                    eager
                    sizeClass="w-full h-full"
                    className="rounded-2xl border-0"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setVinylMode(false)}
                  aria-label="Switch to full cover art"
                  title="Switch to full cover art"
                  className="absolute left-2.5 top-2.5 z-20 inline-flex h-7 items-center gap-1 rounded-full vibe-glass px-2.5 text-[11px] font-medium text-white/85 opacity-0 group-hover/art:opacity-100 focus-visible:opacity-100 hover:text-white transition-opacity"
                >
                  <Disc3 size={12} strokeWidth={1.6} />
                  <span>Vinyl</span>
                </button>
              </div>
            ) : (
              <div className="group/art relative aspect-square w-full max-h-[38vh] md:max-h-[46vh] lg:max-h-none overflow-hidden rounded-2xl bg-black/35 shadow-[0_24px_64px_rgba(0,0,0,0.65)]">
                <Artwork
                  src={track.artworkUrl}
                  alt={track.title}
                  eager
                  sizeClass="w-full h-full"
                  className={`rounded-2xl border-0 transition-transform duration-700 ${playing ? 'vibe-motion-art' : ''}`}
                />
                <button
                  type="button"
                  onClick={() => setVinylMode(true)}
                  aria-label="Switch to vinyl sleeve mode"
                  title="Switch to vinyl sleeve mode"
                  className="absolute left-2.5 top-2.5 z-20 inline-flex h-7 items-center gap-1 rounded-full vibe-glass px-2.5 text-[11px] font-medium text-white/85 opacity-0 group-hover/art:opacity-100 focus-visible:opacity-100 hover:text-white transition-opacity"
                >
                  <Disc3 size={12} strokeWidth={1.6} />
                  <span>Cover</span>
                </button>
              </div>
            )}

            {controlsCluster(false)}
          </div>

          {panelOpen &&
            (tab === 'lyrics' ? (
              <div className="flex min-h-[280px] md:min-h-0 h-full flex-col overflow-hidden">
                {renderPanelBody(false)}
              </div>
            ) : (
              <div className="flex min-h-[280px] md:min-h-0 h-full flex-col overflow-hidden rounded-2xl vibe-glass vibe-slide-in-right">
                {renderPanelBody(true)}
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
