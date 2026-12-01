const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopWidget', {
  isElectron: true,
  toggleAlwaysOnTop: () => ipcRenderer.invoke('toggle-always-on-top'),
  setMiniMode: (enabled, exactHeight) => ipcRenderer.send('set-mini-mode', { enabled: Boolean(enabled), exactHeight }),
  setContentHeight: (exactHeight) => ipcRenderer.send('set-content-height', exactHeight),
  getBounds: () => ipcRenderer.invoke('get-window-bounds'),
  setBounds: (bounds) => ipcRenderer.send('set-window-bounds', bounds),
  hideToTray: () => ipcRenderer.send('hide-to-tray'),
  fetchLiveNews: () => ipcRenderer.invoke('fetch-live-news'),
  fetchLiveTraffic: () => ipcRenderer.invoke('fetch-live-traffic'),
  fetchCctvStatuses: () => ipcRenderer.invoke('fetch-cctv-statuses'),
  onToggleMiniMode: (callback) => {
    ipcRenderer.on('toggle-mini-mode', (_event, enabled) => callback(enabled));
  },
  onBoundsChanged: (callback) => {
    ipcRenderer.on('window-bounds-changed', (_event, bounds) => callback(bounds));
  }
});
