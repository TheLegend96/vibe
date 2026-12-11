import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Home,
  Library,
  Menu,
  Search,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuthStatus, UserAvatar } from '@/components/ConnectDialog';
import { api, isDesktopApp } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { usePlayerStore } from '@/state/store';

interface FloatingHeaderProps {
  onOpenMobileDrawer: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

const NAV_ITEMS = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/new', label: 'New', icon: Flame },
  { to: '/library/playlists', label: 'Library', icon: Library },
  { to: '/search', label: 'Search', icon: Search },
] as const;

export function FloatingHeader({ onOpenMobileDrawer, searchInputRef }: FloatingHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isSearchPage = location.pathname === '/search';

  const auth = useAuthStatus();
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const desktop = isDesktopApp();

  const [draftQuery, setDraftQuery] = useState(searchParams.get('q') ?? '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    setDraftQuery(searchParams.get('q') ?? '');
  }, [searchParams]);

  const suggestQuery = useQuery({
    queryKey: ['suggest', draftQuery],
    enabled: isSearchPage && focused && draftQuery.trim().length > 1,
    queryFn: ({ signal }) => api.suggest(draftQuery.trim(), signal),
    staleTime: 60_000,
  });

  const submitSearch = (q: string) => {
    const trimmed = q.trim();
    setFocused(false);
    viewNavigate(navigate, trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitSearch(draftQuery);
  };

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex flex-col">
      {/* Dedicated top window-drag strip that NEVER wraps interactive buttons below it */}
      {desktop && <div className="pointer-events-auto h-3 w-full app-drag" aria-hidden="true" />}

      <div className={`flex items-center justify-between gap-2 px-4 ${desktop ? 'pt-0.5' : 'pt-3.5'}`}>
        {/* Left: Mobile Drawer Button + Back/Forward Pill (pure interactive, zero app-drag ancestor) */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0 app-no-drag">
          {desktop && <div className="md:hidden w-16 h-10 app-drag shrink-0" aria-hidden="true" />}
          <button
            type="button"
            onClick={onOpenMobileDrawer}
            aria-label="Open navigation menu"
            className="md:hidden flex size-10 items-center justify-center rounded-full vibe-glass text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Menu size={17} strokeWidth={1.5} />
          </button>

          <div className="flex items-center rounded-full vibe-glass p-0.5">
            <button
              type="button"
              onClick={() => viewNavigate(navigate, -1)}
              aria-label="Go back"
              className="flex size-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors"
            >
              <ChevronLeft size={16} strokeWidth={1.5} />
            </button>
            <span className="h-4 w-px bg-white/10" aria-hidden="true" />
            <button
              type="button"
              onClick={() => viewNavigate(navigate, 1)}
              aria-label="Go forward"
              className="flex size-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/10 transition-colors"
            >
              <ChevronRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Left empty window-drag zone */}
        <div className={desktop ? 'pointer-events-auto flex-1 min-w-2 h-10 app-drag' : 'flex-1 min-w-2'} aria-hidden="true" />

        {/* Center: Primary Destinations OR Search Field (zero app-drag ancestor) */}
        <div className="pointer-events-auto min-w-0 flex justify-center shrink-0 max-w-xl app-no-drag">
          {isSearchPage ? (
            <div className="relative w-[min(440px,48cqi)] min-w-[220px]">
              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-2 h-11 px-3.5 rounded-full vibe-glass focus-within:border-white/30 transition-colors"
              >
                <Search size={15} strokeWidth={1.5} className="shrink-0 text-[var(--text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={draftQuery}
                  onFocus={() => setFocused(true)}
                  onBlur={() => window.setTimeout(() => setFocused(false), 160)}
                  onChange={(e) => setDraftQuery(e.currentTarget.value)}
                  placeholder="Search"
                  aria-label="Search music"
                  className="h-full w-full min-w-0 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                {draftQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setDraftQuery('');
                      submitSearch('');
                      searchInputRef.current?.focus();
                    }}
                    className="flex size-8 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-white/10"
                  >
                    <X size={14} strokeWidth={1.5} />
                  </button>
                )}
              </form>

              {focused && (suggestQuery.data?.suggestions?.length ?? 0) > 0 && (
                <ul className="absolute left-0 right-0 top-13 rounded-2xl vibe-glass p-1.5">
                  {suggestQuery.data!.suggestions.map((text) => (
                    <li key={text}>
                      <button
                        type="button"
                        onMouseDown={() => {
                          setDraftQuery(text);
                          submitSearch(text);
                        }}
                        className="flex w-full min-h-9 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                      >
                        <Search size={13} strokeWidth={1.5} className="text-[var(--text-muted)] shrink-0" />
                        <span className="truncate">{text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <nav
              aria-label="Primary navigation"
              className="flex items-center gap-1 rounded-full vibe-glass p-1"
            >
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  title={label}
                  aria-label={label}
                  className={({ isActive }) =>
                    `vibe-header-nav-link inline-flex items-center justify-center gap-1.5 h-9 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                      isActive
                        ? 'vibe-glass-lens text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/8'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon size={15} strokeWidth={1.5} className={isActive ? 'text-white shrink-0' : 'shrink-0'} aria-hidden="true" />
                      <span className="vibe-header-nav-label">{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          )}
        </div>

        {/* Right empty window-drag zone */}
        <div className={desktop ? 'pointer-events-auto flex-1 min-w-2 h-10 app-drag' : 'flex-1 min-w-2'} aria-hidden="true" />

        {/* Right: Account Status Pill Only (zero app-drag ancestor) */}
        <div className="pointer-events-auto flex items-center gap-2 shrink-0 app-no-drag">
          {isSearchPage && (
            <NavLink
              to="/home"
              aria-label="Back to Home"
              title="Home"
              className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-full vibe-glass text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Home size={15} strokeWidth={1.5} />
              <span className="vibe-header-nav-label">Home</span>
            </NavLink>
          )}

          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            title={auth.data?.signedIn ? `Account: ${auth.data.name}` : 'Sign in'}
            aria-label={auth.data?.signedIn ? `Account: ${auth.data.name}` : 'Sign in'}
            className="inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-full vibe-glass text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            {auth.data?.signedIn ? (
              <>
                {auth.data.avatarUrl ? (
                  <UserAvatar src={auth.data.avatarUrl} name={auth.data.name} sizeClass="size-5" textClass="text-[10px]" />
                ) : (
                  <UserCheck size={15} strokeWidth={1.5} className="text-white shrink-0" />
                )}
                <span className="vibe-auth-label max-w-28 truncate text-[var(--text-primary)]">{auth.data.name}</span>
              </>
            ) : (
              <>
                <User size={15} strokeWidth={1.5} className="shrink-0" />
                <span className="vibe-auth-label">Sign in</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
