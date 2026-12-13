import { Innertube, Platform, type Types, UniversalCache } from 'youtubei.js';
import { getValidGoogleAccessToken, revokeStoredGoogleToken } from './googleOAuth.js';
import { fetchHomePage } from './homeDiscovery.js';
import { detectLyricsChorusBestPart, lookupLyrics } from './lyricsService.js';
import {
  extractHeatmapBestPart,
  mapAlbumDetail,
  mapArtistDetail,
  mapCarouselShelves,
  mapExploreFeed,
  mapPlaylistDetail,
  mapRawItem,
  mapSearchResponse,
  upgradeArtworkUrl,
} from './innertubeMappers.js';
import type {
  AlbumDetail,
  ArtistDetail,
  AuthState,
  AutoBestPart,
  ExploreResponse,
  HomeResponse,
  LyricsResult,
  MediaItem,
  PlaylistDetail,
  ResolvedStream,
  SearchResponse,
  TasteSeed,
} from './types.js';
import {
  AuthValidationError,
  buildSapisidAuthHeader,
  clearLocalCookie,
  getActiveCookie,
  getAuthMode,
  getAuthState,
  saveLocalCookie,
  updateStoredProfile,
} from './ytAuth.js';
import { fetchGoogleLikedTracks, fetchGooglePlaylistDetail, fetchGooglePlaylists } from './youtubeDataApi.js';

export type PoTokenProvider = (binding: string) => Promise<string | undefined>;

export interface CoreHooks {
  /** Custom Chromium/desktop fetch override to preserve TLS & header size limits. */
  fetch?: typeof globalThis.fetch;
  /** Optional WebPO BotGuard token minter provided by Electron's youtube.com sandbox. */
  poTokenProvider?: PoTokenProvider;
}

let customHooks: CoreHooks = {};
let evalInstalled = false;
let anonInstance: Promise<Innertube> | null = null;
let signedInstance: Promise<Innertube> | null = null;

export function configureCoreHooks(hooks: CoreHooks): void {
  customHooks = hooks;
  anonInstance = null;
  signedInstance = null;
}

function ensureEvalShim(): void {
  if (evalInstalled) return;
  evalInstalled = true;
  Platform.shim.eval = async (data: Types.BuildScriptResult, env: Record<string, Types.VMPrimative>) => {
    const props: string[] = [];
    if (env.n) props.push(`n: exportedVars.nFunction(${JSON.stringify(env.n)})`);
    if (env.sig) props.push(`sig: exportedVars.sigFunction(${JSON.stringify(env.sig)})`);
    return new Function(`${data.output}\nreturn { ${props.join(', ')} }`)();
  };
}

function upstreamFetch(): typeof globalThis.fetch {
  return customHooks.fetch ?? globalThis.fetch;
}

function createSignedFetch(cookie: string): typeof globalThis.fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const req = input instanceof Request ? input : null;
    const headers = new Headers(init?.headers ?? req?.headers);

    if (/\.youtube\.com$/i.test(new URL(url).hostname)) {
      const origin = new URL(url).hostname === 'music.youtube.com' ? 'https://music.youtube.com' : 'https://www.youtube.com';
      headers.set('Cookie', cookie);
      const auth = buildSapisidAuthHeader(cookie, origin);
      if (auth) headers.set('Authorization', auth);
      headers.set('X-Origin', origin);
      headers.set('Origin', origin);
      headers.set('Referer', `${origin}/`);
      if (!headers.has('X-Goog-AuthUser')) headers.set('X-Goog-AuthUser', '0');
    }

    return upstreamFetch()(url, {
      method: init?.method ?? req?.method ?? 'GET',
      headers,
      body: init?.body ?? (req && req.method !== 'GET' && req.method !== 'HEAD' ? await req.arrayBuffer() : undefined),
    });
  };
}

function getAnonClient(): Promise<Innertube> {
  ensureEvalShim();
  anonInstance ??= Innertube.create({
    retrieve_player: true,
    fetch: upstreamFetch(),
    cache: new UniversalCache(false),
  }).catch((err: unknown) => {
    anonInstance = null;
    throw err;
  });
  return anonInstance;
}

async function getActiveClient(): Promise<{ yt: Innertube; signed: boolean }> {
  ensureEvalShim();
  const cookie = getActiveCookie();
  if (!cookie) {
    return { yt: await getAnonClient(), signed: false };
  }
  signedInstance ??= Innertube.create({
    retrieve_player: true,
    fetch: createSignedFetch(cookie),
    cache: new UniversalCache(false),
  })
    .then((yt) => {
      yt.session.logged_in = true;
      return yt;
    })
    .catch((err: unknown) => {
      signedInstance = null;
      throw err;
    });
  return { yt: await signedInstance, signed: true };
}

