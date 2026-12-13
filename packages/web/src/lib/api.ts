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
  UpdateState,
} from '@/types';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data as { error?: string; code?: string };
    throw new ApiError(err.error ?? `Request failed (${res.status})`, res.status, err.code);
  }
  return data as T;
}

async function postJson<T>(url: string, body: unknown, method: 'POST' | 'DELETE' = 'POST'): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: method === 'DELETE' ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data as { error?: string; code?: string };
    throw new ApiError(err.error ?? `Request failed (${res.status})`, res.status, err.code);
  }
  return data as T;
}

export const api = {
  home: (
    params?: { mood?: string; cursor?: number; seeds?: TasteSeed[]; hour?: number; session?: string },
    signal?: AbortSignal,
  ) => {
    const u = new URL('/api/music/home', window.location.origin);
    if (params?.mood && params.mood !== 'all') u.searchParams.set('mood', params.mood);
    if (params?.cursor) u.searchParams.set('cursor', String(params.cursor));
    if (params?.seeds?.length) u.searchParams.set('seeds', JSON.stringify(params.seeds));
    if (params?.hour !== undefined) u.searchParams.set('hour', String(params.hour));
    if (params?.session) u.searchParams.set('session', params.session);
    return getJson<HomeResponse>(u.pathname + u.search, signal);
  },
  explore: (region: 'worldwide' | 'india' | 'usa' = 'worldwide', signal?: AbortSignal) =>
    getJson<ExploreResponse>(`/api/music/explore?region=${encodeURIComponent(region)}`, signal),
  search: (q: string, signal?: AbortSignal) =>
    getJson<SearchResponse>(`/api/music/search?q=${encodeURIComponent(q)}`, signal),
  suggest: (q: string, signal?: AbortSignal) =>
    getJson<{ suggestions: string[] }>(`/api/music/suggest?q=${encodeURIComponent(q)}`, signal),
  artist: (id: string, signal?: AbortSignal) =>
    getJson<ArtistDetail>(`/api/music/artist/${encodeURIComponent(id)}`, signal),
  album: (id: string, signal?: AbortSignal) =>
    getJson<AlbumDetail>(`/api/music/album/${encodeURIComponent(id)}`, signal),
  playlist: (id: string, signal?: AbortSignal) =>
    getJson<PlaylistDetail>(`/api/music/playlist/${encodeURIComponent(id)}`, signal),
  upNext: (videoId: string, signal?: AbortSignal) =>
    getJson<{ items: MediaItem[] }>(`/api/music/upnext/${encodeURIComponent(videoId)}`, signal),
  library: (section: 'liked' | 'history' | 'playlists', signal?: AbortSignal) =>
    getJson<{ items: MediaItem[] }>(`/api/music/library?section=${section}`, signal),
  setLiked: (videoId: string, liked: boolean) =>
    postJson<{ ok: boolean }>('/api/music/like', { videoId, liked }),
  lyrics: (params: { videoId: string; title: string; artist: string; durationSec?: number }, signal?: AbortSignal) => {
    const u = new URL('/api/music/lyrics', window.location.origin);
    u.searchParams.set('videoId', params.videoId);
    u.searchParams.set('title', params.title);
    u.searchParams.set('artist', params.artist);
    if (params.durationSec) u.searchParams.set('duration', String(params.durationSec));
    return getJson<LyricsResult>(u.pathname + u.search, signal);
  },
  autoBestPart: (params: { videoId: string; title: string; artist: string; durationSec?: number }, signal?: AbortSignal) => {
    const u = new URL('/api/music/best-part', window.location.origin);
    u.searchParams.set('videoId', params.videoId);
    u.searchParams.set('title', params.title);
    u.searchParams.set('artist', params.artist);
    if (params.durationSec) u.searchParams.set('duration', String(params.durationSec));
    return getJson<{ bestPart: AutoBestPart | null }>(u.pathname + u.search, signal);
  },
  stream: (videoId: string, includeVideo: boolean, signal?: AbortSignal) =>
    getJson<ResolvedStream>(
      `/api/music/stream?videoId=${encodeURIComponent(videoId)}&video=${includeVideo ? '1' : '0'}`,
      signal,
    ),
  authStatus: (signal?: AbortSignal) => getJson<AuthState>('/api/auth/status', signal),
  startGoogleAuth: () => postJson<{ authUrl: string; state: string }>('/api/auth/google/start', {}),
  pollGoogleAuth: (state: string, signal?: AbortSignal) =>
    getJson<{ status: 'pending' | 'complete' | 'error' | 'expired'; error?: string; auth?: AuthState }>(
      `/api/auth/google/poll?state=${encodeURIComponent(state)}`,
      signal,
    ),
  cancelGoogleAuth: (state: string) => postJson<{ ok: boolean }>('/api/auth/google/cancel', { state }),
  saveCookie: (cookie: string) => postJson<AuthState>('/api/auth/cookie', { cookie }),
  signOut: () => postJson<AuthState>('/api/auth/session', {}, 'DELETE'),
  updatesStatus: (signal?: AbortSignal) => getJson<UpdateState>('/api/updates/status', signal),
  checkForUpdates: () => postJson<UpdateState>('/api/updates/check', {}),
  downloadUpdate: () => postJson<UpdateState>('/api/updates/download', {}),
  cancelUpdateDownload: () => postJson<UpdateState>('/api/updates/cancel', {}),
  installUpdate: () => postJson<{ ok: boolean; error?: string }>('/api/updates/install', {}),
  moveToApplications: () => postJson<{ moved: boolean }>('/api/updates/move-to-applications', {}),
};

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRemaining(current: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '0:00';
  const rem = Math.max(0, Math.floor(duration - current));
  return `-${formatTime(rem)}`;
}

export function itemArtistText(item: Pick<MediaItem, 'artists' | 'subtitle'>): string {
  if (item.artists?.length) return item.artists.map((a) => a.name).join(', ');
  return item.subtitle ?? '';
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.vibeDesktop?.isMacApp ?? window.cadenceDesktop?.isMacApp);
}
