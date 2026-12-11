/// <reference types="vite/client" />
import type { UpdateState } from './types';

export interface VibeDesktopBridge {
  isMacApp: true;
  platform: string;
  openExternal?: (url: string) => Promise<void>;
  openYouTubeMusic(): Promise<void>;
  readClipboardText(): Promise<string>;
  onOpenUpdates?: (listener: () => void) => () => void;
  onUpdateState?: (listener: (state: UpdateState) => void) => () => void;
}

declare global {
  interface Window {
    vibeDesktop?: VibeDesktopBridge;
    cadenceDesktop?: VibeDesktopBridge;
  }
}
