import { Bookmark, Play } from 'lucide-react';
import { Link } from 'react-router';
import { itemArtistText } from '@/lib/api';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import type { MediaItem } from '@/types';
import { Artwork } from './Artwork';

export function routeForItem(item: MediaItem): string {
  switch (item.kind) {
    case 'artist':
      return `/artist/${encodeURIComponent(item.id)}`;
    case 'album':
      return `/album/${encodeURIComponent(item.id)}`;
    case 'playlist':
      return `/playlist/${encodeURIComponent(item.id)}`;
    default:
      return item.album?.id ? `/album/${encodeURIComponent(item.album.id)}` : `/search?q=${encodeURIComponent(item.title)}`;
  }
}

export function MediaCard({ item, contextQueue }: { item: MediaItem; contextQueue?: MediaItem[] }) {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const currentId = usePlayerStore((s) => s.currentTrack?.id);
  const savedCount = useLibraryStore((s) => s.bestPartsBySong[item.id]?.length ?? 0);

  const isArtist = item.kind === 'artist';
  const isPlayable = item.kind === 'song' || item.kind === 'video';
  const isCurrent = currentId === item.id;
  const subtitle = isArtist ? (item.subtitle || 'Artist') : itemArtistText(item) || item.subtitle || '';

  const cover = (
    <div className="relative aspect-square w-full overflow-hidden">
      <Artwork
        src={item.artworkUrl}
        alt={item.title}
        round={isArtist}
        sizeClass="w-full h-full"
        className={`${isArtist ? 'rounded-full' : 'rounded-xl'} transition-transform duration-300 ease-out group-hover:scale-[1.03]`}
      />
      {savedCount > 0 && !isArtist && (
        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 backdrop-blur-md border border-white/12 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[var(--accent)]">
          <Bookmark size={9} fill="currentColor" />
          {savedCount}
        </span>
      )}
      {isPlayable && (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void playTrack(item, contextQueue);
          }}
          aria-label={`Play ${item.title}`}
          className={`absolute right-2.5 bottom-2.5 flex size-9 items-center justify-center rounded-full bg-[var(--accent-solid)] text-white shadow-lg transition-[opacity,transform,background-color] duration-150 hover:bg-[var(--accent-hover)] ${
            isCurrent
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100'
          }`}
        >
          <Play size={16} strokeWidth={1.5} fill="currentColor" className="ml-0.5" />
        </button>
      )}
    </div>
  );

  if (isPlayable) {
    return (
      <div
        onClick={() => void playTrack(item, contextQueue)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            void playTrack(item, contextQueue);
          }
        }}
        className={`group flex flex-col gap-2 w-44 shrink-0 text-left cursor-pointer rounded-xl p-1.5 -m-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
          isCurrent ? 'bg-[var(--bg-raised)]' : 'hover:bg-[var(--bg-card)]'
        }`}
      >
        {cover}
        <div className="min-w-0 px-0.5">
          <div className={`truncate text-[14px] font-medium ${isCurrent ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
            {item.title}
          </div>
          {subtitle && <div className="truncate text-[12px] text-[var(--text-secondary)] mt-0.5">{subtitle}</div>}
        </div>
      </div>
    );
  }

  return (
    <Link
      to={routeForItem(item)}
      className="group flex flex-col gap-2 w-44 shrink-0 text-left rounded-xl p-1.5 -m-1.5 hover:bg-[var(--bg-card)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
    >
      {cover}
      <div className={`min-w-0 px-0.5 ${isArtist ? 'text-center' : ''}`}>
        <div className="truncate text-[14px] font-medium text-[var(--text-primary)]">{item.title}</div>
        {subtitle && <div className="truncate text-[12px] text-[var(--text-secondary)] mt-0.5">{subtitle}</div>}
      </div>
    </Link>
  );
}
