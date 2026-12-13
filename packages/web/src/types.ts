export type ItemKind = 'song' | 'video' | 'album' | 'playlist' | 'artist';

export interface ArtistRef {
  id: string;
  name: string;
}

export interface AlbumRef {
  id: string;
  title: string;
}

export interface QueuedHookMeta {
  partId: string;
  startMs: number;
  endMs?: number;
  label?: string;
}

export interface MediaItem {
  id: string;
  kind: ItemKind;
  title: string;
  subtitle?: string;
  artworkUrl?: string;
  durationSec?: number;
  artists?: ArtistRef[];
  album?: AlbumRef;
  isExplicit?: boolean;
  plays?: string;
  bestPartMeta?: QueuedHookMeta;
}

export interface Shelf {
  id: string;
  title: string;
  layout: 'carousel' | 'list';
  items: MediaItem[];
}

export interface HomeMoodChip {
  id: string;
  label: string;
}

export interface TasteSeed {
  id: string;
  title?: string;
}

export interface HomeResponse {
  shelves: Shelf[];
  moods?: HomeMoodChip[];
  activeMood?: string;
  nextCursor?: string | null;
  hasMore?: boolean;
}

export interface ExploreResponse {
  shelves: Shelf[];
  moods: Array<{ id: string; title: string; color?: string; artworkUrl?: string }>;
}

export interface SearchResponse {
  query: string;
  topResult?: MediaItem;
  topTracks: MediaItem[];
  shelves: Shelf[];
}

export interface ArtistDetail {
  id: string;
  name: string;
  description?: string;
  subscribers?: string;
  avatarUrl?: string;
  heroUrl?: string;
  topSongs: MediaItem[];
  shelves: Shelf[];
}

export interface AlbumDetail {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  year?: string;
  artworkUrl?: string;
  artists: ArtistRef[];
  tracks: MediaItem[];
  durationLabel?: string;
}

export interface PlaylistDetail {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  artworkUrl?: string;
  author?: string;
  tracks: MediaItem[];
}

export interface LyricWord {
  startMs: number;
  endMs: number;
  text: string;
}

export interface LyricLine {
  startMs: number;
  endMs?: number;
  text: string;
  words?: LyricWord[];
}

export interface LyricsResult {
  source: 'betterlyrics' | 'lrclib' | 'youtube' | 'none';
  synced: boolean;
  wordSynced: boolean;
  lines: LyricLine[];
}

export interface AutoBestPart {
  startMs: number;
  endMs?: number;
  source: 'heatmap' | 'lyrics';
  confidence?: number;
}

export interface UserBestPart {
  id: string;
  startMs: number;
  endMs?: number;
  label?: string;
  createdAt: number;
}

export interface BestPartLoopRange {
  videoId: string;
  partId: string;
  startMs: number;
  endMs: number;
}

export interface SavedBestPartEntry {
  track: MediaItem;
  part: UserBestPart;
  partNumberInSong: number;
  totalPartsInSong: number;
}

export interface VideoQualityOption {
  height: number;
  url: string;
  mime?: string;
}

export interface ResolvedStream {
  videoId: string;
  title?: string;
  artist?: string;
  durationSec?: number;
  client: string;
  audioUrl: string;
  audioMime: string;
  audioBitrate?: number;
  videoUrl?: string;
  videoMime?: string;
  videoHeight?: number;
  videoQualities?: VideoQualityOption[];
}

export interface AuthState {
  signedIn: boolean;
  provider?: 'google' | 'cookie';
  name?: string;
  handle?: string;
  avatarUrl?: string;
  oauthConfigured?: boolean;
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'installing'
  | 'error';

export interface ReleaseUpdateInfo {
  version: string;
  tagName: string;
  releaseName: string;
  notes?: string;
  publishedAt?: string;
  releaseUrl: string;
  downloadUrl?: string;
  dmgUrl?: string;
  sizeBytes?: number;
  sha256?: string;
}

export interface UpdateState {
  currentVersion: string;
  supported: boolean;
  supportReason?: string;
  needsApplicationsMove?: boolean;
  status: UpdatePhase;
  checkedAt?: number;
  update?: ReleaseUpdateInfo | null;
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  error?: string;
}
