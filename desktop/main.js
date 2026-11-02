// Fablesmith for Windows and Mac. Runs the same app as the phone version, from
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
// The app was first called "Writer": keep its storage in the same folder, so nothing written
// before the name changed is left behind.
app.setPath('userData', path.join(app.getPath('appData'), 'Writer'));

// ---- Settings kept by the desktop app itself (where the sync folder is) ----
const CONFIG = () => path.join(app.getPath('userData'), 'writer-desktop.json');
function config() { try { return JSON.parse(fs.readFileSync(CONFIG(), 'utf8')); } catch (e) { return {}; } }
function saveConfig(c) { try { fs.writeFileSync(CONFIG(), JSON.stringify(c)); } catch (e) { /* ignore */ } }
const SYNC_NAME = 'Fablesmith sync.json';
const backupDir = () => path.join(app.getPath('documents'), 'Fablesmith', 'Backups');
// Write through a temporary file, so a crash never leaves half a file behind.
function writeSafely(file, text) {
  const tmp = file + '.saving';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

// Documents opened with Fablesmith (double-click, "Open with", or dropped on the icon).
const OPENABLE = /\.(docx|pdf|epub|txt|md|markdown|text|fountain|fdx)$/i;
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
    title: 'Fablesmith',
    autoHideMenuBar: true,
    icon: path.join(ROOT, 'icons', 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: true, preload: path.join(__dirname, 'preload.js') },
  });
  // Links to websites open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); shell.openExternal(url); } });
  win.loadURL('app://writer/index.html');
  // Before closing, give the app a moment to save, back up and sync.
  let closing = false;
  win.on('close', (e) => {
    if (closing) return;
    e.preventDefault();
    closing = true;
    const done = () => { if (!win.isDestroyed()) win.destroy(); };
    const timer = setTimeout(done, 6000);
    win.webContents.executeJavaScript('Promise.resolve(window.__writerBeforeClose && window.__writerBeforeClose()).then(()=>1,()=>1)')
      .then(() => { clearTimeout(timer); done(); }, () => { clearTimeout(timer); done(); });
  });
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
    // ---- Automatic backups: Documents/Fablesmith/Backups, one file a day, newest 14 kept ----
    ipcMain.handle('auto-backup', (e, name, text) => {
      const dir = backupDir();
      fs.mkdirSync(dir, { recursive: true });
      writeSafely(path.join(dir, path.basename(String(name))), String(text));
      const old = fs.readdirSync(dir).filter((f) => /^Fablesmith backup .*\.json$/.test(f)).sort().reverse().slice(14);
      old.forEach((f) => { try { fs.unlinkSync(path.join(dir, f)); } catch (err) { /* ignore */ } });
      return dir;
    });
    ipcMain.handle('backup-place', () => backupDir());
    ipcMain.handle('app-version', () => app.getVersion());
    ipcMain.handle('open-backups', () => { fs.mkdirSync(backupDir(), { recursive: true }); return shell.openPath(backupDir()); });
    // ---- Sync: a "Fablesmith sync.json" file in a folder that Drive/Dropbox/OneDrive copies ----
    ipcMain.handle('sync-pick', async (e) => {
      const win = BrowserWindow.fromWebContents(e.sender);
      const r = await dialog.showOpenDialog(win, { title: 'Choose a folder inside Google Drive, Dropbox or OneDrive', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return '';
      const c = config(); c.syncDir = r.filePaths[0]; saveConfig(c);
      return path.join(c.syncDir, SYNC_NAME);
    });
    ipcMain.handle('sync-label', () => { const c = config(); return c.syncDir ? path.join(c.syncDir, SYNC_NAME) : ''; });
    ipcMain.handle('sync-read', () => {
      const c = config();
      if (!c.syncDir) return '';
      const f = path.join(c.syncDir, SYNC_NAME);
      if (!fs.existsSync(c.syncDir)) throw new Error('The sync folder is missing: ' + c.syncDir);
      return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    });
    ipcMain.handle('sync-write', (e, text) => {
      const c = config();
      if (!c.syncDir) throw new Error('Sync is off.');
      writeSafely(path.join(c.syncDir, SYNC_NAME), String(text));
      return true;
    });
    ipcMain.handle('sync-forget', () => { const c = config(); delete c.syncDir; saveConfig(c); return true; });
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
