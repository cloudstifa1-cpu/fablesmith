// The only thing the page can ask the desktop app for: save the pages as a PDF.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('WriterDesktop', {
  printPdf: (name) => ipcRenderer.invoke('print-pdf', String(name || 'book')),
});
