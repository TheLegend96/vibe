import type { AutoBestPart, LyricLine, LyricWord, LyricsResult } from './types.js';

/** Parses `[mm:ss.xx]` / `[mm:ss.xxx]` timestamps into milliseconds. */
export function parseTimeTagMs(raw: string): number | null {
  const match = raw.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?$/);
  if (match) {
    const hrs = Number(match[1] ?? 0);
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    const frac = match[4] ? Number(match[4].padEnd(3, '0')) : 0;
    return hrs * 3_600_000 + mins * 60_000 + secs * 1000 + frac;
  }
  const minSec = raw.trim().match(/^(\d+):(\d{1,2})(?:[.:](\d{1,3}))?$/);
  if (minSec) {
    const mins = Number(minSec[1]);
    const secs = Number(minSec[2]);
    const frac = minSec[3] ? Number(minSec[3].padEnd(3, '0')) : 0;
    return mins * 60_000 + secs * 1000 + frac;
  }
  const secOnly = raw.trim().match(/^(\d+(?:\.\d+)?)s?$/);
  if (secOnly) return Math.round(Number(secOnly[1]) * 1000);
  return null;
}

export function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrcText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const tags = [...line.matchAll(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g)];
    if (!tags.length) continue;
    const body = line.replace(/\[[^\]]+\]/g, '').trim();
    for (const tag of tags) {
      const startMs = parseTimeTagMs(tag[1]);
      if (startMs === null) continue;
      lines.push({ startMs, text: body });
    }
  }
  lines.sort((a, b) => a.startMs - b.startMs);
  for (let i = 0; i < lines.length - 1; i++) {
    lines[i].endMs = lines[i + 1].startMs;
  }
  return lines.filter((l) => l.text.length > 0);
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

/** Parses TTML (`<p begin="..." end="...">` with optional `<span begin="..." end="...">word</span>`). */
export function parseTtml(ttml: string): { lines: LyricLine[]; wordSynced: boolean } {
  const lines: LyricLine[] = [];
  let hasWords = false;
  const pMatches = ttml.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi);

  for (const m of pMatches) {
    const attrs = m[1];
    const inner = m[2];
    const beginRaw = attrs.match(/\bbegin="([^"]+)"/i)?.[1];
    const endRaw = attrs.match(/\bend="([^"]+)"/i)?.[1];
    const startMs = beginRaw ? parseTimeTagMs(beginRaw) : null;
    if (startMs === null) continue;
    const endMs = endRaw ? parseTimeTagMs(endRaw) ?? undefined : undefined;

    const words: LyricWord[] = [];
    const spanMatches = [...inner.matchAll(/<span\b([^>]*)>([\s\S]*?)<\/span>([ \t\r\n]*)/gi)];
    for (let si = 0; si < spanMatches.length; si++) {
      const sp = spanMatches[si];
      const sAttrs = sp[1];
      if (/x-bg|metadata|role="x-translation"/i.test(sAttrs)) continue;
      const wBegin = sAttrs.match(/\bbegin="([^"]+)"/i)?.[1];
      const wEnd = sAttrs.match(/\bend="([^"]+)"/i)?.[1];
      const ws = wBegin ? parseTimeTagMs(wBegin) : null;
      const we = wEnd ? parseTimeTagMs(wEnd) : null;
      const rawWord = decodeXmlEntities(sp[2].replace(/<[^>]+>/g, ''));
      const trailingGap = si < spanMatches.length - 1 && (sp[3]?.length ?? 0) > 0;
      const wordText = rawWord.trim() ? (trailingGap && !/\s$/.test(rawWord) ? `${rawWord} ` : rawWord) : '';
      if (ws !== null && we !== null && wordText.trim()) {
        words.push({ startMs: ws, endMs: we, text: wordText });
      }
    }

    const plainText = decodeXmlEntities(inner.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();

    if (!plainText) continue;
    if (words.length > 0) hasWords = true;
    lines.push({
      startMs,
      ...(endMs !== undefined && { endMs }),
      text: plainText,
      ...(words.length > 0 && { words }),
    });
  }

  return { lines, wordSynced: hasWords };
}

/**
 * Finds the earliest repeated chorus hook from synced lyrics so Vibe can
 * offer an automatic `LYRICS` Best Part when YouTube heatmaps are absent.
 */
