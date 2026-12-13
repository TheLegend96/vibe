import { useQuery } from '@tanstack/react-query';
import { Play, Search, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { routeForItem } from '@/components/MediaCard';
import { ShelfSection } from '@/components/ShelfSection';
import { TrackRow } from '@/components/TrackRow';
import { api } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';

const STARTER_SEARCHES = ['Linkin Park', 'Daft Punk', 'Arijit Singh', 'Radiohead', 'Lofi Beats', 'The Weeknd'];

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const recent = useLibraryStore((s) => s.recentlyPlayed);

  const [draftQuery, setDraftQuery] = useState(q);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraftQuery(q);
  }, [q]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const suggestQuery = useQuery({
    queryKey: ['suggest', draftQuery],
    enabled: focused && draftQuery.trim().length > 1,
    queryFn: ({ signal }) => api.suggest(draftQuery.trim(), signal),
    staleTime: 60_000,
  });

  const query = useQuery({
    queryKey: ['music', 'search', q],
    enabled: q.length > 0,
    queryFn: ({ signal }) => api.search(q, signal),
    staleTime: 5 * 60_000,
  });

  const submitSearch = (term: string) => {
    const trimmed = term.trim();
    setFocused(false);
    setParams(trimmed ? { q: trimmed } : {});
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitSearch(draftQuery);
  };

  const searchBar = (
    <div className="flex flex-col gap-4">
      <h1 className="vibe-heading text-[34px] md:text-[42px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">
        Search
      </h1>
      <div className="relative max-w-xl">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2.5 h-11 px-4 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)] focus-within:border-white/25 transition-colors"
        >
          <Search size={16} strokeWidth={1.5} className="shrink-0 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            value={draftQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 160)}
            onChange={(e) => setDraftQuery(e.currentTarget.value)}
            placeholder="Artists, songs, or albums"
            aria-label="Search music"
            className="h-full w-full min-w-0 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {draftQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setDraftQuery('');
                submitSearch('');
                inputRef.current?.focus();
              }}
              className="flex size-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10"
            >
              <X size={14} strokeWidth={1.5} />
            </button>
          )}
        </form>

        {focused && (suggestQuery.data?.suggestions?.length ?? 0) > 0 && (
          <ul className="absolute left-0 right-0 top-13 z-30 rounded-2xl vibe-glass p-1.5">
            {suggestQuery.data!.suggestions.map((text) => (
              <li key={text}>
                <button
                  type="button"
                  onMouseDown={() => {
                    setDraftQuery(text);
                    submitSearch(text);
                  }}
                  className="flex w-full min-h-9 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                >
                  <Search size={13} strokeWidth={1.5} className="text-[var(--text-muted)] shrink-0" />
                  <span className="truncate">{text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );

  if (!q) {
    return (
      <div className="vibe-page-inner pt-20 pb-28 flex flex-col gap-10 animate-fade-enter">
        <section className="flex flex-col gap-4">
          {searchBar}
          <div className="flex flex-wrap gap-2">
            {STARTER_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setParams({ q: term })}
                className="h-9 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)] px-4 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] transition-colors"
              >
                {term}
              </button>
            ))}
          </div>
        </section>

        {recent.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">Recent tracks</h2>
            <div className="vibe-track-grid">
              {recent.slice(0, 8).map((track) => (
                <TrackRow key={track.id} track={track} contextQueue={recent} />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="vibe-page-inner pt-20 pb-28 flex flex-col gap-10 animate-fade-enter">
      {searchBar}
      {query.isPending && (
        <div className="flex flex-col gap-4">
          <div className="h-44 rounded-2xl bg-[var(--bg-card)]" />
          <div className="h-14 rounded-xl bg-[var(--bg-card)]" />
          <div className="h-14 rounded-xl bg-[var(--bg-card)]" />
        </div>
      )}

      {query.data?.topResult && (
        <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Link to={routeForItem(query.data.topResult)} className="flex items-center gap-4 min-w-0 group">
              <Artwork
                src={query.data.topResult.artworkUrl}
                alt={query.data.topResult.title}
                round={query.data.topResult.kind === 'artist'}
                sizeClass="size-16"
                className={query.data.topResult.kind === 'artist' ? 'rounded-full' : 'rounded-xl'}
              />
              <div className="min-w-0">
                <h1 className="vibe-heading truncate text-[22px] tracking-tight text-[var(--text-primary)] group-hover:underline">
                  {query.data.topResult.title}
                </h1>
                <p className="truncate text-[13px] text-[var(--text-secondary)] mt-0.5">
                  {query.data.topResult.subtitle ?? query.data.topResult.kind}
                </p>
              </div>
            </Link>

            {query.data.topTracks[0] && (
              <button
                type="button"
                onClick={() => void playTrack(query.data!.topTracks[0], query.data!.topTracks)}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                <Play size={14} strokeWidth={1.5} fill="currentColor" />
                <span>Play</span>
              </button>
            )}
          </div>

          {query.data.topTracks.length > 0 && (
            <div className="vibe-track-grid">
              {query.data.topTracks.map((track) => (
                <TrackRow key={track.id} track={track} contextQueue={query.data!.topTracks} />
              ))}
            </div>
          )}
        </section>
      )}

      {query.data?.shelves.map((shelf) => (
        <ShelfSection key={shelf.id} shelf={shelf} />
      ))}

      {query.data && !query.data.topResult && !query.data.shelves.length && (
        <p className="text-[14px] text-[var(--text-secondary)]">No matching tracks, artists, or albums found.</p>
      )}
    </div>
  );
}
