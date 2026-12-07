/// <reference types="vite/client" />

export interface VibeDesktopBridge {
  isMacApp: true;
  platform: string;
  signInYouTube(): Promise<{ ok: true; cookie: string } | { ok: false; cancelled?: boolean; error?: string }>;
  signOutYouTubeSession(): Promise<void>;
}

declare global {
  interface Window {
    vibeDesktop?: VibeDesktopBridge;
    cadenceDesktop?: VibeDesktopBridge;
  }
}
