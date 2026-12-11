import { useQuery } from '@tanstack/react-query';
import { Play, Search, Shuffle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { TrackRow } from '@/components/TrackRow';
import { api } from '@/lib/api';
import { usePlayerStore } from '@/state/store';

export function AlbumPage() {
  const { id = '' } = useParams();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(false);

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
      <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end pt-2">
        <Artwork
          src={album.artworkUrl}
          alt={album.title}
          eager
          sizeClass="size-48"
          className="rounded-2xl shadow-[0_18px_48px_rgba(0,0,0,0.45)]"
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

        <div className="flex items-center gap-2 h-9 w-60 px-3 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)]">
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

      {/* Tracklist */}
      <div className="flex flex-col">
        {visibleTracks.map((track, idx) => (
          <TrackRow key={`${track.id}-${idx}`} track={track} index={idx} hideArtwork contextQueue={album.tracks} />
        ))}
      </div>
    </div>
  );
}
