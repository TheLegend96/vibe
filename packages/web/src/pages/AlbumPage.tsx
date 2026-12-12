import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, List, Play, Search, Shuffle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { TrackRow } from '@/components/TrackRow';
import { api, itemArtistText } from '@/lib/api';
import { usePlayerStore } from '@/state/store';

export function AlbumPage() {
  const { id = '' } = useParams();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const query = useQuery({
    queryKey: ['music', 'album', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) => api.album(id, signal),
    staleTime: 10 * 60_000,
  });

  const album = query.data;
  const visibleTracks = useMemo(() => {
    const list = album?.tracks ?? [];
    const q = filter.trim().toLowerCase();
    return q ? list.filter((t) => t.title.toLowerCase().includes(q)) : list;
  }, [album?.tracks, filter]);

  if (query.isPending) {
    return (
      <div className="vibe-page-inner pt-24 flex flex-col gap-8">
        <div className="flex gap-6">
          <div className="size-48 rounded-2xl bg-[var(--bg-card)]" />
          <div className="flex flex-col gap-3 justify-center">
            <div className="h-8 w-64 rounded-lg bg-[var(--bg-card)]" />
            <div className="h-5 w-40 rounded-lg bg-[var(--bg-card)]" />
          </div>
        </div>
      </div>
    );
  }

  if (!album) {
    return (
      <div className="vibe-page-inner pt-24 text-[14px] text-[var(--text-secondary)]">
        Album not found.
      </div>
    );
  }

  return (
    <div className="vibe-page-inner pt-20 flex flex-col gap-8 animate-fade-enter">
      {/* Album Header */}
      <div className="flex flex-col sm:flex-row gap-7 items-start sm:items-end pt-3">
        <Artwork
          src={album.artworkUrl}
          alt={album.title}
          eager
          sizeClass="size-52 sm:size-60 md:size-64"
          className="rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.5)] shrink-0"
        />

        <div className="flex flex-col gap-2 min-w-0 flex-1">
          <h1 className="vibe-heading text-[28px] md:text-[34px] tracking-tight text-[var(--text-primary)] leading-tight">
            {album.title}
          </h1>

          <div className="flex flex-wrap items-center gap-1.5 text-[15px] text-[var(--accent)] font-medium">
            {album.artists.map((artist, idx) => (
              <span key={`${artist.name}-${idx}`}>
                {idx > 0 && ', '}
                {artist.id ? (
                  <Link to={`/artist/${encodeURIComponent(artist.id)}`} className="hover:underline">
                    {artist.name}
                  </Link>
                ) : (
                  artist.name
                )}
              </span>
            ))}
          </div>

          <p className="text-[13px] text-[var(--text-secondary)]">
            {[album.subtitle, album.durationLabel].filter(Boolean).join(' · ') || `${album.tracks.length} songs`}
          </p>

          {album.description && (
            <p className={`text-[13px] text-[var(--text-muted)] max-w-2xl leading-relaxed ${expanded ? '' : 'line-clamp-2'}`}>
              {album.description}{' '}
              {album.description.length > 140 && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  className="text-[var(--text-primary)] font-medium ml-1 hover:underline"
                >
                  {expanded ? 'Less' : 'More'}
                </button>
              )}
            </p>
          )}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--hairline)] pb-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!album.tracks.length}
            onClick={() => void playTrack(album.tracks[0], album.tracks)}
            className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors"
          >
            <Play size={14} strokeWidth={1.5} fill="currentColor" />
            <span>Play</span>
          </button>
          <button
            type="button"
            disabled={!album.tracks.length}
            onClick={() => {
              const shuffled = [...album.tracks].sort(() => Math.random() - 0.5);
              void playTrack(shuffled[0], shuffled);
            }}
            aria-label="Shuffle album"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10 disabled:opacity-40 transition-colors"
          >
            <Shuffle size={14} strokeWidth={1.5} />
            <span>Shuffle</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="group"
            aria-label="Track view mode"
            className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)] p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                viewMode === 'list'
                  ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List size={15} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid size={15} strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex items-center gap-2 h-9 w-56 px-3 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)]">
            <Search size={14} strokeWidth={1.5} className="shrink-0 text-[var(--text-muted)]" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value)}
              placeholder="Search album"
              aria-label="Filter album tracks"
              className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Tracklist */}
      {viewMode === 'list' ? (
        <div className="flex flex-col">
          {visibleTracks.map((track, idx) => (
            <TrackRow key={`${track.id}-${idx}`} track={track} index={idx} hideArtwork contextQueue={album.tracks} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {visibleTracks.map((track, idx) => (
            <button
              key={`${track.id}-${idx}`}
              type="button"
              onClick={() => void playTrack(track, album.tracks)}
              className="group flex flex-col gap-2 text-left rounded-xl p-2 hover:bg-[var(--bg-card)] transition-colors"
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--bg-card)]">
                <Artwork src={track.artworkUrl ?? album.artworkUrl} alt={track.title} sizeClass="w-full h-full" className="rounded-xl" />
                <span className="absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)] opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-lg">
                  <Play size={14} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
                </span>
              </div>
              <div className="min-w-0 px-0.5">
                <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">{track.title}</p>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">{itemArtistText(track)}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