export function detectLyricsChorusBestPart(lines: LyricLine[], durationSec?: number): AutoBestPart | null {
  if (lines.length < 4) return null;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const normalized = lines.map(normOfLine);
  function normOfLine(l: LyricLine) {
    return norm(l.text);
  }

  const pairCounts = new Map<string, { firstIdx: number; count: number }>();
  for (let i = 0; i < normalized.length - 1; i++) {
    const a = normalized[i];
    const b = normalized[i + 1];
    if (a.length < 4 || b.length < 4) continue;
    const key = `${a}|${b}`;
    const existing = pairCounts.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      pairCounts.set(key, { firstIdx: i, count: 1 });
    }
  }

  const totalMs = durationSec && durationSec > 0 ? durationSec * 1000 : lines[lines.length - 1].startMs + 8000;
  const minAnchorMs = Math.min(18_000, Math.round(totalMs * 0.1));
  const maxAnchorMs = Math.round(totalMs * 0.72);

  let best: { idx: number; score: number } | null = null;
  for (const entry of pairCounts.values()) {
    if (entry.count < 2) continue;
    const lineStart = lines[entry.firstIdx].startMs;
    if (lineStart > maxAnchorMs) continue;
    const pastIntroBonus = lineStart >= minAnchorMs ? 1.5 : 0;
    const score = entry.count * 2 + pastIntroBonus;
    if (!best || score > best.score || (score === best.score && entry.firstIdx < best.idx)) {
      best = { idx: entry.firstIdx, score };
    }
  }

  if (!best) return null;
  const startLine = lines[best.idx];
  const endLine = lines[Math.min(lines.length - 1, best.idx + 3)];
  const endMs = endLine.endMs ?? endLine.startMs + 4000;
  return {
    startMs: startLine.startMs,
    ...(endMs > startLine.startMs + 2000 && { endMs }),
    source: 'lyrics',
    confidence: Math.min(1, best.score / 8),
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json, text/plain, */*' },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBetterLyrics(title: string, artist: string, durationSec?: number): Promise<LyricsResult | null> {
  const url = new URL('https://lyrics-api.boidu.dev/getLyrics');
  url.searchParams.set('s', title);
  url.searchParams.set('a', artist);
  if (durationSec && durationSec > 0) url.searchParams.set('d', String(Math.round(durationSec)));
  const res = await fetchWithTimeout(url.toString(), 4000);
  if (!res?.ok) return null;
  try {
    const json = (await res.json()) as { ttml?: string };
    if (!json.ttml) return null;
    const { lines, wordSynced } = parseTtml(json.ttml);
    if (!lines.length) return null;
    return { source: 'betterlyrics', synced: true, wordSynced, lines };
  } catch {
    return null;
  }
}

async function fetchLrclib(title: string, artist: string, durationSec?: number): Promise<LyricsResult | null> {
  const url = new URL('https://lrclib.net/api/search');
  url.searchParams.set('track_name', title);
  url.searchParams.set('artist_name', artist);
  const res = await fetchWithTimeout(url.toString(), 4500);
  if (!res?.ok) return null;
  try {
    const list = (await res.json()) as Array<{
      duration?: number;
      syncedLyrics?: string | null;
      plainLyrics?: string | null;
    }>;
    if (!Array.isArray(list) || !list.length) return null;
    const sorted = [...list].sort((a, b) => {
      const aSynced = a.syncedLyrics ? 0 : 1;
      const bSynced = b.syncedLyrics ? 0 : 1;
      if (aSynced !== bSynced) return aSynced - bSynced;
      if (durationSec) {
        return Math.abs((a.duration ?? durationSec) - durationSec) - Math.abs((b.duration ?? durationSec) - durationSec);
      }
      return 0;
    });
    const best = sorted[0];
    if (best.syncedLyrics) {
      const lines = parseLrc(best.syncedLyrics);
      if (lines.length) return { source: 'lrclib', synced: true, wordSynced: false, lines };
    }
    if (best.plainLyrics) {
      const lines = best.plainLyrics
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((text, idx) => ({ startMs: idx * 3000, text }));
      if (lines.length) return { source: 'lrclib', synced: false, wordSynced: false, lines };
    }
    return null;
  } catch {
    return null;
  }
}

export async function lookupLyrics(
  params: { title: string; artist: string; durationSec?: number },
  fallbackYtLyrics: () => Promise<string | null>,
): Promise<LyricsResult> {
  const { title, artist, durationSec } = params;
  const cleanTitle = title.replace(/\s*[\[(](?:official|lyrics?|audio|video|hd|4k)[^\])]*[\])]/gi, '').trim();

  const [better, lrc, ytText] = await Promise.all([
    fetchBetterLyrics(cleanTitle, artist, durationSec),
    fetchLrclib(cleanTitle, artist, durationSec),
    fallbackYtLyrics().catch(() => null),
  ]);

  if (better?.wordSynced) return better;
  if (better) return better;
  if (lrc?.synced) return lrc;
  if (lrc) return lrc;
  if (ytText) {
    const lines = ytText
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text, idx) => ({ startMs: idx * 3000, text }));
    if (lines.length) return { source: 'youtube', synced: false, wordSynced: false, lines };
  }
  return { source: 'none', synced: false, wordSynced: false, lines: [] };
}
