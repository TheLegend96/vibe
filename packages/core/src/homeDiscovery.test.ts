import type { Innertube } from 'youtubei.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearHomeDiscoveryCaches,
  dedupeShelves,
  fetchHomePage,
  parseTasteSeeds,
  pickTimeSpotlight,
} from './homeDiscovery.js';

describe('homeDiscovery engine', () => {
  beforeEach(() => {
    clearHomeDiscoveryCaches();
  });

  it('parses, validates, deduplicates, and caps taste seeds safely', () => {
    const raw = JSON.stringify([
      { id: 'e9lapdvLSGw', title: 'Main Title (From "Star Wars")' },
      { id: 'e9lapdvLSGw', title: 'Duplicate' },
      { id: 'invalid', title: 'Bad ID' },
      { id: 'VY6HTMLGfSM', title: 'God of War III Overture' },
    ]);
    expect(parseTasteSeeds(raw)).toEqual([
      { id: 'e9lapdvLSGw', title: 'Main Title (From "Star Wars")' },
      { id: 'VY6HTMLGfSM', title: 'God of War III Overture' },
    ]);
    expect(parseTasteSeeds('not-json')).toEqual([]);
  });

  it('picks contextual time-of-day spotlight moods', () => {
    expect(pickTimeSpotlight(8).moodId).toBe('commute');
    expect(pickTimeSpotlight(14).moodId).toBe('focus');
    expect(pickTimeSpotlight(19).moodId).toBe('feel-good');
    expect(pickTimeSpotlight(23).moodId).toBe('relax');
  });

  it('deduplicates repeated shelf titles and duplicate items cleanly', () => {
    const out = dedupeShelves([
      {
        id: 's1',
        title: 'Quick picks',
        layout: 'list',
        items: [
          { id: 'a1', kind: 'song', title: 'Song A' },
          { id: 'a1', kind: 'song', title: 'Song A dup' },
        ],
      },
      {
        id: 's2',
        title: 'quick picks',
        layout: 'list',
        items: [{ id: 'b1', kind: 'song', title: 'Song B' }],
      },
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]?.items.map((i) => i.id)).toEqual(['a1']);
  });

  it('builds personalized, mood, and endless Decades/Genre shelves across cursors', async () => {
    const fakeSong = (id: string, title: string) => ({
      type: 'MusicResponsiveListItem',
      item_type: 'song',
      id,
      title,
      artists: [{ name: 'Artist', channel_id: 'UC1234567890' }],
    });

    const fakePlaylist = (id: string, title: string) => ({
      type: 'MusicTwoRowItem',
      item_type: 'playlist',
      id,
      title,
      subtitle: 'Playlist',
    });

    const makeHomeFeed = (pageNum: number) => ({
      sections: [
        {
          header: { title: { text: `Hits Page ${pageNum}` } },
          contents: [fakePlaylist(`VLPLp${pageNum}`, `Playlist ${pageNum}`)],
        },
      ],
      has_continuation: pageNum < 3,
      getContinuation: async () => makeHomeFeed(pageNum + 1),
      applyFilter: async (filter: string) => ({
        sections: [
          {
            header: { title: { text: `${filter} Mixes` } },
            contents: [fakePlaylist(`VLPLf_${filter}`, `${filter} Daily`)],
          },
        ],
        has_continuation: false,
      }),
    });

    const mockYt = {
      music: {
        getHomeFeed: vi.fn(async () => makeHomeFeed(1)),
        getExplore: vi.fn(async () => ({
          sections: [
            {
              contents: [
                {
                  type: 'MusicNavigationButton',
                  button_text: 'Decades',
                  endpoint: { payload: { browseId: 'FEmusic_moods_and_genres_category', params: 'decParams' } },
                },
              ],
            },
          ],
        })),
        getRelated: vi.fn(async (id: string) => ({
          contents: [
            {
              header: { title: { text: 'You might also like' } },
              contents: [fakeSong(`${id}_r1`, 'Rel Track 1'), fakeSong(`${id}_r2`, 'Rel Track 2')],
            },
            {
              header: { title: { text: 'Similar artists' } },
              contents: [{ type: 'MusicTwoRowItem', item_type: 'artist', id: 'UCabc', title: 'Hans Zimmer' }],
            },
          ],
        })),
        getUpNext: vi.fn(async () => ({
          contents: [fakeSong('up1', 'Up Next Song')],
        })),
      },
      actions: {
        execute: vi.fn(async (_path: string, args: { params?: string }) => ({
          sections: [
            {
              header: { title: { text: args.params === 'decParams' ? '2010s' : 'Mood Shelf' } },
              contents: [fakePlaylist(`VLPL_${args.params}`, 'Era Mix')],
            },
          ],
        })),
      },
    } as unknown as Innertube;

    const p0 = await fetchHomePage(mockYt, {
      mood: 'all',
      cursor: 0,
      hour: 22,
      seeds: [
        { id: 'e9lapdvLSGw', title: 'Main Title' },
        { id: 'VY6HTMLGfSM', title: 'God of War III Overture' },
      ],
    });
    expect(p0.hasMore).toBe(true);
    expect(p0.nextCursor).toBe('1');
    expect(p0.shelves.some((s) => s.title === 'Quick picks for you')).toBe(true);
    expect(p0.shelves.some((s) => s.title === 'Because you listened to God of War III Overture')).toBe(true);
    expect(p0.shelves.some((s) => s.title.startsWith('Late night chill'))).toBe(true);

    const p1 = await fetchHomePage(mockYt, { mood: 'all', cursor: 1 });
    expect(p1.hasMore).toBe(true);
    expect(p1.shelves.some((s) => s.title === 'Decades · 2010s')).toBe(true);
    expect(p1.shelves.some((s) => s.title === 'Hits Page 3')).toBe(true);

    const decadesMode = await fetchHomePage(mockYt, { mood: 'decades', cursor: 0 });
    expect(decadesMode.activeMood).toBe('decades');
    expect(decadesMode.shelves.some((s) => s.title === '2010s')).toBe(true);

    const commuteMode = await fetchHomePage(mockYt, { mood: 'commute', cursor: 0 });
    expect(commuteMode.activeMood).toBe('commute');
    expect(commuteMode.shelves.some((s) => s.title === 'Commute Mixes')).toBe(true);
  });
});
