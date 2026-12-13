import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Loader2, Play, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import headphones3d from '@/assets/3d/headphones.jpg';
import heart3d from '@/assets/3d/heart.jpg';
import vinyl3d from '@/assets/3d/vinyl.jpg';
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

function timeGreeting(hour: number, fullName?: string): string {
  const firstName = fullName?.trim().split(/\s+/)[0];
  const part = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  return firstName ? `${part}, ${firstName}` : part;
}

function mixTitleForHour(hour: number): { eyebrow: string; title: string } {
  if (hour >= 5 && hour < 12) return { eyebrow: 'Made for You', title: 'Get Up! Mix' };
  if (hour >= 12 && hour < 17) return { eyebrow: 'Made for You', title: 'Focus Flow Mix' };
  if (hour >= 17 && hour < 22) return { eyebrow: 'Made for You', title: 'Evening Unwind' };
  return { eyebrow: 'Made for You', title: 'Late Night Mix' };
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

  const exploreQuery = useQuery({
    queryKey: ['music', 'explore'],
    queryFn: ({ signal }) => api.explore(signal),
    staleTime: 10 * 60_000,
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

  // Dynamic Apple Music-style Top Picks for You (distinct from Quick picks below)
  const topPicks = useMemo(() => {
    // Dynamic Apple Music-style Top Picks for You (distinct cards, zero sticker overlays)
    const cards: Array<{
      id: string;
      eyebrow: string;
      title: string;
      subtitle: string;
      variant: 'studio-3d' | 'album-clean' | 'artist-collage';
      artworkUrl?: string;
      secondaryArtworks?: string[];
      asset3d?: string;
      to?: string;
      queue?: MediaItem[];
    }> = [];

    const firstShelfIds = new Set((shelves[0]?.items ?? []).slice(0, 6).map((x) => x.id));
    const deepDiscovery = shelves
      .slice(1)
      .flatMap((s) => s.items)
      .filter((x) => x.kind === 'song' || x.kind === 'video');
    const likedPool = [...likedTracks, ...(ytLiked.data?.items ?? [])];
    const personalPool = [...likedPool, ...recentlyPlayed];

    // 1. Dynamic Time-of-Day Personalized Mix ("Made for You") — Dedicated 3D Studio Card
    const mixPool: MediaItem[] = [];
    const seenMix = new Set<string>();
    for (const item of [...personalPool, ...deepDiscovery, ...(shelves[0]?.items ?? [])]) {
      if (!item.id || seenMix.has(item.id)) continue;
      if (item.kind !== 'song' && item.kind !== 'video') continue;
      seenMix.add(item.id);
      mixPool.push(item);
      if (mixPool.length >= 25) break;
    }
    if (mixPool.length > 0) {
      const mixMeta = mixTitleForHour(clientHour);
      const artistNames = Array.from(
        new Set(
          mixPool
            .map((t) => itemArtistText(t))
            .filter(Boolean)
        )
      ).slice(0, 4);
      cards.push({
        id: `made-for-you-${refreshEpoch}`,
        eyebrow: mixMeta.eyebrow,
        title: mixMeta.title,
        subtitle: artistNames.length ? `${artistNames.join(', ')} & more` : 'Personalized mix from your listening',
        variant: 'studio-3d',
        asset3d: clientHour >= 12 && clientHour < 17 ? headphones3d : vinyl3d,
        queue: mixPool,
      });
    }

    // 2. Real New Release Album/Single — Clean Full-Bleed Artwork (Zero Stickers)
    const exploreAlbums = (exploreQuery.data?.shelves ?? [])
      .flatMap((s) => s.items)
      .filter((x) => x.kind === 'album' && !firstShelfIds.has(x.id));
    const shelfAlbums = shelves
      .flatMap((s) => s.items)
      .filter((x) => x.kind === 'album' && !firstShelfIds.has(x.id));
    const releasePool = exploreAlbums.length ? exploreAlbums : shelfAlbums;
    const pickedRelease = releasePool[refreshEpoch % Math.max(1, Math.min(releasePool.length, 6))];
    if (pickedRelease) {
      cards.push({
        id: `new-release-${pickedRelease.id}`,
        eyebrow: 'New Release',
        title: pickedRelease.title,
        subtitle: itemArtistText(pickedRelease) || 'Fresh album release',
        variant: 'album-clean',
        artworkUrl: pickedRelease.artworkUrl,
        to: `/album/${encodeURIComponent(pickedRelease.id)}`,
      });
    }

    // 3. Featuring [Top Artist] & Similar — Apple Music-Style Circular Collage Card
    const distinctArtistSeeds = personalPool.filter(
      (t, idx, arr) => t.artists?.[0]?.name && arr.findIndex((x) => x.artists?.[0]?.name === t.artists?.[0]?.name) === idx
    );
    const spotlightSeed =
      distinctArtistSeeds[(refreshEpoch + 1) % Math.max(1, Math.min(distinctArtistSeeds.length, 5))] ??
      personalPool[0];
    const spotlightArtist = spotlightSeed?.artists?.[0];
    if (spotlightSeed && spotlightArtist?.name) {
      const artistQueue = [
        spotlightSeed,
        ...mixPool.filter((t) => t.id !== spotlightSeed.id),
      ].slice(0, 20);
      const orbitArtworks = artistQueue
        .slice(1, 5)
        .map((t) => t.artworkUrl)
        .filter((u): u is string => Boolean(u) && u !== spotlightSeed.artworkUrl)
        .slice(0, 2);
      cards.push({
        id: `featuring-${spotlightArtist.id ?? spotlightArtist.name}`,
        eyebrow: `Featuring ${spotlightArtist.name}`,
        title: `${spotlightArtist.name} & Similar`,
        subtitle: `Instant mix inspired by ${spotlightSeed.title}`,
        variant: 'artist-collage',
        artworkUrl: spotlightSeed.artworkUrl,
        secondaryArtworks: orbitArtworks,
        queue: artistQueue,
      });
    }

    // 4. Heavy Rotation / Liked Essentials — Dedicated 3D Frosted Heart Studio Card
    if (likedPool.length >= 2) {
      const rotatedLiked = [...likedPool].sort(() => ((refreshEpoch % 2 === 0 ? 1 : -1) * (Math.random() - 0.5)));
      const likedArtists = Array.from(new Set(rotatedLiked.map((t) => itemArtistText(t)).filter(Boolean))).slice(0, 3);
      cards.push({
        id: `heavy-rotation-${refreshEpoch}`,
        eyebrow: 'Heavy Rotation',
        title: 'Liked Essentials',
        subtitle: likedArtists.length ? `${likedArtists.join(', ')} & favorites` : `${likedPool.length} loved tracks`,
        variant: 'studio-3d',
        asset3d: heart3d,
        queue: rotatedLiked.slice(0, 25),
      });
    } else {
      const curatedPlaylist = shelves
        .slice(1)
        .flatMap((s) => s.items)
        .find((x) => (x.kind === 'playlist' || x.kind === 'album') && x.id !== pickedRelease?.id);
      if (curatedPlaylist) {
        cards.push({
          id: `picked-${curatedPlaylist.id}`,
          eyebrow: 'Picked for You',
          title: curatedPlaylist.title,
          subtitle: itemArtistText(curatedPlaylist) || 'Curated collection',
          variant: 'album-clean',
          artworkUrl: curatedPlaylist.artworkUrl,
          to: curatedPlaylist.kind === 'album'
            ? `/album/${encodeURIComponent(curatedPlaylist.id)}`
            : `/playlist/${encodeURIComponent(curatedPlaylist.id)}`,
        });
      }
    }

    return cards;
  }, [shelves, exploreQuery.data, recentlyPlayed, likedTracks, ytLiked.data, clientHour, refreshEpoch]);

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
    <div className="vibe-page-inner pt-20 pb-28 flex flex-col gap-10 animate-fade-enter">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h1 className="vibe-heading text-[34px] md:text-[42px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">
            {timeGreeting(clientHour, auth.data?.name)}
          </h1>
          <button
            type="button"
            onClick={() => setRefreshEpoch((n) => n + 1)}
            disabled={query.isFetching}
            aria-label="Refresh recommendations"
            title="Refresh recommendations"
            className="flex size-8 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-white/8 hover:text-[var(--text-primary)] disabled:opacity-50 transition-colors shrink-0"
          >
            <RefreshCw size={15} strokeWidth={1.5} className={query.isFetching && !query.isFetchingNextPage ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Mood, Activity & Decades Filter Strip (borderless, low-chrome) */}
        <div
          role="tablist"
          aria-label="Moods and eras"
          className="shelf-scroll flex items-center gap-1 overflow-x-auto pb-1 -mx-1 px-1"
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
                className={`h-8 shrink-0 rounded-full px-3 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white/14 text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/[0.05]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeMood === 'all' && topPicks.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">Top Picks for You</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-1">
            {topPicks.map((card) => {
              const cardInner = (
                <div className="flex flex-col gap-1.5 w-full min-w-0 text-left group">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)] px-0.5 truncate">{card.eyebrow}</span>
                  <div className="relative aspect-[4/4.5] w-full overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[#0a0a0c] shadow-[0_14px_36px_rgba(0,0,0,0.34)]">
                    {card.variant === 'studio-3d' && card.asset3d && (
                      <>
                        <div className="pointer-events-none absolute inset-0 vibe-fluted-columns opacity-25" aria-hidden="true" />
                        <div className="absolute inset-x-0 top-2 bottom-20 flex items-center justify-center p-4">
                          <img
                            src={card.asset3d}
                            alt=""
                            className="h-full max-h-[156px] w-auto object-contain vibe-3d-vignette transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                      </>
                    )}

                    {card.variant === 'album-clean' && card.artworkUrl && (
                      <img
                        src={card.artworkUrl}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )}

                    {card.variant === 'artist-collage' && (
                      <div className="absolute inset-0 bg-[#141418] flex items-center justify-center pb-16">
                        {card.artworkUrl && (
                          <img
                            src={card.artworkUrl}
                            alt=""
                            className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-150 blur-3xl opacity-35"
                          />
                        )}
                        <div className="relative flex items-center justify-center">
                          {card.secondaryArtworks?.[0] && (
                            <img
                              src={card.secondaryArtworks[0]}
                              alt=""
                              className="absolute -left-10 -top-4 size-14 rounded-full object-cover border border-white/15 shadow-lg transition-transform duration-500 group-hover:-translate-x-1"
                            />
                          )}
                          {card.artworkUrl && (
                            <img
                              src={card.artworkUrl}
                              alt=""
                              className="relative z-10 size-28 rounded-full object-cover border border-white/20 shadow-[0_16px_40px_rgba(0,0,0,0.65)] transition-transform duration-500 group-hover:scale-105"
                            />
                          )}
                          {card.secondaryArtworks?.[1] && (
                            <img
                              src={card.secondaryArtworks[1]}
                              alt=""
                              className="absolute -right-9 bottom-0 size-12 rounded-full object-cover border border-white/15 shadow-lg transition-transform duration-500 group-hover:translate-x-1"
                            />
                          )}
                        </div>
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#08080a] via-[#08080a]/85 to-transparent" />

                    <div className="absolute inset-x-0 bottom-0 z-10 p-4 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[17px] font-semibold tracking-tight text-white leading-tight">{card.title}</p>
                        <p className="line-clamp-2 text-[12px] text-white/70 mt-1 leading-snug">{card.subtitle}</p>
                      </div>
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#08080a] opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-lg">
                        <Play size={14} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
                      </span>
                    </div>
                  </div>
                </div>
              );

              if (card.to) {
                return (
                  <Link key={card.id} to={card.to} className="min-w-0 block">
                    {cardInner}
                  </Link>
                );
              }

              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => card.queue && void playTrack(card.queue[0], card.queue)}
                  className="min-w-0 w-full text-left"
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
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">Saved moments</h2>
            <Link
              to="/library/best-parts"
              className="inline-flex h-8 items-center px-2 rounded-lg text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              See all
            </Link>
          </div>

          <div className="shelf-scroll flex gap-4 overflow-x-auto py-1 px-0.5 -mx-1">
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
