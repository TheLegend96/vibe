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
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { useAuthStatus, UserAvatar } from '@/components/ConnectDialog';
import { isDesktopApp } from '@/lib/api';
import { viewNavigate } from '@/lib/viewTransition';
import { usePlayerStore } from '@/state/store';

interface FloatingHeaderProps {
  onOpenMobileDrawer: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

const NAV_ITEMS = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/new', label: 'New', icon: Flame },
  { to: '/library/playlists', label: 'Library', icon: Library },
  { to: '/search', label: 'Search', icon: Search },
] as const;

export function FloatingHeader({ onOpenMobileDrawer }: FloatingHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const auth = useAuthStatus();
  const setAuthModalOpen = usePlayerStore((s) => s.setAuthModalOpen);
  const desktop = isDesktopApp();
  const isWindowsDesktop = desktop && typeof window !== 'undefined' && window.vibeDesktop?.platform === 'win32';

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

          <div className="flex items-center gap-0.5">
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

        {/* Center: Primary Destinations (always consistent across pages) */}
        <div className="pointer-events-auto min-w-0 flex justify-center shrink-0 max-w-xl app-no-drag">
          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-1 rounded-full vibe-glass p-1"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const isLibraryLink = to.startsWith('/library');
              return (
                <NavLink
                  key={to}
                  to={to}
                  title={label}
                  aria-label={label}
                  className={({ isActive }) => {
                    const active = isActive || (isLibraryLink && location.pathname.startsWith('/library'));
                    return `vibe-header-nav-link inline-flex items-center justify-center gap-1.5 h-8 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'vibe-glass-lens text-white'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/8'
                    }`;
                  }}
                >
                  {({ isActive }) => {
                    const active = isActive || (isLibraryLink && location.pathname.startsWith('/library'));
                    return (
                      <>
                        <Icon
                          size={15}
                          strokeWidth={1.5}
                          className={
                            active
                              ? 'text-[#a78bfa] drop-shadow-[0_0_6px_rgba(167,139,250,0.38)] shrink-0'
                              : 'shrink-0'
                          }
                          aria-hidden="true"
                        />
                        <span className="vibe-header-nav-label">{label}</span>
                      </>
                    );
                  }}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Right empty window-drag zone */}
        <div className={desktop ? 'pointer-events-auto flex-1 min-w-2 h-10 app-drag' : 'flex-1 min-w-2'} aria-hidden="true" />

        {/* Right: Account Status Pill Only (zero app-drag ancestor) */}
        <div className={`pointer-events-auto flex items-center gap-2 shrink-0 app-no-drag ${isWindowsDesktop ? 'pr-36' : ''}`}>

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
