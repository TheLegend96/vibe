import type { MediaItem, SavedBestPartEntry, UserBestPart } from '@/types';

export const MIN_SECTION_SPAN_MS = 1000;
export const SEEK_END_GUARD_MS = 250;
export const PRESET_BEST_PART_LABELS = ['Chorus', 'Drop', 'Bridge', 'Verse', 'Solo', 'Outro'] as const;

export function formatTimestampMs(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatRangeMs(startMs: number, endMs?: number): string {
  if (typeof endMs === 'number' && endMs >= startMs + MIN_SECTION_SPAN_MS) {
    return `${formatTimestampMs(startMs)} – ${formatTimestampMs(endMs)}`;
  }
  return formatTimestampMs(startMs);
}

export function normalizeLabel(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().slice(0, 48);
  return trimmed.length > 0 ? trimmed : undefined;
}

export function sanitizeBounds(
  startMs: number,
  endMs: number | undefined,
  durationMs: number,
): { startMs: number; endMs?: number } {
  const maxStart = durationMs > 0 ? Math.max(0, durationMs - SEEK_END_GUARD_MS) : Number.MAX_SAFE_INTEGER;
  const cleanStart = Math.max(0, Math.min(maxStart, Math.round(startMs)));
  if (typeof endMs !== 'number' || !Number.isFinite(endMs)) {
    return { startMs: cleanStart };
  }
  const maxEnd = durationMs > 0 ? Math.max(cleanStart + MIN_SECTION_SPAN_MS, durationMs) : Number.MAX_SAFE_INTEGER;
  const clampedEnd = Math.min(maxEnd, Math.round(endMs));
  if (clampedEnd < cleanStart + MIN_SECTION_SPAN_MS) {
    return { startMs: cleanStart };
  }
  return { startMs: cleanStart, endMs: clampedEnd };
}

export function nudgeMs(currentMs: number, deltaMs: number, durationMs: number): number {
  const max = durationMs > 0 ? Math.max(0, durationMs - SEEK_END_GUARD_MS) : Number.MAX_SAFE_INTEGER;
  return Math.max(0, Math.min(max, Math.round(currentMs + deltaMs)));
}

export function isNearAuto(partStartMs: number, autoStartMs: number | undefined, thresholdMs = 4500): boolean {
  if (typeof autoStartMs !== 'number') return false;
  return Math.abs(partStartMs - autoStartMs) <= thresholdMs;
}

export function pickUserShortcut(parts: UserBestPart[]): UserBestPart | undefined {
  if (!parts.length) return undefined;
  return [...parts].sort((a, b) => b.createdAt - a.createdAt)[0];
}

export function sortedUserParts(parts: UserBestPart[]): UserBestPart[] {
  return [...parts].sort((a, b) => a.startMs - b.startMs);
}

/**
 * Groups saved parts with most recently created song first, while sorting each
 * song's parts chronologically so Next / Back plays hooks in natural song order.
 */
export function buildSavedBestPartEntries(
  partsBySong: Record<string, UserBestPart[]>,
  tracksById: Record<string, MediaItem>,
  fallbackLookup?: (videoId: string) => MediaItem | undefined,
): SavedBestPartEntry[] {
  const groups = Object.entries(partsBySong)
    .map(([videoId, rawParts]) => {
      const parts = sortedUserParts(rawParts);
      if (!parts.length) return null;
      const track = tracksById[videoId] ?? fallbackLookup?.(videoId);
      if (!track) return null;
      const newestAt = Math.max(...parts.map((p) => p.createdAt));
      return { track, parts, newestAt };
    })
    .filter((g): g is { track: MediaItem; parts: UserBestPart[]; newestAt: number } => g !== null)
    .sort((a, b) => b.newestAt - a.newestAt);

  const entries: SavedBestPartEntry[] = [];
  for (const g of groups) {
    g.parts.forEach((part, idx) => {
      entries.push({
        track: g.track,
        part,
        partNumberInSong: idx + 1,
        totalPartsInSong: g.parts.length,
      });
    });
  }
  return entries;
}

export function resolveAnchoredPreviousAction(
  currentTimeSec: number,
  hookStartMs: number | undefined,
  thresholdSec = 4,
): 'rewind_to_hook' | 'prev_item' {
  if (typeof hookStartMs !== 'number') {
    return currentTimeSec > thresholdSec ? 'rewind_to_hook' : 'prev_item';
  }
  const currentMs = currentTimeSec * 1000;
  return currentMs > hookStartMs + thresholdSec * 1000 ? 'rewind_to_hook' : 'prev_item';
}
