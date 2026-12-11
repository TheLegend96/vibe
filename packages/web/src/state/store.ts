import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { DEFAULT_EQ_SETTINGS, EQ_PRESETS, type EqPresetId, type EqSettings, clampGainDb } from '@/audio/eqPresets';
import { playerEngine } from '@/audio/playerEngine';
import { ApiError, api, itemArtistText } from '@/lib/api';
import type { AutoBestPart, BestPartLoopRange, MediaItem, ResolvedStream, SavedBestPartEntry, UserBestPart } from '@/types';
import { normalizeLabel, resolveAnchoredPreviousAction, sanitizeBounds } from './bestPartsMath';
import { DEFAULT_TYPOGRAPHY, TYPOGRAPHY_PRESETS, type TypographyPresetId, type TypographySettings, applyTypographyToDocument } from './typography';

const memoryStorageMap = new Map<string, string>();
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
        const direct = window.localStorage.getItem(name);
        if (direct !== null) return direct;
        // One-way friendly migration check from Cadence v2 local library if starting fresh in same browser origin.
        if (name === 'vibe:v1:library') {
          return window.localStorage.getItem('cadence:v2:library');
        }
        return null;
      }
    } catch {
      // Fallback when Web Storage is blocked.
    }
    return memoryStorageMap.get(name) ?? null;
  },
  setItem: (name, value) => {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(name, value);
        return;
      }
    } catch {
      // Ignore quota errors.
    }
    memoryStorageMap.set(name, value);
  },
  removeItem: (name) => {
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.removeItem === 'function') {
        window.localStorage.removeItem(name);
        return;
      }
    } catch {
      // Ignore sandbox errors.
    }
    memoryStorageMap.delete(name);
  },
};

export interface LocalPlaylist {
  id: string;
  name: string;
  tracks: MediaItem[];
  updatedAt: number;
}

export type RepeatMode = 'off' | 'all' | 'one';
export type SidePanelTab = 'none' | 'lyrics' | 'queue' | 'best-parts' | 'eq';

interface LibraryState {
  recentlyPlayed: MediaItem[];
  likedTracks: MediaItem[];
  playlists: LocalPlaylist[];
  bestPartsBySong: Record<string, UserBestPart[]>;
  bestPartTracks: Record<string, MediaItem>;

  crossfadeSec: number;
  autoPlayRadio: boolean;
  videoEnabled: boolean;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;

  equalizer: EqSettings;
  typography: TypographySettings;
  sidebarCollapsed: boolean;

  recordPlay: (track: MediaItem) => void;
  toggleLikeLocal: (track: MediaItem) => boolean;
  isLikedLocal: (videoId: string) => boolean;
  createPlaylist: (name: string, initialTrack?: MediaItem) => LocalPlaylist;
  addToPlaylist: (playlistId: string, track: MediaItem) => void;
  removeFromPlaylist: (playlistId: string, videoId: string) => void;
  deletePlaylist: (playlistId: string) => void;

  saveBestPart: (
    track: MediaItem,
    input: { startMs: number; endMs?: number; label?: string },
    durationMs?: number,
  ) => UserBestPart;
  updateBestPart: (
    videoId: string,
    partId: string,
    patch: { startMs?: number; endMs?: number | null; label?: string },
    durationMs?: number,
  ) => void;
  removeBestPart: (videoId: string, partId: string) => void;

  setCrossfadeSec: (sec: number) => void;
  setAutoPlayRadio: (on: boolean) => void;
  setVideoEnabled: (on: boolean) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;

  setEqPreset: (presetId: Exclude<EqPresetId, 'custom'>) => void;
  setEqBandGain: (bandIdx: number, gainDb: number) => void;
  setEqPreamp: (preampDb: number) => void;
  setEqNormalize: (normalize: boolean) => void;
  resetEq: () => void;

  setTypographyPreset: (presetId: Exclude<TypographyPresetId, 'custom'>) => void;
  updateTypography: (patch: Partial<Omit<TypographySettings, 'preset'>>) => void;
  resetTypography: () => void;

