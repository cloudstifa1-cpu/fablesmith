// Writer for Windows and Mac. Runs the same app as the phone version, from
// files packed inside the program (no internet needed, nothing is uploaded).
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

// A private app:// address gives the app normal storage (IndexedDB) for books and notes.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

const ROOT = path.join(__dirname, 'app');

// Documents opened with Writer (double-click, "Open with", or dropped on the icon).
const OPENABLE = /\.(docx|pdf|epub|txt|md|markdown|text)$/i;
let pendingFile = null;
function readDoc(p) {
  try {
    const st = fs.statSync(p);
    if (!st.isFile() || st.size > 40 * 1024 * 1024) return null;
    return { name: path.basename(p), data: fs.readFileSync(p).toString('base64') };
  } catch (e) { return null; }
}
function openDoc(p) {
  const f = readDoc(p);
  if (!f) return;
  const w = BrowserWindow.getAllWindows()[0];
  if (w && !w.webContents.isLoading()) { w.webContents.send('open-file', f); if (w.isMinimized()) w.restore(); w.focus(); }
  else pendingFile = f;
}
const argFile = (argv) => argv.slice(1).find((a) => OPENABLE.test(a) && !a.startsWith('--'));
app.on('open-file', (e, p) => { e.preventDefault(); if (app.isReady()) openDoc(p); else pendingFile = readDoc(p); });

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 900, minHeight: 600,
    backgroundColor: '#000000',
    title: 'Writer',
    autoHideMenuBar: true,
    icon: path.join(ROOT, 'icons', 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true, preload: path.join(__dirname, 'preload.js') },
  });
  // Links to websites open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); shell.openExternal(url); } });
  win.loadURL('app://writer/index.html');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (e, argv) => {
    const f = argFile(argv);
    if (f) { openDoc(f); return; }
    const w = BrowserWindow.getAllWindows()[0]; if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
  { const f = argFile(process.argv); if (f) pendingFile = readDoc(f); }
  app.whenReady().then(() => {
    protocol.handle('app', (req) => {
      const { pathname } = new URL(req.url);
      const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
      if (!file.startsWith(ROOT)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' }]));
    } else {
      Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'editMenu' }, { role: 'viewMenu' }]));
    }
    ipcMain.handle('take-pending-file', () => { const f = pendingFile; pendingFile = null; return f; });
    // Export as PDF: print the laid-out pages (page size comes from the book's page setup).
    ipcMain.handle('print-pdf', async (e, name) => {
      const win = BrowserWindow.fromWebContents(e.sender);
      const data = await e.sender.printToPDF({ preferCSSPageSize: true, printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
      const safe = name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'book';
      const r = await dialog.showSaveDialog(win, { defaultPath: safe + '.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (r.canceled || !r.filePath) return false;
      fs.writeFileSync(r.filePath, data);
      return true;
    });
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
