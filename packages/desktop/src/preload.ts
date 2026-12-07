import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('vibeDesktop', {
  isMacApp: true,
  platform: process.platform,
  signInYouTube: () => ipcRenderer.invoke('vibe:yt-sign-in'),
  signOutYouTubeSession: () => ipcRenderer.invoke('vibe:yt-sign-out'),
});
