/// <reference types="vite/client" />

export interface VibeDesktopBridge {
  isMacApp: true;
  platform: string;
  openYouTubeMusic(): Promise<void>;
  readClipboardText(): Promise<string>;
}

declare global {
  interface Window {
    vibeDesktop?: VibeDesktopBridge;
    cadenceDesktop?: VibeDesktopBridge;
  }
}
