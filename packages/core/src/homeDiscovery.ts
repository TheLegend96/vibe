import type { Innertube } from 'youtubei.js';
import { mapCarouselShelves, mapExploreFeed, mapRawItem } from './innertubeMappers.js';
import type { HomeMoodChip, HomeResponse, MediaItem, Shelf, TasteSeed } from './types.js';

export const HOME_MOODS: HomeMoodChip[] = [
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

interface MoodMapping {
  filterName?: string;
  categoryLabel: string;
  fallbackParams: string;
}

const MOOD_CATEGORY_MAP: Record<string, MoodMapping> = {
  relax: { filterName: 'Relax', categoryLabel: 'Chill', fallbackParams: 'ggMPOg1uX1JOQWZFeDByc2Jm' },
  commute: { filterName: 'Commute', categoryLabel: 'Commute', fallbackParams: 'ggMPOg1uX044Z2o5WERLckpU' },
  focus: { filterName: 'Focus', categoryLabel: 'Focus', fallbackParams: 'ggMPOg1uX0NvNGNhWThMYWRh' },
  energize: { filterName: 'Energize', categoryLabel: 'Energize', fallbackParams: 'ggMPOg1uX2lRZUZiMnNrQnJW' },
  workout: { filterName: 'Workout', categoryLabel: 'Workout', fallbackParams: 'ggMPOg1uX09LWkhnTjRGRUJh' },
  party: { filterName: 'Party', categoryLabel: 'Party', fallbackParams: 'ggMPOg1uX0pmQ0s2V0JRclZs' },
  romance: { filterName: 'Romance', categoryLabel: 'Romance', fallbackParams: 'ggMPOg1uX0FzQ2FhZWtUY211' },
  'feel-good': { filterName: 'Feel good', categoryLabel: 'Feel good', fallbackParams: 'ggMPOg1uXzZQbDB5eThLRTQ3' },
  sleep: { filterName: 'Sleep', categoryLabel: 'Sleep', fallbackParams: 'ggMPOg1uX1MxaFQ3Z0JMZkN4' },
  sad: { filterName: 'Sad', categoryLabel: 'Sad', fallbackParams: 'ggMPOg1uX0JLQ0gySWZKZVY1' },
  decades: { categoryLabel: 'Decades', fallbackParams: 'ggMPOg1uX253QXk4VXN5NGdj' },
};

const GENRE_EXPLORATION_ORDER = [
  'Indie & alternative',
  'Pop',
  'Rock',
  'Hip-hop',
  'Dance & electronic',
  'R&B & soul',
  'Jazz',
  'Folk & acoustic',
  'Classical',
  'Metal',
  'Indian indie',
  'Indian pop',
  'Punjabi',
  'Desi hip-hop',
  'K-Pop',
  'Latin',
  'Ghazal/sufi',
  'J-Pop',
  'Reggae & caribbean',
  'Country & Americana',
];

const FALLBACK_GENRE_PARAMS: Record<string, string> = {
  'indie & alternative': 'ggMPOg1uX21NWWpBbU01SDgy',
  pop: 'ggMPOg1uX1lLQkxHbHhWQUUy',
  rock: 'ggMPOg1uXzJKTm5jUEZ5Uzlu',
  'hip-hop': 'ggMPOg1uX0M2dmRieXNxTW1s',
  'dance & electronic': 'ggMPOg1uX1NPTld3SDN3WGs4',
  'r&b & soul': 'ggMPOg1uX2JxQ2hxc2J5UFhR',
  jazz: 'ggMPOg1uX3lPcDFRaE9wM1BS',
  'folk & acoustic': 'ggMPOg1uXzBTRFBmQ3N4b0R6',
  classical: 'ggMPOg1uX1N4VmduTmdUR3dm',
  metal: 'ggMPOg1uXzdlSXhKZ0hMV1Z4',
  'indian indie': 'ggMPOg1uX3FzMXBrNWlUMWNH',
  'indian pop': 'ggMPOg1uXzNleFNpSmk2TTcy',
  punjabi: 'ggMPOg1uX1ZKNkRodjF2YWxv',
  'desi hip-hop': 'ggMPOg1uX3VtYUhGSmtKdlhr',
  'k-pop': 'ggMPOg1uX0JrbjBDOFFPSzJW',
  latin: 'ggMPOg1uX29wWTRjMHV1dWN5',
  'ghazal/sufi': 'ggMPOg1uX1FyMnBXRmhFakpn',
  'j-pop': 'ggMPOg1uXzAwSjVITDBZckJR',
  'reggae & caribbean': 'ggMPOg1uX1JUc2lFcDFuUUth',
  'country & americana': 'ggMPOg1uX1RXcFlyZEpRb1d3',
};

const VALID_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

interface HomeFeedLike {
  sections?: unknown[];
  has_continuation?: boolean;
  filters?: string[];
  getContinuation?: () => Promise<HomeFeedLike>;
  applyFilter?: (targetFilter: string) => Promise<HomeFeedLike>;
}

interface CachedFeedSession {
  feed: HomeFeedLike;
  updatedAt: number;
}

const EXPLORE_CACHE_TTL_MS = 30 * 60_000;
const CONTINUATION_CACHE_TTL_MS = 8 * 60_000;
const MAX_CACHED_CONTINUATIONS = 8;

let cachedMoodParams: { expiresAt: number; byLabel: Map<string, { browseId: string; params: string }> } | null = null;
const cachedContinuations = new Map<string, CachedFeedSession>();

export function clearHomeDiscoveryCaches(): void {
  cachedMoodParams = null;
  cachedContinuations.clear();
}

export function parseTasteSeeds(rawQuery: string | null | undefined, maxSeeds = 6): TasteSeed[] {
  if (!rawQuery) return [];
  try {
    const parsed = JSON.parse(rawQuery) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: TasteSeed[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const id = String((entry as { id?: unknown }).id ?? '').trim();
      if (!VALID_VIDEO_ID_RE.test(id) || seen.has(id)) continue;
      seen.add(id);
      const rawTitle = String((entry as { title?: unknown }).title ?? '').replace(/\s+/g, ' ').trim();
      out.push({
        id,
        ...(rawTitle ? { title: rawTitle.slice(0, 64) } : {}),
      });
      if (out.length >= maxSeeds) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function pickTimeSpotlight(hour?: number): { moodId: string; shelfPrefix: string } {
  const h = typeof hour === 'number' && Number.isFinite(hour) ? ((Math.floor(hour) % 24) + 24) % 24 : 19;
  if (h >= 5 && h < 11) return { moodId: 'commute', shelfPrefix: 'Morning commute' };
  if (h >= 11 && h < 17) return { moodId: 'focus', shelfPrefix: 'Afternoon focus' };
  if (h >= 17 && h < 21) return { moodId: 'feel-good', shelfPrefix: 'Evening unwind' };
  return { moodId: 'relax', shelfPrefix: 'Late night chill' };
}

export function dedupeShelves(shelves: Shelf[]): Shelf[] {
  const seenTitles = new Set<string>();
  const out: Shelf[] = [];
  for (const shelf of shelves) {
    if (!shelf.items.length) continue;
    const key = shelf.title.trim().toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);

    const seenItems = new Set<string>();
    const uniqueItems = shelf.items.filter((item) => {
      const ik = `${item.kind}:${item.id}`;
      if (seenItems.has(ik)) return false;
      seenItems.add(ik);
      return true;
    });
    if (!uniqueItems.length) continue;

    out.push({
      ...shelf,
      items: uniqueItems,
    });
  }
  return out;
}

function storeContinuationSession(key: string, feed: HomeFeedLike): void {
  if (cachedContinuations.size >= MAX_CACHED_CONTINUATIONS) {
    const oldestKey = cachedContinuations.keys().next().value;
    if (oldestKey) cachedContinuations.delete(oldestKey);
  }
  cachedContinuations.set(key, { feed, updatedAt: Date.now() });
}

function getContinuationSession(key: string): HomeFeedLike | null {
  const entry = cachedContinuations.get(key);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > CONTINUATION_CACHE_TTL_MS) {
    cachedContinuations.delete(key);
    return null;
  }
  return entry.feed;
}

async function resolveCategoryLookup(
  yt: Innertube,
): Promise<Map<string, { browseId: string; params: string }>> {
  if (cachedMoodParams && Date.now() < cachedMoodParams.expiresAt) {
    return cachedMoodParams.byLabel;
  }
  const map = new Map<string, { browseId: string; params: string }>();
  try {
    const raw = await yt.music.getExplore();
    const mapped = mapExploreFeed(raw as unknown as { sections?: unknown[] });
    for (const mood of mapped.moods) {
      const sep = mood.id.indexOf(':');
      if (sep <= 0) continue;
      const browseId = mood.id.slice(0, sep);
      const params = mood.id.slice(sep + 1);
      if (browseId && params) {
        map.set(mood.title.trim().toLowerCase(), { browseId, params });
      }
    }
  } catch {
    // Fall back cleanly to built-in category params below.
  }
  cachedMoodParams = { expiresAt: Date.now() + EXPLORE_CACHE_TTL_MS, byLabel: map };
  return map;
}

async function fetchCategoryShelves(
  yt: Innertube,
  label: string,
  fallbackParams: string | undefined,
  idPrefix: string,
  titlePrefix?: string,
): Promise<Shelf[]> {
  const lookup = await resolveCategoryLookup(yt);
  const found = lookup.get(label.trim().toLowerCase());
  const browseId = found?.browseId ?? 'FEmusic_moods_and_genres_category';
  const params = found?.params ?? fallbackParams;
  if (!params) return [];

  const res = (await yt.actions.execute('/browse', {
    client: 'YTMUSIC',
    browseId,
    params,
    parse: true,
  })) as {
    contents_memo?: Map<string, unknown[]>;
    sections?: unknown[];
  };

  const memoShelves = res.contents_memo?.get?.('MusicCarouselShelf');
  const rawSections = memoShelves?.length ? memoShelves : (res.sections ?? []);
  const mapped = mapCarouselShelves(rawSections, idPrefix, {
    preferListForSongs: true,
    minSongsForList: 7,
  });

  if (!titlePrefix) return mapped;
  return mapped.map((s) => ({
    ...s,
    title: s.title.toLowerCase().includes(titlePrefix.toLowerCase()) ? s.title : `${titlePrefix} · ${s.title}`,
  }));
}

function normalizeTrackTitle(rawTitle: string | undefined): string {
  if (!rawTitle) return '';
  return rawTitle.replace(/\s*\((?:From|Feat\.|feat\.|With|Original)[^)]*\)/g, '').trim();
}

async function fetchSeedRecommendations(
  yt: Innertube,
  seed: TasteSeed,
  headingStyle: 'quick-picks' | 'because' | 'inspired',
  idPrefix: string,
): Promise<Shelf[]> {
  const [relatedRes, upNextRes] = await Promise.allSettled([
    yt.music.getRelated(seed.id),
    headingStyle === 'quick-picks' ? yt.music.getUpNext(seed.id, true) : Promise.resolve(null),
  ]);

  const shelves: Shelf[] = [];
  const shortSeed = normalizeTrackTitle(seed.title);

  if (relatedRes.status === 'fulfilled' && relatedRes.value && typeof relatedRes.value === 'object') {
    const rawContents = ((relatedRes.value as { contents?: unknown[] }).contents ?? []) as Array<{
      header?: { title?: { text?: string } | string };
      contents?: unknown[];
    }>;
    const mapped = mapCarouselShelves(rawContents, `${idPrefix}-rel`, {
      preferListForSongs: true,
      minSongsForList: 6,
    });

    for (const shelf of mapped) {
      const lower = shelf.title.toLowerCase();
      if (lower.includes('you might also like')) {
        const customTitle =
          headingStyle === 'quick-picks'
            ? 'Quick picks for you'
            : headingStyle === 'because' && shortSeed
              ? `Because you listened to ${shortSeed}`
              : shortSeed
                ? `Inspired by ${shortSeed}`
                : 'Recommended songs for you';
        shelves.push({
          ...shelf,
          title: customTitle,
          layout: 'list',
          items: shelf.items.slice(0, 12),
        });
      } else if (lower.includes('recommended playlists') || lower.includes('similar artists')) {
        const customTitle =
          lower.includes('similar artists') && shortSeed && headingStyle !== 'quick-picks'
            ? `Artists similar to ${shortSeed}`
            : shelf.title;
        shelves.push({
          ...shelf,
          title: customTitle,
          layout: 'carousel',
        });
      }
    }
  }

  if (
    headingStyle === 'quick-picks' &&
    upNextRes.status === 'fulfilled' &&
    upNextRes.value &&
    typeof upNextRes.value === 'object'
  ) {
    const upNextRaw = (upNextRes.value as { contents?: unknown[] }).contents ?? [];
    const upNextItems = upNextRaw
      .map((c) => mapRawItem(c))
      .filter((item): item is MediaItem => item !== null && item.id !== seed.id);

    const hasQuickPicks = shelves.some((s) => s.title === 'Quick picks for you');
    if (!hasQuickPicks && upNextItems.length) {
      shelves.unshift({
        id: `${idPrefix}-quick-upnext`,
        title: 'Quick picks for you',
        layout: 'list',
        items: upNextItems.slice(0, 12),
      });
    } else if (hasQuickPicks && upNextItems.length) {
      // Blend fresh Up Next radio items alongside Related songs if Quick Picks has < 12 items
      const qp = shelves.find((s) => s.title === 'Quick picks for you')!;
      if (qp.items.length < 12) {
        const existing = new Set(qp.items.map((i) => i.id));
        for (const candidate of upNextItems) {
          if (!existing.has(candidate.id)) {
            qp.items.push(candidate);
            existing.add(candidate.id);
          }
          if (qp.items.length >= 12) break;
        }
      }
    }
  }

  return shelves;
}

function findFirstSongInShelves(shelves: Shelf[]): TasteSeed | null {
  for (const shelf of shelves) {
    for (const item of shelf.items) {
      if ((item.kind === 'song' || item.kind === 'video') && VALID_VIDEO_ID_RE.test(item.id)) {
        return { id: item.id, title: item.title };
      }
    }
  }
  return null;
}

async function advanceHomeContinuations(feed: HomeFeedLike, maxSteps: number, prefix: string): Promise<{ shelves: Shelf[]; tail: HomeFeedLike }> {
  let cursorFeed = feed;
  const collected: Shelf[] = [];
  for (let i = 0; i < maxSteps && cursorFeed.has_continuation && cursorFeed.getContinuation; i++) {
    try {
      cursorFeed = await cursorFeed.getContinuation();
      collected.push(...mapCarouselShelves(cursorFeed.sections ?? [], `${prefix}-c${i}`));
    } catch {
      break;
    }
  }
  return { shelves: collected, tail: cursorFeed };
}

export async function fetchHomePage(
  yt: Innertube,
  options: {
    mood?: string;
    cursor?: number;
    seeds?: TasteSeed[];
    hour?: number;
    sessionKey?: string;
  } = {},
): Promise<HomeResponse> {
  const mood = (options.mood ?? 'all').trim().toLowerCase() || 'all';
  const cursor = Math.max(0, Number.isFinite(options.cursor) ? Math.floor(options.cursor!) : 0);
  const seeds = options.seeds ?? [];
  const sessionKey = `${mood}:${options.sessionKey ?? 'default'}`;

  if (mood === 'decades') {
    if (cursor === 0) {
      const [decShelvesRes, commuteRes] = await Promise.allSettled([
        fetchCategoryShelves(yt, 'Decades', MOOD_CATEGORY_MAP.decades.fallbackParams, 'decades-0'),
        fetchCategoryShelves(yt, 'Commute', MOOD_CATEGORY_MAP.commute.fallbackParams, 'decades-classic'),
      ]);
      const decShelves = decShelvesRes.status === 'fulfilled' ? decShelvesRes.value : [];
      const classicShelf =
        commuteRes.status === 'fulfilled'
          ? commuteRes.value.filter((s) => /classic/i.test(s.title))
          : [];
      return {
        shelves: dedupeShelves([...decShelves, ...classicShelf]),
        moods: HOME_MOODS,
        activeMood: 'decades',
        nextCursor: '1',
        hasMore: true,
      };
    }

    const eraGenres = ['Rock', 'Pop', 'Hip-hop', 'Jazz', 'Classical', 'R&B & soul', 'Folk & acoustic', 'Metal'];
    const startIdx = (cursor - 1) * 2;
    if (startIdx >= eraGenres.length) {
      return { shelves: [], moods: HOME_MOODS, activeMood: 'decades', nextCursor: null, hasMore: false };
    }
    const batch = eraGenres.slice(startIdx, startIdx + 2);
    const results = await Promise.allSettled(
      batch.map((g, i) =>
        fetchCategoryShelves(yt, g, FALLBACK_GENRE_PARAMS[g.toLowerCase()], `decades-${cursor}-${i}`),
      ),
    );
    const shelves = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    const nextStart = cursor * 2;
    return {
      shelves: dedupeShelves(shelves),
      moods: HOME_MOODS,
      activeMood: 'decades',
      nextCursor: nextStart < eraGenres.length ? String(cursor + 1) : null,
      hasMore: nextStart < eraGenres.length,
    };
  }

  if (mood !== 'all' && MOOD_CATEGORY_MAP[mood]) {
    const spec = MOOD_CATEGORY_MAP[mood];
    if (cursor === 0) {
      const [baseHomeRes, catRes] = await Promise.allSettled([
        (async () => {
          const home = (await yt.music.getHomeFeed()) as unknown as HomeFeedLike;
          if (spec.filterName && home.applyFilter) {
            return await home.applyFilter(spec.filterName);
          }
          return home;
        })(),
        fetchCategoryShelves(yt, spec.categoryLabel, spec.fallbackParams, `mood-${mood}-cat`),
      ]);

      const filterFeed = baseHomeRes.status === 'fulfilled' ? baseHomeRes.value : null;
      const filterShelves = filterFeed ? mapCarouselShelves(filterFeed.sections ?? [], `mood-${mood}-f0`) : [];
      const catShelves = catRes.status === 'fulfilled' ? catRes.value : [];

      if (filterFeed && filterFeed.has_continuation) {
        storeContinuationSession(sessionKey, filterFeed);
      }

      const combined = dedupeShelves([...filterShelves, ...catShelves]);
      const hasCont = Boolean(filterFeed?.has_continuation);
      return {
        shelves: combined,
        moods: HOME_MOODS,
        activeMood: mood,
        nextCursor: hasCont ? '1' : null,
        hasMore: hasCont,
      };
    }

    const prevFeed = getContinuationSession(sessionKey);
    if (prevFeed && prevFeed.has_continuation) {
      const { shelves, tail } = await advanceHomeContinuations(prevFeed, 2, `mood-${mood}-p${cursor}`);
      if (tail.has_continuation) {
        storeContinuationSession(sessionKey, tail);
      } else {
        cachedContinuations.delete(sessionKey);
      }
      return {
        shelves: dedupeShelves(shelves),
        moods: HOME_MOODS,
        activeMood: mood,
        nextCursor: tail.has_continuation ? String(cursor + 1) : null,
        hasMore: Boolean(tail.has_continuation),
      };
    }

    return { shelves: [], moods: HOME_MOODS, activeMood: mood, nextCursor: null, hasMore: false };
  }

  // `mood === 'all'` — Rich Personalized + Mood + Decades Endless Feed
  if (cursor === 0) {
    const spotlight = pickTimeSpotlight(options.hour);
    const spotSpec = MOOD_CATEGORY_MAP[spotlight.moodId] ?? MOOD_CATEGORY_MAP.relax;

    const [homeRes, spotRes] = await Promise.allSettled([
      (async () => {
        const p1 = (await yt.music.getHomeFeed()) as unknown as HomeFeedLike;
        const p1Shelves = mapCarouselShelves(p1.sections ?? [], 'home-p1');
        const { shelves: p2Shelves, tail } = await advanceHomeContinuations(p1, 1, 'home-p2');
        if (tail.has_continuation) {
          storeContinuationSession(sessionKey, tail);
        }
        return [...p1Shelves, ...p2Shelves];
      })(),
      fetchCategoryShelves(yt, spotSpec.categoryLabel, spotSpec.fallbackParams, 'home-spot', spotlight.shelfPrefix),
    ]);

    const baseShelves = homeRes.status === 'fulfilled' ? homeRes.value : [];
    const spotShelves = spotRes.status === 'fulfilled' ? spotRes.value.slice(0, 2) : [];

    // Resolve immediate personal recommendations from first seed (or first song from Home on cold start)
    const primarySeed = seeds[0] ?? findFirstSongInShelves(baseShelves);
    const secondarySeed = seeds[1];

    const [seed0Shelves, seed1Shelves] = await Promise.all([
      primarySeed ? fetchSeedRecommendations(yt, primarySeed, 'quick-picks', 'seed-0').catch(() => []) : Promise.resolve([]),
      secondarySeed ? fetchSeedRecommendations(yt, secondarySeed, 'because', 'seed-1').catch(() => []) : Promise.resolve([]),
    ]);

    // Interleave naturally like Spotify / Apple Music: Quick Picks -> Base Hits/Mixes -> Because You Listened -> Time Spotlight -> Remaining Home
    const headBase = baseShelves.slice(0, 2);
    const tailBase = baseShelves.slice(2);
    const combined = dedupeShelves([
      ...seed0Shelves.slice(0, 1), // Quick picks for you (12-song playable grid)
      ...headBase,
      ...seed1Shelves,
      ...seed0Shelves.slice(1),
      ...spotShelves,
      ...tailBase,
    ]);

    return {
      shelves: combined,
      moods: HOME_MOODS,
      activeMood: 'all',
      nextCursor: '1',
      hasMore: true,
    };
  }

  if (cursor === 1) {
    const prevFeed = getContinuationSession(sessionKey);
    const [contRes, decadesRes] = await Promise.allSettled([
      prevFeed ? advanceHomeContinuations(prevFeed, 2, 'home-c1') : Promise.resolve({ shelves: [], tail: null }),
      fetchCategoryShelves(yt, 'Decades', MOOD_CATEGORY_MAP.decades.fallbackParams, 'home-decades'),
    ]);

    if (contRes.status === 'fulfilled' && contRes.value.tail?.has_continuation) {
      storeContinuationSession(sessionKey, contRes.value.tail);
    } else {
      cachedContinuations.delete(sessionKey);
    }

    const contShelves = contRes.status === 'fulfilled' ? contRes.value.shelves : [];
    const decadeShelves =
      decadesRes.status === 'fulfilled'
        ? decadesRes.value.slice(0, 4).map((s) => ({
            ...s,
            title: `Decades · ${s.title}`,
          }))
        : [];

    return {
      shelves: dedupeShelves([...decadeShelves, ...contShelves]),
      moods: HOME_MOODS,
      activeMood: 'all',
      nextCursor: '2',
      hasMore: true,
    };
  }

  if (cursor === 2) {
    const seed2 = seeds[2];
    const [seed2Res, commuteRes, chillRes] = await Promise.allSettled([
      seed2 ? fetchSeedRecommendations(yt, seed2, 'inspired', 'seed-2') : Promise.resolve([]),
      fetchCategoryShelves(yt, 'Commute', MOOD_CATEGORY_MAP.commute.fallbackParams, 'home-commute'),
      fetchCategoryShelves(yt, 'Chill', MOOD_CATEGORY_MAP.relax.fallbackParams, 'home-chill'),
    ]);

    const seed2Shelves = seed2Res.status === 'fulfilled' ? seed2Res.value : [];
    const commuteShelves = commuteRes.status === 'fulfilled' ? commuteRes.value.slice(0, 3) : [];
    const chillShelves = chillRes.status === 'fulfilled' ? chillRes.value.slice(0, 3) : [];

    return {
      shelves: dedupeShelves([...seed2Shelves, ...commuteShelves, ...chillShelves]),
      moods: HOME_MOODS,
      activeMood: 'all',
      nextCursor: '3',
      hasMore: true,
    };
  }

  if (cursor === 3) {
    const seed3 = seeds[3];
    const [seed3Res, focusRes, decadesRes] = await Promise.allSettled([
      seed3 ? fetchSeedRecommendations(yt, seed3, 'because', 'seed-3') : Promise.resolve([]),
      fetchCategoryShelves(yt, 'Focus', MOOD_CATEGORY_MAP.focus.fallbackParams, 'home-focus'),
      fetchCategoryShelves(yt, 'Decades', MOOD_CATEGORY_MAP.decades.fallbackParams, 'home-decades-late'),
    ]);

    const seed3Shelves = seed3Res.status === 'fulfilled' ? seed3Res.value : [];
    const focusShelves = focusRes.status === 'fulfilled' ? focusRes.value.slice(0, 3) : [];
    const olderDecades =
      decadesRes.status === 'fulfilled'
        ? decadesRes.value.slice(4).map((s) => ({ ...s, title: `Decades · ${s.title}` }))
        : [];

    return {
      shelves: dedupeShelves([...seed3Shelves, ...focusShelves, ...olderDecades]),
      moods: HOME_MOODS,
      activeMood: 'all',
      nextCursor: '4',
      hasMore: true,
    };
  }

  // `cursor >= 4`: Deep Genre & Mood endless scroll (+ any remaining seed 4/5)
  const genreStep = cursor - 4;
  const startGenre = genreStep * 2;
  if (startGenre >= GENRE_EXPLORATION_ORDER.length) {
    return {
      shelves: [],
      moods: HOME_MOODS,
      activeMood: 'all',
      nextCursor: null,
      hasMore: false,
    };
  }

  const batchGenres = GENRE_EXPLORATION_ORDER.slice(startGenre, startGenre + 2);
  const extraSeed = seeds[4 + genreStep];

  const [seedRes, ...genreResults] = await Promise.allSettled([
    extraSeed ? fetchSeedRecommendations(yt, extraSeed, 'inspired', `seed-${4 + genreStep}`) : Promise.resolve([]),
    ...batchGenres.map((genre, i) =>
      fetchCategoryShelves(yt, genre, FALLBACK_GENRE_PARAMS[genre.toLowerCase()], `genre-${cursor}-${i}`, genre),
    ),
  ]);

  const seedShelves = seedRes.status === 'fulfilled' ? seedRes.value : [];
  const genreShelves = genreResults.flatMap((r) => (r.status === 'fulfilled' ? r.value.slice(0, 2) : []));
  const hasMore = (genreStep + 1) * 2 < GENRE_EXPLORATION_ORDER.length;

  return {
    shelves: dedupeShelves([...seedShelves, ...genreShelves]),
    moods: HOME_MOODS,
    activeMood: 'all',
    nextCursor: hasMore ? String(cursor + 1) : null,
    hasMore,
  };
}
