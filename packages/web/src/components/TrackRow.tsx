import { Bookmark, Heart, ListPlus, MoreHorizontal, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useId, useRef } from 'react';
import { Link } from 'react-router';
import { formatTime, itemArtistText } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { MediaItem } from '@/types';
import { Artwork } from './Artwork';

interface TrackRowProps {
  track: MediaItem;
  index?: number;
  contextQueue?: MediaItem[];
  hideArtwork?: boolean;
  onRemove?: () => void;
}

export function TrackRow({ track, index, contextQueue, hideArtwork = false, onRemove }: TrackRowProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue);

  const isLiked = useLibraryStore((s) => s.likedTracks.some((t) => t.id === track.id));
  const toggleLike = useLibraryStore((s) => s.toggleLikeLocal);
  const playlists = useLibraryStore((s) => s.playlists);
  const addToPlaylist = useLibraryStore((s) => s.addToPlaylist);
  const savedPartCount = useLibraryStore((s) => s.bestPartsBySong[track.id]?.length ?? 0);
  const saveBestPart = useLibraryStore((s) => s.saveBestPart);

  const popId = useId();
  const popRef = useRef<HTMLDivElement | null>(null);

  const isCurrent = currentTrack?.id === track.id;
  const isPlaying = isCurrent && playing;

  const handlePlay = () => {
    if (isCurrent) {
      void togglePlay();
    } else {
      void playTrack(track, contextQueue);
    }
  };

  const closePopover = () => {
    try {
      (popRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null)?.hidePopover?.();
    } catch {
      // Ignore if already closed.
    }
  };

  return (
    <div
      onClick={handlePlay}
      className={`group relative flex items-center gap-3 h-14 px-3 rounded-xl cursor-pointer transition-colors ${
        isCurrent ? 'bg-[var(--bg-raised)]' : 'hover:bg-[var(--bg-card)]'
      }`}
    >
      {index !== undefined && (
        <div className="w-6 shrink-0 text-center tabular-nums text-[13px] text-[var(--text-muted)]">
          <span className="group-hover:hidden">{isPlaying ? '›' : index + 1}</span>
          <button
            type="button"
            onClick={handlePlay}
            aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
            className="hidden group-hover:inline-flex items-center justify-center text-[var(--text-primary)]"
          >
            {isPlaying ? <Pause size={14} strokeWidth={1.5} /> : <Play size={14} strokeWidth={1.5} fill="currentColor" />}
          </button>
        </div>
      )}

      {!hideArtwork && (
        <button
          type="button"
          onClick={handlePlay}
          aria-label={isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className="relative shrink-0 group/art"
        >
          <Artwork src={track.artworkUrl} alt={track.title} sizeClass="size-10" className="rounded-lg" />
          <span
            className={`absolute inset-0 flex items-center justify-center rounded-lg bg-black/55 text-white transition-opacity ${
              isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isPlaying ? <Pause size={15} strokeWidth={1.5} /> : <Play size={15} strokeWidth={1.5} fill="currentColor" />}
          </span>
        </button>
      )}

      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handlePlay}
            className={`inline-flex items-center h-7 max-w-full truncate text-left text-[14px] font-medium ${
              isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
            }`}
          >
            <span className="truncate">{track.title}</span>
          </button>
          {track.isExplicit && (
            <span className="shrink-0 rounded px-1 py-0.5 text-[10px] leading-none text-[var(--text-muted)] border border-[var(--hairline-strong)]">
              E
            </span>
          )}
          {savedPartCount > 0 && (
            <span
              title={`${savedPartCount} saved moment${savedPartCount > 1 ? 's' : ''}`}
              className="inline-flex items-center gap-0.5 shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--text-secondary)]"
            >
              <Bookmark size={9} strokeWidth={1.75} fill="currentColor" />
              {savedPartCount}
            </span>
          )}
        </div>
        <div className="truncate text-[12px] text-[var(--text-secondary)] leading-6">
          {track.artists?.length ? (
            track.artists.map((artist, i) => (
              <span key={`${artist.name}-${i}`}>
                {i > 0 && ', '}
                {artist.id ? (
                  <Link
                    to={`/artist/${encodeURIComponent(artist.id)}`}
                    onClick={(e) => e.stopPropagation()}
                    className="hover:text-[var(--text-primary)] hover:underline"
                  >
                    {artist.name}
                  </Link>
                ) : (
                  artist.name
                )}
              </span>
            ))
          ) : (
            itemArtistText(track) && <span>{itemArtistText(track)}</span>
          )}
          {track.album?.id && (
            <>
              {(track.artists?.length || itemArtistText(track)) && ' · '}
              <Link
                to={`/album/${encodeURIComponent(track.album.id)}`}
                onClick={(e) => e.stopPropagation()}
                className="hover:text-[var(--text-primary)] hover:underline"
              >
                {track.album.title}
              </Link>
            </>
          )}
        </div>
      </div>

      {track.plays && (
        <span className="hidden md:inline-block shrink-0 text-[12px] text-[var(--text-muted)] tabular-nums pr-2">
          {track.plays}
        </span>
      )}

      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => toggleLike(track)}
          aria-label={isLiked ? `Remove ${track.title} from liked` : `Like ${track.title}`}
          aria-pressed={isLiked}
          className={`flex size-9 items-center justify-center rounded-lg transition-colors ${
            isLiked
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-[var(--text-primary)]'
          }`}
        >
          <Heart size={15} strokeWidth={1.5} fill={isLiked ? 'currentColor' : 'none'} />
        </button>

        {track.durationSec !== undefined && track.durationSec > 0 && (
          <span className="w-11 text-right text-[12px] text-[var(--text-muted)] tabular-nums">
            {formatTime(track.durationSec)}
          </span>
        )}

        <button
          type="button"
          popoverTarget={popId}
          aria-label={`More actions for ${track.title}`}
          className="flex size-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] transition-colors"
        >
          <MoreHorizontal size={16} strokeWidth={1.5} />
        </button>

        <div
          id={popId}
          ref={popRef}
          popover="auto"
          className="vibe-action-popover"
        >
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => {
                playNextInQueue(track);
                closePopover();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-white/8"
            >
              <ListPlus size={15} strokeWidth={1.5} />
              <span>Play Next</span>
            </button>
            <button
              type="button"
              onClick={() => {
                saveBestPart(track, { startMs: 0, label: 'Moment' });
                closePopover();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-white/8"
            >
              <Bookmark size={15} strokeWidth={1.5} />
              <span>Save moment</span>
            </button>
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  addToPlaylist(pl.id, track);
                  closePopover();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-[var(--text-secondary)] hover:bg-white/8 hover:text-[var(--text-primary)] truncate"
              >
                <Plus size={15} strokeWidth={1.5} />
                <span className="truncate">Add to {pl.name}</span>
              </button>
            ))}
            {onRemove && (
              <button
                type="button"
                onClick={() => {
                  onRemove();
                  closePopover();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-red-400 hover:bg-white/8"
              >
                <Trash2 size={15} strokeWidth={1.5} />
                <span>Remove</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
