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
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import { playerEngine } from '@/audio/playerEngine';
import { Artwork } from '@/components/Artwork';
import { AudioSpectrum } from '@/components/AudioSpectrum';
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
      if (e.key === 'Escape') setFullScreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, setFullScreen]);

  const markers = useMemo<ScrubberMarker[]>(() => {
    const out: ScrubberMarker[] = [];
    if (autoBestPart) {
      out.push({
        id: 'fs-auto',
        timeSec: autoBestPart.startMs / 1000,
        kind: 'auto',
        label: autoBestPart.source === 'heatmap' ? 'Most replayed' : 'Detected chorus',
      });
    }
    for (const p of userParts) {
      out.push({ id: p.id, timeSec: p.startMs / 1000, kind: 'user', label: p.label ?? 'Saved Best Part' });
    }
    return out;
  }, [autoBestPart, userParts]);

  if (!track) return null;

  const isLiked = likedTracks.some((t) => t.id === track.id);
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const artistId = track.artists?.[0]?.id;

  const handleMarkHere = () => {
    const durMs = Math.round((duration || track.durationSec || 0) * 1000);
    saveBestPart(track, { startMs: Math.round(currentTime * 1000) }, durMs);
    setFullScreenTab('best-parts');
  };

  return (
    <section
      aria-label="Now Playing"
      aria-hidden={!isOpen}
      inert={!isOpen}
      data-open={isOpen ? 'true' : 'false'}
      className="vibe-now-playing fixed inset-0 z-50 flex flex-col bg-[#09080d] text-[var(--text-primary)] overflow-hidden"
    >
      {/* Ambient desaturated cover backdrop */}
      {track.artworkUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <img
            src={track.artworkUrl}
            alt=""
            className="h-full w-full object-cover scale-125 blur-[96px] brightness-[0.26] saturate-125 transition-opacity duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/30 to-black/75" />
        </div>
      )}

      {/* Top Floating Bar with macOS traffic-light clearance */}
      <div className={`relative z-10 flex items-center justify-between gap-3 pr-6 pt-4 app-drag ${desktop ? 'pl-[84px]' : 'pl-6'}`}>
        <button
          type="button"
          onClick={() => setFullScreen(false)}
          aria-label="Close Now Playing"
          className="app-no-drag flex size-9 items-center justify-center rounded-full bg-white/10 backdrop-blur-xl border border-white/14 text-white hover:bg-white/16 transition-colors"
        >
          <ChevronDown size={18} strokeWidth={1.5} />
        </button>

        {/* Balanced 3-Mode Studio Switcher */}
        <div
          role="tablist"
          aria-label="Now Playing studio tabs"
          className="app-no-drag flex items-center gap-1 rounded-full bg-white/10 backdrop-blur-xl border border-white/14 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'lyrics'}
            onClick={() => setFullScreenTab('lyrics')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[13px] font-medium transition-colors ${
              tab === 'lyrics' ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <MessageSquareQuote size={14} strokeWidth={1.5} />
            <span>Lyrics</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'queue'}
            onClick={() => setFullScreenTab('queue')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[13px] font-medium transition-colors ${
              tab === 'queue' ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <ListMusic size={14} strokeWidth={1.5} />
            <span>Up Next</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'best-parts' || tab === 'eq'}
            onClick={() => {
              if (tab !== 'best-parts' && tab !== 'eq') setFullScreenTab('best-parts');
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[13px] font-medium transition-colors ${
              tab === 'best-parts' || tab === 'eq' ? 'bg-white/20 text-white' : 'text-white/70 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={14} strokeWidth={1.5} />
            <span>Studio</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void toggleVideoMode()}
          aria-label="Toggle music video"
          aria-pressed={videoEnabled}
          className={`app-no-drag inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full backdrop-blur-xl border text-[13px] font-medium transition-colors ${
            videoEnabled
              ? 'bg-[var(--accent-solid)] border-transparent text-white'
              : 'bg-white/10 border-white/14 text-white/80 hover:bg-white/16'
          }`}
        >
          <Film size={15} strokeWidth={1.5} />
          <span className="hidden sm:inline">Video</span>
        </button>
      </div>

      {/* Main Content Split */}
      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 min-h-0 grid-cols-1 md:grid-cols-[minmax(250px,330px)_minmax(0,1fr)] lg:grid-cols-[minmax(320px,410px)_minmax(0,1fr)] items-center gap-6 lg:gap-10 px-6 lg:px-8 py-5 overflow-y-auto md:overflow-hidden">
        {/* Left: Artwork / Video + Spectrum + Controls */}
        <div className="flex flex-col items-center md:items-stretch gap-4 lg:gap-5 w-full max-w-[360px] md:max-w-[410px] mx-auto">
          <div className="relative aspect-square w-full max-h-[38vh] md:max-h-[46vh] lg:max-h-none overflow-hidden rounded-2xl border border-white/12 bg-black/45 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
            {showVideo ? (
              <video ref={videoRef} muted playsInline className="h-full w-full object-contain bg-black" />
            ) : (
              <Artwork src={track.artworkUrl} alt={track.title} eager sizeClass="w-full h-full" className="rounded-2xl border-0" />
            )}
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="vibe-heading truncate text-[22px] tracking-tight text-white">{track.title}</h1>
                <div className="flex items-center gap-2.5 truncate text-[14px] text-white/75 mt-0.5">
                  {artistId ? (
                    <Link
                      to={`/artist/${encodeURIComponent(artistId)}`}
                      onClick={() => setFullScreen(false)}
                      className="truncate hover:underline"
                    >
                      {itemArtistText(track)}
                    </Link>
                  ) : (
                    <span className="truncate">{itemArtistText(track)}</span>
                  )}
                  <AudioSpectrum bars={14} height={14} />
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleMarkHere}
                  title="Bookmark current timestamp to Best Parts"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-white/14 bg-white/10 text-[12px] font-medium text-white hover:bg-[var(--accent-solid)] hover:border-transparent transition-colors"
                >
                  <Bookmark size={14} strokeWidth={1.6} />
                  <span>Mark</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleLike(track)}
                  aria-label={isLiked ? 'Unlike track' : 'Like track'}
                  aria-pressed={isLiked}
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full border border-white/14 bg-white/8 transition-colors ${
                    isLiked ? 'text-[var(--accent)]' : 'text-white/75 hover:text-white'
                  }`}
                >
                  <Heart size={16} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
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
              <div className="flex justify-between text-[12px] tabular-nums text-white/60">
                <span>{formatTime(currentTime)}</span>
                <span>{formatRemaining(currentTime, duration)}</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-5 pt-1">
              <button
                type="button"
                onClick={toggleShuffle}
                aria-label="Shuffle"
                aria-pressed={shuffle}
                className={`flex size-9 items-center justify-center rounded-full transition-colors ${
                  shuffle ? 'text-[var(--accent)]' : 'text-white/70 hover:text-white'
                }`}
              >
                <Shuffle size={18} strokeWidth={1.5} />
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
                className="flex size-14 items-center justify-center rounded-full bg-white text-black hover:opacity-90 active:scale-95 transition-[opacity,transform]"
              >
                {playing ? (
                  <Pause size={24} strokeWidth={1.75} fill="currentColor" />
                ) : (
                  <Play size={24} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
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
                  repeat !== 'off' ? 'text-[var(--accent)]' : 'text-white/70 hover:text-white'
                }`}
              >
                <RepeatIcon size={18} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Synced Lyrics / Queue / Studio */}
        <div className="flex min-h-[280px] md:min-h-0 h-full flex-col overflow-hidden rounded-2xl bg-black/25 border border-white/10">
          {(tab === 'best-parts' || tab === 'eq') && (
            <div className="grid grid-cols-2 gap-1 p-2 border-b border-white/10 bg-black/20">
              <button
                type="button"
                onClick={() => setFullScreenTab('best-parts')}
                className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
                  tab === 'best-parts' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                Best Parts
              </button>
              <button
                type="button"
                onClick={() => setFullScreenTab('eq')}
                className={`rounded-lg py-1.5 text-[12px] font-medium transition-colors ${
                  tab === 'eq' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                Audio EQ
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
      </div>
    </section>
  );
}
