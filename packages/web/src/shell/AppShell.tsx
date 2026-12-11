import { useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { ConnectDialog } from '@/components/ConnectDialog';
import { ShortcutsDialog } from '@/components/ShortcutsDialog';
import { UpdateDialog, useUpdateStatus } from '@/components/UpdateDialog';
import { viewNavigate } from '@/lib/viewTransition';
import { useLibraryStore, usePlayerStore } from '@/state/store';
import { applyTypographyToDocument } from '@/state/typography';
import { FloatingHeader } from './FloatingHeader';
import { NavDrawerMobile } from './NavDrawerMobile';
import { NowPlayingOverlay } from './NowPlayingOverlay';
import { PlayerDock } from './PlayerDock';
import { SideDrawer } from './SideDrawer';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const navigate = useNavigate();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const typography = useLibraryStore((s) => s.typography);
  const setUpdateModalOpen = usePlayerStore((s) => s.setUpdateModalOpen);
  useUpdateStatus();

  useEffect(() => {
    const bridge = typeof window !== 'undefined' ? window.vibeDesktop : undefined;
    if (!bridge?.onOpenUpdates) return;
    return bridge.onOpenUpdates(() => setUpdateModalOpen(true));
  }, [setUpdateModalOpen]);

  useEffect(() => {
    applyTypographyToDocument(typography);
  }, [typography]);

  const focusSearch = () => {
    viewNavigate(navigate, '/search');
    window.setTimeout(() => searchInputRef.current?.focus(), 80);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        focusSearch();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        const lib = useLibraryStore.getState();
        lib.setSidebarCollapsed(!lib.sidebarCollapsed);
        return;
      }

      if (inInput) return;

      const ps = usePlayerStore.getState();
      const lib = useLibraryStore.getState();

      if (e.code === 'Space') {
        e.preventDefault();
        void ps.togglePlay();
      } else if (e.key === '/') {
        e.preventDefault();
        focusSearch();
      } else if (e.key.toLowerCase() === 'f' && ps.currentTrack) {
        ps.setFullScreen(!ps.fullScreen);
      } else if (e.key.toLowerCase() === 'l') {
        ps.toggleSidePanel('lyrics');
      } else if (e.key.toLowerCase() === 'e') {
        ps.toggleSidePanel('eq');
      } else if (e.key.toLowerCase() === 'b' && ps.currentTrack) {
        const durMs = Math.round((ps.duration || ps.currentTrack.durationSec || 0) * 1000);
        lib.saveBestPart(ps.currentTrack, { startMs: Math.round(ps.currentTime * 1000) }, durMs);
        ps.toggleSidePanel('best-parts');
      } else if (e.key.toLowerCase() === 'm') {
        lib.toggleMute();
      } else if (e.key.toLowerCase() === 'v') {
        void ps.toggleVideoMode();
      } else if (e.key.toLowerCase() === 'n') {
        void ps.nextTrack(false);
      } else if (e.key.toLowerCase() === 'p') {
        void ps.prevTrack();
      } else if (e.key === 'ArrowRight') {
        ps.seekTo(ps.currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        ps.seekTo(Math.max(0, ps.currentTime - 5));
      } else if (e.key === '?') {
        setShortcutsOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--bg-page)]">
      {/* Left: Auto-Responsive Obsidian Collection Rail */}
      <Sidebar onOpenShortcuts={() => setShortcutsOpen(true)} />

      {/* Center Stage: Container-Query Aware Header + Viewport + Player Dock */}
      <div className="vibe-stage relative flex flex-1 flex-col min-w-0 overflow-hidden">
        <FloatingHeader
          onOpenMobileDrawer={() => setMobileDrawerOpen(true)}
          searchInputRef={searchInputRef}
        />

        <main id="main-scroll" className="vibe-page-container relative flex-1 overflow-y-auto overflow-x-hidden pb-32">
          <Outlet />
        </main>

        <PlayerDock />
      </div>

      {/* Right: Responsive Studio Panel (Docked >= 1240px, Floating Sheet < 1240px) */}
      <SideDrawer />

      {/* Narrow Screen Native Modal Scroll-Snap Navigation Drawer */}
      <NavDrawerMobile
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <NowPlayingOverlay />
      <ConnectDialog />
      <UpdateDialog />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
