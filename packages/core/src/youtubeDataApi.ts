import { upgradeArtworkUrl } from './innertubeMappers.js';
import type { MediaItem, PlaylistDetail } from './types.js';
import { AuthValidationError, clearLocalCookie } from './ytAuth.js';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

interface RawThumbnails {
  maxres?: { url?: string };
  standard?: { url?: string };
  high?: { url?: string };
  medium?: { url?: string };
  default?: { url?: string };
}

interface RawPlaylistResource {
  id?: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: RawThumbnails;
  };
  contentDetails?: {
    itemCount?: number;
  };
}

interface RawVideoResource {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    channelId?: string;
    thumbnails?: RawThumbnails;
  };
  contentDetails?: {
    duration?: string;
  };
}

interface RawPlaylistItemResource {
  snippet?: {
    title?: string;
    videoOwnerChannelTitle?: string;
    videoOwnerChannelId?: string;
    channelTitle?: string;
    channelId?: string;
    thumbnails?: RawThumbnails;
  };
  contentDetails?: {
    videoId?: string;
  };
}

export function parseIsoDurationSec(iso?: string): number | undefined {
  if (!iso) return undefined;
  const match = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return undefined;
  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);
  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  return total > 0 ? total : undefined;
}

export function cleanArtistName(name?: string): string {
  return (name ?? '').replace(/\s*-\s*Topic$/i, '').trim();
}

export function pickBestThumbnail(thumbnails?: RawThumbnails, size = 544): string | undefined {
  const raw =
    thumbnails?.maxres?.url ??
    thumbnails?.standard?.url ??
    thumbnails?.high?.url ??
    thumbnails?.medium?.url ??
    thumbnails?.default?.url;
  return raw ? upgradeArtworkUrl(raw, size) : undefined;
}

