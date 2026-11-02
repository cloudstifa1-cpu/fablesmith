// Storage for the writing app (IndexedDB, all on the phone).
//   books     { id, title, created, updated, lastChapter }
//   chapters  { id, book_id, title, body, order, created, updated }   (index: book_id)
//   notes     vault entries { id, title, type, aliases, body, created, updated, deleted }
//   meta      the same entries without bodies, for fast lists and the link matcher
//   settings  { key, value }
// Exposes a global `DB` object (no modules, no build step).
(function () {
  'use strict';

  const DB_NAME = 'writer-app';
  const DB_VERSION = 1;
  const PREVIEW_LEN = 140;
  let dbPromise = null;

  function uid() {
    if (self.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  const preview = (body) => String(body || '').replace(/^[^:\n]{1,24}:[ \t]*$/gm, '').slice(0, PREVIEW_LEN * 3).replace(/\s+/g, ' ').trim().slice(0, PREVIEW_LEN);
  const words = (t) => { t = String(t || '').replace(/\[DESCRIBE[^\]]*\]/g, ' ').trim(); return t ? t.split(/\s+/).length : 0; };

  function toMeta(n) {
    return { id: n.id, title: n.title, type: n.type || 'note', aliases: n.aliases, preview: preview(n.body), updated: n.updated, deleted: n.deleted };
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
  async function createBook(title) {
    const now = Date.now();
    const book = { id: uid(), title: clean(title, 'Untitled book'), created: now, updated: now, lastChapter: null };
    const ch = { id: uid(), book_id: book.id, title: 'Chapter 1', body: '', order: 0, created: now, updated: now };
    book.lastChapter = ch.id;
    await tx(['books', 'chapters'], 'readwrite', (b, c) => { b.add(book); c.add(ch); });
    return book;
  }
  // A new book with its chapters already filled in (used when opening a document).
  async function createBookFrom(title, chapters) {
    const now = Date.now();
    const book = { id: uid(), title: clean(title, 'Untitled book'), created: now, updated: now, lastChapter: null };
    const list = (chapters && chapters.length ? chapters : [{ title: 'Chapter 1', body: '' }]).map((c, i) => ({
      id: uid(), book_id: book.id, title: String(c.title || ''), body: String(c.body || ''), order: i, created: now, updated: now,
    }));
    book.lastChapter = list[0].id;
    await tx(['books', 'chapters'], 'readwrite', (b, c) => { b.add(book); list.forEach((x) => c.add(x)); });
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
      if (!changes.quiet) b.updated = Date.now();
      s.put(b);
      return b;
    });
  }
  async function deleteBook(id) {
    await tx(['books', 'chapters'], 'readwrite', async (b, c) => {
      b.delete(id);
      for (const k of await req(c.index('book_id').getAllKeys(id))) c.delete(k);
    });
  }

  // ---- Chapters ----
  // { id, title, order, words, updated } in reading order.
  async function listChapters(bookId) {
    const out = [];
    await tx('chapters', 'readonly', (s) => each(s.index('book_id'), IDBKeyRange.only(bookId), (c) => {
      out.push({ id: c.id, book_id: c.book_id, title: c.title, order: c.order, words: words(c.body), updated: c.updated });
    }));
    return out.sort((a, b) => a.order - b.order);
  }
  async function getChapter(id) { return (await tx('chapters', 'readonly', (s) => req(s.get(id)))) || null; }
  async function createChapter(bookId, title) {
    const list = await listChapters(bookId);
    const now = Date.now();
    const ch = {
      id: uid(), book_id: bookId, title: clean(title, 'Chapter ' + (list.length + 1)), body: '',
      order: list.length ? list[list.length - 1].order + 1 : 0, created: now, updated: now,
    };
    await tx(['chapters', 'books'], 'readwrite', async (c, b) => {
      c.add(ch);
      const book = await req(b.get(bookId));
      if (book) { book.updated = now; b.put(book); }
    });
    return ch;
  }
  async function updateChapter(id, changes) {
    return tx(['chapters', 'books'], 'readwrite', async (c, b) => {
      const ch = await req(c.get(id));
      if (!ch) throw new Error('Chapter not found');
      if ('title' in changes) ch.title = String(changes.title);
      if ('body' in changes) ch.body = String(changes.body);
      ch.updated = Date.now();
      c.put(ch);
      const book = await req(b.get(ch.book_id));
      if (book) { book.updated = ch.updated; b.put(book); }
      return ch;
    });
  }
  async function deleteChapter(id) { await tx('chapters', 'readwrite', (s) => { s.delete(id); }); }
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
      s.put(a); s.put(b);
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
  async function createNote({ title, type = 'note', aliases = [], body = '' }) {
    const now = Date.now();
    const n = { id: uid(), title: clean(title, 'Untitled'), type, aliases: cleanAliases(aliases), body: String(body), created: now, updated: now, deleted: false };
    await tx(['notes', 'meta'], 'readwrite', (a, m) => { a.add(n); m.put(toMeta(n)); });
    return n;
  }
  async function getNote(id) { return (await tx('notes', 'readonly', (s) => req(s.get(id)))) || null; }
  async function updateNote(id, ch) {
    return tx(['notes', 'meta'], 'readwrite', async (a, m) => {
      const n = await req(a.get(id));
      if (!n) throw new Error('Entry not found');
      if ('title' in ch) n.title = clean(ch.title, n.title);
      if ('type' in ch) n.type = ch.type || 'note';
      if ('aliases' in ch) n.aliases = cleanAliases(ch.aliases);
      if ('body' in ch) n.body = String(ch.body);
      if ('deleted' in ch) n.deleted = !!ch.deleted;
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
  async function setSetting(key, value) { await tx('settings', 'readwrite', (s) => { s.put({ key, value }); }); }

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
    await tx(['books', 'chapters', 'notes', 'meta', 'settings'], 'readwrite', (b, c, n, m, s) => {
      b.clear(); c.clear(); n.clear(); m.clear(); s.clear();
      d.books.forEach((x) => b.put(x));
      d.chapters.forEach((x) => c.put(x));
      d.notes.forEach((x) => { n.put(x); m.put(toMeta(x)); });
      (d.settings || []).forEach((x) => s.put(x));
    });
  }

  self.DB = {
    words, createBook, createBookFrom, getBook, listBooks, updateBook, deleteBook,
    listChapters, getChapter, createChapter, updateChapter, deleteChapter, moveChapter, bookChapters, eachChapter,
    createNote, getNote, updateNote, listNoteMeta, eachNote,
    getSetting, setSetting, exportAll, importAll,
  };
})();
