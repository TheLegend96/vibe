import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, List, Play, Shuffle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { TrackRow } from '@/components/TrackRow';
import { api, itemArtistText } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { useLibraryStore, usePlayerStore } from '@/state/store';

export function PlaylistPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const localPlaylists = useLibraryStore((s) => s.playlists);
  const removeFromPlaylist = useLibraryStore((s) => s.removeFromPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const isLocal = id.startsWith('local-');
  const localPlaylist = isLocal ? localPlaylists.find((p) => p.id === id) : undefined;

  const query = useQuery({
    queryKey: ['music', 'playlist', id],
    enabled: Boolean(id) && !isLocal,
    queryFn: ({ signal }) => api.playlist(id, signal),
    staleTime: 10 * 60_000,
  });

  const title = isLocal ? (localPlaylist?.name ?? 'Playlist') : query.data?.title ?? '';
  const artwork = isLocal ? localPlaylist?.tracks[0]?.artworkUrl : query.data?.artworkUrl;
  const tracks = isLocal ? (localPlaylist?.tracks ?? []) : (query.data?.tracks ?? []);
  const subtitle = isLocal ? `${tracks.length} songs · Local playlist` : query.data?.subtitle;

  if (!isLocal && query.isPending) {
    return (
      <div className="vibe-page-inner pt-24">
        <div className="h-44 rounded-2xl bg-[var(--bg-card)]" />
      </div>
    );
  }

  return (
    <div className="vibe-page-inner pt-20 flex flex-col gap-8 animate-fade-enter">
      <div className="flex flex-col sm:flex-row gap-7 items-start sm:items-end pt-3">
        <Artwork
          src={artwork}
          alt={title}
          eager
          sizeClass="size-52 sm:size-60 md:size-64"
          className="rounded-2xl shadow-[0_24px_64px_rgba(0,0,0,0.5)] shrink-0"
        />
        <div className="flex flex-col gap-2.5 min-w-0 flex-1">
          <h1 className="vibe-heading text-[30px] md:text-[38px] tracking-tight text-[var(--text-primary)] leading-tight">
            {title}
          </h1>
          {subtitle && <p className="text-[14px] text-[var(--text-secondary)]">{subtitle}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!tracks.length}
                onClick={() => void playTrack(tracks[0], tracks)}
                className="inline-flex items-center gap-2 h-9 px-5 rounded-full bg-[var(--accent-solid)] text-[13px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-40"
              >
                <Play size={14} strokeWidth={1.5} fill="currentColor" />
                <span>Play</span>
              </button>
              <button
                type="button"
                disabled={!tracks.length}
                onClick={() => {
                  const shuffled = [...tracks].sort(() => Math.random() - 0.5);
                  void playTrack(shuffled[0], shuffled);
                }}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white/[0.06] border border-[var(--hairline)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/[0.11] disabled:opacity-40 transition-colors"
              >
                <Shuffle size={14} strokeWidth={1.5} />
                <span>Shuffle</span>
              </button>
              {isLocal && localPlaylist && (
                <button
                  type="button"
                  onClick={() => {
                    deletePlaylist(localPlaylist.id);
                    viewNavigate(navigate, '/library/playlists');
                  }}
                  aria-label="Delete playlist"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-[var(--hairline)] text-[13px] text-[var(--text-secondary)] hover:text-red-400 hover:bg-white/6"
                >
                  <Trash2 size={14} strokeWidth={1.5} />
                  <span>Delete</span>
                </button>
              )}
            </div>

            {tracks.length > 0 && (
              <div
                role="group"
                aria-label="Track view mode"
                className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--hairline)] p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <List size={15} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={`flex size-8 items-center justify-center rounded-full transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-[var(--bg-raised)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <LayoutGrid size={15} strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {tracks.length > 0 ? (
        viewMode === 'list' ? (
          <div className="flex flex-col">
            {tracks.map((track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                track={track}
                index={idx}
                contextQueue={tracks}
                onRemove={isLocal && localPlaylist ? () => removeFromPlaylist(localPlaylist.id, track.id) : undefined}
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {tracks.map((track, idx) => (
              <button
                key={`${track.id}-${idx}`}
                type="button"
                onClick={() => void playTrack(track, tracks)}
                className="group flex flex-col gap-2 text-left rounded-xl p-2 hover:bg-[var(--bg-card)] transition-colors"
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--bg-card)]">
                  <Artwork src={track.artworkUrl} alt={track.title} sizeClass="w-full h-full" className="rounded-xl" />
                  <span className="absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-[var(--accent-ink)] opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all shadow-lg">
                    <Play size={14} strokeWidth={1.75} fill="currentColor" className="ml-0.5" />
                  </span>
                </div>
                <div className="min-w-0 px-0.5">
                  <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">{track.title}</p>
                  <p className="truncate text-[12px] text-[var(--text-secondary)]">{itemArtistText(track)}</p>
                </div>
              </button>
            ))}
          </div>
        )
      ) : (
        <p className="text-[14px] text-[var(--text-muted)]">
          No tracks in this playlist yet. Use any track menu to add songs here.
        </p>
      )}
    </div>
  );
}
