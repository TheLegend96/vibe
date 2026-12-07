import { beforeEach, describe, expect, it } from 'vitest';
import { formatRemaining, formatTime } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from './store';
import type { MediaItem } from '@/types';

const sampleTrack = (id: string, title = `Track ${id}`): MediaItem => ({
  id,
  kind: 'song',
  title,
  artists: [{ id: 'a1', name: 'Linkin Park' }],
  durationSec: 185,
});

describe('format helpers & stores', () => {
  beforeEach(() => {
    useLibraryStore.setState({
      recentlyPlayed: [],
      likedTracks: [],
      playlists: [],
      bestPartsBySong: {},
      bestPartTracks: {},
      repeat: 'off',
      shuffle: false,
    });
    usePlayerStore.setState({ queue: [], queueIndex: -1, currentTrack: null });
  });

  it('formats elapsed and remaining track durations', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(185)).toBe('3:05');
    expect(formatRemaining(45, 185)).toBe('-2:20');
  });

  it('manages playlists, likes, history, and Best Parts CRUD cleanly', () => {
    const lib = useLibraryStore.getState();
    const t1 = sampleTrack('v1', 'Numb');
    const t2 = sampleTrack('v2', 'Faint');

    lib.recordPlay(t1);
    lib.recordPlay(t2);
    lib.recordPlay(t1);
    expect(useLibraryStore.getState().recentlyPlayed.map((t) => t.id)).toEqual(['v1', 'v2']);

    expect(lib.toggleLikeLocal(t1)).toBe(true);
    expect(useLibraryStore.getState().isLikedLocal('v1')).toBe(true);

    const part = lib.saveBestPart(t1, { startMs: 42_000, endMs: 68_000, label: 'Chorus' });
    expect(useLibraryStore.getState().bestPartsBySong['v1']).toHaveLength(1);
    lib.updateBestPart('v1', part.id, { label: 'Main Chorus', endMs: 72_000 });
    expect(useLibraryStore.getState().bestPartsBySong['v1'][0].label).toBe('Main Chorus');

    const json = lib.exportBackupJson();
    lib.removeBestPart('v1', part.id);
    expect(useLibraryStore.getState().bestPartsBySong['v1']).toBeUndefined();

    const imported = lib.importBackupJson(json);
    expect(imported.importedParts).toBe(1);
    expect(useLibraryStore.getState().bestPartsBySong['v1']).toHaveLength(1);
  });

  it('inserts playNextInQueue and reorders queue items without losing current index', () => {
    const t1 = sampleTrack('v1');
    const t2 = sampleTrack('v2');
    const t3 = sampleTrack('v3');
    usePlayerStore.setState({ queue: [t1, t2], queueIndex: 0 });
    usePlayerStore.getState().playNextInQueue(t3);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual(['v1', 'v3', 'v2']);

    usePlayerStore.getState().reorderQueueItem(2, 1);
    expect(usePlayerStore.getState().queue.map((t) => t.id)).toEqual(['v1', 'v2', 'v3']);
    expect(usePlayerStore.getState().queueIndex).toBe(0);
  });
});
