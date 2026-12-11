/// <reference types="vite/client" />

export interface VibeDesktopBridge {
  isMacApp: true;
  platform: string;
  openExternal?: (url: string) => Promise<void>;
  openYouTubeMusic(): Promise<void>;
  readClipboardText(): Promise<string>;
}

declare global {
  interface Window {
    vibeDesktop?: VibeDesktopBridge;
    cadenceDesktop?: VibeDesktopBridge;
  }
}
