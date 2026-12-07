import { useQuery } from '@tanstack/react-query';
import { Play, Search, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { routeForItem } from '@/components/MediaCard';
import { ShelfSection } from '@/components/ShelfSection';
import { TrackRow } from '@/components/TrackRow';
import { api } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';

export function ArtistPage() {
  const { id = '' } = useParams();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const setShuffle = useLibraryStore((s) => s.shuffle);
  const toggleShuffle = useLibraryStore((s) => s.toggleShuffle);
  const [filter, setFilter] = useState('');
  const [heroFailed, setHeroFailed] = useState(false);

  const query = useQuery({
    queryKey: ['music', 'artist', id],
    enabled: Boolean(id),
    queryFn: ({ signal }) => api.artist(id, signal),
    staleTime: 10 * 60_000,
  });

  const artist = query.data;
  const heroSrc = heroFailed ? artist?.avatarUrl : (artist?.heroUrl ?? artist?.avatarUrl);

  useEffect(() => {
    setHeroFailed(false);
  }, [id, artist?.heroUrl]);
  const visibleSongs = useMemo(() => {
    const songs = artist?.topSongs ?? [];
    const q = filter.trim().toLowerCase();
    return q ? songs.filter((s) => s.title.toLowerCase().includes(q)) : songs;
  }, [artist?.topSongs, filter]);

  const latestRelease = artist?.shelves.find((s) => /album|single/i.test(s.title))?.items[0];

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-6">
        <div className="h-[420px] bg-[var(--bg-card)]" />
        <div className="vibe-page-inner flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 rounded-lg bg-[var(--bg-card)]" />
          ))}
        </div>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="vibe-page-inner pt-24 text-[14px] text-[var(--text-secondary)]">
        Artist not found.
      </div>
    );
  }

  const handlePlayAll = (shuffled: boolean) => {
    if (!artist.topSongs.length) return;
    if (shuffled && !setShuffle) toggleShuffle();
    const list = shuffled ? [...artist.topSongs].sort(() => Math.random() - 0.5) : artist.topSongs;
    void playTrack(list[0], list);
  };

  return (
    <div className="flex flex-col gap-10 animate-fade-enter">
      {/* Full-bleed Artist Hero */}
      <div className="relative min-h-[380px] md:min-h-[430px] flex items-end overflow-hidden bg-[var(--bg-rail)]">
        {heroSrc && (
          <img
            src={heroSrc}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setHeroFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[var(--bg-page)] via-[var(--bg-page)]/45 to-black/35"
          aria-hidden="true"
        />

        <div className="relative z-10 vibe-page-inner pb-6 pt-28 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-3">
            <h1 className="vibe-heading text-[40px] md:text-[52px] tracking-tight leading-none text-white">
              {artist.name}
            </h1>
            {artist.subscribers && <p className="text-[13px] text-white/75">{artist.subscribers}</p>}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handlePlayAll(false)}
                disabled={!artist.topSongs.length}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors"
              >
                <Play size={14} strokeWidth={1.5} fill="currentColor" />
                <span>Play</span>
              </button>
              <button
                type="button"
                onClick={() => handlePlayAll(true)}
                disabled={!artist.topSongs.length}
                aria-label="Shuffle artist songs"
                className="inline-flex items-center justify-center size-9 rounded-full bg-white/12 backdrop-blur-md border border-white/15 text-white hover:bg-white/20 disabled:opacity-40 transition-colors"
              >
                <Shuffle size={15} strokeWidth={1.5} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 h-9 w-full max-w-64 px-3 rounded-full bg-[var(--bg-float)] backdrop-blur-md border border-[var(--hairline-strong)]">
            <Search size={14} strokeWidth={1.5} className="shrink-0 text-[var(--text-muted)]" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value)}
              placeholder="Search artist"
              aria-label="Filter artist tracks"
              className="w-full bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="vibe-page-inner flex flex-col gap-10">
        {visibleSongs.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
            <section className="flex flex-col gap-3 min-w-0">
              <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Top Songs</h2>
              <div className="flex flex-col">
                {visibleSongs.slice(0, 8).map((song) => (
                  <TrackRow key={song.id} track={song} contextQueue={artist.topSongs} />
                ))}
              </div>
            </section>

            {latestRelease && (
              <section className="flex flex-col gap-3">
                <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Latest Release</h2>
                <Link
                  to={routeForItem(latestRelease)}
                  className="flex items-center gap-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-4 hover:bg-[var(--bg-raised)] transition-colors"
                >
                  <Artwork src={latestRelease.artworkUrl} alt={latestRelease.title} sizeClass="size-24" className="rounded-xl" />
                  <div className="min-w-0">
                    <div className="text-[12px] text-[var(--text-muted)]">{latestRelease.subtitle || 'Release'}</div>
                    <div className="truncate text-[16px] font-medium text-[var(--text-primary)] mt-0.5">
                      {latestRelease.title}
                    </div>
                  </div>
                </Link>
              </section>
            )}
          </div>
        )}

        {artist.shelves.map((shelf) => (
          <ShelfSection key={shelf.id} shelf={shelf} />
        ))}
      </div>
    </div>
  );
}
