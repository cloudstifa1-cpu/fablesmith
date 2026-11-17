// Automatic backups, and keeping the phone and the computer in step through one sync file.
//
// The sync file sits in a folder that Google Drive, Dropbox or OneDrive already copies between
// devices (Fablesmith never talks to the internet itself). Each device merges the file with what it
// has: for every book, chapter and vault entry the newest change wins, deletions carry over, and
// any chapter text that gets replaced is kept in Version history first, so nothing is lost.
// Exposes a global `Sync`.
(function () {
  'use strict';

  // Settings that belong to this device only (look, last place, sync and lock setup).
  const LOCAL_KEY = /^(theme|cursorPad|pageMarkers|lastChapter|writeMode|sync|lock|dev:|update|backup|focus|readAloud|revise|richText)/;
  const STORES = ['books', 'chapters', 'notes'];

  // ---- The app wrapper (Windows/Mac or Android) does the file work ----
  const native = (() => {
    if (self.WriterDesktop && WriterDesktop.syncRead) {
      const d = WriterDesktop;
      return {
        kind: 'desktop',
        backup: (name, text) => d.autoBackup(name, text),
        backupPlace: () => d.backupPlace(),
        openBackups: () => d.openBackups(),
        pick: (mode) => d.syncPick(mode),
        label: () => d.syncLabel(),
        read: () => d.syncRead(),
        write: (text) => d.syncWrite(text),
        forget: () => d.syncForget(),
      };
    }
    if (self.AndroidApp && AndroidApp.syncRead) {
      const a = AndroidApp;
      const calls = new Map();
      let n = 0;
      // Android answers later by calling window.__writerNative(id, ok, data).
      self.__writerNative = (id, ok, data) => { const c = calls.get(id); if (c) { calls.delete(id); ok ? c.res(data) : c.rej(new Error(data || 'failed')); } };
      const call = (fn, ...args) => new Promise((res, rej) => { const id = ++n; calls.set(id, { res, rej }); a[fn](id, ...args); });
      return {
        kind: 'android', call,
        backup: (name, text) => call('autoBackup', name, text),
        backupPlace: () => Promise.resolve(a.backupPlace()),
        openBackups: () => Promise.resolve(false),
        pick: (mode) => call('syncPick', mode || 'open'),
        label: () => Promise.resolve(a.syncLabel()),
        read: () => call('syncRead'),
        write: (text) => call('syncWrite', text),
        forget: () => Promise.resolve(a.syncForget()),
      };
    }
    return null;
  })();

  // ---- Everything this device knows, as one object ----
  async function collect() {
    const d = await DB.tx(['books', 'chapters', 'notes', 'settings', 'gone'], 'readonly', async (b, c, n, s, g) => ({
      books: await DB.req(b.getAll()), chapters: await DB.req(c.getAll()), notes: await DB.req(n.getAll()),
      settings: (await DB.req(s.getAll())).filter((x) => !LOCAL_KEY.test(x.key)), gone: await DB.req(g.getAll()),
    }));
    return Object.assign({ app: 'writer-app', kind: 'sync', version: 2, saved: new Date().toISOString(), device: await deviceName() }, d);
  }
  async function deviceName() {
    let n = await DB.getSetting('dev:name');
    if (!n) { n = (native ? (native.kind === 'android' ? 'Phone' : 'Computer') : 'Browser') + ' ' + Math.random().toString(36).slice(2, 6); await DB.setSetting('dev:name', n); }
    return n;
  }

  // ---- Merge a sync file into this device ----
  // Returns { changed, conflicts: [chapter titles changed on both devices], touched: Set of ids }.
  async function merge(remote, lastSync) {
    if (!remote || remote.app !== 'writer-app') throw new Error('That is not a Fablesmith sync file.');
    const stats = { changed: 0, conflicts: [], touched: new Set() };
    const now = Date.now();
    await DB.tx(['books', 'chapters', 'notes', 'meta', 'settings', 'gone', 'trash', 'snapshots'], 'readwrite', async (b, c, n, m, s, g, t, sn) => {
      const st = { books: b, chapters: c, notes: n };
      const goneLocal = new Map((await DB.req(g.getAll())).map((x) => [x.id, x]));
      const goneRemote = new Map((remote.gone || []).map((x) => [x.id, x]));
      const local = {};
      for (const k of STORES) local[k] = new Map((await DB.req(st[k].getAll())).map((x) => [x.id, x]));

      // 1. Newer records from the other device.
      for (const k of STORES) {
        for (const r of remote[k] || []) {
          if (!r || !r.id) continue;
          const gl = goneLocal.get(r.id);
          if (gl && gl.at >= (r.updated || 0)) continue;           // deleted here after that change
          const L = local[k].get(r.id);
          if (L && (L.updated || 0) >= (r.updated || 0)) {
            // Ours is newer. If both devices changed this chapter, keep theirs in Version history too.
            if (k === 'chapters' && L.body !== r.body && lastSync && (r.updated || 0) > lastSync && (L.updated || 0) > lastSync) {
              sn.put({ id: DB.uid(), chapter_id: r.id, book_id: r.book_id, at: now, title: r.title || '', body: r.body || '', words: DB.words(r.body), reason: 'sync' });
              stats.conflicts.push(L.title || 'Untitled chapter');
            }
            continue;
          }
          if (k === 'chapters' && L && L.body !== r.body) {
            // Keep what this device had, in Version history.
            sn.put({ id: DB.uid(), chapter_id: L.id, book_id: L.book_id, at: now, title: L.title || '', body: L.body || '', words: DB.words(L.body), reason: 'before-sync' });
            if (lastSync && (L.updated || 0) > lastSync && (r.updated || 0) > lastSync) stats.conflicts.push(L.title || r.title || 'Untitled chapter');
          }
          st[k].put(r);
          if (k === 'notes') m.put(DB.toMeta(r));
          if (gl) g.delete(r.id);
          stats.changed++; stats.touched.add(r.id);
        }
      }

      // 2. Things the other device deleted (unless changed here since). Books and chapters go to the Trash.
      for (const x of goneRemote.values()) {
        const k = x.store;
        if (!st[k]) continue;
        const L = local[k].get(x.id);
        if (L && (L.updated || 0) <= x.at) {
          if (k === 'books') {
            const chs = await DB.req(c.index('book_id').getAll(x.id));
            t.put({ id: DB.uid(), kind: 'book', title: L.title, deletedAt: x.at, data: { book: L, chapters: chs } });
            chs.forEach((ch) => { c.delete(ch.id); stats.touched.add(ch.id); });
          } else if (k === 'chapters' && !goneRemote.has(L.book_id)) {
            const book = local.books.get(L.book_id);
            t.put({ id: DB.uid(), kind: 'chapter', title: L.title || 'Untitled chapter', bookTitle: book ? book.title : '', deletedAt: x.at, data: { chapter: L } });
          }
          st[k].delete(x.id);
          if (k === 'notes') m.delete(x.id);
          stats.changed++; stats.touched.add(x.id);
        }
        const gl = goneLocal.get(x.id);
        if (!gl || gl.at < x.at) g.put(x);
      }

      // 3. Settings (described passages, notes on text, goals…): newest wins.
      for (const r of remote.settings || []) {
        if (!r || LOCAL_KEY.test(r.key)) continue;
        const L = await DB.req(s.get(r.key));
        if (!L || (L.at || 0) < (r.at || 0)) { s.put(r); if (!L || JSON.stringify(L.value) !== JSON.stringify(r.value)) { stats.changed++; stats.touched.add('setting:' + r.key); } }
      }
    });
    return stats;
  }

  // ---- Sync: read the file, merge, write back what we now have ----
  let busy = null;
  async function syncNow() {
    if (!native) return { off: true };
    if (busy) return busy;
    busy = (async () => {
      const label = await native.label();
      if (!label) return { off: true };
      const lastSync = (await DB.getSetting('sync:last')) || 0;
      let text = null;
      try { text = await native.read(); } catch (e) { throw new Error('Could not read the sync file. ' + (e.message || '')); }
      let stats = { changed: 0, conflicts: [], touched: new Set() };
      if (text) {
        let remote;
        try { remote = JSON.parse(text); } catch (e) { throw new Error('The sync file is damaged. Fablesmith did not change it.'); }
        stats = await merge(remote, lastSync);
      }
      await native.write(JSON.stringify(await collect()));
      await DB.setSetting('sync:last', Date.now());
      return stats;
    })();
    try { return await busy; } finally { busy = null; }
  }

  // ---- Automatic backups: one file per day, the last 14 days kept ----
  async function autoBackup(force) {
    if (!native) return null;
    const today = new Date().toISOString().slice(0, 10);
    const last = (await DB.getSetting('backup:last')) || 0;
    if (!force && Date.now() - last < 30 * 60e3) return null; // at most every half hour
    const d = await DB.exportAll();
    const where = await native.backup('Fablesmith backup ' + today + '.json', JSON.stringify(d));
    await DB.setSetting('backup:last', Date.now());
    return where;
  }

  self.Sync = {
    available: !!native, kind: native ? native.kind : null,
    call: native && native.call ? native.call : null, // Android: ask the phone for something that answers later
    syncNow, autoBackup, merge, collect,
    label: () => (native ? native.label() : Promise.resolve('')),
    pick: (mode) => native.pick(mode),
    forget: () => native.forget(),
    backupPlace: () => (native ? native.backupPlace() : Promise.resolve('')),
    openBackups: () => (native ? native.openBackups() : Promise.resolve(false)),
    LOCAL_KEY,
  };
})();
