// What the page can ask the desktop app for: save a PDF, and documents opened with Writer.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('WriterDesktop', {
  printPdf: (name) => ipcRenderer.invoke('print-pdf', String(name || 'book')),
  // Documents opened with Writer from the computer ("Open with", double-click).
  takePendingFile: () => ipcRenderer.invoke('take-pending-file'),
  onOpenFile: (cb) => ipcRenderer.on('open-file', (e, f) => cb(f)),
});
