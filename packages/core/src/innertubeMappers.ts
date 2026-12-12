import type {
  AlbumDetail,
  ArtistDetail,
  ArtistRef,
  AutoBestPart,
  ExploreResponse,
  HomeResponse,
  ItemKind,
  MediaItem,
  PlaylistDetail,
  SearchResponse,
  Shelf,
} from './types.js';

interface RawThumb {
  url?: string;
  width?: number;
  height?: number;
}

interface RawArtist {
  name?: string;
  channel_id?: string;
  id?: string;
  endpoint?: { payload?: { browseId?: string } };
}

// Upgrade low-res googleusercontent thumbnails cleanly without stripping crop flags on wide artist banners.
export function upgradeArtworkUrl(raw: string | undefined, size = 544): string | undefined {
  if (!raw) return undefined;
  if (/googleusercontent\.com|ggpht\.com/i.test(raw)) {
    if (/-fcrop|-p-/i.test(raw)) {
      return raw.replace(/=w(\d+)-h(\d+)/i, (_, w, h) => {
        const nw = Number(w);
        const nh = Number(h);
        if (!nw || !nh) return `=w${size}-h${size}`;
        const scaledH = Math.max(1, Math.round((nh / nw) * size));
        return `=w${size}-h${scaledH}`;
      });
    }
    return raw.replace(/=w\d+-h\d+[^?#]*/i, `=w${size}-h${size}-l90-rj`);
  }
  return raw;
}

export function pickThumbnail(input: unknown, size = 544): string | undefined {
  const list: RawThumb[] | undefined = Array.isArray(input)
    ? (input as RawThumb[])
    : Array.isArray((input as { contents?: RawThumb[] } | undefined)?.contents)
      ? (input as { contents: RawThumb[] }).contents
      : undefined;
  if (!list?.length) return undefined;
  const best = [...list].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  return upgradeArtworkUrl(best?.url, size);
}

function readText(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (val && typeof val === 'object' && 'text' in val && typeof (val as { text?: unknown }).text === 'string') {
    return ((val as { text: string }).text).trim();
  }
  if (val && typeof val === 'object' && 'toString' in val && (val as object).toString !== Object.prototype.toString) {
    return String(val).trim();
  }
  return '';
}

function mapArtists(raw: unknown): ArtistRef[] {
  if (!Array.isArray(raw)) return [];
  const out: ArtistRef[] = [];
  for (const entry of raw as RawArtist[]) {
    const name = readText(entry?.name);
    if (!name) continue;
    const id = entry.channel_id ?? entry.id ?? entry.endpoint?.payload?.browseId ?? '';
    out.push({ id, name });
  }
  return out;
}

function inferKind(item: Record<string, unknown>, id: string): ItemKind {
  const raw = String(item.item_type ?? '').toLowerCase();
  if (raw === 'song' || raw === 'track') return 'song';
  if (raw === 'video') return 'video';
  if (raw === 'album') return 'album';
  if (raw === 'playlist') return 'playlist';
  if (raw === 'artist') return 'artist';
  if (id.startsWith('MPRE') || id.startsWith('OLAK')) return 'album';
  if (id.startsWith('UC')) return 'artist';
  if (id.startsWith('VL') || id.startsWith('PL') || id.startsWith('RD')) return 'playlist';
  return 'song';
}

export function mapRawItem(raw: unknown, preferredThumbSize = 544): MediaItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const endpoint = (item.endpoint as { payload?: { videoId?: string; browseId?: string; playlistId?: string } } | undefined)?.payload;
  const id = String(item.id ?? item.video_id ?? endpoint?.videoId ?? endpoint?.browseId ?? endpoint?.playlistId ?? '').trim();
  const title = readText(item.title) || readText(item.name);
  if (!id || !title) return null;

  const kind = inferKind(item, id);
  const artists = mapArtists(item.artists ?? item.authors);
  if (!artists.length && item.author) {
    const authorName = readText((item.author as { name?: unknown }).name ?? item.author);
    if (authorName) artists.push({ id: '', name: authorName });
  }

  const albumObj = item.album as { id?: string; name?: string; title?: string; endpoint?: { payload?: { browseId?: string } } } | undefined;
  const albumId = albumObj?.id ?? albumObj?.endpoint?.payload?.browseId;
  const albumTitle = readText(albumObj?.name ?? albumObj?.title);

  const durationRaw = item.duration as { seconds?: number } | number | undefined;
  const durationSec = typeof durationRaw === 'number' ? durationRaw : typeof durationRaw?.seconds === 'number' ? durationRaw.seconds : undefined;

  const subtitle =
    readText(item.subtitle) ||
    (artists.length ? artists.map((a) => a.name).join(', ') : '') ||
    readText(item.subscribers) ||
    undefined;

  const badges = Array.isArray(item.badges) ? (item.badges as Array<{ icon_type?: string; label?: string }>) : [];
  const isExplicit = badges.some((b) => /EXPLICIT/i.test(String(b.icon_type ?? b.label ?? '')));

  return {
    id,
    kind,
    title,
    ...(subtitle && { subtitle }),
    artworkUrl: pickThumbnail(item.thumbnail ?? item.thumbnails, preferredThumbSize),
    ...(durationSec !== undefined && durationSec > 0 && { durationSec }),
    ...(artists.length > 0 && { artists }),
    ...(albumId && albumTitle && { album: { id: albumId, title: albumTitle } }),
    ...(isExplicit && { isExplicit: true }),
    ...(readText(item.views) && { plays: readText(item.views) }),
  };
}

export function mapCarouselShelves(
  rawSections: unknown[],
  idPrefix: string,
  options?: { defaultTitle?: string; preferListForSongs?: boolean; minSongsForList?: number },
): Shelf[] {
  const defaultTitle = options?.defaultTitle ?? 'Recommended';
  const preferListForSongs = options?.preferListForSongs ?? true;
  const minSongsForList = options?.minSongsForList ?? 7;

  const shelves: Shelf[] = [];
  for (const [idx, sec] of (rawSections ?? []).entries()) {
    const section = sec as { header?: { title?: unknown }; title?: unknown; contents?: unknown[]; type?: string };
    const title = readText(section.header?.title ?? section.title) || defaultTitle;
    const items = (section.contents ?? []).map((c) => mapRawItem(c)).filter((i): i is MediaItem => i !== null);
    if (!items.length) continue;
    const songsOnly = items.every((i) => i.kind === 'song' || i.kind === 'video');
    shelves.push({
      id: `${idPrefix}-${idx}`,
      title,
      layout: preferListForSongs && songsOnly && items.length >= minSongsForList ? 'list' : 'carousel',
      items,
    });
  }
  return shelves;
}

export function mapHomeFeed(raw: { sections?: unknown[] }, idPrefix = 'home'): HomeResponse {
  return { shelves: mapCarouselShelves(raw.sections ?? [], idPrefix) };
}

export function mapExploreFeed(raw: { sections?: unknown[] }): ExploreResponse {
  const shelves: Shelf[] = [];
  const moods: Array<{ id: string; title: string; color?: string }> = [];

  for (const [idx, sec] of (raw.sections ?? []).entries()) {
    const section = sec as { header?: { title?: unknown }; title?: unknown; contents?: unknown[] };
    const title = readText(section.header?.title ?? section.title) || 'Explore';
    const contents = section.contents ?? [];

    const navTiles = contents.filter((c) => (c as { type?: string }).type === 'MusicNavigationButton');
    if (navTiles.length) {
      for (const tile of navTiles as Array<{ button_text?: unknown; endpoint?: { payload?: { browseId?: string; params?: string } }; left_stripe_color?: number }>) {
        const label = readText(tile.button_text);
        const browseId = tile.endpoint?.payload?.browseId;
        if (label && browseId) moods.push({ id: `${browseId}:${tile.endpoint?.payload?.params ?? ''}`, title: label });
      }
      continue;
    }

    const items = contents.map((c) => mapRawItem(c)).filter((i): i is MediaItem => i !== null);
    if (items.length) {
      shelves.push({
        id: `explore-${idx}`,
        title,
        layout: items.every((i) => i.kind === 'song' || i.kind === 'video') && items.length > 6 ? 'list' : 'carousel',
        items,
      });
    }
  }

  return { shelves, moods };
}

export function mapSearchResponse(query: string, raw: { contents?: unknown[] }): SearchResponse {
  let topResult: MediaItem | undefined;
  const topTracks: MediaItem[] = [];
  const grouped = new Map<ItemKind, MediaItem[]>();
  const seen = new Set<string>();

  for (const section of (raw.contents ?? []) as Array<{ type?: string; title?: unknown; subtitle?: unknown; on_tap?: { payload?: { browseId?: string; videoId?: string } }; thumbnail?: unknown; contents?: unknown[] }>) {
    if (section.type === 'MusicCardShelf') {
      const topId = section.on_tap?.payload?.browseId ?? section.on_tap?.payload?.videoId;
      const topTitle = readText(section.title);
      if (topId && topTitle) {
        topResult = {
          id: topId,
          kind: inferKind({}, topId),
          title: topTitle,
          subtitle: readText(section.subtitle) || undefined,
          artworkUrl: pickThumbnail(section.thumbnail, 544),
        };
      }
      for (const c of section.contents ?? []) {
        const mapped = mapRawItem(c);
        if (mapped && !seen.has(mapped.id)) {
          seen.add(mapped.id);
          const enriched =
            !mapped.artists?.length && topResult?.kind === 'artist'
              ? { ...mapped, artists: [{ id: topResult.id, name: topResult.title }] }
              : mapped;
          topTracks.push(enriched);
        }
      }
      continue;
    }

    for (const c of section.contents ?? []) {
      const mapped = mapRawItem(c);
      if (!mapped || seen.has(`${mapped.kind}:${mapped.id}`)) continue;
      seen.add(`${mapped.kind}:${mapped.id}`);
      const bucket = grouped.get(mapped.kind) ?? [];
      bucket.push(mapped);
      grouped.set(mapped.kind, bucket);
    }
  }

  const order: Array<{ kind: ItemKind; title: string; layout: 'list' | 'carousel' }> = [
    { kind: 'song', title: 'Songs', layout: 'list' },
    { kind: 'album', title: 'Albums', layout: 'carousel' },
    { kind: 'artist', title: 'Artists', layout: 'carousel' },
    { kind: 'video', title: 'Videos', layout: 'carousel' },
    { kind: 'playlist', title: 'Playlists', layout: 'carousel' },
  ];

  const shelves: Shelf[] = [];
  for (const spec of order) {
    const list = grouped.get(spec.kind);
    if (list?.length) {
      shelves.push({ id: `search-${spec.kind}`, title: spec.title, layout: spec.layout, items: list });
    }
  }

  return { query, topResult, topTracks, shelves };
}

export function mapArtistDetail(id: string, raw: Record<string, unknown>): ArtistDetail {
  const header = (raw.header ?? {}) as Record<string, unknown>;
  const name = readText(header.title) || 'Artist';
  const heroUrl = pickThumbnail(header.thumbnail, 1280);
  const avatarUrl = pickThumbnail(header.thumbnail, 544);
  const subscribers = readText(header.subscription_button && (header.subscription_button as { subscribers_count?: unknown }).subscribers_count) || undefined;
  const description = readText(header.description) || undefined;

  const topSongs: MediaItem[] = [];
  const shelves: Shelf[] = [];

  for (const [idx, sec] of ((raw.sections as unknown[]) ?? []).entries()) {
    const section = sec as { header?: { title?: unknown }; title?: unknown; contents?: unknown[] };
    const title = readText(section.header?.title ?? section.title) || 'Releases';
    const items = (section.contents ?? []).map((c) => mapRawItem(c)).filter((i): i is MediaItem => i !== null);
    if (!items.length) continue;

    if (idx === 0 && /songs/i.test(title) && !topSongs.length) {
      topSongs.push(...items.map((item) => ({
        ...item,
        artists: item.artists?.length ? item.artists : [{ id, name }],
      })));
      continue;
    }

    shelves.push({
      id: `artist-${idx}`,
      title,
      layout: 'carousel',
      items,
    });
  }

  return {
    id,
    name,
    ...(description && { description }),
    ...(subscribers && { subscribers }),
    ...(avatarUrl && { avatarUrl }),
    ...(heroUrl && { heroUrl }),
    topSongs,
    shelves,
  };
}

function extractStraplineArtists(strapline: unknown): ArtistRef[] {
  if (!strapline || typeof strapline !== 'object') return [];
  const obj = strapline as {
    runs?: Array<{ text?: string; endpoint?: { payload?: { browseId?: string } } }>;
    endpoint?: { payload?: { browseId?: string } };
    text?: string;
  };
  const out: ArtistRef[] = [];
  for (const run of obj.runs ?? []) {
    const name = readText(run.text);
    const id = run.endpoint?.payload?.browseId ?? '';
    if (name && (id || (!/^[•,&\s]+$/.test(name) && !(obj.runs ?? []).some((r) => r.endpoint?.payload?.browseId)))) {
      out.push({ id, name });
    }
  }
  if (!out.length) {
    const name = readText(obj.text);
    const id = obj.endpoint?.payload?.browseId ?? '';
    if (name) out.push({ id, name });
  }
  return out;
}

export function mapAlbumDetail(id: string, raw: Record<string, unknown>): AlbumDetail {
  const header = (raw.header ?? {}) as Record<string, unknown>;
  const title = readText(header.title) || 'Album';
  const subtitle = readText(header.subtitle) || undefined;
  const description = readText(header.description) || undefined;
  const year = readText(header.year) || undefined;
  const artworkUrl = pickThumbnail(header.thumbnail, 800);
  const directArtists = mapArtists(header.author ? [header.author] : header.artists);
  const artists = directArtists.length ? directArtists : extractStraplineArtists(header.strapline_text_one);
  const durationLabel = readText(header.second_subtitle) || undefined;

  const tracks = ((raw.contents as unknown[]) ?? [])
    .map((c) => mapRawItem(c))
    .filter((i): i is MediaItem => i !== null)
    .map((t) => ({
      ...t,
      artworkUrl: t.artworkUrl ?? artworkUrl,
      artists: t.artists?.length ? t.artists : artists,
      album: t.album ?? { id, title },
    }));

  return {
    id,
    title,
    ...(subtitle && { subtitle }),
    ...(description && { description }),
    ...(year && { year }),
    ...(artworkUrl && { artworkUrl }),
    artists,
    tracks,
    ...(durationLabel && { durationLabel }),
  };
}

export function mapPlaylistDetail(id: string, raw: Record<string, unknown>): PlaylistDetail {
  const header = (raw.header ?? {}) as Record<string, unknown>;
  const title = readText(header.title) || 'Playlist';
  const subtitle = readText(header.subtitle) || undefined;
  const description = readText(header.description) || undefined;
  const artworkUrl = pickThumbnail(header.thumbnail, 800);
  const author = readText(header.author && (header.author as { name?: unknown }).name ? (header.author as { name: unknown }).name : header.author) || undefined;

  const tracks = ((raw.contents as unknown[]) ?? [])
    .map((c) => mapRawItem(c))
    .filter((i): i is MediaItem => i !== null);

  return {
    id,
    title,
    ...(subtitle && { subtitle }),
    ...(description && { description }),
    ...(artworkUrl && { artworkUrl }),
    ...(author && { author }),
    tracks,
  };
}

/**
 * Extracts YouTube's "Most replayed" intensity peak from an InnerTube `/next`
 * payload when heatMarkers / macroMarkersListEntity markers are present.
 */
export function extractHeatmapBestPart(rawNext: unknown): AutoBestPart | null {
  interface RawHeatMarker {
    timeRangeStartMillis?: number | string;
    markerDurationMillis?: number | string;
    heatMarkerIntensityScoreNormalized?: number;
    intensityScoreNormalized?: number;
  }

  const markers: RawHeatMarker[] = [];
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.heatMarkerRenderer && typeof obj.heatMarkerRenderer === 'object') {
      markers.push(obj.heatMarkerRenderer as RawHeatMarker);
      return;
    }
    if (typeof obj.heatMarkerIntensityScoreNormalized === 'number' || typeof obj.intensityScoreNormalized === 'number') {
      if (obj.timeRangeStartMillis !== undefined) markers.push(obj as unknown as RawHeatMarker);
    }
    for (const val of Object.values(obj)) visit(val);
  };
  visit(rawNext);

  if (!markers.length) return null;

  let best: { startMs: number; endMs?: number; score: number } | null = null;
  for (const m of markers) {
    const startMs = Number(m.timeRangeStartMillis ?? 0);
    const durMs = Number(m.markerDurationMillis ?? 0);
    const score = Number(m.heatMarkerIntensityScoreNormalized ?? m.intensityScoreNormalized ?? 0);
    if (!Number.isFinite(startMs) || !Number.isFinite(score) || score <= 0.25) continue;
    // Skip opening 0:00-0:08 intro spikes when meaningful mid-song peaks exist
    const adjusted = startMs < 8000 ? score * 0.7 : score;
    if (!best || adjusted > best.score) {
      best = {
        startMs,
        ...(durMs > 1000 && { endMs: startMs + durMs }),
        score: adjusted,
      };
    }
  }

  if (!best) return null;
  return {
    startMs: best.startMs,
    ...(best.endMs !== undefined && { endMs: best.endMs }),
    source: 'heatmap',
    confidence: Math.min(1, best.score),
  };
}