  setSidebarCollapsed: (collapsed: boolean) => void;
  exportBackupJson: () => string;
  importBackupJson: (raw: string) => { importedParts: number; importedPlaylists: number };
}

function makePartId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `bp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set, get) => ({
      recentlyPlayed: [],
      likedTracks: [],
      playlists: [],
      bestPartsBySong: {},
      bestPartTracks: {},

      crossfadeSec: 3,
      autoPlayRadio: true,
      videoEnabled: false,
      volume: 0.85,
      muted: false,
      shuffle: false,
      repeat: 'off',

      equalizer: DEFAULT_EQ_SETTINGS,
      typography: DEFAULT_TYPOGRAPHY,
      sidebarCollapsed: false,

      recordPlay: (track) =>
        set((s) => ({
          recentlyPlayed: [track, ...s.recentlyPlayed.filter((t) => t.id !== track.id)].slice(0, 50),
          ...(s.bestPartsBySong[track.id]?.length ? { bestPartTracks: { ...s.bestPartTracks, [track.id]: track } } : {}),
        })),

      toggleLikeLocal: (track) => {
        const exists = get().likedTracks.some((t) => t.id === track.id);
        set((s) => ({
          likedTracks: exists ? s.likedTracks.filter((t) => t.id !== track.id) : [track, ...s.likedTracks],
        }));
        return !exists;
      },

      isLikedLocal: (videoId) => get().likedTracks.some((t) => t.id === videoId),

      createPlaylist: (name, initialTrack) => {
        const playlist: LocalPlaylist = {
          id: `local-${Date.now().toString(36)}`,
          name: name.trim() || 'New Playlist',
          tracks: initialTrack ? [initialTrack] : [],
          updatedAt: Date.now(),
        };
        set((s) => ({ playlists: [playlist, ...s.playlists] }));
        return playlist;
      },

      addToPlaylist: (playlistId, track) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === playlistId && !p.tracks.some((t) => t.id === track.id)
              ? { ...p, tracks: [...p.tracks, track], updatedAt: Date.now() }
              : p,
          ),
        })),

      removeFromPlaylist: (playlistId, videoId) =>
        set((s) => ({
          playlists: s.playlists.map((p) =>
            p.id === playlistId
              ? { ...p, tracks: p.tracks.filter((t) => t.id !== videoId), updatedAt: Date.now() }
              : p,
          ),
        })),

      deletePlaylist: (playlistId) =>
        set((s) => ({ playlists: s.playlists.filter((p) => p.id !== playlistId) })),

      saveBestPart: (track, input, durationMs = (track.durationSec ?? 0) * 1000) => {
        const bounds = sanitizeBounds(input.startMs, input.endMs, durationMs);
        const part: UserBestPart = {
          id: makePartId(),
          startMs: bounds.startMs,
          ...(bounds.endMs !== undefined && { endMs: bounds.endMs }),
          ...(normalizeLabel(input.label) && { label: normalizeLabel(input.label) }),
          createdAt: Date.now(),
        };
        set((s) => {
          const prev = s.bestPartsBySong[track.id] ?? [];
          return {
            bestPartsBySong: { ...s.bestPartsBySong, [track.id]: [...prev, part] },
            bestPartTracks: { ...s.bestPartTracks, [track.id]: { ...track, bestPartMeta: undefined } },
          };
        });
        return part;
      },

      updateBestPart: (videoId, partId, patch, durationMs = 0) =>
        set((s) => {
          const existing = s.bestPartsBySong[videoId];
          if (!existing?.length) return s;
          const updated = existing.map((p) => {
            if (p.id !== partId) return p;
            const rawStart = patch.startMs ?? p.startMs;
            const rawEnd = patch.endMs === null ? undefined : (patch.endMs ?? p.endMs);
            const bounds = sanitizeBounds(rawStart, rawEnd, durationMs);
            const label = patch.label !== undefined ? normalizeLabel(patch.label) : p.label;
            return {
              ...p,
              startMs: bounds.startMs,
              endMs: bounds.endMs,
              label,
            };
          });
          const loop = usePlayerStore.getState().activeSectionLoop;
          if (loop && loop.videoId === videoId && loop.partId === partId) {
            const target = updated.find((u) => u.id === partId);
            if (!target || target.endMs === undefined) {
              usePlayerStore.getState().setSectionLoop(null);
            } else {
              usePlayerStore.getState().setSectionLoop({
                videoId,
                partId,
                startMs: target.startMs,
                endMs: target.endMs,
              });
            }
          }
          return { bestPartsBySong: { ...s.bestPartsBySong, [videoId]: updated } };
        }),

      removeBestPart: (videoId, partId) => {
        const loop = usePlayerStore.getState().activeSectionLoop;
        if (loop && loop.videoId === videoId && loop.partId === partId) {
          usePlayerStore.getState().setSectionLoop(null);
        }
        set((s) => {
          const remaining = (s.bestPartsBySong[videoId] ?? []).filter((p) => p.id !== partId);
          const nextMap = { ...s.bestPartsBySong };
          const nextTracks = { ...s.bestPartTracks };
          if (remaining.length) {
            nextMap[videoId] = remaining;
          } else {
            delete nextMap[videoId];
            delete nextTracks[videoId];
          }
          return { bestPartsBySong: nextMap, bestPartTracks: nextTracks };
        });
      },

      setCrossfadeSec: (sec) => {
        playerEngine.setCrossfadeSeconds(sec);
        set({ crossfadeSec: sec });
      },

      setAutoPlayRadio: (autoPlayRadio) => set({ autoPlayRadio }),
      setVideoEnabled: (videoEnabled) => set({ videoEnabled }),

      setVolume: (volume) => {
        const clamped = Math.max(0, Math.min(1, volume));
        playerEngine.setVolume(clamped, clamped === 0);
        set({ volume: clamped, muted: clamped === 0 });
      },

      toggleMute: () => {
        const nextMuted = !get().muted;
        playerEngine.setVolume(get().volume, nextMuted);
        set({ muted: nextMuted });
      },

      toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
      cycleRepeat: () =>
        set((s) => ({
          repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off',
        })),

      setEqPreset: (presetId) => {
        const preset = EQ_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        const next: EqSettings = {
          ...get().equalizer,
          preset: preset.id,
          bands: [...preset.bands],
          preampDb: preset.preampDb,
        };
        playerEngine.setEqSettings(next);
        set({ equalizer: next });
      },

      setEqBandGain: (bandIdx, gainDb) => {
        const cur = get().equalizer;
        const bands = [...cur.bands];
        bands[bandIdx] = clampGainDb(gainDb);
        const next: EqSettings = { ...cur, preset: 'custom', bands };
        playerEngine.setEqSettings(next);
        set({ equalizer: next });
      },

      setEqPreamp: (preampDb) => {
        const next: EqSettings = { ...get().equalizer, preampDb: clampGainDb(preampDb) };
        playerEngine.setEqSettings(next);
        set({ equalizer: next });
      },

      setEqNormalize: (normalize) => {
        const next: EqSettings = { ...get().equalizer, normalize };
        playerEngine.setEqSettings(next);
        set({ equalizer: next });
      },

      resetEq: () => {
        playerEngine.setEqSettings(DEFAULT_EQ_SETTINGS);
        set({ equalizer: DEFAULT_EQ_SETTINGS });
      },

      setTypographyPreset: (presetId) => {
        const found = TYPOGRAPHY_PRESETS.find((p) => p.id === presetId);
        if (!found) return;
        const next: TypographySettings = { preset: presetId, ...found.settings };
        applyTypographyToDocument(next);
        set({ typography: next });
      },

      updateTypography: (patch) => {
        const next: TypographySettings = { ...get().typography, ...patch, preset: 'custom' };
        applyTypographyToDocument(next);
        set({ typography: next });
      },

      resetTypography: () => {
        applyTypographyToDocument(DEFAULT_TYPOGRAPHY);
        set({ typography: DEFAULT_TYPOGRAPHY });
      },

      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),

      exportBackupJson: () => {
        const s = get();
        return JSON.stringify(
          {
            app: 'Vibe',
            version: 1,
            exportedAt: new Date().toISOString(),
            likedTracks: s.likedTracks,
            playlists: s.playlists,
            bestPartsBySong: s.bestPartsBySong,
            bestPartTracks: s.bestPartTracks,
            equalizer: s.equalizer,
            typography: s.typography,
          },
          null,
          2,
        );
      },

      importBackupJson: (raw) => {
        const parsed = JSON.parse(raw) as Partial<LibraryState>;
        let importedParts = 0;
        let importedPlaylists = 0;

        set((s) => {
          const nextParts = { ...s.bestPartsBySong };
          const nextTracks = { ...s.bestPartTracks, ...(parsed.bestPartTracks ?? {}) };
          for (const [vid, list] of Object.entries(parsed.bestPartsBySong ?? {})) {
            if (!Array.isArray(list)) continue;
            const existing = nextParts[vid] ?? [];
            const seenIds = new Set(existing.map((p) => p.id));
            const merged = [...existing];
            for (const p of list) {
              if (p?.id && !seenIds.has(p.id)) {
                merged.push(p);
                importedParts++;
              }
            }
            nextParts[vid] = merged;
          }

          const existingPlIds = new Set(s.playlists.map((p) => p.id));
          const extraPlaylists = (parsed.playlists ?? []).filter((p) => {
            if (!p?.id || existingPlIds.has(p.id)) return false;
            importedPlaylists++;
            return true;
          });

          const existingLiked = new Set(s.likedTracks.map((t) => t.id));
          const extraLiked = (parsed.likedTracks ?? []).filter((t) => t?.id && !existingLiked.has(t.id));

          return {
            bestPartsBySong: nextParts,
            bestPartTracks: nextTracks,
            playlists: [...extraPlaylists, ...s.playlists],
            likedTracks: [...s.likedTracks, ...extraLiked],
            ...(parsed.equalizer && { equalizer: parsed.equalizer }),
            ...(parsed.typography && { typography: parsed.typography }),
          };
        });

        const updated = get();
        playerEngine.setEqSettings(updated.equalizer);
        applyTypographyToDocument(updated.typography);
        return { importedParts, importedPlaylists };
      },
    }),
    {
      name: 'vibe:v1:library',
      version: 1,
      storage: createJSONStorage(() => safeStorage),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        applyTypographyToDocument(state.typography ?? DEFAULT_TYPOGRAPHY);
        playerEngine.setEqSettings(state.equalizer ?? DEFAULT_EQ_SETTINGS);
      },
    },
  ),
);

interface PlayerState {
  queue: MediaItem[];
  queueIndex: number;
  currentTrack: MediaItem | null;
  playing: boolean;
  loading: boolean;
  currentTime: number;
  duration: number;
  bufferedRatio: number;
  streamInfo: ResolvedStream | null;
  autoBestPart: AutoBestPart | null;
  activeSectionLoop: BestPartLoopRange | null;
  playingFromBestParts: boolean;
  error: string | null;
  errorCode: string | null;

  sidePanel: SidePanelTab;
  fullScreen: boolean;
  fullScreenTab: 'lyrics' | 'queue' | 'best-parts' | 'eq';
  authModalOpen: boolean;
  authModalTab: 'google' | 'cookie';
  updateModalOpen: boolean;
  dismissedUpdateVersion: string | null;

  playTrack: (track: MediaItem, contextQueue?: MediaItem[], startTimeSec?: number) => Promise<void>;
  playBestPartEntries: (entries: SavedBestPartEntry[], startIndex?: number, shuffle?: boolean) => Promise<void>;
  playNextInQueue: (track: MediaItem) => void;
  appendToQueue: (track: MediaItem) => void;
  removeFromQueue: (index: number) => void;
  reorderQueueItem: (fromIndex: number, toIndex: number) => void;
  clearUpcomingQueue: () => void;
  jumpToQueueIndex: (idx: number) => Promise<void>;
  nextTrack: (fromCrossfade?: boolean) => Promise<void>;
  prevTrack: () => Promise<void>;
  togglePlay: () => Promise<void>;
  seekTo: (seconds: number) => void;
  setSectionLoop: (range: BestPartLoopRange | null) => void;
  toggleVideoMode: () => Promise<void>;
  toggleSidePanel: (panel: Exclude<SidePanelTab, 'none'>) => void;
  closeSidePanel: () => void;
  setFullScreen: (open: boolean) => void;
  setFullScreenTab: (tab: 'lyrics' | 'queue' | 'best-parts' | 'eq') => void;
  setAuthModalOpen: (open: boolean, tab?: 'google' | 'cookie') => void;
  setUpdateModalOpen: (open: boolean) => void;
  dismissUpdateNotice: (version: string) => void;
  clearError: () => void;
}

let loadSeq = 0;
let preloadedStream: { track: MediaItem; stream: ResolvedStream } | null = null;
let initializedEngine = false;

function nextIndexOf(state: Pick<PlayerState, 'queue' | 'queueIndex'>, shuffle: boolean, repeat: RepeatMode): number {
  const { queue, queueIndex } = state;
  if (!queue.length) return -1;
  if (repeat === 'one') return queueIndex;
  if (shuffle && queue.length > 1) {
    let pick = queueIndex;
    for (let i = 0; i < 6 && pick === queueIndex; i++) {
      pick = Math.floor(Math.random() * queue.length);
    }
    return pick;
  }
  if (queueIndex + 1 < queue.length) return queueIndex + 1;
  return repeat === 'all' ? 0 : -1;
}

function initPlayerBindings() {
  if (initializedEngine) return;
  initializedEngine = true;
  const lib = useLibraryStore.getState();
  playerEngine.setCrossfadeSeconds(lib.crossfadeSec);
  playerEngine.setVolume(lib.volume, lib.muted);
  playerEngine.setEqSettings(lib.equalizer);

  playerEngine.attachCallbacks({
    onTime: (currentTime) => usePlayerStore.setState({ currentTime }),
    onDuration: (duration) => usePlayerStore.setState({ duration }),
    onBuffered: (bufferedRatio) => usePlayerStore.setState({ bufferedRatio }),
    onPlaying: (playing) => usePlayerStore.setState({ playing }),
    onTrackComplete: () => void usePlayerStore.getState().nextTrack(false),
    onShouldPreloadNext: () => void preloadUpcomingTrack(),
    onShouldCrossfadeNext: () => void usePlayerStore.getState().nextTrack(true),
    onSectionLoopExited: () => usePlayerStore.getState().setSectionLoop(null),
    onError: (msg) => usePlayerStore.setState({ error: msg, loading: false }),
    onMediaAction: (action, seekTime) => {
      const ps = usePlayerStore.getState();
      if (action === 'play' || action === 'pause') void ps.togglePlay();
      if (action === 'next') void ps.nextTrack(false);
      if (action === 'prev') void ps.prevTrack();
      if (action === 'seek' && typeof seekTime === 'number') ps.seekTo(seekTime);
    },
  });
}

async function ensureRadioTracksIfNeeded() {
  const st = usePlayerStore.getState();
  const lib = useLibraryStore.getState();
  if (!lib.autoPlayRadio || !st.currentTrack || st.playingFromBestParts) return;
  if (st.queueIndex < st.queue.length - 1) return;
  try {
    const { items } = await api.upNext(st.currentTrack.id);
    if (!items.length) return;
    usePlayerStore.setState((cur) => {
      const existingIds = new Set(cur.queue.map((t) => t.id));
      const fresh = items.filter((i) => !existingIds.has(i.id));
      return { queue: [...cur.queue, ...fresh] };
    });
  } catch {
    // Non-fatal.
  }
}

async function preloadUpcomingTrack() {
  await ensureRadioTracksIfNeeded();
  const st = usePlayerStore.getState();
  const lib = useLibraryStore.getState();
  const idx = nextIndexOf(st, lib.shuffle, lib.repeat);
  if (idx < 0) return;
  const upcoming = st.queue[idx];
  if (!upcoming || preloadedStream?.track.id === upcoming.id) return;
  try {
    const stream = await api.stream(upcoming.id, lib.videoEnabled);
    preloadedStream = { track: upcoming, stream };
    playerEngine.preloadNext(upcoming.id, stream.audioUrl);
  } catch {
    // Resolve on transition if needed.
  }
}

async function resolveAutoBestPartAsync(track: MediaItem, seq: number) {
  try {
    const { bestPart } = await api.autoBestPart({
      videoId: track.id,
      title: track.title,
      artist: itemArtistText(track),
      durationSec: track.durationSec,
    });
    if (seq !== loadSeq) return;
    if (usePlayerStore.getState().currentTrack?.id === track.id) {
      usePlayerStore.setState({ autoBestPart: bestPart });
    }
  } catch {
    // Best-effort suggestion only.
  }
}

async function startPlayback(
  track: MediaItem,
  { crossfade, startTimeSec = 0 }: { crossfade: boolean; startTimeSec?: number },
) {
  initPlayerBindings();
  const seq = ++loadSeq;
  const lib = useLibraryStore.getState();

  const initialSec = startTimeSec > 0 ? startTimeSec : track.bestPartMeta ? track.bestPartMeta.startMs / 1000 : 0;

  playerEngine.setSectionLoop(null);
  usePlayerStore.setState({
    currentTrack: track,
    loading: true,
    error: null,
    errorCode: null,
    autoBestPart: null,
    activeSectionLoop: null,
    currentTime: initialSec,
    duration: track.durationSec ?? 0,
    bufferedRatio: 0,
  });
  lib.recordPlay({ ...track, bestPartMeta: undefined });

  try {
    const stream =
      preloadedStream?.track.id === track.id
        ? preloadedStream.stream
        : await api.stream(track.id, lib.videoEnabled);
    if (seq !== loadSeq) return;
    preloadedStream = null;

    const enrichedTrack: MediaItem =
      !track.artists?.length && stream.artist
        ? { ...track, artists: [{ id: '', name: stream.artist }] }
        : track;

    const videoUrl = lib.videoEnabled ? stream.videoUrl : undefined;
    const useCrossfade = crossfade && initialSec <= 0.05;

    if (useCrossfade) {
      await playerEngine.crossfadeToNext(enrichedTrack, stream.audioUrl, videoUrl);
    } else {
      await playerEngine.playImmediate(stream.audioUrl, enrichedTrack, videoUrl, initialSec);
    }
    if (seq !== loadSeq) return;

    usePlayerStore.setState({
      currentTrack: enrichedTrack,
      loading: false,
      playing: true,
      streamInfo: stream,
      ...(stream.durationSec && { duration: stream.durationSec }),
    });
    void ensureRadioTracksIfNeeded();
    void resolveAutoBestPartAsync(enrichedTrack, seq);
  } catch (err) {
    if (seq !== loadSeq) return;
    const message = err instanceof Error ? err.message : 'Unable to start playback';
    const code = err instanceof ApiError ? err.code ?? null : null;
    usePlayerStore.setState({ loading: false, playing: false, error: message, errorCode: code });
  }
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  queueIndex: -1,
  currentTrack: null,
  playing: false,
  loading: false,
  currentTime: 0,
  duration: 0,
  bufferedRatio: 0,
  streamInfo: null,
  autoBestPart: null,
  activeSectionLoop: null,
  playingFromBestParts: false,
  error: null,
  errorCode: null,
  sidePanel: 'none',
  fullScreen: false,
  fullScreenTab: 'lyrics',
  authModalOpen: false,
  authModalTab: 'google',
  updateModalOpen: false,
  dismissedUpdateVersion: null,

  playTrack: async (track, contextQueue, startTimeSec = 0) => {
    const rawQueue = contextQueue?.length ? contextQueue : [track];
    const cleanQueue = rawQueue.map((item) => ({ ...item, bestPartMeta: undefined }));
    const cleanTrack = { ...track, bestPartMeta: undefined };
    const found = cleanQueue.findIndex((t) => t.id === cleanTrack.id);
    const idx = found >= 0 ? found : 0;
    preloadedStream = null;
    set({ queue: cleanQueue, queueIndex: idx, playingFromBestParts: false });
    await startPlayback(cleanQueue[idx] ?? cleanTrack, { crossfade: false, startTimeSec });
  },

  playBestPartEntries: async (entries, startIndex = 0, shuffle = false) => {
    if (!entries.length) return;
    let ordered = entries.map<MediaItem>((entry) => ({
      ...entry.track,
      bestPartMeta: {
        partId: entry.part.id,
        startMs: entry.part.startMs,
        endMs: entry.part.endMs,
        label: entry.part.label,
      },
    }));

    let idx = Math.max(0, Math.min(ordered.length - 1, startIndex));
    if (shuffle && ordered.length > 1) {
      const picked = ordered[idx];
      const rest = ordered.filter((_, i) => i !== idx);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      ordered = [picked, ...rest];
      idx = 0;
    }

    preloadedStream = null;
    set({ queue: ordered, queueIndex: idx, playingFromBestParts: true });
    await startPlayback(ordered[idx], { crossfade: false, startTimeSec: ordered[idx].bestPartMeta!.startMs / 1000 });
  },

  playNextInQueue: (track) =>
    set((s) => {
      if (!s.queue.length || s.queueIndex < 0) return { queue: [track], queueIndex: 0 };
      const filtered = s.queue.filter((t, i) => i <= s.queueIndex || t.id !== track.id || Boolean(t.bestPartMeta));
      const next = [...filtered.slice(0, s.queueIndex + 1), track, ...filtered.slice(s.queueIndex + 1)];
      return { queue: next };
    }),

  appendToQueue: (track) =>
    set((s) => ({
      queue: s.queue.some((t) => t.id === track.id && !track.bestPartMeta) ? s.queue : [...s.queue, track],
    })),

  removeFromQueue: (index) =>
    set((s) => {
      if (index < 0 || index >= s.queue.length || index === s.queueIndex) return s;
      const queue = s.queue.filter((_, i) => i !== index);
      const queueIndex = index < s.queueIndex ? s.queueIndex - 1 : s.queueIndex;
      return { queue, queueIndex };
    }),

  reorderQueueItem: (fromIndex, toIndex) =>
    set((s) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= s.queue.length ||
        toIndex >= s.queue.length
      ) {
        return s;
      }
      const next = [...s.queue];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      let nextIdx = s.queueIndex;
      if (s.queueIndex === fromIndex) nextIdx = toIndex;
      else if (fromIndex < s.queueIndex && toIndex >= s.queueIndex) nextIdx -= 1;
      else if (fromIndex > s.queueIndex && toIndex <= s.queueIndex) nextIdx += 1;
      return { queue: next, queueIndex: nextIdx };
    }),

  clearUpcomingQueue: () =>
    set((s) => ({
      queue: s.queueIndex >= 0 ? s.queue.slice(0, s.queueIndex + 1) : [],
    })),

  jumpToQueueIndex: async (idx) => {
    const q = get().queue;
    if (idx < 0 || idx >= q.length) return;
    set({ queueIndex: idx });
    const item = q[idx];
    await startPlayback(item, { crossfade: false, startTimeSec: item.bestPartMeta ? item.bestPartMeta.startMs / 1000 : 0 });
  },

  nextTrack: async (fromCrossfade = false) => {
    const st = get();
    const lib = useLibraryStore.getState();
    let idx = nextIndexOf(st, lib.shuffle, lib.repeat);
    if (idx < 0) {
      await ensureRadioTracksIfNeeded();
      idx = nextIndexOf(get(), lib.shuffle, lib.repeat);
    }
    if (idx < 0) {
      set({ playing: false });
      return;
    }
    set({ queueIndex: idx });
    const nextItem = get().queue[idx];
    const hasHook = Boolean(nextItem?.bestPartMeta);
    await startPlayback(nextItem, {
      crossfade: fromCrossfade && lib.crossfadeSec > 0 && !hasHook && !st.playingFromBestParts,
      startTimeSec: nextItem?.bestPartMeta ? nextItem.bestPartMeta.startMs / 1000 : 0,
    });
  },

  prevTrack: async () => {
    const st = get();
    const curHookMs = st.currentTrack?.bestPartMeta?.startMs;
    const action = resolveAnchoredPreviousAction(playerEngine.getActiveTime(), curHookMs, 4);

    if (action === 'rewind_to_hook') {
      playerEngine.seekTo((curHookMs ?? 0) / 1000);
      return;
    }
    if (!st.queue.length) return;
    const prevIdx = st.queueIndex > 0 ? st.queueIndex - 1 : 0;
    const prevItem = st.queue[prevIdx];
    if (prevIdx === st.queueIndex) {
      playerEngine.seekTo((prevItem?.bestPartMeta?.startMs ?? 0) / 1000);
      return;
    }
    set({ queueIndex: prevIdx });
    await startPlayback(prevItem, {
      crossfade: false,
      startTimeSec: prevItem?.bestPartMeta ? prevItem.bestPartMeta.startMs / 1000 : 0,
    });
  },

  togglePlay: async () => {
    initPlayerBindings();
    await playerEngine.togglePlay();
  },

  seekTo: (seconds) => {
    playerEngine.seekTo(seconds);
  },

  setSectionLoop: (range) => {
    playerEngine.setSectionLoop(range);
    set({ activeSectionLoop: range });
    if (range) {
      const curMs = playerEngine.getActiveTime() * 1000;
      if (curMs < range.startMs || curMs >= range.endMs) {
        playerEngine.seekTo(range.startMs / 1000);
      }
    }
  },

  toggleVideoMode: async () => {
    const lib = useLibraryStore.getState();
    const nextOn = !lib.videoEnabled;
    lib.setVideoEnabled(nextOn);
    const cur = get().currentTrack;
    if (!cur) return;
    if (!nextOn) {
      playerEngine.loadVideoStream(undefined);
      return;
    }
    const existing = get().streamInfo;
    if (existing?.videoId === cur.id && existing.videoUrl) {
      playerEngine.loadVideoStream(existing.videoUrl);
      return;
    }
    try {
      const updated = await api.stream(cur.id, true);
      if (get().currentTrack?.id === cur.id) {
        set({ streamInfo: updated });
        playerEngine.loadVideoStream(updated.videoUrl);
      }
    } catch {
      // Keep audio running smoothly if video lookup fails.
    }
  },

  toggleSidePanel: (panel) =>
    set((s) => ({ sidePanel: s.sidePanel === panel ? 'none' : panel })),

  closeSidePanel: () => set({ sidePanel: 'none' }),

  setFullScreen: (fullScreen) => set({ fullScreen }),
  setFullScreenTab: (fullScreenTab) => set({ fullScreenTab }),
  setAuthModalOpen: (authModalOpen, tab) =>
    set((s) => ({
      authModalOpen,
      authModalTab: tab ?? (authModalOpen ? 'google' : s.authModalTab),
    })),
  setUpdateModalOpen: (updateModalOpen) => set({ updateModalOpen }),
  dismissUpdateNotice: (dismissedUpdateVersion) => set({ dismissedUpdateVersion }),
  clearError: () => set({ error: null, errorCode: null }),
}));
