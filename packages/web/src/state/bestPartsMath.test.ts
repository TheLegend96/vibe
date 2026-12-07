import { describe, expect, it } from 'vitest';
import {
  buildSavedBestPartEntries,
  formatRangeMs,
  formatTimestampMs,
  isNearAuto,
  resolveAnchoredPreviousAction,
  sanitizeBounds,
} from './bestPartsMath';
import type { MediaItem } from '@/types';

const song = (id: string, title: string): MediaItem => ({
  id,
  kind: 'song',
  title,
  artists: [{ id: 'a', name: 'Artist' }],
  durationSec: 210,
});

describe('bestPartsMath', () => {
  it('formats timestamps and clamped section bounds accurately', () => {
    expect(formatTimestampMs(75_400)).toBe('1:15');
    expect(formatRangeMs(45_000, 75_000)).toBe('0:45 – 1:15');
    expect(formatRangeMs(45_000, 45_500)).toBe('0:45');

    const badEnd = sanitizeBounds(60_000, 60_400, 200_000);
    expect(badEnd).toEqual({ startMs: 60_000 });

    const valid = sanitizeBounds(60_000, 90_000, 200_000);
    expect(valid).toEqual({ startMs: 60_000, endMs: 90_000 });
  });

  it('orders saved best part groups newest-song-first and chronologically within each song', () => {
    const entries = buildSavedBestPartEntries(
      {
        s1: [
          { id: 'p2', startMs: 90_000, label: 'Bridge', createdAt: 100 },
          { id: 'p1', startMs: 30_000, label: 'Chorus', createdAt: 110 },
        ],
        s2: [{ id: 'p3', startMs: 55_000, label: 'Drop', createdAt: 200 }],
      },
      { s1: song('s1', 'First'), s2: song('s2', 'Second') },
    );

    expect(entries.map((e) => e.part.id)).toEqual(['p3', 'p1', 'p2']);
    expect(entries[1].partNumberInSong).toBe(1);
    expect(entries[2].partNumberInSong).toBe(2);
    expect(entries[2].totalPartsInSong).toBe(2);
  });

  it('detects auto proximity and anchored previous-track behavior cleanly', () => {
    expect(isNearAuto(48_000, 50_000)).toBe(true);
    expect(isNearAuto(48_000, 65_000)).toBe(false);

    // Anchored at 1:00 (60_000ms), threshold 4s: 1:02 rewinds/steps prev; 1:07 rewinds to 1:00
    expect(resolveAnchoredPreviousAction(62, 60_000, 4)).toBe('prev_item');
    expect(resolveAnchoredPreviousAction(67, 60_000, 4)).toBe('rewind_to_hook');
  });
});
