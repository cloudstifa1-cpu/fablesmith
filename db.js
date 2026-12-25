// Storage for the writing app (IndexedDB, all on the phone).
//   books     { id, title, created, updated, lastChapter }
//   chapters  { id, book_id, title, body, order, created, updated }   (index: book_id)
//   notes     vault entries { id, title, type, aliases, body, created, updated, deleted }
//   meta      the same entries without bodies, for fast lists and the link matcher
//   settings  { key, value, at }
//   trash     deleted books/chapters, kept 30 days { id, kind, title, deletedAt, data }
//   snapshots saved versions of chapters { id, chapter_id, book_id, at, title, body, words, reason }  (index: chapter_id)
//   gone      what was deleted and when { id, store, at } (so another device can delete it too when syncing)
// Exposes a global `DB` object (no modules, no build step).
(function () {
  'use strict';

  const DB_NAME = 'writer-app';
  const DB_VERSION = 2;
  const TRASH_DAYS = 30;
  const SNAPSHOTS_PER_CHAPTER = 100;
  const PREVIEW_LEN = 140;
  let dbPromise = null;

  function uid() {
    if (self.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  const preview = (body) => String(body || '').replace(/^[^:\n]{1,24}:[ \t]*$/gm, '').slice(0, PREVIEW_LEN * 3).replace(/\s+/g, ' ').trim().slice(0, PREVIEW_LEN);
  const words = (t) => { t = String(t || '').replace(/\[DESCRIBE[^\]]*\]/g, ' ').replace(/^>< /gm, '').replace(/^\s*\|.*\|\s*$/gm, (m) => m.replace(/\||-{3,}/g, ' ')).trim(); return t ? t.split(/\s+/).length : 0; };

  function toMeta(n) {
    return { id: n.id, title: n.title, type: n.type || 'note', aliases: n.aliases, preview: preview(n.body), updated: n.updated, deleted: n.deleted,
      img: !!n.image, links: (n.links || []).map((l) => ({ to: l.to, label: l.label })), world: n.world || '', skip: n.skip || [] };
  }

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('chapters')) {
          db.createObjectStore('chapters', { keyPath: 'id' }).createIndex('book_id', 'book_id', { unique: false });
        }
        if (!db.objectStoreNames.contains('notes')) db.createObjectStore('notes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
        if (!db.objectStoreNames.contains('trash')) db.createObjectStore('trash', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' }).createIndex('chapter_id', 'chapter_id', { unique: false });
        if (!db.objectStoreNames.contains('gone')) db.createObjectStore('gone', { keyPath: 'id' });
      };
      r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); dbPromise = null; }; resolve(db); };
      r.onerror = () => { dbPromise = null; reject(r.error); };
    });
    return dbPromise;
  }

  async function tx(names, mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const t = db.transaction(names, mode);
      const stores = [].concat(names).map((n) => t.objectStore(n));
      let result;
      Promise.resolve(fn(...stores)).then((v) => { result = v; }, (e) => { t.abort(); reject(e); });
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Transaction aborted'));
    });
  }
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  function each(source, range, fn) {
    return new Promise((res, rej) => {
      const r = source.openCursor(range);
      r.onsuccess = () => { const c = r.result; if (!c) return res(); fn(c.value); c.continue(); };
      r.onerror = () => rej(r.error);
    });
  }
  const clean = (s, fallback) => String(s == null ? '' : s).trim() || fallback;
  function cleanAliases(a) {
    if (!Array.isArray(a)) return [];
    const seen = new Set(); const out = [];
    for (const x of a) { const s = String(x).trim(); if (s && !seen.has(s)) { seen.add(s); out.push(s); } }
    return out;
  }

  // ---- Books ----
  // kind: 'book' (default) or 'screenplay'.
  async function createBook(title, kind) {
    const now = Date.now();
    const script = kind === 'screenplay', article = kind === 'article';
    const book = { id: uid(), title: clean(title, script ? 'Untitled screenplay' : article ? 'Untitled article' : 'Untitled book'), kind: script || article ? kind : 'book', created: now, updated: now, lastChapter: null };
    const ch = { id: uid(), book_id: book.id, title: script ? 'Script' : article ? book.title : 'Chapter 1', body: script ? 'FADE IN:\n\n' : '', order: 0, created: now, updated: now };
    book.lastChapter = ch.id;
    await tx(['books', 'chapters'], 'readwrite', (b, c) => { b.add(book); c.add(ch); });
    return book;
  }
  // A new book with its chapters already filled in (used when opening a document).
  async function createBookFrom(title, chapters, kind, source) {
    const now = Date.now();
    const book = { id: uid(), title: clean(title, 'Untitled book'), kind: kind === 'screenplay' || kind === 'article' ? kind : 'book', created: now, updated: now, lastChapter: null };
    if (source) book.source = String(source);
    // An article is one piece: put the parts together, each part's title as a heading.
    if (kind === 'article' && chapters && chapters.length > 1) {
      chapters = [{ title: book.title, body: chapters.map((c, i) => (i && c.title ? '# ' + c.title + '\n\n' : '') + String(c.body || '').trim()).join('\n\n'), notes: [].concat(...chapters.map((c) => c.notes || [])) }];
    } else if (kind === 'article' && chapters && chapters.length === 1) chapters = [{ title: book.title, body: chapters[0].body, notes: chapters[0].notes }];
    const src = chapters && chapters.length ? chapters : [{ title: 'Chapter 1', body: '' }];
    const list = src.map((c, i) => ({
      id: uid(), book_id: book.id, title: String(c.title || ''), body: String(c.body || ''), order: i, created: now, updated: now,
    }));
    book.lastChapter = list[0].id;
    await tx(['books', 'chapters', 'settings'], 'readwrite', (b, c, s) => {
      b.add(book); list.forEach((x) => c.add(x));
      // Comments from a Word file become notes on the text.
      src.forEach((x, i) => { if (x.notes && x.notes.length) s.put({ key: 'notes:' + list[i].id, value: x.notes, at: now }); });
    });
    return book;
  }
  async function getBook(id) { return (await tx('books', 'readonly', (s) => req(s.get(id)))) || null; }

  // Books with chapter count and word count, without keeping chapter text around.
  async function listBooks() {
    return tx(['books', 'chapters'], 'readonly', async (b, c) => {
      const books = await req(b.getAll());
      const stats = new Map(books.map((x) => [x.id, { chapters: 0, words: 0 }]));
      await each(c, null, (ch) => { const s = stats.get(ch.book_id); if (s) { s.chapters++; s.words += words(ch.body); } });
      return books.map((x) => Object.assign({}, x, stats.get(x.id)));
    });
  }
  async function updateBook(id, changes) {
    return tx('books', 'readwrite', async (s) => {
      const b = await req(s.get(id));
      if (!b) throw new Error('Book not found');
      if ('title' in changes) b.title = clean(changes.title, 'Untitled book');
      if ('lastChapter' in changes) b.lastChapter = changes.lastChapter;
      if ('format' in changes) b.format = Object.assign({}, b.format || {}, changes.format);
      if ('goal' in changes) b.goal = changes.goal;
      if ('kind' in changes && (changes.kind === 'book' || changes.kind === 'article')) b.kind = changes.kind;
      if ('details' in changes) b.details = Object.assign({}, b.details || {}, changes.details);
      if ('world' in changes) b.world = String(changes.world || '').trim();  // the vault world this book uses
      if ('production' in changes) b.production = changes.production || null;
      if ('coverDesign' in changes) b.coverDesign = changes.coverDesign || null;  // the Cover maker's design (cover.js)  // screenplays: numbers, revisions, breakdown, schedule (production.js)
      if ('series' in changes) b.series = changes.series && String(changes.series.name || '').trim() ? { name: String(changes.series.name).trim(), num: Math.max(0, parseInt(changes.series.num, 10) || 0) } : null;
      if (!changes.quiet) b.updated = Date.now();
      s.put(b);
      return b;
    });
  }
  // Deleting moves things to the Trash for 30 days.
  async function deleteBook(id) {
    const now = Date.now(), tid = uid();
    await tx(['books', 'chapters', 'trash', 'gone'], 'readwrite', async (b, c, t, g) => {
      const book = await req(b.get(id));
      if (!book) return;
      const chapters = await req(c.index('book_id').getAll(id));
      t.put({ id: tid, kind: 'book', title: book.title, deletedAt: now, data: { book, chapters } });
      b.delete(id); g.put({ id, store: 'books', at: now });
      for (const ch of chapters) { c.delete(ch.id); g.put({ id: ch.id, store: 'chapters', at: now }); }
    });
    return tid;
  }

  // ---- Chapters ----
  // { id, title, order, words, updated } in reading order.
  async function listChapters(bookId) {
    const out = [];
    await tx('chapters', 'readonly', (s) => each(s.index('book_id'), IDBKeyRange.only(bookId), (c) => {
      out.push({ id: c.id, book_id: c.book_id, title: c.title, order: c.order, words: words(c.body), updated: c.updated, summary: c.summary || '', status: c.status || '', color: c.color || '', part: !!c.part, scenes: c.scenes || [] });
    }));
    return out.sort((a, b) => a.order - b.order);
  }
  async function getChapter(id) { return (await tx('chapters', 'readonly', (s) => req(s.get(id)))) || null; }
  // opts.part: a part divider ("Part One"), a title page between chapters with no text of its own.
  async function createChapter(bookId, title, opts) {
    const list = await listChapters(bookId);
    const now = Date.now();
    const part = !!(opts && opts.part);
    const n = list.filter((c) => !!c.part === part).length + 1;
    const ch = {
      id: uid(), book_id: bookId, title: clean(title, (part ? 'Part ' : 'Chapter ') + n), body: '',
      order: list.length ? list[list.length - 1].order + 1 : 0, created: now, updated: now,
    };
    if (part) ch.part = true;
    await tx(['chapters', 'books'], 'readwrite', async (c, b) => {
      c.add(ch);
      const book = await req(b.get(bookId));
      if (book) { book.updated = now; b.put(book); }
    });
    return ch;
  }
  // Words written today are counted per device (so two devices never overwrite each other's count).
  const dayKey = (t) => { const d = new Date(t || Date.now()); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  let deviceId = null;
  async function devId() {
    if (deviceId) return deviceId;
    let v = await getSetting('dev:id');
    if (!v) { v = uid().slice(0, 8); await setSetting('dev:id', v); }
    return (deviceId = v);
  }
  // changes.base: the words the caller started from. If the stored words are different now (another
  // window, sync), nothing is written and the error carries the stored chapter as `stored`.
  async function updateChapter(id, changes) {
    const dev = 'body' in changes && !changes.noCount ? await devId() : null;
    return tx(['chapters', 'books', 'settings'], 'readwrite', async (c, b, st) => {
      const ch = await req(c.get(id));
      if (!ch) throw new Error('Chapter not found');
      if ('base' in changes && String(ch.body || '') !== changes.base && String(ch.body || '') !== String(changes.body)) {
        throw Object.assign(new Error('The chapter was changed somewhere else'), { stored: ch });
      }
      if ('title' in changes) ch.title = String(changes.title);
      for (const k of ['summary', 'status', 'color']) if (k in changes) ch[k] = changes[k] == null ? '' : String(changes[k]);
      if ('scenes' in changes) ch.scenes = Array.isArray(changes.scenes) ? changes.scenes.slice(0, 500).map((x) => (self.Scenes ? Scenes.clean(x) : x)) : [];
      if ('part' in changes) { if (changes.part) ch.part = true; else delete ch.part; }
      if ('body' in changes) {
        const before = words(ch.body);
        ch.body = String(changes.body);
        const added = words(ch.body) - before;
        if (dev && added !== 0) { // net words: cutting and then undoing the cut evens out
          const key = 'words:' + dayKey() + ':' + dev;
          const cur = await req(st.get(key));
          st.put({ key, value: ((cur && cur.value) || 0) + added, at: Date.now() });
        }
      }
      ch.updated = Date.now();
      c.put(ch);
      const book = await req(b.get(ch.book_id));
      if (book) { book.updated = ch.updated; b.put(book); }
      return ch;
    });
  }
  async function deleteChapter(id) {
    const now = Date.now(), tid = uid();
    await tx(['chapters', 'books', 'trash', 'gone'], 'readwrite', async (c, b, t, g) => {
      const ch = await req(c.get(id));
      if (!ch) return;
      const book = await req(b.get(ch.book_id));
      t.put({ id: tid, kind: 'chapter', title: ch.title || 'Untitled chapter', bookTitle: book ? book.title : '', deletedAt: now, data: { chapter: ch } });
      c.delete(id); g.put({ id, store: 'chapters', at: now });
    });
    return tid;
  }
  // Swap a chapter with its neighbour (dir -1 = up, +1 = down).
  async function moveChapter(id, dir) {
    const ch = await getChapter(id);
    if (!ch) return;
    const list = await listChapters(ch.book_id);
    const i = list.findIndex((x) => x.id === id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    await tx('chapters', 'readwrite', async (s) => {
      const a = await req(s.get(list[i].id)), b = await req(s.get(list[j].id));
      const t = a.order; a.order = b.order; b.order = t;
      if (a.order === b.order) { a.order = j; b.order = i; }
      a.updated = b.updated = Date.now();
      s.put(a); s.put(b);
    });
  }
  // Put a book's chapters in this order (ids from first to last).
  async function reorderChapters(bookId, ids) {
    const now = Date.now();
    await tx('chapters', 'readwrite', async (s) => {
      for (let i = 0; i < ids.length; i++) {
        const c = await req(s.get(ids[i]));
        if (c && c.book_id === bookId && c.order !== i) { c.order = i; c.updated = now; s.put(c); }
      }
    });
  }
  // Full chapters of a book, in order (for export).
  async function bookChapters(bookId) {
    const all = await tx('chapters', 'readonly', (s) => req(s.index('book_id').getAll(bookId)));
    return all.sort((a, b) => a.order - b.order);
  }
  // Call fn(chapter) for every chapter (optionally one book), one at a time.
  function eachChapter(bookId, fn) {
    return tx('chapters', 'readonly', (s) => bookId ? each(s.index('book_id'), IDBKeyRange.only(bookId), fn) : each(s, null, fn));
  }

  // ---- Vault entries ----
  async function createNote({ title, type = 'note', aliases = [], body = '', world = '' }) {
    const now = Date.now();
    const n = { id: uid(), title: clean(title, 'Untitled'), type, aliases: cleanAliases(aliases), body: String(body), created: now, updated: now, deleted: false };
    if (String(world || '').trim()) n.world = String(world).trim();
    await tx(['notes', 'meta'], 'readwrite', (a, m) => { a.add(n); m.put(toMeta(n)); });
    return n;
  }
  async function getNote(id) { return (await tx('notes', 'readonly', (s) => req(s.get(id)))) || null; }
  // The words of an entry, to tell whether another window or sync changed them (ch.base below).
  const noteKey = (n) => JSON.stringify([n.title, n.type || 'note', n.aliases || [], n.body || '']);
  // Keeps a second set of words for an entry, in the Trash.
  function noteCopy(n, why, at) {
    const y = Object.assign({}, n, { id: uid(), title: clean(n.title, 'Untitled') + ' (' + why + ')', updated: at, deleted: true });
    y.aliases = cleanAliases(n.aliases); return y;
  }
  async function trashNoteCopy(n, why) {
    const y = noteCopy(n, why, Date.now());
    await tx(['notes', 'meta'], 'readwrite', (a, m) => { a.put(y); m.put(toMeta(y)); });
    return y;
  }
  async function updateNote(id, ch) {
    return tx(['notes', 'meta'], 'readwrite', async (a, m) => {
      const n = await req(a.get(id));
      if (!n) throw new Error('Entry not found');
      const was = 'base' in ch ? structuredClone(n) : null;
      if ('title' in ch) n.title = clean(ch.title, n.title);
      if ('type' in ch) n.type = ch.type || 'note';
      if ('aliases' in ch) n.aliases = cleanAliases(ch.aliases);
      if ('body' in ch) n.body = String(ch.body);
      if ('deleted' in ch) n.deleted = !!ch.deleted;
      if ('skip' in ch) n.skip = Array.from(new Set((ch.skip || []).map((x) => String(x).slice(0, 80)))).slice(-300); // spots that aren't this entry (Links.phrase)
      if ('world' in ch) n.world = String(ch.world || '').trim();  // '' = Shared: every book can use it
      // Facts that change from a chapter on: [{ id, book, ch, label, value }]
      if ('changes' in ch) n.changes = (Array.isArray(ch.changes) ? ch.changes : []).slice(0, 300)
        .filter((c) => c && c.ch && String(c.label || '').trim())
        .map((c) => ({ id: String(c.id || uid()), book: String(c.book || ''), ch: String(c.ch), label: String(c.label).trim().slice(0, 28), value: String(c.value || '').trim().slice(0, 500) }));
      if ('image' in ch) n.image = ch.image || null;   // a small picture, as a data: address
      if ('links' in ch) n.links = (ch.links || []).filter((l) => l && l.to && l.to !== id).map((l) => ({ to: l.to, label: String(l.label || '').trim() }));
      if (was && noteKey(was) !== ch.base && noteKey(was) !== noteKey(n)) throw Object.assign(new Error('The entry was changed somewhere else'), { stored: was });
      n.updated = Date.now();
      a.put(n); m.put(toMeta(n));
      return n;
    });
  }
  async function listNoteMeta() {
    const all = await tx('meta', 'readonly', (s) => req(s.getAll()));
    return all.filter((m) => !m.deleted).sort((a, b) => b.updated - a.updated);
  }
  async function eachNote(fn) { return tx('notes', 'readonly', (s) => each(s, null, (n) => { if (!n.deleted) fn(n); })); }

  // ---- Settings ----
  async function getSetting(key) { const r = await tx('settings', 'readonly', (s) => req(s.get(key))); return r ? r.value : undefined; }
  async function setSetting(key, value) { await tx('settings', 'readwrite', (s) => { s.put({ key, value, at: Date.now() }); }); }

  async function settingsWithPrefix(prefix) {
    return tx('settings', 'readonly', (s) => req(s.getAll(IDBKeyRange.bound(prefix, prefix + '\uffff'))));
  }

  // ---- Words written per day (all devices added together) ----
  async function wordsByDay() {
    const all = await tx('settings', 'readonly', (s) => req(s.getAll(IDBKeyRange.bound('words:', 'words:\uffff'))));
    const out = new Map();
    for (const x of all) { const day = x.key.slice(6, 16); out.set(day, (out.get(day) || 0) + (x.value || 0)); }
    for (const [k, v] of out) if (v < 0) out.set(k, 0);
    return out;
  }

  // ---- Trash ----
  // Deleted books and chapters, plus deleted vault entries (which stay in place, marked deleted).
  async function listTrash() {
    const [items, metas] = await Promise.all([tx('trash', 'readonly', (s) => req(s.getAll())), tx('meta', 'readonly', (s) => req(s.getAll()))]);
    const out = items.map((x) => ({ id: x.id, kind: x.kind, title: x.title, bookTitle: x.bookTitle, deletedAt: x.deletedAt,
      chapters: x.kind === 'book' ? x.data.chapters.length : 0 }));
    for (const m of metas) if (m.deleted) out.push({ id: 'note:' + m.id, kind: 'note', title: m.title, type: m.type, deletedAt: m.updated });
    return out.sort((a, b) => b.deletedAt - a.deletedAt);
  }
  async function restoreTrash(id) {
    const now = Date.now();
    if (id.startsWith('note:')) { await updateNote(id.slice(5), { deleted: false }); return { kind: 'note', id: id.slice(5) }; }
    return tx(['trash', 'books', 'chapters', 'gone'], 'readwrite', async (t, b, c, g) => {
      const x = await req(t.get(id));
      if (!x) throw new Error('That is no longer in the Trash.');
      if (x.kind === 'book') {
        const book = Object.assign({}, x.data.book, { updated: now });
        b.put(book); g.delete(book.id);
        for (const ch of x.data.chapters) { c.put(Object.assign({}, ch, { updated: now })); g.delete(ch.id); }
        t.delete(id);
        return { kind: 'book', id: book.id };
      }
      const ch = x.data.chapter;
      const book = await req(b.get(ch.book_id));
      if (!book) throw new Error('Its book was deleted too. Restore the book "' + (x.bookTitle || '') + '" first.');
      const others = await req(c.index('book_id').getAll(ch.book_id));
      // Put it back where it was; if that spot is taken, at the end.
      const order = others.some((o) => o.order === ch.order) ? Math.max(-1, ...others.map((o) => o.order)) + 1 : ch.order;
      c.put(Object.assign({}, ch, { order, updated: now })); g.delete(ch.id);
      t.delete(id);
      return { kind: 'chapter', id: ch.id, book_id: ch.book_id };
    });
  }
  async function purgeTrash(id) {
    const now = Date.now();
    if (id.startsWith('note:')) {
      const nid = id.slice(5);
      await tx(['notes', 'meta', 'gone'], 'readwrite', (n, m, g) => { n.delete(nid); m.delete(nid); g.put({ id: nid, store: 'notes', at: now }); });
      return;
    }
    await tx('trash', 'readwrite', (t) => { t.delete(id); });
  }
  async function emptyTrash(olderThanDays) {
    const cut = olderThanDays == null ? Infinity : Date.now() - olderThanDays * 864e5;
    for (const x of await listTrash()) if (x.deletedAt < cut) await purgeTrash(x.id);
  }

  // ---- Saved versions of chapters ----
  async function addSnapshot(ch, reason) {
    if (!ch || !ch.id) return null;
    const snap = { id: uid(), chapter_id: ch.id, book_id: ch.book_id, at: Date.now(), title: ch.title || '', body: String(ch.body || ''), words: words(ch.body), reason: reason || 'auto' };
    await tx('snapshots', 'readwrite', async (s) => {
      const list = (await req(s.index('chapter_id').getAll(ch.id))).sort((a, b) => b.at - a.at);
      if (list[0] && list[0].body === snap.body && list[0].title === snap.title) { snap.id = null; return; } // nothing changed
      s.put(snap);
      // Keep every version from the last day (up to 30), then one per day, up to the limit.
      const keep = new Set(), days = new Set();
      let recent = 0;
      for (const x of list) {
        if (x.reason !== 'auto') { keep.add(x.id); continue; }
        if (snap.at - x.at < 864e5 && recent < 30) { keep.add(x.id); recent++; continue; }
        const day = new Date(x.at).toDateString();
        if (!days.has(day)) { days.add(day); keep.add(x.id); }
      }
      const kept = list.filter((x) => keep.has(x.id)).slice(0, SNAPSHOTS_PER_CHAPTER - 1);
      const ok = new Set(kept.map((x) => x.id));
      list.forEach((x) => { if (!ok.has(x.id)) s.delete(x.id); });
    });
    return snap.id ? snap : null;
  }
  async function listSnapshots(chapterId) {
    const all = await tx('snapshots', 'readonly', (s) => req(s.index('chapter_id').getAll(chapterId)));
    return all.sort((a, b) => b.at - a.at);
  }
  async function getSnapshot(id) { return (await tx('snapshots', 'readonly', (s) => req(s.get(id)))) || null; }
  async function lastSnapshotAt(chapterId) { const l = await listSnapshots(chapterId); return l.length ? l[0].at : 0; }

  // ---- Backup ----
  async function exportAll() {
    const d = await tx(['books', 'chapters', 'notes', 'settings'], 'readonly', async (b, c, n, s) => ({
      books: await req(b.getAll()), chapters: await req(c.getAll()), notes: await req(n.getAll()), settings: await req(s.getAll()),
    }));
    return Object.assign({ app: 'writer-app', version: 1, saved: new Date().toISOString() }, d);
  }
  async function importAll(d) {
    if (!d || d.app !== 'writer-app' || !Array.isArray(d.books) || !Array.isArray(d.chapters) || !Array.isArray(d.notes)) {
      throw new Error('That file is not a backup from this app.');
    }
    // Everything restored counts as changed now, so a synced device takes the restored version too.
    // This device's own settings (look, sync, lock) stay as they are.
    // Nothing is thrown away: what isn't in the backup goes to the Trash, and words the backup replaces
    // go to Version history (chapters) or the Trash (vault entries).
    const now = Date.now();
    const own = (k) => self.Sync && Sync.LOCAL_KEY.test(k);
    await tx(['books', 'chapters', 'notes', 'meta', 'settings', 'gone', 'trash', 'snapshots'], 'readwrite', async (b, c, n, m, s, g, t, sn) => {
      const inBackup = new Set((d.settings || []).map((x) => x.key));
      const keep = (await req(s.getAll())).filter((x) => own(x.key) || !inBackup.has(x.key));
      const old = { books: await req(b.getAll()), chapters: await req(c.getAll()), notes: await req(n.getAll()) };
      const before = { books: old.books.map((x) => x.id), chapters: old.chapters.map((x) => x.id), notes: old.notes.map((x) => x.id) };
      b.clear(); c.clear(); n.clear(); m.clear(); s.clear();
      d.books.forEach((x) => b.put(Object.assign({}, x, { updated: now })));
      d.chapters.forEach((x) => c.put(Object.assign({}, x, { updated: now })));
      d.notes.forEach((x) => { const y = Object.assign({}, x, { updated: now }); n.put(y); m.put(toMeta(y)); });
      (d.settings || []).forEach((x) => { if (!own(x.key)) s.put(Object.assign({}, x, { at: now })); });
      keep.forEach((x) => s.put(x));
      // What was here but isn't in the backup counts as deleted.
      const has = { books: new Set(d.books.map((x) => x.id)), chapters: new Set(d.chapters.map((x) => x.id)), notes: new Set(d.notes.map((x) => x.id)) };
      for (const k of Object.keys(before)) for (const id of before[k]) if (k !== 'notes' && !has[k].has(id)) g.put({ id, store: k, at: now });
      for (const book of old.books) if (!has.books.has(book.id)) {
        t.put({ id: uid(), kind: 'book', title: book.title, deletedAt: now, data: { book, chapters: old.chapters.filter((x) => x.book_id === book.id && !has.chapters.has(x.id)) } });
      }
      const books = new Map(d.books.map((x) => [x.id, x])), chapters = new Map(d.chapters.map((x) => [x.id, x])), notes = new Map(d.notes.map((x) => [x.id, x]));
      for (const ch of old.chapters) {
        const x = chapters.get(ch.id);
        if (!x) { if (books.has(ch.book_id)) t.put({ id: uid(), kind: 'chapter', title: ch.title || 'Untitled chapter', bookTitle: books.get(ch.book_id).title, deletedAt: now, data: { chapter: ch } }); }
        else if (ch.body && ch.body !== x.body) sn.put({ id: uid(), chapter_id: ch.id, book_id: ch.book_id, at: now, title: ch.title || '', body: ch.body, words: words(ch.body), reason: 'before-restore-backup' });
      }
      for (const e of old.notes) {
        const x = notes.get(e.id);
        const y = !x ? (e.deleted ? e : Object.assign({}, e, { deleted: true, updated: now })) : !e.deleted && noteKey(e) !== noteKey(x) ? noteCopy(e, 'before the restore', now) : null;
        if (y) { n.put(y); m.put(toMeta(y)); }
      }
      for (const k of Object.keys(has)) for (const id of has[k]) g.delete(id);
    });
  }

  self.DB = {
    words, createBook, createBookFrom, getBook, listBooks, updateBook, deleteBook,
    listChapters, getChapter, createChapter, updateChapter, deleteChapter, moveChapter, reorderChapters, bookChapters, eachChapter,
    createNote, getNote, updateNote, noteKey, trashNoteCopy, listNoteMeta, eachNote,
    getSetting, setSetting, exportAll, importAll,
    listTrash, restoreTrash, purgeTrash, emptyTrash, TRASH_DAYS,
    addSnapshot, listSnapshots, settingsWithPrefix, getSnapshot, lastSnapshotAt, uid, tx, req, toMeta, wordsByDay, dayKey,
  };
})();
