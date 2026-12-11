import { describe, expect, it, vi } from 'vitest';
import {
  cleanArtistName,
  fetchGoogleLikedTracks,
  fetchGooglePlaylistDetail,
  fetchGooglePlaylists,
  parseIsoDurationSec,
} from './youtubeDataApi.js';

describe('youtubeDataApi helpers', () => {
  it('parses ISO-8601 YouTube durations accurately', () => {
    expect(parseIsoDurationSec('PT3M42S')).toBe(222);
    expect(parseIsoDurationSec('PT1H2M5S')).toBe(3725);
    expect(parseIsoDurationSec('PT45S')).toBe(45);
    expect(parseIsoDurationSec('PT0S')).toBeUndefined();
    expect(parseIsoDurationSec(undefined)).toBeUndefined();
  });

  it('strips auto-generated - Topic suffix from channel titles', () => {
    expect(cleanArtistName('Daft Punk - Topic')).toBe('Daft Punk');
    expect(cleanArtistName('Radiohead')).toBe('Radiohead');
  });

  it('maps user playlists and liked tracks from YouTube Data API v3', async () => {
    const mockFetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      const url = new URL(typeof input === 'string' ? input : input.toString());
      if (url.pathname.endsWith('/playlists') && url.searchParams.get('mine') === 'true') {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'PLabc123',
                snippet: {
                  title: 'Late Night Drive',
                  thumbnails: { high: { url: 'https://i.ytimg.com/vi/x/hqdefault.jpg' } },
                },
                contentDetails: { itemCount: 14 },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith('/videos') && url.searchParams.get('myRating') === 'like') {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'vid1',
                snippet: {
                  title: 'Instant Crush',
                  channelId: 'UC123',
                  channelTitle: 'Daft Punk - Topic',
                  thumbnails: { maxres: { url: 'https://i.ytimg.com/vi/vid1/maxresdefault.jpg' } },
                },
                contentDetails: { duration: 'PT5M37S' },
              },
              {
                id: 'vid2',
                snippet: { title: 'Deleted video', channelTitle: '' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const playlists = await fetchGooglePlaylists('token-abc', mockFetch);
    expect(playlists).toHaveLength(1);
    expect(playlists[0]).toMatchObject({
      id: 'PLabc123',
      kind: 'playlist',
      title: 'Late Night Drive',
      subtitle: '14 songs · YouTube',
    });

    const liked = await fetchGoogleLikedTracks('token-abc', mockFetch);
    expect(liked).toHaveLength(1);
    expect(liked[0]).toMatchObject({
      id: 'vid1',
      kind: 'song',
      title: 'Instant Crush',
      subtitle: 'Daft Punk',
      durationSec: 337,
    });
  });

  it('fetches private or unlisted playlist tracks with batched durations', async () => {
    const mockFetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      const url = new URL(typeof input === 'string' ? input : input.toString());
      if (url.pathname.endsWith('/playlists')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'PLpriv',
                snippet: { title: 'Private Mix', channelTitle: 'Alex', thumbnails: {} },
                contentDetails: { itemCount: 1 },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith('/playlistItems')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                snippet: { title: 'Midnight City', videoOwnerChannelTitle: 'M83 - Topic' },
                contentDetails: { videoId: 'm83vid' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.pathname.endsWith('/videos')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'm83vid',
                snippet: { title: 'Midnight City', channelId: 'UCm83', channelTitle: 'M83 - Topic' },
                contentDetails: { duration: 'PT4M3S' },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const detail = await fetchGooglePlaylistDetail('token-abc', 'VLPLpriv', mockFetch);
    expect(detail?.id).toBe('PLpriv');
    expect(detail?.title).toBe('Private Mix');
    expect(detail?.tracks).toHaveLength(1);
    expect(detail?.tracks[0]?.durationSec).toBe(243);
    expect(detail?.tracks[0]?.subtitle).toBe('M83');
  });
});
