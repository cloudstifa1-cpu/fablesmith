(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const view = $('view');
  const bar = document.querySelector('.bar');
  const backBtn = $('back');
  const titleEl = $('title');
  const actionsEl = $('actions');

  const APP = 'Writer';
  const SAVE_DELAY = 500;
  const MAX_HITS = 300; // snippets shown in search results

  // ---- Icons (static markup only) ----
  const ICON = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    vault: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v5"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    pencil: '<svg viewBox="0 0 24 24"><path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/></svg>',
    jump: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    person: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/></svg>',
    pin: '<svg viewBox="0 0 24 24"><path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    gem: '<svg viewBox="0 0 24 24"><path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    upload: '<svg viewBox="0 0 24 24"><path d="M12 16V5M7 9l5-5 5 5M5 20h14"/></svg>',
    word: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11l1.5 6 1.5-4 1.5 4L15 11"/></svg>',
    sort: '<svg viewBox="0 0 24 24"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>',
  };

  const TYPES = {
    character: { label: 'Character', plural: 'Characters', pick: 'Person / Character', icon: 'person',
      template: 'Age:\nLooks like:\nPersonality:\nBackstory:\nWhat they want:\n' },
    place: { label: 'Place', plural: 'Places', pick: 'Place', icon: 'pin',
      template: 'Where it is:\nLooks like:\nHistory:\nWho lives here:\n' },
    thing: { label: 'Thing', plural: 'Things', pick: 'Thing', icon: 'gem',
      template: 'What it is:\nLooks like:\nWhat it does:\nWho has it:\n' },
    note: { label: 'Note', plural: 'Notes', pick: 'General note', icon: 'note', template: '' },
  };
  const typeOf = (t) => TYPES[t] || TYPES.note;
  const DESCRIBE = [['person', 'A person'], ['place', 'A place'], ['building', 'A building'], ['object', 'An object'], ['creature', 'A creature']];

  // ---- Helpers ----
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    if (props) {
      for (const k in props) {
        const v = props[k];
        if (v == null || v === false) continue;
        if (k === 'html') n.innerHTML = v; // static icon markup only
        else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
        else if (k === 'class') n.className = v;
        else if (k in n && typeof v !== 'string') n[k] = v;
        else n.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const c of kids) if (c != null && c !== false) n.append(c);
    return n;
  }
  const icon = (name) => h('span', { html: ICON[name], style: 'display:contents' });
  const iconBtn = (name, label, onclick) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, html: ICON[name], onclick });
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmt = (n) => n.toLocaleString();
  const plural = (n, one, many) => fmt(n) + ' ' + (n === 1 ? one : (many || one + 's'));
  const chapterName = (c, i) => c.title || 'Chapter ' + (i + 1);
  const safeName = (s) => (s || 'file').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'file';

  function relTime(t) {
    const d = Date.now() - t;
    if (d < 60e3) return 'just now';
    if (d < 3600e3) return Math.floor(d / 60e3) + ' min ago';
    if (d < 86400e3) return Math.floor(d / 3600e3) + ' h ago';
    if (d < 2 * 86400e3) return 'yesterday';
    if (d < 7 * 86400e3) return Math.floor(d / 86400e3) + ' days ago';
    return new Date(t).toLocaleDateString();
  }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  // Debounced, serialized autosave. flush() saves now; stop() saves and detaches.
  function autosave(write, stateEl) {
    let dirty = false, timer = null, chain = Promise.resolve();
    function flush() {
      clearTimeout(timer); timer = null;
      if (!dirty) return chain;
      dirty = false;
      stateEl.textContent = 'Saving…';
      chain = chain.then(write)
        .then(() => { if (!dirty) stateEl.textContent = 'Saved'; })
        .catch((e) => { dirty = true; stateEl.textContent = 'Not saved'; console.error(e); });
      return chain;
    }
    function changed() { dirty = true; stateEl.textContent = 'Editing…'; clearTimeout(timer); timer = setTimeout(flush, SAVE_DELAY); }
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    function stop() { document.removeEventListener('visibilitychange', onHide); window.removeEventListener('pagehide', flush); return flush(); }
    return { changed, flush, stop };
  }

  function grow(ta) {
    const y = window.scrollY;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
    window.scrollTo(0, y);
  }

  // Save a file: the phone's "Save to" screen inside the Android app, a download in a browser.
  function download(name, data, type) {
    if (self.AndroidApp) {
      if (typeof data === 'string') AndroidApp.saveFile(name, type, data);
      else {
        let bin = '';
        for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
        AndroidApp.saveFileBase64(name, type, btoa(bin));
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('Saved to your downloads.');
  }
  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = h('input', { type: 'file', accept, style: 'display:none' });
      inp.addEventListener('change', () => { resolve(inp.files[0] || null); inp.remove(); });
      inp.addEventListener('cancel', () => { resolve(null); inp.remove(); });
      document.body.append(inp);
      inp.click();
    });
  }

  // ---- Dialogs ----
  const dlg = $('dlg');
  function openDialog(build, { sheet = false } = {}) {
    return new Promise((resolve) => {
      let value = null;
      const done = (v) => { value = v; dlg.close(); };
      dlg.className = sheet ? 'sheet' : '';
      dlg.replaceChildren(...build(done));
      dlg.onclose = () => { dlg.onclose = null; resolve(value); };
      dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
      dlg.showModal();
      const first = dlg.querySelector('input');
      if (first) { first.focus(); first.select(); }
    });
  }
  function askText({ title, value = '', placeholder = '', ok = 'Save', allowEmpty = false }) {
    return openDialog((done) => {
      const input = h('input', { value, placeholder, autocomplete: 'off', enterkeyhint: 'done' });
      const form = h('form', { onsubmit: (e) => { e.preventDefault(); const v = input.value.trim(); if (v || allowEmpty) done(v); } },
        h('h2', null, title), input,
        h('div', { class: 'btns' },
          h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
          h('button', { class: 'btn' }, ok)));
      return [form];
    });
  }
  function confirmBox({ title, message, ok = 'OK', danger = false }) {
    return openDialog((done) => [
      h('h2', null, title), h('p', null, message),
      h('div', { class: 'btns' },
        h('button', { class: 'btn secondary', onclick: () => done(false) }, 'Cancel'),
        h('button', { class: 'btn' + (danger ? ' danger' : ''), onclick: () => done(true) }, ok)),
    ]).then(Boolean);
  }
  // items: [{ label, sub?, icon, value, danger?, sep? }]
  function actionSheet(title, items) {
    return openDialog((done) => [
      h('h2', null, title),
      ...items.map((it) => it.sep ? h('hr') : h('button', {
        class: 'sheet-item' + (it.danger ? ' danger' : ''), onclick: () => done(it.value),
      }, icon(it.icon), h('span', { class: 'si-text' }, it.label, it.sub ? h('small', null, it.sub) : null))),
    ], { sheet: true });
  }
  const pickType = (name) => actionSheet('What is "' + name + '"?', Object.keys(TYPES).map((k) => ({ label: TYPES[k].pick, icon: TYPES[k].icon, value: k })));

  // ---- Toast ----
  const toastEl = $('toast');
  let toastTimer;
  function toast(text, action) {
    clearTimeout(toastTimer);
    toastEl.replaceChildren(h('span', null, text));
    if (action) toastEl.append(h('button', { onclick: () => { hideToast(); action.fn(); } }, action.label));
    toastEl.hidden = false;
    toastTimer = setTimeout(hideToast, 5000);
  }
  function hideToast() { toastEl.hidden = true; }

  // ---- Router ----
  // Every screen push adds a history entry, so the phone's back button walks back.
  let leave = null, routeToken = 0;
  const depth = () => (history.state && history.state.d) || 0;
  function nav(hash) { hideToast(); history.pushState({ d: depth() + 1 }, '', hash); route(); }
  function goBack(parentHash) {
    if (depth() > 0) history.back();
    else { history.replaceState({ d: 0 }, '', parentHash); route(); }
  }
  function replace(hash) { history.replaceState({ d: depth() }, '', hash); route(); }
  function parse() {
    const m = location.hash.match(/^#\/(book|write|entry)\/([^/?]+)/);
    if (m) return { name: m[1], id: decodeURIComponent(m[2]) };
    if (location.hash.startsWith('#/search')) return { name: 'search' };
    if (location.hash.startsWith('#/vault')) return { name: 'vault' };
    return { name: 'library' };
  }
  function setBar({ title, back, actions = [] }) {
    titleEl.textContent = title;
    document.title = title && title !== APP ? title + ' · ' + APP : APP;
    backBtn.hidden = !back;
    bar.classList.toggle('has-back', !!back);
    backBtn.onclick = back || null;
    actionsEl.replaceChildren(...actions);
  }
  async function route() {
    if (leave) { const fn = leave; leave = null; await fn(); }
    const token = ++routeToken;
    const r = parse();
    view.className = '';
    window.scrollTo(0, 0);
    try {
      if (r.name === 'book') await showBook(r.id, token);
      else if (r.name === 'write') await showWrite(r.id, token);
      else if (r.name === 'entry') await showEntry(r.id, token);
      else if (r.name === 'search') await showSearch(token);
      else if (r.name === 'vault') await showVault(token);
      else await showLibrary(token);
    } catch (e) {
      console.error(e);
      if (token === routeToken) view.replaceChildren(h('div', { class: 'notice' }, 'Something went wrong: ' + e.message));
    }
  }
  const stale = (token) => token !== routeToken;
  const writeHash = (id) => '#/write/' + encodeURIComponent(id);
  const bookHash = (id) => '#/book/' + encodeURIComponent(id);

  // ---- Library (#/) ----
  let librarySort = 'recent';
  const SORTS = { recent: 'Last edited', title: 'Title A–Z', newest: 'Newest first' };

  async function showLibrary(token) {
    const [books, lastId, savedSort] = await Promise.all([DB.listBooks(), DB.getSetting('lastChapter'), DB.getSetting('librarySort')]);
    if (savedSort) librarySort = savedSort;
    const last = lastId ? await DB.getChapter(lastId) : null;
    const lastBook = last ? books.find((b) => b.id === last.book_id) : null;
    if (stale(token)) return;

    setBar({ title: APP, actions: [iconBtn('vault', 'Vault', () => nav('#/vault')), iconBtn('more', 'More', libraryMenu)] });

    const searchBox = h('button', { class: 'search search-btn', onclick: () => nav('#/search') },
      icon('search'), h('span', null, 'Search all your writing'));
    const sortBtn = h('button', { class: 'text-btn', onclick: chooseSort }, icon('sort'), SORTS[librarySort]);
    const listEl = h('div');

    view.replaceChildren(
      h('div', { class: 'tools' }, searchBox),
      last && lastBook ? h('button', { class: 'continue', onclick: () => nav(writeHash(last.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastBook.title), h('span', null, last.title || 'Untitled chapter')),
        icon('next')) : null,
      h('div', { class: 'section-head' }, h('span', null, books.length ? plural(books.length, 'book') : ''), sortBtn),
      listEl,
      h('button', { class: 'btn fab', onclick: newBook }, icon('plus'), 'New book'));

    function render() {
      const sorted = books.slice().sort(
        librarySort === 'title' ? (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
          : librarySort === 'newest' ? (a, b) => b.created - a.created
            : (a, b) => b.updated - a.updated);
      if (!sorted.length) {
        listEl.replaceChildren(h('div', { class: 'empty' }, icon('book'),
          h('h2', null, 'Start your first book'),
          h('p', null, 'Books and stories you write live here. Each one has its own chapters.'),
          h('button', { class: 'btn', onclick: newBook }, icon('plus'), 'New book')));
        return;
      }
      listEl.replaceChildren(...sorted.map((b) => h('div', { class: 'card' },
        h('a', { class: 'main', href: bookHash(b.id), onclick: (e) => { e.preventDefault(); nav(bookHash(b.id)); } },
          h('div', { class: 'name' }, b.title),
          h('div', { class: 'sub' }, plural(b.chapters, 'chapter') + ' · ' + plural(b.words, 'word') + ' · edited ' + relTime(b.updated))),
        iconBtn('more', 'Book options', () => bookMenu(b)))));
    }
    async function chooseSort() {
      const v = await actionSheet('Sort books', Object.keys(SORTS).map((k) => ({ label: SORTS[k], icon: k === librarySort ? 'check' : 'sort', value: k })));
      if (!v) return;
      librarySort = v; DB.setSetting('librarySort', v);
      sortBtn.replaceChildren(icon('sort'), SORTS[v]);
      render();
    }
    render();
  }

  async function newBook() {
    const title = await askText({ title: 'New book', placeholder: 'Book or story title', ok: 'Create' });
    if (!title) return;
    const b = await DB.createBook(title);
    nav(writeHash(b.lastChapter));
  }

  async function bookMenu(b) {
    const v = await actionSheet(b.title, [
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Export to Word (.docx)', icon: 'word', value: 'docx' },
      { label: 'Export as text (.txt)', icon: 'download', value: 'txt' },
      { label: 'Delete book', icon: 'trash', value: 'delete', danger: true },
    ]);
    if (v === 'rename') {
      const t = await askText({ title: 'Rename book', value: b.title });
      if (t && t !== b.title) { await DB.updateBook(b.id, { title: t }); route(); }
    } else if (v === 'docx' || v === 'txt') {
      await exportBook(b.id, v);
    } else if (v === 'delete') {
      const ok = await confirmBox({ title: 'Delete "' + b.title + '"?', message: 'All of its chapters will be permanently removed. Your vault entries are kept.', ok: 'Delete', danger: true });
      if (!ok) return;
      await DB.deleteBook(b.id);
      if (parse().name === 'library') route(); else replace('#/');
    }
  }

  async function exportBook(bookId, kind) {
    const [book, chapters] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    if (!book) return;
    if (kind === 'docx') {
      download(safeName(book.title) + '.docx', Docx.build(book, chapters), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    } else {
      let out = book.title + '\n';
      chapters.forEach((c, i) => { out += '\n\n' + chapterName(c, i) + '\n\n' + c.body + '\n'; });
      download(safeName(book.title) + '.txt', out, 'text/plain');
    }
  }

  async function libraryMenu() {
    const v = await actionSheet(APP, [
      { label: 'Back up everything', sub: 'One file with every book, chapter and vault entry', icon: 'download', value: 'backup' },
      { label: 'Restore a backup', sub: 'Replaces everything here', icon: 'upload', value: 'restore' },
    ]);
    if (v === 'backup') {
      const d = await DB.exportAll();
      download('writer-backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(d), 'application/json');
    } else if (v === 'restore') {
      const f = await pickFile('.json,application/json');
      if (!f) return;
      let d;
      try { d = JSON.parse(await f.text()); } catch (e) { toast('That file is not a backup from this app.'); return; }
      const ok = await confirmBox({ title: 'Restore this backup?', message: 'Everything in the app is replaced with the backup. This cannot be undone.', ok: 'Restore', danger: true });
      if (!ok) return;
      try { await DB.importAll(d); } catch (e) { toast(e.message); return; }
      toast('Backup restored.');
      replace('#/');
    }
  }

  // ---- Book (#/book/:id): chapter list ----
  async function showBook(id, token) {
    const [book, chapters] = await Promise.all([DB.getBook(id), DB.listChapters(id)]);
    if (stale(token)) return;
    const back = () => goBack('#/');
    if (!book) { setBar({ title: 'Not found', back }); view.replaceChildren(h('div', { class: 'notice' }, 'This book no longer exists.')); return; }

    setBar({
      title: book.title, back,
      actions: [iconBtn('search', 'Search this book', () => { searchState.scope = book.id; nav('#/search'); }),
        iconBtn('more', 'Book options', () => bookMenu(book))],
    });
    const total = chapters.reduce((n, c) => n + c.words, 0);
    const lastCh = chapters.find((c) => c.id === book.lastChapter);

    view.replaceChildren(
      lastCh ? h('button', { class: 'continue', onclick: () => nav(writeHash(lastCh.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastCh.title || 'Untitled chapter')), icon('next')) : null,
      h('div', { class: 'section-head' }, h('span', null, plural(chapters.length, 'chapter') + ' · ' + plural(total, 'word'))),
      h('div', { class: 'list' }, ...chapters.map((c, i) => h('div', { class: 'row chapter-row' },
        h('a', { class: 'text', href: writeHash(c.id), onclick: (e) => { e.preventDefault(); nav(writeHash(c.id)); } },
          h('div', { class: 't' }, h('span', { class: 'num' }, (i + 1) + '.'), chapterName(c, i)),
          h('div', { class: 'p' }, plural(c.words, 'word') + ' · edited ' + relTime(c.updated))),
        iconBtn('more', 'Chapter options', () => chapterMenu(c, i, chapters.length))))),
      h('button', { class: 'btn fab', onclick: addChapter }, icon('plus'), 'New chapter'));

    async function addChapter() {
      const c = await DB.createChapter(id);
      nav(writeHash(c.id));
    }
    async function chapterMenu(c, i, n) {
      const items = [{ label: 'Rename', icon: 'edit', value: 'rename' }];
      if (i > 0) items.push({ label: 'Move up', icon: 'up', value: 'up' });
      if (i < n - 1) items.push({ label: 'Move down', icon: 'down', value: 'down' });
      items.push({ label: 'Delete chapter', icon: 'trash', value: 'delete', danger: true });
      const v = await actionSheet(chapterName(c, i), items);
      if (v === 'rename') {
        const t = await askText({ title: 'Rename chapter', value: c.title, allowEmpty: true });
        if (t != null) { await DB.updateChapter(c.id, { title: t }); route(); }
      } else if (v === 'up' || v === 'down') {
        await DB.moveChapter(c.id, v === 'up' ? -1 : 1); route();
      } else if (v === 'delete') {
        if (n === 1) { toast('A book needs at least one chapter.'); return; }
        const ok = await confirmBox({ title: 'Delete "' + chapterName(c, i) + '"?', message: 'Its text will be permanently removed.', ok: 'Delete', danger: true });
        if (ok) { await DB.deleteChapter(c.id); route(); }
      }
    }
  }

  // ---- Writing (#/write/:chapterId) ----
  let writeReturn = null;   // { chapterId, caret, scroll } when coming back from an entry
  let pendingFind = null;   // { text, nth } from search: select that match on open

  async function showWrite(id, token) {
    const ch = await DB.getChapter(id);
    if (stale(token)) return;
    if (!ch) { setBar({ title: 'Not found', back: () => goBack('#/') }); view.replaceChildren(h('div', { class: 'notice' }, 'This chapter no longer exists.')); return; }
    const [book, chapters, metas] = await Promise.all([DB.getBook(ch.book_id), DB.listChapters(ch.book_id), DB.listNoteMeta()]);
    if (stale(token)) return;
    const matcher = Links.build(metas);
    const idx = chapters.findIndex((c) => c.id === id);
    DB.updateBook(book.id, { lastChapter: id, quiet: true });
    DB.setSetting('lastChapter', id);

    const stateEl = h('span', { class: 'save-state' });
    setBar({
      title: book.title, back: () => goBack(bookHash(book.id)),
      actions: [stateEl, iconBtn('search', 'Search', () => { searchState.scope = book.id; nav('#/search'); })],
    });

    const keepSel = (e) => e.preventDefault(); // toolbar taps keep the text selection
    const tool = (ic, label, onclick) => h('button', { class: 'tool', onmousedown: keepSel, onclick }, icon(ic), label);
    const fTitle = h('input', { class: 'page-title', value: ch.title, placeholder: 'Chapter ' + (idx + 1), autocomplete: 'off', 'aria-label': 'Chapter title' });
    const backdrop = h('div', { class: 'backdrop', 'aria-hidden': 'true' });
    const ta = h('textarea', { class: 'page-text', placeholder: 'Start writing…', spellcheck: 'true', 'aria-label': 'Chapter text' });
    ta.value = ch.body;
    const wordsEl = h('span');
    const phLabel = h('span', null, 'Next [ ] 0');
    const prevC = chapters[idx - 1], nextC = chapters[idx + 1];

    view.className = 'write-main';
    view.replaceChildren(
      h('div', { class: 'toolbar' },
        tool('link', 'Create link', createLink),
        tool('pencil', 'Describe later', describeMenu),
        h('button', { class: 'tool', onmousedown: keepSel, onclick: nextPlaceholder }, icon('jump'), phLabel),
        tool('list', 'Chapters', jumpMenu),
        tool('vault', 'Vault', () => nav('#/vault'))),
      h('div', { class: 'paper' },
        h('div', { class: 'chap-num' }, 'Chapter ' + (idx + 1) + ' of ' + chapters.length),
        fTitle,
        h('div', { class: 'editor' }, backdrop, ta),
        h('div', { class: 'page-foot' }, wordsEl)),
      h('div', { class: 'chap-nav' },
        h('button', { class: 'btn secondary', disabled: !prevC, onclick: () => prevC && replace(writeHash(prevC.id)) }, icon('prev'), 'Previous'),
        nextC ? h('button', { class: 'btn secondary', onclick: () => replace(writeHash(nextC.id)) }, 'Next chapter', icon('next'))
          : h('button', { class: 'btn secondary', onclick: addChapter }, icon('plus'), 'New chapter')));

    let ranges = [], hit = null; // hit = { s, e } search match to highlight

    function paint() {
      const t = ta.value;
      ranges = Links.findLinks(matcher, t);
      const marks = ranges.map((r) => ({ s: r.s, e: r.e, cls: 'lk lk-' + r.type }));
      Links.PH_RE.lastIndex = 0;
      let m;
      while ((m = Links.PH_RE.exec(t))) marks.push({ s: m.index, e: m.index + m[0].length, cls: 'ph', ph: m.index });
      marks.sort((a, b) => a.s - b.s);
      let html = '', pos = 0;
      const out = (a, b) => {
        // Plain text between marks, with the search hit highlighted if it falls here.
        if (hit && hit.s < b && hit.e > a) {
          const s = Math.max(a, hit.s), e = Math.min(b, hit.e);
          return esc(t.slice(a, s)) + '<mark class="hit">' + esc(t.slice(s, e)) + '</mark>' + esc(t.slice(e, b));
        }
        return esc(t.slice(a, b));
      };
      for (const k of marks) {
        if (k.s < pos) continue;
        html += out(pos, k.s) + '<span class="' + k.cls + '"' + (k.ph != null ? ' data-ph="' + k.ph + '"' : '') + '>' + out(k.s, k.e) + '</span>';
        pos = k.e;
      }
      html += out(pos, t.length);
      if (!t || t.endsWith('\n')) html += ' ';
      backdrop.innerHTML = html;
    }
    function counts() {
      const n = DB.words(ta.value);
      wordsEl.textContent = plural(n, 'word');
      phLabel.textContent = 'Next [ ] ' + (ta.value.match(Links.PH_RE) || []).length;
    }
    function refresh() { paint(); grow(ta); counts(); }

    const saver = autosave(() => DB.updateChapter(id, { title: fTitle.value, body: ta.value }), stateEl);
    fTitle.addEventListener('input', saver.changed);
    ta.addEventListener('input', () => { hit = null; refresh(); saver.changed(); });
    const onResize = () => grow(ta);
    window.addEventListener('resize', onResize);

    // Tap a linked word to open its vault entry (tapping its very edge just moves the cursor).
    ta.addEventListener('click', () => {
      if (ta.selectionStart !== ta.selectionEnd) return;
      const p = ta.selectionStart;
      const r = ranges.find((x) => p > x.s && p < x.e);
      if (!r) return;
      ta.setSelectionRange(r.e, r.e);
      ta.blur();
      nav('#/entry/' + encodeURIComponent(r.id));
    });

    async function createLink() {
      const w = Links.selectedWord(ta.value, ta.selectionStart, ta.selectionEnd);
      if (!w.text) { toast('Tap a word or select a few words, then tap Create link.'); return; }
      if (w.text.length < Links.MIN_LEN) { toast('Links need at least ' + Links.MIN_LEN + ' letters.'); return; }
      ta.setSelectionRange(w.end, w.end);
      ta.blur();
      let eid = Links.resolve(matcher, w.text);
      if (!eid) {
        const type = await pickType(w.text);
        if (!type) return;
        eid = (await DB.createNote({ title: w.text, type, body: TYPES[type].template })).id;
        focusEntry = eid;
      }
      nav('#/entry/' + encodeURIComponent(eid));
    }

    async function describeMenu() {
      const kind = await actionSheet('Describe later', DESCRIBE.map(([k, label]) => ({ label, icon: 'pencil', value: k })));
      if (!kind) return;
      const s0 = ta.selectionStart, e0 = ta.selectionEnd, v = ta.value;
      const before = v.slice(0, s0), after = v.slice(e0);
      let str = Links.PH[kind];
      if (before && !/\s$/.test(before)) str = ' ' + str;
      if (after && !/^\s/.test(after)) str += ' ';
      ta.value = before + str + after;
      const pos = before.length + str.length;
      refresh(); saver.changed();
      ta.focus(); ta.setSelectionRange(pos, pos);
    }

    function nextPlaceholder() {
      const v = ta.value;
      let i = v.indexOf('[DESCRIBE', ta.selectionEnd || 0);
      if (i < 0) i = v.indexOf('[DESCRIBE');
      if (i < 0) { toast('No Describe later reminders in this chapter.'); return; }
      let end = v.indexOf(']', i); end = end < 0 ? v.length : end + 1;
      ta.focus(); ta.setSelectionRange(i, end);
      const span = backdrop.querySelector('[data-ph="' + i + '"]');
      if (span) span.scrollIntoView({ block: 'center' });
    }

    async function jumpMenu() {
      const v = await actionSheet('Jump to chapter', chapters.map((c, i) => ({
        label: (i + 1) + '. ' + chapterName(c, i), sub: plural(i === idx ? DB.words(ta.value) : c.words, 'word'),
        icon: i === idx ? 'check' : 'book', value: c.id,
      })).concat([{ sep: true }, { label: 'New chapter', icon: 'plus', value: '+new' }]));
      if (!v || v === id) return;
      if (v === '+new') addChapter(); else replace(writeHash(v));
    }
    async function addChapter() {
      await saver.flush();
      const c = await DB.createChapter(book.id);
      replace(writeHash(c.id));
    }

    refresh();
    if (pendingFind) {
      // Select the n-th match of the searched text and scroll to it.
      const low = ta.value.toLowerCase(), q = pendingFind.text.toLowerCase();
      let at = -1;
      for (let k = 0, from = 0; k <= pendingFind.nth; k++) { at = low.indexOf(q, from); if (at < 0) break; from = at + q.length; }
      if (at >= 0) {
        hit = { s: at, e: at + q.length };
        paint();
        ta.setSelectionRange(at, at + q.length);
        const mark = backdrop.querySelector('mark.hit');
        if (mark) mark.scrollIntoView({ block: 'center' });
      }
      pendingFind = null;
    } else if (writeReturn && writeReturn.chapterId === id) {
      const p = Math.min(writeReturn.caret, ta.value.length);
      ta.setSelectionRange(p, p);
      window.scrollTo(0, writeReturn.scroll);
    }
    writeReturn = null;

    leave = async () => {
      writeReturn = { chapterId: id, caret: ta.selectionEnd, scroll: window.scrollY };
      window.removeEventListener('resize', onResize);
      await saver.stop();
    };
  }

  // ---- Search (#/search) ----
  const searchState = { q: '', scope: null }; // scope: a book id, or null for everything

  async function showSearch(token) {
    const books = await DB.listBooks();
    if (stale(token)) return;
    const bookById = new Map(books.map((b) => [b.id, b]));
    if (searchState.scope && !bookById.has(searchState.scope)) searchState.scope = null;

    setBar({ title: 'Search', back: () => goBack('#/') });
    const input = h('input', { type: 'search', placeholder: 'A word, a name, or part of a sentence', value: searchState.q, enterkeyhint: 'search', 'aria-label': 'Search' });
    const chipDefs = [[null, 'All books']];
    if (searchState.scope) chipDefs.push([searchState.scope, bookById.get(searchState.scope).title]);
    const chips = chipDefs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(searchState.scope === k),
      onclick: () => { searchState.scope = k; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(chipDefs[i][0] === k))); run(); },
    }, label));
    const results = h('div', { class: 'results' });

    view.replaceChildren(
      h('div', { class: 'tools' }, h('label', { class: 'search' }, icon('search'), input),
        chipDefs.length > 1 ? h('div', { class: 'chips' }, ...chips) : null),
      results);
    input.focus();

    let seq = 0;
    async function run() {
      const my = ++seq;
      const q = searchState.q.trim();
      if (q.length < 2) {
        results.replaceChildren(h('div', { class: 'empty small' }, h('p', null, 'Type at least 2 letters. Search looks through every chapter, book title and vault entry.')));
        return;
      }
      const low = q.toLowerCase();
      const entryHits = [], chapterHits = [];
      let total = 0;
      await DB.eachNote((n) => {
        const hay = (n.title + '\n' + n.aliases.join('\n') + '\n' + n.body).toLowerCase();
        if (hay.includes(low)) entryHits.push(n);
      });
      const bookHits = books.filter((b) => b.title.toLowerCase().includes(low) && (!searchState.scope || b.id === searchState.scope));
      // Chapters are read one at a time; only small snippets are kept.
      await DB.eachChapter(searchState.scope, (c) => {
        const text = c.body, l = text.toLowerCase();
        const snippets = [];
        let at = l.indexOf(low), nth = 0;
        while (at >= 0) {
          if (total < MAX_HITS) {
            const s = Math.max(0, at - 50), e = Math.min(text.length, at + low.length + 70);
            snippets.push({ nth, pre: (s > 0 ? '…' : '') + text.slice(s, at), match: text.slice(at, at + low.length), post: text.slice(at + low.length, e) + (e < text.length ? '…' : '') });
            total++;
          }
          nth++;
          at = l.indexOf(low, at + low.length);
        }
        const titleHit = (c.title || '').toLowerCase().includes(low);
        if (snippets.length || titleHit) chapterHits.push({ c, snippets, count: nth });
      });
      if (my !== seq || stale(token)) return;

      chapterHits.sort((a, b) => (a.c.book_id === b.c.book_id ? a.c.order - b.c.order : (bookById.get(a.c.book_id).title).localeCompare(bookById.get(b.c.book_id).title)));
      const chapterCount = chapterHits.reduce((n, x) => n + x.count, 0);
      const out = [];
      if (!entryHits.length && !bookHits.length && !chapterHits.length) {
        out.push(h('div', { class: 'empty small' }, h('h2', null, 'Nothing found'), h('p', null, 'Check the spelling, or try fewer words.')));
      }
      if (chapterHits.length) {
        out.push(h('div', { class: 'section-head' }, h('span', null, 'In your chapters · ' + plural(chapterCount, 'match', 'matches'))));
        for (const { c, snippets, count } of chapterHits) {
          const b = bookById.get(c.book_id);
          const open = (nth) => { pendingFind = { text: q, nth }; nav(writeHash(c.id)); };
          out.push(h('div', { class: 'hit-group' },
            h('button', { class: 'hit-head', onclick: () => open(0) },
              h('b', null, c.title || 'Untitled chapter'), h('span', { class: 'sub' }, ' · ' + b.title + (count ? ' · ' + plural(count, 'match', 'matches') : ''))),
            ...snippets.map((sn) => h('button', { class: 'snippet', onclick: () => open(sn.nth) },
              sn.pre, h('mark', null, sn.match), sn.post))));
        }
        if (total >= MAX_HITS) out.push(h('p', { class: 'sub pad' }, 'Showing the first ' + MAX_HITS + ' matches. Type more words to narrow it down.'));
      }
      if (entryHits.length) {
        out.push(h('div', { class: 'section-head' }, h('span', null, 'In your vault')));
        out.push(h('div', { class: 'list' }, ...entryHits.map((n) => entryRow(n))));
      }
      if (bookHits.length) {
        out.push(h('div', { class: 'section-head' }, h('span', null, 'Books')));
        out.push(h('div', { class: 'list' }, ...bookHits.map((b) => h('a', { class: 'row', href: bookHash(b.id), onclick: (e) => { e.preventDefault(); nav(bookHash(b.id)); } },
          h('div', { class: 'text' }, h('div', { class: 't' }, b.title), h('div', { class: 'p' }, plural(b.chapters, 'chapter')))))));
      }
      results.replaceChildren(...out);
    }
    input.addEventListener('input', debounce(() => { searchState.q = input.value; run(); }, 250));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); } });
    await run();
  }

  // ---- Vault (#/vault) ----
  const vaultUi = { filter: 'all', q: '' };
  function entryRow(m) {
    const href = '#/entry/' + encodeURIComponent(m.id);
    return h('a', { class: 'row', href, onclick: (e) => { e.preventDefault(); nav(href); } },
      h('span', { class: 'type-ic' }, icon(typeOf(m.type).icon)),
      h('div', { class: 'text' },
        h('div', { class: 't' }, m.title, h('span', { class: 'typetag' }, typeOf(m.type).label)),
        h('div', { class: 'p' }, (m.preview != null ? m.preview : String(m.body || '').replace(/\s+/g, ' ').slice(0, 140)) || (m.aliases.length ? 'Also called ' + m.aliases.join(', ') : 'No details yet'))));
  }

  async function showVault(token) {
    const metas = await DB.listNoteMeta();
    if (stale(token)) return;
    setBar({ title: 'Vault', back: () => goBack('#/') });
    const input = h('input', { type: 'search', placeholder: 'Find an entry', value: vaultUi.q, enterkeyhint: 'search', 'aria-label': 'Find an entry' });
    const defs = [['all', 'All']].concat(Object.keys(TYPES).map((k) => [k, TYPES[k].plural]));
    const chips = defs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(vaultUi.filter === k),
      onclick: () => { vaultUi.filter = k; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(defs[i][0] === k))); render(); },
    }, label));
    const listEl = h('div');
    view.replaceChildren(
      h('div', { class: 'tools' }, h('label', { class: 'search' }, icon('search'), input), h('div', { class: 'chips' }, ...chips)),
      listEl,
      h('button', { class: 'btn fab', onclick: newEntry }, icon('plus'), 'New entry'));

    function render() {
      const q = vaultUi.q.trim().toLowerCase();
      const rows = metas.filter((m) => (vaultUi.filter === 'all' || (m.type || 'note') === vaultUi.filter) &&
        (!q || m.title.toLowerCase().includes(q) || m.aliases.some((a) => a.toLowerCase().includes(q)) || m.preview.toLowerCase().includes(q)));
      if (!metas.length) {
        listEl.replaceChildren(h('div', { class: 'empty' }, icon('vault'), h('h2', null, 'Your vault is empty'),
          h('p', null, 'While writing, tap a name and then Create link. It becomes an entry here, and every mention of it links back.')));
      } else if (!rows.length) {
        listEl.replaceChildren(h('div', { class: 'empty small' }, h('h2', null, 'No matching entries')));
      } else {
        listEl.replaceChildren(h('div', { class: 'list' }, ...rows.map(entryRow)));
      }
    }
    async function newEntry() {
      const name = await askText({ title: 'New entry', placeholder: 'Name', ok: 'Next' });
      if (!name) return;
      const type = await pickType(name);
      if (!type) return;
      const n = await DB.createNote({ title: name, type, body: TYPES[type].template });
      focusEntry = n.id;
      nav('#/entry/' + encodeURIComponent(n.id));
    }
    input.addEventListener('input', debounce(() => { vaultUi.q = input.value; render(); }, 150));
    render();
  }

  // ---- Entry (#/entry/:id) ----
  let focusEntry = null;

  async function showEntry(id, token) {
    const note = await DB.getNote(id);
    if (stale(token)) return;
    const back = () => goBack('#/vault');
    if (!note) { setBar({ title: 'Not found', back }); view.replaceChildren(h('div', { class: 'notice' }, 'This entry no longer exists.')); return; }
    if (note.deleted) {
      setBar({ title: 'Deleted entry', back });
      view.replaceChildren(h('div', { class: 'notice' }, h('p', { style: 'margin:0 0 12px' }, '"' + note.title + '" was deleted.'),
        h('button', { class: 'btn', onclick: async () => { await DB.updateNote(id, { deleted: false }); route(); } }, 'Restore')));
      return;
    }

    const stateEl = h('span', { class: 'save-state' });
    const delBtn = iconBtn('trash', 'Delete entry');
    setBar({ title: typeOf(note.type).label, back, actions: [stateEl, delBtn] });

    const fTitle = h('input', { class: 'field', value: note.title, placeholder: 'Name', autocomplete: 'off', id: 'e-name' });
    const fType = h('select', { class: 'field', id: 'e-type' },
      ...Object.keys(TYPES).map((k) => h('option', { value: k, selected: k === (note.type || 'note') }, TYPES[k].label)));
    const fAliases = h('input', { class: 'field', value: note.aliases.join(', '), placeholder: 'Nicknames, titles, short names', autocomplete: 'off', id: 'e-aliases' });
    const fBody = h('textarea', { class: 'field', placeholder: 'Details…', id: 'e-body', rows: 6 });
    fBody.value = note.body;
    const appears = h('div', { class: 'appears' }, h('p', { class: 'sub' }, 'Looking through your books…'));

    view.className = 'entry-main';
    view.replaceChildren(h('div', { class: 'entry' },
      h('label', { for: 'e-name' }, 'Name'), fTitle,
      h('label', { for: 'e-type' }, 'Type'), fType,
      h('label', { for: 'e-aliases' }, 'Also called (separate with commas)'), fAliases,
      h('label', { for: 'e-body' }, 'Details'), fBody,
      h('div', { class: 'label' }, 'Appears in'), appears));
    grow(fBody);

    const saver = autosave(() => DB.updateNote(id, { title: fTitle.value, type: fType.value, aliases: fAliases.value.split(','), body: fBody.value }), stateEl);
    for (const f of [fTitle, fAliases]) f.addEventListener('input', saver.changed);
    fType.addEventListener('change', () => { saver.changed(); setBar({ title: typeOf(fType.value).label, back, actions: [stateEl, delBtn] }); });
    fBody.addEventListener('input', () => { grow(fBody); saver.changed(); });
    if (focusEntry === id) {
      focusEntry = null;
      fBody.focus();
      const p = fBody.value.indexOf(':');
      if (p >= 0) fBody.setSelectionRange(p + 1, p + 1);
    }
    leave = () => saver.stop();

    delBtn.onclick = async () => {
      await saver.stop(); leave = null;
      await DB.updateNote(id, { deleted: true });
      const name = fTitle.value.trim() || note.title;
      goBack('#/vault');
      toast('Deleted "' + name + '". It is no longer a link.', { label: 'Undo', fn: async () => { await DB.updateNote(id, { deleted: false }); route(); } });
    };

    // Chapters that link to this entry, across all books.
    const [metas, books] = await Promise.all([DB.listNoteMeta(), DB.listBooks()]);
    const matcher = Links.build(metas);
    const bookById = new Map(books.map((b) => [b.id, b]));
    const hits = [];
    await DB.eachChapter(null, (c) => {
      const ranges = Links.findLinks(matcher, c.body).filter((r) => r.id === id);
      if (ranges.length) hits.push({ c, n: ranges.length, word: c.body.slice(ranges[0].s, ranges[0].e) });
    });
    if (stale(token)) return;
    hits.sort((a, b) => (a.c.book_id === b.c.book_id ? a.c.order - b.c.order : 0));
    if (!hits.length) appears.replaceChildren(h('p', { class: 'sub' }, 'Not mentioned in any chapter yet.'));
    else appears.replaceChildren(...hits.map(({ c, n, word }) => h('button', {
      class: 'chip', onclick: () => { pendingFind = { text: word, nth: 0 }; nav(writeHash(c.id)); },
    }, (bookById.get(c.book_id) || {}).title + ' · ' + (c.title || 'Untitled chapter') + ' · ' + n)));
  }

  // ---- Startup ----
  if ('serviceWorker' in navigator && !self.AndroidApp) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
  }
  if (!history.state) history.replaceState({ d: 0 }, '', location.hash || '#/');
  window.addEventListener('popstate', route);
  route();
})();
