// What the page can ask the desktop app for: save a PDF, and documents opened with Fablesmith.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('WriterDesktop', {
  printPdf: (name) => ipcRenderer.invoke('print-pdf', String(name || 'book')),
  // Documents opened with Fablesmith from the computer ("Open with", double-click).
  takePendingFile: () => ipcRenderer.invoke('take-pending-file'),
  onOpenFile: (cb) => ipcRenderer.on('open-file', (e, f) => cb(f)),
  // Automatic backups and the sync file.
  autoBackup: (name, text) => ipcRenderer.invoke('auto-backup', name, text),
  backupPlace: () => ipcRenderer.invoke('backup-place'),
  appVersion: () => ipcRenderer.invoke('app-version'),
  openBackups: () => ipcRenderer.invoke('open-backups'),
  syncPick: (mode) => ipcRenderer.invoke('sync-pick', mode),
  syncLabel: () => ipcRenderer.invoke('sync-label'),
  syncRead: () => ipcRenderer.invoke('sync-read'),
  syncWrite: (text) => ipcRenderer.invoke('sync-write', text),
  syncForget: () => ipcRenderer.invoke('sync-forget'),
});
