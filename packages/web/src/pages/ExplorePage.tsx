import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { ShelfSection } from '@/components/ShelfSection';
import { api } from '@/lib/api';

type ExploreRegion = 'worldwide' | 'india' | 'usa';

const REGION_OPTIONS: Array<{ id: ExploreRegion; label: string }> = [
  { id: 'worldwide', label: 'Worldwide' },
  { id: 'india', label: 'India' },
  { id: 'usa', label: 'USA' },
];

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

const HIDDEN_MOOD_RE = /\b(hanukkah|chanukah|christmas|kwanzaa|holiday|ramadan|diwali|seasonal)\b/i;

const MOOD_TONES = [
  'from-[#1e2636] to-[#12141a]',
  'from-[#262034] to-[#131218]',
  'from-[#1b2926] to-[#111514]',
  'from-[#2d2224] to-[#151213]',
  'from-[#28241b] to-[#141310]',
  'from-[#20242d] to-[#121317]',
];

export function ExplorePage() {
  const [region, setRegion] = useState<ExploreRegion>('worldwide');
  const query = useQuery({
    queryKey: ['music', 'explore', region],
    queryFn: ({ signal }) => api.explore(region, signal),
    staleTime: 5 * 60_000,
  });

  const curatedMoods = (query.data?.moods ?? [])
    .filter((m) => !HIDDEN_MOOD_RE.test(m.title))
    .slice(0, 20);

  return (
    <div className="vibe-page-inner pt-20 pb-28 flex flex-col gap-11 animate-fade-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="vibe-heading text-[28px] md:text-[32px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">
          New
        </h1>
        <div className="inline-flex items-center rounded-full bg-white/[0.06] p-0.5" role="group" aria-label="New music region">
          {REGION_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRegion(opt.id)}
              aria-pressed={region === opt.id}
              className={`h-8 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
                region === opt.id
                  ? 'bg-white/[0.14] text-white'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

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

      {curatedMoods.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="vibe-heading text-[22px] md:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
            Moods and genres
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {curatedMoods.map((mood, idx) => {
              const homeMood = HOME_MOOD_LINK_MAP[mood.title.trim().toLowerCase()];
              const target = homeMood
                ? `/home?mood=${encodeURIComponent(homeMood)}`
                : `/search?q=${encodeURIComponent(mood.title)}`;
              const cover = mood.artworkUrl;
              const tone = MOOD_TONES[idx % MOOD_TONES.length];

              return (
                <Link
                  key={mood.id}
                  to={target}
                  className={`group relative flex h-24 items-end overflow-hidden rounded-2xl border border-[var(--hairline)] bg-gradient-to-br ${tone} p-3.5 hover:border-[var(--hairline-strong)] transition-all`}
                >
                  {cover && (
                    <img
                      src={cover}
                      alt=""
                      className="pointer-events-none absolute -right-3 -bottom-2 size-20 rounded-xl object-cover rotate-[14deg] opacity-75 shadow-[0_8px_20px_rgba(0,0,0,0.6)] transition-transform duration-300 ease-out group-hover:rotate-[8deg] group-hover:scale-105 group-hover:opacity-95"
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent" />
                  <span className="relative z-10 truncate pr-10 text-[14.5px] font-semibold tracking-tight text-white">
                    {mood.title}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