async function fetchDataApiJson<T>(
  path: string,
  params: Record<string, string>,
  accessToken: string,
  fetcher: typeof globalThis.fetch,
): Promise<T> {
  const url = new URL(`${YT_API_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const res = await fetcher(url.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: { code?: number; message?: string };
  };
  if (!res.ok) {
    if (res.status === 401) {
      clearLocalCookie();
      throw new AuthValidationError('Google session expired. Click Sign in to reconnect.');
    }
    throw new Error(data.error?.message || `YouTube API request failed (${res.status})`);
  }
  return data;
}

export async function fetchGooglePlaylists(
  accessToken: string,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): Promise<MediaItem[]> {
  const items: MediaItem[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 2; page++) {
    const resp = await fetchDataApiJson<{ items?: RawPlaylistResource[]; nextPageToken?: string }>(
      '/playlists',
      {
        part: 'snippet,contentDetails',
        mine: 'true',
        maxResults: '50',
        ...(pageToken ? { pageToken } : {}),
      },
      accessToken,
      fetcher,
    );

    for (const pl of resp.items ?? []) {
      const id = pl.id?.trim();
      const title = pl.snippet?.title?.trim();
      if (!id || !title) continue;
      const count = pl.contentDetails?.itemCount;
      const countLabel =
        typeof count === 'number' ? `${count} ${count === 1 ? 'song' : 'songs'} · YouTube` : 'YouTube playlist';
      items.push({
        id,
        kind: 'playlist',
        title,
        subtitle: countLabel,
        artworkUrl: pickBestThumbnail(pl.snippet?.thumbnails),
      });
    }

    if (!resp.nextPageToken) break;
    pageToken = resp.nextPageToken;
  }

  return items;
}

function mapVideoResource(v: RawVideoResource): MediaItem | null {
  const id = v.id?.trim();
  const title = v.snippet?.title?.trim();
  if (!id || !title || title === 'Deleted video' || title === 'Private video') return null;
  const artistName = cleanArtistName(v.snippet?.channelTitle);
  const channelId = v.snippet?.channelId?.trim();
  return {
    id,
    kind: 'song',
    title,
    subtitle: artistName || undefined,
    artists: artistName ? [{ id: channelId ?? '', name: artistName }] : undefined,
    artworkUrl: pickBestThumbnail(v.snippet?.thumbnails),
    durationSec: parseIsoDurationSec(v.contentDetails?.duration),
  };
}

export async function fetchGoogleLikedTracks(
  accessToken: string,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): Promise<MediaItem[]> {
  const tracks: MediaItem[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 3; page++) {
    const resp = await fetchDataApiJson<{ items?: RawVideoResource[]; nextPageToken?: string }>(
      '/videos',
      {
        part: 'snippet,contentDetails',
        myRating: 'like',
        maxResults: '50',
        ...(pageToken ? { pageToken } : {}),
      },
      accessToken,
      fetcher,
    );

    for (const v of resp.items ?? []) {
      const mapped = mapVideoResource(v);
      if (mapped) tracks.push(mapped);
    }

    if (!resp.nextPageToken) break;
    pageToken = resp.nextPageToken;
  }

  return tracks;
}

export async function fetchGooglePlaylistDetail(
  accessToken: string,
  playlistId: string,
  fetcher: typeof globalThis.fetch = globalThis.fetch,
): Promise<PlaylistDetail | null> {
  const cleanId = playlistId.startsWith('VL') ? playlistId.slice(2) : playlistId;
  if (!cleanId) return null;

  const metaResp = await fetchDataApiJson<{ items?: RawPlaylistResource[] }>(
    '/playlists',
    { part: 'snippet,contentDetails', id: cleanId },
    accessToken,
    fetcher,
  ).catch(() => null);

  const meta = metaResp?.items?.[0];
  if (!meta) return null;

  const rawEntries: RawPlaylistItemResource[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < 3; page++) {
    const resp = await fetchDataApiJson<{ items?: RawPlaylistItemResource[]; nextPageToken?: string }>(
      '/playlistItems',
      {
        part: 'snippet,contentDetails',
        playlistId: cleanId,
        maxResults: '50',
        ...(pageToken ? { pageToken } : {}),
      },
      accessToken,
      fetcher,
    );
    rawEntries.push(...(resp.items ?? []));
    if (!resp.nextPageToken) break;
    pageToken = resp.nextPageToken;
  }

  const validEntries = rawEntries.filter((entry) => {
    const vid = entry.contentDetails?.videoId?.trim();
    const title = entry.snippet?.title?.trim();
    return Boolean(vid && title && title !== 'Deleted video' && title !== 'Private video');
  });

  const videoDetailsMap = new Map<string, RawVideoResource>();
  const uniqueIds = Array.from(new Set(validEntries.map((e) => e.contentDetails!.videoId!.trim())));
  for (let i = 0; i < uniqueIds.length; i += 50) {
    const batch = uniqueIds.slice(i, i + 50);
    const details = await fetchDataApiJson<{ items?: RawVideoResource[] }>(
      '/videos',
      { part: 'snippet,contentDetails', id: batch.join(',') },
      accessToken,
      fetcher,
    ).catch(() => null);
    for (const v of details?.items ?? []) {
      if (v.id) videoDetailsMap.set(v.id, v);
    }
  }

  const tracks: MediaItem[] = [];
  for (const entry of validEntries) {
    const vid = entry.contentDetails!.videoId!.trim();
    const detail = videoDetailsMap.get(vid);
    if (detail) {
      const mapped = mapVideoResource(detail);
      if (mapped) {
        tracks.push(mapped);
        continue;
      }
    }
    const artistName = cleanArtistName(entry.snippet?.videoOwnerChannelTitle ?? entry.snippet?.channelTitle);
    const channelId = entry.snippet?.videoOwnerChannelId ?? entry.snippet?.channelId ?? '';
    tracks.push({
      id: vid,
      kind: 'song',
      title: entry.snippet!.title!.trim(),
      subtitle: artistName || undefined,
      artists: artistName ? [{ id: channelId, name: artistName }] : undefined,
      artworkUrl: pickBestThumbnail(entry.snippet?.thumbnails),
    });
  }

  const count = meta.contentDetails?.itemCount ?? tracks.length;
  const author = cleanArtistName(meta.snippet?.channelTitle);
  return {
    id: cleanId,
    title: meta.snippet?.title?.trim() || 'Playlist',
    subtitle: `${count} ${count === 1 ? 'song' : 'songs'}${author ? ` · ${author}` : ''}`,
    description: meta.snippet?.description?.trim() || undefined,
    artworkUrl: pickBestThumbnail(meta.snippet?.thumbnails),
    author: author || undefined,
    tracks,
  };
}
