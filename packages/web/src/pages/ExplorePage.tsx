import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { ShelfSection } from '@/components/ShelfSection';
import { api } from '@/lib/api';

const HOME_MOOD_LINK_MAP: Record<string, string> = {
  chill: 'relax',
  relax: 'relax',
  commute: 'commute',
  focus: 'focus',
  energize: 'energize',
  workout: 'workout',
  party: 'party',
  romance: 'romance',
  'feel good': 'feel-good',
  sleep: 'sleep',
  decades: 'decades',
};

export function ExplorePage() {
  const query = useQuery({
    queryKey: ['music', 'explore'],
    queryFn: ({ signal }) => api.explore(signal),
    staleTime: 5 * 60_000,
  });

  return (
    <div className="vibe-page-inner pt-20 pb-28 flex flex-col gap-11 animate-fade-enter">
      <h1 className="vibe-heading text-[34px] md:text-[42px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">
        New
      </h1>

      {query.isPending && (
        <div className="flex flex-col gap-8">
          <div className="flex gap-5 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="size-44 shrink-0 rounded-xl bg-[var(--bg-card)]" />
            ))}
          </div>
        </div>
      )}

      {query.data?.shelves.map((shelf) => (
        <ShelfSection key={shelf.id} shelf={shelf} />
      ))}

      {(query.data?.moods?.length ?? 0) > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">Moods and genres</h2>
          <div className="vibe-moods-grid">
            {query.data!.moods.slice(0, 24).map((mood) => {
              const homeMood = HOME_MOOD_LINK_MAP[mood.title.trim().toLowerCase()];
              const target = homeMood
                ? `/home?mood=${encodeURIComponent(homeMood)}`
                : `/search?q=${encodeURIComponent(mood.title)}`;
              return (
                <Link
                  key={mood.id}
                  to={target}
                  className="flex items-center h-12 px-4 rounded-xl bg-[var(--bg-card)] border border-[var(--hairline)] text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)] hover:border-[var(--hairline-strong)] transition-colors truncate"
                >
                  <span className="truncate">{mood.title}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
