import { useQuery } from '@tanstack/react-query';
import { Bookmark, Disc3, LayoutGrid, ListMusic, Pause, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { useAuthStatus } from '@/components/ConnectDialog';
import { MediaCard } from '@/components/MediaCard';
import { Modal } from '@/components/Modal';
import { TrackRow } from '@/components/TrackRow';
import { VinylCrate, type VinylCrateItem } from '@/components/VinylCrate';
import { api, formatTime, itemArtistText } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { buildSavedBestPartEntries, formatRangeMs } from '@/state/bestPartsMath';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { MediaItem, SavedBestPartEntry } from '@/types';

export function LibraryPage() {
  const { tab = 'playlists' } = useParams();
  const navigate = useNavigate();
  const auth = useAuthStatus();

  const recent = useLibraryStore((s) => s.recentlyPlayed);
  const likedLocal = useLibraryStore((s) => s.likedTracks);
  const localPlaylists = useLibraryStore((s) => s.playlists);
  const bestPartsBySong = useLibraryStore((s) => s.bestPartsBySong);
  const bestPartTracks = useLibraryStore((s) => s.bestPartTracks);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const removeBestPart = useLibraryStore((s) => s.removeBestPart);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playing = usePlayerStore((s) => s.playing);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playBestPartEntries = usePlayerStore((s) => s.playBestPartEntries);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);

  const [creating, setCreating] = useState(false);
  const [crateView, setCrateView] = useState(false);
  const [name, setName] = useState('');

  const ytLiked = useQuery({
    queryKey: ['music', 'library', 'liked'],
    enabled: Boolean(auth.data?.signedIn) && tab === 'liked',
    queryFn: ({ signal }) => api.library('liked', signal),
    staleTime: 5 * 60_000,
  });

  const ytPlaylists = useQuery({
    queryKey: ['music', 'library', 'playlists'],
    enabled: Boolean(auth.data?.signedIn) && tab === 'playlists',
    queryFn: ({ signal }) => api.library('playlists', signal),
    staleTime: 5 * 60_000,
  });

  const mergedLiked = [
    ...likedLocal,
    ...(ytLiked.data?.items ?? []).filter((y) => !likedLocal.some((l) => l.id === y.id)),
  ];

  const allEntries = useMemo(
    () =>
      buildSavedBestPartEntries(bestPartsBySong, bestPartTracks, (id) =>
        recent.find((t) => t.id === id) ?? likedLocal.find((t) => t.id === id),
      ),
    [bestPartsBySong, bestPartTracks, recent, likedLocal],
  );

  // Group entries per song cleanly for the full Best Parts view while retaining flat index for aligned Next/Back playback
  const groupedBestParts = useMemo(() => {
    const groups: Array<{ track: MediaItem; items: Array<{ entry: SavedBestPartEntry; flatIndex: number }> }> = [];
    const byId = new Map<string, { track: MediaItem; items: Array<{ entry: SavedBestPartEntry; flatIndex: number }> }>();
    allEntries.forEach((entry, flatIndex) => {
      let grp = byId.get(entry.track.id);
      if (!grp) {
        grp = { track: entry.track, items: [] };
        byId.set(entry.track.id, grp);
        groups.push(grp);
      }
      grp.items.push({ entry, flatIndex });
    });
    return groups;
  }, [allEntries]);

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `relative pb-2.5 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'text-[var(--text-primary)] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[var(--text-primary)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div className="vibe-page-inner pt-20 flex flex-col gap-6 animate-fade-enter">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h1 className="vibe-heading text-[28px] md:text-[32px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">Library</h1>
          {tab === 'playlists' && (
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center rounded-full bg-white/[0.06] p-0.5" role="group" aria-label="Playlist layout">
                <button
                  type="button"
                  onClick={() => setCrateView(false)}
                  aria-pressed={!crateView}
                  title="Grid view"
                  className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors ${
                    !crateView ? 'bg-white/[0.14] text-white' : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  <LayoutGrid size={13} strokeWidth={1.5} />
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCrateView(true)}
                  aria-pressed={crateView}
                  title="3D Vinyl Crate view"
                  className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors ${
                    crateView ? 'bg-white/[0.14] text-white' : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  <Disc3 size={13} strokeWidth={1.5} />
                  <span>Crate</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-3.5 text-[12.5px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                <Plus size={14} strokeWidth={1.75} />
                <span>New playlist</span>
              </button>
            </div>
          )}
        </div>
        <nav
          aria-label="Library sections"
          className="flex items-center gap-6 border-b border-[var(--hairline)]"
        >
          <NavLink to="/library/playlists" className={tabClass}>
            Playlists
          </NavLink>
          <NavLink to="/library/best-parts" className={tabClass}>
            Saved moments{allEntries.length > 0 ? ` (${allEntries.length})` : ''}
          </NavLink>
          <NavLink to="/library/liked" className={tabClass}>
            Liked
          </NavLink>
          <NavLink to="/library/recent" className={tabClass}>
            Recently played
          </NavLink>
        </nav>
      </div>

        {tab === 'best-parts' && allEntries.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void playBestPartEntries(allEntries, 0, false)}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
            >
              <Play size={14} fill="currentColor" />
              <span>Play moments</span>
            </button>
            <button
              type="button"
              onClick={() => void playBestPartEntries(allEntries, 0, true)}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white/[0.07] text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/[0.13] transition-colors"
            >
              <Shuffle size={14} strokeWidth={1.5} />
              <span>Shuffle</span>
            </button>
          </div>
        )}

      {tab === 'playlists' && (
        <div className="flex flex-col gap-9">
          {allEntries.length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Saved moments</h2>
                <Link to="/library/best-parts" className="inline-flex h-8 items-center px-2 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                  See all
                </Link>
              </div>

              <div className="shelf-scroll flex gap-3 overflow-x-auto py-1 px-0.5 -mx-1">
                {allEntries.slice(0, 12).map((entry, idx) => {
                  const isHookActive =
                    currentTrack?.id === entry.track.id && currentTrack?.bestPartMeta?.partId === entry.part.id;
                  return (
                    <button
                      key={entry.part.id}
                      type="button"
                      onClick={() =>
                        isHookActive ? void togglePlay() : void playBestPartEntries(allEntries, idx, false)
                      }
                      className={`group flex flex-col gap-2 w-44 shrink-0 text-left rounded-xl p-1.5 transition-colors ${
                        isHookActive ? 'vibe-glass-lens' : 'hover:bg-[var(--bg-card)]'
                      }`}
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-xl">
                        <Artwork src={entry.track.artworkUrl} alt={entry.track.title} sizeClass="w-full h-full" className="rounded-xl" />
                        <span className="absolute left-2 top-2 rounded-full vibe-glass px-2 py-0.5 text-[10px] font-medium tabular-nums text-white">
                          {formatRangeMs(entry.part.startMs, entry.part.endMs)}
                        </span>
                        <span
                          className={`absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)] shadow-lg transition-[opacity,transform] duration-150 ${
                            isHookActive ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                          }`}
                        >
                          {isHookActive && playing ? (
                            <Pause size={15} fill="currentColor" />
                          ) : (
                            <Play size={15} fill="currentColor" className="ml-0.5" />
                          )}
                        </span>
                      </div>
                      <div className="min-w-0 px-0.5">
                        <div className="truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                          {entry.part.label || entry.track.title}
                        </div>
                        <div className="truncate text-[12px] text-[var(--text-secondary)]">
                          {entry.part.label ? `${entry.track.title} · ` : ''}
                          {itemArtistText(entry.track)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {auth.data?.signedIn && ytPlaylists.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] px-4 py-3 text-[13px]">
              <span className="text-[var(--text-secondary)]">
                {ytPlaylists.error instanceof Error ? ytPlaylists.error.message : 'Could not load YouTube playlists.'}
              </span>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="h-8 rounded-full bg-white/[0.07] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/[0.13] transition-colors"
              >
                Reconnect
              </button>
            </div>
          )}

          {auth.data?.signedIn && ytPlaylists.isPending && (
            <p className="text-[13px] text-[var(--text-muted)]">Loading your YouTube playlists…</p>
          )}

          {crateView ? (
            <VinylCrate
              items={[
                ...localPlaylists.map<VinylCrateItem>((pl) => ({
                  id: pl.id,
                  title: pl.name,
                  subtitle: `${pl.tracks.length} ${pl.tracks.length === 1 ? 'song' : 'songs'}`,
                  artworkUrl: pl.tracks[0]?.artworkUrl,
                  to: `/playlist/${encodeURIComponent(pl.id)}`,
                })),
                ...(ytPlaylists.data?.items ?? []).map<VinylCrateItem>((pl) => ({
                  id: pl.id,
                  title: pl.title,
                  subtitle: pl.subtitle || 'YouTube Playlist',
                  artworkUrl: pl.artworkUrl,
                  to: `/playlist/${encodeURIComponent(pl.id)}`,
                })),
              ]}
            />
          ) : (
          <div className="vibe-auto-grid">
            {localPlaylists.map((pl) => (
              <Link
                key={pl.id}
                to={`/playlist/${encodeURIComponent(pl.id)}`}
                className="group flex flex-col gap-2 rounded-xl p-1 -m-1 hover:bg-[var(--bg-card)] transition-colors"
              >
                {pl.tracks[0]?.artworkUrl ? (
                  <Artwork src={pl.tracks[0].artworkUrl} alt={pl.name} sizeClass="w-full aspect-square" className="rounded-xl" />
                ) : (
                  <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-[var(--bg-card)] border border-[var(--hairline)] text-[var(--text-muted)]">
                    <ListMusic size={28} strokeWidth={1.5} />
                  </div>
                )}
                <div>
                  <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">{pl.name}</div>
                  <div className="truncate text-[12px] text-[var(--text-secondary)]">
                    {pl.tracks.length} {pl.tracks.length === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              </Link>
            ))}

            {(ytPlaylists.data?.items ?? []).map((item) => (
              <MediaCard key={item.id} item={item} />
            ))}
          </div>
          )}

          {!auth.data?.signedIn && !localPlaylists.length && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--bg-card)] px-5 py-4">
              <div className="text-[13px] text-[var(--text-secondary)]">
                Sign in with Google to bring in your YouTube playlists.
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="h-9 rounded-full bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                Continue with Google
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'best-parts' && (
        <div className="flex flex-col gap-4">
          {!groupedBestParts.length ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-8 text-center flex flex-col items-center gap-3">
              <Bookmark size={28} strokeWidth={1.5} className="text-[var(--text-secondary)]" />
              <div className="text-[15px] font-medium text-[var(--text-primary)]">No saved moments yet</div>
              <p className="text-[13px] text-[var(--text-secondary)] max-w-md">
                Tap the bookmark icon in the player while listening to save your favorite parts of any song.
              </p>
            </div>
          ) : (
            <>
              <div className="text-[13px] tabular-nums text-[var(--text-secondary)]">
                {groupedBestParts.length} {groupedBestParts.length === 1 ? 'song' : 'songs'} · {allEntries.length}{' '}
                {allEntries.length === 1 ? 'moment' : 'moments'}
              </div>

              <div className="vibe-bestparts-grid">
                {groupedBestParts.map(({ track, items }) => (
                  <div
                    key={track.id}
                    className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <Artwork src={track.artworkUrl} alt={track.title} sizeClass="size-14" className="rounded-xl" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium text-[var(--text-primary)]">{track.title}</div>
                        <div className="truncate text-[12px] text-[var(--text-secondary)]">{itemArtistText(track)}</div>
                      </div>
                      {track.durationSec !== undefined && track.durationSec > 0 && (
                        <span className="shrink-0 text-[12px] tabular-nums text-[var(--text-muted)]">
                          {formatTime(track.durationSec)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5 border-t border-[var(--hairline)] pt-2.5">
                      {items.map(({ entry, flatIndex }) => {
                        const isHookActive =
                          currentTrack?.id === track.id && currentTrack?.bestPartMeta?.partId === entry.part.id;
                        const label =
                          entry.part.label ||
                          (entry.totalPartsInSong <= 1 ? 'Saved moment' : `Moment ${entry.partNumberInSong}`);
                        return (
                          <div
                            key={entry.part.id}
                            className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 transition-colors ${
                              isHookActive
                                ? 'vibe-glass-lens'
                                : 'bg-[var(--bg-page)]/65 hover:bg-white/6'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                isHookActive
                                  ? void togglePlay()
                                  : void playBestPartEntries(allEntries, flatIndex, false)
                              }
                              className="flex flex-1 min-h-10 min-w-0 items-center gap-2.5 py-1 text-left"
                            >
                              <span
                                className={`flex size-7 shrink-0 items-center justify-center rounded-full ${
                                  isHookActive
                                    ? 'bg-[var(--accent-solid)] text-[var(--accent-ink)]'
                                    : 'bg-white/10 text-[var(--text-primary)] group-hover:bg-[var(--accent-solid)] group-hover:text-[var(--accent-ink)]'
                                } transition-colors`}
                              >
                                {isHookActive && playing ? (
                                  <Pause size={12} fill="currentColor" />
                                ) : (
                                  <Play size={12} fill="currentColor" className="ml-0.5" />
                                )}
                              </span>
                              <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                {label}
                              </span>
                            </button>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="rounded-md bg-white/8 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                                {formatRangeMs(entry.part.startMs, entry.part.endMs)}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeBestPart(track.id, entry.part.id)}
                                aria-label={`Remove ${label}`}
                                className="flex size-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-white/10 hover:text-red-400 transition-colors"
                              >
                                <Trash2 size={13} strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'liked' && (
        <div className="flex flex-col gap-4">
          {auth.data?.signedIn && ytLiked.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--bg-card)] px-4 py-3 text-[13px]">
              <span className="text-[var(--text-secondary)]">
                {ytLiked.error instanceof Error ? ytLiked.error.message : 'Could not load liked songs.'}
              </span>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="h-8 rounded-full bg-white/[0.07] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-white/[0.13] transition-colors"
              >
                Reconnect
              </button>
            </div>
          )}

          {auth.data?.signedIn && ytLiked.isPending && (
            <p className="text-[13px] text-[var(--text-muted)]">Loading your liked songs…</p>
          )}

          {mergedLiked.length > 0 ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
                <p className="text-[13px] text-[var(--text-secondary)] tabular-nums">
                  {mergedLiked.length} {mergedLiked.length === 1 ? 'song' : 'songs'}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void playTrack(mergedLiked[0], mergedLiked)}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--accent-solid)] px-5 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
                  >
                    <Play size={14} strokeWidth={1.5} fill="currentColor" />
                    <span>Play</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const shuffled = [...mergedLiked].sort(() => Math.random() - 0.5);
                      void playTrack(shuffled[0], shuffled);
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-white/[0.07] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/[0.13] transition-colors"
                  >
                    <Shuffle size={14} strokeWidth={1.5} />
                    <span>Shuffle</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col">
                {mergedLiked.map((track, idx) => (
                  <TrackRow key={track.id} track={track} index={idx} contextQueue={mergedLiked} />
                ))}
              </div>
            </div>
          ) : !ytLiked.isPending ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-[var(--bg-card)] px-5 py-4">
              <p className="text-[13px] text-[var(--text-secondary)]">
                {auth.data?.signedIn
                  ? 'No liked songs found on this account yet.'
                  : 'No liked songs yet. Sign in with Google to load your YouTube likes.'}
              </p>
              {!auth.data?.signedIn && (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="h-9 rounded-full bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors"
                >
                  Continue with Google
                </button>
              )}
            </div>
          ) : null}
        </div>
      )}

      {tab === 'recent' && (
        <div className="flex flex-col">
          {recent.length > 0 ? (
            recent.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} contextQueue={recent} />
            ))
          ) : (
            <p className="text-[14px] text-[var(--text-muted)]">Play any track to build listening history.</p>
          )}
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="Create playlist">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const pl = createPlaylist(name);
            setName('');
            setCreating(false);
            viewNavigate(navigate, `/playlist/${encodeURIComponent(pl.id)}`);
          }}
          className="flex flex-col gap-4"
        >
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            placeholder="Playlist name"
            className="h-10 w-full rounded-xl bg-[var(--bg-page)] border border-[var(--hairline-strong)] px-3.5 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="h-9 rounded-lg px-4 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-raised)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 rounded-lg bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
