import { describe, expect, it } from 'vitest';
import { extractHeatmapBestPart, mapAlbumDetail, mapSearchResponse, upgradeArtworkUrl } from './innertubeMappers.js';

describe('innertube mappers', () => {
  it('upgrades googleusercontent artwork dimensions cleanly', () => {
    const src = 'https://lh3.googleusercontent.com/abc123=w120-h120-l90-rj';
    expect(upgradeArtworkUrl(src, 800)).toBe('https://lh3.googleusercontent.com/abc123=w800-h800-l90-rj');
  });

  it('groups flat ItemSection search results into typed shelves', () => {
    const mapped = mapSearchResponse('Linkin Park', {
      contents: [
        {
          type: 'MusicCardShelf',
          title: { text: 'Linkin Park' },
          subtitle: { text: 'Artist' },
          on_tap: { payload: { browseId: 'UCxgN32UVVztKAQd2HkXzBtw' } },
          contents: [{ id: 'kXYiU_JCYtU', title: 'Numb', item_type: 'song', duration: { seconds: 187 } }],
        },
        {
          type: 'ItemSection',
          contents: [{ id: 'kXYiU_JCYtU', title: 'Numb', item_type: 'song' }],
        },
        {
          type: 'ItemSection',
          contents: [{ id: 'MPREb_123', title: 'Meteora', item_type: 'album' }],
        },
      ],
    });
    expect(mapped.topResult?.kind).toBe('artist');
    expect(mapped.topTracks).toHaveLength(1);
    expect(mapped.shelves.map((s) => s.title)).toEqual(['Songs', 'Albums']);
  });

  it('fills inherited album artwork and strapline artist credits onto tracks', () => {
    const album = mapAlbumDetail('MPREb_1', {
      header: {
        title: { text: 'From Zero' },
        strapline_text_one: {
          text: 'Linkin Park',
          runs: [{ text: 'Linkin Park', endpoint: { payload: { browseId: 'UCxgN32UVVztKAQd2HkXzBtw' } } }],
        },
        thumbnail: [{ url: 'https://lh3.googleusercontent.com/art=w120-h120-l90-rj', width: 120 }],
      },
      contents: [{ id: 'vid1', title: 'From Zero (Intro)', item_type: 'song' }],
    });
    expect(album.artists).toEqual([{ id: 'UCxgN32UVVztKAQd2HkXzBtw', name: 'Linkin Park' }]);
    expect(album.tracks[0].artworkUrl).toContain('=w800-h800');
    expect(album.tracks[0].artists?.[0].name).toBe('Linkin Park');
  });

  it('extracts YouTube Most Replayed heatmap peak into an AutoBestPart', () => {
    const nextPayload = {
      frameworkUpdates: {
        entityBatchUpdate: {
          mutations: [
            {
              payload: {
                macroMarkersListEntity: {
                  markersList: {
                    markers: [
                      { startMillis: 0 },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
      heatMarkers: [
        { heatMarkerRenderer: { timeRangeStartMillis: 0, markerDurationMillis: 4000, heatMarkerIntensityScoreNormalized: 0.9 } },
        { heatMarkerRenderer: { timeRangeStartMillis: 48000, markerDurationMillis: 12000, heatMarkerIntensityScoreNormalized: 0.95 } },
        { heatMarkerRenderer: { timeRangeStartMillis: 92000, markerDurationMillis: 10000, heatMarkerIntensityScoreNormalized: 0.52 } },
      ],
    };
    const auto = extractHeatmapBestPart(nextPayload);
    expect(auto?.source).toBe('heatmap');
    expect(auto?.startMs).toBe(48000);
    expect(auto?.endMs).toBe(60000);
  });
});
