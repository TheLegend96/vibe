import { useQuery } from '@tanstack/react-query';
import { Play, Shuffle, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router';
import { Artwork } from '@/components/Artwork';
import { TrackRow } from '@/components/TrackRow';
import { api } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { useLibraryStore, usePlayerStore } from '@/state/store';

export function PlaylistPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const playTrack = usePlayerStore((s) => s.playTrack);
  const localPlaylists = useLibraryStore((s) => s.playlists);
  const removeFromPlaylist = useLibraryStore((s) => s.removeFromPlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);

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
      <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end pt-2">
        <Artwork src={artwork} alt={title} eager sizeClass="size-44" className="rounded-2xl" />
        <div className="flex flex-col gap-2 min-w-0 flex-1">
          <h1 className="vibe-heading text-[28px] md:text-[34px] tracking-tight text-[var(--text-primary)]">{title}</h1>
          {subtitle && <p className="text-[13px] text-[var(--text-secondary)]">{subtitle}</p>}
          <div className="flex items-center gap-2 pt-2">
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
              className="inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[var(--bg-raised)] border border-[var(--hairline-strong)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-white/10 disabled:opacity-40"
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
        </div>
      </div>

      {tracks.length > 0 ? (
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
        <p className="text-[14px] text-[var(--text-muted)]">
          No tracks in this playlist yet. Use any track menu to add songs here.
        </p>
      )}
    </div>
  );
}
