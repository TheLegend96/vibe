import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Loader2, Play, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { useAuthStatus } from '@/components/ConnectDialog';
import { ShelfSection } from '@/components/ShelfSection';
import { api, itemArtistText } from '@/lib/api';
import { buildSavedBestPartEntries, formatRangeMs } from '@/state/bestPartsMath';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { HomeMoodChip, MediaItem, Shelf, TasteSeed } from '@/types';

const DEFAULT_MOODS: HomeMoodChip[] = [
  { id: 'all', label: 'All' },
  { id: 'relax', label: 'Relax' },
  { id: 'commute', label: 'Commute' },
  { id: 'focus', label: 'Focus' },
  { id: 'energize', label: 'Energize' },
  { id: 'workout', label: 'Workout' },
  { id: 'party', label: 'Party' },
  { id: 'romance', label: 'Romance' },
  { id: 'feel-good', label: 'Feel good' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'decades', label: 'Decades' },
];

function collectTasteSeeds(
  recentlyPlayed: MediaItem[],
  likedLocal: MediaItem[],
  ytLiked: MediaItem[],
): TasteSeed[] {
  const seen = new Set<string>();
  const seeds: TasteSeed[] = [];
  const push = (track: MediaItem) => {
    if (!track.id || seen.has(track.id)) return;
    seen.add(track.id);
    seeds.push({ id: track.id, title: track.title });
  };

  for (const t of recentlyPlayed.slice(0, 3)) push(t);
  for (const t of likedLocal.slice(0, 2)) push(t);
  for (const t of ytLiked.slice(0, 3)) push(t);

  return seeds.slice(0, 6);
}

