import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('vibeDesktop', {
  isMacApp: true,
  platform: process.platform,
  openExternal: (url: string) => ipcRenderer.invoke('vibe:open-external', url),
  openYouTubeMusic: () => ipcRenderer.invoke('vibe:open-yt-music'),
  readClipboardText: () => ipcRenderer.invoke('vibe:read-clipboard'),
});
