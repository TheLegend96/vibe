import { describe, expect, it } from 'vitest';
import { detectLyricsChorusBestPart, parseLrc, parseTimeTagMs, parseTtml } from './lyricsService.js';

describe('lyrics parsers and auto chorus', () => {
  it('parses LRC timestamps and computes endMs boundaries', () => {
    const lrc = `
[ti:Numb]
[00:12.50]I'm tired of being what you want me to be
[00:17.00]Feeling so faithless
    `;
    const lines = parseLrc(lrc);
    expect(lines).toEqual([
      { startMs: 12_500, endMs: 17_000, text: "I'm tired of being what you want me to be" },
      { startMs: 17_000, text: 'Feeling so faithless' },
    ]);
  });

  it('parses word-synced TTML spans cleanly and preserves inter-tag spacing', () => {
    const ttml = `<tt><body><div>
      <p begin="0:21.500" end="0:25.000">
        <span begin="0:21.500" end="0:22.100">Hello </span>
        <span begin="0:22.100" end="0:23.000">world</span>
      </p>
      <p begin="0:25.500" end="0:28.000">
        <span begin="0:25.500" end="0:25.900">It</span> <span begin="0:25.900" end="0:26.400">starts</span> <span begin="0:26.400" end="0:26.900">with</span> <span begin="0:26.900" end="0:27.400">one</span>
      </p>
    </div></body></tt>`;
    const result = parseTtml(ttml);
    expect(result.wordSynced).toBe(true);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0].words).toEqual([
      { startMs: 21_500, endMs: 22_100, text: 'Hello ' },
      { startMs: 22_100, endMs: 23_000, text: 'world' },
    ]);
    expect(result.lines[1].words?.map((w) => w.text).join('')).toBe('It starts with one');
  });

  it('handles seconds and hh:mm:ss time tags', () => {
    expect(parseTimeTagMs('1:02.05')).toBe(62_050);
    expect(parseTimeTagMs('01:02:03.250')).toBe(3_723_250);
    expect(parseTimeTagMs('42.5s')).toBe(42_500);
  });

  it('detects repeated chorus hooks for auto Best Part suggestions', () => {
    const lines = [
      { startMs: 10_000, endMs: 14_000, text: 'Verse line opening the song' },
      { startMs: 25_000, endMs: 29_000, text: 'I tried so hard and got so far' },
      { startMs: 29_000, endMs: 33_000, text: 'But in the end it does not matter' },
      { startMs: 45_000, endMs: 49_000, text: 'Second verse lines continue' },
      { startMs: 65_000, endMs: 69_000, text: 'I tried so hard and got so far' },
      { startMs: 69_000, endMs: 73_000, text: 'But in the end it does not matter' },
    ];
    const auto = detectLyricsChorusBestPart(lines, 180);
    expect(auto?.source).toBe('lyrics');
    expect(auto?.startMs).toBe(25_000);
  });
});