export function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMood = (searchParams.get('mood') ?? 'all').trim().toLowerCase() || 'all';
  const [activeMood, setActiveMood] = useState<string>(initialMood);
  const [refreshEpoch, setRefreshEpoch] = useState(0);

  const auth = useAuthStatus();
  const recentlyPlayed = useLibraryStore((s) => s.recentlyPlayed);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const bestPartsBySong = useLibraryStore((s) => s.bestPartsBySong);
  const bestPartTracks = useLibraryStore((s) => s.bestPartTracks);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playBestPartEntries = usePlayerStore((s) => s.playBestPartEntries);

  const ytLiked = useQuery({
    queryKey: ['music', 'library', 'liked'],
    enabled: Boolean(auth.data?.signedIn),
    queryFn: ({ signal }) => api.library('liked', signal),
    staleTime: 5 * 60_000,
  });

  // Sync URL mood query parameter when navigated from Explore / New page
  useEffect(() => {
    const paramMood = (searchParams.get('mood') ?? 'all').trim().toLowerCase() || 'all';
    setActiveMood(paramMood);
  }, [searchParams]);

  // Snapshot taste seeds per mount / refreshEpoch / mood switch so playing songs mid-scroll never resets infinite scroll
  const latestPoolRef = useRef({
    recentlyPlayed,
    likedTracks,
    ytLikedItems: ytLiked.data?.items ?? [],
  });
  latestPoolRef.current = {
    recentlyPlayed,
    likedTracks,
    ytLikedItems: ytLiked.data?.items ?? [],
  };

  const ytLikedCount = ytLiked.data?.items?.length ?? 0;
  const seedSnapshot = useMemo(() => {
    return collectTasteSeeds(
      latestPoolRef.current.recentlyPlayed,
      latestPoolRef.current.likedTracks,
      latestPoolRef.current.ytLikedItems,
    );
    // Intentionally recomputed on navigation/refresh/auth-sync rather than every track click
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshEpoch, activeMood, ytLikedCount]);

  const seedSignature = useMemo(() => seedSnapshot.map((s) => s.id).join(','), [seedSnapshot]);
  const clientHour = useMemo(() => new Date().getHours(), []);
  const sessionKey = useMemo(() => `v${refreshEpoch}-${seedSnapshot[0]?.id ?? 'anon'}`, [refreshEpoch, seedSnapshot]);

  const query = useInfiniteQuery({
    queryKey: ['music', 'home', activeMood, seedSignature, refreshEpoch],
    enabled: !auth.isLoading && (!auth.data?.signedIn || !ytLiked.isLoading),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      api.home(
        {
          mood: activeMood,
          cursor: pageParam,
          seeds: seedSnapshot,
          hour: clientHour,
          session: sessionKey,
        },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? Number(lastPage.nextCursor) : undefined,
    staleTime: 5 * 60_000,
  });

  const savedEntries = useMemo(
    () =>
      buildSavedBestPartEntries(bestPartsBySong, bestPartTracks, (id) =>
        recentlyPlayed.find((t) => t.id === id),
      ),
    [bestPartsBySong, bestPartTracks, recentlyPlayed],
  );

  const moodChips = query.data?.pages[0]?.moods ?? DEFAULT_MOODS;

  const shelves = useMemo<Shelf[]>(() => {
    const pages = query.data?.pages ?? [];
    const seenTitles = new Set<string>();
    const out: Shelf[] = [];
    for (const page of pages) {
      for (const shelf of page.shelves) {
        const key = shelf.title.trim().toLowerCase();
        if (!shelf.items.length || seenTitles.has(key)) continue;
        seenTitles.add(key);
        out.push(shelf);
      }
    }
    return out;
  }, [query.data]);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasNextPage) return;

    const scrollRoot = document.getElementById('main-scroll');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      {
        root: scrollRoot,
        rootMargin: '550px 0px',
      },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, shelves.length]);

  const handleSelectMood = (moodId: string) => {
    setActiveMood(moodId);
    if (moodId === 'all') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ mood: moodId }, { replace: true });
    }
    const scrollRoot = document.getElementById('main-scroll');
    if (scrollRoot && scrollRoot.scrollTop > 120) {
      scrollRoot.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="vibe-page-inner pt-20 flex flex-col gap-7 animate-fade-enter">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="vibe-heading text-[30px] font-semibold tracking-tight text-[var(--text-primary)]">Home</h1>
          <button
            type="button"
            onClick={() => setRefreshEpoch((n) => n + 1)}
            disabled={query.isFetching}
            title="Refresh recommendations"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-card)] px-3 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={13} strokeWidth={1.5} className={query.isFetching && !query.isFetchingNextPage ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Mood, Activity & Decades Filter Chips */}
        <div
          role="tablist"
          aria-label="Moods and eras"
          className="shelf-scroll flex items-center gap-1.5 overflow-x-auto pb-1 -mx-0.5 px-0.5"
        >
          {moodChips.map((chip) => {
            const active = activeMood === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectMood(chip.id)}
                className={`h-8 shrink-0 rounded-full px-3 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
                    : 'bg-[var(--bg-card)] border border-[var(--hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeMood === 'all' && shelves.length > 0 && shelves[0]!.items.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Top Picks for You</h2>
          <div className="shelf-scroll flex gap-4 overflow-x-auto py-1 px-0.5 -mx-1">
            {shelves[0]!.items.slice(0, 5).map((item, idx) => {
              const labels = ['Made for You', 'New Release', 'Picked for You', 'Featuring', 'Discovery'];
              const label = labels[idx % labels.length];
              const targetUrl =
                item.kind === 'album' && item.id
                  ? `/album/${encodeURIComponent(item.id)}`
                  : item.kind === 'playlist' && item.id
                    ? `/playlist/${encodeURIComponent(item.id)}`
                    : item.kind === 'artist' && item.id
                      ? `/artist/${encodeURIComponent(item.id)}`
                      : null;

              const cardInner = (
                <div className="flex flex-col gap-1.5 w-[210px] sm:w-[228px] shrink-0 text-left group">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)] px-0.5 truncate">{label}</span>
                  <div className="relative aspect-[4/4.6] w-full overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-card)] shadow-[0_12px_32px_rgba(0,0,0,0.28)]">
                    <Artwork src={item.artworkUrl} alt={item.title} sizeClass="w-full h-full" className="rounded-2xl border-0" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-3.5 pt-10">
                      <p className="truncate text-[14px] font-semibold text-white leading-snug">{item.title}</p>
                      <p className="truncate text-[12px] text-white/75 mt-0.5">{itemArtistText(item) || 'Vibe Selection'}</p>
                    </div>
                  </div>
                </div>
              );

              if (targetUrl) {
                return (
                  <Link key={`top-pick-${item.id}-${idx}`} to={targetUrl} className="shrink-0">
                    {cardInner}
                  </Link>
                );
              }

              return (
                <button
                  key={`top-pick-${item.id}-${idx}`}
                  type="button"
                  onClick={() => void playTrack(item, shelves[0]!.items)}
                  className="shrink-0"
                >
                  {cardInner}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {activeMood === 'all' && recentlyPlayed.length > 0 && (
        <ShelfSection
          shelf={{
            id: 'local-recent',
            title: 'Recently played',
            layout: 'carousel',
            items: recentlyPlayed.slice(0, 12),
          }}
        />
      )}

      {activeMood === 'all' && savedEntries.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Saved moments</h2>
            <Link
              to="/library/best-parts"
              className="inline-flex h-8 items-center px-2 rounded-lg text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              See all
            </Link>
          </div>

          <div className="shelf-scroll flex gap-3 overflow-x-auto py-1 px-0.5 -mx-1">
            {savedEntries.slice(0, 10).map((entry, idx) => (
              <button
                key={entry.part.id}
                type="button"
                onClick={() => void playBestPartEntries(savedEntries, idx)}
                className="group flex flex-col gap-2 w-44 shrink-0 text-left rounded-xl p-1.5 hover:bg-[var(--bg-card)] transition-colors"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl">
                  <Artwork src={entry.track.artworkUrl} alt={entry.track.title} sizeClass="w-full h-full" className="rounded-xl" />
                  <span className="absolute left-2 top-2 rounded-full vibe-glass px-2 py-0.5 text-[10px] font-medium tabular-nums text-white">
                    {formatRangeMs(entry.part.startMs, entry.part.endMs)}
                  </span>
                  <span className="absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)] opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-[opacity,transform] duration-150 shadow-lg">
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0 px-0.5">
                  <div className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                    {entry.part.label || entry.track.title}
                  </div>
                  <div className="truncate text-[12px] text-[var(--text-secondary)]">
                    {entry.part.label ? `${entry.track.title} · ` : ''}
                    {itemArtistText(entry.track)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {query.isPending && (
        <div className="flex flex-col gap-8">
          {Array.from({ length: 3 }).map((_, s) => (
            <div key={s} className="flex flex-col gap-3">
              <div className="h-6 w-48 rounded-lg bg-[var(--bg-card)]" />
              <div className="flex gap-5 overflow-hidden">
                {Array.from({ length: 6 }).map((__, i) => (
                  <div key={i} className="flex flex-col gap-2 w-44 shrink-0">
                    <div className="size-44 rounded-xl bg-[var(--bg-card)]" />
                    <div className="h-4 w-32 rounded bg-[var(--bg-card)]" />
                    <div className="h-3 w-24 rounded bg-[var(--bg-card)]" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {query.isError && !shelves.length && (
        <div className="flex items-center justify-between rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-5">
          <div>
            <p className="text-[14px] font-medium text-[var(--text-primary)]">Could not load Home</p>
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              {query.error instanceof Error ? query.error.message : 'Network error'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] px-3.5 py-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
          >
            <RefreshCw size={14} strokeWidth={1.5} />
            <span>Retry</span>
          </button>
        </div>
      )}

      {shelves.map((shelf, idx) => (
        <ShelfSection key={`${shelf.id}-${idx}`} shelf={shelf} />
      ))}

      {/* Endless Scroll Sentinel & Loading State */}
      {!query.isPending && (
        <div ref={sentinelRef} className="flex flex-col items-center justify-center py-6 gap-3">
          {isFetchingNextPage ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--bg-card)] px-4 py-2 text-[13px] text-[var(--text-secondary)]">
              <Loader2 size={14} strokeWidth={1.75} className="animate-spin" />
              <span>Loading more recommendations…</span>
            </div>
          ) : hasNextPage ? (
            <button
              type="button"
              onClick={() => void fetchNextPage()}
              className="inline-flex h-9 items-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-raised)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/12 transition-colors"
            >
              Load more
            </button>
          ) : shelves.length > 0 ? (
            <span className="text-[12px] text-[var(--text-muted)]">
              {activeMood === 'all' ? 'All caught up on recommendations' : 'End of mood picks'}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
