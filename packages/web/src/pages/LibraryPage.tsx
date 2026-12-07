import { useQuery } from '@tanstack/react-query';
import { Bookmark, ListMusic, Pause, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, NavLink, useNavigate, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { useAuthStatus } from '@/components/ConnectDialog';
import { MediaCard } from '@/components/MediaCard';
import { Modal } from '@/components/Modal';
import { TrackRow } from '@/components/TrackRow';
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
  const playBestPartEntries = usePlayerStore((s) => s.playBestPartEntries);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  const [creating, setCreating] = useState(false);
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
    `rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
      isActive ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div className="vibe-page-inner pt-20 flex flex-col gap-8 animate-fade-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <h1 className="vibe-heading text-[32px] tracking-tight text-[var(--text-primary)]">Library</h1>
          <nav
            aria-label="Library sections"
            className="flex items-center gap-1 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)] p-1"
          >
            <NavLink to="/library/playlists" className={tabClass}>
              Playlists
            </NavLink>
            <NavLink to="/library/best-parts" className={tabClass}>
              Best parts{allEntries.length > 0 ? ` (${allEntries.length})` : ''}
            </NavLink>
            <NavLink to="/library/liked" className={tabClass}>
              Liked
            </NavLink>
            <NavLink to="/library/recent" className={tabClass}>
              Recently Played
            </NavLink>
          </nav>
        </div>

        {tab === 'playlists' && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10"
          >
            <Plus size={14} strokeWidth={1.5} />
            <span>New playlist</span>
          </button>
        )}

        {tab === 'best-parts' && allEntries.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void playBestPartEntries(allEntries, 0, false)}
              className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              <Play size={14} fill="currentColor" />
              <span>Play hooks</span>
            </button>
            <button
              type="button"
              onClick={() => void playBestPartEntries(allEntries, 0, true)}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10 transition-colors"
            >
              <Shuffle size={14} strokeWidth={1.5} />
              <span>Shuffle</span>
            </button>
          </div>
        )}
      </div>

      {tab === 'playlists' && (
        <div className="flex flex-col gap-9">
          {/* Best parts horizontal shelf on Library Playlists view */}
          {allEntries.length > 0 && (
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bookmark size={16} strokeWidth={1.75} className="text-[var(--accent)]" />
                  <h2 className="vibe-heading text-[19px] tracking-tight text-[var(--text-primary)]">Best parts</h2>
                </div>
                <Link to="/library/best-parts" className="inline-flex h-8 items-center px-2 text-[12px] font-medium text-[var(--accent)] hover:underline">
                  Show all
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
                        isHookActive ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-card)]'
                      }`}
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-xl">
                        <Artwork src={entry.track.artworkUrl} alt={entry.track.title} sizeClass="w-full h-full" className="rounded-xl" />
                        <span className="absolute left-2 top-2 rounded-full bg-black/75 backdrop-blur-md border border-white/12 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[var(--accent)]">
                          {formatRangeMs(entry.part.startMs, entry.part.endMs)}
                        </span>
                        <span
                          className={`absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-white shadow-lg transition-[opacity,transform] duration-150 ${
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
                        <div className={`truncate text-[13.5px] font-medium ${isHookActive ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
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
        </div>
      )}

      {tab === 'best-parts' && (
        <div className="flex flex-col gap-4">
          {!groupedBestParts.length ? (
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--hairline)] p-8 text-center flex flex-col items-center gap-3">
              <Bookmark size={28} strokeWidth={1.5} className="text-[var(--accent)]" />
              <div className="text-[15px] font-medium text-[var(--text-primary)]">No saved verses or hooks yet</div>
              <p className="text-[13px] text-[var(--text-secondary)] max-w-md">
                While listening to any track, click <strong className="text-[var(--text-primary)] font-medium">Mark</strong> in the player bar (or press <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-mono">B</kbd>) to bookmark its best part here.
              </p>
            </div>
          ) : (
            <>
              <div className="text-[13px] tabular-nums text-[var(--text-secondary)]">
                {groupedBestParts.length} {groupedBestParts.length === 1 ? 'song' : 'songs'} · {allEntries.length}{' '}
                {allEntries.length === 1 ? 'saved hook' : 'saved hooks'}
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
                          (entry.totalPartsInSong <= 1 ? 'Saved part' : `Part ${entry.partNumberInSong}`);
                        return (
                          <div
                            key={entry.part.id}
                            className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 transition-colors ${
                              isHookActive
                                ? 'bg-[var(--accent-soft)] border border-[var(--accent)]/40'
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
                                    ? 'bg-[var(--accent-solid)] text-white'
                                    : 'bg-white/10 text-[var(--text-primary)] group-hover:bg-[var(--accent-solid)] group-hover:text-white'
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
                              <span className="rounded-md bg-white/8 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--accent)]">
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
        <div className="flex flex-col">
          {mergedLiked.length > 0 ? (
            mergedLiked.map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} contextQueue={mergedLiked} />
            ))
          ) : (
            <p className="text-[14px] text-[var(--text-muted)]">No liked songs yet.</p>
          )}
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
              className="h-9 rounded-lg bg-[var(--accent-solid)] px-4 text-[13px] font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