export function resetAuthClients(): void {
  signedInstance = null;
}

export async function connectCookieAndSyncProfile(rawCookie: string): Promise<AuthState> {
  const initial = saveLocalCookie(rawCookie);
  resetAuthClients();
  try {
    const { yt } = await getActiveClient();
    const res = await yt.actions.execute('/account/account_menu', { client: 'YTMUSIC' });
    const raw = JSON.stringify(res.data ?? {});
    const nameMatch = raw.match(/"accountName":\{"runs":\[\{"text":"([^"]+)"/);
    const handleMatch = raw.match(/"channelHandle":\{"runs":\[\{"text":"([^"]+)"/);
    const thumbMatch = raw.match(/"accountPhoto":\{"thumbnails":\[\{"url":"([^"]+)"/);
    if (nameMatch?.[1] || handleMatch?.[1] || thumbMatch?.[1]) {
      updateStoredProfile({
        ...(nameMatch?.[1] && { name: nameMatch[1] }),
        ...(handleMatch?.[1] && { handle: handleMatch[1] }),
        ...(thumbMatch?.[1] && { avatarUrl: upgradeArtworkUrl(thumbMatch[1], 128) }),
      });
    }
  } catch (err) {
    const status =
      typeof err === 'object' && err !== null && 'status_code' in err
        ? Number((err as { status_code?: unknown }).status_code)
        : undefined;
    const msg = err instanceof Error ? err.message : String(err);
    if (status === 401 || status === 403 || /\b(401|403|UNAUTHENTICATED)\b/i.test(msg)) {
      disconnectAuth();
      throw Object.assign(
        new Error('YouTube session expired or signed out. Refresh music.youtube.com in your browser and copy again.'),
        { name: 'AuthValidationError' },
      );
    }
    // Keep session valid even if profile decoration call fails transiently.
  }
  return getAuthState() ?? initial;
}

export async function disconnectAuth(): Promise<AuthState> {
  if (getAuthMode() === 'google') {
    await revokeStoredGoogleToken(upstreamFetch());
  }
  resetAuthClients();
  return clearLocalCookie();
}

export async function fetchHome(options: {
  mood?: string;
  cursor?: number;
  seeds?: TasteSeed[];
  hour?: number;
  sessionKey?: string;
} = {}): Promise<HomeResponse> {
  const { yt } = await getActiveClient();
  return fetchHomePage(yt, options);
}

const moodArtworkCache = new Map<string, { url?: string; at: number }>();
const MOOD_ART_TTL_MS = 30 * 60_000;
const HIDDEN_EXPLORE_MOOD_RE = /\b(hanukkah|chanukah|christmas|kwanzaa|holiday|ramadan|diwali|seasonal)\b/i;

export type ExploreRegion = 'worldwide' | 'india' | 'usa';

const REGION_EXPLORE_QUERIES: Record<ExploreRegion, { label: string; query: string }> = {
  worldwide: { label: 'New & Trending Worldwide', query: 'Top English Pop hits Global' },
  india: { label: 'New & Trending in India', query: 'Top Hindi English Indie hits India' },
  usa: { label: 'New & Trending in USA', query: 'US Top 50 Billboard Hot 100 hits' },
};

export async function fetchExplore(region: ExploreRegion = 'worldwide'): Promise<ExploreResponse> {
  const { yt, signed } = await getActiveClient();
  const regionSpec = REGION_EXPLORE_QUERIES[region] ?? REGION_EXPLORE_QUERIES.worldwide;
  const [raw, regionalSearch] = await Promise.all([
    yt.music.getExplore(),
    yt.music.search(regionSpec.query).catch(() => null),
  ]);
  const mapped = mapExploreFeed(raw as unknown as { sections?: unknown[] });
  const visibleMoods = mapped.moods.filter((m) => !HIDDEN_EXPLORE_MOOD_RE.test(m.title)).slice(0, 20);
  const regionalShelves = regionalSearch
    ? mapSearchResponse(regionSpec.query, regionalSearch as unknown as { contents?: unknown[] }).shelves
        .filter((s) => s.items.length > 0)
        .slice(0, 2)
        .map((s, i) => ({
          ...s,
          id: `explore-${region}-${i}`,
          title: i === 0 ? regionSpec.label : s.title,
        }))
    : [];

  const enrichedMoods = await Promise.all(
    visibleMoods.map(async (mood) => {
      const cacheKey = `${signed ? 'signed' : 'guest'}:${mood.id}`;
      const cached = moodArtworkCache.get(cacheKey);
      if (cached && Date.now() - cached.at < MOOD_ART_TTL_MS) {
        return cached.url ? { ...mood, artworkUrl: cached.url } : mood;
      }

      const [browseId, params] = mood.id.split(':');
      if (!browseId) return mood;

      try {
        const res = await Promise.race([
          yt.actions.execute('/browse', {
            browseId,
            ...(params && { params }),
            client: 'YTMUSIC',
            parse: true,
          }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
        ]);
        const parsed = res as {
          contents_memo?: Map<string, unknown[]>;
          sections?: unknown[];
        } | null;
        const memoShelves = parsed?.contents_memo?.get?.('MusicCarouselShelf');
        const sections = memoShelves?.length ? memoShelves : (parsed?.sections ?? []);
        let artUrl: string | undefined;
        if (Array.isArray(sections) && sections.length) {
          const shelves = mapCarouselShelves(sections, `mood-${mood.title}`);
          for (const s of shelves) {
            const found = s.items.find((i) => i.artworkUrl);
            if (found?.artworkUrl) {
              artUrl = found.artworkUrl;
              break;
            }
          }
        }
        if (parsed !== null) {
          moodArtworkCache.set(cacheKey, { url: artUrl, at: Date.now() });
        }
        return artUrl ? { ...mood, artworkUrl: artUrl } : mood;
      } catch {
        return mood;
      }
    }),
  );

  return { shelves: regionalShelves.length ? regionalShelves : mapped.shelves, moods: enrichedMoods };
}

export async function fetchSearch(query: string): Promise<SearchResponse> {
  const { yt } = await getActiveClient();
  const raw = await yt.music.search(query);
  return mapSearchResponse(query, raw as unknown as { contents?: unknown[] });
}

export async function fetchSearchSuggestions(query: string): Promise<string[]> {
  if (!query.trim()) return [];
  const { yt } = await getActiveClient();
  const groups = (await yt.music.getSearchSuggestions(query)) as Array<{ contents?: Array<{ suggestion?: { text?: string }; title?: { text?: string } }> }>;
  const suggestions: string[] = [];
  for (const g of groups ?? []) {
    for (const item of g.contents ?? []) {
      const txt = item.suggestion?.text ?? item.title?.text;
      if (txt && !suggestions.includes(txt)) suggestions.push(txt);
    }
  }
  return suggestions.slice(0, 8);
}

export async function fetchArtist(id: string): Promise<ArtistDetail> {
  const { yt } = await getActiveClient();
  const raw = await yt.music.getArtist(id);
  return mapArtistDetail(id, raw as unknown as Record<string, unknown>);
}

export async function fetchAlbum(id: string): Promise<AlbumDetail> {
  const { yt } = await getActiveClient();
  const raw = await yt.music.getAlbum(id);
  return mapAlbumDetail(id, raw as unknown as Record<string, unknown>);
}

export async function fetchPlaylist(id: string): Promise<PlaylistDetail> {
  if (getAuthMode() === 'google' && !id.startsWith('RD')) {
    try {
      const accessToken = await getValidGoogleAccessToken(upstreamFetch());
      const detail = await fetchGooglePlaylistDetail(accessToken, id, upstreamFetch());
      if (detail) return detail;
    } catch (err) {
      if (err instanceof AuthValidationError) {
        // Fall through for public catalog playlists if local token expired.
      }
    }
  }
  const { yt } = await getActiveClient();
  const raw = await yt.music.getPlaylist(id);
  return mapPlaylistDetail(id, raw as unknown as Record<string, unknown>);
}

export async function fetchUpNext(videoId: string): Promise<MediaItem[]> {
  const { yt } = await getActiveClient();
  const raw = (await yt.music.getUpNext(videoId)) as { contents?: unknown[] };
  return (raw.contents ?? [])
    .map((c) => mapRawItem(c))
    .filter((i): i is MediaItem => i !== null && i.id !== videoId);
}

export async function fetchLibrarySection(section: 'liked' | 'history' | 'playlists'): Promise<MediaItem[]> {
  const mode = getAuthMode();
  if (mode === 'google') {
    if (section === 'history') return [];
    const accessToken = await getValidGoogleAccessToken(upstreamFetch());
    return section === 'liked'
      ? fetchGoogleLikedTracks(accessToken, upstreamFetch())
      : fetchGooglePlaylists(accessToken, upstreamFetch());
  }

  const { yt, signed } = await getActiveClient();
  if (!signed) return [];
  const browseMap = {
    liked: 'FEmusic_liked_videos',
    history: 'FEmusic_history',
    playlists: 'FEmusic_liked_playlists',
  } as const;

  const res = await yt.actions.execute('/browse', {
    client: 'YTMUSIC',
    browseId: browseMap[section],
    parse: true,
  });

  const collected: MediaItem[] = [];
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.type === 'MusicResponsiveListItem' || obj.type === 'MusicTwoRowItem') {
      const mapped = mapRawItem(obj);
      if (mapped) collected.push(mapped);
    }
    for (const v of Object.values(obj)) visit(v);
  };
  visit(res);
  return collected;
}

export async function setTrackLiked(videoId: string, liked: boolean): Promise<void> {
  if (getAuthMode() === 'google') {
    throw new AuthValidationError('Google sign-in uses read-only access for playlists and liked songs.');
  }
  const { yt, signed } = await getActiveClient();
  if (!signed) throw new Error('Connect a YouTube Music session cookie to sync likes remotely');
  await yt.actions.execute(liked ? '/like/like' : '/like/removelike', {
    client: 'YTMUSIC',
    target: { videoId },
  });
}

export async function fetchLyrics(params: {
  videoId: string;
  title: string;
  artist: string;
  durationSec?: number;
}): Promise<LyricsResult> {
  return lookupLyrics(params, async () => {
    const { yt } = await getActiveClient();
    const raw = (await yt.music.getLyrics(params.videoId).catch(() => null)) as { description?: { text?: string } } | null;
    return raw?.description?.text ?? null;
  });
}

export async function fetchAutoBestPart(params: {
  videoId: string;
  title: string;
  artist: string;
  durationSec?: number;
}): Promise<AutoBestPart | null> {
  try {
    const { yt } = await getActiveClient();
    const nextRes = await yt.actions.execute('/next', { videoId: params.videoId, client: 'WEB' }).catch(() => null);
    if (nextRes?.data) {
      const heatmap = extractHeatmapBestPart(nextRes.data);
      if (heatmap) return heatmap;
    }
  } catch {
    // Non-fatal; fall back to lyrics chorus detection below.
  }

  if (params.title) {
    const lyrics = await fetchLyrics(params).catch(() => null);
    if (lyrics?.lines?.length) {
      return detectLyricsChorusBestPart(lyrics.lines, params.durationSec);
    }
  }
  return null;
}

interface RawAdaptiveFormat {
  itag?: number;
  url?: string;
  signatureCipher?: string;
  cipher?: string;
  mimeType?: string;
  bitrate?: number;
  height?: number;
}

async function resolveFormatUrl(yt: Innertube, fmt: RawAdaptiveFormat, poToken?: string): Promise<string | undefined> {
  let finalUrl: string | undefined;
  if (yt.session.player) {
    finalUrl = await yt.session.player.decipher(fmt.url, fmt.signatureCipher, fmt.cipher);
  } else {
    finalUrl = fmt.url;
  }
  if (!finalUrl) return undefined;
  if (poToken && !finalUrl.includes('pot=')) {
    const parsed = new URL(finalUrl);
    if (!parsed.searchParams.has('pot')) parsed.searchParams.set('pot', poToken);
    finalUrl = parsed.toString();
  }
  return finalUrl;
}

export class StreamResolutionError extends Error {
  constructor(
    message: string,
    public readonly code: 'bot_gate' | 'age_gate' | 'unavailable',
  ) {
    super(message);
  }
}

export async function resolveTrackStream(videoId: string, includeVideo: boolean): Promise<ResolvedStream> {
  const { yt, signed } = await getActiveClient();
  const clients: Array<'YTMUSIC' | 'WEB' | 'VISIONOS' | 'ANDROID_VR'> = signed
    ? ['YTMUSIC', 'WEB', 'VISIONOS', 'ANDROID_VR']
    : ['VISIONOS', 'ANDROID_VR', 'YTMUSIC', 'WEB'];

  const vd = yt.session.context.client.visitorData;
  const poToken = customHooks.poTokenProvider && vd ? await customHooks.poTokenProvider(decodeURIComponent(vd)).catch(() => undefined) : undefined;

  let lastReason = 'No playable stream returned';
  let sawBotGate = false;
  let sawAgeGate = false;

  for (const client of clients) {
    try {
      const needsWebPo = client === 'YTMUSIC' || client === 'WEB';
      const resp = await yt.actions.execute('/player', {
        videoId,
        client,
        contentCheckOk: true,
        racyCheckOk: true,
        ...(poToken && needsWebPo && { serviceIntegrityDimensions: { poToken } }),
        playbackContext: {
          contentPlaybackContext: {
            signatureTimestamp: yt.session.player?.signature_timestamp,
          },
        },
      });

      const data = resp.data as {
        playabilityStatus?: { status?: string; reason?: string };
        videoDetails?: { title?: string; author?: string; lengthSeconds?: string };
        streamingData?: { adaptiveFormats?: RawAdaptiveFormat[] };
      };
      const status = data.playabilityStatus?.status;
      const reason = data.playabilityStatus?.reason ?? status ?? 'Unavailable';
      const formats = data.streamingData?.adaptiveFormats ?? [];

      if (status !== 'OK' || !formats.length) {
        lastReason = reason;
        if (/not a bot/i.test(reason)) sawBotGate = true;
        if (/age|confirm your age/i.test(reason)) sawAgeGate = true;
        continue;
      }

      const audioCandidates = formats
        .filter((f) => f.mimeType?.startsWith('audio/') && (f.url || f.signatureCipher || f.cipher))
        .sort((a, b) => {
          const aOpus = a.mimeType?.includes('opus') ? 1 : 0;
          const bOpus = b.mimeType?.includes('opus') ? 1 : 0;
          if (aOpus !== bOpus) return bOpus - aOpus;
          return (b.bitrate ?? 0) - (a.bitrate ?? 0);
        });

      const pickedAudio = audioCandidates[0];
      const audioUrl = pickedAudio
        ? await resolveFormatUrl(yt, pickedAudio, needsWebPo ? poToken : undefined)
        : undefined;
      if (!audioUrl) continue;

      let videoUrl: string | undefined;
      let videoMime: string | undefined;
      let videoHeight: number | undefined;
      let videoQualities: Array<{ height: number; url: string; mime?: string }> | undefined;
      if (includeVideo) {
        const videoCandidates = formats
          .filter((f) => f.mimeType?.startsWith('video/') && (f.height ?? 0) <= 1080 && (f.url || f.signatureCipher || f.cipher))
          .sort((a, b) => {
            const ah = a.height ?? 0;
            const bh = b.height ?? 0;
            if (ah !== bh) return bh - ah;
            const aAvc = a.mimeType?.includes('avc1') ? 1 : 0;
            const bAvc = b.mimeType?.includes('avc1') ? 1 : 0;
            return bAvc - aAvc;
          });
        const uniqueByHeight = new Map<number, RawAdaptiveFormat>();
        for (const candidate of videoCandidates) {
          const h = candidate.height ?? 0;
          if (h > 0 && !uniqueByHeight.has(h)) {
            uniqueByHeight.set(h, candidate);
          }
        }
        const resolvedQualities = await Promise.all(
          Array.from(uniqueByHeight.entries()).map(async ([height, candidate]) => {
            const url = await resolveFormatUrl(yt, candidate, needsWebPo ? poToken : undefined);
            return url
              ? { height, url: `/proxy/stream?url=${encodeURIComponent(url)}`, mime: candidate.mimeType }
              : null;
          })
        );
        const validQualities = resolvedQualities.filter(
          (q): q is { height: number; url: string; mime: string | undefined } => q !== null
        );
        if (validQualities.length) {
          videoQualities = validQualities;
          const primary = validQualities[0]!;
          videoUrl = primary.url;
          videoMime = primary.mime;
          videoHeight = primary.height;
        }
      }

      return {
        videoId,
        title: data.videoDetails?.title,
        artist: data.videoDetails?.author,
        durationSec: data.videoDetails?.lengthSeconds ? Number(data.videoDetails.lengthSeconds) : undefined,
        client,
        audioUrl: `/proxy/stream?url=${encodeURIComponent(audioUrl)}`,
        audioMime: pickedAudio.mimeType ?? 'audio/webm',
        audioBitrate: pickedAudio.bitrate,
        ...(videoUrl && {
          videoUrl,
          videoMime,
          videoHeight,
          videoQualities,
        }),
      };
    } catch (err) {
      lastReason = err instanceof Error ? err.message : String(err);
    }
  }

  if (sawAgeGate && !signed) {
    throw new StreamResolutionError('This track is age-restricted and requires a browser session cookie.', 'age_gate');
  }
  if (sawBotGate) {
    throw new StreamResolutionError('YouTube asked for verification on this IP.', 'bot_gate');
  }
  throw new StreamResolutionError(lastReason, 'unavailable');
}
