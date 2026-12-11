import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

contextBridge.exposeInMainWorld('vibeDesktop', {
  isMacApp: true,
  platform: process.platform,
  openExternal: (url: string) => ipcRenderer.invoke('vibe:open-external', url),
  openYouTubeMusic: () => ipcRenderer.invoke('vibe:open-yt-music'),
  readClipboardText: () => ipcRenderer.invoke('vibe:read-clipboard'),
  onOpenUpdates: (listener: () => void) => {
    const handler = () => listener();
    ipcRenderer.on('vibe:open-updates', handler);
    return () => ipcRenderer.removeListener('vibe:open-updates', handler);
  },
  onUpdateState: (listener: (state: unknown) => void) => {
    const handler = (_event: IpcRendererEvent, state: unknown) => listener(state);
    ipcRenderer.on('vibe:update-state', handler);
    return () => ipcRenderer.removeListener('vibe:update-state', handler);
  },
});
