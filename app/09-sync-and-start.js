  // ---- Backups and sync, in the background ----
  let syncDirty = false, syncTimer = null, currentFlush = null, syncError = '';
  function markChanged() {
    syncDirty = true;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => backgroundSync('changes'), 30e3);
  }
  // Any change to books, chapters, entries or shared settings counts.
  for (const name of ['createBook', 'createBookFrom', 'deleteBook', 'createChapter', 'updateChapter', 'deleteChapter', 'moveChapter', 'reorderChapters',
    'createNote', 'updateNote', 'restoreTrash', 'purgeTrash', 'importAll']) {
    const fn = DB[name];
    DB[name] = function () { const r = fn.apply(DB, arguments); Promise.resolve(r).then(markChanged, () => {}); return r; };
  }
  { const ub = DB.updateBook; DB.updateBook = function (id, ch) { const r = ub.apply(DB, arguments); if (!(ch && ch.quiet)) Promise.resolve(r).then(markChanged, () => {}); return r; }; }
  { const ss = DB.setSetting; DB.setSetting = function (k) { const r = ss.apply(DB, arguments); if (!Sync.LOCAL_KEY.test(k)) Promise.resolve(r).then(markChanged, () => {}); return r; }; }

  let syncRunning = null;
  async function backgroundSync(why) {
    if (!Sync.available) return null;
    if (syncRunning) {
      if (why !== 'now' && why !== 'close') return syncRunning;
      try { await syncRunning; } catch (e) { /* run again below */ }
      if (syncRunning) return syncRunning;
    }
    syncRunning = (async () => {
      clearTimeout(syncTimer);
      try { if (currentFlush) await currentFlush(); } catch (e) { /* keep going */ }
      const wasDirty = syncDirty;
      syncDirty = false;
      try { if (why === 'start' || why === 'now' || wasDirty) await Sync.autoBackup(why === 'now'); } catch (e) { console.error(e); }
      let stats = null;
      try {
        stats = await Sync.syncNow();
        syncError = '';
      } catch (e) { syncError = e.message || String(e); console.error(e); }
      if (stats && stats.conflicts.length && !stats.changed) toast('"' + stats.conflicts[0] + '" was changed on both devices. The newest is shown; the other is in Version history.');
      if (stats && stats.changed && why !== 'now') {
        route();
        if (stats.conflicts.length) toast('"' + stats.conflicts[0] + '" was changed on both devices. The newest is shown; the other is in Version history.');
        else toast('Updated with changes from your other device.');
      }
      return stats;
    })();
    try { return await syncRunning; } finally { syncRunning = null; }
  }
  self.__writerBeforeClose = () => backgroundSync('close');
  self.__writerResume = () => backgroundSync('visible');

  // ---- Backups and sync (#/sync) ----
  async function showSync(token) {
    const [label, place, lastSync, lastBackup] = await Promise.all([Sync.label(), Sync.backupPlace(), DB.getSetting('sync:last'), DB.getSetting('backup:last')]);
    if (stale(token)) return;
    setBar({ title: 'Backups and sync', back: () => goBack('#/') });
    const ago = (t) => t ? relTime(t) : 'not yet';
    const section = (title, ...kids) => h('section', { class: 'sync-card' }, h('h2', null, title), ...kids);
    const manual = [
      h('button', { class: 'btn secondary', onclick: async () => {
        const d = await DB.exportAll();
        download('Fablesmith backup ' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(d), 'application/json', { backup: true });
      } }, icon('download'), 'Save a backup file'),
      h('button', { class: 'btn secondary', onclick: restoreBackup }, icon('upload'), 'Restore a backup'),
    ];
    if (!Sync.available) {
      view.replaceChildren(section('Backups',
        h('p', null, 'Save a backup file now and then, and keep it somewhere safe like Google Drive or email. Automatic backups and sync work in the Fablesmith app for Windows, Mac and Android.'),
        h('div', { class: 'btn-row' }, ...manual)));
      return;
    }
    const phone = Sync.kind === 'android';
    const status = h('p', { class: 'sync-status' });
    const showStatus = () => {
      status.replaceChildren(label
        ? h('span', null, h('b', null, 'On. '), 'Sync file: ', h('code', null, label), h('br'), 'Last synced ' + ago(lastSyncNow || lastSync) + '.', syncError ? h('span', { class: 'err' }, h('br'), syncError) : null)
        : h('span', null, h('b', null, 'Off. '), 'Your writing stays on this ' + (phone ? 'phone' : 'computer') + ' only.'));
    };
    let lastSyncNow = 0;
    showStatus();
    const steps = phone
      ? h('ol', { class: 'sync-steps' },
        h('li', null, 'On your computer, open Fablesmith, choose ', h('b', null, 'Backups and sync'), ', and pick a folder inside Google Drive, Dropbox or OneDrive. Fablesmith puts a file called ', h('b', null, 'Fablesmith sync.json'), ' there.'),
        h('li', null, 'Wait a minute for it to upload, then tap ', h('b', null, 'Use the sync file from my computer'), ' below and pick that file in Drive (or Dropbox or OneDrive).'),
        h('li', null, 'That\'s it. Fablesmith syncs when you open it, while you write, and when you leave.'))
      : h('ol', { class: 'sync-steps' },
        h('li', null, 'Install Google Drive, Dropbox or OneDrive on this computer if you haven\'t already, so it has a folder that copies itself to the internet.'),
        h('li', null, 'Click ', h('b', null, 'Choose a sync folder'), ' and pick a folder inside it (for example "My Drive"). Fablesmith keeps a file called ', h('b', null, 'Fablesmith sync.json'), ' there.'),
        h('li', null, 'On your phone, open Fablesmith, choose ', h('b', null, 'Backups and sync'), ', tap ', h('b', null, 'Use the sync file from my computer'), ', and pick that file.'));
    const pickBtns = phone
      ? [h('button', { class: 'btn', onclick: () => pick('open') }, 'Use the sync file from my computer'),
        h('button', { class: 'btn secondary', onclick: () => pick('create') }, 'Start a new sync file here')]
      : [h('button', { class: 'btn', onclick: () => pick('folder') }, label ? 'Choose a different folder' : 'Choose a sync folder')];
    async function pick(mode) {
      let r;
      try { r = await Sync.pick(mode); } catch (e) { toast(e.message || 'Could not use that.'); return; }
      if (!r) return;
      toast('Syncing…');
      const stats = await backgroundSync('now');
      if (syncError) toast(syncError); else toast(stats && stats.changed ? 'Synced. Brought in ' + plural(stats.changed, 'change') + ' from your other device.' : 'Sync is on.');
      route();
    }
    view.className = 'sync-main';
    view.replaceChildren(
      section('Automatic backups',
        h('p', null, 'Every day you write, Fablesmith saves a copy of everything (all books, chapters and vault entries) to ', h('code', null, place || 'this device'), '. The last 14 days are kept.'),
        h('p', { class: 'sub' }, 'Last backup: ' + ago(lastBackup) + '.'),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn secondary', onclick: async () => { const w = await Sync.autoBackup(true); toast(w ? 'Backed up to ' + w : 'Backed up.'); route(); } }, icon('download'), 'Back up now'),
          Sync.kind === 'desktop' ? h('button', { class: 'btn secondary', onclick: () => Sync.openBackups() }, 'Show backups folder') : null,
          ...manual.slice(1))),
      section('Sync your phone and computer',
        h('p', null, 'Write on one, pick up on the other. Fablesmith itself never sends your writing anywhere: it keeps one sync file in a folder that Google Drive, Dropbox or OneDrive already copies between your devices.'),
        status,
        label ? h('div', { class: 'btn-row' },
          h('button', { class: 'btn', onclick: async () => {
            toast('Syncing…');
            const stats = await backgroundSync('now');
            if (syncError) toast(syncError); else toast(stats && stats.changed ? 'Synced. Brought in ' + plural(stats.changed, 'change') + '.' : 'Synced. Everything is up to date.');
            lastSyncNow = Date.now(); showStatus();
          } }, 'Sync now'),
          h('button', { class: 'btn secondary', onclick: async () => { await Sync.forget(); toast('Sync is off. Your writing stays on this device.'); route(); } }, 'Stop syncing'))
          : steps,
        h('div', { class: 'btn-row' }, ...pickBtns),
        h('p', { class: 'sub' }, 'If the same chapter is changed on both devices before they sync, the newest version is kept and the other one is saved in that chapter\'s Version history.')));
  }
  async function restoreBackup() {
    const f = await pickFile('.json,application/json');
    if (!f) return;
    let d;
    try { d = JSON.parse(await f.text()); } catch (e) { toast('That file is not a backup from this app.'); return; }
    const inIt = new Set(Array.isArray(d && d.books) ? d.books.map((b) => b.id) : []);
    const extra = (await DB.listBooks()).filter((b) => !inIt.has(b.id)).map((b) => '"' + b.title + '"');
    const ok = await confirmBox({ title: 'Restore this backup?', message: 'Your books go back to how they were in the backup.' +
      (extra.length ? ' Not in the backup, so moved to the Trash: ' + extra.slice(0, 5).join(', ') + (extra.length > 5 ? ' and ' + (extra.length - 5) + ' more' : '') + '.' : '') +
      ' Nothing is lost: newer chapters and vault entries go to the Trash for ' + DB.TRASH_DAYS + ' days, and newer words in a chapter go to its Version history.' +
      (Sync.available ? ' A backup of what is here now is saved first.' : ''), ok: 'Restore', danger: true });
    if (!ok) return;
    try { if (Sync.available) await Sync.autoBackup(true); } catch (e) { /* still restore */ }
    try { await DB.importAll(d); } catch (e) { toast(e.message); return; }
    toast('Backup restored.' + (extra.length ? ' ' + plural(extra.length, 'newer book') + ' moved to the Trash.' : ''));
    replace('#/');
  }

  // ---- New versions ----
  // Once a day, look at the download page's version list (only a version number comes back;
  // nothing about you or your writing is sent).
  const DOWNLOAD_PAGE = 'https://github.com/cloudstifa1-cpu/writer-download';
  const VERSION_URL = 'https://raw.githubusercontent.com/cloudstifa1-cpu/writer-download/main/version.json';
  async function appVersion() {
    try {
      if (self.AndroidApp && AndroidApp.appVersion) return { v: AndroidApp.appVersion(), kind: 'android' };
      if (self.WriterDesktop && WriterDesktop.appVersion) return { v: await WriterDesktop.appVersion(), kind: 'desktop' };
    } catch (e) { /* unknown */ }
    return null;
  }
  const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  async function checkUpdate(manual) {
    const me = await appVersion();
    if (!me) { if (manual) toast('Updates are checked in the Fablesmith app for Windows, Mac and Android.'); return null; }
    if (!manual) {
      if (await DB.getSetting('update:off')) return null;
      const last = (await DB.getSetting('update:last')) || 0;
      if (Date.now() - last < 864e5) return null;
    }
    let info;
    try {
      const r = await fetch(VERSION_URL + '?t=' + Date.now(), { cache: 'no-store' });
      info = await r.json();
    } catch (e) { if (manual) toast('Could not check right now. Are you online?'); return null; }
    await DB.setSetting('update:last', Date.now());
    const latest = info && info[me.kind];
    if (latest && newer(latest, me.v)) {
      toast('Fablesmith ' + latest + ' is out (you have ' + me.v + ').', { label: 'Get it', fn: () => { location.href = DOWNLOAD_PAGE; } });
      return latest;
    }
    if (manual) toast('You have the newest Fablesmith (' + me.v + ').');
    return null;
  }
  async function aboutMenu() {
    const me = await appVersion();
    const off = await DB.getSetting('update:off');
    const v = await actionSheet('Fablesmith' + (me ? ' ' + me.v : '') + ' · © 2026 Immortal Art Studios LLC', [
      { label: 'Check for a new version', icon: 'download', value: 'check' },
      { label: 'Check automatically: ' + (off ? 'Off' : 'On'), sub: 'Once a day. Only a version number is downloaded.', icon: 'setup', value: 'auto' },
      { label: 'Open the download page', icon: 'next', value: 'page' },
    ]);
    if (v === 'check') checkUpdate(true);
    else if (v === 'auto') { await DB.setSetting('update:off', !off); toast(off ? 'Fablesmith will check for new versions once a day.' : 'Automatic checks are off.'); }
    else if (v === 'page') location.href = DOWNLOAD_PAGE;
  }

  // ---- App lock: a PIN to open Fablesmith on this device ----
  async function pinHash(pin, salt) {
    const data = new TextEncoder().encode(salt + ':' + pin);
    const buf = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  let lockedAt = 0, lockEl = null;
  async function showLock() {
    const lock = await DB.getSetting('lock:pin');
    if (!lock || lockEl) return;
    const input = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', class: 'field lock-pin', placeholder: 'PIN', 'aria-label': 'PIN' });
    const msg = h('p', { class: 'sub lock-msg' }, 'Enter your PIN to open Fablesmith.');
    const tryIt = async () => {
      if ((await pinHash(input.value, lock.salt)) === lock.hash) { lockEl.remove(); lockEl = null; document.body.classList.remove('locked'); }
      else { msg.textContent = 'That\'s not it. Try again.'; input.value = ''; lockEl.classList.remove('shake'); void lockEl.offsetWidth; lockEl.classList.add('shake'); input.focus(); }
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryIt(); });
    lockEl = h('div', { class: 'lock-screen', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Fablesmith is locked' },
      h('div', { class: 'lock-box' }, icon('lock'), h('h2', null, 'Fablesmith is locked'), msg, input, h('button', { class: 'btn', onclick: tryIt }, 'Unlock')));
    document.body.classList.add('locked');
    document.body.append(lockEl);
    setTimeout(() => input.focus(), 50);
  }
  async function lockSettings() {
    const lock = await DB.getSetting('lock:pin');
    if (!lock) {
      const res = await openDialog((done) => {
        const a = h('input', { type: 'password', inputmode: 'numeric', class: 'field', placeholder: 'New PIN (4 or more digits)', autocomplete: 'new-password' });
        const b = h('input', { type: 'password', inputmode: 'numeric', class: 'field', placeholder: 'The same PIN again', autocomplete: 'new-password' });
        const err = h('p', { class: 'sub' });
        return [h('h2', null, 'Lock Fablesmith with a PIN'),
          h('p', null, 'Fablesmith will ask for this PIN when it opens, and after it has been in the background for 5 minutes.'),
          h('p', { class: 'seen-warn' }, 'If you forget the PIN, it can\'t be recovered. Your automatic backups are the way back in, so keep them on.'),
          a, b, err,
          h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
            h('button', { class: 'btn', onclick: () => {
              if (!/^\d{4,12}$/.test(a.value)) { err.textContent = 'Use 4 to 12 digits.'; return; }
              if (a.value !== b.value) { err.textContent = 'The two PINs don\'t match.'; return; }
              done(a.value);
            } }, 'Turn on lock'))];
      });
      if (!res) return;
      const salt = DB.uid();
      await DB.setSetting('lock:pin', { salt, hash: await pinHash(res, salt) });
      toast('Fablesmith is locked with your PIN.');
    } else {
      const pin = await askText({ title: 'Turn off the lock', placeholder: 'Your current PIN', ok: 'Turn off' });
      if (pin == null) return;
      if ((await pinHash(pin, lock.salt)) !== lock.hash) { toast('That PIN is not right.'); return; }
      await DB.setSetting('lock:pin', null);
      toast('The lock is off.');
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') lockedAt = Date.now();
    else if (lockedAt && Date.now() - lockedAt > 5 * 60e3) showLock();
  });

  // ---- Startup ----
  if ('serviceWorker' in navigator && !self.AndroidApp && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
  }
  try { applyTheme(localStorage.getItem('writer-theme')); } catch (e) { /* default */ }
  DB.getSetting('theme').then((t) => { if (t) applyTheme(t); });
  DB.getSetting('paperColor').then((p) => applyPaper(p));
  if (!history.state) history.replaceState({ d: 0 }, '', location.hash || '#/');
  window.addEventListener('popstate', route);
  setTimeout(checkHandedFile, 300);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkHandedFile(); });
  if (self.WriterDesktop && WriterDesktop.onOpenFile) WriterDesktop.onOpenFile((f) => openDocument(f.name, fromBase64(f.data)));
  let wasWide = isWide();
  window.addEventListener('resize', debounce(() => { if (isWide() !== wasWide) { wasWide = isWide(); route(); } }, 250));
  showLock();
  // For the website's links to its other studios (site.js): the app's own dialogs and messages.
  window.FableUI = { h, openDialog, toast, hideToast, route };
  { const left = unsavedKeys(); if (left.length) rescueUnsaved(left).finally(route); else route(); }
  if (self.FableAI) FableAI.finishOpenRouter().then((ok) => { if (ok) toast('AI help is connected through OpenRouter.'); }).catch((e) => toast(e.message));
  setTimeout(() => checkUpdate(false), 8000);
  if (Sync.available) {
    setTimeout(() => backgroundSync('start'), 1500);
    document.addEventListener('visibilitychange', () => backgroundSync(document.visibilityState === 'hidden' ? 'hidden' : 'visible'));
  }
})();
