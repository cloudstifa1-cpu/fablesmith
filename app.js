(function () {
  'use strict';

  // Skip empty (null/false) items when filling an element, so optional parts can be written inline.
  for (const fn of ['replaceChildren', 'append']) {
    const orig = Element.prototype[fn];
    Element.prototype[fn] = function (...kids) { return orig.apply(this, kids.filter((k) => k != null && k !== false)); };
  }
  const $ = (id) => document.getElementById(id);
  const view = $('view');
  const bar = document.querySelector('.bar');
  const backBtn = $('back');
  const titleEl = $('title');
  const actionsEl = $('actions');

  const APP = 'Fablesmith';
  const SAVE_DELAY = 500;
  const SAVE_MAX = 2000;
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
    send: '<svg viewBox="0 0 24 24"><path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    upload: '<svg viewBox="0 0 24 24"><path d="M12 16V5M7 9l5-5 5 5M5 20h14"/></svg>',
    word: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11l1.5 6 1.5-4 1.5 4L15 11"/></svg>',
    sort: '<svg viewBox="0 0 24 24"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg>',
    pages: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="11" height="15" rx="1"/><path d="M9 21h10V7"/></svg>',
    setup: '<svg viewBox="0 0 24 24"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    format: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.2"/><circle cx="4.5" cy="12" r="1.2"/><circle cx="4.5" cy="18" r="1.2"/></svg>',
    flip: '<svg viewBox="0 0 24 24"><path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/></svg>',
    scroll: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="9" rx="1"/><rect x="6" y="13" width="12" height="9" rx="1"/></svg>',
    pad: '<svg viewBox="0 0 24 24"><path d="M12 3l3 3h-6zM12 21l-3-3h6zM3 12l3-3v6zM21 12l-3 3V9z"/></svg>',
    goto: '<svg viewBox="0 0 24 24"><path d="M4 12h12M12 6l6 6-6 6M20 4v16"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    upc: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    downc: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/></svg>',
    image: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    speaker: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7V5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
    focus: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    map: '<svg viewBox="0 0 24 24"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="8" r="2.5"/><circle cx="10" cy="18" r="2.5"/><path d="M8.3 7l7.3.7M7 8.3l2.2 7.4M16.4 10l-4.8 6"/></svg>',
    timeline: '<svg viewBox="0 0 24 24"><path d="M6 3v18"/><circle cx="6" cy="7" r="2"/><circle cx="6" cy="16" r="2"/><path d="M10 7h10M10 16h7"/></svg>',
    board: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/></svg>',
    grip: '<svg viewBox="0 0 24 24"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    camera: '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/></svg>',
    film: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
    timer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg>',
    stop: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="1"/></svg>',
    target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
    redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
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

  // ---- Worlds and series ----
  // A world is a separate vault: a book set in a world links only to that world's entries and to
  // Shared entries (no world). A book with no world links to every entry, as before.
  const worldOf = (x) => (x && x.world) || '';
  const forBook = (metas, book) => { const w = worldOf(book); return w ? metas.filter((m) => !m.world || m.world === w) : metas; };
  async function worldNames() {
    const [books, metas] = await Promise.all([DB.listBooks(), DB.listNoteMeta()]);
    return [...new Set(books.map(worldOf).concat(metas.map(worldOf)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  }
  const seriesText = (b) => (b && b.series && b.series.name ? b.series.name + (b.series.num ? ' · Book ' + b.series.num : '') : '');
  const typeOf = (t) => TYPES[t] || TYPES.note;
  const DESCRIBE = [['person', 'A person or character'], ['inside', 'A place, inside'], ['outside', 'A place, outside'], ['structure', 'A structure or building'], ['object', 'A thing or object'], ['creature', 'A creature']];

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
  // Chapter numbers leave out part dividers ("Part One" title pages).
  const numbering = (chapters) => { let n = 0; return chapters.map((c) => (c.part ? 0 : ++n)); };
  let jumpTo = null; // { id, at }: where the writing page puts the cursor when it opens (a scene)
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

  // Autosave: after a short pause, and at least every SAVE_MAX while typing goes on. Saves run one at a
  // time. flush() saves now; stop() saves and detaches. keep() describes the unsaved words, so a page that
  // closes before the save finishes can leave them in localStorage for rescueUnsaved() to put back.
  const RESCUE = 'writer-unsaved:';
  let rescueNo = 0;
  function autosave(write, stateEl, keep) {
    let dirty = false, busy = 0, timer = null, since = 0, chain = Promise.resolve(), stashed = false;
    const key = RESCUE + DB.uid() + ':' + (++rescueNo);
    function stash() {
      if (!dirty && !busy) return true;
      if (!keep) return false;
      try { localStorage.setItem(key, JSON.stringify({ ...keep(), at: Date.now() })); stashed = true; return true; } catch (e) { return false; }
    }
    function unstash() { if (stashed) { stashed = false; try { localStorage.removeItem(key); } catch (e) { /* nothing kept */ } } }
    function flush() {
      clearTimeout(timer); timer = null; since = 0;
      if (!dirty) return chain;
      dirty = false; busy++;
      stateEl.textContent = 'Saving…';
      chain = chain.then(write)
        .then(() => { busy--; if (!dirty && !busy) { stateEl.textContent = 'Saved'; unstash(); } })
        .catch((e) => { busy--; dirty = true; stateEl.textContent = 'Not saved'; console.error(e); stash(); });
      return chain;
    }
    function changed() {
      dirty = true; stateEl.textContent = 'Editing…';
      if (!since) since = Date.now();
      clearTimeout(timer); timer = setTimeout(flush, Math.max(0, Math.min(SAVE_DELAY, since + SAVE_MAX - Date.now())));
    }
    const onHide = () => { if (document.visibilityState === 'hidden') { stash(); flush(); } };
    const onLeave = () => { stash(); flush(); };
    // Only asks "Leave this page?" when the unsaved words couldn't be kept.
    const onUnload = (e) => { const kept = stash(); flush(); if (!kept) { e.preventDefault(); e.returnValue = ''; } };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    window.addEventListener('beforeunload', onUnload);
    function stop() {
      const last = flush();
      return last.then(() => {
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onLeave);
        window.removeEventListener('beforeunload', onUnload);
      });
    }
    return { changed, flush, stop, unsaved: () => dirty || busy > 0 };
  }

  // Saving something that may also be open in another window (or changed by sync): a save only goes
  // through when the stored words are still the ones this window started from. Otherwise the writer picks
  // which words to keep, and the others are put aside first (never thrown away).
  //   what, place   for the question: 'chapter', 'Version history'
  //   save()        writes; throws an error with `stored` when the stored words are not ours
  //   aside(which, stored)  puts 'mine' or 'other' aside and starts from the stored words
  //   isNew(cur)    true when the stored words changed since this window read them
  const saveNews = self.BroadcastChannel ? new BroadcastChannel('writer-chapters') : null;
  function clashSaver({ id, what, place, save, aside, load, isNew, stateEl, keep, after }) {
    let gone = false, newsTimer = null;
    async function write() {
      for (;;) {
        try { await save(); } catch (e) {
          if (!e.stored) throw e;
          while (dlg.open) await new Promise((r) => setTimeout(r, 200));
          const pick = await openDialog((done) => [
            h('h2', null, 'This ' + what + ' was changed somewhere else'),
            h('p', null, 'It has different words now, from another window or device. Which ones do you want to use? The others are kept in ' + place + '.'),
            h('div', { class: 'btns' },
              h('button', { class: 'btn secondary', onclick: () => done('other') }, 'Use the other words'),
              h('button', { class: 'btn', onclick: () => done('mine') }, 'Keep the words here'))]);
          if (pick === 'other') {
            await aside('mine', e.stored);
            if (!gone) setTimeout(route, 0);
            toast('The words from this window are in ' + place + '.');
            return;
          }
          await aside('other', e.stored);
          toast('The other words are in ' + place + '.');
          continue;
        }
        if (saveNews) saveNews.postMessage(id);
        if (after) await after();
        return;
      }
    }
    const saver = autosave(write, stateEl, keep);
    // Nothing unsaved here: show the newer words from the other window.
    async function catchUp() {
      if (gone || saver.unsaved() || dlg.open || document.visibilityState === 'hidden') return;
      const cur = await load().catch(() => null);
      if (!cur || gone || saver.unsaved() || dlg.open) return;
      if (isNew(cur)) { gone = true; route(); }
    }
    const onNews = (e) => { if (e.data === id) { clearTimeout(newsTimer); newsTimer = setTimeout(catchUp, 1500); } };
    if (saveNews) saveNews.addEventListener('message', onNews);
    window.addEventListener('focus', catchUp);
    document.addEventListener('visibilitychange', catchUp);
    return { ...saver, stop() {
      gone = true; clearTimeout(newsTimer);
      if (saveNews) saveNews.removeEventListener('message', onNews);
      window.removeEventListener('focus', catchUp);
      document.removeEventListener('visibilitychange', catchUp);
      return saver.stop();
    } };
  }
  // read() gives { title, body } as they are now (title is optional); after() runs once saved.
  function chapterSaver({ id, ch, read, stateEl, after }) {
    let base = ch.body || '', baseTitle = ch.title;
    return clashSaver({ id, what: 'chapter', place: 'Version history', stateEl, after,
      load: () => DB.getChapter(id),
      isNew: (cur) => (cur.body || '') !== base || (read().title != null && cur.title !== baseTitle),
      keep: () => { const now = read(); return { kind: 'chapter', id, title: now.title, body: now.body, base }; },
      save: async () => {
        const now = read(), change = { body: now.body, base };
        if (now.title != null && now.title !== baseTitle) change.title = now.title;
        await DB.updateChapter(id, change);
        base = now.body; if (now.title != null) baseTitle = now.title;
      },
      aside: async (which, other) => {
        const now = read();
        await DB.addSnapshot(which === 'other' ? other : { id, book_id: other.book_id, title: now.title != null ? now.title : other.title, body: now.body }, 'other-window');
        base = other.body || ''; if (which === 'mine') baseTitle = other.title;
      } });
  }
  // A vault entry has no Version history, so the words not kept become an entry in the Trash.
  function entrySaver({ id, note, read, stateEl, after }) {
    let base = DB.noteKey(note);
    return clashSaver({ id, what: 'entry', place: 'the Trash', stateEl, after,
      load: () => DB.getNote(id),
      isNew: (cur) => DB.noteKey(cur) !== base,
      keep: () => ({ kind: 'note', id, change: read(), base }),
      save: async () => { base = DB.noteKey(await DB.updateNote(id, { ...read(), base })); },
      aside: async (which, other) => {
        await DB.trashNoteCopy(which === 'other' ? other : { ...other, ...read() }, 'the other words');
        base = DB.noteKey(other);
      } });
  }

  // Words a closing page couldn't finish saving go back where they belong. Runs before the first screen.
  async function rescueUnsaved(keys) {
    let toHistory = false, toTrash = false;
    for (const k of keys) {
      try {
        const x = JSON.parse(localStorage.getItem(k));
        if (x && x.kind === 'chapter') {
          const c = await DB.getChapter(x.id);
          if (!c) { if (Date.now() - x.at < 30 * 864e5) continue; } // deleted: keep the words as long as the Trash does
          else {
            const change = { body: x.body, base: x.base };
            if (x.title != null) change.title = x.title;
            try { await DB.updateChapter(x.id, change); } catch (e) {
              if (!e.stored) throw e;
              await DB.addSnapshot({ id: x.id, book_id: c.book_id, title: x.title || c.title, body: x.body }, 'unsaved'); toHistory = true;
            }
          }
        } else if (x && x.kind === 'note') {
          const n = await DB.getNote(x.id);
          if (n) try { await DB.updateNote(x.id, { ...x.change, base: x.base }); } catch (e) {
            if (!e.stored) throw e;
            await DB.trashNoteCopy({ ...n, ...x.change }, 'not saved in time'); toTrash = true;
          }
        }
        localStorage.removeItem(k);
      } catch (e) { console.error(e); } // still there for the next start
    }
    if (toHistory) toast('Some words were not saved before the page closed. They are in that chapter\'s Version history.');
    else if (toTrash) toast('Some words were not saved before the page closed. They are in the Trash.');
  }
  function unsavedKeys() {
    try { return Object.keys(localStorage).filter((k) => k.startsWith(RESCUE)); } catch (e) { return []; }
  }

  function grow(ta) {
    if (!(ta instanceof HTMLTextAreaElement)) return;
    const y = window.scrollY;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
    window.scrollTo(0, y);
  }

  // Returns false when the website held the file back (its free-account box, gate.js). `backup`: the
  // writer's own backup, which never needs an account.
  // Save a file: the phone's "Save to" screen inside the Android app, a download in a browser.
  function download(name, data, type, { backup = false } = {}) {
    if (self.AndroidApp) {
      if (typeof data === 'string') AndroidApp.saveFile(name, type, data);
      else {
        let bin = '';
        for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode.apply(null, data.subarray(i, i + 0x8000));
        AndroidApp.saveFileBase64(name, type, btoa(bin));
      }
      return true;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name;
    if (backup) a.dataset.backup = '1';
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    if (a.dataset.held) return false;
    toast('Saved to your downloads.');
    return true;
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
  function backIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(ns, 'path'); path.setAttribute('d', 'M15 18l-6-6 6-6'); svg.appendChild(path);
    return svg;
  }
  // The phone's Back button closes an open window first, instead of leaving the page under it.
  self.__writerBack = () => { if (dlg.open) { dlg.close(); return true; } return false; };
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
    const m = location.hash.match(/^#\/(book|write|entry|pages|ebook|history|timeline|board|query|submissions|report|production|cover)\/([^/?]+)/);
    if (m) return { name: m[1], id: decodeURIComponent(m[2]) };
    if (location.hash.startsWith('#/search')) return { name: 'search' };
    if (location.hash.startsWith('#/vault')) return { name: 'vault' };
    if (location.hash.startsWith('#/trash')) return { name: 'trash' };
    if (location.hash.startsWith('#/submissions')) return { name: 'submissions' };
    if (location.hash.startsWith('#/sync')) return { name: 'sync' };
    if (location.hash.startsWith('#/goals')) return { name: 'goals' };
    if (location.hash.startsWith('#/map')) return { name: 'map' };
    if (location.hash.startsWith('#/books')) return { name: 'library', kind: 'book' };
    if (location.hash.startsWith('#/scripts')) return { name: 'library', kind: 'screenplay' };
    if (location.hash.startsWith('#/articles')) return { name: 'library', kind: 'article' };
    return { name: 'home' };
  }
  function setBar({ title, back, actions = [] }) {
    titleEl.textContent = title;
    document.title = title && title !== APP ? title + ' · ' + APP : APP;
    backBtn.hidden = !back;
    bar.classList.toggle('has-back', !!back);
    backBtn.onclick = back || null;
    actionsEl.replaceChildren(...actions.filter(Boolean));
  }
  async function route() {
    if (self.FableVoice) FableVoice.stop(); // talk to type never keeps listening on another page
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
      else if (r.name === 'trash') await showTrash(token);
      else if (r.name === 'submissions') await showSubmissions(r.id, token);
      else if (r.name === 'query') await showQuery(r.id, token);
      else if (r.name === 'sync') await showSync(token);
      else if (r.name === 'goals') await showGoals(token);
      else if (r.name === 'map') await showMap(token);
      else if (r.name === 'timeline') await showTimeline(r.id, token);
      else if (r.name === 'board') await showBoard(r.id, token);
      else if (r.name === 'report') await showReport(r.id, token);
      else if (r.name === 'production') await showProduction(r.id, token);
      else if (r.name === 'cover') await showCover(r.id, token);
      else if (r.name === 'history') await showHistory(r.id, token);
      else if (r.name === 'pages') await showPages(r.id, token);
      else if (r.name === 'ebook') await showPages(r.id, token, true);
      else if (r.name === 'library') await showLibrary(token, r.kind);
      else await showHome(token);
    } catch (e) {
      console.error(e);
      if (token === routeToken) view.replaceChildren(h('div', { class: 'notice' }, 'Something went wrong: ' + e.message));
    }
  }
  const stale = (token) => token !== routeToken;
  // Desktop layout (three panels) on wide screens; phone layout otherwise.
  const isWide = () => innerWidth >= 1000;
  const writeHash = (id) => '#/write/' + encodeURIComponent(id);
  const bookHash = (id) => '#/book/' + encodeURIComponent(id);

  // ---- Library (#/) ----
  let librarySort = 'recent';
  const SORTS = { recent: 'Last edited', title: 'Title A–Z', newest: 'Newest first', series: 'By series' };

  // ---- Front page (#/): what are you writing? ----
  const kindOf = (b) => (b && (b.kind === 'screenplay' || b.kind === 'article') ? b.kind : 'book');
  const isArticle = (b) => kindOf(b) === 'article';
  const shelfHash = (b) => (kindOf(b) === 'screenplay' ? '#/scripts' : kindOf(b) === 'article' ? '#/articles' : '#/books');
  async function showHome(token) {
    const [books, lastId, today] = await Promise.all([DB.listBooks(), DB.getSetting('lastChapter'), goalStatus()]);
    const last = lastId ? await DB.getChapter(lastId) : null;
    const lastBook = last ? books.find((b) => b.id === last.book_id) : null;
    if (stale(token)) return;
    setBar({ title: APP, actions: [iconBtn('search', 'Search', () => nav('#/search')), iconBtn('vault', 'Vault', () => nav('#/vault')), iconBtn('more', 'More', libraryMenu)] });
    const nBooks = books.filter((b) => kindOf(b) === 'book').length, nScripts = books.filter((b) => kindOf(b) === 'screenplay').length, nArticles = books.filter(isArticle).length;
    const choice = (kind, ic, title, sub, count, hash) => h('button', { class: 'choice choice-' + kind, onclick: () => nav(hash) },
      h('span', { class: 'choice-icon' }, icon(ic)),
      h('span', { class: 'choice-text' }, h('b', null, title), h('span', null, sub), h('small', null, count)),
      icon('next'));
    view.className = 'home-main';
    view.replaceChildren(
      h('h2', { class: 'home-q' }, 'What are you writing?'),
      h('div', { class: 'choices' },
        choice('book', 'book', 'A book', 'Novels, stories, memoir, nonfiction', nBooks ? plural(nBooks, 'book') : 'Start your first one', '#/books'),
        choice('screenplay', 'film', 'A screenplay', 'Film and TV scripts, in standard screenplay format', nScripts ? plural(nScripts, 'screenplay') : 'Start your first one', '#/scripts'),
        choice('article', 'edit', 'An article', 'Essays, blog posts, magazine and news pieces', nArticles ? plural(nArticles, 'article') : 'Start your first one', '#/articles')),
      last && lastBook ? h('button', { class: 'continue', onclick: () => nav(writeHash(last.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastBook.title), h('span', null, kindOf(lastBook) === 'screenplay' ? 'Screenplay' : isArticle(lastBook) ? 'Article' : (last.title || 'Untitled chapter'))),
        icon('next')) : null,
      books.length ? todayCard(today) : null);
  }

  // The cover on a book's card: a small copy (b.details.thumb), made once for each new cover so a long library stays light.
  const coverKey = (d) => d.cover.length + ':' + d.cover.slice(-24);
  function cardCover(b) {
    const d = b.details || {};
    if (!d.cover) return null;
    const im = h('img', { class: 'card-cover', alt: '' });
    if (d.thumb && d.thumbOf === coverKey(d)) { im.src = d.thumb; return im; }
    thumbs = thumbs.then(async () => {
      try {
        const thumb = await resizeImage(await (await fetch(d.cover)).blob(), 200);
        im.src = thumb;
        await DB.updateBook(b.id, { details: { thumb, thumbOf: coverKey(d) }, quiet: true });
      } catch (e) { im.remove(); }
    });
    return im;
  }
  let thumbs = Promise.resolve(); // one at a time
  async function showLibrary(token, kind) {
    kind = kind === 'screenplay' || kind === 'article' ? kind : 'book';
    const script = kind === 'screenplay', article = kind === 'article';
    const noun = script ? 'screenplay' : article ? 'article' : 'book';
    const [all, lastId, savedSort, today] = await Promise.all([DB.listBooks(), DB.getSetting('lastChapter'), DB.getSetting('librarySort'), goalStatus()]);
    const books = all.filter((b) => kindOf(b) === kind);
    if (savedSort) librarySort = savedSort;
    const last = lastId ? await DB.getChapter(lastId) : null;
    const lastBook = last ? books.find((b) => b.id === last.book_id) : null;
    if (stale(token)) return;

    setBar({ title: script ? 'Screenplays' : article ? 'Articles' : 'Books', back: () => goBack('#/'), actions: [iconBtn('vault', 'Vault', () => nav('#/vault')), iconBtn('more', 'More', libraryMenu)] });

    const searchBox = h('button', { class: 'search search-btn', onclick: () => nav('#/search') },
      icon('search'), h('span', null, 'Search all your writing'));
    const sortBtn = h('button', { class: 'text-btn', onclick: chooseSort }, icon('sort'), SORTS[librarySort]);
    const listEl = h('div', { class: 'book-grid' });

    view.replaceChildren(
      h('div', { class: 'tools' }, searchBox),
      last && lastBook ? h('button', { class: 'continue', onclick: () => nav(writeHash(last.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastBook.title), h('span', null, article ? 'Article' : last.title || 'Untitled chapter')),
        icon('next')) : null,
      books.length ? todayCard(today) : null,
      h('div', { class: 'section-head' }, h('span', null, books.length ? plural(books.length, noun) : ''), sortBtn),
      listEl,
      h('button', { class: 'btn fab', onclick: () => newBook(kind) }, icon('plus'), 'New ' + noun));

    function render() {
      const sorted = books.slice().sort(
        librarySort === 'title' ? (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
          : librarySort === 'newest' ? (a, b) => b.created - a.created
            : librarySort === 'series' ? (a, b) => {
              const x = (a.series && a.series.name) || '\uffff' + a.title, y = (b.series && b.series.name) || '\uffff' + b.title;
              return x.localeCompare(y, undefined, { sensitivity: 'base' }) || ((a.series && a.series.num) || 0) - ((b.series && b.series.num) || 0);
            }
            : (a, b) => b.updated - a.updated);
      if (!sorted.length) {
        listEl.replaceChildren(article
          ? h('div', { class: 'empty' }, icon('edit'), h('h2', null, 'Start your first article'),
            h('p', null, 'Articles are one piece, no chapters: essays, blog posts, magazine and news stories. Export them in the format editors expect.'),
            h('button', { class: 'btn', onclick: () => newBook(kind) }, icon('plus'), 'New article'))
          : script
          ? h('div', { class: 'empty' }, icon('film'), h('h2', null, 'Start your first screenplay'),
            h('p', null, 'Type, and Fablesmith formats it as a screenplay: Tab or the buttons switch between scene heading, action, character and dialogue.'),
            h('button', { class: 'btn', onclick: () => newBook(kind) }, icon('plus'), 'New screenplay'))
          : h('div', { class: 'empty' }, icon('book'),
            h('h2', null, 'Start your first book'),
            h('p', null, 'Books and stories you write live here. Each one has its own chapters.'),
            h('button', { class: 'btn', onclick: () => newBook(kind) }, icon('plus'), 'New book')));
        return;
      }
      listEl.replaceChildren(...sorted.map((b) => h('div', { class: 'card' }, cardCover(b),
        h('a', { class: 'main', href: bookHash(b.id), onclick: (e) => { e.preventDefault(); nav(bookHash(b.id)); } },
          h('div', { class: 'name' }, b.title),
          seriesText(b) || worldOf(b) ? h('div', { class: 'sub series-line' }, [seriesText(b), worldOf(b) ? 'World: ' + worldOf(b) : ''].filter(Boolean).join(' · ')) : null,
          h('div', { class: 'sub' }, (script ? 'About ' + plural(Math.max(1, Math.round(b.words / 170)), 'page') + ' · ' : article ? '' : plural(b.chapters, 'chapter') + ' · ') + plural(b.words, 'word') + ' · edited ' + relTime(b.updated))),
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

  async function newBook(kind) {
    const script = kind === 'screenplay', article = kind === 'article';
    const title = await askText({ title: script ? 'New screenplay' : article ? 'New article' : 'New book', placeholder: script ? 'Screenplay title' : article ? 'Headline' : 'Book or story title', ok: 'Create' });
    if (!title) return;
    const b = await DB.createBook(title, script ? 'screenplay' : article ? 'article' : 'book');
    nav(writeHash(b.lastChapter));
  }

  async function bookMenu(b) {
    if (kindOf(b) === 'screenplay') return scriptMenu(b);
    const article = isArticle(b);
    const v = await actionSheet(b.title, article ? [
      { label: 'Page view', sub: 'See it as finished pages', icon: 'pages', value: 'pages' },
      { label: 'Page setup', sub: 'Page size, font, spacing, margins', icon: 'setup', value: 'setup' },
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Article details', sub: 'Byline, subhead, your contact details, rights offered', icon: 'edit', value: 'details' },
      { label: 'Word goal and deadline', icon: 'target', value: 'goal' },
      { label: 'Pitch letter', sub: 'Build the email you send an editor', icon: 'note', value: 'query' },
      { label: 'Submissions', sub: 'Where you sent it, when, and what they said', icon: 'send', value: 'subs' },
      { label: 'Submission copy for editors (.docx)', sub: 'Standard article format: contact details, word count, byline, double spaced, ends with ###', icon: 'word', value: 'manuscript' },
      { label: 'Export as PDF', sub: 'Looks exactly like Page view', icon: 'pages', value: 'pdf' },
      { label: 'Export to Word (.docx)', icon: 'word', value: 'docx' },
      { label: 'Copy for an editor (.docx)', sub: 'Your notes as comments; their edits come back as changes you accept or turn down', icon: 'edit', value: 'review' },
      { label: 'Export as text (.txt)', icon: 'download', value: 'txt' },
      { label: 'Move to Books', sub: 'Make it a book with chapters', icon: 'book', value: 'tobook' },
      { label: 'Delete article', icon: 'trash', value: 'delete', danger: true },
    ] : [
      { label: 'Page view', sub: 'See it as finished pages', icon: 'pages', value: 'pages' },
      { label: 'Page setup', sub: 'Page size, font, spacing, margins', icon: 'setup', value: 'setup' },
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Book details and front matter', sub: 'Author, copyright, dedication, about the author, cover', icon: 'edit', value: 'details' },
      { label: 'Word goal and finish date', icon: 'target', value: 'goal' },
      { label: 'Outline board', sub: 'A card per chapter and scene: summary, status, drag to reorder', icon: 'board', value: 'board' },
      { label: 'Revision report', sub: 'Pacing, sentence lengths, most-used words, repeated phrases, clichés, chapter by chapter', icon: 'check', value: 'report' },
      { label: 'Cover maker', sub: 'Make the cover: picture (yours, the vault\'s or AI), title, author, back-cover words. Ebook, or the whole paperback cover', icon: 'image', value: 'covermake' },
      { label: 'Cover size', sub: 'Spine width and full cover size for a paperback, plus a template', icon: 'image', value: 'cover' },
      { label: 'Audiobook', sub: 'Each chapter as a sound file in the phone app\'s voice, or a narration script', icon: 'play', value: 'audio' },
      ...(window.FABLE_BOOK_LINKS || []).map((x, i) => ({ label: x.label, sub: x.sub, icon: x.icon || 'send', value: 'link:' + i })),
      ...(window.FABLE_SHARE ? [{ label: 'Share a reading link', sub: 'A private link anyone can open to read the book. Update it or stop sharing any time', icon: 'send', value: 'share' }] : []),
      { label: 'Add a part', sub: 'A "Part One" title page at the end; move it where it goes', icon: 'book', value: 'part' },
      { label: 'Story timeline', sub: 'What happens when, in order', icon: 'timeline', value: 'timeline' },
      { label: 'Preview as ebook', sub: 'See it the way an e-reader shows it', icon: 'book', value: 'ebookview' },
      { label: 'Check for printing', sub: 'Margins, page count and pictures against Amazon KDP and IngramSpark rules', icon: 'check', value: 'printcheck' },
      { label: 'Export as ebook (.epub)', sub: 'For Kindle, Apple Books, Google Play Books, Kobo', icon: 'book', value: 'epub' },
      { label: 'Export as PDF', sub: 'Looks exactly like Page view', icon: 'pages', value: 'pdf' },
      { label: 'Export to Word (.docx)', icon: 'word', value: 'docx' },
      { label: 'Manuscript for agents and publishers (.docx)', sub: 'Standard manuscript format: double spaced, title page, word count, page headers', icon: 'word', value: 'manuscript' },
      { label: 'Copy for an editor (.docx)', sub: 'Your notes as comments; their edits come back as changes you accept or turn down', icon: 'edit', value: 'review' },
      { label: 'Query letter and synopsis', sub: 'Build the letter agents ask for, and a one-page synopsis', icon: 'note', value: 'query' },
      { label: 'Submissions', sub: 'Where you sent it, when, and what they said', icon: 'send', value: 'subs' },
      { label: 'Export as text (.txt)', icon: 'download', value: 'txt' },
      { label: 'Move to Articles', sub: 'For an essay, blog post or magazine piece: one piece, no chapters', icon: 'edit', value: 'toarticle' },
      { label: 'Delete book', icon: 'trash', value: 'delete', danger: true },
    ]);
    if (v === 'pages') nav('#/pages/' + encodeURIComponent(b.id));
    else if (v === 'setup') { if (await pageSetup(b.id)) route(); }
    else if (v === 'rename') {
      const t = await askText({ title: article ? 'Rename article' : 'Rename book', value: b.title });
      if (t && t !== b.title) {
        await DB.updateBook(b.id, { title: t });
        if (article) { const [c] = await DB.listChapters(b.id); if (c) await DB.updateChapter(c.id, { title: t }); }
        route();
      }
    } else if (v === 'pdf') {
      await exportPdf(b.id);
    } else if (v === 'printcheck') { await printCheck(b.id);
    } else if (v === 'epub') {
      await exportEpub(b.id);
    } else if (v === 'details') {
      if (await bookDetails(b.id) && parse().name !== 'library') route();
    } else if (v === 'board') {
      nav('#/board/' + encodeURIComponent(b.id));
    } else if (v === 'report') {
      nav('#/report/' + encodeURIComponent(b.id));
    } else if (v === 'covermake') {
      nav('#/cover/' + encodeURIComponent(b.id));
    } else if (v === 'cover') {
      coverCalculator(b.id);
    } else if (v === 'audio') {
      audiobook(b.id);
    } else if (String(v).startsWith('link:')) {
      const L = (window.FABLE_BOOK_LINKS || [])[+String(v).slice(5)];
      if (L) await L.run(b.id);
    } else if (v === 'share') {
      shareBook(b.id);
    } else if (v === 'part') {
      const all = await DB.listChapters(b.id);
      const t = await askText({ title: 'New part', value: 'Part ' + (all.filter((x) => x.part).length + 1), placeholder: 'e.g. Part One: The Fall' });
      if (t != null) { await DB.createChapter(b.id, t, { part: true }); if (parse().name === 'book') route(); else nav(bookHash(b.id)); }
    } else if (v === 'timeline') {
      nav('#/timeline/' + encodeURIComponent(b.id));
    } else if (v === 'goal') {
      if (await setBookGoal(b.id)) route();
    } else if (v === 'ebookview') {
      nav('#/ebook/' + encodeURIComponent(b.id));
    } else if (v === 'manuscript') {
      await exportManuscript(b.id);
    } else if (v === 'docx' || v === 'txt' || v === 'review') {
      await exportBook(b.id, v);
    } else if (v === 'query') {
      nav('#/query/' + encodeURIComponent(b.id));
    } else if (v === 'subs') {
      nav('#/submissions/' + encodeURIComponent(b.id));
    } else if (v === 'toarticle' || v === 'tobook') {
      await moveKind(b, v === 'toarticle' ? 'article' : 'book');
    } else if (v === 'delete') {
      const ok = await confirmBox({ title: 'Delete "' + b.title + '"?', message: article ? 'It moves to the Trash, and stays there for ' + DB.TRASH_DAYS + ' days in case you change your mind.' : 'It moves to the Trash with all its chapters, and stays there for ' + DB.TRASH_DAYS + ' days in case you change your mind. Your vault entries are kept.', ok: 'Delete', danger: true });
      if (!ok) return;
      const tid = await DB.deleteBook(b.id);
      if (parse().name === 'library') route(); else replace('#/');
      toast('"' + b.title + '" moved to the Trash.', { label: 'Undo', fn: async () => { await DB.restoreTrash(tid); route(); } });
    }
  }

  // PDF: lay the book out on real pages (the same engine as Page view) in a hidden
  // area that only shows when printing, then hand it to the device's "save as PDF".
  // o.changed: a screenplay with locked pages, only the pages this revision changed.
  async function exportPdf(bookId, o) {
    const [book, chapters] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    if (!book) return;
    // A colored page is for reading on a screen; a printer needs plain white pages.
    const paper = await getPaper();
    let keepPaper = false;
    if (paper && paper.k !== 'white') {
      const v = await actionSheet('Page color in the PDF', [
        { label: paper.name, sub: 'For reading on a screen', icon: 'pages', value: 'color' },
        { label: 'White', sub: 'For printing, or for Amazon KDP', icon: 'pages', value: 'white' }]);
      if (!v) return;
      keepPaper = v === 'color';
    }
    const old = document.getElementById('print-root'); if (old) old.remove();
    const oldStyle = document.getElementById('print-page'); if (oldStyle) oldStyle.remove();
    const s = kindOf(book) === 'screenplay' ? Object.assign(Fmt.settings(book), { page: 'letter' }) : Fmt.settings(book);
    const P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    const root = h('div', { id: 'print-root', class: keepPaper ? 'keep-paper' : null });
    document.body.append(root);
    const bleed = s.bleed && kindOf(book) !== 'screenplay' ? 0.125 : 0;   // KDP: +0.125" wide, +0.25" tall
    document.head.append(h('style', { id: 'print-page' }, '@page { size: ' + (P.w + bleed) + 'in ' + (P.h + 2 * bleed) + 'in; margin: 0; }'));
    toast('Making your PDF…');
    savedAuthor = (await DB.getSetting('authorName')) || '';
    if (kindOf(book) !== 'screenplay') await loadPictures(book, await DB.bookChapters(book.id));
    const L = kindOf(book) === 'screenplay' ? scriptPaginator(book, root, { scale: 1 }) : paginator(book, root, { scale: 1 });
    root.style.setProperty('--pv-font', L.font);
    await L.fontsReady();
    await L.run(L.steps(chapters));
    if (o && o.changed) {
      for (const p of L.pages) if (p.title || !p.item.querySelector('.spp-rev')) p.item.remove();
      if (!root.children.length) { root.remove(); toast('No page has changed since this revision started.'); return; }
    }
    hideToast();
    const name = safeName(book.title);
    const oldTitle = document.title;
    document.title = book.title; // becomes the PDF's title
    setTimeout(() => { document.title = oldTitle; }, 60000);
    if (self.AndroidApp && AndroidApp.printPdf) {
      AndroidApp.printPdf(name, P.w + bleed, P.h + 2 * bleed);   // Android's print screen: choose "Save as PDF"
    } else if (self.WriterDesktop && WriterDesktop.printPdf) {
      const ok = await WriterDesktop.printPdf(name);
      if (ok) toast('PDF saved.');
    } else {
      window.print();
    }
  }

  async function exportManuscript(bookId) {
    let book = await DB.getBook(bookId);
    if (!book) return;
    const d = Fmt.details(book);
    if (!d.author || !d.contact) {
      const ok = await confirmBox({ title: 'Your name and contact details', message: isArticle(book) ? 'The first page of an article you send to an editor has your name, address, email and phone in the top corner, and your byline under the headline. Add them now? (You can also skip this.)' : 'A manuscript\'s first page has your name, address, email and phone, so agents can reach you. Add them now? (You can also skip this.)', ok: 'Add them' });
      if (ok) { await bookDetails(bookId); book = await DB.getBook(bookId); }
    }
    const chapters = await DB.bookChapters(bookId);
    download(safeName(book.title) + (isArticle(book) ? ' - submission.docx' : ' - manuscript.docx'), Docx.manuscript(book, chapters, { author: Fmt.details(book).author || (await DB.getSetting('authorName')), article: isArticle(book) }), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  async function exportEpub(bookId) {
    const [book, chapters, saved] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId), DB.getSetting('authorName')]);
    if (!book) return;
    let author = Fmt.details(book).author;
    if (!author) {
      author = await askText({ title: 'Author name for the ebook', value: saved || '', placeholder: 'Your name or pen name', ok: 'Make ebook', allowEmpty: true });
      if (author == null) return;
      await DB.setSetting('authorName', author);
      if (author) await DB.updateBook(bookId, { details: { author }, quiet: true });
    }
    if (chapters.some((c) => Fmt.parse(c.body || '').some((b) => b.kind === 'pic' && /^(page|edge|spread|half)$/.test(b.size)))) {
      const v = await actionSheet('Which kind of ebook?', [
        { label: 'Fixed pages', sub: 'Every page looks exactly like Page view. Best for picture books on Kindle and Apple Books', icon: 'pages', value: 'fixed' },
        { label: 'Flowing text', sub: 'Readers can change the text size. Best when it is mostly words', icon: 'book', value: 'flow' }]);
      if (!v) return;
      if (v === 'fixed') { await exportFixedEpub(await DB.getBook(bookId), chapters, author); return; }
    }
    download(safeName(book.title) + '.epub', Books.epub(book, chapters, author, await loadPictures(book, chapters), await getPaper().then((p) => (p ? [p.bg, p.fg] : null))), 'application/epub+zip');
  }

  // Characters and places brought in from a Scrivener project become vault entries (unless they exist).
  async function addImportedEntries(entries) {
    if (!entries || !entries.length) return 0;
    const have = new Set((await DB.listNoteMeta()).map((m) => m.title.toLowerCase()));
    let n = 0;
    for (const e of entries) {
      if (!e.title || have.has(e.title.toLowerCase())) continue;
      await DB.createNote({ title: e.title, type: e.type, body: e.body || TYPES[e.type].template });
      have.add(e.title.toLowerCase()); n++;
    }
    if (n) setTimeout(() => toast('Also added ' + plural(n, 'character or place', 'characters and places') + ' to your vault.'), 3500);
    return n;
  }
  // A Scrivener project: a zipped .scriv folder (any device) or the .scriv folder itself (computers).
  async function importScrivener() {
    const canFolder = 'webkitdirectory' in document.createElement('input') && !self.AndroidApp;
    const how = canFolder ? await actionSheet('Import a Scrivener project', [
      { label: 'Choose the project folder (.scriv)', sub: 'On Windows it is a folder ending in .scriv. On a Mac, zip it first (right-click › Compress).', icon: 'upload', value: 'folder' },
      { label: 'Choose a zipped project (.zip)', icon: 'upload', value: 'zip' }]) : 'zip';
    if (!how) return;
    if (how === 'zip') {
      if (!canFolder) toast('Pick the project as a .zip file (zip the .scriv folder on your computer first).');
      const f = await pickFile('.zip,application/zip');
      if (f) openDocument(f.name.replace(/\.zip$/i, '') + '.zip', new Uint8Array(await f.arrayBuffer()));
      return;
    }
    const files = await new Promise((resolve) => {
      const inp = h('input', { type: 'file', style: 'display:none' });
      inp.webkitdirectory = true;
      inp.addEventListener('change', () => { resolve([...inp.files]); inp.remove(); });
      inp.addEventListener('cancel', () => { resolve(null); inp.remove(); });
      document.body.append(inp); inp.click();
    });
    if (!files || !files.length) return;
    const byPath = new Map(files.map((f) => [f.webkitRelativePath || f.name, f]));
    let doc;
    try { doc = await Books.fromScrivener([...byPath.keys()], (p) => byPath.get(p).text()); } catch (e) { toast(e.message); return; }
    if (!doc.chapters.length) doc.chapters = [{ title: 'Chapter 1', body: '' }];
    const b = await DB.createBookFrom(doc.title, doc.chapters, doc.kind);
    await addImportedEntries(doc.entries);
    replace(bookHash(b.id));
    toast('Imported "' + doc.title + '": ' + plural(doc.chapters.length, 'chapter') + '.');
  }

  // Pictures in a Word file become vault entries, like pictures added with Format → Picture.
  async function importPictures(doc, book) {
    if (!doc.pictures || !doc.pictures.length) return 0;
    const taken = new Set((await DB.listNoteMeta()).map((m) => m.title.toLowerCase()));
    let n = 0, no = 0;
    for (const p of doc.pictures) {
      let image = null, title;
      try { image = await resizeImage(new Blob([p.bytes], { type: p.type }), 1800); } catch (e) { doc.missed.push('a picture that wouldn\'t open'); }
      do { title = (doc.title || 'Word file').replace(/[\]|[]/g, ' ').trim() + ' picture ' + (++no); } while (taken.has(title.toLowerCase()));
      for (const c of doc.chapters) {
        c.body = image ? c.body.split(p.key).join(title) : c.body.split('\n').filter((l) => l.indexOf(p.key) < 0).join('\n');
      }
      if (!image) continue;
      const e = await DB.createNote({ title, type: 'thing', body: 'A picture for the book.', world: book ? worldOf(book) : '' });
      await DB.updateNote(e.id, { image }); taken.add(title.toLowerCase()); n++;
    }
    return n;
  }

  // Open a document (Word, ePub, text, Markdown) as a new book.
  async function openDocument(name, bytes) {
    let doc;
    try { doc = await Books.read(name, bytes); } catch (e) { toast(e.message || 'Fablesmith couldn\'t open that file.'); return; }
    // Already opened this file before? Offer the copy with your edits instead of making another one.
    const key = String(name || '').toLowerCase();
    const mine = (await DB.listBooks()).filter((x) => (x.source && x.source.toLowerCase() === key) || x.title === doc.title)
      .sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const rv = doc.review || { changes: 0, comments: 0 };
    const fromEditor = rv.changes || rv.comments;
    const what = [rv.changes ? plural(rv.changes, 'suggested change') : '', rv.comments ? plural(rv.comments, 'comment') : ''].filter(Boolean).join(' and ');
    if (mine.length) {
      const have = mine[0];
      const v = await actionSheet('You already have "' + have.title + '"', [
        fromEditor ? { label: 'Bring in the changes and comments', sub: what + ' go into your copy for you to accept or turn down', icon: 'edit', value: 'editor' } : null,
        { label: 'Open my copy', sub: 'The one with your edits, changed ' + relTime(have.updated), icon: 'book', value: 'mine' },
        { label: 'Make a new copy from the file', sub: 'Your edited copy stays in your shelf too', icon: 'upload', value: 'new' }].filter(Boolean));
      if (!v) return;
      if (v === 'mine') { replace(bookHash(have.id)); return; }
      if (v === 'editor') { await bringInEditorCopy(have, doc, what); return; }
    }
    // Opened from the Articles shelf: it becomes an article (one piece, no chapters).
    const asArticle = parse().kind === 'article' && doc.kind !== 'screenplay';
    const pics = await importPictures(doc);
    const b = await DB.createBookFrom(doc.title, doc.chapters, asArticle ? 'article' : doc.kind, name);
    await addImportedEntries(doc.entries);
    replace(bookHash(b.id));
    const isBook = /\.epub$/i.test(name);
    if (doc.missed && doc.missed.length) {
      await openDialog((done) => [h('h2', null, 'Some things didn\'t come along'),
        h('p', null, '"' + b.title + '" is open, but Fablesmith couldn\'t bring in: ' + doc.missed.join(', ') + '.'),
        h('p', null, 'Your Word file is unchanged, so you can copy what you need from it.'),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(true) }, 'OK'))]);
    }
    toast('Opened "' + b.title + '"' + (asArticle ? '' : ': ' + plural(doc.chapters.length, 'chapter')) + (pics ? ' and ' + plural(pics, 'picture') : '') + (fromEditor ? '. It has ' + what + ' to go through.' : '.'), isBook ? { label: 'Read it', fn: () => nav('#/ebook/' + encodeURIComponent(b.id)) } : null);
  }
  // An editor sent your Word file back with tracked changes and comments: put them into your copy.
  // Each chapter is matched by its title (or place); the old text is kept in Version history.
  async function bringInEditorCopy(book, doc, what) {
    await importPictures(doc, book);
    const mine = await DB.bookChapters(book.id);
    let theirs = doc.chapters;
    if (isArticle(book) && theirs.length > 1) {
      theirs = [{ title: book.title, body: theirs.map((c, i) => (i && c.title ? '# ' + c.title + '\n\n' : '') + c.body.trim()).join('\n\n'), notes: [].concat(...theirs.map((c) => c.notes || [])) }];
    }
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const nameOf = (c, i) => norm(c.title || 'Chapter ' + (i + 1));
    const used = new Set();
    let updated = 0, added = 0;
    for (let i = 0; i < theirs.length; i++) {
      const t = theirs[i];
      let m = mine.find((c, k) => !used.has(c.id) && nameOf(c, k) === norm(t.title || 'Chapter ' + (i + 1)));
      if (!m && theirs.length === mine.length && !used.has(mine[i].id)) m = mine[i];
      if (isArticle(book) && !m) m = mine[0];
      if (m) {
        used.add(m.id);
        if (m.body !== t.body) { await DB.addSnapshot(m, 'before-editor'); await DB.updateChapter(m.id, { body: t.body }); updated++; }
        if (t.notes && t.notes.length) {
          const have = (await DB.getSetting('notes:' + m.id)) || [];
          const seen = new Set(have.map((n) => n.note + '\u0000' + n.text));
          await DB.setSetting('notes:' + m.id, have.concat(t.notes.filter((n) => !seen.has(n.note + '\u0000' + n.text))));
        }
      } else {
        const c = await DB.createChapter(book.id, t.title || 'Chapter ' + (mine.length + added + 1));
        await DB.updateChapter(c.id, { body: t.body });
        if (t.notes && t.notes.length) await DB.setSetting('notes:' + c.id, t.notes);
        added++;
      }
    }
    replace(bookHash(book.id));
    toast('Brought in ' + what + (added ? ', and ' + plural(added, 'new chapter') : '') + '. Open a chapter to go through them; its old text is in Version history.');
  }
  async function pickDocument() {
    const f = await pickFile('.docx,.pdf,.epub,.txt,.md,.markdown,.zip,.fountain,.fdx,application/zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/epub+zip,text/plain,text/markdown');
    if (f) openDocument(f.name, new Uint8Array(await f.arrayBuffer()));
  }
  // Files handed over by the phone ("Open with", "Share") or the computer ("Open with").
  function fromBase64(b64) { const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  self.__writerOpenFile = (name, b64) => openDocument(name, fromBase64(b64));
  async function checkHandedFile() {
    try {
      if (self.AndroidApp && AndroidApp.takePendingFile) {
        const j = AndroidApp.takePendingFile();
        if (j) { const f = JSON.parse(j); await openDocument(f.name, fromBase64(f.data)); }
      } else if (self.WriterDesktop && WriterDesktop.takePendingFile) {
        const f = await WriterDesktop.takePendingFile();
        if (f) await openDocument(f.name, fromBase64(f.data));
      }
    } catch (e) { console.error(e); }
  }
  self.__writerCheckFile = checkHandedFile;

  // Books <-> Articles. Chapters join into one piece (each title becomes a heading) when it becomes an article.
  async function moveKind(b, kind) {
    const chapters = await DB.bookChapters(b.id);
    if (kind === 'article' && chapters.length > 1) {
      const ok = await confirmBox({ title: 'Make "' + b.title + '" an article?', message: 'Its ' + chapters.length + ' chapters join into one piece, and each chapter title becomes a heading in the text. Version history keeps the chapters as they were.', ok: 'Make it an article' });
      if (!ok) return;
      for (const c of chapters) await DB.addSnapshot({ id: c.id, book_id: b.id, title: c.title, body: c.body }, 'before-move').catch(() => {});
      const body = chapters.map((c, i) => (i && c.title ? '# ' + c.title + '\n\n' : '') + c.body.trim()).join('\n\n');
      await DB.updateChapter(chapters[0].id, { title: b.title, body });
      for (const c of chapters.slice(1)) await DB.deleteChapter(c.id);
    } else if (kind === 'article' && chapters[0]) {
      await DB.updateChapter(chapters[0].id, { title: b.title });
    }
    await DB.updateBook(b.id, { kind });
    toast('"' + b.title + '" is now in ' + (kind === 'article' ? 'Articles.' : 'Books.'), { label: 'Go there', fn: () => nav(kind === 'article' ? '#/articles' : '#/books') });
    route();
  }

  async function exportBook(bookId, kind) {
    const [book, chapters] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    if (!book) return;
    const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (kind === 'docx' || kind === 'review') {
      // Notes and unfinished suggested changes: ask whether this copy is for an editor.
      const notes = new Map();
      for (const c of chapters) { const n = (await DB.getSetting('notes:' + c.id)) || []; if (n.length) notes.set(c.id, n); }
      const pending = chapters.some((c) => Fmt.hasChanges(c.body));
      if (kind === 'docx' && (notes.size || pending)) {
        const v = await actionSheet('Which Word copy?', [
          { label: 'Copy for an editor or beta reader', sub: 'Your notes as Word comments' + (pending ? ', suggested changes still marked' : '') + ', and Track Changes switched on', icon: 'edit', value: 'review' },
          { label: 'Clean copy', sub: 'No notes' + (pending ? ', suggested changes accepted' : ''), icon: 'word', value: 'docx' }]);
        if (!v) return;
        kind = v;
      }
      if (kind === 'review') {
        const author = Fmt.details(book).author || (await DB.getSetting('authorName')) || 'Author';
        if (download(safeName(book.title) + ' - for review.docx', Docx.build(book, chapters, { review: { author, notes }, pics: await loadPictures(book, chapters) }), DOCX)) toast('Made a copy for review. When it comes back with changes, open it in Fablesmith and choose "Bring in the changes and comments".');
      } else download(safeName(book.title) + '.docx', Docx.build(book, chapters, { pics: await loadPictures(book, chapters) }), DOCX);
    } else {
      let out = book.title + '\n';
      if (isArticle(book)) { const d = Fmt.details(book); out += (d.subtitle ? d.subtitle + '\n' : '') + (d.author ? 'By ' + d.author + '\n' : '') + '\n' + chapters.map((c) => Fmt.accept(c.body)).join('\n\n') + '\n'; }
      else chapters.forEach((c, i) => { out += '\n\n' + chapterName(c, i) + '\n\n' + Fmt.accept(c.body) + '\n'; });
      download(safeName(book.title) + '.txt', out, 'text/plain');
    }
  }

  async function libraryMenu() {
    const v = await actionSheet(APP, [
      { label: 'Open a document', sub: 'Word, PDF, ePub, text, Markdown; screenplays from Final Draft (.fdx) or Fountain', icon: 'upload', value: 'open' },
      { label: 'Import a Scrivener project', sub: 'Chapters, scenes, characters and places', icon: 'upload', value: 'scrivener' },
      { label: 'Options', sub: 'Light or dark, page markers, cursor pad', icon: 'setup', value: 'options' },
      { label: 'Goals and streaks', sub: 'Words a day, days in a row, book deadlines', icon: 'target', value: 'goals' },
      { label: 'Submissions', sub: 'Agents, publishers and magazines you sent work to', icon: 'send', value: 'subs' },
      { label: 'Trash', sub: 'Deleted books, chapters and vault entries, kept ' + DB.TRASH_DAYS + ' days', icon: 'trash', value: 'trash' },
      { label: 'Backups and sync', sub: Sync.available ? 'Automatic backups, and syncing your phone and computer' : 'Save or restore a backup file', icon: 'download', value: 'sync' },
      { label: 'About Fablesmith and updates', sub: 'Version, and checking for a new one', icon: 'book', value: 'about' },
    ]);
    if (v === 'open') {
      pickDocument();
    } else if (v === 'trash') {
      nav('#/trash');
    } else if (v === 'subs') {
      nav('#/submissions');
    } else if (v === 'scrivener') {
      importScrivener();
    } else if (v === 'goals') {
      nav('#/goals');
    } else if (v === 'options') {
      optionsMenu(null);
    } else if (v === 'sync') {
      nav('#/sync');
    } else if (v === 'about') {
      aboutMenu();
    }
  }

  // ---- Book (#/book/:id): chapter list ----
  async function showBook(id, token) {
    const [book, chapters] = await Promise.all([DB.getBook(id), DB.listChapters(id)]);
    if (stale(token)) return;
    const back = () => goBack(shelfHash(book));
    if (!book) { setBar({ title: 'Not found', back }); view.replaceChildren(h('div', { class: 'notice' }, 'This book no longer exists.')); return; }
    if (kindOf(book) === 'screenplay') { await showScriptHome(book, chapters, token); return; }
    // An article is one piece: go straight to writing it.
    if (isArticle(book)) {
      const c = chapters[0] || await DB.createChapter(book.id);
      if (stale(token)) return;
      history.replaceState({ d: depth() }, '', writeHash(c.id)); route(); return;
    }

    setBar({
      title: book.title, back,
      actions: [iconBtn('search', 'Search this book', () => { searchState.scope = book.id; nav('#/search'); }),
        iconBtn('more', 'Book options', () => bookMenu(book))],
    });
    const total = chapters.reduce((n, c) => n + c.words, 0);
    const lastCh = chapters.find((c) => c.id === book.lastChapter && !c.part);
    // Scenes: the full text is needed to find each chapter's scenes.
    const bodies = new Map((await DB.bookChapters(book.id)).map((c) => [c.id, c]));
    if (stale(token)) return;
    const people = new Map((await DB.listNoteMeta()).map((m) => [m.id, m.title]));
    const nums = numbering(chapters);
    const realChapters = chapters.filter((c) => !c.part);
    const chapterRow = (c, i) => {
      if (c.part) return h('div', { class: 'row part-row' },
        h('button', { class: 'text', onclick: () => chapterMenu(c, i, chapters.length) }, h('div', { class: 't' }, icon('book'), c.title || 'Untitled part')),
        iconBtn('more', 'Part options', () => chapterMenu(c, i, chapters.length)));
      const scenes = Scenes.list(bodies.get(c.id) || c);
      const showScenes = scenes.length > 1 || scenes.some(Scenes.hasInfo);
      return h('div', { class: 'row chapter-row' + (showScenes ? ' has-scenes' : '') },
        h('a', { class: 'text', href: writeHash(c.id), onclick: (e) => { e.preventDefault(); nav(writeHash(c.id)); } },
          h('div', { class: 't' }, h('span', { class: 'num' }, nums[i] + '.'), c.title || 'Chapter ' + nums[i]),
          h('div', { class: 'p' }, plural(c.words, 'word') + (scenes.length > 1 ? ' · ' + plural(scenes.length, 'scene') : '') + ' · edited ' + relTime(c.updated))),
        iconBtn('more', 'Chapter options', () => chapterMenu(c, i, chapters.length)),
        showScenes ? h('div', { class: 'scene-lines' }, ...scenes.map((sc) => sceneLine(sc, people, async () => { if (await editScene(c.id, sc.index)) route(); }))) : null);
    };

    // The top of the book page: cover, title, author and size, like a book's own page in Scrivener or Atticus.
    const det = Fmt.details(book), byName = det.author || (await DB.getSetting('authorName')) || '';
    if (stale(token)) return;
    const estPages = Math.max(1, Math.round(Fmt.estimatePages(Fmt.settings(book), total)));
    const openDetails = async () => { if (await bookDetails(book.id)) route(); };
    view.replaceChildren(
      h('div', { class: 'book-head' },
        h('button', { class: 'bh-cover' + (det.cover ? '' : ' blank'), title: 'Cover maker', 'aria-label': 'Cover maker', onclick: () => nav('#/cover/' + encodeURIComponent(book.id)) },
          det.cover ? h('img', { src: det.cover, alt: '' }) : h('span', null, book.title)),
        h('div', { class: 'bh-info' },
          h('h1', { class: 'bh-title' }, book.title),
          byName ? h('div', { class: 'bh-author' }, 'by ' + byName) : h('button', { class: 'bh-add', onclick: openDetails }, '+ Add the author and details'),
          h('div', { class: 'bh-stats' }, plural(realChapters.length, 'chapter') + ' · ' + plural(total, 'word') + ' · about ' + plural(estPages, 'page')),
          lastCh ? h('button', { class: 'continue', onclick: () => nav(writeHash(lastCh.id)) },
            h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastCh.title || 'Untitled chapter')), icon('next')) : null)),
      h('div', { class: 'book-tools' },
        h('button', { class: 'chip', onclick: () => nav('#/board/' + encodeURIComponent(book.id)) }, icon('board'), 'Outline board'),
        h('button', { class: 'chip', onclick: () => nav('#/timeline/' + encodeURIComponent(book.id)) }, icon('timeline'), 'Timeline'),
        h('button', { class: 'chip', onclick: () => nav('#/pages/' + encodeURIComponent(book.id)) }, icon('pages'), 'Page view'),
        h('button', { class: 'chip', onclick: () => nav('#/query/' + encodeURIComponent(book.id)) }, icon('note'), 'Query letter'),
        h('button', { class: 'chip', onclick: () => nav('#/submissions/' + encodeURIComponent(book.id)) }, icon('send'), 'Submissions')),
      bookGoalLine(book, total),
      h('div', { class: 'section-head' }, h('span', null, 'Chapters')),
      h('div', { class: 'list' }, ...chapters.map(chapterRow)),
      h('button', { class: 'btn fab', onclick: addChapter }, icon('plus'), 'New chapter'));

    async function addChapter() {
      const c = await DB.createChapter(id);
      nav(writeHash(c.id));
    }
    async function chapterMenu(c, i, n) {
      const what = c.part ? 'part' : 'chapter';
      const items = [{ label: 'Rename', icon: 'edit', value: 'rename' }];
      if (!c.part) items.push({ label: 'Version history', icon: 'undo', value: 'history' }, { label: 'Start a new part here', sub: 'A "Part" title page just before this chapter', icon: 'book', value: 'part' });
      if (i > 0) items.push({ label: 'Move up', icon: 'up', value: 'up' });
      if (i < n - 1) items.push({ label: 'Move down', icon: 'down', value: 'down' });
      items.push({ label: 'Delete ' + what, icon: 'trash', value: 'delete', danger: true });
      const v = await actionSheet(c.part ? (c.title || 'Part') : chapterName(c, i), items);
      if (v === 'part') {
        const t = await askText({ title: 'New part', value: 'Part ' + (chapters.filter((x) => x.part).length + 1), placeholder: 'e.g. Part One: The Fall' });
        if (t == null) return;
        const p = await DB.createChapter(book.id, t, { part: true });
        const ids = chapters.map((x) => x.id); ids.splice(i, 0, p.id);
        await DB.reorderChapters(book.id, ids); route();
      } else if (v === 'rename') {
        const t = await askText({ title: 'Rename ' + what, value: c.title, allowEmpty: !c.part });
        if (t != null) { await DB.updateChapter(c.id, { title: t }); route(); }
      } else if (v === 'history') {
        nav('#/history/' + encodeURIComponent(c.id));
      } else if (v === 'up' || v === 'down') {
        await DB.moveChapter(c.id, v === 'up' ? -1 : 1); route();
      } else if (v === 'delete') {
        if (!c.part && realChapters.length === 1) { toast('A book needs at least one chapter.'); return; }
        const ok = await confirmBox({ title: 'Delete "' + chapterName(c, i) + '"?', message: 'It moves to the Trash for ' + DB.TRASH_DAYS + ' days in case you change your mind.', ok: 'Delete', danger: true });
        if (ok) {
          const tid = await DB.deleteChapter(c.id); route();
          toast('"' + chapterName(c, i) + '" moved to the Trash.', { label: 'Undo', fn: async () => { await DB.restoreTrash(tid); route(); } });
        }
      }
    }
  }

  async function scriptMenu(b) {
    const v = await actionSheet(b.title, [
      { label: 'Page view', sub: 'Standard screenplay pages (about a minute each)', icon: 'pages', value: 'pages' },
      { label: 'Title page details', sub: 'Written by, contact details', icon: 'edit', value: 'details' },
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Add characters and places to the vault', sub: 'From character names and scene headings', icon: 'vault', value: 'vault' },
      { label: 'Story timeline', icon: 'timeline', value: 'timeline' },
      { label: 'Page goal and finish date', icon: 'target', value: 'goal' },
      { label: 'Add a part', sub: 'For an act, an episode or a sequence', icon: 'plus', value: 'part' },
      { label: 'Production: breakdown, schedule, reports', sub: 'Scene breakdown sheets, a stripboard of shoot days, cast numbers, call sheets, a budget', icon: 'film', value: 'production' },
      { label: 'Scene numbers', sub: b.production && b.production.locked ? 'Locked: new scenes get numbers like 12A' : 'Number the scenes, lock the numbers', icon: 'list', value: 'numbers' },
      { label: 'Revisions', sub: b.production && b.production.rev ? Production.COLORS[b.production.rev.n][0] + ' revision: changes are marked with *' : 'Mark changes with * and coloured pages', icon: 'edit', value: 'revisions' },
      { label: 'Export as PDF', sub: 'Standard screenplay format', icon: 'pages', value: 'pdf' },
      { label: 'Export for Final Draft (.fdx)', sub: 'Opens in Final Draft, WriterDuet, Fade In, Highland', icon: 'download', value: 'fdx' },
      { label: 'Export as Fountain (.fountain)', sub: 'Plain-text screenplay, opens almost anywhere', icon: 'download', value: 'fountain' },
      { label: 'Delete screenplay', icon: 'trash', value: 'delete', danger: true },
    ]);
    if (v === 'pages') nav('#/pages/' + encodeURIComponent(b.id));
    else if (v === 'details') { if (await bookDetails(b.id, true)) route(); }
    else if (v === 'rename') { const t = await askText({ title: 'Rename screenplay', value: b.title }); if (t && t !== b.title) { await DB.updateBook(b.id, { title: t }); route(); } }
    else if (v === 'vault') await scriptToVault(b.id);
    else if (v === 'timeline') nav('#/timeline/' + encodeURIComponent(b.id));
    else if (v === 'goal') { if (await setBookGoal(b.id)) route(); }
    else if (v === 'part') { const parts = await DB.listChapters(b.id); const c = await DB.createChapter(b.id, 'Part ' + (parts.length + 1)); nav(writeHash(c.id)); }
    else if (v === 'production') nav('#/production/' + encodeURIComponent(b.id));
    else if (v === 'numbers') { if (await sceneNumbers(b.id)) route(); }
    else if (v === 'revisions') { if (await revisions(b.id)) route(); }
    else if (v === 'pdf') await exportPdf(b.id);
    else if (v === 'fdx' || v === 'fountain') await exportScript(b.id, v);
    else if (v === 'delete') {
      const ok = await confirmBox({ title: 'Delete "' + b.title + '"?', message: 'It moves to the Trash for ' + DB.TRASH_DAYS + ' days in case you change your mind.', ok: 'Delete', danger: true });
      if (!ok) return;
      const tid = await DB.deleteBook(b.id);
      replace('#/scripts');
      toast('"' + b.title + '" moved to the Trash.', { label: 'Undo', fn: async () => { await DB.restoreTrash(tid); route(); } });
    }
  }
  async function exportScript(bookId, kind) {
    const [book, parts] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    const els = parts.flatMap((c) => Script.parse(c.body));
    const d = Fmt.details(book);
    if (kind === 'fountain') {
      const head = 'Title: ' + book.title + '\nCredit: Written by\nAuthor: ' + (d.author || '') + (d.contact ? '\nContact:\n' + d.contact.split('\n').map((l) => '    ' + l).join('\n') : '') + '\n\n';
      download(safeName(book.title) + '.fountain', head + Script.serialize(els), 'text/plain');
    } else {
      download(safeName(book.title) + '.fdx', Script.toFdx(book.title, d.author, els, d.contact), 'application/xml');
    }
  }
  // Speaking characters and scene locations become vault entries (with their CAPITALS as a nickname,
  // so "MARA" in the script links to Mara).
  async function scriptToVault(bookId) {
    const parts = await DB.bookChapters(bookId);
    const els = parts.flatMap((c) => Script.parse(c.body));
    const sbook = await DB.getBook(bookId), world = worldOf(sbook);
    const metas = forBook(await DB.listNoteMeta(), sbook);
    const known = new Set(metas.flatMap((m) => [m.title, ...m.aliases]).map((x) => x.toUpperCase()));
    const nice = (t) => t.toLowerCase().replace(/(^|[\s'’-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    let n = 0;
    for (const [name] of Script.characters(els)) if (!known.has(name)) { await DB.createNote({ title: nice(name), type: 'character', aliases: [name], body: TYPES.character.template, world }); known.add(name); n++; }
    for (const [loc] of Script.locations(els)) if (!known.has(loc)) { await DB.createNote({ title: nice(loc), type: 'place', aliases: [loc], body: TYPES.place.template, world }); known.add(loc); n++; }
    toast(n ? 'Added ' + plural(n, 'entry', 'entries') + ' to the vault.' : 'Everyone and everywhere is already in the vault.', n ? { label: 'Open vault', fn: () => nav('#/vault') } : null);
  }

  // ---- A screenplay's page: its scenes, and its parts if there is more than one ----
  async function showScriptHome(book, parts, token) {
    const full = await DB.bookChapters(book.id);
    if (stale(token)) return;
    setBar({ title: book.title, back: () => goBack('#/scripts'),
      actions: [iconBtn('search', 'Search this screenplay', () => { searchState.scope = book.id; nav('#/search'); }), iconBtn('more', 'Screenplay options', () => bookMenu(book))] });
    const scenes = [];
    let pages = 0;
    for (const c of full) {
      const els = Script.parse(c.body);
      pages += Script.estimatePages(els);
      els.forEach((e, k) => { if (e.t === 'scene') { const next = els.slice(k + 1).find((x) => x.t === 'action'); scenes.push({ c, e, next: next ? next.text : '' }); } });
    }
    const cast = Script.characters(full.flatMap((c) => Script.parse(c.body)));
    const lastCh = full.find((c) => c.id === book.lastChapter) || full[0];
    view.replaceChildren(
      lastCh ? h('button', { class: 'continue', onclick: () => nav(writeHash(lastCh.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, book.title), h('span', null, 'About ' + plural(Math.max(1, Math.round(pages)), 'page') + ' · about ' + plural(Math.max(1, Math.round(pages)), 'minute') + ' on screen')), icon('next')) : null,
      h('div', { class: 'book-tools' },
        h('button', { class: 'chip', onclick: () => nav('#/pages/' + encodeURIComponent(book.id)) }, icon('pages'), 'Page view'),
        h('button', { class: 'chip', onclick: () => nav('#/timeline/' + encodeURIComponent(book.id)) }, icon('timeline'), 'Timeline'),
        h('button', { class: 'chip', onclick: () => exportPdf(book.id) }, icon('download'), 'PDF'),
        h('button', { class: 'chip', onclick: () => exportScript(book.id, 'fdx') }, icon('download'), 'Final Draft')),
      bookGoalLine(book, full.reduce((n, c) => n + DB.words(c.body), 0)),
      cast.length ? h('div', { class: 'cast' }, h('span', { class: 'sub' }, 'Speaking parts: '), ...cast.slice(0, 12).map(([n, k]) => h('span', { class: 'chip static' }, n + ' · ' + k))) : null,
      h('div', { class: 'section-head' }, h('span', null, scenes.length ? plural(scenes.length, 'scene') : 'No scenes yet')),
      scenes.length ? h('div', { class: 'list' }, ...scenes.map((x, i) => h('a', { class: 'row scene-row', href: writeHash(x.c.id), onclick: (ev) => { ev.preventDefault(); pendingFind = { s: x.e.at, e: x.e.at }; nav(writeHash(x.c.id)); } },
        h('span', { class: 'num' }, String(i + 1)),
        h('div', { class: 'text' }, h('div', { class: 't' }, x.e.text.toUpperCase()), x.next ? h('div', { class: 'p' }, x.next) : null))))
        : h('p', { class: 'sub pad' }, 'Scene headings like "INT. KITCHEN - NIGHT" show up here as you write.'),
      parts.length > 1 ? h('div', { class: 'section-head' }, h('span', null, plural(parts.length, 'part'))) : null,
      parts.length > 1 ? h('div', { class: 'list' }, ...parts.map((c, i) => h('a', { class: 'row', href: writeHash(c.id), onclick: (ev) => { ev.preventDefault(); nav(writeHash(c.id)); } },
        h('div', { class: 'text' }, h('div', { class: 't' }, (i + 1) + '. ' + (c.title || 'Part ' + (i + 1))), h('div', { class: 'p' }, plural(c.words, 'word')))))) : null);
  }

  // ---- Writing (#/write/:chapterId) ----
  let writeReturn = null;   // { chapterId, caret, scroll } when coming back from an entry
  const findState = { q: '', r: '', matchCase: false, word: false, book: false }; // find & replace, remembered between chapters
  let pendingFind = null;   // { text, nth } from search: select that match on open

  let pagesFrom = null; // chapter the page view was opened from

  async function showWrite(id, token) {
    const ch = await DB.getChapter(id);
    if (stale(token)) return;
    if (!ch) { setBar({ title: 'Not found', back: () => goBack('#/') }); view.replaceChildren(h('div', { class: 'notice' }, 'This chapter no longer exists.')); return; }
    const [book, allCh, allMetas] = await Promise.all([DB.getBook(ch.book_id), DB.listChapters(ch.book_id), DB.listNoteMeta()]);
    if (stale(token)) return;
    if (ch.part) { replace(bookHash(ch.book_id)); return; } // a part title page has no text to write
    const chapters = allCh.filter((c) => !c.part);
    const metas = forBook(allMetas, book);
    if (kindOf(book) === 'screenplay') { await showScriptEditor(ch, book, chapters, metas, token); return; }
    let matcher = Links.build(metas);
    const idx = chapters.findIndex((c) => c.id === id);
    // Passages written with Describe later keep a link back to their questions.
    let described = (await DB.getSetting('desc:' + id)) || [];
    let dRanges = [];
    let markers = null; // page markers, set up once the chapter is on screen
    // Notes on the text (for yourself; never exported): [{ id, text, note, at }].
    let notes = (await DB.getSetting('notes:' + id)) || [];
    let nRanges = [];
    const saveNotes = debounce(() => DB.setSetting('notes:' + id, notes), 600);
    const notesPanel = h('div', { class: 'notes-panel' });
    const saveDescribed = debounce(() => DB.setSetting('desc:' + id, described), 600);
    const wide = isWide();
    DB.updateBook(book.id, { lastChapter: id, quiet: true });
    DB.setSetting('lastChapter', id);

    const stateEl = h('span', { class: 'save-state' });
    const micBtn = self.FableVoice && FableVoice.supported() ? iconBtn('mic', 'Talk to type', () => toggleVoice()) : null;
    const openPageView = () => { pagesFrom = id; nav('#/pages/' + encodeURIComponent(book.id)); };
    // On a phone-width screen these two move into the ⋯ menu so the top bar fits (see writeMenu)
    const foldNarrow = (btn) => { btn.classList.add('fold-narrow'); return btn; };
    setBar({
      title: book.title, back: () => goBack(isArticle(book) ? '#/articles' : bookHash(book.id)),
      actions: [stateEl, ...(micBtn ? [micBtn] : []),
        foldNarrow(iconBtn('pages', 'Page view', () => openPageView())),
        foldNarrow(iconBtn('search', 'Find and replace', () => openFind())),
        iconBtn('spark', 'AI help', () => aiMenu()),
        iconBtn('more', 'Chapter tools and options', () => writeMenu())],
    });

    const keepSel = (e) => e.preventDefault(); // toolbar taps keep the text selection
    const tool = (ic, label, onclick) => h('button', { class: 'tool', onmousedown: keepSel, onpointerdown: keepSel, onclick }, icon(ic), label);
    const itool = (ic, label, onclick) => h('button', { class: 'tool icon-only', title: label, 'aria-label': label, onmousedown: keepSel, onpointerdown: keepSel, onclick }, icon(ic));
    const article = isArticle(book);
    const fTitle = article
      ? h('input', { class: 'page-title', value: ch.title || book.title, placeholder: 'Headline', autocomplete: 'off', 'aria-label': 'Headline' })
      : h('input', { class: 'page-title', value: ch.title, placeholder: 'Chapter ' + (idx + 1), autocomplete: 'off', 'aria-label': 'Chapter title' });
    const backdrop = h('div', { class: 'backdrop', 'aria-hidden': 'true' });
    // Draft mode: no red lines, no corrections, just writing. Revise mode turns spell check on.
    const mode = (await DB.getSetting('writeMode')) === 'revise' ? 'revise' : 'draft';
    if (stale(token)) return;
    // Show formatting (bold as bold, headings as headings) unless turned off in Options.
    const curlyOn = (await DB.getSetting('curlyQuotes')) !== false;
    const rich = (await DB.getSetting('richText')) !== false && self.RichText && RichText.supported();
    const flipOn = rich && (await DB.getSetting('writeFlip')) || false; // type on pages that turn side to side: true = screen size, 'book' = real pages
    let side = null;
    if (stale(token)) return;
    const ownSpell = (await DB.getSetting('spellCheck')) !== false; // Fablesmith's own spell check (it knows the vault); off = the browser's
    let speller = null, wrong = [], typedAt = false;
    const taAttrs = { class: 'page-text', placeholder: mode === 'draft' ? 'Start writing. Messy is fine — nothing gets corrected in Draft mode.' : 'Start writing…',
      spellcheck: mode === 'revise' && !ownSpell ? 'true' : 'false', autocorrect: mode === 'revise' ? 'on' : 'off', 'aria-label': 'Chapter text' };
    const ta = rich ? RichText.create(taAttrs) : h('textarea', taAttrs);
    // Where a stretch of text is on screen (search hits, Describe later reminders).
    const spot = (sel) => {
      if (!rich) return backdrop.querySelector(sel);
      if (sel === 'mark.hit') return ta.anchor(hit);
      const at = +(/\d+/.exec(sel) || [0])[0];
      return ta.anchor({ s: at, e: at + 1 });
    };
    ta.value = ch.body;
    // Pictures show on the writing page under their [PICTURE: …] lines (picture books)
    const showPics = () => { if (rich) loadPictures(book, [{ body: ta.value }]).then((m) => { const mm = new Map(); m.forEach((v, k) => mm.set(k, v.src)); RichText.setPictures(mm); }).catch(() => {}); };
    showPics();
    const hist = editHistory(ta, () => JSON.stringify(described), (d) => { described = JSON.parse(d); saveDescribed(); }, () => {
      hit = null; refresh(); saver.changed(); if (markers) markers.later(); updateUndoButtons();
    });
    const undoBtn = h('button', { class: 'icon-btn ur-btn', 'aria-label': 'Undo', title: 'Undo (Ctrl+Z)', onmousedown: keepSel, onpointerdown: keepSel, onclick: () => hist.undo() }, icon('undo'));
    const redoBtn = h('button', { class: 'icon-btn ur-btn', 'aria-label': 'Redo', title: 'Redo (Ctrl+Y)', onmousedown: keepSel, onpointerdown: keepSel, onclick: () => hist.redo() }, icon('redo'));
    function updateUndoButtons() { undoBtn.disabled = !hist.canUndo(); redoBtn.disabled = !hist.canRedo(); }
    updateUndoButtons();
    stateEl.after(undoBtn, redoBtn);
    const wordsEl = h('span');
    // Today's words, live: what was already counted today plus what this visit adds.
    const todayEl = h('button', { class: 'today-foot', onclick: () => nav('#/goals'), title: 'Goals' });
    const startWords = DB.words(ch.body);
    let todayBase = 0, dailyGoal = 0;
    goalStatus().then((st) => { todayBase = st.today; dailyGoal = st.goal; counts(); });
    const pagesEl = h('span', { class: 'pages-label' });
    const markLayer = h('div', { class: 'page-marks', 'aria-hidden': 'true' });
    const phNum = h('b', null, '0'), phLabel = h('span', { class: 'ph-label' }, phNum, h('span', { class: 'ph-words' }, ' to describe'));
    const prevC = chapters[idx - 1], nextC = chapters[idx + 1];

    const toolbar = wide
      ? h('div', { class: 'toolbar desk-tools' },
        h('button', { class: 'tool', title: 'Create link (Ctrl+L)', onmousedown: keepSel, onpointerdown: keepSel, onclick: createLink }, icon('link'), 'Link'),
        tool('format', 'Format', formatMenu),
        h('button', { class: 'tool', title: 'Describe later', onmousedown: keepSel, onpointerdown: keepSel, onclick: describeMenu }, icon('pencil'), 'Describe'),
        h('button', { class: 'tool', onmousedown: keepSel, onpointerdown: keepSel, onclick: nextPlaceholder, title: 'Jump to the next Describe later reminder' }, icon('jump'), phLabel),
        itool('search', 'Find and replace (Ctrl+F)', () => openFind()),
        tool('check', 'Checks', () => toggleChecks()),
        itool('note', 'Add a note to yourself (Ctrl+M)', () => addNote()),
        itool('speaker', 'Read aloud from the cursor', () => readAloud()),
        itool('timer', 'Writing sprint', () => startSprint()),
        itool('focus', 'Focus mode', () => setFocus(true)),)
      : h('div', { class: 'toolbar compact' },
        tool('link', 'Link', createLink),
        tool('format', 'Format', formatMenu),
        tool('pencil', 'Describe', describeMenu),
        h('button', { class: 'tool', onmousedown: keepSel, onpointerdown: keepSel, onclick: nextPlaceholder }, icon('jump'), phLabel),
        article ? tool('search', 'Find', () => openFind()) : tool('list', 'Chapters', jumpMenu),
        tool('vault', 'Vault', () => nav('#/vault')));
    const changesBar = h('div', { class: 'changes-bar', hidden: true });
    const center = [
      toolbar,
      h('div', { class: 'paper' },
        h('div', { class: 'chap-num' }, article ? 'Article' : 'Chapter ' + (idx + 1) + ' of ' + chapters.length,
          h('button', { class: 'mode-pill ' + mode, onclick: switchMode, title: 'Switch between Draft and Revise' }, mode === 'draft' ? 'Draft mode' : 'Revise mode', icon('downc')),
          ),
        fTitle,
        changesBar,
        h('div', { class: 'editor' + (rich ? ' rich' : '') }, backdrop, markLayer, ta),
        h('div', { class: 'page-foot' }, pagesEl, todayEl, wordsEl)),
      article ? null : h('div', { class: 'chap-nav' },
        h('button', { class: 'btn secondary', disabled: !prevC, onclick: () => prevC && replace(writeHash(prevC.id)) }, icon('prev'), 'Previous'),
        nextC ? h('button', { class: 'btn secondary', onclick: () => replace(writeHash(nextC.id)) }, 'Next chapter', icon('next'))
          : h('button', { class: 'btn secondary', onclick: addChapter }, icon('plus'), 'New chapter'))];

    // ---- Scenes in this chapter (split by scene breaks) ----
    const sceneList = h('div', { class: 'scene-side' });
    const peopleNames = new Map(allMetas.map((m) => [m.id, m.title]));
    function jumpAt(at) {
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(at, at);
      const r = caretRect(ta, at);
      if (r && ta.turnTo) ta.turnTo(r); else if (r) window.scrollBy(0, r.y - innerHeight * 0.3);
    }
    async function openSceneCard(i) {
      await saver.flush();
      const r = await editScene(id, i, { open: (at) => jumpAt(at) });
      if (r === 'saved') { const fresh = await DB.getChapter(id); if (fresh) ch.scenes = fresh.scenes || []; showScenes(); }
    }
    function newSceneHere() {
      const v = ta.value, at = ta.selectionStart;
      const ls = v.lastIndexOf('\n', at - 1) + 1;
      const atLineStart = at === ls;
      const ins = (atLineStart ? '' : '\n') + Scenes.BREAK + '\n';
      ta.focus();
      ta.setRangeText(ins, at, at, 'end');
      ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: ins, bubbles: true }));
      toast('New scene started. Tap it in the scene list to give it a card.');
    }
    const showScenes = debounce(() => {
      if (article) return;
      const list = Scenes.list({ body: ta.value, scenes: ch.scenes });
      const at = ta.selectionStart;
      sceneList.replaceChildren(h('div', { class: 'side-label' }, 'Scenes in this chapter'),
        ...list.map((sc) => h('div', { class: 'scene-item' + (at >= sc.s && at <= sc.e + 1 ? ' on' : ''), style: sc.color ? '--cc:' + sc.color : '' },
          h('button', { class: 'si-go', onclick: () => jumpAt(sc.s), title: sc.summary || 'Go to this scene' },
            h('span', { class: 'num' }, (sc.index + 1) + '.'), h('span', { class: 'ct' }, sc.name),
            sc.status ? h('span', { class: 'status-dot', style: '--st:' + (STATUS[sc.status] || STATUS[''])[1], title: (STATUS[sc.status] || STATUS[''])[0] }) : null,
            h('span', { class: 'cw' }, fmt(sc.words))),
          iconBtn('edit', 'Scene card', () => openSceneCard(sc.index)))),
        h('button', { class: 'text-btn', onclick: newSceneHere, title: 'Puts a scene break (* * *) where the cursor is' }, icon('plus'), 'New scene here'));
    }, 400);
    async function scenesMenu() {
      await saver.flush();
      const list = Scenes.list({ body: ta.value, scenes: ch.scenes });
      const v = await actionSheet('Scenes in this chapter', list.map((sc) => ({
        label: (sc.index + 1) + '. ' + sc.name, sub: [sc.status ? STATUS[sc.status][0] : '', sc.pov && peopleNames.get(sc.pov) ? 'POV: ' + peopleNames.get(sc.pov) : '', plural(sc.words, 'word')].filter(Boolean).join(' · '),
        icon: 'book', value: 'go:' + sc.index,
      })).concat([{ sep: true }, { label: 'Edit a scene card…', sub: 'Title, summary, where it stands, point of view, labels, color', icon: 'edit', value: 'card' },
        { label: 'New scene here', sub: 'A scene break (* * *) where the cursor is', icon: 'plus', value: 'new' }]));
      if (!v) return;
      if (v === 'new') newSceneHere();
      else if (v.startsWith('go:')) jumpAt(list[+v.slice(3)].s);
      else if (v === 'card') {
        const at = ta.selectionStart;
        const cur = list.find((sc) => at >= sc.s && at <= sc.e + 1) || list[0];
        openSceneCard(cur.index);
      }
    }

    // On a computer: chapters on the left, the page in the middle, the vault on the right.
    const panel = h('div', { class: 'panel-body' });
    const inChapter = h('div', { class: 'in-chapter' });
    let panelEditor = null, bookTotal = null;
    // Split screen: another chapter of this book beside the page, to read or write in. Same saving, own undo.
    const others = article ? [] : chapters.filter((c) => c.id !== id);
    let second = null;
    const vaultSide = h('div', null, panel, inChapter, notesPanel), splitBox = h('div', { class: 'split-box', hidden: true });
    const vaultTab = h('button', { class: 'on', 'aria-pressed': 'true', onclick: () => closeSplit() }, 'Vault');
    const splitTab = h('button', { 'aria-pressed': 'false', title: 'Split screen: another chapter beside this one', onclick: () => { if (!second) openSplit((chapters[idx - 1] || chapters[idx + 1]).id); } }, 'Second chapter');
    function splitLook(on) {
      splitBox.hidden = !on; vaultSide.hidden = on;
      const g = splitBox.closest('.desk-grid'); if (g) g.classList.toggle('split', on);
      for (const [b, v] of [[vaultTab, !on], [splitTab, on]]) { b.classList.toggle('on', v); b.setAttribute('aria-pressed', String(v)); }
      if (markers) markers.later();
    }
    async function closeSplit(keep) {
      if (second) { const s = second; second = null; await s.stop(); }
      if (!keep) { splitLook(false); await DB.setSetting('split:' + book.id, ''); }
    }
    async function openSplit(cid) {
      await closeSplit(true);
      const c2 = await DB.getChapter(cid);
      if (!c2 || stale(token)) return;
      await DB.setSetting('split:' + book.id, cid);
      const state = h('span', { class: 'save-state', role: 'status' });
      const pick = h('select', { class: 'field', 'aria-label': 'Chapter beside this one', onchange: () => openSplit(pick.value) }, ...others.map((c) => h('option', { value: c.id }, (chapters.indexOf(c) + 1) + '. ' + chapterName(c, chapters.indexOf(c)))));
      pick.value = cid;
      const attrs = { class: 'split-text', spellcheck: 'false', 'aria-label': 'Second chapter text' };
      const ed = rich ? RichText.create(attrs) : h('textarea', attrs);
      ed.value = c2.body;
      const saver2 = chapterSaver({ id: cid, ch: c2, stateEl: state, read: () => ({ body: ed.value }) });
      const words = h('span'), count = debounce(() => { words.textContent = plural(DB.words(ed.value), 'word'); }, 300);
      editHistory(ed, () => '', () => {}, () => { saver2.changed(); count(); });
      ed.addEventListener('input', () => { saver2.changed(); count(); });
      splitBox.replaceChildren(h('div', { class: 'split-head' }, pick, iconBtn('jump', 'Open this chapter in the middle', () => replace(writeHash(cid)))), h('div', { class: 'split-page editor' + (rich ? ' rich' : '') }, ed), h('div', { class: 'page-foot' }, state, words));
      count(); splitLook(true);
      const was = c2.body || '';
      second = { stop: async () => { if (ed.value !== was) await DB.addSnapshot({ id: cid, book_id: book.id, title: c2.title, body: was }, 'auto').catch(() => {}); await saver2.stop(); } };
    }
    if (wide) {
      const total = chapters.reduce((n, c) => n + (c.id === id ? 0 : c.words), 0);
      const totalEl = h('span');
      const side = h('aside', { class: 'side side-left' },
        h('div', { class: 'side-head' }, h('a', { class: 'side-book', href: bookHash(book.id), onclick: (e) => { e.preventDefault(); nav(bookHash(book.id)); } }, book.title)),
        ...(article ? [
          h('div', { class: 'side-label' }, 'Article'),
          h('button', { class: 'text-btn', onclick: async () => { await saver.flush(); bookDetails(book.id); } }, icon('edit'), 'Article details'),
          h('button', { class: 'text-btn', onclick: async () => { await saver.flush(); exportManuscript(book.id); } }, icon('word'), 'Submission copy for editors')] : [
        h('div', { class: 'side-label' }, 'Chapters'),
        h('div', { class: 'chap-list' }, ...allCh.map((c) => {
          if (c.part) return h('div', { class: 'chap-part' }, c.title || 'Part');
          const i = chapters.indexOf(c);
          return h('button', {
            class: 'chap-item' + (c.id === id ? ' on' : ''), onclick: () => { if (c.id !== id) replace(writeHash(c.id)); },
          }, h('span', { class: 'num' }, (i + 1) + '.'), h('span', { class: 'ct' }, chapterName(c, i)), h('span', { class: 'cw' }, fmt(c.words)));
        }), sceneList),
        h('button', { class: 'btn secondary side-btn', onclick: addChapter }, icon('plus'), 'New chapter')]),
        h('div', { class: 'side-foot' }, totalEl,
          h('button', { class: 'text-btn', onclick: () => { pagesFrom = id; nav('#/pages/' + encodeURIComponent(book.id)); } }, icon('pages'), 'Page view'),
          h('button', { class: 'text-btn', onclick: () => exportPdf(book.id) }, icon('pages'), 'Export as PDF'),
          h('button', { class: 'text-btn', onclick: () => exportBook(book.id, 'docx') }, icon('word'), 'Export to Word')));
      bookTotal = () => { totalEl.textContent = plural(total + DB.words(ta.value), 'word') + (article ? '' : ' in this book'); };
      view.className = 'write-main desk';
      view.replaceChildren(h('div', { class: 'desk-grid' },
        side,
        h('section', { class: 'desk-center' }, ...center.filter(Boolean)),
        h('aside', { class: 'side side-right' }, others.length ? h('div', { class: 'split-tabs', role: 'group', 'aria-label': 'What is beside the page' }, vaultTab, splitTab) : h('div', { class: 'side-label' }, 'Vault'), vaultSide, splitBox)));
      showPanelList();
      const beside = others.length && (await DB.getSetting('split:' + book.id));
      if (beside && others.some((c) => c.id === beside)) openSplit(beside);
    } else {
      view.className = 'write-main';
      view.replaceChildren(...center.filter(Boolean));
    }

    if (!article) {
      showScenes();
      ta.addEventListener('input', showScenes);
      ta.addEventListener('click', showScenes);
      ta.addEventListener('keyup', showScenes);
    }
    if (jumpTo && jumpTo.id === id) { const at = Math.min(jumpTo.at, ta.value.length); jumpTo = null; requestAnimationFrame(() => jumpAt(at)); }

    async function showPanelList() {
      if (panelEditor) { await panelEditor.stop(); panelEditor = null; }
      await vaultList(panel, { panel: true, open: openInPanel, book });
    }
    async function openInPanel(eid, spot) {
      if (second) await closeSplit();
      if (panelEditor) { await panelEditor.stop(); panelEditor = null; }
      panelEditor = await entryEditor(panel, eid, { panel: true, at: id, spot: typeof spot === 'string' ? spot : '', onBack: showPanelList, onChange: reloadLinks, open: (x) => openInPanel(x), isStale: () => stale(token) });
    }
    async function reloadLinks() {
      matcher = Links.build(forBook(await DB.listNoteMeta(), book));
      if (!stale(token)) paint();
      if (speller) await startSpelling(); // the names it knows changed too
    }
    // ---- Spelling ----
    async function startSpelling() {
      let next = null;
      if (mode === 'revise' && (await DB.getSetting('spellCheck')) !== false) try { const s = await makeSpeller(book); if (!s.foreign(ta.value)) next = s; } catch (e) { console.error(e); }
      if (stale(token)) return;
      speller = next;
      ta.setAttribute('spellcheck', String(mode === 'revise' && !speller)); // another language, or no word list: the browser's own
      paint();
    }
    const follow = (from, to) => {
      const re = wordRe(from), go = (recs) => { for (const r of recs) if (r.text) r.text = r.text.replace(re, () => to); };
      if (described.length) { go(described); saveDescribed(); }
      if (notes.length) { go(notes); saveNotes(); }
    };
    const spellHost = {
      id, book, speller: () => speller, flush: () => saver.flush(), text: () => ta.value, keep: () => snapNow('before-replace'),
      set: (text, from, to) => { follow(from, to); ta.value = text; hit = null; refresh(); saver.changed(); if (markers) markers.later(); },
      swap: (x, to) => {
        const v = ta.value, y = window.scrollY;
        if (v.slice(x.s, x.e) !== x.w) return;
        for (const [list, save] of [[dRanges, saveDescribed], [nRanges, saveNotes]]) for (const d of list) if (x.s >= d.s && x.e <= d.e) { d.rec.text = v.slice(d.s, x.s) + to + v.slice(x.e, d.e); save(); }
        ta.value = v.slice(0, x.s) + to + v.slice(x.e);
        hit = null; refresh(); saver.changed(); if (markers) markers.later();
        ta.setSelectionRange(x.s + to.length, x.s + to.length); window.scrollTo(0, y);
      },
      show: (x) => { hit = { s: x.s, e: x.e }; paint(); const m = spot('mark.hit'); if (m) m.scrollIntoView({ block: 'center' }); setTimeout(() => { if (!stale(token) && !findBar) { hit = null; paint(); } }, 2500); },
      reload: async () => { await reloadLinks(); if (!speller) await startSpelling(); },
    };
    // Entries mentioned in this chapter (computer layout).
    const showInChapter = debounce(async () => {
      if (!wide) return;
      const counts = Links.countMentions(matcher, ta.value);
      const metasNow = forBook(await DB.listNoteMeta(), book);
      const byId = new Map(metasNow.map((m) => [m.id, m]));
      const items = [...counts].filter(([eid]) => byId.has(eid));
      inChapter.replaceChildren(h('div', { class: 'side-label' }, 'In this chapter'),
        items.length ? h('div', { class: 'appears' }, ...items.map(([eid, n]) => h('button', { class: 'chip', onclick: () => openInPanel(eid) }, byId.get(eid).title + ' · ' + n)))
          : h('p', { class: 'sub' }, 'Names you link will be listed here.'));
      if (bookTotal) bookTotal();
    }, 500);

    let ranges = [], hit = null; // hit = { s, e } search match to highlight

    function paint() {
      const t = ta.value;
      ranges = Links.findLinks(matcher, t);
      const marks = ranges.map((r) => ({ s: r.s, e: r.e, cls: 'lk lk-' + r.type }));
      Links.PH_RE.lastIndex = 0;
      let m;
      while ((m = Links.PH_RE.exec(t))) marks.push({ s: m.index, e: m.index + m[0].length, cls: 'ph', ph: m.index });
      const fnRe = new RegExp(Fmt.FN_RE.source, 'g');
      while ((m = fnRe.exec(t))) marks.push({ s: m.index, e: m.index + m[0].length, cls: 'fn' });
      for (const f of formatMarks(t)) marks.push(f);
      if (checks) for (const x of Revise.find(t, checks.kinds)) marks.push({ s: x.s, e: x.e, cls: 'rv rv-' + x.kind });
      wrong = speller ? speller.find(t, typedAt && ta.selectionStart === ta.selectionEnd ? ta.selectionEnd : -1) : [];
      for (const x of wrong) marks.push({ s: x.s, e: x.e, cls: 'sw' });
      // Described passages: a different underline, around (not over) links and markings inside them.
      dRanges = [];
      for (const rec of described) {
        const at = rec.text ? t.indexOf(rec.text) : -1;
        if (at >= 0) dRanges.push({ s: at, e: at + rec.text.length, rec });
      }
      const others = marks.slice().sort((a, b) => a.s - b.s);
      for (const d of dRanges) {
        let pos = d.s;
        for (const o of others) {
          if (o.e <= pos || o.s >= d.e) continue;
          if (o.s > pos) marks.push({ s: pos, e: o.s, cls: 'ds' });
          pos = Math.max(pos, o.e);
        }
        if (pos < d.e) marks.push({ s: pos, e: d.e, cls: 'ds' });
      }
      // Notes: a soft highlight, also drawn around (not over) other markings.
      nRanges = [];
      for (const n of notes) {
        const at = n.text ? t.indexOf(n.text) : -1;
        if (at >= 0) nRanges.push({ s: at, e: at + n.text.length, rec: n });
      }
      if (nRanges.length) {
        const all = marks.slice().sort((a, b) => a.s - b.s);
        for (const d of nRanges) {
          let pos = d.s;
          for (const o of all) {
            if (o.e <= pos || o.s >= d.e) continue;
            if (o.s > pos) marks.push({ s: pos, e: o.s, cls: 'mn' });
            o.cls += ' mn';
            pos = Math.max(pos, o.e);
          }
          if (pos < d.e) marks.push({ s: pos, e: d.e, cls: 'mn' });
        }
      }
      // Suggested changes from an editor: added words underlined green, removed words struck through red.
      if (t.indexOf('{++') >= 0 || t.indexOf('{--') >= 0) {
        const all = marks.slice().sort((a, b) => a.s - b.s);
        const re = new RegExp(Fmt.CHANGE_RE.source, 'g');
        let c;
        while ((c = re.exec(t))) {
          const cls = c[1] != null ? 'tc-ins' : 'tc-del';
          const s0 = c.index, e0 = c.index + c[0].length;
          let pos = s0;
          for (const o of all) {
            if (o.e <= pos || o.s >= e0) continue;
            if (o.s > pos) marks.push({ s: pos, e: o.s, cls });
            o.cls += ' ' + cls;
            pos = Math.max(pos, o.e);
          }
          if (pos < e0) marks.push({ s: pos, e: e0, cls });
        }
      }
      marks.sort((a, b) => a.s - b.s || b.e - a.e);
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
      if (rich) ta.paint(marks, hit); else backdrop.innerHTML = html;
    }
    function counts() {
      const n = DB.words(ta.value);
      wordsEl.textContent = plural(n, 'word');
      const t = Math.max(0, todayBase + n - startWords);
      todayEl.textContent = 'Today ' + fmt(t) + (dailyGoal ? ' / ' + fmt(dailyGoal) : '');
      todayEl.classList.toggle('met', !!dailyGoal && t >= dailyGoal);
      const phN = (ta.value.match(Links.PH_RE) || []).length;
      phNum.textContent = phN;
      if (phLabel.parentElement) phLabel.parentElement.title = plural(phN, 'Describe later reminder') + ': jump to the next';
      if (phLabel.parentElement) phLabel.parentElement.hidden = !phN; // only shows when there are Describe later reminders
    }
    function refresh() { paint(); counts(); showInChapter(); if (checks) checks.update(); updateChangesBar(); updateUndoButtons(); }

    // ---- Suggested changes (from an editor's Word file) ----
    function changeList() {
      const out = [], v = ta.value, re = new RegExp(Fmt.CHANGE_RE.source, 'g');
      let c;
      while ((c = re.exec(v))) out.push({ s: c.index, e: c.index + c[0].length, ins: c[1] != null, text: c[1] != null ? c[1] : c[2] });
      return out;
    }
    function updateChangesBar() {
      const n = changeList().length;
      const nn = notes.filter((x) => x.author).length;
      changesBar.hidden = !n && !nn;
      if (changesBar.hidden) return;
      changesBar.replaceChildren(icon('edit'),
        h('span', null, [n ? plural(n, 'suggested change') : '', nn ? plural(nn, 'comment') : ''].filter(Boolean).join(' and ') + ' from your editor'),
        n ? h('button', { class: 'btn small', onclick: () => reviewChanges(0) }, 'Review') : h('button', { class: 'btn small secondary', onclick: notesMenu }, 'Read'));
    }
    function setChange(ch, keep) {
      // keep = true: accept (added words stay, removed words go); false: turn it down.
      const v = ta.value;
      const put = keep === ch.ins ? ch.text : '';
      ta.value = v.slice(0, ch.s) + put + v.slice(ch.e);
      refresh(); saver.changed(); if (markers) markers.later(); updateUndoButtons();
      return ch.s + put.length;
    }
    function showChange(ch) {
      // Highlight it (like a search hit) and bring it into view above the review sheet.
      hit = { s: ch.s, e: ch.e }; paint();
      ta.setSelectionRange(ch.s, ch.s);
      const c = caretRect(ta, ch.s);
      if (c && ta.turnTo) ta.turnTo(c);
      else if (c && (c.y < 160 || c.y > innerHeight * 0.4)) window.scrollBy(0, c.y - innerHeight * 0.22);
    }
    async function reviewChanges(start) {
      let list = changeList();
      if (!list.length) { toast('No suggested changes left.'); return; }
      await saver.flush(); snapNow('before-review');
      let i = Math.min(start || 0, list.length - 1);
      const y0 = window.scrollY;
      await openDialog((done) => {
        const box = h('div', { class: 'review-box' });
        const ctx = (ch) => {
          const v = ta.value, a = Math.max(0, v.lastIndexOf('\n', ch.s - 1) + 1, ch.s - 90), b = Math.min(v.length, ch.e + 90);
          const nl = v.indexOf('\n', ch.e);
          const end = nl >= 0 && nl < b ? nl : b;
          const plain = (s) => Fmt.accept(s).replace(/\*\*|~~|^>< /gm, '').replace(/(^|[^\w])_{1,3}(?=\S)/g, '$1').replace(/(\S)_{1,3}(?=[^\w]|$)/g, '$1');
          return h('p', { class: 'review-ctx' }, (a > 0 && v[a - 1] !== '\n' ? '…' : '') + plain(v.slice(a, ch.s)),
            h(ch.ins ? 'ins' : 'del', null, plain(ch.text)), plain(v.slice(ch.e, end)) + (end < v.length && v[end] !== '\n' ? '…' : ''));
        };
        const draw = () => {
          list = changeList();
          if (!list.length) { done(true); toast('All suggested changes are done.'); return; }
          if (i >= list.length) i = list.length - 1;
          const ch = list[i];
          showChange(ch);
          box.replaceChildren(
            h('div', { class: 'review-head' }, h('b', null, (ch.ins ? 'Added' : 'Removed') + ' · ' + (i + 1) + ' of ' + list.length),
              h('span', { class: 'review-nav' },
                h('button', { class: 'icon-btn', 'aria-label': 'Previous change', disabled: i === 0, onclick: () => { i--; draw(); } }, icon('prev')),
                h('button', { class: 'icon-btn', 'aria-label': 'Next change', disabled: i >= list.length - 1, onclick: () => { i++; draw(); } }, icon('next')))),
            ctx(ch),
            h('div', { class: 'btns' },
              h('button', { class: 'btn secondary', onclick: () => { setChange(ch, false); draw(); } }, 'Turn down'),
              h('button', { class: 'btn', onclick: () => { setChange(ch, true); draw(); } }, 'Accept')),
            h('div', { class: 'review-all' },
              h('button', { class: 'text-btn', onclick: async () => { const n = list.length; ta.value = Fmt.accept(ta.value); refresh(); saver.changed(); if (markers) markers.later(); updateUndoButtons(); done(true); toast('Accepted ' + plural(n, 'change') + '.'); } }, 'Accept all'),
              h('button', { class: 'text-btn', onclick: async () => { const n = list.length; ta.value = Fmt.reject(ta.value); refresh(); saver.changed(); if (markers) markers.later(); updateUndoButtons(); done(true); toast('Turned down ' + plural(n, 'change') + '.'); } }, 'Turn down all'),
              h('button', { class: 'text-btn', onclick: () => done(true) }, 'Close')));
        };
        draw();
        return [h('h2', null, 'Suggested changes'), box, h('p', { class: 'sub' }, 'You can undo any of these. A copy from before you started is in Version history.')];
      }, { sheet: true });
      hit = null; paint();
      if (!changeList().length) window.scrollTo(0, y0);
    }

    const saver = chapterSaver({ id, ch, stateEl, read: () => ({ title: fTitle.value, body: ta.value }), after: async () => {
      const t = fTitle.value.trim();
      if (article && t && t !== book.title) { book.title = t; await DB.updateBook(book.id, { title: t, quiet: true }); titleEl.textContent = t; }
    } });
    currentFlush = () => saver.flush();
    fTitle.addEventListener('input', saver.changed);
    // Keep a described passage's link when it's edited right in the chapter.
    let pre = null;
    ta.addEventListener('beforeinput', () => { pre = { s: ta.selectionStart, e: ta.selectionEnd, len: ta.value.length }; });
    function trackDescribed() {
      if (!pre) return;
      const delta = ta.value.length - pre.len;
      for (const d of dRanges) {
        const before = pre.s === d.s && pre.e === d.s && delta > 0;   // typing just before it
        const after = pre.s === d.e && pre.e === d.e && delta > 0;    // typing just after it
        if (pre.s >= d.s && pre.e <= d.e && !before && !after) {
          const txt = ta.value.slice(d.s, d.e + delta);
          if (txt.trim()) d.rec.text = txt; else described = described.filter((r) => r !== d.rec);
          saveDescribed();
          break;
        }
      }
      for (const d of nRanges) {
        const before = pre.s === d.s && pre.e === d.s && delta > 0;
        const after = pre.s === d.e && pre.e === d.e && delta > 0;
        if (pre.s >= d.s && pre.e <= d.e && !before && !after) {
          const txt = ta.value.slice(d.s, d.e + delta);
          if (txt.trim()) d.rec.text = txt; else d.rec.text = '';
          saveNotes(); updateNotesPanel();
        }
      }
      pre = null;
    }
    ta.addEventListener('input', (e) => {
      hit = null;
      trackDescribed();
      if (curlyOn && !e.isComposing && /^insert(Text|CompositionText)$/.test(e.inputType) && /["']$/.test(e.data || '') && ta.selectionStart === ta.selectionEnd) {
        const c = ta.selectionStart, q = curlyFor(ta.value, c - 1);
        if (q) ta.setRangeText(q, c - 1, c, 'end');
      }
      if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph' || (e.inputType === 'insertText' && e.data == null)) continueList();
      refresh(); saver.changed();
      if (markers) markers.later();
      updateUndoButtons();
    });

    // Pressing Enter on a list line starts the next item; Enter on an empty item ends the list.
    function continueList() {
      const v = ta.value, c = ta.selectionStart;
      if (c !== ta.selectionEnd || v[c - 1] !== '\n') return;
      const ls = v.lastIndexOf('\n', c - 2) + 1;
      const prev = v.slice(ls, c - 1);
      const m = LIST_PREFIX.exec(prev);
      if (!m) return;
      if (!prev.slice(m[0].length).trim()) {
        // Empty item: remove it and the new line, ending the list.
        ta.value = v.slice(0, ls) + v.slice(c);
        ta.setSelectionRange(ls, ls);
        return;
      }
      const ins = nextPrefix(m[0]);
      ta.value = v.slice(0, c) + ins + v.slice(c);
      ta.setSelectionRange(c + ins.length, c + ins.length);
    }

    // Format menu: list markings, headings, quotes, scene breaks, bold and italic.
    async function formatMenu() {
      const s0 = ta.selectionStart, e0 = ta.selectionEnd;
      const v = await actionSheet('Format', [
        { label: 'Bullet point •', icon: 'format', value: 'b:•' },
        { label: 'Other bullet styles', sub: '◦  ▪  –  ➤  ✓  ☐', icon: 'format', value: 'bullets' },
        { label: 'Numbered list 1. 2. 3.', icon: 'list', value: 'num' },
        { label: 'Lettered list a. b. c.', icon: 'list', value: 'let' },
        { label: 'Indent more', icon: 'right', value: 'in' },
        { label: 'Indent less', icon: 'left', value: 'out' },
        { sep: true },
        { label: 'Heading', icon: 'format', value: 'h1' },
        { label: 'Subheading', icon: 'format', value: 'h2' },
        { label: 'Block quote', icon: 'format', value: 'quote' },
        { label: 'Center', sub: 'Again to put it back', icon: 'format', value: 'center' },
        { label: 'Scene break  * * *', icon: 'format', value: 'break' },
        { label: 'Footnote…', sub: 'A note at the bottom of the page in Word, and at the chapter\'s end in PDF and ebooks', icon: 'format', value: 'footnote' },
        { label: /^\s*\|/.test(lineAt(s0)) ? 'Change this table…' : 'Table…', sub: 'Rows and columns, with borders', icon: 'format', value: 'table' },
        { label: Fmt.PIC_RE.test(lineAt(s0)) ? 'Change this picture…' : 'Picture…', sub: 'A map, drawing or photo on its own line, with a caption', icon: 'image', value: 'picture' },
        { sep: true },
        { label: 'Bold', sub: 'Select words first', icon: 'format', value: 'bold' },
        { label: 'Italic', sub: 'Select words first', icon: 'format', value: 'italic' },
        { label: 'Underline', sub: 'Select words first', icon: 'format', value: 'underline' },
        { label: 'Strikethrough', sub: 'Select words first', icon: 'format', value: 'strike' },
        { label: 'Remove formatting', icon: 'trash', value: 'clear' },
      ]);
      if (!v) return;
      if (v === 'picture') { insertPicture(s0); return; }
      if (v === 'table') { editTable(s0); return; }
      if (v === 'footnote') {
        const t = await askText({ title: 'Footnote', placeholder: 'The note', ok: 'Add footnote' });
        if (!t || !t.trim()) return;
        // After the word the cursor is in (or the selection), with no space before it.
        const v0 = ta.value; let at = Math.max(s0, e0);
        while (at < v0.length && /[\w'’]/.test(v0[at])) at++;
        const ins = '[^' + t.trim().replace(/\]/g, ')') + ']';
        ta.focus();
        ta.setRangeText(ins, at, at, 'end');
        ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: ins, bubbles: true }));
        return;
      }
      let kind = v;
      if (v === 'bullets') {
        kind = await actionSheet('Bullet style', ['◦', '▪', '–', '➤', '✓', '☐', '☑'].map((b) => ({ label: b + '  item', icon: 'format', value: 'b:' + b })));
        if (!kind) return;
      }
      applyFormat(kind, s0, e0);
    }

    const lineAt = (p) => { const v = ta.value, ls = v.lastIndexOf('\n', p - 1) + 1, le = v.indexOf('\n', ls); return v.slice(ls, le < 0 ? v.length : le); };
    // Table: the one the cursor is in, or a new one, in boxes to fill in.
    async function editTable(at) {
      const v = ta.value;
      let ls = v.lastIndexOf('\n', at - 1) + 1, le = ls;
      const end = (p) => { const x = v.indexOf('\n', p); return x < 0 ? v.length : x; };
      let rows = [['', '', ''], ['', '', ''], ['', '', '']], head = true;
      const inside = Fmt.isRow(lineAt(at));
      if (inside) {
        while (ls > 0 && Fmt.isRow(lineAt(ls - 1))) ls = v.lastIndexOf('\n', ls - 2) + 1;
        le = end(ls); while (le < v.length && Fmt.isRow(lineAt(le + 1))) le = end(le + 1);
        const got = Fmt.parse(v.slice(ls, le)); head = !!got[0].head;
        rows = got.map((b) => Array.from({ length: b.group.cols }, (_, i) => b.cells[i] || ''));
      }
      const res = await openDialog((done) => {
        const box = h('div', { class: 'table-edit' });
        const headBox = h('input', { type: 'checkbox', checked: head ? '' : null, onchange: () => { head = headBox.checked; } });
        const draw = () => box.replaceChildren(...rows.map((r, i) => h('div', { class: 'table-row', style: 'grid-template-columns:repeat(' + r.length + ',minmax(90px,1fr))' },
          ...r.map((c, k) => h('input', { class: 'field', value: c, 'aria-label': 'Row ' + (i + 1) + ', column ' + (k + 1), oninput: (e) => { rows[i][k] = e.target.value; } })))));
        draw();
        const b = (label, fn, off) => h('button', { class: 'text-btn', onclick: () => { if (off && off()) return; fn(); draw(); } }, label);
        return [h('div', { class: 'table-box' }, h('h2', null, inside ? 'Change this table' : 'New table'), box,
          h('div', { class: 'table-tools' }, b('Add a row', () => rows.push(rows[0].map(() => ''))), b('Add a column', () => rows.forEach((r) => r.push('')), () => rows[0].length >= 8),
            b('Remove last row', () => rows.pop(), () => rows.length < 2), b('Remove last column', () => rows.forEach((r) => r.pop()), () => rows[0].length < 3)),
          h('label', { class: 'table-head' }, headBox, 'The first row is a heading'),
          h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn', onclick: () => done(true) }, inside ? 'Save table' : 'Insert table')))];
      }, { sheet: true });
      if (!res) return;
      const text = Fmt.tableLines(rows, head);
      if (inside) { ta.value = v.slice(0, ls) + text + v.slice(le); done(ls + text.length); return; }
      const s = ls === at ? at : end(at), ins = (ls === at ? '' : '\n') + text + (s > ls && v[s] === '\n' ? '' : '\n');
      ta.value = v.slice(0, s) + ins + v.slice(s);
      done(s + ins.length);
    }

    // Picture: pick a vault entry's picture or a new file (it becomes a vault entry), choose how it sits on
    // the page, and drag its words and the picture itself. On a [PICTURE: …] line it changes that picture.
    async function insertPicture(at) {
      const withPics = forBook(await DB.listNoteMeta(), book).filter((m) => m.img).sort((a, b) => a.title.localeCompare(b.title));
      const v0 = ta.value, l0 = v0.lastIndexOf('\n', at - 1) + 1, l1 = v0.indexOf('\n', l0) < 0 ? v0.length : v0.indexOf('\n', l0);
      const old = Fmt.PIC_RE.test(v0.slice(l0, l1)) ? Fmt.parse(v0.slice(l0, l1))[0] : null;
      const S = Fmt.settings(book), P = Fmt.PAGES[S.page] || Fmt.PAGES.letter;
      let file = null, src = '', dims = [4, 3];
      const st = { size: 'large', over: '', look: '', spot: null, crop: { z: 100, x: 50, y: 50 }, side: '' };
      if (old) Object.assign(st, { size: old.size, over: old.over, look: old.look || '', spot: old.spot || null, side: old.side || '' }, old.crop ? { crop: Object.assign({}, old.crop) } : {});
      const res = await openDialog((done) => {
        const pick = h('select', { class: 'field', 'aria-label': 'Picture', onchange: () => { file = null; up.value = ''; load(); } }, h('option', { value: '' }, withPics.length ? 'Choose a vault picture…' : 'No vault pictures yet'),
          ...withPics.map((m) => h('option', { value: m.id }, m.title)));
        const up = h('input', { type: 'file', accept: 'image/*', class: 'field', 'aria-label': 'New picture file', onchange: () => { file = up.files[0] || null; if (file) { pick.value = ''; name.value = name.value || file.name.replace(/\.[^.]+$/, ''); } load(); } });
        const name = h('input', { class: 'field', placeholder: 'Name for a new picture, e.g. Map of Terra', 'aria-label': 'Picture name' });
        const cap = h('textarea', { class: 'field', rows: 2, placeholder: 'Words for the picture (optional)', 'aria-label': 'Caption', oninput: () => draw() });
        const over = h('select', { class: 'field', 'aria-label': 'Where the caption goes', onchange: () => { st.over = over.value; st.spot = null; draw(); } }, h('option', { value: '' }, 'Under the picture'),
          ...Object.keys(Fmt.OVER).map((k) => h('option', { value: k }, Fmt.OVER[k])));
        const look = h('select', { class: 'field', 'aria-label': 'Behind the words', onchange: () => { st.look = look.value; draw(); } }, h('option', { value: '' }, 'Light box'), h('option', { value: 'dark' }, 'Dark box'), h('option', { value: 'none' }, 'No box'), h('option', { value: 'shadow' }, 'No box, white words with a shadow'));
        const size = h('select', { class: 'field', 'aria-label': 'Picture size', onchange: () => { st.size = size.value; if (!/^(small|medium)$/.test(st.size)) st.side = ''; sync(); draw(); } },
          ...Object.keys(Fmt.PIC_SIZES).map((k) => h('option', { value: k }, Fmt.PIC_SIZES[k].label + (k === 'page' ? ' (a page to itself, for picture books)' : ''))));
        const side = h('select', { class: 'field', 'aria-label': 'Beside the words', onchange: () => { st.side = side.value; if (st.side && !/^(small|medium)$/.test(st.size)) { st.size = 'medium'; } sync(); draw(); } }, h('option', { value: '' }, 'On its own lines'), h('option', { value: 'left' }, 'On the left, words run beside it'), h('option', { value: 'right' }, 'On the right, words run beside it'));
        const zoom = h('input', { type: 'range', min: '100', max: '400', step: '5', 'aria-label': 'Zoom the picture', oninput: () => { st.crop.z = +zoom.value; draw(); } });
        const stage = h('div', { class: 'pic-stage', hidden: true }), hint = h('p', { class: 'sub' });
        const lookRow = h('div', null, h('label', { class: 'lbl' }, 'Behind the words'), look);
        const sync = () => { size.value = st.size; over.value = st.over; look.value = st.look; side.value = st.side; zoom.value = String(st.crop.z); };
        // Ready-made layouts: tap one and everything below is set for you.
        const L = (label, svg, set) => h('button', { type: 'button', onclick: () => { Object.assign(st, { over: '', look: '', spot: null, side: '' }, set); sync(); draw(); } }, h('span', { html: '<svg viewBox="0 0 56 42" aria-hidden="true">' + svg + '</svg>' }), label);
        const layouts = h('div', { class: 'layouts', role: 'group', 'aria-label': 'Ready-made layouts' },
          L('Picture on top, words below', '<rect x="14" y="2" width="28" height="38"/><rect class="f" x="17" y="5" width="22" height="15"/><path d="M18 26h20M18 30h20M18 34h12"/>', { size: 'half' }),
          L('Full page, words over it', '<rect class="f" x="14" y="2" width="28" height="38"/><rect x="14" y="2" width="28" height="38"/><path d="M19 32h18M19 36h12"/>', { size: 'edge', over: 'bottom' }),
          L('Full page, words on the next page', '<rect class="f" x="3" y="6" width="24" height="30"/><rect x="29" y="6" width="24" height="30"/><path d="M33 15h16M33 20h16M33 25h10"/>', { size: 'edge' }),
          L('One picture across two pages', '<rect class="f" x="3" y="6" width="50" height="30"/><path d="M28 6v30M8 12h14"/>', { size: 'spread', over: 'top' }),
          L('Small picture, words beside it', '<rect x="14" y="2" width="28" height="38"/><rect class="f" x="28" y="7" width="11" height="13"/><path d="M17 9h8M17 14h8M17 19h8M17 26h22M17 31h22"/>', { size: 'medium', side: 'right' }));
        async function load() {
          src = '';
          if (file) src = URL.createObjectURL(file); else if (pick.value) { const n = await DB.getNote(pick.value); src = (n && n.image) || ''; }
          if (src) await new Promise((ok) => { const i = new Image(); i.onload = () => { dims = [i.naturalWidth || 4, i.naturalHeight || 3]; ok(); }; i.onerror = () => ok(); i.src = src; });
          draw();
        }
        function draw() {
          lookRow.hidden = !st.over; stage.hidden = !src;
          hint.textContent = !src ? '' : [st.over && cap.value.trim() ? 'Drag the words to move them.' : '', st.crop.z > 100 ? 'Drag the picture to choose the part that shows.' : ''].filter(Boolean).join(' ');
          if (!src) return;
          // The box is the page (or two) for edge-to-edge pictures, else the picture's own shape.
          const full = st.size === 'edge' || st.size === 'spread', ar = full ? P.w * (st.size === 'spread' ? 2 : 1) / P.h : dims[0] / dims[1];
          const room = Math.min(440, (stage.parentNode && stage.parentNode.clientWidth || 340) - 8), W = Math.min(room, 300 * ar), H = W / ar;
          stage.style.width = W + 'px'; stage.style.height = H + 'px'; stage.classList.toggle('zoomed', st.crop.z > 100);
          const pr = dims[0] / dims[1], fw = pr > ar ? H * pr : W, fh = pr > ar ? H : W / pr, z = st.crop.z / 100; // the picture covers the box, middle showing
          const img = h('img', { src, alt: '', style: 'width:' + fw * z + 'px;height:' + fh * z + 'px;left:' + -(fw * (z - 1)) * st.crop.x / 100 + 'px;top:' + -(fh * (z - 1)) * st.crop.y / 100 + 'px' });
          const frame = h('div', { class: 'ps-frame', style: 'width:' + fw + 'px;height:' + fh + 'px;left:' + (W - fw) / 2 + 'px;top:' + (H - fh) / 2 + 'px' }, img);
          const words = st.over && cap.value.trim() ? h('div', { class: 'pv-over pv-spot' + (st.look ? ' pv-look-' + st.look : ''), style: 'left:' + (st.spot ? st.spot.x : st.size === 'spread' ? 25 : 50) + '%;top:' + (st.spot ? st.spot.y : st.over === 'top' ? 14 : 86) + '%' }, cap.value.trim()) : null;
          stage.replaceChildren(...[frame, st.size === 'spread' ? h('div', { class: 'ps-fold', title: 'The fold' }) : null, words].filter(Boolean));
          const drag = (el, move) => { el.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); let x = e.clientX, y = e.clientY; const go = (m) => { move(m.clientX - x, m.clientY - y); x = m.clientX; y = m.clientY; }; const up2 = () => { removeEventListener('pointermove', go); removeEventListener('pointerup', up2); removeEventListener('pointercancel', up2); draw(); }; addEventListener('pointermove', go); addEventListener('pointerup', up2); addEventListener('pointercancel', up2); }; };
          const lim = (q) => Math.max(0, Math.min(100, q));
          if (words) drag(words, (dx, dy) => { const s0 = st.spot || { x: parseFloat(words.style.left), y: parseFloat(words.style.top) }; st.spot = { x: lim(s0.x + dx / W * 100), y: lim(s0.y + dy / H * 100) }; words.style.left = st.spot.x + '%'; words.style.top = st.spot.y + '%'; });
          if (z > 1) drag(stage, (dx, dy) => { st.crop.x = lim(st.crop.x - dx / (fw * (z - 1)) * 100); st.crop.y = lim(st.crop.y - dy / (fh * (z - 1)) * 100); img.style.left = -(fw * (z - 1)) * st.crop.x / 100 + 'px'; img.style.top = -(fh * (z - 1)) * st.crop.y / 100 + 'px'; });
        }
        if (old) { const m = withPics.find((x) => [x.title].concat(x.aliases || []).some((t) => t.toLowerCase() === old.name.toLowerCase())); if (m) pick.value = m.id; cap.value = old.caption; }
        sync(); setTimeout(load, 0);
        return [h('h2', null, old ? 'Change this picture' : 'Put a picture in the book'),
          h('p', { class: 'sub' }, 'It goes on its own line as [PICTURE: name | words | size] and shows on this page, in Page view, PDF, ebook and Word.'),
          h('label', { class: 'lbl' }, 'From the vault'), pick,
          h('label', { class: 'lbl' }, 'Or a new picture'), up, name,
          h('label', { class: 'lbl' }, 'Ready-made layouts'), layouts,
          h('label', { class: 'lbl' }, 'Words'), cap,
          stage, hint,
          h('label', { class: 'lbl' }, 'Zoom in'), zoom,
          h('label', { class: 'lbl' }, 'Size'), size,
          h('label', { class: 'lbl' }, 'Where the words go'), over, lookRow,
          h('label', { class: 'lbl' }, 'The text around it'), side,
          h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
            h('button', { class: 'btn', onclick: () => done({ id: pick.value, name: name.value.trim(), cap: cap.value.replace(/\s*\n\s*/g, ' ').trim() }) }, old ? 'Save' : 'Insert'))];
      });
      if (!res) return;
      let title;
      if (file) {
        let img;
        // Sharp enough for a full printed page, unless the device is short on memory.
        try { img = await resizeImage(file, (navigator.deviceMemory || 8) >= 4 ? 3300 : 1800); } catch (e) { toast(e.message); return; }
        title = res.name || 'Picture ' + (withPics.length + 1);
        const n = await DB.createNote({ title, type: 'thing', body: 'A picture for the book.', world: worldOf(book) });
        await DB.updateNote(n.id, { image: img });
        await reloadLinks();
      } else if (res.id) title = withPics.find((m) => m.id === res.id).title;
      else if (old) title = old.name;
      else { toast('Choose a vault picture or a picture file.'); return; }
      const v = ta.value, line = Fmt.picLine(title, res.cap, st.size, st.over, st);
      if (old && v.slice(l0, l1) === v0.slice(l0, l1)) { ta.value = v.slice(0, l0) + line + v.slice(l1); done(l0 + line.length); showPics(); toast('Picture changed.'); return; }
      const ls = v.lastIndexOf('\n', at - 1) + 1;
      const ins = (ls === at ? '' : '\n') + line + '\n';
      ta.focus();
      ta.setRangeText(ins, at, at, 'end');
      ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: ins, bubbles: true }));
      showPics();
      toast('Picture added.');
    }

    function applyFormat(kind, s0, e0) {
      let v = ta.value;
      const mk = { bold: '**', italic: '_', underline: '__', strike: '~~' }[kind];
      if (mk) {
        if (s0 === e0) { const w = Links.selectedWord(v, s0, e0); if (!w.text) { toast('Select some words first.'); return; } e0 = w.end; s0 = w.end - w.text.length; }
        const r = Fmt.toggle(v, s0, e0, mk);
        ta.value = r.v; done(r.e); ta.setSelectionRange(r.s, r.e);
        return;
      }
      if (kind === 'break') {
        const ls = v.lastIndexOf('\n', s0 - 1) + 1;
        const ins = (ls === s0 ? '' : '\n') + '* * *\n';
        ta.value = v.slice(0, s0) + ins + v.slice(s0);
        done(s0 + ins.length);
        return;
      }
      // Line formats apply to every line touched by the selection.
      const ls = v.lastIndexOf('\n', s0 - 1) + 1;
      let le = v.indexOf('\n', Math.max(e0 - (e0 > s0 && v[e0 - 1] === '\n' ? 1 : 0), s0)); if (le < 0) le = v.length;
      const lines = v.slice(ls, le).split('\n');
      let n = 0;
      const out = lines.map((line) => {
        const m = LIST_PREFIX.exec(line) || /^(#{1,2} |>< ?|> ?)/.exec(line);
        const indent = (/^ */.exec(line) || [''])[0];
        const bare = m ? line.slice(m[0].length) : line.replace(/^ +/, '');
        if (kind === 'clear') return bare;
        if (kind === 'in') return '  ' + line;
        if (kind === 'out') return line.replace(/^ {1,2}/, '');
        if (kind === 'h1') return '# ' + bare;
        if (kind === 'h2') return '## ' + bare;
        if (kind === 'quote') return '> ' + bare;
        if (kind === 'center') return /^>< ?/.test(line) || !bare.trim() ? bare : '>< ' + bare;
        if (kind === 'num') return indent + (++n) + '. ' + bare;
        if (kind === 'let') return indent + String.fromCharCode(96 + Math.min(26, ++n)) + '. ' + bare;
        if (kind.startsWith('b:')) return indent + kind.slice(2) + ' ' + bare;
        return line;
      });
      const text = out.join('\n');
      ta.value = v.slice(0, ls) + text + v.slice(le);
      done(ls + text.length);
    }
    function done(caret) { refresh(); saver.changed(); if (markers) markers.later(); ta.focus(); ta.setSelectionRange(caret, caret); }
    // The text box is exactly as tall as the text, so it should never scroll inside itself.
    ta.addEventListener('scroll', () => { if (ta.scrollTop) ta.scrollTop = 0; });

    // When you tap to type, the phone opens the keyboard and may scroll the page on its own
    // (on some phones, all the way to the bottom). Keep the page where you tapped and only
    // move it enough to keep the cursor above the keyboard.
    let tapY = null, tapAt = 0;
    const holdPlace = () => {
      if (tapY == null || Date.now() - tapAt > 1500) return;
      const vh = window.visualViewport ? visualViewport.height : innerHeight;
      let y = tapY;
      const r = caretRect(ta, ta.selectionEnd);
      if (r) {
        const top = r.y + window.scrollY - y;              // caret position if we stay at tapY
        if (top + r.h > vh - 60) y += top + r.h - (vh - 60);
        else if (top < 130) y -= 130 - top;
      }
      if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
    };
    const markTap = () => { tapY = window.scrollY; tapAt = Date.now(); };
    if (!flipOn) { ta.addEventListener('touchstart', markTap, { passive: true }); ta.addEventListener('mousedown', markTap); }
    ta.addEventListener('focus', () => { requestAnimationFrame(holdPlace); setTimeout(holdPlace, 120); setTimeout(holdPlace, 350); setTimeout(holdPlace, 700); });
    const onViewport = () => { holdPlace(); setTimeout(holdPlace, 150); };
    window.addEventListener('resize', onViewport);
    if (window.visualViewport) visualViewport.addEventListener('resize', onViewport);
    ta.addEventListener('input', () => { tapY = null; });

    // Tap a linked word to open its vault entry (tapping its very edge just moves the cursor).
    ta.addEventListener('click', () => {
      if (ta.selectionStart !== ta.selectionEnd) return;
      const p = ta.selectionStart;
      const ph = reminderAt(p);
      if (ph) { describeNow(ph); return; }
      const bad = wrong.find((x) => p > x.s && p < x.e && ta.value.slice(x.s, x.e) === x.w);
      if (bad) { ta.blur(); spellCard(spellHost, bad); return; }
      const r = ranges.find((x) => p > x.s && p < x.e);
      if (!r) {
        const d = dRanges.find((x) => p > x.s && p < x.e);
        if (d) { describeEdit(d); return; }
        const n = nRanges.find((x) => p > x.s && p < x.e);
        if (n) editNote(n.rec);
        return;
      }
      ta.setSelectionRange(r.e, r.e);
      const spot = Links.phrase(ta.value, r.s, r.e);
      if (wide) { openInPanel(r.id, spot); return; }
      ta.blur();
      entryCard(r.id, id, { spot, onChange: reloadLinks });
    });

    async function createLink() {
      const w = Links.selectedWord(ta.value, ta.selectionStart, ta.selectionEnd);
      if (!w.text) { toast('Tap a word or select a few words, then tap Create link.'); return; }
      if (w.text.length < Links.MIN_LEN) { toast('Links need at least ' + Links.MIN_LEN + ' letters.'); return; }
      ta.setSelectionRange(w.end, w.end);
      if (!wide) ta.blur();
      let eid = Links.resolve(matcher, w.text);
      if (!eid) {
        const type = await pickType(w.text);
        if (!type) return;
        eid = (await DB.createNote({ title: w.text, type, body: TYPES[type].template, world: worldOf(book) })).id;
        focusEntry = eid;
        if (wide) await reloadLinks();
      }
      if (wide) { openInPanel(eid); return; }
      nav('#/entry/' + encodeURIComponent(eid));
    }

    async function describeMenu() {
      const kind = await actionSheet('Describe later: leave yourself questions', DESCRIBE.map(([k, label]) => ({ label, icon: 'pencil', value: k })));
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

    // The [DESCRIBE …] reminder around position p, if any.
    function reminderAt(p) {
      Links.PH_RE.lastIndex = 0;
      let m;
      while ((m = Links.PH_RE.exec(ta.value))) {
        if (p > m.index && p < m.index + m[0].length) return { s: m.index, e: m.index + m[0].length, text: m[0] };
        if (m.index > p) break;
      }
      return null;
    }

    // Tap a reminder: its questions appear, with room to answer in your own words.
    // The describe window: questions, room to write, and (when editing) the current passage.
    function describeDialog({ what, qs, text, editing, ai }) {
      return openDialog((done) => {
        const box = h('textarea', { class: 'field describe-box', rows: 7, placeholder: 'Write it however it comes. Messy is fine.', spellcheck: 'false' });
        box.value = text || '';
        // AI drafts: three versions to pick from; the picked one goes in the box to change freely.
        const options = h('div', { class: 'ai-options' });
        const aiBtn = ai ? h('button', { type: 'button', class: 'btn secondary ai-btn', onclick: async () => {
          aiBtn.disabled = true; aiBtn.replaceChildren(icon('spark'), ' Writing three versions…');
          const vs = await ai();
          aiBtn.disabled = false; aiBtn.replaceChildren(icon('spark'), ' Three more versions');
          if (vs && vs.length) options.replaceChildren(h('p', { class: 'sub' }, 'Tap one to put it in the box. Then change it however you like.'),
            ...vs.map((t, i) => h('button', { type: 'button', class: 'ai-option', onclick: () => { box.value = t; box.focus(); } }, h('b', null, 'Version ' + (i + 1) + ': '), t)));
        } }, icon('spark'), ' Write three versions with AI') : null;
        return [
          h('h2', null, (editing ? 'Your description of the ' : 'Describe the ') + what),
          h('p', null, editing ? 'Change it however you like. It goes back in the same place in your chapter.' : 'Take a moment. Answer whichever questions help, in your own words. None of them are required.'),
          qs.length ? h('ul', { class: 'describe-qs' }, ...qs.map((q) => h('li', null, q.charAt(0).toUpperCase() + q.slice(1) + '?'))) : null,
          box,
          aiBtn, options,
          h('div', { class: 'btns' },
            editing ? h('button', { class: 'btn secondary', title: 'Keep the words, remove the link to the questions', onclick: () => done({ unlink: true }) }, 'Remove link') : null,
            h('button', { class: 'btn secondary', onclick: () => done(null) }, editing ? 'Cancel' : 'Not now'),
            h('button', { class: 'btn', onclick: () => { const v = box.value.trim(); if (v) done({ text: v }); else box.focus(); } }, editing ? 'Save' : 'Put it in my chapter')),
        ];
      });
    }

    // Put text in place of [s, e), leave the cursor right after it, and keep the page where it was.
    function putBack(s0, e0, text, y) {
      const v = ta.value;
      ta.value = v.slice(0, s0) + text + v.slice(e0);
      refresh(); saver.changed(); if (markers) markers.later();
      const c = s0 + text.length;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(c, c);
      tapY = y; tapAt = Date.now();
      window.scrollTo(0, y);
      requestAnimationFrame(holdPlace); setTimeout(holdPlace, 150); setTimeout(holdPlace, 400);
    }

    // ---- AI help on this chapter ----
    // What the AI is told: the book, earlier chapter summaries, and vault notes on who and what is
    // in this chapter (facts as they stand here).
    async function aiContext() {
      await saver.flush();
      const all = forBook(await DB.listNoteMeta(), book);
      const found = [...new Set(Links.findLinks(Links.build(all), ta.value).map((r) => r.id))].slice(0, 30);
      const order = await storyOrder();
      const notes = [];
      for (const nid of found) {
        const n = await DB.getNote(nid);
        if (!n || n.deleted) continue;
        const facts = factsAt(n, id, order).map((f) => f.k + ': ' + f.v).join('; ');
        notes.push('- ' + n.title + ' (' + typeOf(n.type).label + ')' + (n.aliases.length ? ', also called ' + n.aliases.join(', ') : '') +
          (facts ? '. ' + facts : n.body ? '. ' + n.body.replace(/\s+/g, ' ').slice(0, 300) : ''));
      }
      const before = chapters.slice(0, Math.max(0, chapters.findIndex((c) => c.id === id)));
      const sums = before.filter((c) => c.summary).map((c) => '- ' + (c.title || 'Chapter') + ': ' + c.summary).slice(-40);
      return 'Book: "' + book.title + '"' + (worldOf(book) ? ' (world: ' + worldOf(book) + ')' : '') + '\nThis chapter: ' + (ch.title || 'untitled') +
        (sums.length ? '\n\nEarlier chapters, in order:\n' + sums.join('\n') : '') +
        (notes.length ? '\n\nThe writer\'s vault notes on who and what appears in this chapter, as of this chapter:\n' + notes.join('\n') : '');
    }
    async function aiDescribe(ph, what, qs) {
      const v = ta.value;
      const ctx = await aiContext();
      const out = await aiCall('', { max: 2500, prompt: ctx + '\n\nThe writer left a reminder to describe ' + what + (qs.length ? ', with these questions: ' + qs.join('? ') + '?' : '') + '.' +
        '\n\nText just before the reminder:\n"""' + v.slice(Math.max(0, ph.s - 5000), ph.s) + '"""\n\nText just after it:\n"""' + v.slice(ph.e, ph.e + 1500) + '"""' +
        '\n\nWrite three different versions of the description that fit exactly in that spot, in the same voice, tense and point of view as the text around it. ' +
        'Each one to three paragraphs. Use the facts in the notes and the text; only small sensory details may be new. Answer only with JSON: ["version 1", "version 2", "version 3"]' }, true);
      if (out == null) return null;
      const arr = FableAI.json(out);
      return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string' && x.trim()).slice(0, 3) : [out];
    }
    // A draft of the scene the cursor is in, from its card. Nothing goes in until the writer says so.
    async function aiDraftScene() {
      await saver.flush();
      const at = ta.selectionStart;
      const sceneAt = (body, cards) => { const l = Scenes.list({ body, scenes: cards }); return l.find((sc) => at >= sc.s && at <= sc.e + 1) || l[0]; };
      let sc = sceneAt(ta.value, ch.scenes);
      if (!sc.summary) {
        toast('Say what happens in this scene, then the AI can draft it.');
        if ((await editScene(id, sc.index, { open: (x) => jumpAt(x) })) !== 'saved') return;
        const fresh = await DB.getChapter(id); ch.scenes = fresh.scenes || []; showScenes();
        sc = sceneAt(ta.value, ch.scenes);
        if (!sc.summary) return;
      }
      const v = ta.value, already = v.slice(sc.s, sc.e).trim(), before = v.slice(0, sc.s).trimEnd();
      const all = forBook(await DB.listNoteMeta(), book), pov = all.find((m) => m.id === sc.pov);
      // Vault notes on everyone and everything the card names, even if the chapter hasn't mentioned them yet.
      const named = new Set(Links.findLinks(Links.build(all), sc.title + '\n' + sc.summary).map((r) => r.id)); if (pov) named.add(pov.id);
      const order = await storyOrder(), extra = [];
      for (const nid of named) { const n = await DB.getNote(nid); if (n && !n.deleted) { const f = factsAt(n, id, order).map((x) => x.k + ': ' + x.v).join('; '); extra.push('- ' + n.title + ': ' + (f || n.body.replace(/\s+/g, ' ').slice(0, 400) || 'no notes')); } }
      let sample = before.slice(-6000);
      if (sample.length < 1500) { const p = chapters[idx - 1]; if (p) sample = ((await DB.getChapter(p.id)).body || '').slice(-4000) + '\n' + sample; }
      const prompt = (await aiContext()) + (extra.length ? '\n\nNotes on who and what the scene card names:\n' + extra.join('\n') : '') +
        '\n\nThe scene card:\n' + (sc.title ? 'Title: ' + sc.title + '\n' : '') + 'What happens: ' + sc.summary + (pov ? '\nPoint of view: ' + pov.title : '') + (sc.labels ? '\nLabels: ' + sc.labels : '') +
        (sample.trim() ? '\n\nThe writer\'s own words just before this scene (match this voice, tense and point of view):\n"""' + sample + '"""' : '') +
        (already ? '\n\nThe scene so far (continue from here, do not repeat it):\n"""' + already.slice(-6000) + '"""' : '') +
        '\n\nWrite a first draft of this scene: 500 to 900 words. Only what the card says happens; do not go past it. Show it through action, senses and dialogue. Answer only with the scene\'s text, no title and no comments.';
      for (;;) {
        const out = await aiCall('Drafting the scene…', { max: 2200, prompt });
        if (!out || stale(token)) return;
        const text = out.replace(/^["\u201c]{3}|["\u201d]{3}$/g, '').replace(/\n{2,}/g, '\n').trim();
        const pick = await openDialog((done) => {
          const box = h('textarea', { class: 'field draft-box', rows: 14, 'aria-label': 'The draft' }); box.value = text;
          return [h('h2', null, 'A draft of this scene'), h('p', { class: 'sub' }, 'Change anything you like here first. It goes at the end of the scene, and Undo takes it out again.'), box,
            h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Throw away'), h('button', { class: 'btn secondary', onclick: () => done('again') }, 'Try again'), h('button', { class: 'btn', onclick: () => done({ text: box.value.trim() }) }, 'Put it in'))];
        });
        if (pick === 'again') continue;
        if (!pick || !pick.text) return;
        const now = sceneAt(ta.value, ch.scenes), t = ta.value, e = now.s + t.slice(now.s, now.e).trimEnd().length;
        await snapNow('auto');
        const ins = (e > 0 && t[e - 1] !== '\n' ? '\n' : '') + pick.text + (t.slice(e).trim() && t[e] !== '\n' ? '\n' : '');
        ta.value = t.slice(0, e) + ins + t.slice(e);
        hit = null; refresh(); saver.changed(); if (markers) markers.later(); showScenes(); jumpAt(e + 1);
        return;
      }
    }
    // A list of places in the chapter (quote + note); tapping one selects it in the text.
    async function showFindings(title, list, none) {
      const at = await openDialog((done) => [h('h2', null, title),
        list.length ? h('div', { class: 'ai-findings' }, ...list.map((f, i) => h('button', { type: 'button', class: 'ai-finding', onclick: () => done(i) },
          f.quote ? h('i', null, '\u201c' + f.quote + '\u201d') : null, h('span', null, f.problem || f.note || ''))))
          : h('p', null, none),
        h('p', { class: 'sub' }, 'The AI can be wrong. Tap one to see it in your chapter.'),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Close'))]);
      if (at == null) return;
      const q = String(list[at].quote || '');
      let i = q ? ta.value.indexOf(q) : -1;
      if (i < 0 && q) i = ta.value.toLowerCase().indexOf(q.toLowerCase().slice(0, 30));
      if (i < 0) { toast('Couldn\'t find those exact words. Maybe the AI changed them a little.'); return; }
      jumpAt(i);
      ta.setSelectionRange(i, i + q.length);
    }
    async function aiContinuity() {
      const ctx = await aiContext();
      const out = await aiCall('Checking continuity…', { max: 2500, prompt: ctx + '\n\nThe chapter:\n"""' + clip(ta.value, 80000) + '"""' +
        '\n\nFind places where this chapter contradicts the vault notes, the earlier chapters, or itself: names, looks, ages, places, who knows what, timing. ' +
        'Only real contradictions, no style advice. Answer only with JSON: [{"quote": "exact words copied from the chapter, 3 to 12 words", "problem": "what doesn\'t match, in plain words"}]. If there are none, answer [].' });
      if (out == null) return;
      const list = FableAI.json(out);
      if (!Array.isArray(list)) { toast('The AI\'s answer couldn\'t be read. Try again.'); return; }
      showFindings('Continuity check', list, 'No contradictions found in this chapter.');
    }
    async function aiNewNames() {
      const all = forBook(await DB.listNoteMeta(), book);
      const known = new Set(all.flatMap((m) => [m.title].concat(m.aliases || [])).map((x) => x.toLowerCase()));
      await saver.flush();
      const out = await aiCall('Looking for new names…', { max: 3000, prompt: 'A chapter of the book "' + book.title + '":\n"""' + clip(ta.value, 80000) + '"""' +
        '\n\nAlready in the writer\'s vault: ' + ([...known].slice(0, 500).join(', ') || 'nothing yet') +
        '\n\nList the named characters, places and important things in this chapter that are not in the vault yet. For each, give only facts the chapter states. ' +
        'Answer only with JSON: [{"name": "…", "type": "character" or "place" or "thing", "facts": ["Label: value"]}]. If there are none, answer [].' });
      if (out == null) return;
      let list = FableAI.json(out);
      if (!Array.isArray(list)) { toast('The AI\'s answer couldn\'t be read. Try again.'); return; }
      list = list.filter((x) => x && x.name && !known.has(String(x.name).toLowerCase())).slice(0, 40);
      if (!list.length) { toast('No new names found. Everyone here is already in your vault.'); return; }
      const picks = await openDialog((done) => {
        const boxes = list.map(() => h('input', { type: 'checkbox', checked: true }));
        return [h('h2', null, 'New names in this chapter'), h('p', null, 'Untick any you don\'t want. The ticked ones become vault entries' + (worldOf(book) ? ' in ' + worldOf(book) : '') + '.'),
          h('div', { class: 'ai-findings' }, ...list.map((x, i) => h('label', { class: 'ai-pick' }, boxes[i],
            h('span', null, h('b', null, x.name), ' · ' + (TYPES[x.type] ? TYPES[x.type].label : 'Note'),
              (x.facts || []).length ? h('span', { class: 'sub' }, ' — ' + x.facts.join('; ')) : null)))),
          h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
            h('button', { class: 'btn', onclick: () => done(list.filter((x, i) => boxes[i].checked)) }, 'Add to vault'))];
      });
      if (!picks || !picks.length) return;
      for (const x of picks) {
        const type = TYPES[x.type] ? x.type : 'note';
        await DB.createNote({ title: String(x.name).slice(0, 80), type, body: (x.facts || []).map(String).join('\n'), world: worldOf(book) });
      }
      await reloadLinks();
      toast(plural(picks.length, 'entry', 'entries') + ' added to the vault.');
    }
    async function aiSummary() {
      await saver.flush();
      const out = await aiCall('Summarizing…', { max: 400, prompt: 'Summarize this chapter in one or two plain sentences for the writer\'s outline board: what happens, who is in it, what changes. No title, no quotation marks.\n\n"""' + clip(ta.value, 80000) + '"""' });
      if (!out) return;
      const t = await askText({ title: 'Chapter summary', value: out.replace(/^["\u201c']+|["\u201d']+$/g, ''), ok: 'Save to outline board', allowEmpty: true });
      if (t == null) return;
      await DB.updateChapter(id, { summary: t, noCount: true });
      const c = chapters.find((x) => x.id === id); if (c) c.summary = t;
      toast('Saved. It shows on the outline board, and the AI uses it for later chapters.');
    }
    async function aiNotes() {
      const ctx = await aiContext();
      const out = await aiCall('Reading like an editor…', { max: 2000, prompt: ctx + '\n\nThe chapter:\n"""' + clip(ta.value, 80000) + '"""' +
        '\n\nGive editor\'s notes on this chapter: first what works, then the three to six most useful things to improve (pacing, stakes, clarity, character, where a reader might lose interest). ' +
        'Point to the exact place for each. Advice only: don\'t rewrite the chapter. Short headings and short paragraphs, no tables.' });
      if (!out) return;
      await openDialog((done) => [h('h2', null, 'Editor\'s notes'),
        h('div', { class: 'ai-notes' }, ...out.split(/\n{2,}/).map((p) => h('p', null, p.replace(/^#+\s*/gm, '').replace(/\*\*/g, '')))),
        h('p', { class: 'sub' }, 'Advice from the AI. Your book, your call.'),
        h('div', { class: 'btns' },
          h('button', { class: 'btn secondary', onclick: () => { if (navigator.clipboard) navigator.clipboard.writeText(out).then(() => toast('Copied.'), () => {}); } }, 'Copy'),
          h('button', { class: 'btn', onclick: () => done(null) }, 'Close'))]);
    }
    async function aiTalk() {
      const people = forBook(await DB.listNoteMeta(), book).filter((m) => (m.type || 'note') === 'character').sort((a, b) => a.title.localeCompare(b.title));
      if (!people.length) { toast('Add characters to the vault first.'); return; }
      const pick = await actionSheet('Talk to a character', people.map((m) => ({ label: m.title, icon: 'person', value: m.id })));
      if (!pick) return;
      await saver.flush();
      const n = await DB.getNote(pick);
      const facts = factsAt(n, id, await storyOrder()).map((f) => f.k + ': ' + f.v).join('\n');
      // Where they appear in this book, up to this chapter.
      const names = [n.title].concat(n.aliases || []).filter(Boolean);
      const re = new RegExp('\\b(' + names.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'i');
      const snips = [];
      for (const c of await DB.bookChapters(book.id)) {
        const body = c.id === id ? ta.value : c.body || '';
        const m = re.exec(body);
        if (m) snips.push('[' + (c.title || 'Chapter') + '] …' + body.slice(Math.max(0, m.index - 600), m.index + 900) + '…');
        if (c.id === id) break;
      }
      const system = AI_SYSTEM + '\n\nYou are now playing ' + n.title + ', a character in the writer\'s book "' + book.title + '", so the writer can get to know them. ' +
        'Stay in character and talk as they would at this point in the story (chapter: ' + (ch.title || 'untitled') + '). Know only what they would know. Keep answers short, like real talk.' +
        '\n\nThe writer\'s notes on ' + n.title + ':\n' + String(n.body || '').slice(0, 4000) + (facts ? '\n\nFacts at this point:\n' + facts : '') +
        (snips.length ? '\n\nScenes they appear in:\n' + clip(snips.slice(-8).join('\n\n'), 14000) : '');
      const msgs = [];
      await openDialog((done) => {
        const log = h('div', { class: 'ai-chat' }, h('p', { class: 'sub' }, 'Ask ' + n.title + ' anything. It\'s the AI playing them from your notes, so it can get things wrong.'));
        const input = h('input', { class: 'field', placeholder: 'Ask ' + n.title + '…', 'aria-label': 'Your question', autocomplete: 'off' });
        const send = async () => {
          const q = input.value.trim();
          if (!q || input.disabled) return;
          input.value = ''; input.disabled = true;
          msgs.push({ role: 'user', content: q });
          log.append(h('div', { class: 'msg me' }, q));
          const wait = h('div', { class: 'msg them' }, '…'); log.append(wait); log.scrollTop = log.scrollHeight;
          const a = await aiCall('', { system, messages: msgs, max: 700 }, true);
          input.disabled = false; input.focus();
          if (a == null) { msgs.pop(); wait.remove(); return; }
          msgs.push({ role: 'assistant', content: a });
          wait.replaceChildren(h('b', null, n.title + ': '), a); log.scrollTop = log.scrollHeight;
        };
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
        return [h('h2', null, 'Talking to ' + n.title), log,
          h('div', { class: 'ai-ask' }, input, h('button', { class: 'btn', onclick: send }, 'Send')),
          h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Close'))];
      });
    }
    // ---- Talk to type: dictation with spoken punctuation, commands and vault names spelled right ----
    let voiceBar = null, lastSaid = null; // lastSaid: the last words put in, for "scratch that"
    let readingBack = null;   // while "read it back" is speaking: { stopped } (see readBack)
    async function toggleVoice() {
      // Tapping the microphone while it reads back means "stop": stop the reading and don't listen again.
      if (readingBack) { readingBack.stopped = true; readingBack = null; Speech.stop(); return; }
      if (FableVoice.listening()) { FableVoice.stop(); return; }
      const fix = FableVoice.nameFixer(forBook(await DB.listNoteMeta(), book));
      const lang = (await DB.getSetting('voiceLang')) || '';
      const live = h('span', { class: 'vb-live' });
      if (voiceBar) voiceBar.remove();
      voiceBar = h('div', { class: 'voice-bar', role: 'status' }, h('span', { class: 'vb-dot' }), h('b', null, 'Listening'), live,
        h('span', { class: 'vb-help' }, 'Say "period", "comma", "question mark", "new paragraph", "quote … end quote", "new scene", "new chapter", "scratch that", "read it back" or "stop listening".'),
        h('button', { class: 'btn', onclick: () => FableVoice.stop() }, 'Stop'));
      document.body.append(voiceBar);
      micBtn.classList.add('on');
      micBtn.setAttribute('aria-pressed', 'true');
      FableVoice.start(lang, {
        partial: (t) => { live.textContent = t ? ' … ' + t : ''; },
        final: (t) => { live.textContent = ''; said(t, fix); },
        state: (st) => { if (st === 'off') { if (voiceBar) voiceBar.remove(); voiceBar = null; micBtn.classList.remove('on'); micBtn.setAttribute('aria-pressed', 'false'); } },
        error: (m) => toast(m),
      });
    }
    function said(t, fix) {
      const cmd = FableVoice.command(t);
      if (cmd === 'stop') { FableVoice.stop(); return; }
      if (cmd === 'scene') { newSceneHere(); return; }
      if (cmd === 'read') { readBack(); return; }
      if (cmd === 'chapter') { FableVoice.stop(); voiceChapter(); return; }
      if (cmd === 'undo') {
        if (lastSaid && ta.value.slice(lastSaid.s, lastSaid.e) === lastSaid.text) {
          ta.setRangeText('', lastSaid.s, lastSaid.e, 'end');
          ta.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }));
          lastSaid = null;
        } else toast('Nothing to take back.');
        return;
      }
      const s0 = ta.selectionStart, e0 = ta.selectionEnd;
      const text = FableVoice.shape(t, ta.value.slice(Math.max(0, s0 - 300), s0), fix);
      if (!text) return;
      ta.setRangeText(text, s0, e0, 'end');
      ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: text, bubbles: true }));
      lastSaid = { s: s0, e: s0 + text.length, text };
    }
    // "Read it back": the last two sentences before the cursor, without hearing itself.
    async function readBack() {
      const before = ta.value.slice(Math.max(0, ta.selectionStart - 600), ta.selectionStart);
      const sentences = speakable(before).split(/(?<=[.!?…])\s+/).filter((x) => x.trim());
      const text = sentences.slice(-2).join(' ');
      if (!text || !Speech.available()) { toast('Nothing to read yet.'); return; }
      // Listen again afterwards only if it was listening before, the writer didn't stop it during the
      // reading (microphone or Stop), and is still on this page.
      const wasOn = FableVoice.listening(), rb = { stopped: false };
      readingBack = rb;
      FableVoice.stop();
      // While it reads: a bar with Stop (stops the reading, and listening doesn't come back on)
      if (voiceBar) voiceBar.remove();
      voiceBar = h('div', { class: 'voice-bar voice-reading', role: 'status' }, h('b', null, 'Reading it back'),
        h('button', { class: 'btn', onclick: () => { if (readingBack === rb) toggleVoice(); } }, 'Stop'));
      document.body.append(voiceBar);
      try { await Speech.say(text); } catch (e) { toast(e.message); }
      if (readingBack === rb) readingBack = null;
      if (voiceBar && voiceBar.classList.contains('voice-reading')) { voiceBar.remove(); voiceBar = null; }
      if (wasOn && !rb.stopped && ta.isConnected && !FableVoice.listening()) toggleVoice();
    }
    // "New chapter": a new chapter right after this one, then the writer taps the microphone again.
    async function voiceChapter() {
      await saver.flush();
      const c = await DB.createChapter(book.id);
      const ids = (await DB.listChapters(book.id)).map((x) => x.id).filter((x) => x !== c.id);
      ids.splice(ids.indexOf(id) + 1, 0, c.id);
      await DB.reorderChapters(book.id, ids);
      replace(writeHash(c.id));
      toast('New chapter. Tap the microphone to keep talking.');
    }

    async function aiMenu() {
      const ph = reminderAt(ta.selectionStart);
      const items = [];
      if (ph) items.push({ label: 'Fill this Describe later', sub: 'Three versions to pick from, written from your notes', icon: 'pencil', value: 'describe' });
      items.push(
        { label: 'Draft this scene from its card', sub: 'Uses the card\'s summary, your vault and your own style. You choose whether it goes in', icon: 'pencil', value: 'draft' },
        { label: 'Check continuity', sub: 'Places that don\'t match your vault or earlier chapters', icon: 'check', value: 'continuity' },
        { label: 'Find new names for the vault', sub: 'Characters, places and things not in your vault yet', icon: 'vault', value: 'names' },
        { label: 'Summarize this chapter', sub: 'One or two sentences for the outline board', icon: 'board', value: 'summary' },
        { label: 'Editor\'s notes on this chapter', sub: 'What works and what to improve. Advice, not rewrites', icon: 'edit', value: 'notes' },
        { label: 'Talk to a character', sub: 'Interview them, played from your notes', icon: 'person', value: 'talk' },
        { sep: true },
        { label: 'AI settings', sub: FableAI.connected() ? 'Connected to ' + FableAI.providerName() : 'Connect your own AI account', icon: 'spark', value: 'settings' });
      const v = await actionSheet('AI help', items);
      if (!v) return;
      if (v === 'settings') { await aiSettings(); return; }
      if (!(await aiReady())) return;
      if (v === 'describe') describeNow(ph);
      else if (v === 'draft') aiDraftScene();
      else if (v === 'continuity') aiContinuity();
      else if (v === 'names') aiNewNames();
      else if (v === 'summary') aiSummary();
      else if (v === 'notes') aiNotes();
      else if (v === 'talk') aiTalk();
    }

    // Tap a reminder: its questions appear, with room to answer in your own words.
    async function describeNow(ph) {
      const head = /^\[DESCRIBE\s+([^—\-]+)/.exec(ph.text);
      const what = head ? head[1].trim().toLowerCase().replace(/,\s*/, ' (') + (head[1].includes(',') ? ')' : '') : 'it';
      const qs = (ph.text.split(/[—-]\s/)[1] || '').replace(/\]$/, '').split('?').map((q) => q.trim()).filter(Boolean);
      const y = window.scrollY;
      ta.blur();
      const res = await describeDialog({ what, qs, text: '', ai: FableAI.connected() ? () => aiDescribe(ph, what, qs) : null });
      if (!res || !res.text) { window.scrollTo(0, y); return; }
      described = described.concat([{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), what, qs, text: res.text }]);
      saveDescribed();
      putBack(ph.s, ph.e, res.text, y);
    }

    // Tap a described passage: reopen its questions with the passage, edit it, and put it back.
    async function describeEdit(d) {
      const y = window.scrollY;
      ta.blur();
      const current = ta.value.slice(d.s, d.e);
      const res = await describeDialog({ what: d.rec.what, qs: d.rec.qs || [], text: current, editing: true });
      if (!res) { window.scrollTo(0, y); return; }
      if (res.unlink) {
        described = described.filter((r) => r !== d.rec); saveDescribed();
        paint(); window.scrollTo(0, y);
        toast('Link removed. Your words stay in the chapter.');
        return;
      }
      d.rec.text = res.text; described = described.slice(); saveDescribed();
      putBack(d.s, d.e, res.text, y);
    }

    async function switchMode() {
      const next = mode === 'draft' ? 'revise' : 'draft';
      await saver.flush();
      await DB.setSetting('writeMode', next);
      writeReturn = { chapterId: id, caret: ta.selectionEnd, scroll: window.scrollY };
      route();
      toast(next === 'draft' ? 'Draft mode: write freely. Nothing gets corrected.' : 'Revise mode: spell check is on. Clean up at your own pace.');
    }

    function nextPlaceholder() {
      const v = ta.value;
      let i = v.indexOf('[DESCRIBE', ta.selectionEnd || 0);
      if (i < 0) i = v.indexOf('[DESCRIBE');
      if (i < 0) { toast('No Describe later reminders in this chapter.'); return; }
      let end = v.indexOf(']', i); end = end < 0 ? v.length : end + 1;
      ta.focus(); ta.setSelectionRange(i, end);
      const span = spot('[data-ph="' + i + '"]');
      if (span) span.scrollIntoView({ block: 'center' });
    }

    // ---- Find and replace ----
    // A bar under the toolbar. Finds in this chapter; Replace all can cover the whole book.
    let findBar = null;
    const fs = { list: [], at: -1 };
    function findRe(flags) {
      const q = findState.q;
      if (!q) return null;
      let src = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, '["“”]'); // straight or curly, both are found
      if (findState.word) src = '(?<![\\p{L}\\p{N}_])' + src + '(?![\\p{L}\\p{N}_])';
      return new RegExp(src, 'gu' + (findState.matchCase ? '' : 'i') + (flags || ''));
    }
    function findAll() {
      const re = findRe();
      fs.list = [];
      if (re) { let m; while ((m = re.exec(ta.value))) { fs.list.push({ s: m.index, e: m.index + m[0].length }); if (!m[0]) re.lastIndex++; } }
    }
    function showHit(k, focusText) {
      findAll();
      const n = fs.list.length;
      if (!n) { fs.at = -1; hit = null; paint(); updateFindCount(); return; }
      fs.at = ((k % n) + n) % n;
      const m = fs.list[fs.at];
      hit = { s: m.s, e: m.e }; paint();
      if (focusText) { ta.focus({ preventScroll: true }); ta.setSelectionRange(m.s, m.e); }
      const mark = spot('mark.hit');
      if (mark) mark.scrollIntoView({ block: 'center' });
      updateFindCount();
    }
    // The match at or after the cursor (so finding starts where you are).
    function nearest() {
      findAll();
      const c = hit ? hit.s : ta.selectionStart || 0;
      const k = fs.list.findIndex((m) => m.s >= c);
      return k < 0 ? 0 : k;
    }
    let updateFindCount = () => {};
    function openFind() {
      if (findBar) { findBar.querySelector('input').focus(); findBar.querySelector('input').select(); return; }
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel && sel.length < 60 && !sel.includes('\n')) findState.q = sel;
      const fIn = h('input', { type: 'search', class: 'find-in', placeholder: 'Find', value: findState.q, autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', 'aria-label': 'Find' });
      const rIn = h('input', { type: 'text', class: 'find-in', placeholder: 'Replace with', value: findState.r, autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'aria-label': 'Replace with' });
      const countEl = h('span', { class: 'find-count' });
      const opt = (key, label) => h('button', { class: 'chip', 'aria-pressed': String(!!findState[key]), onclick: (e) => {
        findState[key] = !findState[key]; e.currentTarget.setAttribute('aria-pressed', String(findState[key])); showHit(nearest());
      } }, label);
      const scopeBtn = h('button', { class: 'chip', 'aria-pressed': String(findState.book), onclick: (e) => {
        findState.book = !findState.book; e.currentTarget.setAttribute('aria-pressed', String(findState.book)); updateFindCount();
      } }, 'Whole book');
      updateFindCount = () => {
        const n = fs.list.length;
        countEl.textContent = !findState.q ? '' : n ? (fs.at + 1) + ' of ' + n : 'None here';
      };
      const small = (ic, label, fn) => h('button', { class: 'icon-btn find-btn', 'aria-label': label, title: label, onmousedown: keepSel, onclick: fn }, icon(ic));
      findBar = h('div', { class: 'find-bar' },
        h('div', { class: 'find-row' }, fIn, countEl,
          small('upc', 'Previous match', () => showHit(fs.at < 0 ? nearest() - 1 : fs.at - 1)),
          small('downc', 'Next match', () => showHit(fs.at < 0 ? nearest() : fs.at + 1)),
          small('close', 'Close find', closeFind)),
        h('div', { class: 'find-row' }, rIn,
          h('button', { class: 'btn secondary find-act', onclick: replaceOne }, 'Replace'),
          h('button', { class: 'btn find-act', onclick: replaceAll }, 'Replace all')),
        h('div', { class: 'find-row find-opts' }, opt('matchCase', 'Match case'), opt('word', 'Whole words'), scopeBtn,
          h('button', { class: 'text-btn find-everything', onclick: () => { searchState.scope = book.id; searchState.q = findState.q; nav('#/search'); } }, icon('search'), 'Search all books')));
      fIn.addEventListener('input', debounce(() => { findState.q = fIn.value; showHit(nearest()); }, 200));
      fIn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); showHit(fs.at < 0 ? nearest() : fs.at + (e.shiftKey ? -1 : 1)); }
        if (e.key === 'Escape') closeFind();
      });
      rIn.addEventListener('input', () => { findState.r = rIn.value; });
      rIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); replaceOne(); } if (e.key === 'Escape') closeFind(); });
      toolbar.classList.add('finding');
      toolbar.append(findBar);
      fIn.focus(); fIn.select();
      if (findState.q) showHit(nearest()); else updateFindCount();
    }
    function closeFind() {
      if (!findBar) return;
      findBar.remove(); findBar = null; if (!checks) toolbar.classList.remove('finding');
      const keep = hit; hit = null; paint();
      if (keep) { ta.focus({ preventScroll: true }); ta.setSelectionRange(keep.s, keep.e); }
    }
    // Replacing inside a described passage keeps its link to the questions.
    function fixDescribed(recs, re, r) { for (const rec of recs) if (rec.text) rec.text = rec.text.replace(re, () => r); }
    function replaceOne() {
      findAll();
      if (!fs.list.length) { toast('Nothing to replace in this chapter.'); return; }
      if (fs.at < 0 || !fs.list[fs.at] || !hit || fs.list[fs.at].s !== hit.s) { showHit(nearest()); return; } // first show it, then replace
      const m = fs.list[fs.at], r = findState.r, v = ta.value, y = window.scrollY;
      for (const d of dRanges) if (m.s >= d.s && m.e <= d.e) d.rec.text = v.slice(d.s, m.s) + r + v.slice(m.e, d.e);
      saveDescribed();
      ta.value = v.slice(0, m.s) + r + v.slice(m.e);
      hit = null; refresh(); saver.changed(); if (markers) markers.later();
      window.scrollTo(0, y);
      // Go on to the next one after the replaced words.
      findAll();
      const k = fs.list.findIndex((x) => x.s >= m.s + r.length);
      if (fs.list.length) showHit(k < 0 ? 0 : k); else { fs.at = -1; updateFindCount(); toast('All replaced.'); }
    }
    async function replaceAll() {
      const re = findRe();
      if (!re) return;
      const r = findState.r;
      findAll();
      const here = fs.list.length;
      const y = window.scrollY;
      if (!findState.book) {
        if (!here) { toast('Nothing to replace in this chapter.'); return; }
        const old = ta.value, oldDesc = JSON.stringify(described);
        snapNow('before-replace');
        fixDescribed(described, findRe(), r); saveDescribed();
        ta.value = old.replace(re, () => r);
        hit = null; refresh(); saver.changed(); if (markers) markers.later(); showHit(0);
        window.scrollTo(0, y);
        toast('Replaced ' + plural(here, 'time') + ' in this chapter.', { label: 'Undo', fn: () => {
          ta.value = old; described = JSON.parse(oldDesc); saveDescribed();
          hit = null; refresh(); saver.changed(); if (markers) markers.later(); showHit(nearest());
        } });
        return;
      }
      // Whole book: count first and ask, since it changes chapters you can't see.
      await saver.flush();
      const others = [];
      let total = here;
      for (const c of await DB.bookChapters(book.id)) {
        if (c.id === id) continue;
        const n = (c.body.match(findRe()) || []).length;
        if (n) { others.push({ c, n }); total += n; }
      }
      if (!total) { toast('Nothing to replace in this book.'); return; }
      const chs = others.length + (here ? 1 : 0);
      const ok = await confirmBox({ title: 'Replace in the whole book?',
        message: 'Replace "' + findState.q + '" with "' + (r || '(nothing)') + '" ' + plural(total, 'time') + ' in ' + plural(chs, 'chapter') + '. You can undo it right after.', ok: 'Replace all' });
      if (!ok) { window.scrollTo(0, y); return; }
      const undo = [];
      for (const { c } of others) {
        const recs = (await DB.getSetting('desc:' + c.id)) || [];
        undo.push({ id: c.id, body: c.body, desc: JSON.stringify(recs) });
        await DB.addSnapshot(c, 'before-replace');
        fixDescribed(recs, findRe(), r);
        await DB.updateChapter(c.id, { body: c.body.replace(findRe(), () => r), noCount: true });
        if (recs.length) await DB.setSetting('desc:' + c.id, recs);
      }
      const old = ta.value, oldDesc = JSON.stringify(described);
      if (here) {
        await snapNow('before-replace');
        fixDescribed(described, findRe(), r); saveDescribed();
        ta.value = old.replace(findRe(), () => r);
        hit = null; refresh(); saver.changed(); if (markers) markers.later();
        await saver.flush();
      }
      showHit(0); window.scrollTo(0, y);
      toast('Replaced ' + plural(total, 'time') + ' in ' + plural(chs, 'chapter') + '.', { label: 'Undo', fn: async () => {
        for (const u of undo) { await DB.updateChapter(u.id, { body: u.body, noCount: true }); await DB.setSetting('desc:' + u.id, JSON.parse(u.desc)); }
        if (here) { ta.value = old; described = JSON.parse(oldDesc); saveDescribed(); hit = null; refresh(); saver.changed(); if (markers) markers.later(); }
        await saver.flush();
        toast('Undone. Everything is back the way it was.');
      } });
    }

    // ---- Focus mode: only the page. Typewriter scrolling keeps the line you're on in one place ----
    let focusOn = false, typewriter = (await DB.getSetting('focus:typewriter')) === true;
    const focusExit = h('button', { class: 'focus-exit', onclick: () => setFocus(false), title: 'Leave focus mode (Esc)' }, icon('close'), 'Leave focus');
    function setFocus(on, quiet) {
      focusOn = on;
      document.body.classList.toggle('focus-mode', on);
      if (on) { document.body.append(focusExit); if (!quiet) toast('Focus mode. Press Esc or tap "Leave focus" to come back.'); ta.focus({ preventScroll: true }); keepLine(); }
      else focusExit.remove();
      DB.setSetting('focus:on', on);
    }
    function keepLine() {
      if (!typewriter && !focusOn) return;
      if (!typewriter || side) return;
      const r = caretRect(ta, ta.selectionEnd);
      if (!r) return;
      const vh = window.visualViewport ? visualViewport.height : innerHeight;
      const want = vh * 0.42;
      if (Math.abs(r.y - want) > 4) window.scrollBy(0, r.y - want);
    }
    ta.addEventListener('input', () => { if (typewriter) requestAnimationFrame(keepLine); });
    ta.addEventListener('keyup', (e) => { if (typewriter && /^Arrow|^Page|Home|End/.test(e.key)) keepLine(); });
    const onFocusKey = (e) => { if (e.key === 'Escape' && focusOn && !document.querySelector('dialog[open]')) setFocus(false); };
    document.addEventListener('keydown', onFocusKey);

    // ---- Writing sprint: a timer and the words written during it ----
    let sprint = null;
    async function startSprint() {
      if (sprint) { const ok = await confirmBox({ title: 'Stop the sprint?', message: 'You have written ' + plural(Math.max(0, DB.words(ta.value) - sprint.start), 'word') + ' so far.', ok: 'Stop' }); if (ok) endSprint(true); return; }
      const v = await actionSheet('Writing sprint', [5, 10, 15, 25, 45, 60].map((n) => ({ label: n + ' minutes', sub: n === 25 ? 'A classic: 25 minutes, no stopping' : null, icon: 'timer', value: String(n) })));
      if (!v) return;
      const mins = +v;
      const el = h('button', { class: 'sprint-chip', title: 'Writing sprint (tap to stop)', onclick: startSprint });
      sprint = { mins, start: DB.words(ta.value), end: Date.now() + mins * 60e3, el };
      document.body.append(el);
      const tick = () => {
        if (!sprint) return;
        const left = Math.max(0, sprint.end - Date.now());
        const m = Math.floor(left / 60e3), sec = Math.floor((left % 60e3) / 1000);
        el.replaceChildren(icon('timer'), m + ':' + String(sec).padStart(2, '0') + ' · ' + plural(Math.max(0, DB.words(ta.value) - sprint.start), 'word'));
        if (!left) endSprint(false);
      };
      sprint.timer = setInterval(tick, 1000); tick();
      ta.focus({ preventScroll: true });
    }
    async function endSprint(stopped) {
      if (!sprint) return;
      const sp = sprint; sprint = null;
      clearInterval(sp.timer); sp.el.remove();
      const words = Math.max(0, DB.words(ta.value) - sp.start);
      const mins = stopped ? Math.max(1, Math.round((Date.now() - (sp.end - sp.mins * 60e3)) / 60e3)) : sp.mins;
      const best = (await DB.getSetting('sprint:best')) || 0;
      const perHour = Math.round(words / mins * 60);
      if (words > best) await DB.setSetting('sprint:best', words);
      await DB.setSetting('sprint:count', ((await DB.getSetting('sprint:count')) || 0) + 1);
      if (stopped) { toast('Sprint stopped: ' + plural(words, 'word') + ' in ' + plural(mins, 'minute') + '.'); return; }
      try { if (navigator.vibrate) navigator.vibrate(200); } catch (e) { /* no buzz */ }
      await openDialog((done) => [h('h2', null, 'Time!'),
        h('p', null, 'You wrote ', h('b', null, plural(words, 'word')), ' in ' + plural(mins, 'minute') + ' (about ' + fmt(perHour) + ' an hour).'),
        words > best && best ? h('p', null, 'That\'s your best sprint yet.') : null,
        h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => { done(null); startSprint(); } }, 'Another one'), h('button', { class: 'btn', onclick: () => done(null) }, 'Done'))]);
    }

    // ---- Notes on the text ----
    async function addNote() {
      let s0 = ta.selectionStart, e0 = ta.selectionEnd;
      if (s0 === e0) {
        // No selection: use the sentence the cursor is in.
        const v = ta.value;
        const a = Math.max(v.lastIndexOf('.', s0 - 1), v.lastIndexOf('!', s0 - 1), v.lastIndexOf('?', s0 - 1), v.lastIndexOf('\n', s0 - 1)) + 1;
        const ends = ['.', '!', '?', '\n'].map((c) => { const k = v.indexOf(c, s0); return k < 0 ? v.length : k + (c === '\n' ? 0 : 1); });
        s0 = a; e0 = Math.min(...ends);
        while (s0 < e0 && /\s/.test(v[s0])) s0++;
      }
      const text = ta.value.slice(s0, e0);
      if (!text.trim()) { toast('Put the cursor in a sentence, or select some words, then add a note.'); return; }
      const res = await noteDialog({ text, note: '' });
      if (!res || !res.note) return;
      notes = notes.concat([{ id: DB.uid(), text, note: res.note, at: Date.now() }]);
      saveNotes(); paint(); updateNotesPanel();
      toast('Note added. Tap the highlighted words to read or change it.');
    }
    function noteDialog(n) {
      return openDialog((done) => {
        const box = h('textarea', { class: 'field describe-box', rows: 5, placeholder: 'A note to yourself: fix later, check a fact, an idea…' });
        box.value = n.note || '';
        setTimeout(() => box.focus(), 50);
        return [h('h2', null, n.author ? 'Comment from ' + n.author : n.note ? 'Note' : 'Add a note'),
          h('blockquote', { class: 'note-quote' }, n.text ? '“' + (n.text.length > 220 ? n.text.slice(0, 220) + '…' : n.text) + '”' : '(The words this note was on have changed.)'),
          box,
          h('p', { class: 'sub' }, 'Notes never show up in Page view or exports, except as comments in a Word copy you make for an editor.'),
          h('div', { class: 'btns' },
            n.note ? h('button', { class: 'btn secondary danger-text', onclick: () => done({ remove: true }) }, 'Delete note') : null,
            h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
            h('button', { class: 'btn', onclick: () => done({ note: box.value.trim() }) }, 'Save'))];
      });
    }
    async function editNote(rec) {
      const y = window.scrollY;
      const res = await noteDialog(rec);
      window.scrollTo(0, y);
      if (!res) return;
      if (res.remove || !res.note) notes = notes.filter((x) => x !== rec);
      else { rec.note = res.note; notes = notes.slice(); }
      saveNotes(); paint(); updateNotesPanel();
    }
    function goToNote(rec) {
      const r = nRanges.find((x) => x.rec === rec);
      if (r) { ta.focus({ preventScroll: true }); ta.setSelectionRange(r.s, r.e); const c = caretRect(ta, r.s); if (c && ta.turnTo) ta.turnTo(c); else if (c) window.scrollBy(0, c.y - innerHeight / 3); }
      editNote(rec);
    }
    async function notesMenu() {
      if (!notes.length) { addNote(); return; }
      const v = await actionSheet('Notes in this chapter', notes.map((n) => ({ label: (n.author ? n.author + ': ' : '') + (n.note.length > 70 ? n.note.slice(0, 70) + '…' : n.note), sub: n.text ? '“' + (n.text.length > 60 ? n.text.slice(0, 60) + '…' : n.text) + '”' : 'The words it was on have changed', icon: 'note', value: n.id }))
        .concat([{ sep: true }, { label: 'Add a note here', sub: 'On the selected words, or the sentence the cursor is in', icon: 'plus', value: '+' }]));
      if (!v) return;
      if (v === '+') addNote(); else goToNote(notes.find((n) => n.id === v));
    }
    function updateNotesPanel() {
      if (!wide) return;
      notesPanel.replaceChildren(...(notes.length ? [h('div', { class: 'side-label' }, 'Notes · ' + notes.length),
        ...notes.map((n) => h('button', { class: 'note-item', onclick: () => goToNote(n) }, h('b', null, n.note), h('span', null, n.text ? '“' + (n.text.length > 70 ? n.text.slice(0, 70) + '…' : n.text) + '”' : 'The words it was on have changed')))] : []));
    }

    // ---- Read aloud, sentence by sentence from the cursor, showing where it is ----
    let reader = null;
    function readAloud() {
      if (reader) { reader.stop(); return; }
      if (!Speech.available()) { toast('This device has no reading voice.'); return; }
      // Reminders are blanked out first, so their question marks don't split sentences and they aren't read.
      const v = ta.value.replace(/\[DESCRIBE[^\]]*\]/g, (x) => ' '.repeat(x.length));
      const parts = [];
      const re = /[^.!?\n]+[.!?…]*["”’)]*/g;
      let m;
      while ((m = re.exec(v))) { const lead = m[0].length - m[0].trimStart().length; const s0 = m.index + lead, e0 = m.index + m[0].trimEnd().length; if (e0 > s0 && /\w/.test(m[0])) parts.push({ s: s0, e: e0 }); }
      if (!parts.length) { toast('Nothing to read yet.'); return; }
      const c = ta.selectionStart || 0;
      let i = Math.max(0, parts.findIndex((p) => p.e > c));
      let playing = true, rate = 1, gen = 0;
      const playBtn = h('button', { class: 'icon-btn', 'aria-label': 'Pause', title: 'Pause', onclick: () => (playing ? pause() : play()) }, icon('pause'));
      const rateBtn = h('button', { class: 'chip', title: 'Reading speed', onclick: () => { rate = rate === 1 ? 1.25 : rate === 1.25 ? 1.5 : rate === 1.5 ? 0.8 : 1; rateBtn.textContent = rate + '×'; if (playing) { gen++; Speech.stop(); setTimeout(run, 60); } } }, '1×');
      const label = h('span', { class: 'reader-label' }, 'Reading aloud');
      const bar = h('div', { class: 'reader-bar', role: 'region', 'aria-label': 'Read aloud' },
        playBtn, label, rateBtn,
        h('button', { class: 'icon-btn', 'aria-label': 'Stop reading', title: 'Stop', onclick: () => reader.stop() }, icon('stop')));
      document.body.append(bar);
      function show() {
        const p = parts[i];
        hit = { s: p.s, e: p.e }; paint();
        const mk = spot('mark.hit');
        if (mk) { const r = mk.getBoundingClientRect(); if (ta.turnTo) ta.turnTo(r); else if (r.top < 140 || r.bottom > innerHeight - 120) window.scrollBy({ top: r.top - innerHeight / 3, behavior: 'smooth' }); }
        label.textContent = 'Reading ' + (i + 1) + ' of ' + parts.length;
      }
      async function run() {
        const my = ++gen;
        while (playing && my === gen && i < parts.length) {
          show();
          const text = speakable(v.slice(parts[i].s, parts[i].e));
          if (text) {
            try { await Speech.say(text, rate); } catch (e) { toast(e.message); reader.stop(); return; }
          }
          if (!playing || my !== gen) return;
          i++;
        }
        if (i >= parts.length) { reader.stop(); toast('Finished reading the chapter.'); }
      }
      function pause() { playing = false; gen++; Speech.stop(); playBtn.replaceChildren(icon('play')); playBtn.setAttribute('aria-label', 'Play'); label.textContent = 'Paused'; }
      function play() { playing = true; playBtn.replaceChildren(icon('pause')); playBtn.setAttribute('aria-label', 'Pause'); run(); }
      reader = {
        stop() {
          playing = false; gen++; Speech.stop(); bar.remove(); reader = null;
          const p = parts[Math.min(i, parts.length - 1)];
          hit = null; paint();
          ta.focus({ preventScroll: true }); ta.setSelectionRange(p.s, p.s);
        },
      };
      run();
    }
    // Typing stops the reading.
    ta.addEventListener('input', () => { if (reader) reader.stop(); });

    // ---- Revision checks (Revise mode) ----
    let checks = null;
    async function toggleChecks(force) {
      if (checks && force !== true) { closeChecks(); return; }
      if (mode !== 'revise') {
        const ok = await confirmBox({ title: 'Revision checks are part of Revise mode', message: 'Draft mode is for getting words down without anything pointing at them. Switch this chapter to Revise mode and turn the checks on?', ok: 'Switch to Revise' });
        if (!ok) return;
        await DB.setSetting('revise:on', true);
        switchMode();
        return;
      }
      openChecks();
    }
    async function openChecks() {
      if (checks) return;
      const saved = await DB.getSetting('revise:kinds');
      const kinds = new Set(Array.isArray(saved) ? saved : Object.keys(Revise.KINDS));
      const tipEl = h('p', { class: 'checks-tip' }, 'Tap a check to show or hide it. Nothing is changed for you; these are only hints.');
      const chips = {};
      const row = h('div', { class: 'find-row find-opts' });
      for (const k of Object.keys(Revise.KINDS)) {
        chips[k] = h('button', { class: 'chip rv-chip rv-' + k, 'aria-pressed': String(kinds.has(k)), onclick: () => {
          if (kinds.has(k)) kinds.delete(k); else kinds.add(k);
          chips[k].setAttribute('aria-pressed', String(kinds.has(k)));
          tipEl.textContent = Revise.KINDS[k].tip;
          DB.setSetting('revise:kinds', [...kinds]);
          paint(); checks.update();
        } });
        row.append(chips[k]);
      }
      const topEl = h('div', { class: 'find-row find-opts top-words' });
      const bar = h('div', { class: 'find-bar checks-bar' },
        h('div', { class: 'find-row' }, h('b', { class: 'checks-title' }, 'Revision checks'),
          h('button', { class: 'btn secondary find-act', onclick: nextIssue }, 'Next one'),
          h('button', { class: 'icon-btn find-btn', 'aria-label': 'Close checks', title: 'Close checks', onclick: () => closeChecks() }, icon('close'))),
        row, tipEl, topEl);
      checks = {
        kinds, bar,
        update: debounce(() => {
          if (!checks) return;
          const all = Revise.find(ta.value, null);
          const n = {}; for (const x of all) n[x.kind] = (n[x.kind] || 0) + 1;
          for (const k of Object.keys(chips)) chips[k].textContent = Revise.KINDS[k].label + ' · ' + (n[k] || 0);
          const top = Revise.topWords(ta.value, 10);
          topEl.replaceChildren(h('span', { class: 'sub' }, top.length ? 'Most used:' : ''), ...top.map(([w, c]) => h('button', { class: 'chip', title: 'Find "' + w + '"', onclick: () => { findState.q = w; findState.word = true; if (findBar) closeFind(); openFind(); } }, w + ' · ' + c)));
        }, 150),
      };
      checks.update();
      toolbar.classList.add('finding');
      toolbar.append(bar);
      DB.setSetting('revise:on', true);
      paint();
    }
    function closeChecks(keepSetting) {
      if (!checks) return;
      checks.bar.remove(); checks = null;
      if (!findBar) toolbar.classList.remove('finding');
      if (!keepSetting) DB.setSetting('revise:on', false);
      paint();
    }
    // Select the next highlighted hint after the cursor.
    function nextIssue() {
      if (!checks) return;
      const all = Revise.find(ta.value, checks.kinds);
      if (!all.length) { toast('Nothing to look at for the checks that are on.'); return; }
      const c = ta.selectionEnd || 0;
      const x = all.find((y) => y.s >= c && !(y.s === ta.selectionStart && y.e === ta.selectionEnd)) || all[0];
      ta.focus({ preventScroll: true }); ta.setSelectionRange(x.s, x.e);
      const r = caretRect(ta, x.s);
      if (r && ta.turnTo) ta.turnTo(r); else if (r) window.scrollBy(0, r.y - innerHeight / 3);
      const tip = checks.bar.querySelector('.checks-tip');
      tip.textContent = Revise.KINDS[x.kind].label + ': ' + Revise.KINDS[x.kind].tip;
    }

    // ---- Saved versions ----
    // A version is saved when the chapter opens, every 15 minutes while writing, and when you leave.
    let snapText = ta.value;
    const snapNow = (reason) => {
      if (ta.value === snapText && reason === 'auto') return Promise.resolve();
      snapText = ta.value;
      return DB.addSnapshot({ id, book_id: book.id, title: fTitle.value, body: ta.value }, reason).catch(() => {});
    };
    if (ch.body) DB.addSnapshot(ch, 'auto').catch(() => {});
    const snapTimer = setInterval(() => snapNow('auto'), 15 * 60e3);

    // The ⋯ menu on the writing screen.
    async function writeMenu() {
      const items = [
        { label: notes.length ? 'Notes (' + notes.length + ')' : 'Add a note', sub: notes.length ? 'Read them, or add another' : 'A note to yourself on the selected words', icon: 'note', value: 'notes' },
        { label: 'Focus mode', sub: 'Just the page. Everything else hides.', icon: 'focus', value: 'focus' },
        { label: 'Typewriter scrolling: ' + (typewriter ? 'On' : 'Off'), sub: 'Keeps the line you are typing in the same spot', icon: 'scroll', value: 'typewriter' },
        { label: sprint ? 'Stop the writing sprint' : 'Writing sprint', sub: 'A timer, and how many words you write before it rings', icon: 'timer', value: 'sprint' },
        { label: reader ? 'Stop reading aloud' : 'Read aloud from the cursor', sub: 'Hear your words in the device\'s voice. Great for catching mistakes.', icon: 'speaker', value: 'read' },
        { label: 'Spelling…', sub: 'Go through the misspelled words, here or in the whole book', icon: 'check', value: 'spell' },
        { label: 'Revision checks' + (checks ? ': On' : ''), sub: 'Repeated words, filter words, adverbs, passive voice, long sentences', icon: 'check', value: 'checks' },
        { label: 'Version history', sub: 'Earlier versions of this chapter, saved automatically', icon: 'undo', value: 'history' },
      ];
      if (!article) items.splice(1, 0, { label: 'Scenes in this chapter', sub: 'Jump to a scene, edit its card, or start a new one here', icon: 'board', value: 'scenes' });
      items.push({ sep: true }, { label: 'Options', sub: 'Light or dark, page view, page setup, cursor pad', icon: 'setup', value: 'options' });
      if (article) items.splice(items.length - 1, 0, { label: 'Article details', sub: 'Byline, subhead, contact details, rights offered', icon: 'edit', value: 'details' },
        { label: 'Submission copy for editors (.docx)', sub: 'Contact details, word count, byline, double spaced', icon: 'word', value: 'manuscript' },
        { label: 'Export as PDF', icon: 'pages', value: 'pdf' }, { label: 'Export to Word (.docx)', icon: 'word', value: 'docx' });
      if (matchMedia('(max-width: 480px)').matches) items.unshift(
        { label: 'Page view', sub: 'See the chapter as finished book pages', icon: 'pages', value: 'pageview' },
        { label: 'Find and replace', icon: 'search', value: 'find' }, { sep: true });
      const v = await actionSheet(fTitle.value || 'This chapter', items);
      if (v === 'pageview') { openPageView(); return; }
      if (v === 'find') { openFind(); return; }
      if (v === 'details' || v === 'manuscript' || v === 'pdf' || v === 'docx') {
        await saver.flush();
        if (v === 'details') await bookDetails(book.id); else if (v === 'manuscript') await exportManuscript(book.id);
        else if (v === 'pdf') await exportPdf(book.id); else await exportBook(book.id, 'docx');
        return;
      }
      if (v === 'notes') notesMenu();
      else if (v === 'scenes') scenesMenu();
      else if (v === 'focus') setFocus(true);
      else if (v === 'typewriter') { typewriter = !typewriter; await DB.setSetting('focus:typewriter', typewriter); toast('Typewriter scrolling ' + (typewriter ? 'on.' : 'off.')); if (typewriter) keepLine(); }
      else if (v === 'sprint') startSprint();
      else if (v === 'read') readAloud();
      else if (v === 'checks') toggleChecks();
      else if (v === 'spell') spellList(spellHost);
      else if (v === 'history') { await saver.flush(); await snapNow('auto'); nav('#/history/' + encodeURIComponent(id)); }
      else if (v === 'options') optionsMenu(book.id);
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
    if (flipOn) {
      const ends = { '-1': !article && prevC, 1: !article && nextC };
      const look = flipOn === 'book' ? await bookLook(book, await DB.bookChapters(book.id), id) : null;
      if (stale(token)) return;
      const rename = async () => {
        const v = await askText({ title: article ? 'Headline' : 'Chapter title', value: fTitle.value });
        if (!v || v === fTitle.value) return;
        fTitle.value = v; fTitle.dispatchEvent(new Event('input', { bubbles: true }));
        await saver.flush(); route();
      };
      side = sidePages({ paper: view.querySelector('.paper'), ta, look, rename, canEnd: (d) => !!ends[d],
        end: (d) => { openAtEnd = d < 0; replace(writeHash(ends[d].id)); } });
      if (look) paint(); // the text box moved onto the page: color the vault names again
    }
    if (pendingFind && pendingFind.s != null) {
      // From page view: highlight the paragraph that was tapped.
      const s = Math.min(pendingFind.s, ta.value.length), e = Math.min(pendingFind.e, ta.value.length);
      hit = { s, e }; paint();
      ta.setSelectionRange(s, s);
      const mark = spot('mark.hit');
      if (mark) mark.scrollIntoView({ block: 'center' });
      pendingFind = null;
    } else if (pendingFind) {
      // Select the n-th match of the searched text and scroll to it.
      const low = ta.value.toLowerCase(), q = pendingFind.text.toLowerCase();
      let at = -1;
      for (let k = 0, from = 0; k <= pendingFind.nth; k++) { at = low.indexOf(q, from); if (at < 0) break; from = at + q.length; }
      if (at >= 0) {
        hit = { s: at, e: at + q.length };
        paint();
        ta.setSelectionRange(at, at + q.length);
        const mark = spot('mark.hit');
        if (mark) mark.scrollIntoView({ block: 'center' });
      }
      pendingFind = null;
    } else if (writeReturn && writeReturn.chapterId === id) {
      const p = Math.min(writeReturn.caret, ta.value.length);
      ta.setSelectionRange(p, p);
      window.scrollTo(0, writeReturn.scroll);
      if (side) side.showCaret();
    }
    writeReturn = null;
    if (mode === 'revise' && (await DB.getSetting('revise:on'))) openChecks();
    if (mode === 'revise' && ownSpell) startSpelling();
    ta.addEventListener('beforeinput', () => { typedAt = true; });
    const typedDone = () => { if (typedAt) { typedAt = false; if (speller) paint(); } };
    ta.addEventListener('blur', typedDone); ta.addEventListener('pointerdown', typedDone);
    ta.addEventListener('keyup', (e) => { if (/^Arrow|^Page|^Home|^End/.test(e.key)) typedDone(); });
    if (await DB.getSetting('focus:on')) setFocus(true, true);
    updateNotesPanel();
    if (await padOn()) (side ? side.bar : view).append(cursorPad(ta));
    const fullChapters = (await DB.getSetting('pageMarkers')) === false ? null : await DB.bookChapters(book.id);
    if (fullChapters && !stale(token)) {
      markers = pageMarkers(book, fullChapters, id, ta, markLayer, pagesEl);
      markers.update();
    }
    const onResizeMarks = debounce(() => { if (markers) markers.update(); }, 400);
    window.addEventListener('resize', onResizeMarks);

    // Keyboard shortcuts (computers).
    const onKey = (e) => {
      if (e.key === 'F7' && !document.querySelector('dialog[open]')) { e.preventDefault(); spellList(spellHost); return; } // like Word
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'l') { e.preventDefault(); createLink(); }
      else if ((k === 'b' || k === 'i' || k === 'u' || (k === 'e' && !e.shiftKey)) && document.activeElement === ta) { e.preventDefault(); applyFormat({ b: 'bold', i: 'italic', u: 'underline', e: 'center' }[k], ta.selectionStart, ta.selectionEnd); }
      else if (k === 'f' && e.shiftKey) { e.preventDefault(); searchState.scope = book.id; nav('#/search'); }
      else if (k === 'f' || k === 'h') { e.preventDefault(); openFind(); }
      else if (k === 's') { e.preventDefault(); saver.flush().then(() => toast('Saved.')); }
      else if (k === 'm') { e.preventDefault(); addNote(); }
    };
    document.addEventListener('keydown', onKey);

    leave = async () => {
      writeReturn = { chapterId: id, caret: ta.selectionEnd, scroll: window.scrollY };
      window.removeEventListener('resize', onResizeMarks);
      window.removeEventListener('resize', onViewport);
      if (window.visualViewport) visualViewport.removeEventListener('resize', onViewport);
      document.removeEventListener('keydown', onKey);
      if (reader) reader.stop();
      if (sprint) endSprint(true);
      if (focusOn) { document.body.classList.remove('focus-mode'); focusExit.remove(); }
      document.removeEventListener('keydown', onFocusKey);
      clearInterval(snapTimer);
      currentFlush = null;
      if (markers) markers.stop();
      if (side) side.stop();
      if (panelEditor) await panelEditor.stop();
      if (second) await second.stop();
      await saver.stop();
      await snapNow('auto');
    };
  }

  // ---- Read aloud: the device's own voice (Windows, Mac, Android) ----
  const Speech = {
    available: () => !!((self.AndroidApp && AndroidApp.speak) || ('speechSynthesis' in self)),
    say(text, rate) {
      if (self.AndroidApp && AndroidApp.speak && Sync.call) return Sync.call('speak', text, rate || 1);
      return new Promise((res, rej) => {
        const u = new SpeechSynthesisUtterance(text);
        u.rate = rate || 1;
        u.onend = () => res('');
        u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? res('stopped') : rej(new Error(e.error === 'synthesis-unavailable' ? 'This device has no reading voice set up.' : 'The voice stopped.')));
        speechSynthesis.speak(u);
      });
    },
    stop() { if (self.AndroidApp && AndroidApp.stopSpeaking) AndroidApp.stopSpeaking(); else if ('speechSynthesis' in self) speechSynthesis.cancel(); },
  };
  // What to say for a stretch of chapter text: no formatting marks or reminders.
  const speakable = (t) => t.replace(/^\s*(\*\s*\*\s*\*|-{3,}|#)\s*$/gm, ' ').replace(Fmt.FN_RE, '').replace(/\[DESCRIBE[^\]]*\]/g, ' ').replace(/^>< |^\s*\|[\s:|-]*\|\s*$/gm, '').replace(/^\s*\|(.*)\|\s*$/gm, (m, x) => x.replace(/\|/g, ', ')).replace(/~~/g, '').replace(/\*\*|(^|\s)_{1,3}|_{1,3}(?=\s|[.,;:!?]|$)/g, '$1').replace(/^\s*(#{1,2}|>|[•◦▪–➤✓☐☑\-*]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/gm, '').replace(/\*\s*\*\s*\*/g, ' ').trim();

  // ---- Screenplay editor: one line per element, laid out like a script while you type ----
  const SP_KEYS = { scene: 'Scene', shot: 'Shot', action: 'Action', character: 'Character', paren: '(Paren)', dialogue: 'Dialogue', transition: 'Transition' };
  async function showScriptEditor(ch, book, chapters, metas, token) {
    const id = ch.id;
    const wide = isWide();
    let matcher = Links.build(metas);
    DB.updateBook(book.id, { lastChapter: id, quiet: true });
    DB.setSetting('lastChapter', id);
    const mode = (await DB.getSetting('writeMode')) === 'revise' ? 'revise' : 'draft';
    if (stale(token)) return;
    const stateEl = h('span', { class: 'save-state' });
    const ownSpell = (await DB.getSetting('spellCheck')) !== false && !!(self.CSS && CSS.highlights && self.Highlight);
    let speller = null, wrong = [], typed = false;
    const ed = h('div', { class: 'sp-editor', contenteditable: 'true', spellcheck: mode === 'revise' && !ownSpell ? 'true' : 'false', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Screenplay' });
    const typeBtns = {};
    const keepSel = (e) => e.preventDefault();
    const bar = h('div', { class: 'toolbar sp-bar' }, ...Object.keys(SP_KEYS).map((t) => (typeBtns[t] = h('button', { class: 'tool sp-type', onmousedown: keepSel, onpointerdown: keepSel, onclick: () => (t === 'shot' ? shotSheet() : setType(t)), title: t === 'shot' ? 'Pick a camera shot' : Script.LABEL[t] }, SP_KEYS[t]))),
      wide ? h('span', { class: 'sp-hint' }, 'Tab: change element · Enter: next') : null);
    const pagesEl = h('span');
    const todayEl = h('button', { class: 'today-foot', onclick: () => nav('#/goals') });
    const sceneList = h('div', { class: 'chap-list' });

    // ---- Blocks ----
    const block = (t, text, num) => { const d = h('div', { class: 'sp-el sp-' + t, 'data-t': t }); if (num && t === 'scene') d.dataset.num = num; if (text) d.textContent = text; else d.append(h('br')); return d; };
    const blocks = () => [...ed.children];
    const textOf = (d) => d.textContent.replace(/\u00a0/g, ' ');
    // Scene numbers ride on the heading's row (data-num); a number copied onto a second row is dropped.
    const elems = () => { const seen = new Set(); return blocks().map((d) => { const e = { t: d.dataset.t, text: textOf(d) }; const n = d.dataset.num; if (n && e.t === 'scene' && !seen.has(n)) { e.num = n; seen.add(n); } return e; }); };
    function render(els) { ed.replaceChildren(...(els.length ? els : [{ t: 'scene', text: '' }]).map((e) => block(e.t, e.text, e.num))); }
    function caret() {
      const sel = getSelection();
      if (!sel.rangeCount) return null;
      const r = sel.getRangeAt(0);
      const n = r.startContainer;
      const d = (n.nodeType === 1 ? n : n.parentNode).closest && (n.nodeType === 1 ? n : n.parentNode).closest('.sp-el');
      if (!d || d.parentNode !== ed) return null;
      const pre = document.createRange(); pre.selectNodeContents(d); pre.setEnd(r.startContainer, r.startOffset);
      return { i: blocks().indexOf(d), off: pre.toString().length, d, collapsed: r.collapsed };
    }
    function setCaret(i, off) {
      const d = blocks()[Math.max(0, Math.min(i, blocks().length - 1))];
      if (!d) return;
      const r = document.createRange();
      const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
      let n, acc = 0, done = false;
      while ((n = w.nextNode())) { if (acc + n.length >= off) { r.setStart(n, off - acc); done = true; break; } acc += n.length; }
      if (!done) r.setStart(d, d.childNodes.length && d.lastChild.nodeName === 'BR' ? 0 : d.childNodes.length);
      r.collapse(true);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      ed.focus({ preventScroll: true });
      const b = d.getBoundingClientRect();
      if (b.top < 130 || b.bottom > (window.visualViewport ? visualViewport.height : innerHeight) - 60) window.scrollBy(0, b.top - innerHeight / 3);
    }

    // ---- Undo / redo (whole-script snapshots) ----
    const undo = [], redo = [];
    let lastKind = '', lastAt = 0;
    const snap = () => { const c = caret(); return { els: elems(), c: c ? { i: c.i, off: c.off } : { i: 0, off: 0 } }; };
    function record() { redo.length = 0; const st = snap(); const top = undo[undo.length - 1]; if (top && JSON.stringify(top.els) === JSON.stringify(st.els)) return; undo.push(st); if (undo.length > 300) undo.shift(); urBtns(); }
    function applyState(st) { render(st.els); setCaret(st.c.i, st.c.off); changed(); }
    function doUndo() { if (!undo.length) return; redo.push(snap()); applyState(undo.pop()); urBtns(); }
    function doRedo() { if (!redo.length) return; undo.push(snap()); applyState(redo.pop()); urBtns(); }
    const undoBtn = h('button', { class: 'icon-btn ur-btn', 'aria-label': 'Undo', title: 'Undo (Ctrl+Z)', onmousedown: keepSel, onclick: doUndo }, icon('undo'));
    const redoBtn = h('button', { class: 'icon-btn ur-btn', 'aria-label': 'Redo', title: 'Redo (Ctrl+Y)', onmousedown: keepSel, onclick: doRedo }, icon('redo'));
    function urBtns() { undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length; }

    // ---- Changing elements ----
    function setType(t, keepHistory) {
      const c = caret();
      if (!c) { ed.focus(); return; }
      if (!keepHistory) record();
      let text = textOf(c.d);
      if (t === 'paren' && !text) { c.d.replaceWith(block('paren', '()')); setCaret(c.i, 1); changed(); return; }
      if (t === 'paren' && text && !/^\(/.test(text)) text = '(' + text.replace(/\)$/, '') + ')';
      if (c.d.dataset.t === 'paren' && t !== 'paren') text = text.replace(/^\(|\)$/g, '');
      const nb = block(t, text);
      c.d.replaceWith(nb);
      setCaret(c.i, t === 'paren' && text.startsWith('(') && !textOf(c.d).startsWith('(') ? Math.min(text.length - 1, c.off + 1) : Math.min(text.length, c.off));
      changed();
    }
    function insertAfter(i, t, text) { const nb = block(t, text); const d = blocks()[i]; d.after(nb); return nb; }

    // ---- Cast tray (names in this scene, one tap to write them) and camera shots ----
    let lastCaret = null, trayMode = null;
    const tray = h('div', { class: 'sp-tray', role: 'toolbar', 'aria-label': 'Names and camera shots' });
    // Where the cursor is, even after a menu took it away for a moment.
    function here() {
      const c = caret();
      if (c) return c;
      if (!lastCaret) return null;
      setCaret(lastCaret.i, lastCaret.off);
      return caret();
    }
    // Names: who speaks in this scene first, then everyone else in the script, then the vault's characters.
    function castFor(i) {
      const bs = blocks();
      let a = i; while (a > 0 && bs[a].dataset.t !== 'scene') a--;
      let z = i + 1; while (z < bs.length && bs[z].dataset.t !== 'scene') z++;
      const clean = (t) => t.toUpperCase().replace(/\s*\((V\.O\.|O\.S\.|O\.C\.|CONT['’]D)\)/g, '').trim();
      const inScene = [], all = new Map();
      bs.forEach((d, k) => {
        if (d.dataset.t !== 'character') return;
        const n = clean(textOf(d)); if (!n) return;
        if (k >= a && k < z && !inScene.includes(n)) inScene.push(n);
        all.set(n, (all.get(n) || 0) + 1);
      });
      const others = [...all].sort((x, y) => y[1] - x[1]).map((x) => x[0]).filter((n) => !inScene.includes(n));
      const vault = metas.filter((m) => m.type === 'character').map((m) => ((m.aliases || []).find((x) => x === x.toUpperCase()) || m.title).toUpperCase())
        .filter((n) => !inScene.includes(n) && !others.includes(n));
      return { inScene, others: others.concat(vault) };
    }
    function renderTray() {
      let c = caret() || (lastCaret && { i: lastCaret.i, d: blocks()[lastCaret.i] });
      if (!c || !c.d) { const bs = blocks(); c = { i: bs.length - 1, d: bs[bs.length - 1] }; } // nothing chosen yet: the end of the script
      if (!c.d) return;
      const t = c.d.dataset.t, prev = blocks()[c.i - 1];
      // On an empty line right after a scene heading or a shot: offer camera shots first.
      const auto = !textOf(c.d).trim() && prev && (prev.dataset.t === 'scene' || prev.dataset.t === 'shot') ? 'shots' : 'people';
      const mode = trayMode || auto;
      const chip = (label, fn, cls, title) => h('button', { class: 'chip sp-chip' + (cls ? ' ' + cls : ''), title: title || label, onmousedown: keepSel, onpointerdown: keepSel, onclick: fn }, label);
      const out = [h('button', { class: 'chip sp-chip cam' + (mode === 'shots' ? ' on' : ''), title: 'Camera shots', 'aria-label': 'Camera shots', onmousedown: keepSel, onpointerdown: keepSel, onclick: () => { trayMode = mode === 'shots' ? 'people' : 'shots'; renderTray(); } }, icon('camera'))];
      if (mode === 'shots') {
        for (const [label, txt] of [['Establishing', 'ESTABLISHING SHOT'], ['Wide', 'WIDE SHOT'], ['Close on…', 'CLOSE ON '], ['Angle on…', 'ANGLE ON '], ['POV…', 'POV - '], ['Insert…', 'INSERT - '], ['Two shot', 'TWO SHOT'], ['Back to scene', 'BACK TO SCENE']]) out.push(chip(label, () => insertShot(txt), 'shot'));
        out.push(chip('All shots…', shotSheet, 'more'));
      } else {
        const { inScene, others } = castFor(c.i);
        if (!inScene.length && !others.length) out.push(h('span', { class: 'sp-tray-hint' }, t === 'character' ? 'Type a name once; after that it shows up here to tap.' : 'Names you use show up here. Tap one to start their line.'));
        inScene.forEach((n) => out.push(chip(n, () => insertName(n), 'here')));
        if (inScene.length && others.length) out.push(h('span', { class: 'sp-tray-sep' }));
        others.slice(0, 30).forEach((n) => out.push(chip(n, () => insertName(n))));
        if (t === 'character' || t === 'dialogue' || t === 'paren') for (const x of ['(V.O.)', '(O.S.)', "(CONT'D)"]) out.push(chip(x, () => addExt(x), 'ext', 'Add ' + x + ' to the name'));
      }
      tray.replaceChildren(...out);
    }
    // Tap a name: it becomes the next speaker, and the cursor waits on their dialogue line.
    function insertName(name) {
      const c = here(); if (!c) return;
      record();
      const t = c.d.dataset.t, text = textOf(c.d);
      if (t === 'shot' || (t === 'action' && text.trim() && c.off < text.length)) {
        // In a shot ("CLOSE ON ") or in the middle of action, the name goes in where the cursor is.
        const nt = text.slice(0, c.off) + name + text.slice(c.off);
        c.d.replaceWith(block(t, nt)); setCaret(c.i, c.off + name.length); trayMode = null; changed(); return;
      }
      let at;
      if (!text.trim() || t === 'character') { c.d.replaceWith(block('character', name)); at = c.i; }
      else { insertAfter(c.i, 'character', name); at = c.i + 1; }
      const next = blocks()[at + 1];
      if (next && (next.dataset.t === 'dialogue' || next.dataset.t === 'paren') && !textOf(next).trim()) setCaret(at + 1, 0);
      else { insertAfter(at, 'dialogue', ''); setCaret(at + 1, 0); }
      trayMode = null; changed();
    }
    function addExt(x) {
      const c = here(); if (!c) return;
      let k = c.i; while (k >= 0 && blocks()[k].dataset.t !== 'character') k--;
      if (k < 0) return;
      const d = blocks()[k], t = textOf(d).replace(/\s*\((V\.O\.|O\.S\.|O\.C\.|CONT['’]D)\)/gi, '').trim();
      record();
      d.replaceWith(block('character', t + ' ' + x));
      setCaret(c.i, c.off); changed();
    }
    // A camera shot on its own line. Shots that need a subject ("CLOSE ON …") wait for you to type or tap a name.
    function insertShot(txt) {
      const c = here(); if (!c) return;
      record();
      let at;
      if (!textOf(c.d).trim()) { c.d.replaceWith(block('shot', txt)); at = c.i; } else { insertAfter(c.i, 'shot', txt); at = c.i + 1; }
      if (/\s$|- $/.test(txt)) { setCaret(at, txt.length); trayMode = 'people'; }
      else { insertAfter(at, 'action', ''); setCaret(at + 1, 0); trayMode = null; }
      changed();
    }
    async function shotSheet() {
      const c = here(); if (c) lastCaret = { i: c.i, off: c.off };
      const items = [];
      Script.SHOTS.forEach(([group, list], gi) => { if (gi) items.push({ sep: true }); list.forEach(([txt, sub]) => items.push({ label: txt.replace(/\s*-?\s*$/, '').replace(/ ON$/, ' ON …'), sub: group + ' · ' + sub, icon: 'camera', value: txt })); });
      const v = await actionSheet('Camera shots', items);
      if (v) insertShot(v); else if (lastCaret) setCaret(lastCaret.i, lastCaret.off);
    }
    // Keep the tray just above the phone's keyboard.
    const placeTray = () => {
      const vv = window.visualViewport;
      const kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0;
      tray.style.bottom = kb + 'px';
    };
    if (window.visualViewport) { visualViewport.addEventListener('resize', placeTray); visualViewport.addEventListener('scroll', placeTray); }
    ed.addEventListener('keydown', (e) => {
      const k = e.key;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const l = k.toLowerCase();
        if (l === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
        if (l === 'y' || (l === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); return; }
        if (l === 's') { e.preventDefault(); saver.flush().then(() => toast('Saved.')); return; }
        return;
      }
      if (k === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        let c = caret();
        if (!c) return;
        record();
        if (!c.collapsed) { document.execCommand('delete'); c = caret(); if (!c) return; }
        const text = textOf(c.d), t = c.d.dataset.t;
        if (!text.trim()) {
          // Enter on an empty line right after someone speaks: a new character is next. Otherwise: action.
          const prev = blocks()[c.i - 1];
          const afterTalk = prev && (prev.dataset.t === 'dialogue' || prev.dataset.t === 'paren');
          const want = t === 'action' && afterTalk ? 'character' : t === 'character' ? 'action' : t === 'dialogue' || t === 'paren' ? 'character' : 'action';
          if (want !== t) setType(want, true);
          return;
        }
        let before = text.slice(0, c.off), after = text.slice(c.off);
        if (t === 'paren' && after.trim() === ')') { before = text; after = ''; } // Enter just before the closing bracket
        if (!after) { insertAfter(c.i, Script.NEXT[t], ''); setCaret(c.i + 1, 0); }
        else { c.d.replaceWith(block(t, before)); insertAfter(c.i, t, after); setCaret(c.i + 1, 0); }
        changed();
        return;
      }
      if (k === 'Tab') {
        e.preventDefault();
        const c = caret(); if (!c) return;
        const t = c.d.dataset.t;
        let n;
        if (t === 'dialogue') n = e.shiftKey ? 'character' : 'paren';
        else if (t === 'paren') n = 'dialogue';
        else { const cyc = Script.CYCLE; const j = cyc.indexOf(t); n = cyc[(j < 0 ? 0 : j + (e.shiftKey ? cyc.length - 1 : 1)) % cyc.length]; }
        setType(n);
        return;
      }
      if (k === 'Backspace') {
        const c = caret();
        if (c && c.collapsed && c.off === 0 && c.i > 0) {
          e.preventDefault(); record();
          const prev = blocks()[c.i - 1], pt = textOf(prev), ct = textOf(c.d);
          if (!ct && prev.dataset.t !== c.d.dataset.t && pt) { c.d.remove(); setCaret(c.i - 1, pt.length); changed(); return; }
          prev.replaceWith(block(prev.dataset.t, pt + ct)); c.d.remove(); setCaret(c.i - 1, pt.length); changed();
        }
        return;
      }
      if (k === 'Delete') {
        const c = caret();
        if (c && c.collapsed && c.off === textOf(c.d).length && c.i < blocks().length - 1) {
          e.preventDefault(); record();
          const next = blocks()[c.i + 1];
          c.d.replaceWith(block(c.d.dataset.t, textOf(c.d) + textOf(next))); next.remove(); setCaret(c.i, c.off); changed();
        }
      }
    });
    ed.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'historyUndo') { e.preventDefault(); doUndo(); return; }
      if (e.inputType === 'historyRedo') { e.preventDefault(); doRedo(); return; }
      if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') { e.preventDefault(); return; } // handled in keydown (phones send these)
      const kind = /^delete/.test(e.inputType) ? 'del' : 'type';
      const now = Date.now();
      if (kind !== lastKind || now - lastAt > 1200) record();
      lastKind = kind; lastAt = now;
    });
    // Phones don't always send Enter as a key: catch the new line here instead.
    ed.addEventListener('beforeinput', (e) => {
      if (e.inputType !== 'insertParagraph' && e.inputType !== 'insertLineBreak') return;
      ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    ed.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text/plain');
      if (!text) return;
      if (!/\n/.test(text)) { document.execCommand('insertText', false, text); return; }
      record();
      const c = caret(); if (!c) return;
      const t0 = textOf(c.d), before = t0.slice(0, c.off), after = t0.slice(c.off);
      const els = Script.parse(text);
      const list = elems();
      list.splice(c.i, 1, ...(before ? [{ t: c.d.dataset.t, text: before }] : []), ...els, ...(after ? [{ t: c.d.dataset.t, text: after }] : []));
      render(list);
      setCaret(c.i + (before ? 1 : 0) + els.length - 1, (els[els.length - 1] || { text: '' }).text.length);
      changed();
    });
    ed.addEventListener('input', () => {
      // Keep the structure clean: one plain line of text per element.
      for (const n of [...ed.childNodes]) {
        if (n.nodeType !== 1 || !n.classList.contains('sp-el')) {
          const c = caret();
          const fresh = block('action', n.textContent || '');
          n.replaceWith(fresh);
          if (c) setCaret(c.i, c.off);
        } else if (n.querySelector('div, p, span')) { const c = caret(); n.textContent = n.textContent; if (c) setCaret(c.i, c.off); }
      }
      if (!ed.children.length) render([]);
      // Typing INT. or EXT. at the start of an action line makes it a scene heading.
      const c = caret();
      if (c && c.d.dataset.t === 'action' && /^(INT|EXT|INT\/EXT|I\/E)\. $/i.test(textOf(c.d).slice(0, c.off)) && c.off <= 9) setType('scene', true);
      changed();
    });

    // ---- Saving, page count, links to the vault ----
    const saver = chapterSaver({ id, ch, stateEl, read: () => ({ body: Script.serialize(elems()) }) });
    currentFlush = () => saver.flush();
    const startWords = DB.words(ch.body);
    let todayBase = 0, dailyGoal = 0;
    goalStatus().then((st) => { todayBase = st.today; dailyGoal = st.goal; counts(); });
    function counts() {
      const els = elems();
      const pg = Script.estimatePages(els);
      pagesEl.textContent = 'About ' + plural(Math.max(1, Math.round(pg)), 'page') + ' · about ' + plural(Math.max(1, Math.round(pg)), 'minute');
      const n = DB.words(els.map((e) => e.text).join(' '));
      const t = Math.max(0, todayBase + n - startWords);
      todayEl.textContent = 'Today ' + fmt(t) + (dailyGoal ? ' / ' + fmt(dailyGoal) : '');
      if (wide) {
        let k = 0;
        sceneList.replaceChildren(...blocks().map((d, i) => (d.dataset.t === 'scene' ? h('button', { class: 'chap-item', onclick: () => setCaret(i, 0) }, h('span', { class: 'num' }, (++k) + '.'), h('span', { class: 'ct' }, textOf(d).toUpperCase() || 'New scene')) : null)).filter(Boolean));
      }
    }
    const paintLinks = debounce(() => {
      if (!self.CSS || !CSS.highlights || !self.Highlight) return;
      const sets = { character: [], place: [], thing: [], note: [] };
      for (const d of blocks()) {
        const n = d.firstChild;
        if (!n || n.nodeType !== 3) continue;
        for (const r of Links.findLinks(matcher, n.data)) {
          const rg = new Range(); rg.setStart(n, r.s); rg.setEnd(n, r.e);
          (sets[r.type] || sets.note).push(rg);
        }
      }
      for (const k in sets) CSS.highlights.set('lk-' + k, new Highlight(...sets[k]));
      wrong = [];
      const c = typed && caret(), marks = [];
      if (speller) for (const d of blocks()) {
        const n = d.firstChild;
        if (!n || n.nodeType !== 3) continue;
        for (const x of speller.find(textOf(d), c && c.d === d && c.collapsed ? c.off : -1)) {
          if (x.e > n.data.length) continue;
          const rg = new Range(); rg.setStart(n, x.s); rg.setEnd(n, x.e); marks.push(rg); wrong.push({ ...x, d });
        }
      }
      CSS.highlights.set('fs-sw', new Highlight(...marks));
    }, 250);
    // Spelling, the same cards and list as in books. The text is the lines joined, one for each element.
    const spellHost = {
      id, book, speller: () => speller, flush: () => saver.flush(),
      keep: () => DB.addSnapshot({ id, book_id: ch.book_id, title: ch.title, body: Script.serialize(elems()) }, 'before-replace'),
      text: () => blocks().map((d) => textOf(d).replace(/\n/g, ' ')).join('\n'),
      set: (text) => { const L = text.split('\n'), B = blocks(); record(); B.forEach((d, i) => { if (L[i] !== textOf(d).replace(/\n/g, ' ')) d.textContent = L[i]; }); changed(); },
      swap: (x, to) => { record(); const t = textOf(x.d); x.d.textContent = t.slice(0, x.s) + to + t.slice(x.e); changed(); setCaret(blocks().indexOf(x.d), x.s + to.length); },
      show: (x) => { let i = 0, at = 0; for (const d of blocks()) { const n = textOf(d).length; if (x.s <= at + n) { d.scrollIntoView({ block: 'center' }); setCaret(i, x.s - at); return; } at += n + 1; i++; } },
      reload: async () => {
        matcher = Links.build(forBook(await DB.listNoteMeta(), book));
        speller = null;
        const on = (await DB.getSetting('spellCheck')) !== false && ownSpell;
        if (mode === 'revise' && on) try { const s = await makeSpeller(book); if (!s.foreign(spellHost.text())) speller = s; } catch (e) { console.error(e); }
        ed.setAttribute('spellcheck', String(mode === 'revise' && !speller));
        if (!stale(token)) paintLinks();
      },
    };
    ed.addEventListener('input', () => { typed = true; });
    for (const k of ['pointerdown', 'blur']) ed.addEventListener(k, () => { if (typed) { typed = false; paintLinks(); } });
    function changed() { saver.changed(); counts(); paintLinks(); updateBar(); urBtns(); }
    const trayLater = debounce(renderTray, 120);
    function updateBar() {
      const c = caret();
      if (c) { if (!lastCaret || lastCaret.i !== c.i) trayMode = null; lastCaret = { i: c.i, off: c.off }; trayLater(); }
      const t = c ? c.d.dataset.t : null;
      for (const k in typeBtns) typeBtns[k].classList.toggle('on', k === t);
    }
    document.addEventListener('selectionchange', updateBar);
    // Tap a linked name: its card.
    ed.addEventListener('click', () => {
      const c = caret();
      if (!c || !c.collapsed) return;
      const bad = wrong.find((x) => x.d === c.d && c.off > x.s && c.off < x.e && textOf(c.d).slice(x.s, x.e) === x.w);
      if (bad) { ed.blur(); spellCard(spellHost, bad); return; }
      const r = Links.findLinks(matcher, textOf(c.d)).find((x) => c.off > x.s && c.off < x.e);
      if (r) { ed.blur(); entryCard(r.id, null, { spot: Links.phrase(textOf(c.d), r.s, r.e), onChange: async () => { matcher = Links.build(forBook(await DB.listNoteMeta(), book)); paintLinks(); } }); }
    });

    // ---- Screen ----
    async function menu() {
      const v = await actionSheet(book.title, [
        { label: 'How screenplay typing works', icon: 'film', value: 'help' },
        { label: 'Page view', sub: 'Standard screenplay pages', icon: 'pages', value: 'pages' },
        { label: 'Add characters and places to the vault', icon: 'vault', value: 'vault' },
        { label: 'Spelling…', sub: 'Go through the misspelled words', icon: 'check', value: 'spell' },
        { label: 'Title page details', icon: 'edit', value: 'details' },
        { label: 'Version history', icon: 'undo', value: 'history' },
        { label: mode === 'draft' ? 'Switch to Revise mode (spell check on)' : 'Switch to Draft mode (no corrections)', icon: 'pencil', value: 'mode' },
        { sep: true }, { label: 'Options', icon: 'setup', value: 'options' }]);
      if (v === 'help') help();
      else if (v === 'spell') spellList(spellHost);
      else if (v === 'pages') { await saver.flush(); nav('#/pages/' + encodeURIComponent(book.id)); }
      else if (v === 'vault') { await saver.flush(); await scriptToVault(book.id); matcher = Links.build(forBook(await DB.listNoteMeta(), book)); paintLinks(); }
      else if (v === 'details') bookDetails(book.id, true);
      else if (v === 'history') { await saver.flush(); nav('#/history/' + encodeURIComponent(id)); }
      else if (v === 'mode') { await saver.flush(); await DB.setSetting('writeMode', mode === 'draft' ? 'revise' : 'draft'); route(); }
      else if (v === 'options') optionsMenu(book.id);
    }
    async function help() {
      const c = caret();
      await openDialog((done) => [h('h2', null, 'Typing a screenplay'),
        h('ul', { class: 'sp-help' },
          h('li', null, h('b', null, 'Each line is one element: '), 'scene heading, action, character, parenthetical, dialogue or transition. Fablesmith lays each one out where it belongs on the page.'),
          h('li', null, h('b', null, 'Enter '), 'starts the next element: after a scene heading comes action; after a character name comes dialogue; after dialogue comes action. Enter on an empty line after dialogue starts a new character.'),
          h('li', null, h('b', null, 'Tab '), '(on a keyboard) or the buttons at the top change the element you are on. In dialogue, Tab makes a parenthetical.'),
          h('li', null, h('b', null, 'Type INT. or EXT. '), 'at the start of a line and it becomes a scene heading.'),
          h('li', null, h('b', null, 'The bar at the bottom '), 'shows the names in this scene (then everyone else). Tap a name and it becomes the next speaker, with the cursor ready for their line. (V.O.), (O.S.) and (CONT\'D) are there too.'),
          h('li', null, h('b', null, 'Camera shots: '), 'the camera button at the bottom, or Shot at the top, lists angles like CLOSE ON, WIDE SHOT, POV and INSERT. Right after a scene heading, the bottom bar offers them on its own.'),
          h('li', null, 'Names in your vault are linked, just like in books. "Add characters and places to the vault" makes entries for everyone who speaks and every place in a scene heading.')),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Got it'))]);
      const last = blocks().length - 1;
      if (c) setCaret(c.i, c.off); else setCaret(last, textOf(blocks()[last]).length);
    }
    setBar({ title: book.title, back: () => goBack(bookHash(book.id)),
      actions: [stateEl, undoBtn, redoBtn, iconBtn('pages', 'Page view', async () => { await saver.flush(); nav('#/pages/' + encodeURIComponent(book.id)); }), iconBtn('more', 'Screenplay tools', menu)] });
    const paper = h('div', { class: 'paper sp-paper' }, ed, h('div', { class: 'page-foot' }, pagesEl, todayEl));
    document.body.append(tray);
    if (wide) {
      view.className = 'write-main desk sp-main';
      view.replaceChildren(h('div', { class: 'desk-grid sp-grid' },
        h('aside', { class: 'side side-left' }, h('div', { class: 'side-head' }, h('a', { class: 'side-book', href: bookHash(book.id), onclick: (e) => { e.preventDefault(); nav(bookHash(book.id)); } }, book.title)),
          h('div', { class: 'side-label' }, 'Scenes'), sceneList),
        h('section', { class: 'desk-center' }, bar, paper)));
    } else {
      view.className = 'write-main sp-main';
      view.replaceChildren(bar, paper);
    }

    // ---- Start ----
    let els = Script.parse(ch.body);
    let startAt = null;
    if (!els.length || (els.length === 1 && /^FADE IN:?$/i.test(els[0].text))) { els = els.concat([{ t: 'scene', text: '' }]); startAt = els.length - 1; }
    render(els.map((e) => ({ t: e.t, text: e.text })));
    urBtns(); counts(); paintLinks(); placeTray(); renderTray();
    if (mode === 'revise' && ownSpell) spellHost.reload();
    if (pendingFind && pendingFind.s != null) {
      let k = 0; els.forEach((e, j) => { if (e.at != null && e.at <= pendingFind.s) k = j; });
      setCaret(k, 0); pendingFind = null;
    } else if (writeReturn && writeReturn.chapterId === id) {
      setCaret(writeReturn.i || 0, writeReturn.off || 0); window.scrollTo(0, writeReturn.scroll || 0);
    } else if (startAt != null) setCaret(startAt, 0);
    writeReturn = null;
    if (!(await DB.getSetting('sp:helped'))) { DB.setSetting('sp:helped', true); setTimeout(help, 400); }
    let snapText = ch.body;
    if (ch.body) DB.addSnapshot(ch, 'auto').catch(() => {});
    const snapTimer = setInterval(() => { const b = Script.serialize(elems()); if (b !== snapText) { snapText = b; DB.addSnapshot({ id, book_id: book.id, title: ch.title, body: b }, 'auto'); } }, 15 * 60e3);
    leave = async () => {
      const c = caret();
      writeReturn = { chapterId: id, i: c ? c.i : 0, off: c ? c.off : 0, scroll: window.scrollY };
      document.removeEventListener('selectionchange', updateBar);
      tray.remove();
      if (window.visualViewport) { visualViewport.removeEventListener('resize', placeTray); visualViewport.removeEventListener('scroll', placeTray); }
      clearInterval(snapTimer);
      currentFlush = null;
      if (self.CSS && CSS.highlights) for (const k of ['character', 'place', 'thing', 'note']) CSS.highlights.delete('lk-' + k);
      await saver.stop();
      const b = Script.serialize(elems());
      if (b !== snapText) DB.addSnapshot({ id, book_id: book.id, title: ch.title, body: b }, 'auto').catch(() => {});
    };
  }

  // ---- Undo and redo ----
  // The browser forgets its own undo history whenever the app changes the text (Format, Describe
  // later, Replace…), so the editor keeps its own: every change, typed or not, can be undone.
  function editHistory(ta, getExtra, setExtra, after) {
    const proto = Object.getOwnPropertyDescriptor(ta instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : ta, 'value');
    const undo = [], redo = [];
    const LIMIT = 300;
    let lastType = '', lastAt = 0, applying = false;
    const state = () => ({ v: proto.get.call(ta), s: ta.selectionStart, e: ta.selectionEnd, x: getExtra() });
    function record(force) {
      redo.length = 0;
      const st = state();
      const top = undo[undo.length - 1];
      if (top && top.v === st.v && top.x === st.x) return;
      undo.push(st);
      if (undo.length > LIMIT) undo.shift();
    }
    // Changes made by the app (toolbar, describe, replace) are always their own step.
    Object.defineProperty(ta, 'value', {
      configurable: true,
      get() { return proto.get.call(ta); },
      set(v) {
        if (!applying && String(v) !== proto.get.call(ta)) { record(true); lastType = ''; }
        proto.set.call(ta, v);
      },
    });
    // Typing: one step per burst of the same kind of typing (a pause, a new line or switching
    // between typing and deleting starts a new step).
    ta.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'historyUndo') { e.preventDefault(); doUndo(); return; }
      if (e.inputType === 'historyRedo') { e.preventDefault(); doRedo(); return; }
      const kind = /^delete/.test(e.inputType) ? 'del' : /LineBreak|Paragraph/.test(e.inputType) ? 'nl' : /^insertText|Composition/.test(e.inputType) ? 'type' : e.inputType;
      const now = Date.now();
      if (kind !== lastType || kind === 'nl' || now - lastAt > 1200 || ta.selectionStart !== ta.selectionEnd) record();
      lastType = kind; lastAt = now;
    });
    ta.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
    });
    function apply(st) {
      applying = true;
      proto.set.call(ta, st.v);
      applying = false;
      if (st.x !== getExtra()) setExtra(st.x);
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(st.s, st.e);
      lastType = '';
      after();
      const r = caretRect(ta, st.e);
      if (r && (r.y < 130 || r.y + r.h > innerHeight - 80)) window.scrollBy(0, r.y - innerHeight / 3);
    }
    function doUndo() {
      if (!undo.length) return false;
      redo.push(state());
      apply(undo.pop());
      return true;
    }
    function doRedo() {
      if (!redo.length) return false;
      undo.push(state());
      apply(redo.pop());
      return true;
    }
    return { undo: doUndo, redo: doRedo, canUndo: () => undo.length > 0, canRedo: () => redo.length > 0, record };
  }

  // ---- Formatting marks in the editor ----
  // The editor keeps one plain font (so links line up); markings are tinted.
  // ---- Spelling (spell.js): knows the vault's names, and the words the writer said are right ----
  const spellUK = async () => { const v = await DB.getSetting('spellUK'); return v == null ? /^en-(GB|AU|NZ|IE|ZA|IN|CA)/i.test(navigator.language || '') : !!v; };
  async function makeSpeller(book) {
    await Spell.load();
    const names = forBook(await DB.listNoteMeta(), book).filter((m) => !m.deleted).flatMap((m) => [m.title, ...(m.aliases || [])]);
    return Spell.create({ names: names.concat(book.title || ''), mine: (await DB.getSetting('spell:words')) || [], uk: await spellUK() });
  }
  async function spellRight(word) {
    const list = (await DB.getSetting('spell:words')) || [];
    if (!list.includes(word)) await DB.setSetting('spell:words', list.concat(word).slice(-5000));
  }
  const wordRe = (w) => new RegExp('(?<![A-Za-z\\u00c0-\\u024f])' + w.replace(/['’]/g, "['’]") + '(?![A-Za-z\\u00c0-\\u024f])', 'g');
  function spliceWords(text, spots, to) {
    let out = '', at = 0;
    for (const x of spots) { out += text.slice(at, x.s) + to; at = x.e; }
    return out + text.slice(at);
  }
  // A marked word was tapped. host: { id, book, speller(), text(), set(text, word, to), show(s, e), reload(), swap(x, to) }
  async function spellCard(host, x) {
    const tips = host.speller().suggest(x.w, 4);
    const v = await actionSheet('“' + x.w + '”', [
      ...tips.map((t) => ({ label: t, sub: t === tips[0] ? 'Change it to this' : null, icon: 'check', value: 'to:' + t })),
      ...(tips.length ? [] : [{ label: 'No close match found', sub: 'Tap the word on the page to fix it by hand', icon: 'pencil', value: 'none' }]),
      { sep: true },
      { label: 'It’s spelled right', sub: 'Never mark it again, in any book', icon: 'check', value: 'right' },
      ...(/^[^a-z]/.test(x.w) ? [{ label: 'It’s a name: add it to the vault', icon: 'vault', value: 'vault' }] : []),
      { label: 'All spelling…', sub: 'Go through the chapter or the whole book', icon: 'list', value: 'all' }]);
    if (!v) return;
    if (v.startsWith('to:')) host.swap(x, v.slice(3));
    else if (v === 'right') { await spellRight(x.w); await host.reload(); toast('“' + x.w + '” won’t be marked again.'); }
    else if (v === 'vault') {
      const type = await pickType(x.w);
      if (!type) return;
      await DB.createNote({ title: x.w, type, body: TYPES[type].template, world: worldOf(host.book) });
      await host.reload(); toast('“' + x.w + '” is in the vault.');
    } else if (v === 'all') spellList(host);
  }
  // Every misspelled word at once: this chapter, or the whole book.
  async function spellList(host) {
    let speller = host.speller();
    if (!speller) { try { speller = await makeSpeller(host.book); } catch (e) { toast('Spelling could not load. Try again when you are online.'); return; } }
    await host.flush();
    let whole = false, drawing = 0;
    const kept = new Set(); // chapters already put in Version history
    const pick = await openDialog((done) => {
      const box = h('div', { class: 'spell-list' }), head = h('p', { class: 'spell-head', role: 'status' }), foot = h('div', { class: 'spell-foot' });
      const scope = h('div', { class: 'seg', role: 'group', 'aria-label': 'Where to look' });
      let lastUndo = null;
      async function draw() {
        const turn = ++drawing;
        scope.replaceChildren(...[[false, 'This chapter'], [true, 'Whole book']].map(([v, l]) => h('button', { class: v === whole ? 'on' : null, 'aria-pressed': String(v === whole), onclick: () => { whole = v; draw(); } }, l)));
        const texts = [{ id: host.id, text: host.text() }];
        if (whole) for (const c of await DB.bookChapters(host.book.id)) if (c.id !== host.id && !c.part) texts.push({ id: c.id, text: c.body || '' });
        if (turn !== drawing) return;
        if (speller.foreign(texts.map((t) => t.text).join('\n'))) {
          head.textContent = 'This doesn’t look like English, so Fablesmith leaves its spelling alone.'; box.replaceChildren(); foot.replaceChildren(); return;
        }
        const words = new Map();
        for (const t of texts) for (const x of speller.find(t.text)) { const g = words.get(x.w) || { w: x.w, n: 0, here: null }; g.n++; if (t.id === host.id && !g.here) g.here = x; words.set(x.w, g); }
        const list = [...words.values()].sort((a, b) => b.n - a.n || a.w.localeCompare(b.w));
        head.textContent = list.length ? plural(list.length, 'word') + ' to look at' + (list.length > 200 ? '. Here are the first 200.' : '.') : 'No spelling mistakes found.';
        box.replaceChildren();
        await drawFoot();
        for (const g of list.slice(0, 200)) {
          if (turn !== drawing || !box.isConnected) return;
          box.append(row(g));
          await new Promise((r) => setTimeout(r, 0)); // finding matches takes a moment for each word
        }
      }
      function row(g) {
        const el = h('div', { class: 'spell-row' });
        const label = '“' + g.w + '”' + (g.n > 1 ? ' × ' + g.n : '');
        el.append(g.here ? h('button', { class: 'spell-word', title: 'Show it on the page', onclick: () => done(g.here) }, label) : h('span', { class: 'spell-word' }, label),
          h('div', { class: 'spell-tips' }, ...speller.suggest(g.w, 3).map((t) => h('button', { class: 'chip', 'aria-label': 'Change ' + g.w + ' to ' + t, onclick: () => change(el, g, t) }, t)),
            h('button', { class: 'text-btn', 'aria-label': g.w + ' is right', onclick: async () => { await spellRight(g.w); speller = await makeSpeller(host.book); el.replaceChildren(h('span', { class: 'spell-done' }, '“' + g.w + '” is right. It won’t be marked again.')); drawFoot(); } }, 'It’s right')));
        return el;
      }
      async function change(el, g, to) {
        if (el.dataset.busy) return;
        el.dataset.busy = '1';
        const back = []; let n = 0;
        const spots = speller.find(host.text()).filter((x) => x.w === g.w);
        if (spots.length) {
          const old = host.text(); n += spots.length;
          if (!kept.has(host.id)) { kept.add(host.id); await host.keep(); }
          const now = spliceWords(old, spots, to);
          host.set(now, g.w, to); back.push(async () => { if (host.text() !== now) return false; host.set(old, to, g.w); return true; });
          await host.flush();
        }
        if (whole) for (const c of await DB.bookChapters(host.book.id)) {
          if (c.id === host.id || c.part) continue;
          const old = c.body || '', at = speller.find(old).filter((x) => x.w === g.w);
          if (!at.length) continue;
          if (!kept.has(c.id)) { kept.add(c.id); await DB.addSnapshot(c, 'before-replace'); }
          const now = spliceWords(old, at, to);
          try { await DB.updateChapter(c.id, { body: now, base: old, noCount: true }); } catch (e) { if (!e.stored) throw e; continue; } // being written in another window: leave it
          await followWords(c.id, g.w, to); n += at.length;
          back.push(async () => { try { await DB.updateChapter(c.id, { body: old, base: now, noCount: true }); } catch (e) { return false; } await followWords(c.id, to, g.w); return true; });
        }
        if (lastUndo) lastUndo.remove();
        const said = h('span', { class: 'spell-done', role: 'status' }, '“' + g.w + '” is now “' + to + '”' + (n > 1 ? ' in ' + n + ' places.' : '.'));
        lastUndo = h('button', { class: 'text-btn', onclick: async () => {
          let all = true; for (const f of back) all = (await f()) && all;
          await host.flush();
          if (all) el.replaceWith(row(g)); else said.textContent = 'Some of it changed since. Version history has the words from before.';
        } }, 'Undo');
        el.replaceChildren(said, lastUndo);
      }
      async function drawFoot() {
        const mine = (await DB.getSetting('spell:words')) || [], uk = await spellUK(), on = (await DB.getSetting('spellCheck')) !== false;
        const again = async () => { speller = await makeSpeller(host.book); draw(); };
        foot.replaceChildren(...[
          mine.length ? h('details', null, h('summary', null, 'Words you said are right (' + mine.length + ')'), h('div', { class: 'chips' }, ...mine.slice().sort((a, b) => a.localeCompare(b)).map((w) => h('button', { class: 'chip', 'aria-label': 'Check ' + w + ' again', onclick: async () => { await DB.setSetting('spell:words', mine.filter((x) => x !== w)); again(); } }, w + '  ✕')))) : null,
          h('button', { class: 'text-btn', onclick: async () => { await DB.setSetting('spellUK', !uk); again(); } }, 'Spelling: ' + (uk ? 'British' : 'American') + ' (tap to change)'),
          h('button', { class: 'text-btn', onclick: async () => { await DB.setSetting('spellCheck', !on); drawFoot(); } }, 'Underline mistakes in Revise mode: ' + (on ? 'On' : 'Off, the browser does it'))].filter(Boolean));
      }
      draw();
      return [h('div', { class: 'spell-box' }, h('h2', null, 'Spelling'), scope, head, box, foot, h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Done')))];
    }, { sheet: true });
    drawing++;
    await host.reload();
    if (pick) host.show(pick);
  }
  // Notes and Describe later passages find their place by their words, so they follow a changed word.
  async function followWords(chapterId, from, to) {
    for (const k of ['desc:', 'notes:']) {
      const recs = await DB.getSetting(k + chapterId);
      if (!Array.isArray(recs) || !recs.length) continue;
      let hit = false;
      for (const r of recs) if (r.text) { const t = r.text.replace(wordRe(from), () => to); if (t !== r.text) { r.text = t; hit = true; } }
      if (hit) await DB.setSetting(k + chapterId, recs);
    }
  }

  // The curly mark for a straight quote just typed at `at` in v, or null to leave it.
  function curlyFor(v, at) {
    const q = v[at];
    if (q !== '"' && q !== "'") return null;
    const ls = v.lastIndexOf('\n', at - 1) + 1, before = v.slice(ls, at).replace(/^(#{1,2} |>< ?|> ?)/, '').replace(/[*_~]+$/, '');
    const c = before.slice(-1);
    let open = !c || /[\s(\[{|“‘]/.test(c);
    // After a dash: closes what is open ("I—"), otherwise opens.
    if (/[—–-]/.test(c)) open = q === '"' ? (before.match(/“/g) || []).length <= (before.match(/”/g) || []).length : /[—–]/.test(c) && !/‘[^’]*$/.test(before);
    // A nested pair closing right after its own opening mark reads as a close: “‘…’”
    if (c === '’' && q === '"') open = false;
    return q === '"' ? (open ? '“' : '”') : open ? '‘' : '’';
  }
  const LIST_PREFIX = /^( *)([•◦▪–➤✓☐☑]|[-*]|\d{1,3}[.)]|[a-zA-Z][.)]) +/;
  const BREAK_LINE = /^\s*(\*\s*\*\s*\*|-{3,})\s*$/;

  function nextPrefix(p) {
    const m = /^( *)(.+?)( +)$/.exec(p);
    let mk = m[2];
    const num = /^(\d{1,3})([.)])$/.exec(mk), let1 = /^([a-zA-Z])([.)])$/.exec(mk);
    if (num) mk = (parseInt(num[1], 10) + 1) + num[2];
    else if (let1) mk = String.fromCharCode(Math.min(let1[1].charCodeAt(0) + 1, /[a-z]/.test(let1[1]) ? 122 : 90)) + let1[2];
    else if (mk === '☑') mk = '☐';
    return m[1] + mk + ' ';
  }

  function formatMarks(t) {
    const out = [];
    let pos = 0;
    for (const line of t.split('\n')) {
      const at = pos;
      pos += line.length + 1;
      if (!line) continue;
      let m;
      if (BREAK_LINE.test(line)) { out.push({ s: at, e: at + line.length, cls: 'fm' }); continue; }
      if ((m = /^#{1,2} /.exec(line)) || (m = /^>< ?/.exec(line)) || (m = /^> ?/.exec(line))) out.push({ s: at, e: at + m[0].length, cls: 'fm' });
      else if ((m = LIST_PREFIX.exec(line))) out.push({ s: at + m[1].length, e: at + m[0].length, cls: 'fm fl' });
      (function inside(from, to, depth) {
        for (const x of Fmt.spans(line.slice(from, to))) {
          out.push({ s: at + from + x.s, e: at + from + x.is, cls: 'fm' }, { s: at + from + x.ie, e: at + from + x.e, cls: 'fm' });
          if (depth < 3) inside(from + x.is, from + x.ie, depth + 1);
        }
      })(0, line.length, 0);
    }
    return out;
  }

  // ---- Cursor pad (four arrows at the bottom right) ----
  async function padOn() {
    const v = await DB.getSetting('cursorPad');
    return v == null ? matchMedia('(pointer: coarse)').matches : !!v;
  }

  // Screen position of character i in the editor, measured on the colored copy behind the text box.
  function caretRect(ta, i) {
    if (ta.rectAt) return ta.rectAt(i);
    const backdrop = ta.parentNode.querySelector('.backdrop');
    const v = ta.value, w = document.createTreeWalker(backdrop, NodeFilter.SHOW_TEXT);
    const r = document.createRange();
    let n, acc = 0;
    const place = (k, len) => {
      w.currentNode = backdrop; acc = 0;
      while ((n = w.nextNode())) {
        if (acc + n.length > k || (len === 0 && acc + n.length >= k)) { r.setStart(n, k - acc); r.setEnd(n, Math.min(n.length, k - acc + len)); return true; }
        acc += n.length;
      }
      return false;
    };
    if (i < v.length && v[i] !== '\n' && place(i, 1)) { const b = r.getClientRects()[0]; if (b) return { x: b.left, y: b.top, h: b.height }; }
    if (i > 0 && v[i - 1] !== '\n' && place(i - 1, 1)) { const b = r.getClientRects()[0]; if (b) return { x: b.right, y: b.top, h: b.height }; }
    if (place(i, 0)) { const b = r.getBoundingClientRect(); return { x: b.left, y: b.top, h: b.height }; }
    return null;
  }

  function cursorPad(ta) {
    let goalX = null, timer = null, delay = null;

    const rectAt = (i) => caretRect(ta, i);

    function move(dir) {
      if (document.activeElement !== ta) ta.focus({ preventScroll: true });
      const v = ta.value;
      let c = dir === 'left' ? ta.selectionStart : ta.selectionEnd;
      if (dir === 'left' || dir === 'right') {
        goalX = null;
        if (ta.selectionStart === ta.selectionEnd) c = dir === 'left' ? Math.max(0, c - 1) : Math.min(v.length, c + 1);
      } else {
        const cur = rectAt(c);
        if (!cur) return;
        const spot = ta.pageSpot || null; // side-to-side pages
        const lh = (parseFloat(getComputedStyle(ta).lineHeight) || cur.h || 20) * (spot ? spot.k() : 1);
        if (goalX == null) goalX = cur.x;
        let targetY = cur.y + (dir === 'up' ? -lh : lh);
        // Side-to-side pages: the next line may be at the top of the next page, so take the first line that differs.
        const inPage = (r) => spot ? spot.x(r) : r.x;
        const goal = spot ? inPage(Object.assign({}, cur, { x: goalX })) : goalX;
        let found = !spot;
        let best = null, bestD = Infinity;
        const step = dir === 'up' ? -1 : 1;
        for (let i = c + step, k = 0; i >= 0 && i <= v.length && k < 4000; i += step, k++) {
          const r = rectAt(i);
          if (!r) continue;
          if (!found) { if (Math.abs(r.y - cur.y) < lh / 2) continue; targetY = r.y; found = true; }
          if (Math.abs(r.y - targetY) < lh / 2) {
            const d = Math.abs(inPage(r) - goal);
            if (d < bestD) { bestD = d; best = i; }
          } else if (spot || (dir === 'up' ? r.y < targetY - lh / 2 : r.y > targetY + lh / 2)) break;
        }
        c = best != null ? best : (dir === 'up' ? 0 : v.length);
      }
      ta.setSelectionRange(c, c);
      const r = rectAt(c);
      if (r) {
        if (r.y < 130) window.scrollBy(0, r.y - 170);
        else if (r.y + r.h > innerHeight - 150) window.scrollBy(0, r.y + r.h - innerHeight + 190);
      }
    }
    function start(dir) { stop(); move(dir); delay = setTimeout(() => { timer = setInterval(() => move(dir), 70); }, 380); }
    function stop() { clearTimeout(delay); clearInterval(timer); delay = timer = null; }

    const btn = (dir, ic, label) => {
      const b = h('button', { class: 'pad-btn pad-' + dir, 'aria-label': label, html: ICON[ic] });
      b.addEventListener('touchstart', (e) => { e.preventDefault(); start(dir); }, { passive: false });
      b.addEventListener('touchend', (e) => { e.preventDefault(); stop(); });
      b.addEventListener('touchcancel', stop);
      b.addEventListener('mousedown', (e) => { e.preventDefault(); start(dir); });
      b.addEventListener('mouseup', stop);
      b.addEventListener('mouseleave', stop);
      return b;
    };
    return h('div', { class: 'cursor-pad', role: 'group', 'aria-label': 'Move cursor' },
      btn('up', 'upc', 'Cursor up'), btn('left', 'left', 'Cursor left'), btn('right', 'right', 'Cursor right'), btn('down', 'downc', 'Cursor down'));
  }

  // ---- Options (tucked away in the ⋯ menus) ----
  const THEMES = { system: 'Match my phone or computer', light: 'Light', dark: 'Dark' };
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('writer-theme', t || 'system'); } catch (e) { /* not saved */ }
  }

  // Paper color: the writing page, Page view, the ebook preview, exported ebooks and (if chosen) PDFs.
  // '' = as before: white pages, and a writing page that follows light or dark.
  const PAPER_COLORS = {
    '': ['Standard', 'White book pages; the writing page follows light or dark'],
    cream: ['Cream', 'Warm and soft, like a paperback', '#f6ecd4', '#1f1a12'],
    tan: ['Tan', 'Darker and warmer than cream', '#e9d8b4', '#1f1a12'],
    gray: ['Soft gray', 'Easy on the eyes, no yellow', '#d9dadc', '#16181b'],
    black: ['Black', 'Light words on a black page', '#0b0a0e', '#f3eee2'],
    white: ['White', 'White everywhere, the writing page too', '#ffffff', '#111111'],
  };
  // Any color of the writer's own (kept as a hex color): the words are black or white, whichever is easier
  // to read on it. "plain": the gold links would be hard to read there, so they use the words' color.
  const lumOf = (hex) => { const v = [1, 3, 5].map((i) => { const x = parseInt(hex.slice(i, i + 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const contrast = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function paperInfo(p) {
    if (/^#[0-9a-f]{6}$/i.test(p || '')) {
      const dark = contrast(p, '#ffffff') > contrast(p, '#000000');
      const links = dark ? ['#b99af0', '#e3c27a', '#ff8a80'] : ['#874a00', '#6b4a08', '#941a14', '#075848'];
      return { k: 'mine', name: 'My own color', bg: p, fg: dark ? '#ffffff' : '#000000', dark, plain: links.some((c) => contrast(p, c) < 4.5) };
    }
    const c = PAPER_COLORS[p];
    return p && c ? { k: p, name: c[0], bg: c[2], fg: c[3], dark: p === 'black', plain: false } : null;
  }
  const getPaper = async () => paperInfo(await DB.getSetting('paperColor')); // null = Standard
  function applyPaper(p) {
    const el = document.documentElement, i = paperInfo(p);
    for (const k of ['paper', 'ink', 'inkPlain']) delete el.dataset[k];
    el.style.removeProperty('--pg'); el.style.removeProperty('--pg-fg');
    if (i) {
      el.dataset.paper = i.k;
      if (i.dark) el.dataset.ink = 'light';
      if (i.plain) el.dataset.inkPlain = '';
      if (i.k === 'mine') { el.style.setProperty('--pg', i.bg); el.style.setProperty('--pg-fg', i.fg); }
    }
    try { if (i) localStorage.setItem('writer-paper', JSON.stringify(i)); else localStorage.removeItem('writer-paper'); } catch (e) { /* not saved */ }
  }
  async function choosePaper() {
    const now = (await DB.getSetting('paperColor')) || '', mine = /^#/.test(now);
    const p = await actionSheet('Paper color', Object.keys(PAPER_COLORS).map((k) => ({ label: PAPER_COLORS[k][0], sub: PAPER_COLORS[k][1], icon: k === now ? 'check' : 'pages', value: k || 'standard' }))
      .concat([{ label: 'Any color…', sub: 'Mix your own', icon: mine ? 'check' : 'setup', value: 'mix' }]));
    if (!p) return;
    const k = p === 'mix' ? await mixPaper(mine ? now : (PAPER_COLORS[now] || [])[2] || '#f6ecd4') : p === 'standard' ? '' : p;
    if (k == null) return;
    await DB.setSetting('paperColor', k); applyPaper(k);
  }
  // Three sliders with a sample page (big, easy to drag, and the same in the phone app and every browser).
  function mixPaper(start) {
    const rgb = [1, 3, 5].map((i) => parseInt(start.slice(i, i + 2), 16) / 255), mx = Math.max(...rgb), mn = Math.min(...rgb), d = mx - mn, l0 = (mx + mn) / 2;
    let hue = !d ? 40 : mx === rgb[0] ? ((rgb[1] - rgb[2]) / d + 6) % 6 * 60 : mx === rgb[1] ? ((rgb[2] - rgb[0]) / d + 2) * 60 : ((rgb[0] - rgb[1]) / d + 4) * 60;
    const v = { h: Math.round(hue), s: Math.round(d ? d / (1 - Math.abs(2 * l0 - 1)) * 100 : 0), l: Math.round(l0 * 100) };
    let hex = start;
    const toHex = () => { const s = v.s / 100, l = v.l / 100, A = s * Math.min(l, 1 - l);
      return '#' + [0, 8, 4].map((n) => { const k = (n + v.h / 30) % 12; return Math.round(255 * (l - A * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }).join(''); };
    return openDialog((done) => {
      const sample = h('div', { class: 'mix-sample' }, 'The rain came down on the old stone bridge.');
      const show = () => { const i = paperInfo(hex); sample.style.background = i.bg; sample.style.color = i.fg; };
      const slider = (key, label, max) => h('label', { class: 'mix-row' }, label, h('input', { type: 'range', min: 0, max, value: v[key], 'aria-label': label, oninput: (e) => { v[key] = +e.target.value; hex = toHex(); show(); } }));
      show();
      return [h('h2', null, 'Mix a paper color'), sample, slider('h', 'Color', 359), slider('s', 'Strength', 100), slider('l', 'Light or dark', 100),
        h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn', onclick: () => done(hex) }, 'Use this color'))];
    });
  }

  async function optionsMenu(bookId) {
    const [theme, pad, marks, book, writeFlip, paper] = await Promise.all([DB.getSetting('theme'), padOn(), DB.getSetting('pageMarkers'), bookId ? DB.getBook(bookId) : null, DB.getSetting('writeFlip'), DB.getSetting('paperColor')]);
    const s = book ? Fmt.settings(book) : null;
    const items = [{ label: 'Appearance', sub: THEMES[theme || 'system'], icon: 'setup', value: 'theme' },
      { label: 'Paper color: ' + (paperInfo(paper) || { name: 'Standard' }).name, sub: 'For writing, Page view and ebooks', icon: 'pages', value: 'paper' }];
    if (self.RichText && RichText.supported()) items.push({ label: 'Writing page: ' + WRITE_PAGES[writePageKind(writeFlip)][0],
      sub: 'Scroll, or type on pages that turn side to side', icon: writeFlip ? 'flip' : 'scroll', value: 'writeflip' });
    if (s) {
      items.push({ label: 'Page view: ' + (s.view === 'flip' ? 'Turn pages side to side' : 'Scroll up and down'),
        sub: 'Switch to ' + (s.view === 'flip' ? 'scrolling up and down like a PDF' : 'turning pages side to side like a book'), icon: s.view === 'flip' ? 'scroll' : 'flip', value: 'view' });
      items.push({ label: 'Page setup', sub: 'Page size, font, spacing, margins', icon: 'setup', value: 'setup' });
    }
    items.push({ label: 'Page markers while writing: ' + (marks === false ? 'Off' : 'On'), sub: 'A line where each page ends', icon: 'pages', value: 'marks' });
    const richOn = (await DB.getSetting('richText')) !== false;
    if (self.RichText && RichText.supported()) items.push({ label: 'Show formatting: ' + (richOn ? 'On' : 'Off'),
      sub: richOn ? 'Bold, italics and headings look finished (turn off to see the ** and # marks)' : 'Turn on to see bold, italics and headings as they will look', icon: 'format', value: 'rich' });
    const curly = (await DB.getSetting('curlyQuotes')) !== false;
    items.push({ label: 'Curly quotes: ' + (curly ? 'On' : 'Off'), sub: 'Straight quotes turn into “ ” and ’ as you type, the way books print them', icon: 'format', value: 'curly' });
    const locked = !!(await DB.getSetting('lock:pin'));
    items.push({ label: 'App lock (PIN): ' + (locked ? 'On' : 'Off'), sub: 'Ask for a PIN when Fablesmith opens', icon: 'lock', value: 'lock' });
    items.push({ label: 'Cursor pad: ' + (pad ? 'On' : 'Off'), sub: 'Arrows at the bottom right for moving the cursor', icon: 'pad', value: 'pad' });
    const v = await actionSheet('Options', items);
    if (v === 'theme') {
      const t = await actionSheet('Appearance', Object.keys(THEMES).map((k) => ({ label: THEMES[k], icon: k === (theme || 'system') ? 'check' : 'setup', value: k })));
      if (!t) return;
      await DB.setSetting('theme', t); applyTheme(t);
    } else if (v === 'paper') {
      await choosePaper();
    } else if (v === 'writeflip') {
      await chooseWritePage();
    } else if (v === 'view') {
      await DB.updateBook(bookId, { format: { view: s.view === 'flip' ? 'scroll' : 'flip' }, quiet: true });
      if (parse().name === 'pages') route();
      else toast('Page view will ' + (s.view === 'flip' ? 'scroll up and down.' : 'turn pages side to side.'));
    } else if (v === 'setup') {
      if (await pageSetup(bookId)) route();
    } else if (v === 'curly') {
      await DB.setSetting('curlyQuotes', !curly); route();
    } else if (v === 'marks') {
      await DB.setSetting('pageMarkers', marks === false); route();
    } else if (v === 'lock') {
      lockSettings();
    } else if (v === 'pad') {
      await DB.setSetting('cursorPad', !pad); route();
    } else if (v === 'rich') {
      if (currentFlush) await currentFlush();
      await DB.setSetting('richText', !richOn); route();
    }
  }

  // How the writing page moves (setting writeFlip: false, true = screen size, 'book' = real pages).
  const WRITE_PAGES = {
    scroll: ['Scroll up and down', 'One long page'],
    screen: ['Side to side, sized to my screen', 'The biggest words. Best with the phone keyboard open'],
    book: ['Side to side, real book pages', 'Your Page setup size and font, with the book\'s own page breaks'],
  };
  const writePageKind = (v) => (v === 'book' ? 'book' : v ? 'screen' : 'scroll');
  async function chooseWritePage() {
    const now = writePageKind(await DB.getSetting('writeFlip'));
    const v = await actionSheet('Writing page', Object.keys(WRITE_PAGES).map((k) => ({ label: WRITE_PAGES[k][0], sub: WRITE_PAGES[k][1], icon: k === now ? 'check' : k === 'scroll' ? 'scroll' : 'flip', value: k })));
    if (!v || v === now) return;
    if (currentFlush) await currentFlush();
    if (v !== 'scroll') await DB.setSetting('richText', true); // side to side needs Show formatting
    await DB.setSetting('writeFlip', v === 'scroll' ? false : v === 'screen' ? true : 'book');
    if (parse().name === 'write') route();
    toast(v === 'scroll' ? 'The writing page now scrolls up and down.' : 'The writing page now turns side to side. Swipe, or use the arrows.');
  }

  // Real book pages: the page size, borders, font and chapter opening, taken from the same engine as
  // Page view (paginator), so the typing page breaks where the finished book does.
  async function bookLook(book, all, id) {
    const at = all.findIndex((c) => c.id === id), measure = h('div', { class: 'pv-measure', 'aria-hidden': 'true' });
    document.body.append(measure);
    const L = paginator(book, measure, { scale: 1, noBack: true, words: all.reduce((n, c) => n + DB.words(c.body), 0) });
    measure.style.setProperty('--pv-font', L.font);
    await L.fontsReady();
    await L.run(L.steps(all.slice(0, at + 1).map((c) => Object.assign({}, c, { body: '' })), at));
    const pg = measure.querySelector('.pv-page'), content = pg.querySelector('.pv-content'), end = h('div'), px = (k) => parseFloat(pg.style[k]) || 0;
    content.append(end);
    const headH = end.offsetTop; end.remove();
    const look = { L, s: L.s, pageW: L.pageW, pageH: L.pageH, top: px('paddingTop'), left: px('paddingLeft'), right: px('paddingRight'), contentH: parseFloat(content.style.height), headH,
      head: content, border: pg.querySelector('.pv-border'), num: pg.querySelector('.pv-num'), size: pg.style.fontSize, line: pg.style.lineHeight };
    measure.remove();
    return look;
  }

  // Lays the writing page out as screen-size pages side to side. It is the same text box, flowed
  // into columns one page wide, so typing, links, undo and the rest work as they do when scrolling.
  // With o.look (from bookLook) the pages are real book pages, shrunk or grown to the width of the screen;
  // a page taller than the screen scrolls up and down inside its box.
  // o: { paper, ta, look, rename, end(dir) } — end is called when turning past the first (-1) or last (1) page.
  let openAtEnd = false; // turning back past page 1 opens the chapter before at its last page
  function sidePages(o) {
    const { paper, ta } = o, GAP = 40;
    const editor = ta.parentNode;
    const K = o.look || null;
    let W = 0, H = 0, page = 0, sig = '', sliding = 0, k = 1, first = 0; // k: how much the page is shrunk or grown
    let sheet = null, sheetPage = null, head = null, num = null;
    if (K) {
      head = h('div', { class: K.head.className + ' bk-head', title: 'Change the chapter title', onclick: () => o.rename() });
      head.append(...K.head.childNodes);
      head.style.cssText = 'top:' + K.top + 'px;width:' + (K.pageW - K.left - K.right) + 'px';
      num = K.num; if (num) num.textContent = '';
      sheetPage = h('div', { class: 'bk-page' + (K.s.indent ? ' bk-indent' : ''), style: 'width:' + K.pageW + 'px;height:' + K.pageH + 'px;font-size:' + K.size + ';line-height:' + K.line });
      sheetPage.style.setProperty('--pv-font', K.L.font);
      sheet = h('div', { class: 'bk-sheet' }, sheetPage);
      ta.replaceWith(sheet);
      sheetPage.append(head, ta, ...[K.border, num].filter(Boolean));
      ta.style.top = K.top + 'px';
      ta.style.setProperty('--head-h', K.headH + 'px');
      const big = K.s.spacing >= 1.5 ? 2 : 3; // lines the first letter is tall, as in Page view
      ta.style.setProperty('--drop', Math.round(K.L.lineH * big * 0.8) + 'px'); ta.style.setProperty('--drop-lh', Math.round(K.L.lineH * big) + 'px');
      ta.style.setProperty('--page-font', K.size);
    }
    // Real pages: blank lines don't show in the finished book, and the first paragraph after a heading
    // isn't indented. Marked with data-bk (the blank line being typed on stays open).
    function tidy() {
      if (!K) return;
      const sel = getSelection(), on = document.activeElement === ta && sel.rangeCount ? sel.focusNode : null;
      let fresh = true, start = true, afterPic = 0, afterHead = false; // afterPic: the space already left above, which a picture's own space joins
      const gap = !K.s.indent && CSS.supports('box-decoration-break', 'clone') ? K.L.fontPx / 2 : 0;
      for (const b of ta.children) {
        const blank = !b.textContent.trim() && !b.querySelector('img') && !(on && b.contains(on)) && ta.children.length > 1;
        const p = b.classList.contains('rb-p') || b.classList.contains('rb-raw');
        const v = blank ? 'blank' : p && fresh ? 'first' : '';
        if ((b.dataset.bk || '') !== v) { if (v) b.dataset.bk = v; else delete b.dataset.bk; }
        // As printed: the big first letter, footnotes as their numbers, pictures at their real size
        const drop = start && b.classList.contains('rb-p') && !blank && (K.s.dropCap || K.s.smallCaps); if (!blank && b.textContent.trim()) start = false;
        flag(b, 'drop', drop && K.s.dropCap); setVar(b, '--sc', drop && K.s.smallCaps ? smallCapsMore(b) + 'px' : '');
        flag(b, 'stick', blank && afterHead); if (!blank) afterHead = b.classList.contains('rb-h1') || b.classList.contains('rb-h2'); // a heading stays with what follows its blank line
        const f = on && b.contains(on) && (on.nodeType === 3 ? on.parentNode : on).closest('.rb-fn, .rb-pic');
        flag(b, 'open', !!f);
        if (b.classList.contains('rb-pic')) { fitPicture(b, afterPic); afterPic = 1e3; } else if (!blank) afterPic = p ? gap : 0;
        if (!blank && b.textContent.trim()) fresh = !p && !b.classList.contains('rb-li') && !b.classList.contains('rb-quote');
      }
      whole();
    }
    const flag = (b, name, on) => { if (on !== (name in b.dataset)) { if (on) b.dataset[name] = ''; else delete b.dataset[name]; } };
    const setVar = (b, name, v) => { if (b.style.getPropertyValue(name) !== v) { if (v) b.style.setProperty(name, v); else b.style.removeProperty(name); } };
    // Small capitals can't be drawn on part of a line here, so the line gets the extra room they take: it then wraps as printed.
    const scSeen = new Map();
    function smallCapsMore(b) {
      const t = document.createTreeWalker(b, NodeFilter.SHOW_TEXT).nextNode(), op = t && Fmt.opening(t.data);
      if (!op || !op.rest) return 0;
      if (!scSeen.has(op.rest)) {
        const box = h('div', { style: 'position:absolute;visibility:hidden;white-space:pre;font-family:' + K.L.font + ';font-size:' + K.size }), one = h('span', null, op.rest), two = h('span', { class: 'pv-sc' }, op.rest);
        box.append(one, h('br'), two); document.body.append(box); scSeen.set(op.rest, two.getBoundingClientRect().width - one.getBoundingClientRect().width); box.remove();
      }
      return Math.round(scSeen.get(op.rest) * 100) / 100;
    }
    const figSeen = new Map();
    let picsVer = 0;
    document.addEventListener('fs-pictures', () => { picsVer++; if (ta.isConnected) later(); });
    function fitPicture(b, afterPic) {
      const line = b.textContent, key = picsVer + line, p = RichText.picOf(line); if (!p) return;
      if (!figSeen.has(key)) figSeen.set(key, K.L.figure(p));
      const g = figSeen.get(key), whole = p.size === 'page' || p.size === 'edge' || p.size === 'spread', C = K.contentH;
      const blankFirst = p.size === 'spread' && W && (first || 1) + pageOf(b.getBoundingClientRect().left) - (b.dataset.pad ? 1 : 0); // a spread starts on a left-hand page
      const v = whole ? p.size : p.size === 'half' ? 'half' : '';
      if ((b.dataset.pic || '') !== v) b.dataset.pic = v;
      flag(b, 'pad', !!blankFirst && blankFirst % 2 === 1);
      setVar(b, '--ph', (whole ? C : g.h) + 'px'); setVar(b, '--pm', whole ? '0px' : g.margin.replace(/^\S+/, (m) => Math.max(0, parseFloat(m) - (g.float === 'none' && v !== 'half' ? afterPic : 0)) + 'px'));
      setVar(b, '--pf', g.float !== 'none' ? g.float : ''); setVar(b, '--pw', g.float !== 'none' ? g.w + 'px' : '');
      setVar(b, '--iw', g.iw + 'px'); setVar(b, '--ih', g.ih + 'px');
      if ((b.dataset.cap || '') !== (p.caption || '')) b.dataset.cap = p.caption || '';
    }
    // Two or three lines can't be split without leaving one alone, but browsers split three as 2 + 1. Keep those whole.
    function linesOf(b, lh) {
      const parts = b.getClientRects();
      if (parts.length < 2) return Math.floor(b.getBoundingClientRect().height / k / lh + 0.05);
      const r = document.createRange(); r.selectNodeContents(b); // cut between pages: count the lines themselves
      let n = 0, x = -1e9, y = -1e9;
      for (const q of r.getClientRects()) { if (!q.width) continue; const mid = q.top + q.height / 2; if (Math.abs(mid - y) > lh * k * 0.5 || q.left < x - W * k) { n++; y = mid; } else if (q.left > x + W * k) { n++; y = mid; } x = q.left; }
      return n;
    }
    function whole() {
      if (!K || !W) return;
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20, most = W; // three lines never hold more letters than this
      const set = [...ta.children].map((b) => [b, b.textContent.length <= most && linesOf(b, lh) <= 3]);
      for (const [b, on] of set) if (on !== ('keep' in b.dataset)) { if (on) b.dataset.keep = ''; else delete b.dataset.keep; }
      // Safari lets a heading end a page anyway: send it over by hand.
      for (const b of ta.querySelectorAll('.rb-h1, .rb-h2')) {
        let n = b.nextElementSibling; while (n && n.dataset.bk === 'blank') n = n.nextElementSibling;
        if (b.dataset.turn != null) delete b.dataset.turn;
        const a = n && b.getClientRects()[0], z = n && n.getClientRects()[0];
        if (a && z && pageOf(a.left) < pageOf(z.left) && n.dataset.pic == null) b.dataset.turn = '';
      }
    }
    const stride = () => W + GAP;
    const total = () => Math.max(1, Math.round((ta.scrollWidth + GAP) / stride()));
    const count = h('span', { class: 'wf-count', 'aria-live': 'polite' });
    const keep = (e) => e.preventDefault(); // the arrows keep the keyboard open
    const arrow = (ic, label, d) => h('button', { class: 'icon-btn', 'aria-label': label, title: label, html: ICON[ic], onmousedown: keep, onpointerdown: keep, onclick: () => turn(page + d) });
    const prev = arrow('left', 'Previous page', -1), next = arrow('right', 'Next page', 1);
    const bar = h('div', { class: 'wf-bar' }, prev, count, next);
    editor.after(bar);
    document.body.classList.add('write-flip');
    if (K) document.body.classList.add('write-book');

    const pageOf = (x) => Math.max(0, Math.floor(((x - ta.getBoundingClientRect().left) / k + ta.scrollLeft + GAP / 2) / stride()));
    function label() {
      const n = total();
      count.textContent = (page + 1) + ' of ' + n;
      prev.disabled = page === 0 && !o.canEnd(-1);
      next.disabled = page >= n - 1 && !o.canEnd(1);
      if (!K) return;
      const real = first + page; // the page's number in the book, once it's known
      ta.style.left = head.style.left = ((real || page + 1) % 2 ? K.left : K.right) + 'px';
      head.hidden = page > 0;
      if (num) num.textContent = first ? String(real) : '';
    }
    function show(p, smooth) {
      page = Math.max(0, Math.min(total() - 1, p));
      clearTimeout(sliding); sliding = 0;
      const left = page * stride();
      if (smooth && Math.abs(ta.scrollLeft - left) > 1) { sliding = setTimeout(() => { sliding = 0; ta.scrollLeft = page * stride(); }, 450); ta.scrollTo({ left, behavior: 'smooth' }); }
      else ta.scrollLeft = left;
      label();
    }
    function turn(p) {
      hold = null;
      if (p < 0) { if (o.canEnd(-1)) o.end(-1); else show(0, true); return; }
      if (p >= total()) { if (o.canEnd(1)) o.end(1); else show(total() - 1, true); return; }
      if (K) editor.scrollTop = 0;
      show(p, true);
    }
    // Turn to the page a screen spot (a cursor or a found word) is on.
    // hold: the words to stay with when the page size changes (the keyboard opens, the phone turns):
    // the last found word, or else the words at the top of the page.
    let hold = null;
    const wordsAt = (x, y) => { const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null; return r && r.startContainer.nodeType === 3 && ta.contains(r.startContainer) ? r : null; };
    const spotOfHold = (r) => { // the letter at (or just before) the held place, as a screen spot
      const n = r && r.startContainer;
      if (!n || !ta.contains(n) || !n.length) return null;
      const q = document.createRange(), i = Math.min(r.startOffset, n.length - 1);
      q.setStart(n, i); q.setEnd(n, i + 1);
      return q.getClientRects()[0] || null;
    };
    const topWords = () => { const b = ta.getBoundingClientRect(), e = editor.getBoundingClientRect(); return wordsAt(b.left + 6, Math.max(b.top, e.top) + 12 * k); };
    const showSpot = (r) => {
      if (!r) return;
      const x0 = r.left != null ? r.left : r.x, y0 = r.top != null ? r.top : r.y, was = ta.scrollLeft;
      show(pageOf(x0));
      hold = wordsAt(x0 - (ta.scrollLeft - was) * k + 2, y0 + (r.height || r.h || 16) / 2);
      if (!K) return;
      const e = editor.getBoundingClientRect(), y = r.top != null ? r.top : r.y, b = y + (r.height || r.h || 0);
      if (y < e.top + 6) editor.scrollTop -= e.top + 6 - y + e.height * 0.25;
      else if (b > e.bottom - 10) editor.scrollTop += b - e.bottom + 10 + Math.min(e.height * 0.25, 120);
    };
    const showCaret = () => { tidy(); fit(); showSpot(caretRect(ta, ta.selectionEnd)); };

    // Pages fill the screen that is left, and get shorter while the phone's keyboard is open.
    function fit() {
      const vh = window.visualViewport ? Math.min(innerHeight, visualViewport.height) : innerHeight;
      document.body.classList.toggle('write-tight', vh < 520);
      const cs = getComputedStyle(ta), lh = parseFloat(cs.lineHeight) || 28;
      const top = editor.getBoundingClientRect().top + window.scrollY;
      const below = paper.getBoundingClientRect().bottom - editor.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(paper).marginBottom) || 0);
      const w = Math.floor(editor.clientWidth);
      if (K) {
        const room = Math.max(90, Math.floor(vh - top - below)), s1 = w + 'x' + room;
        if (s1 === sig || w < 50) return false;
        sig = s1; k = Math.min(1.35, (w - 2) / K.pageW); W = K.pageW - K.left - K.right; H = K.contentH + 1 - (K.s.indent || CSS.supports('box-decoration-break', 'clone') ? 0 : parseFloat(K.size) / 2); // spaced paragraphs: Page view needs room for the space after the last one too
       
        editor.style.height = Math.min(room, Math.ceil(K.pageH * k) + 2) + 'px';
        sheet.style.width = K.pageW * k + 'px'; sheet.style.height = K.pageH * k + 'px'; sheetPage.style.transform = 'scale(' + k + ')';
        ta.style.width = ta.style.columnWidth = W + 'px'; ta.style.height = H + 'px'; ta.style.columnGap = GAP + 'px';
        ta.style.setProperty('--page-h', H + 'px');
        whole();
        return true;
      }
      const hh = Math.max(3, Math.floor((vh - top - below) / lh)) * lh;
      const s = w + 'x' + hh;
      if (s === sig || w < 50) return false;
      sig = s; W = w; H = hh;
      ta.style.width = W + 'px'; ta.style.height = H + 'px'; ta.style.columnWidth = W + 'px'; ta.style.columnGap = GAP + 'px';
      ta.style.setProperty('--page-h', H + 'px');
      return true;
    }
    // After the size changes, stay with the words that were on the page.
    function refit() {
      tidy();
      const typing = document.activeElement === ta, was = W ? page / total() : 0;
      const stay = typing || !W || (page === 0 && !hold) ? null : hold || topWords();
      if (!fit()) { label(); return; }
      if (typing) { showCaret(); return; }
      const spot = spotOfHold(stay);
      if (spot) { showSpot(spot); hold = stay; } else show(Math.round(was * total()));
    }
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(refit); };
    const onSel = () => { if (document.activeElement === ta && !drag) { cancelAnimationFrame(raf); raf = requestAnimationFrame(showCaret); } };
    document.addEventListener('selectionchange', onSel);
    ta.addEventListener('input', onSel);
    window.addEventListener('resize', later);
    if (window.visualViewport) visualViewport.addEventListener('resize', later);
    const mo = new MutationObserver(later);
    mo.observe(view, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // The browser may slide part of a page to reach the cursor: always settle on a whole page.
    ta.addEventListener('scroll', () => { if (!drag && !sliding && Math.abs(ta.scrollLeft - page * stride()) > 1) onSettle(); });
    const onSettle = debounce(() => { if (!drag && !sliding) show(Math.round(ta.scrollLeft / stride())); }, 60);

    // Swipe to turn. A tap still puts the cursor there, and dragging a selection still selects.
    let drag = null;
    paper.addEventListener('touchstart', (e) => {
      drag = null;
      if (e.touches.length !== 1 || ta.selectionStart !== ta.selectionEnd || e.target.closest('input, button')) return;
      const t = e.touches[0];
      drag = { x: t.clientX, y: t.clientY, t: Date.now(), on: false };
    }, { passive: true });
    paper.addEventListener('touchmove', (e) => {
      if (!drag) return;
      const t = e.touches[0], dx = t.clientX - drag.x, dy = t.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dx) < Math.abs(dy) || Date.now() - drag.t > 450) { drag = null; return; } // a long press is selecting words
        drag.on = true;
      }
      e.preventDefault();
      ta.scrollLeft = page * stride() - dx / k;
    }, { passive: false });
    paper.addEventListener('touchend', (e) => {
      const d = drag; drag = null;
      if (!d || !d.on) return;
      e.preventDefault();
      const dx = e.changedTouches[0].clientX - d.x, fast = Math.abs(dx) / Math.max(1, Date.now() - d.t) > 0.4;
      if (dx < -60 || (fast && dx < -20)) turn(page + 1);
      else if (dx > 60 || (fast && dx > 20)) turn(page - 1);
      else show(page, true);
    });
    paper.addEventListener('touchcancel', () => { drag = null; show(page); });
    let wheelAt = 0;
    paper.addEventListener('wheel', (e) => {
      if (e.ctrlKey) return;
      if (K && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) { // a tall page scrolls first, then turns
        const more = e.deltaY > 0 ? editor.scrollTop + editor.clientHeight < editor.scrollHeight - 2 : editor.scrollTop > 0;
        if (more) { wheelAt = Date.now(); return; }
      }
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(d) < 8 || Date.now() - wheelAt < 350) return;
      wheelAt = Date.now();
      const p = page + (d > 0 ? 1 : -1);
      if (p >= 0 && p < total()) turn(p);
    }, { passive: false });
    ta.addEventListener('keydown', (e) => {
      if (e.key !== 'PageDown' && e.key !== 'PageUp') return;
      e.preventDefault(); turn(page + (e.key === 'PageDown' ? 1 : -1));
    });

    ta.turnTo = showSpot;
    ta.pageSpot = { k: () => k, x: (r) => ((r.x - ta.getBoundingClientRect().left) / k + ta.scrollLeft) % stride() }; // for the cursor pad
    ta.pagesKnown = (nums) => { if (nums.length) { const was = first; first = nums[0].n; label(); if (was !== first) later(); } };
    refit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
    if (openAtEnd) { openAtEnd = false; show(total() - 1); }
    return { bar, showCaret, stop() {
      cancelAnimationFrame(raf); mo.disconnect();
      document.removeEventListener('selectionchange', onSel); window.removeEventListener('resize', later);
      if (window.visualViewport) visualViewport.removeEventListener('resize', later);
      document.body.classList.remove('write-flip', 'write-tight', 'write-book');
    } };
  }

  // ---- Page setup ----
  async function pageSetup(bookId) {
    const book = await DB.getBook(bookId);
    const s = Fmt.settings(book);
    const sel = (name, options, value) => h('select', { class: 'field', name },
      ...Object.keys(options).map((k) => h('option', { value: k, selected: String(k) === String(value) }, options[k])));
    const check = (name, label, on) => h('label', { class: 'check' }, h('input', { type: 'checkbox', name, checked: on }), label);
    const pages = {}; for (const k in Fmt.PAGES) pages[k] = Fmt.PAGES[k].label;
    const fonts = {}; for (const k in Fmt.FONTS) fonts[k] = Fmt.FONTS[k].label;
    const sizes = { 10: '10 pt', 11: '11 pt', 12: '12 pt', 13: '13 pt', 14: '14 pt', 16: '16 pt' };
    const margins = { 0.5: '0.5 in', 0.75: '0.75 in', 1: '1 in', 1.25: '1.25 in', 1.5: '1.5 in' };
    const result = await openDialog((done) => {
      const form = h('form', { class: 'setup', onsubmit: (e) => {
        e.preventDefault();
        const f = new FormData(form);
        done({ page: f.get('page'), font: f.get('font'), size: +f.get('size'), spacing: +f.get('spacing'), margin: +f.get('margin'),
          indent: f.has('indent'), border: f.has('border'), bleed: f.has('bleed'), pageNumbers: f.has('pageNumbers'), chapterNewPage: f.has('chapterNewPage'),
          print: f.has('print'), chapterRight: f.has('chapterRight'),
          theme: f.get('theme'), chapterLabel: f.get('chapterLabel'), ornament: f.get('ornament'), dropCap: f.has('dropCap'), smallCaps: f.has('smallCaps') });
      } },
      h('h2', null, 'Page setup'),
      h('label', null, 'Page size'), sel('page', pages, s.page),
      h('label', null, 'Font'), sel('font', fonts, s.font),
      h('div', { class: 'two' },
        h('div', null, h('label', null, 'Size'), sel('size', sizes, s.size)),
        h('div', null, h('label', null, 'Line spacing'), sel('spacing', Fmt.SPACING, s.spacing))),
      h('label', null, 'Margins (border space)'), sel('margin', margins, s.margin),
      check('indent', 'Indent first line of paragraphs', s.indent),
      check('border', 'Draw a border line around the text', s.border),
      check('pageNumbers', 'Page numbers', s.pageNumbers),
      check('chapterNewPage', 'Start each chapter on a new page', s.chapterNewPage),
      check('print', 'Printed book (Amazon KDP and others): wider inside margin for the binding, sized to the page count', s.print),
      check('chapterRight', 'Printed book: start chapters on a right-hand page', s.chapterRight),
      check('bleed', 'Print bleed (picture books): pictures set "to the edges" run 0.125" past the paper edge, as Amazon KDP asks', s.bleed),
      h('h3', { class: 'setup-sub' }, 'Book design'),
      h('label', null, 'Chapter openings'), sel('theme', Fmt.THEMES, s.theme),
      h('div', { class: 'two' },
        h('div', null, h('label', null, 'Above each chapter title'), sel('chapterLabel', Fmt.LABELS, s.chapterLabel)),
        h('div', null, h('label', null, 'Scene breaks'), sel('ornament', Fmt.ORNAMENT_LABELS, s.ornament))),
      check('dropCap', 'Drop cap: a big first letter at the start of each chapter', s.dropCap),
      check('smallCaps', 'Small capitals for the first few words of each chapter', s.smallCaps),
      h('p', { class: 'sub' }, 'The design shows in Page view, PDF, ebook and Word files.'),
      h('p', { class: 'lines' }),
      h('div', { class: 'btns' },
        h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
        h('button', { class: 'btn' }, 'Save')));
      const lines = form.querySelector('.lines');
      const upd = () => {
        const f = new FormData(form);
        lines.textContent = 'About ' + Fmt.linesPerPage({ page: f.get('page'), size: +f.get('size'), spacing: +f.get('spacing'), margin: +f.get('margin') }) + ' lines per page';
      };
      form.addEventListener('change', upd); upd();
      return [form];
    });
    if (!result) return false;
    await DB.updateBook(bookId, { format: result, quiet: true });
    return true;
  }

  // ---- Page layout engine ----
  // Lays a book out on real pages (used by page view, and invisibly by the
  // editor to draw page markers). Every page remembers which chapter and
  // which character its text starts at.
  let savedAuthor = ''; // the author name from Settings, for title pages of books with no author in Book details
  function paginator(book, holder, opts) {
    opts = opts || {};
    const s = opts.settings || Fmt.settings(book);
    const P = opts.page || Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    // Print bleed (Page setup, for picture books): pages are 0.125" bigger at the top, bottom and outside
    // edge, as Amazon KDP asks; the words stay where they were, and edge-to-edge pictures fill the extra.
    const bl = s.bleed && !opts.ebook ? 0.125 * 96 : 0;
    const DPI = 96, pageW = P.w * DPI + bl, pageH = P.h * DPI + 2 * bl, mar = s.margin * DPI;
    const contentH = pageH - 2 * mar - 2 * bl, fontPx = s.size * DPI / 72, lineH = fontPx * 1.15 * s.spacing;
    const scale = opts.scale || 1, flip = !!opts.flip;
    // Printed books: a wider inside margin, on the left of right-hand pages and the right of left-hand pages.
    const print = !!s.print && !opts.ebook;
    let gutter = 0; // set from the book's length when the layout starts
    const pages = [];
    let content = null, pending = null;

    function newPage(isTitle) {
      const n = pages.length + 1, recto = n % 2 === 1;
      const pad = (mar + bl) + 'px ' + (mar + (print && !recto ? gutter : 0) + (recto ? bl : 0)) + 'px ' + (mar + bl) + 'px ' + (mar + (print && recto ? gutter : 0) + (recto ? 0 : bl)) + 'px';
      const wrap = h('div', { class: 'pv-wrap', style: 'width:' + pageW * scale + 'px;height:' + pageH * scale + 'px' });
      const page = h('div', { class: 'pv-page', style: 'width:' + pageW + 'px;height:' + pageH + 'px;padding:' + pad + ';transform:scale(' + scale + ');font-size:' + fontPx + 'px;line-height:' + lineH + 'px' });
      content = h('div', { class: 'pv-content' + (s.indent ? ' indent' : ' blocks'), style: 'height:' + contentH + 'px' });
      page.append(content);
      if (s.border) page.append(h('div', { class: 'pv-border', style: 'inset:' + (mar - 24) + 'px' }));
      if (s.pageNumbers && !isTitle) page.append(h('div', { class: 'pv-num', style: 'bottom:' + (mar / 2 + bl) + 'px' }, String(pages.length + 1)));
      wrap.append(page);
      const item = flip ? h('div', { class: 'pv-slide' }, wrap) : wrap;
      holder.append(item);
      const rec = { item, ch: null, at: 0, n: pages.length + 1 };
      pages.push(rec);
      pending = isTitle ? null : rec;
      return content;
    }
    // A page never ends with a lone heading, or the first line of a paragraph alone, and never starts with a
    // paragraph's last line alone.
    const rowPx = (n) => parseFloat(getComputedStyle(n).lineHeight) || lineH;
    const rows = (n) => Math.max(1, Math.round(n.offsetHeight / rowPx(n)));
    function turnPage() {
      const l = content.lastChild, keep = l && content.childNodes.length > 1 && /^H[34]$/.test(l.nodeName) && !l.classList.contains('pv-chapter') ? l : null;
      newPage();
      if (keep) { content.append(keep); if (pending) { pending.ch = keep.dataset.ch; pending.at = +keep.dataset.at || 0; pending = null; } }
    }
    const fits = () => content.scrollHeight <= contentH + 1;

    // Where plain character `i` of a block sits in the chapter's raw text (markers like ** included).
    function rawAt(b, i) {
      if (b.kind === 'h1ch' || b.kind === 'break') return b.at;
      if (!b.starts) {
        b.starts = [];
        let cur = 0;
        for (const r of b.runs) { const k = b.text.indexOf(r.t, cur); b.starts.push(k < 0 ? cur : k); cur = (k < 0 ? cur : k) + r.t.length; }
      }
      let p = 0;
      for (let k = 0; k < b.runs.length; k++) {
        const len = b.runs[k].t.length;
        if (i < p + len || k === b.runs.length - 1) return b.at + b.starts[k] + Math.max(0, i - p);
        p += len;
      }
      return b.at;
    }
    function place(n, b, from, chId) {
      content.append(n);
      if (pending) { pending.ch = chId; pending.at = rawAt(b, from); pending = null; }
    }

    // One run of words with its bold, italic, underline and strikethrough.
    const styled = (r, t) => ['i', 'u', 's', 'b'].reduce((x, k) => (r[k] ? h(k, null, x) : x), t);
    // Words over a picture: the box's look, and the spot the writer dragged them to.
    const overCls = (b, over) => 'pv-over pv-over-' + over + (b.look ? ' pv-look-' + b.look : '') + (b.spot ? ' pv-spot' : '');
    const spotCss = (b, x) => (b.spot ? 'left:' + (x == null ? b.spot.x : x) + '%;top:' + b.spot.y + '%' : null);
    function el(b, from, to, cont, chId) {
      if (b.kind === 'pic') {
        const p = picCache.get(Fmt.picKey(b));
        const S = Fmt.PIC_SIZES[b.size] || Fmt.PIC_SIZES.large;   // picture-book sizes; Large = as before
        // Words over the picture: the caption's words in a light box on the picture (picture books)
        const over = b.caption && (b.over || (b.size === 'edge' ? 'bottom' : '')) || '';
        const words = over ? h('div', { class: overCls(b, over), style: spotCss(b) }, b.caption) : null;
        if (b.size === 'edge') {   // the whole sheet, margins and bleed too; the picture is cropped to fill it
          if (words && !b.spot) words.style.cssText = 'left:' + (mar + bl) + 'px;right:' + (mar + bl) + 'px;' + (over === 'top' ? 'top:' : 'bottom:') + (mar + bl) + 'px';
          return h('figure', { class: 'pv-pic pv-pic-edge', 'data-ch': chId, 'data-at': b.at, 'data-len': 1 },
            p ? h('img', { src: p.src, alt: b.caption || b.name }) : h('div', { class: 'pv-pic-missing', style: 'height:100%' }, 'Picture not found: "' + b.name + '". Give a vault entry that name and a picture.'), words);
        }
        const beside = b.side && (b.size === 'small' || b.size === 'medium');
        const maxW = (pageW - 2 * mar - gutter - bl) * S.w, maxH = contentH * S.h * (b.size === 'page' && b.caption && !over ? 0.9 : 1);
        const k = p ? Math.min(maxW / p.w, maxH / p.h) : 0;
        if (p && words) return h('figure', { class: 'pv-pic pv-pic-' + (b.size || 'large') + (beside ? ' pv-beside pv-beside-' + b.side : ''), 'data-ch': chId, 'data-at': b.at, 'data-len': 1 },
          h('div', { class: 'pv-picbox' }, h('img', { src: p.src, alt: b.caption || b.name, style: 'width:' + Math.round(p.w * k) + 'px;height:' + Math.round(p.h * k) + 'px' }), words));
        return h('figure', { class: 'pv-pic pv-pic-' + (b.size || 'large') + (beside ? ' pv-beside pv-beside-' + b.side : ''), 'data-ch': chId, 'data-at': b.at, 'data-len': 1 },
          p ? h('img', { src: p.src, alt: b.caption || b.name, style: 'width:' + Math.round(p.w * k) + 'px;height:' + Math.round(p.h * k) + 'px' })
            : h('div', { class: 'pv-pic-missing', style: 'height:' + Math.round(contentH * 0.2) + 'px' }, 'Picture not found: "' + b.name + '". Give a vault entry that name and a picture.'),
          b.caption ? h('figcaption', null, b.caption) : null);
      }
      if (b.kind === 'row') {
        const span = (t) => Fmt.runs(t).map((r) => styled(r, r.t));
        return h('div', { class: 'pv-row' + (b.first ? ' first' : '') + (b.head ? ' head' : ''), style: 'grid-template-columns:repeat(' + b.group.cols + ',minmax(0,1fr))', 'data-ch': chId, 'data-at': b.at, 'data-len': b.len },
          ...Array.from({ length: b.group.cols }, (_, i) => h('div', null, ...span(b.cells[i] || ''))));
      }
      const tag = b.kind === 'h1' ? 'h3' : b.kind === 'h2' ? 'h4' : b.kind === 'quote' ? 'blockquote' : 'p';
      const at = rawAt(b, from);
      const n = h(tag, { class: 'pv-' + b.kind + (cont ? ' cont' : '') + (b.first ? ' first' : '') + (b.note ? ' pv-note' : ''), 'data-ch': chId, 'data-at': at, 'data-len': Math.max(0, rawAt(b, to) - at) || b.text.length });
      if (b.kind === 'item') { n.style.paddingLeft = (b.level + 1) * 0.375 + 'in'; if (!cont) n.append(h('span', { class: 'pv-mark' }, b.mark)); }
      let p = 0;
      for (const r of b.runs) {
        const a = Math.max(from, p), z = Math.min(to, p + r.t.length);
        if (z > a) {
          const t = r.t.slice(a - p, z - p);
          const ph = /\[DESCRIBE/.test(t);
          n.append(ph ? h('span', { class: 'pv-ph' }, styled(r, t)) : styled(r, t));
        }
        p += r.t.length;
      }
      if (b.opening && !cont && from === 0 && (s.dropCap || s.smallCaps)) decorate(n);
      return n;
    }
    // Book design: a drop cap and/or small capitals at the start of a chapter.
    function decorate(n) {
      const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
      const t = w.nextNode();
      const o = t && Fmt.opening(t.data);
      if (!o) return;
      const lines = s.spacing >= 1.5 ? 2 : 3;
      const frag = document.createDocumentFragment();
      if (s.dropCap) frag.append(h('span', { class: 'pv-drop', style: 'font-size:' + Math.round(lineH * lines * 0.8) + 'px;line-height:' + Math.round(lineH * lines) + 'px' }, o.lead + o.letter));
      else frag.append(o.lead + o.letter);
      frag.append(s.smallCaps && o.rest ? h('span', { class: 'pv-sc' }, o.rest) : o.rest, t.data.slice(o.len));
      t.replaceWith(frag);
    }
    // Add a block, moving to a new page or splitting it between pages when it doesn't fit.
    let afterWhole = null;   // the page a whole-page picture is on: what comes next starts a new page
    function add(b, chId) {
      if (afterWhole) { if (afterWhole === content) newPage(); afterWhole = null; }
      if (b.kind === 'pic' && b.size === 'spread') {
        // Two facing pages: the left half on a left-hand (even) page, the right half on the page after.
        // Page 1 is a right-hand page, so a spread that would start on one gets a blank page before it.
        if (content.childNodes.length) newPage();
        if (pages.length % 2 === 1) newPage();
        const p = picCache.get(Fmt.picKey(b));
        const over = b.caption && (b.over || 'bottom') || '';
        const half = (side) => {
          // Dragged words go on whichever of the two pages they were put on.
          const mine = b.spot && (b.spot.x < 50) === (side === 'L');
          const words = b.spot && over ? (mine ? h('div', { class: overCls(b, over), style: spotCss(b, Math.max(18, Math.min(82, (b.spot.x - (side === 'L' ? 0 : 50)) * 2))) }, b.caption) : null)
            : side === 'L' && over ? h('div', { class: overCls(b, over), style: 'left:' + (mar + bl) + 'px;right:' + mar + 'px;' + (over === 'top' ? 'top:' : 'bottom:') + (mar + bl) + 'px' }, b.caption) : null;
          return h('figure', { class: 'pv-pic pv-pic-spread pv-spread-' + side, 'data-ch': chId, 'data-at': b.at, 'data-len': 1 },
            p ? h('div', { class: 'pv-spreadin', style: 'left:' + (side === 'L' ? '0' : '-100%') }, h('img', { src: p.src, alt: b.caption || b.name }))
              : h('div', { class: 'pv-pic-missing', style: 'height:100%' }, 'Picture not found: "' + b.name + '". Give a vault entry that name and a picture.'), words,
            opts.guides ? h('div', { class: 'pv-fold pv-fold-' + side, title: 'The fold: keep faces and words out of here' }) : null);
        };
        const L = half('L');
        place(L, b, 0, chId);
        content.parentNode.classList.add('pv-edgepage'); content.parentNode.prepend(L);
        newPage();
        const R = half('R');
        content.append(R); content.parentNode.classList.add('pv-edgepage'); content.parentNode.prepend(R);
        afterWhole = content; return;
      }
      if (b.kind === 'pic' && (b.size === 'page' || b.size === 'edge')) {
        if (content.childNodes.length) newPage();
        const n = el(b, 0, 1, false, chId);
        place(n, b, 0, chId);
        if (b.size === 'edge') { const pg = content.parentNode; pg.classList.add('pv-edgepage'); pg.prepend(n); }   // on the sheet itself, under the page number
        afterWhole = content; return;
      }
      if (b.kind === 'pic' && b.size === 'half' && content.childNodes.length) newPage();
      const len = b.runs.reduce((n, r) => n + r.t.length, 0);
      let from = 0, cont = false;
      while (true) {
        const n = el(b, from, len, cont, chId);
        content.append(n);
        if (fits()) { n.remove(); place(n, b, from, chId); return; }
        n.remove();
        const splittable = b.kind === 'p' || b.kind === 'item' || b.kind === 'quote' || b.kind === 'center';
        if (!splittable) { if (content.childNodes.length) turnPage(); place(el(b, from, len, cont, chId), b, from, chId); return; }
        const plain = b.runs.map((r) => r.t).join('');
        const cuts = [];
        for (let i = from + 1; i < len; i++) if (plain[i] === ' ') cuts.push(i);
        let lo = 0, hi = cuts.length - 1, ok = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const t = el(b, from, cuts[mid], cont, chId);
          content.append(t);
          const f = fits();
          t.remove();
          if (f) { ok = mid; lo = mid + 1; } else hi = mid - 1;
        }
        if (ok < 0) {
          if (!content.childNodes.length) { place(el(b, from, len, cont, chId), b, from, chId); return; }
          turnPage(); continue;
        }
        if (content.childNodes.length || cont || ok > 0) {
          const measure = (a, z, c) => { const t = el(b, a, z, c, chId); t.style.margin = '0'; t.style.paddingBottom = '0'; content.append(t); const n = rows(t); t.remove(); return n; };
          let here = measure(from, cuts[ok], cont);
          if (measure(cuts[ok] + 1, len, true) < 2 && here > 1) { // one line would be alone on the next page: send another with it
            let a = 0, z = ok - 1, best = -1;
            while (a <= z) { const mid = (a + z) >> 1; if (measure(from, cuts[mid], cont) < here) { best = mid; a = mid + 1; } else z = mid - 1; }
            if (best >= 0) { ok = best; here = measure(from, cuts[ok], cont); }
          }
          if (here < 2 && !cont && content.childNodes.length) { turnPage(); continue; } // its first line would be alone here
        }
        place(el(b, from, cuts[ok], cont, chId), b, from, chId);
        from = cuts[ok] + 1; cont = true;
        newPage();
      }
    }

    // Steps (small functions) that lay out the title page and chapters, run a few at a time.
    function steps(chapters, onlyFrom) {
      const q = [];
      const d = Fmt.details(book);
      if (print) gutter = Fmt.gutterFor(Fmt.estimatePages(s, opts.words != null ? opts.words : chapters.reduce((n, c) => n + DB.words(c.body), 0))) * DPI;
      const article = isArticle(book);
      if (onlyFrom == null && !article) {
        q.push(() => {
          newPage(true);
          const by = d.author || savedAuthor;
          content.append(h('div', { class: 'pv-title' }, h('div', { class: 'pv-title-main' }, book.title), h('div', { class: 'pv-rule' }), d.subtitle ? h('div', { class: 'pv-subtitle' }, d.subtitle) : null, by ? h('div', { class: 'pv-author' }, by) : null));
          // Copyright page (on the back of the title page), then the dedication on a right-hand page.
          const cr = Fmt.copyrightLines(book);
          if (cr.length) { newPage(true); content.append(h('div', { class: 'pv-copyright' }, ...cr.map((l) => h('p', null, l)))); }
          if (d.dedication.trim()) {
            if (print && (pages.length + 1) % 2 === 0) newPage(true);
            newPage(true); content.append(h('div', { class: 'pv-dedication' }, ...d.dedication.split('\n').map((l) => h('p', null, l))));
          }
        });
      }
      const all = opts.noBack ? chapters : chapters.concat(Fmt.backMatter(book));
      const nums = Fmt.chapterNumbers(all);
      all.forEach((c, i) => {
        if (onlyFrom != null && i < onlyFrom) return;
        // A part: its own title page (on a right-hand page in printed books), no page number.
        if (c.part) {
          q.push(() => {
            if (print && (pages.length + 1) % 2 === 0) newPage(true);
            newPage(true);
            content.append(h('div', { class: 'pv-part pvt-' + (s.theme || 'classic'), 'data-ch': c.id, 'data-at': 0 }, c.title || 'Part'));
            content = null;
          });
          return;
        }
        q.push(() => {
          if (s.chapterNewPage || i === 0 || !content) {
            // Printed books can start every chapter on a right-hand (odd) page.
            if (print && s.chapterRight && (pages.length + 1) % 2 === 0) newPage(true);
            newPage();
          }
          else if (content.childNodes.length) content.append(h('div', { class: 'pv-gap' }));
          const hb = { kind: 'h1ch', text: '', at: 0, runs: [{ t: c.title || 'Chapter ' + (i + 1) }] };
          add(hb, c.id);
          const last = content.lastChild;
          if (last) {
            last.className = 'pv-chapter' + (article ? ' pv-headline' : ' pvt-' + (s.theme || 'classic'));
            const lab = article ? '' : Fmt.chapterLabel(s, nums.get(c.id));
            if (lab) last.prepend(h('span', { class: 'pv-chlabel' }, lab));
          }
          // An article: subhead and byline under the headline, then straight into the text.
          if (article && i === 0) {
            if (d.subtitle) content.append(h('div', { class: 'pv-subhead' }, d.subtitle));
            if (d.author) content.append(h('div', { class: 'pv-byline' }, 'By ' + d.author));
          }
        });
        let first = true, opening = !article;
        const fx = Fmt.footnotes(c.body); // footnotes: small raised numbers, the notes at the chapter's end
        for (const b of Fmt.parse(fx.body)) {
          const blk = Object.assign({}, b, { runs: b.kind === 'break' ? [{ t: Fmt.ornament(s) }] : b.kind === 'pic' ? [{ t: ' ' }] : Fmt.runs(b.text), first: b.kind === 'row' ? b.first : first && b.kind === 'p', opening: opening && b.kind === 'p' });
          opening = false;
          first = b.kind !== 'p' && b.kind !== 'item' && b.kind !== 'quote';
          q.push(() => add(blk, c.id));
        }
        if (fx.notes.length) {
          q.push(() => add({ kind: 'h2', text: 'Notes', at: 0, runs: [{ t: 'Notes' }], note: true }, c.id));
          fx.notes.forEach((t, i) => { const runs = [{ t: Fmt.SUP(i + 1) + ' ' }].concat(Fmt.runs(t)); q.push(() => add({ kind: 'p', text: t, at: 0, runs, first: true, note: true }, c.id)); });
        }
      });
      return q;
    }
    async function run(q, isStale, onTick) {
      while (q.length) {
        if (isStale && isStale()) return false;
        const t0 = performance.now();
        while (q.length && performance.now() - t0 < 30) q.shift()();
        if (onTick) onTick();
        await new Promise((r) => setTimeout(r, 0));
      }
      return true;
    }
    async function fontsReady() {
      const F = Fmt.FONTS[s.font] || Fmt.FONTS.times;
      if (document.fonts) { try { await document.fonts.load(fontPx + "px '" + F.css + "'"); await document.fonts.load('bold ' + fontPx + "px '" + F.css + "'"); // italics too: their widths decide where lines and pages end
        await document.fonts.load('italic ' + fontPx + "px '" + F.css + "'"); await document.fonts.load('italic bold ' + fontPx + "px '" + F.css + "'"); } catch (e) { /* fallback font */ } }
    }
    // How much room a picture takes, for the typing pages: the same figure the finished page gets.
    function figure(b) {
      const host = holder.isConnected ? null : holder;
      if (host) document.body.append(host);
      const n = el(b, 0, 1, false, ''); content.append(n);
      const cs = getComputedStyle(n), im = n.querySelector('img'), r = { h: n.offsetHeight, w: n.offsetWidth, margin: cs.marginTop + ' ' + cs.marginRight + ' ' + cs.marginBottom + ' ' + cs.marginLeft, float: cs.cssFloat, iw: im ? im.offsetWidth : 0, ih: im ? im.offsetHeight : 0 };
      n.remove(); if (host) host.remove();
      return r;
    }
    return { s, pages, pageW, pageH, lineH, fontPx, contentH, figure, steps, run, fontsReady, font: "'" + (Fmt.FONTS[s.font] || Fmt.FONTS.times).css + "', serif" };
  }

  // ---- Screenplay pages: US Letter, Courier 12, 1.5" left margin, ~55 lines a page ----
  // Same shape as paginator() so Page view and PDF export can use either.
  function scriptPaginator(book, holder, opts) {
    opts = opts || {};
    const s = Object.assign(Fmt.settings(book), { page: 'letter', font: 'courier', size: 12, spacing: 1, margin: 1, pageNumbers: true });
    const DPI = 96, pageW = 8.5 * DPI, pageH = 11 * DPI;
    const top = DPI, bottom = DPI, left = 1.5 * DPI, right = DPI;
    const contentH = pageH - top - bottom;
    const scale = opts.scale || 1, flip = !!opts.flip;
    const pages = [];
    let content = null, pending = null;
    const d = Fmt.details(book);
    const prod = book.production || {}, rev = prod.rev && prod.base ? prod.rev : null, revMarks = new Set();
    const revColor = rev ? Production.COLORS[rev.n] : null;
    // Locked pages: each one begins where it did when it was locked, and what no longer fits goes on 12A, 12B…
    let locks = null, used = null, label = '';
    function newPage(isTitle, forced) {
      const wrap = h('div', { class: 'pv-wrap', style: 'width:' + pageW * scale + 'px;height:' + pageH * scale + 'px' });
      const page = h('div', { class: 'pv-page spp', style: 'width:' + pageW + 'px;height:' + pageH + 'px;padding:' + top + 'px ' + right + 'px ' + bottom + 'px ' + left + 'px;transform:scale(' + scale + ')' });
      content = h('div', { class: 'pv-content spp-content', style: 'height:' + contentH + 'px' });
      page.append(content);
      // Page numbers top right, from page 2 of the script (the title page has none).
      const num = pages.filter((x) => !x.title).length + 1;
      if (!isTitle) label = forced || (locks ? (label ? Production.nextPage(label, used) : '1') : String(num));
      if (used) used.add(label);
      if (!isTitle && num > 1) page.append(h('div', { class: 'spp-num' }, label + '.'));
      // A revision: pages with changes say which revision they are, and can be coloured like revision paper.
      if (!isTitle && rev) { page.append(h('div', { class: 'spp-revlabel' }, revColor[0].toUpperCase() + ' REVISION \u2013 ' + new Date(rev.date).toLocaleDateString())); if (prod.tint !== false) page.style.setProperty('--revc', revColor[1]); }
      wrap.append(page);
      const item = flip ? h('div', { class: 'pv-slide' }, wrap) : wrap;
      holder.append(item);
      const rec = { item, ch: null, at: 0, n: pages.length + 1, title: !!isTitle, label: isTitle ? '' : label, el: null, off: 0, page };
      pages.push(rec);
      pending = isTitle ? null : rec;
    }
    // Remembers which element (and how many letters into it) a page begins with, for locking the pages.
    const begins = (e, off) => { const r = pages[pages.length - 1]; if (r && !r.title && r.el == null) { r.el = e.i; r.off = off || 0; r.ch = e.ch; } };
    // A locked page begins here.
    function lockedPage(b) {
      const r = pages[pages.length - 1], name = b.labels.length > 1 ? b.labels[0] + '-' + b.labels[b.labels.length - 1] : b.labels[0];
      if (r && !r.title && !content.childNodes.length) { // just turned the page: it is this one
        used.delete(r.label); r.label = label = name; used.add(name);
        const n = r.page.querySelector('.spp-num'); if (n) n.textContent = name + '.'; else if (name !== '1') r.page.append(h('div', { class: 'spp-num' }, name + '.'));
      } else newPage(false, name);
    }
    const fits = () => content.scrollHeight <= contentH + 1;
    const node = (t, text, chId, at, extra) => h('div', { class: 'spp-el spp-' + t + (extra ? ' ' + extra : '') + (revMarks.has(chId + ':' + at) ? ' spp-rev' : ''), 'data-ch': chId || '', 'data-at': at || 0 }, Script.UPPER.has(t) ? text.toUpperCase() : text);
    // Scene numbers in both margins, as on a shooting script.
    const sceneNode = (e, chId) => { const n = node('scene', e.text, chId, e.at); if (e.num) n.append(h('span', { class: 'spp-sn l' }, e.num), h('span', { class: 'spp-sn r' }, e.num)); return n; };
    function place(n, chId, at) { content.append(n); if (pending) { pending.ch = chId; pending.at = at || 0; pending = null; } }
    // Try a group of elements on this page; true if it fit.
    function tryGroup(nodes) {
      nodes.forEach((n) => content.append(n));
      if (fits()) return true;
      nodes.forEach((n) => n.remove());
      return false;
    }
    // Split text at sentence ends so the first part fits with `before` nodes already placed.
    function splitFit(t, text, chId, at, cls) {
      const cuts = [];
      text.replace(/[.!?…]["”’)]*\s+/g, (m, k) => { cuts.push(k + m.length); return m; });
      let best = -1;
      for (let k = 0; k < cuts.length; k++) {
        const n = node(t, text.slice(0, cuts[k]).trim(), chId, at, cls);
        content.append(n);
        const ok = fits();
        n.remove();
        if (ok) best = k; else break;
      }
      return best < 0 ? null : [text.slice(0, cuts[best]).trim(), text.slice(cuts[best]).trim(), cuts[best]];
    }
    function steps(chapters) {
      const q = [];
      if (prod.lock && prod.lock.starts && prod.lock.starts.length && !opts.free) {
        const L = Production.lockedStarts(prod.lock, chapters);
        locks = L.at; used = new Set(prod.lock.starts.map((x) => x.label));
        q.push(() => { label = ''; });
      }
      // Title page: title a third of the way down, "Written by", the writer; contact details bottom left.
      q.push(() => {
        newPage(true);
        content.append(h('div', { class: 'spp-titlepage' }, h('div', { class: 'spp-title' }, book.title.toUpperCase()), h('div', null, 'Written by'), h('div', null, d.author || '')),
          d.contact ? h('div', { class: 'spp-contact' }, ...d.contact.split('\n').map((l) => h('div', null, l))) : null);
        newPage();
      });
      for (const c of chapters) {
        const els = Script.parse(c.body);
        if (rev) Production.changed(els, Script.parse(prod.base[c.id] || '')).forEach((i) => revMarks.add(c.id + ':' + els[i].at));
        els.forEach((e, i) => { e.i = i; e.ch = c.id; e.lock = locks ? locks.get(c.id + ':' + i) || null : null; });
        for (let i = 0; i < els.length; i++) {
          const e = els[i];
          if (e.lock && !e.lock.o) q.push(() => lockedPage(e.lock));
          if (e.t === 'character') {
            // A speech: the name, parentheticals and dialogue stay together; long speeches break with (MORE) / (CONT'D).
            const group = [e];
            while (els[i + 1] && (els[i + 1].t === 'paren' || els[i + 1].t === 'dialogue')) group.push(els[++i]);
            q.push(() => speech(group, c.id));
          } else if (e.t === 'scene') {
            const next = els[i + 1];
            q.push(() => {
              // Keep a scene heading with at least the start of what follows.
              const nodes = [node('scene', e.text, c.id, e.at)];
              if (next && next.t === 'action' && !next.lock) nodes.push(node('action', next.text.split(/(?<=[.!?])\s+/)[0], c.id, next.at));
              const ok = content.childNodes.length ? tryGroup(nodes) : true;
              nodes.forEach((n) => n.remove());
              if (!ok) newPage();
              place(sceneNode(e, c.id), c.id, e.at); begins(e);
            });
          } else {
            const flow = (text, off, cls) => {
              const n = node(e.t, text, c.id, e.at, cls);
              content.append(n);
              if (fits()) { n.remove(); place(n, c.id, e.at); begins(e, off); return; }
              n.remove();
              if (e.t === 'action') {
                const sp = splitFit('action', text, c.id, e.at, cls);
                if (sp) { place(node('action', sp[0], c.id, e.at, cls), c.id, e.at); begins(e, off); newPage(); place(node('action', sp[1], c.id, e.at, 'top'), c.id, e.at); begins(e, off + sp[2]); return; }
              }
              newPage(); place(node(e.t, text, c.id, e.at, cls), c.id, e.at); begins(e, off);
            };
            q.push(() => {
              const o = e.lock && e.lock.o;
              if (!o) { flow(e.text, 0); return; }
              flow(e.text.slice(0, o).trim(), 0); lockedPage(e.lock); flow(e.text.slice(o).trim(), o, 'top'); // the page began inside this one
            });
          }
        }
      }
      return q;
    }
    const contd = (name) => (/\(CONT['’]D\)/i.test(name) ? name : name.replace(/\s*$/, '') + " (CONT'D)");
    function speech(group, chId, going) {
      // A locked page that began inside this speech begins there again: (MORE), then the name and (CONT'D)
      const cut = group.findIndex((x, i) => i > 0 && x.lock);
      if (cut > 0) {
        const x = group[cut], o = x.lock.o || 0, head = group.slice(0, cut), lock = x.lock;
        if (o) head.push(Object.assign({}, x, { text: x.text.slice(0, o).trim(), lock: null }));
        if (head.length > 1) { speech(head, chId, going); const more = node('paren', '(MORE)', chId, x.at, 'more'); content.append(more); if (!fits()) more.remove(); }
        lockedPage(lock);
        speech([Object.assign({}, group[0], { text: contd(group[0].text), lock: null }), Object.assign({}, x, { text: x.text.slice(o).trim(), off: (x.off || 0) + o, lock: null }), ...group.slice(cut + 1)], chId, true);
        return;
      }
      const name = group[0].text, first = going ? group[1] : group[0];
      const nodes = group.map((x, i) => node(x.t, x.text, chId, x.at, going && !i ? 'top' : ''));
      if (tryGroup(nodes)) { if (pending) { pending.ch = chId; pending.at = group[0].at; pending = null; } begins(first, first.off); return; }
      // Break inside the speech: as many lines as fit, then (MORE); next page continues with NAME (CONT'D).
      const placed = [node('character', name, chId, group[0].at)];
      content.append(placed[0]);
      let k = 1, rest = null, off = 0;
      for (; k < group.length; k++) {
        const x = group[k];
        const n = node(x.t, x.text, chId, x.at);
        const more = node('paren', '(MORE)', chId, x.at, 'more');
        content.append(n, more);
        if (fits()) { more.remove(); placed.push(n); continue; }
        n.remove(); more.remove();
        if (x.t === 'dialogue') {
          content.append(more);
          const sp = splitFit('dialogue', x.text, chId, x.at);
          more.remove();
          if (sp) { const a = node('dialogue', sp[0], chId, x.at); content.append(a); placed.push(a); rest = sp[1]; off = (x.off || 0) + sp[2]; k++; }
        }
        break;
      }
      const spokeHere = placed.length > 1;
      if (!spokeHere) { placed.forEach((n) => n.remove()); newPage(); nodes.forEach((n) => content.append(n)); if (pending) { pending.ch = chId; pending.at = group[0].at; pending = null; } begins(first, first.off); return; }
      content.append(node('paren', '(MORE)', chId, group[0].at, 'more'));
      if (pending) { pending.ch = chId; pending.at = group[0].at; pending = null; }
      begins(first, first.off);
      newPage();
      place(node('character', contd(name), chId, group[0].at, 'top'), chId, group[0].at);
      if (rest) begins(group[k - 1], off); else begins(group[k]);
      if (rest) content.append(node('dialogue', rest, chId, group[k - 1].at));
      for (; k < group.length; k++) content.append(node(group[k].t, group[k].text, chId, group[k].at));
    }
    async function run(q, isStale, onTick) {
      while (q.length) {
        if (isStale && isStale()) return false;
        const t0 = performance.now();
        while (q.length && performance.now() - t0 < 30) q.shift()();
        if (onTick) onTick();
        await new Promise((r) => setTimeout(r, 0));
      }
      return true;
    }
    async function fontsReady() { if (document.fonts) { try { await document.fonts.load("16px 'Courier Prime'"); await document.fonts.load("bold 16px 'Courier Prime'"); } catch (e) { /* fallback */ } } }
    return { s, pages, pageW, pageH, steps, run, fontsReady, font: "'Courier Prime', 'Courier New', monospace" };
  }

  // ---- Page view (#/pages/:bookId): the book as finished pages ----
  let pvZoom = 1; // scroll mode: 1 = fit the screen width
  async function showPages(bookId, token, ebook) {
    const [book, chapters, ebookSize] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId), DB.getSetting('ebookSize')]);
    if (stale(token)) return;
    const back = () => goBack(bookHash(bookId));
    if (!book) { setBar({ title: 'Not found', back }); view.replaceChildren(h('div', { class: 'notice' }, 'This book no longer exists.')); return; }
    let s = Fmt.settings(book);
    if (kindOf(book) === 'screenplay') { s = Object.assign({}, s, { page: 'letter' }); ebook = false; }
    let P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    if (ebook) {
      // Ebook preview: pages the size of an e-reader screen, with adjustable text size, like a reading app.
      const size = ebookSize || 12;
      s = Object.assign({}, s, { font: 'garamond', size, spacing: 1.35, margin: 0.3, indent: true, border: false, pageNumbers: true, chapterNewPage: true, view: 'flip' });
      P = { w: Math.min(innerWidth - 24, 560) / 96, h: Math.min(innerHeight - 56 - 64, 860) / 96 };
    }
    const flip = s.view === 'flip';
    const pageW = P.w * 96, pageH = P.h * 96;
    const maxW = Math.min(innerWidth, isWide() ? 1100 : 720) - 24;
    const fit = ebook ? 1 : Math.min(1, maxW / pageW, flip ? (innerHeight - 56 - 64) / pageH : 9);
    const scale = flip ? fit : Math.min(1.5, fit * pvZoom);

    const zoomBtn = flip ? null : h('button', { class: 'text-btn zoom-btn', 'aria-label': 'Zoom', onclick: () => { pvZoom = pvZoom >= 2.2 ? 1 : pvZoom >= 1.6 ? 2.2 : 1.6; route(); } }, pvZoom === 1 ? 'Zoom' : pvZoom + '×');
    const sizeBtn = (label, d) => h('button', { class: 'text-btn', 'aria-label': d < 0 ? 'Smaller text' : 'Bigger text', onclick: async () => {
      await DB.setSetting('ebookSize', Math.max(9, Math.min(22, (ebookSize || 12) + d))); route();
    } }, label);
    setBar(ebook
      ? { title: 'Ebook preview', back, actions: [sizeBtn('A−', -1), sizeBtn('A+', 1), iconBtn('goto', 'Go to page', goToPage), iconBtn('download', 'Export as ebook', () => exportEpub(bookId))] }
      : { title: book.title, back, actions: [zoomBtn, iconBtn('goto', 'Go to page', goToPage), iconBtn('more', 'Options', () => optionsMenu(bookId))] });

    const holder = h('div', { class: 'pv ' + (flip ? 'pv-flip' : 'pv-scroll') });
    // Turning pages: the pages sit side by side on a strip that follows your finger.
    const track = flip ? h('div', { class: 'pv-track' }) : holder;
    if (flip) holder.append(track);
    const counter = h('span', { class: 'pv-count' }, 'Laying out pages…');
    const prevBtn = h('button', { class: 'icon-btn', 'aria-label': 'Previous page', html: ICON.left, onclick: () => showPage(current - 1) });
    const nextBtn = h('button', { class: 'icon-btn', 'aria-label': 'Next page', html: ICON.right, onclick: () => showPage(current + 1) });
    const footer = h('div', { class: 'pv-bar' }, flip ? prevBtn : null, counter, flip ? nextBtn : null);
    view.className = 'pages-main';
    view.replaceChildren(holder, footer);
    savedAuthor = (await DB.getSetting('authorName')) || '';
    if (kindOf(book) !== 'screenplay') await loadPictures(book, await DB.bookChapters(book.id));

    const L = kindOf(book) === 'screenplay' ? scriptPaginator(book, track, { scale, flip }) : paginator(book, track, { scale, flip, guides: true, settings: s, page: P, ebook: !!ebook });
    view.style.setProperty('--pv-font', L.font);
    const pages = L.pages;
    const q = L.steps(chapters);

    let current = 0;
    const total = () => pages.length;
    function setCount() { counter.textContent = 'Page ' + (current + 1) + ' of ' + total() + (q.length ? '…' : ''); }
    function showPage(i, smooth) {
      if (!pages.length) return;
      current = Math.max(0, Math.min(total() - 1, i));
      if (flip) moveTrack(0, smooth !== false);
      else window.scrollTo({ top: pages[current].item.getBoundingClientRect().top + window.scrollY - 70, behavior: smooth === false ? 'auto' : 'smooth' });
      setCount();
    }
    async function goToPage() {
      const v = await askText({ title: 'Go to page', placeholder: '1 – ' + total(), ok: 'Go' });
      const n = parseInt(v, 10);
      if (n) showPage(n - 1);
    }
    function moveTrack(dx, animate) {
      track.style.transition = animate ? 'transform .28s ease-out' : 'none';
      track.style.transform = 'translate3d(' + (-current * holder.clientWidth + dx) + 'px,0,0)';
    }
    // Swipe (finger) or drag (mouse) to turn pages. A short tap still opens that spot for editing.
    let drag = null, dragged = false;
    if (flip) {
      // Fingers: touch events, so the phone can't take the swipe over for scrolling.
      holder.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { drag = null; return; }
        const t = e.touches[0];
        drag = { x: t.clientX, y: t.clientY, t: Date.now(), id: 'touch', on: false };
        dragged = false;
      }, { passive: true });
      holder.addEventListener('touchmove', (e) => {
        if (!drag || drag.id !== 'touch') return;
        const t = e.touches[0], dx = t.clientX - drag.x, dy = t.clientY - drag.y;
        if (!drag.on) {
          if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
          drag.on = true; dragged = true;
        }
        e.preventDefault();
        const edge = (current === 0 && dx > 0) || (current === total() - 1 && dx < 0);
        moveTrack(edge ? dx / 3 : dx, false);
      }, { passive: false });
      holder.addEventListener('touchend', (e) => {
        if (!drag || drag.id !== 'touch') return;
        const t = e.changedTouches[0];
        finish(t.clientX - drag.x);
      });
      holder.addEventListener('touchcancel', () => { if (drag && drag.id === 'touch') { drag = null; moveTrack(0, true); } });
      // Mouse: drag the page.
      holder.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button > 0) return;
        drag = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, on: false };
        dragged = false;
      });
      holder.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.on) {
          if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
          drag.on = true; dragged = true;
          try { holder.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
        }
        const edge = (current === 0 && dx > 0) || (current === total() - 1 && dx < 0);
        moveTrack(edge ? dx / 3 : dx, false);
      });
      function finish(dx) {
        const fast = Math.abs(dx) / Math.max(1, Date.now() - drag.t) > 0.4;
        if (drag.on) {
          if (dx < -60 || (fast && dx < -20)) showPage(current + 1);
          else if (dx > 60 || (fast && dx > 20)) showPage(current - 1);
          else moveTrack(0, true);
        }
        drag = null;
      }
      const end = (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        finish(e.clientX - drag.x);
      };
      holder.addEventListener('pointerup', end);
      holder.addEventListener('pointercancel', (e) => { if (drag) { drag = null; moveTrack(0, true); } });
    }
    const onResizeFlip = () => { if (flip) moveTrack(0, false); };
    window.addEventListener('resize', onResizeFlip);
    const onScroll = () => {
      if (flip || !pages.length) return;
      const stride = flip ? holder.clientWidth : pages[0].item.offsetHeight + 16;
      const pos = flip ? holder.scrollLeft : window.scrollY - (pages[0].item.getBoundingClientRect().top + window.scrollY) + innerHeight / 3;
      current = Math.max(0, Math.min(total() - 1, Math.round(flip ? pos / stride : Math.floor(pos / stride))));
      setCount();
    };
    if (!flip) window.addEventListener('scroll', onScroll, { passive: true });
    const onKey = (e) => { if (e.key === 'ArrowRight' || e.key === 'PageDown') { showPage(current + 1); e.preventDefault(); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { showPage(current - 1); e.preventDefault(); } };
    if (flip) document.addEventListener('keydown', onKey);

    holder.addEventListener('click', (e) => {
      if (dragged) { dragged = false; return; }
      const p = e.target.closest('[data-ch]');
      if (!p) return;
      if (!p.dataset.ch) { toast('This is from the book details. Change it in Book details and front matter.'); return; }
      const at = +p.dataset.at;
      pendingFind = { s: at, e: at + (+p.dataset.len || 0) };
      nav(writeHash(p.dataset.ch));
    });

    leave = () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResizeFlip); document.removeEventListener('keydown', onKey); view.style.removeProperty('--pv-font'); };

    await L.fontsReady();
    const startCh = pagesFrom; pagesFrom = null;
    let jumped = false;
    await L.run(q, () => stale(token), () => {
      setCount();
      if (startCh && !jumped) {
        const i = pages.findIndex((pg) => pg.ch === startCh);
        if (i >= 0) { jumped = true; showPage(i, false); }
      }
    });
    if (!stale(token)) setCount();
  }

  // ---- Page markers in the editor ----
  // Lays out the book invisibly (same engine as page view) and draws a line
  // where each page of this chapter begins.
  function pageMarkers(book, chapters, chapterId, ta, layer, label) {
    const idx = chapters.findIndex((c) => c.id === chapterId);
    let gen = 0, prefix = null; // prefix: pages before this chapter (when chapters start on new pages)
    const measure = h('div', { class: 'pv-measure', 'aria-hidden': 'true' });
    document.body.append(measure);

    async function update() {
      const my = ++gen;
      const chs = chapters.map((c) => c.id === chapterId ? Object.assign({}, c, { body: ta.value }) : c);
      measure.replaceChildren();
      const L = paginator(book, measure, { scale: 1, noBack: true, words: chs.reduce((n, c) => n + DB.words(c.body), 0) });
      measure.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      // Earlier chapters can't change while this one is open, so after the first
      // pass only this chapter is laid out again and numbered after them.
      const full = !(L.s.chapterNewPage && prefix != null);
      const q = full ? L.steps(chs.slice(0, idx + 1)) : L.steps(chs, idx);
      const ok = await L.run(q, () => my !== gen);
      if (!ok || my !== gen) return;
      const mine = L.pages.filter((pg) => pg.ch === chapterId);
      if (full && L.s.chapterNewPage && mine.length) prefix = mine[0].n - 1;
      const nums = mine.map((pg) => ({ at: pg.at, n: full ? pg.n : prefix + pg.n }));
      measure.replaceChildren();
      draw(nums);
    }

    function draw(nums) {
      if (ta.pagesKnown) ta.pagesKnown(nums); // real book pages while typing: their numbers
      const box = layer.getBoundingClientRect();
      layer.replaceChildren();
      for (const { at, n } of nums) {
        const r = caretRect(ta, at);
        if (!r) continue;
        const y = at === 0 ? -6 : r.y - box.top - 3;
        layer.append(h('div', { class: 'page-mark' + (at === 0 ? ' first' : ''), style: 'top:' + y + 'px' }, h('span', null, 'Page ' + n)));
      }
      label.textContent = nums.length ? (nums.length === 1 ? 'Page ' + nums[0].n : 'Pages ' + nums[0].n + '–' + nums[nums.length - 1].n) : '';
    }
    const later = debounce(update, 1200);
    return { update, later, stop() { gen++; measure.remove(); } };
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

  // ---- Vault list (a full screen on phones, the right-hand panel on computers) ----
  const vaultUi = { filter: 'all', q: '' };
  function entryRow(m, open) {
    const href = '#/entry/' + encodeURIComponent(m.id);
    return h('a', { class: 'row', href, onclick: (e) => { e.preventDefault(); open ? open(m.id) : nav(href); } },
      h('span', { class: 'type-ic' }, icon(typeOf(m.type).icon)),
      h('div', { class: 'text' },
        h('div', { class: 't' }, m.title, h('span', { class: 'typetag' }, typeOf(m.type).label), m.world ? h('span', { class: 'typetag world-tag' }, m.world) : null),
        h('div', { class: 'p' }, (m.preview != null ? m.preview : String(m.body || '').replace(/\s+/g, ' ').slice(0, 140)) || (m.aliases.length ? 'Also called ' + m.aliases.join(', ') : 'No details yet'))));
  }

  // Builds the searchable, filterable entry list into `root`. open(id) opens an entry.
  async function vaultList(root, { open, panel, book }) {
    const all = await DB.listNoteMeta();
    const metas = book ? forBook(all, book) : all;
    // Worlds: separate vaults for separate stories (chips only on the full vault page).
    const worlds = book ? [] : await worldNames();
    if (vaultUi.world == null || (vaultUi.world !== '*' && vaultUi.world !== '' && !worlds.includes(vaultUi.world))) vaultUi.world = '*';
    const wdefs = [['*', 'All worlds'], ['', 'Shared']].concat(worlds.map((w) => [w, w]));
    const wchips = worlds.length ? wdefs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(vaultUi.world === k), title: k === '' ? 'Entries every book can use' : k === '*' ? 'Every entry' : 'Entries in ' + k,
      onclick: () => { vaultUi.world = k; wchips.forEach((c, i) => c.setAttribute('aria-pressed', String(wdefs[i][0] === k))); render(); },
    }, k && k !== '*' ? h('span', null, icon('map'), ' ', label) : label)) : [];
    const input = h('input', { type: 'search', placeholder: 'Find an entry', value: vaultUi.q, enterkeyhint: 'search', 'aria-label': 'Find an entry' });
    const defs = [['all', 'All']].concat(Object.keys(TYPES).map((k) => [k, TYPES[k].plural]));
    const chips = defs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(vaultUi.filter === k),
      onclick: () => { vaultUi.filter = k; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(defs[i][0] === k))); render(); },
    }, label));
    const listEl = h('div');
    const newBtn = panel ? h('button', { class: 'btn secondary panel-new', onclick: newEntry }, icon('plus'), 'New entry')
      : h('button', { class: 'btn fab', onclick: newEntry }, icon('plus'), 'New entry');
    root.replaceChildren(...[
      h('div', { class: 'tools' }, h('label', { class: 'search' }, icon('search'), input), h('div', { class: 'chips' }, ...chips),
        wchips.length ? h('div', { class: 'chips world-chips', 'aria-label': 'Worlds' }, ...wchips) : null),
      panel ? newBtn : null, listEl, panel ? null : newBtn].filter(Boolean));

    function render() {
      const q = vaultUi.q.trim().toLowerCase();
      const wsel = book ? '*' : vaultUi.world;
      const rows = metas.filter((m) => (vaultUi.filter === 'all' || (m.type || 'note') === vaultUi.filter) &&
        (wsel === '*' || (m.world || '') === wsel) &&
        (!q || m.title.toLowerCase().includes(q) || m.aliases.some((a) => a.toLowerCase().includes(q)) || m.preview.toLowerCase().includes(q)));
      if (!metas.length) {
        listEl.replaceChildren(h('div', { class: 'empty small' }, icon('vault'), h('h2', null, 'Your vault is empty'),
          h('p', null, 'Put the cursor on a name and use Create link. It becomes an entry here, and every mention of it links back.')));
      } else if (!rows.length) {
        listEl.replaceChildren(h('div', { class: 'empty small' }, h('h2', null, 'No matching entries')));
      } else {
        listEl.replaceChildren(h('div', { class: 'list' }, ...rows.map((m) => entryRow(m, open))));
      }
    }
    async function newEntry() {
      const name = await askText({ title: 'New entry', placeholder: 'Name', ok: 'Next' });
      if (!name) return;
      const type = await pickType(name);
      if (!type) return;
      const n = await DB.createNote({ title: name, type, body: TYPES[type].template, world: book ? worldOf(book) : (vaultUi.world !== '*' ? vaultUi.world : '') });
      focusEntry = n.id;
      open ? open(n.id) : nav('#/entry/' + encodeURIComponent(n.id));
    }
    input.addEventListener('input', debounce(() => { vaultUi.q = input.value; render(); }, 150));
    render();
  }

  // ---- Book details and front matter: author, copyright, dedication, cover… ----
  async function bookDetails(bookId, script) {
    const book = await DB.getBook(bookId);
    const d = Fmt.details(book);
    const saved = await DB.getSetting('authorName');
    let cover = d.cover || '';
    const article = isArticle(book);
    const worldList = article ? [] : await worldNames();
    const res = await openDialog((done) => {
      const f = (name, label, value, ph, rows) => [h('label', { class: 'lbl' }, label), rows
        ? Object.assign(h('textarea', { class: 'field', name, rows, placeholder: ph || '' }), { value: value || '' })
        : h('input', { class: 'field', name, value: value || '', placeholder: ph || '' })];
      const coverBox = h('div', { class: 'cover-box' });
      const drawCover = () => coverBox.replaceChildren(cover ? h('img', { class: 'cover-img', src: cover, alt: 'Cover' }) : h('span', { class: 'sub' }, 'No cover yet.'),
        h('div', { class: 'pic-btns' }, h('button', { type: 'button', class: 'text-btn', onclick: pickCover }, cover ? 'Change cover' : 'Add a cover picture'),
          cover ? h('button', { type: 'button', class: 'text-btn', onclick: () => { cover = ''; drawCover(); } }, 'Remove') : null));
      async function pickCover() {
        const file = await pickFile('image/*');
        if (!file) return;
        try { cover = await resizeImage(file, 2560); drawCover(); } catch (e) { toast(e.message); }
      }
      drawCover();
      const form = h('form', { class: 'details-form', onsubmit: (e) => { e.preventDefault(); const x = Object.fromEntries(new FormData(form)); x.cover = cover; done(x); } },
        h('div', { class: 'dlg-head' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Back', onclick: () => done(null) }, backIcon()),
          h('h2', null, script ? 'Title page' : article ? 'Article details' : 'Book details')),
        ...(article ? [
          h('p', { class: 'sub' }, 'These go on the first page of the copy you send to editors. Leave anything blank to skip it.'),
          ...f('author', 'Byline (your name or pen name)', d.author || saved, 'Your name'),
          ...f('subtitle', 'Subhead (a short line under the headline; optional)', d.subtitle, 'e.g. What I learned walking the Camino'),
          ...f('contact', 'Your contact details (top left of the first page)', d.contact, 'Name\nStreet address\nCity, State ZIP\nemail@example.com · phone', 4),
          ...f('rights', 'Rights offered (optional, under the word count)', d.rights, 'e.g. First North American Serial Rights'),
          h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn' }, 'Save'))] : [
        h('p', { class: 'sub' }, script ? 'The title page says "Written by" your name, with your contact details in the corner, the way producers expect.' : 'These make the title page, copyright page, dedication and back pages in Page view, PDF, Word and ebook exports. Leave anything blank to skip it.'),
        ...(script ? [] : f('subtitle', 'Subtitle (a line under the title; most books leave this blank)', d.subtitle, 'e.g. A Novel')),
        ...f('author', script ? 'Written by' : 'Author name (or pen name)', d.author || saved, 'Your name'),
        // World and series: which vault this story uses, and where it sits in a series.
        h('label', { class: 'lbl', for: 'bd-world' }, 'World (its own vault of characters and places)'),
        h('input', { class: 'field', name: 'world', id: 'bd-world', value: book.world || '', list: 'bd-worlds', autocomplete: 'off', placeholder: 'None: links to every vault entry' }),
        h('datalist', { id: 'bd-worlds' }, ...worldList.map((w) => h('option', { value: w }))),
        h('p', { class: 'sub' }, 'Give books set in the same world the same name. They then link only to that world\'s entries and Shared ones, so a name in one story never lights up in another.'),
        ...(script ? [] : [
          h('label', { class: 'lbl', for: 'bd-series' }, 'Series (optional)'),
          h('div', { class: 'row-2' },
            h('input', { class: 'field', name: 'seriesName', id: 'bd-series', value: (book.series && book.series.name) || '', placeholder: 'Series name', autocomplete: 'off' }),
            h('input', { class: 'field', name: 'seriesNum', type: 'number', min: '1', max: '999', value: (book.series && book.series.num) || '', placeholder: 'Book #', 'aria-label': 'Book number in the series' }))]),
        ...(script ? f('contact', 'Contact details (bottom of the title page)', d.contact, 'Name\nemail@example.com · phone\nAgent or manager', 4) : []),
        ...(script ? [] : [
        ...f('copyright', 'Copyright line', d.copyright, 'Copyright © ' + new Date().getFullYear() + ' Your Name. All rights reserved.', 2),
        ...f('isbn', 'ISBN (if you have one)', d.isbn),
        ...f('dedication', 'Dedication', d.dedication, 'For…', 2),
        ...f('ack', 'Acknowledgments (at the back)', d.ack, '', 3),
        ...f('about', 'About the author (at the back)', d.about, '', 3),
        ...f('contact', 'Your contact details (for the manuscript you send to agents)', d.contact, 'Name\nStreet address\nCity, State ZIP\nemail@example.com · phone', 4),
        h('label', { class: 'lbl' }, 'Cover (for the ebook)'), coverBox,
        h('p', { class: 'sub' }, 'Ebook stores like a cover 1600 × 2560 pixels or bigger.')]),
        h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn' }, 'Save'))]));
      return [form];
    });
    if (!res) return false;
    const { world, seriesName, seriesNum, ...det } = res;
    const extra = {};
    if (world !== undefined) extra.world = world;
    if (seriesName !== undefined) extra.series = { name: seriesName, num: seriesNum };
    await DB.updateBook(bookId, Object.assign({ details: det }, extra));
    if (res.author) await DB.setSetting('authorName', res.author);
    toast(article ? 'Article details saved.' : 'Book details saved.');
    return true;
  }

  // ---- Goals: words per day, streaks, book deadlines ----
  async function goalStatus() {
    const [days, goal] = await Promise.all([DB.wordsByDay(), DB.getSetting('goal:daily')]);
    const g = +goal || 0;
    const today = DB.dayKey();
    const met = (w) => (g ? w >= g : w > 0);
    // Streak: days in a row that met the goal (today counts once it's met; otherwise it starts yesterday).
    let streak = 0;
    const d = new Date();
    if (!met(days.get(today) || 0)) d.setDate(d.getDate() - 1);
    for (;;) { if (met(days.get(DB.dayKey(d)) || 0)) { streak++; d.setDate(d.getDate() - 1); } else break; }
    let best = 0, run = 0, prev = null;
    for (const k of [...days.keys()].sort()) {
      if (!met(days.get(k))) { run = 0; prev = k; continue; }
      const p = new Date(k + 'T12:00'); p.setDate(p.getDate() - 1);
      run = prev === DB.dayKey(p) && run ? run + 1 : 1;
      best = Math.max(best, run); prev = k;
    }
    return { days, goal: g, today: days.get(today) || 0, streak, best: Math.max(best, streak) };
  }
  function todayCard(st) {
    const pct = st.goal ? Math.min(100, Math.round((st.today / st.goal) * 100)) : 0;
    return h('button', { class: 'today-card', onclick: () => nav('#/goals') },
      h('div', { class: 'today-top' },
        h('span', null, h('b', null, fmt(st.today)), st.goal ? ' / ' + fmt(st.goal) : '', ' words today'),
        st.streak ? h('span', { class: 'streak' }, plural(st.streak, 'day') + ' in a row') : h('span', { class: 'sub' }, st.goal ? '' : 'Set a daily goal')),
      st.goal ? h('div', { class: 'progress' }, h('i', { style: 'width:' + pct + '%' })) : null);
  }
  const GOAL_PRESETS = [[250, 'A page a day'], [500, 'Steady'], [1000, 'Serious'], [1667, 'NaNoWriMo pace (50,000 in a month)'], [2000, 'Full speed']];
  async function setDailyGoal() {
    const cur = +(await DB.getSetting('goal:daily')) || 0;
    const v = await actionSheet('Daily word goal', GOAL_PRESETS.map(([n, l]) => ({ label: fmt(n) + ' words', sub: l, icon: n === cur ? 'check' : 'target', value: String(n) }))
      .concat([{ label: 'Another number…', icon: 'edit', value: 'other' }, { label: 'No daily goal', icon: cur ? 'trash' : 'check', value: '0' }]));
    if (v == null) return false;
    let n = +v;
    if (v === 'other') {
      const t = await askText({ title: 'Words a day', value: cur ? String(cur) : '', placeholder: 'For example 750', ok: 'Set goal' });
      if (!t) return false;
      n = Math.max(0, Math.round(+t.replace(/[^\d]/g, '')));
    }
    await DB.setSetting('goal:daily', n);
    return true;
  }
  // Book goal: total words and (optionally) a finish date.
  async function setBookGoal(bookId) {
    const book = await DB.getBook(bookId);
    const g = book.goal || {};
    const res = await openDialog((done) => {
      const words = h('input', { class: 'field', type: 'number', min: '1000', step: '1000', value: g.words || '', placeholder: 'For example 80000' });
      const date = h('input', { class: 'field', type: 'date', value: g.deadline || '' });
      return [h('h2', null, 'Goal for "' + book.title + '"'),
        h('label', { class: 'lbl' }, 'How many words in the finished book?'), words,
        h('div', { class: 'chips' }, ...[[50000, 'Novella / NaNo'], [80000, 'Novel'], [100000, 'Long novel']].map(([n, l]) => h('button', { type: 'button', class: 'chip', onclick: () => { words.value = n; } }, fmt(n) + ' · ' + l))),
        h('label', { class: 'lbl' }, 'Finish by (optional)'), date,
        h('div', { class: 'btns' },
          g.words ? h('button', { class: 'btn secondary', onclick: () => done({ clear: true }) }, 'Remove goal') : null,
          h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
          h('button', { class: 'btn', onclick: () => { const n = Math.round(+words.value); if (n > 0) done({ words: n, deadline: date.value || '' }); else words.focus(); } }, 'Save'))];
    });
    if (!res) return false;
    await DB.updateBook(bookId, { goal: res.clear ? null : { words: res.words, deadline: res.deadline } });
    return true;
  }
  function bookGoalLine(book, words) {
    const g = book.goal;
    if (!g || !g.words) return null;
    const left = Math.max(0, g.words - words);
    const pct = Math.min(100, Math.round((words / g.words) * 100));
    let plan = left ? fmt(left) + ' words to go' : 'Goal reached!';
    if (left && g.deadline) {
      const end = new Date(g.deadline + 'T23:59');
      const daysLeft = Math.ceil((end - Date.now()) / 864e5);
      plan += daysLeft > 0 ? ' · ' + plural(daysLeft, 'day') + ' left · about ' + fmt(Math.ceil(left / daysLeft)) + ' words a day' : ' · the finish date has passed';
    }
    return h('div', { class: 'book-goal' }, h('div', { class: 'today-top' }, h('span', null, h('b', null, pct + '%'), ' of ' + fmt(g.words) + ' words'), h('span', { class: 'sub' }, plan)),
      h('div', { class: 'progress' }, h('i', { style: 'width:' + pct + '%' })));
  }
  async function showGoals(token) {
    const [st, books] = await Promise.all([goalStatus(), DB.listBooks()]);
    if (stale(token)) return;
    setBar({ title: 'Goals', back: () => goBack('#/') });
    const last = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); last.push([DB.dayKey(d), d]); }
    const max = Math.max(st.goal || 0, ...last.map(([k]) => st.days.get(k) || 0), 1);
    const sum = (n) => last.slice(30 - n).reduce((a, [k]) => a + (st.days.get(k) || 0), 0);
    let bestDay = 0; for (const v of st.days.values()) bestDay = Math.max(bestDay, v);
    view.className = 'goals-main';
    view.replaceChildren(
      h('section', { class: 'sync-card' },
        h('h2', null, 'Today'),
        todayCard(st),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn secondary', onclick: async () => { if (await setDailyGoal()) route(); } }, icon('target'), st.goal ? 'Change daily goal (' + fmt(st.goal) + ')' : 'Set a daily goal'))),
      h('section', { class: 'sync-card' },
        h('h2', null, 'The last 30 days'),
        h('div', { class: 'chart', role: 'img', 'aria-label': 'Words written each day for the last 30 days' },
          ...last.map(([k, d]) => { const w = st.days.get(k) || 0; return h('div', { class: 'col' + (st.goal && w >= st.goal ? ' met' : ''), title: d.toLocaleDateString() + ': ' + fmt(w) + ' words' },
            h('i', { style: 'height:' + Math.round((w / max) * 100) + '%' })); }),
          st.goal ? h('div', { class: 'goal-line', style: 'bottom:' + Math.round((st.goal / max) * 100) + '%' }) : null),
        h('div', { class: 'stats' },
          h('div', null, h('b', null, fmt(sum(7))), h('span', null, 'this week')),
          h('div', null, h('b', null, fmt(sum(30))), h('span', null, 'last 30 days')),
          h('div', null, h('b', null, fmt(st.streak)), h('span', null, 'days in a row')),
          h('div', null, h('b', null, fmt(st.best)), h('span', null, 'best streak')),
          h('div', null, h('b', null, fmt(bestDay)), h('span', null, 'best day')))),
      h('section', { class: 'sync-card' },
        h('h2', null, 'Book goals'),
        books.length ? h('div', null, ...books.map((b) => h('div', { class: 'goal-book' },
          h('div', { class: 'today-top' }, h('b', null, b.title), h('button', { class: 'text-btn', onclick: async () => { if (await setBookGoal(b.id)) route(); } }, b.goal && b.goal.words ? 'Change' : 'Set a goal')),
          bookGoalLine(b, b.words) || h('p', { class: 'sub' }, plural(b.words, 'word') + ' so far. Set a goal and a finish date to see how many words a day it takes.'))))
          : h('p', { class: 'sub' }, 'Your books will show up here.')));
  }

  // ---- Version history (#/history/:chapterId) ----
  const SNAP_REASONS = {
    auto: 'Saved automatically', 'before-replace': 'Before Replace all', 'before-restore': 'Before going back to an older version',
    sync: 'From your other device', 'before-sync': 'Before syncing', 'before-move': 'Before it became an article', 'before-review': 'Before reviewing suggested changes', 'before-editor': 'Before bringing in an editor\'s copy', 'before-restore-backup': 'Before restoring a backup',
    'other-window': 'Replaced when two windows had different words', unsaved: 'Typed just before the page closed',
  };
  async function showHistory(chId, token) {
    const ch = await DB.getChapter(chId);
    if (stale(token)) return;
    if (!ch) { setBar({ title: 'Not found', back: () => goBack('#/') }); view.replaceChildren(h('div', { class: 'notice' }, 'This chapter no longer exists.')); return; }
    const [snaps, book] = await Promise.all([DB.listSnapshots(chId), DB.getBook(ch.book_id)]);
    if (stale(token)) return;
    const name = ch.title || 'Untitled chapter';
    setBar({ title: 'Versions of ' + name, back: () => goBack(writeHash(chId)) });
    const nowWords = DB.words(ch.body);
    const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const diff = (w) => { const d = nowWords - w; return d === 0 ? 'same length as now' : d > 0 ? Math.abs(d).toLocaleString() + ' fewer words than now' : Math.abs(d).toLocaleString() + ' more words than now'; };
    const list = snaps.filter((x) => x.body !== ch.body || x.title !== ch.title);
    const preview = h('div', { class: 'snap-preview' });
    async function show(x) {
      view.querySelectorAll('.snap-row').forEach((r) => r.classList.toggle('on', r.dataset.id === x.id));
      preview.replaceChildren(
        h('div', { class: 'snap-head' }, h('div', null, h('b', null, when(x.at)), h('div', { class: 'sub' }, plural(x.words, 'word') + ' · ' + (SNAP_REASONS[x.reason] || ''))),
          h('div', { class: 'snap-btns' },
            h('button', { class: 'btn secondary small', onclick: () => { copyText(x.body); } }, 'Copy text'),
            h('button', { class: 'btn small', onclick: () => restore(x) }, 'Go back to this version'))),
        h('div', { class: 'paper snap-text' }, x.title ? h('h2', null, x.title) : null, ...x.body.split('\n').map((l) => l.trim() ? h('p', null, l) : null)));
      if (!isWide()) preview.scrollIntoView({ block: 'start' });
    }
    async function restore(x) {
      const ok = await confirmBox({ title: 'Go back to this version?', message: 'The chapter changes to the version from ' + when(x.at) + '. What it says now is saved as a version first, so you can come back to it.', ok: 'Go back' });
      if (!ok) return;
      const cur = await DB.getChapter(chId);
      await DB.addSnapshot(cur, 'before-restore');
      await DB.updateChapter(chId, { title: x.title || cur.title, body: x.body, noCount: true });
      toast('The chapter is back to the version from ' + when(x.at) + '.');
      replace(writeHash(chId));
    }
    if (!list.length) {
      view.replaceChildren(h('div', { class: 'empty' }, icon('undo'), h('h2', null, 'No earlier versions yet'),
        h('p', null, 'Fablesmith saves a version of each chapter when you open it, every 15 minutes while you write, and before big changes like Replace all. They will show up here.')));
      return;
    }
    view.className = 'history' + (isWide() ? ' wide' : '');
    view.replaceChildren(
      h('div', { class: 'snap-list' },
        h('div', { class: 'section-head' }, h('span', null, plural(list.length, 'saved version') + (book ? ' · ' + book.title : ''))),
        h('div', { class: 'list' }, ...list.map((x) => h('button', { class: 'row snap-row', 'data-id': x.id, onclick: () => show(x) },
          h('div', { class: 'text' }, h('div', { class: 't' }, when(x.at)), h('div', { class: 'p' }, plural(x.words, 'word') + ' · ' + diff(x.words) + (x.reason !== 'auto' ? ' · ' + SNAP_REASONS[x.reason] : ''))))))),
      preview);
    if (isWide()) show(list[0]);
  }
  function copyText(t) {
    const done = () => toast('Copied. You can paste it anywhere.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
    function fallback() { const x = h('textarea'); x.value = t; document.body.append(x); x.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy.'); } x.remove(); }
  }

  // ---- Trash (#/trash) ----
  // ---- Submissions: where each book or article went, when, and what came back ----
  const SUB_KIND = { agent: 'Literary agent', publisher: 'Publisher', magazine: 'Magazine or website', contest: 'Contest or prize', other: 'Other' };
  const SUB_WHAT = ['Query letter', 'Query and sample pages', 'Query, synopsis and sample pages', 'Partial manuscript', 'Full manuscript', 'Pitch', 'Full article', 'Other'];
  const SUB_STATUS = {
    waiting: ['Waiting', '#8a6d1f'], requested: ['Asked for more', '#2f6db3'], accepted: ['Offer or yes', '#1d7a3a'],
    declined: ['Declined', '#9a3a32'], noreply: ['No reply', '#6b6b6b'], withdrawn: ['Withdrawn', '#6b6b6b'],
  };
  const daysSince = (d) => (d ? Math.floor((new Date(DB.dayKey()) - new Date(d)) / 864e5) : 0);
  const niceDate = (d) => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); return isNaN(x) ? d : x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
  async function listSubs(bookId) {
    const all = (await DB.settingsWithPrefix('sub:')).map((x) => x.value).filter((x) => x && !x.deleted);
    return all.filter((x) => !bookId || x.bookId === bookId).sort((a, b) => (b.sent || '').localeCompare(a.sent || '') || (b.at || 0) - (a.at || 0));
  }
  const saveSub = (x) => DB.setSetting('sub:' + x.id, Object.assign(x, { at: Date.now() }));
  const nudgeDue = (x) => (x.status === 'waiting' || x.status === 'requested') && x.sent && daysSince(x.sent) >= (Number(x.followUp) || 60);

  async function showSubmissions(bookId, token) {
    const book = bookId ? await DB.getBook(bookId) : null;
    const [subs, books] = await Promise.all([listSubs(bookId), DB.listBooks()]);
    if (stale(token)) return;
    const titles = new Map(books.map((b) => [b.id, b.title]));
    setBar({ title: book ? 'Submissions · ' + book.title : 'Submissions', back: () => goBack(book ? bookHash(book.id) : '#/'),
      actions: [iconBtn('plus', 'Add a submission', () => editSub(null, book))] });
    let filter = 'all';
    const listEl = h('div', { class: 'list' });
    const counts = {};
    for (const x of subs) counts[x.status] = (counts[x.status] || 0) + 1;
    const due = subs.filter(nudgeDue).length;
    const queries = subs.filter((x) => x.status !== 'withdrawn').length;
    const good = (counts.requested || 0) + (counts.accepted || 0);
    const chips = h('div', { class: 'chip-row sub-filters' });
    const drawChips = () => chips.replaceChildren(
      ...[['all', 'All · ' + subs.length]].concat(due ? [['due', 'Follow up · ' + due]] : [], Object.keys(SUB_STATUS).filter((k) => counts[k]).map((k) => [k, SUB_STATUS[k][0] + ' · ' + counts[k]]))
        .map(([k, label]) => h('button', { class: 'chip' + (filter === k ? ' on' : ''), onclick: () => { filter = k; drawChips(); draw(); } }, label)));
    const draw = () => {
      const show = subs.filter((x) => filter === 'all' || (filter === 'due' ? nudgeDue(x) : x.status === filter));
      listEl.replaceChildren(...show.map((x) => {
        const st = SUB_STATUS[x.status] || SUB_STATUS.waiting;
        const wait = (x.status === 'waiting' || x.status === 'requested') && x.sent ? plural(daysSince(x.sent), 'day') + ' waiting' : x.reply ? 'replied ' + niceDate(x.reply) : '';
        return h('button', { class: 'card sub-card', onclick: () => editSub(x, book) },
          h('div', { class: 'main' },
            h('div', { class: 'name' }, x.to || 'Untitled', h('span', { class: 'status-pill', style: '--st:' + st[1] }, st[0])),
            h('div', { class: 'sub' }, [book ? '' : titles.get(x.bookId) || x.bookTitle || '', x.what, x.sent ? 'sent ' + niceDate(x.sent) : '', wait].filter(Boolean).join(' · ')),
            nudgeDue(x) ? h('div', { class: 'sub nudge' }, icon('timer'), 'No answer in ' + plural(daysSince(x.sent), 'day') + '. Time for a polite follow-up, or mark it No reply.') : null));
      }));
      if (!show.length && subs.length) listEl.replaceChildren(h('p', { class: 'sub pad' }, 'Nothing here.'));
    };
    drawChips(); draw();
    view.replaceChildren(subs.length
      ? h('div', null,
        h('div', { class: 'sub-stats' },
          h('div', null, h('b', null, String(queries)), h('span', null, 'sent')),
          h('div', null, h('b', null, String(counts.waiting || 0)), h('span', null, 'waiting')),
          h('div', null, h('b', null, String(good)), h('span', null, 'asked for more or said yes')),
          h('div', null, h('b', null, queries ? Math.round(100 * good / queries) + '%' : '–'), h('span', null, 'request rate'))),
        chips, listEl,
        h('button', { class: 'btn fab-like', onclick: () => editSub(null, book) }, icon('plus'), 'Add a submission'))
      : h('div', { class: 'empty' }, icon('send'), h('h2', null, 'Keep track of your submissions'),
        h('p', null, 'Every agent, publisher or magazine you send ' + (book ? '"' + book.title + '"' : 'your work') + ' to: when, what you sent, and what they said. Fablesmith reminds you when it is time to follow up.'),
        h('button', { class: 'btn', onclick: () => editSub(null, book) }, icon('plus'), 'Add a submission')));
  }

  async function editSub(x, book) {
    const books = (await DB.listBooks()).filter((b) => kindOf(b) !== 'screenplay' || true);
    const isNew = !x;
    const bookId = x ? x.bookId : book ? book.id : (books[0] || {}).id;
    const startBook = books.find((b) => b.id === bookId);
    x = x ? Object.assign({}, x) : { id: DB.uid(), bookId, to: '', kind: startBook && isArticle(startBook) ? 'magazine' : 'agent', what: startBook && isArticle(startBook) ? 'Pitch' : 'Query letter', sent: DB.dayKey(), status: 'waiting', reply: '', followUp: startBook && isArticle(startBook) ? 30 : 60, contact: '', notes: '' };
    const res = await openDialog((done) => {
      const inp = (name, label, value, attrs) => [h('label', { class: 'label', for: 's-' + name }, label), h('input', Object.assign({ class: 'field', id: 's-' + name, name, value: value == null ? '' : value, autocomplete: 'off' }, attrs || {}))];
      const sel = (name, label, options, value) => [h('label', { class: 'label', for: 's-' + name }, label),
        h('select', { class: 'field', id: 's-' + name, name }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value ? '' : null }, t)))];
      const form = h('form', { class: 'entry dlg-form', onsubmit: (e) => {
        e.preventDefault();
        const f = new FormData(form), o = {};
        for (const [k, v] of f.entries()) o[k] = String(v).trim();
        if (!o.to) { toast('Who did you send it to?'); return; }
        done(o);
      } },
      h('div', { class: 'dlg-head' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Back', onclick: () => done(null) }, backIcon()),
        h('h2', null, isNew ? 'Add a submission' : 'Submission')),
      ...inp('to', 'Sent to (agent, publisher or publication)', x.to, { placeholder: 'e.g. Jane Smith, Smith Literary' }),
      ...(book ? [] : sel('bookId', 'Which piece', books.map((b) => [b.id, b.title + (isArticle(b) ? ' (article)' : kindOf(b) === 'screenplay' ? ' (screenplay)' : '')]), x.bookId)),
      ...sel('kind', 'Who they are', Object.entries(SUB_KIND), x.kind),
      ...sel('what', 'What you sent', SUB_WHAT.map((w) => [w, w]), x.what),
      ...inp('sent', 'Date sent', x.sent, { type: 'date' }),
      ...sel('status', 'Where it stands', Object.entries(SUB_STATUS).map(([k, v]) => [k, v[0]]), x.status),
      ...inp('reply', 'Date they replied (if they did)', x.reply, { type: 'date' }),
      ...inp('followUp', 'Remind me to follow up after (days)', x.followUp, { type: 'number', min: 1, max: 365, inputmode: 'numeric' }),
      ...inp('contact', 'Email, website or submission page', x.contact, { placeholder: 'Optional' }),
      h('label', { class: 'label', for: 's-notes' }, 'Notes'),
      h('textarea', { class: 'field', id: 's-notes', name: 'notes', rows: 3, placeholder: 'What they asked for, their reply, who referred you…' }, x.notes || ''),
      h('div', { class: 'btns' },
        isNew ? null : h('button', { type: 'button', class: 'btn secondary danger-text', onclick: () => done({ remove: true }) }, 'Delete'),
        h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
        h('button', { class: 'btn' }, 'Save')));
      return [form];
    });
    if (!res) return;
    if (res.remove) {
      if (!await confirmBox({ title: 'Delete this submission?', message: '"' + (x.to || 'Untitled') + '" comes off your list.', ok: 'Delete', danger: true })) return;
      await DB.setSetting('sub:' + x.id, { id: x.id, deleted: true, at: Date.now() });
    } else {
      Object.assign(x, res);
      if (book) x.bookId = book.id;
      const b = books.find((y) => y.id === x.bookId);
      x.bookTitle = b ? b.title : '';
      x.followUp = Math.max(1, Math.min(365, Number(x.followUp) || 60));
      if ((x.status === 'waiting' || x.status === 'requested') && res.reply === '') x.reply = '';
      if (x.status !== 'waiting' && x.status !== 'requested' && !x.reply) x.reply = DB.dayKey();
      await saveSub(x);
      toast(isNew ? 'Added. Good luck!' : 'Saved.');
    }
    route();
  }

  // ---- Query letter (books), pitch letter (articles) and synopsis ----
  const QUERY_FIELDS = {
    book: [
      ['agent', 'Agent\'s name', 'e.g. Ms. Smith', 1],
      ['personal', 'Why this agent (one line)', 'e.g. I saw on your wish list that you are looking for small-town thrillers with a supernatural edge.', 2],
      ['hook', 'The story: who, what they want, what stands in the way, what happens if they fail', 'Two short paragraphs, like the back of a book. Present tense. Don\'t give away the ending.', 7],
      ['genre', 'Genre', 'e.g. upmarket fantasy', 1],
      ['comps', 'Comparable books (recent, from the last 5 years)', 'e.g. The House in the Cerulean Sea meets The Ten Thousand Doors of January', 2],
      ['bio', 'About you', 'A few lines: anything that makes you the person to write this, publishing credits, or where you live and work.', 3],
    ],
    article: [
      ['agent', 'Editor\'s name', 'e.g. Mr. Lee', 1],
      ['outlet', 'Publication and section', 'e.g. The Atlantic, Ideas section', 1],
      ['personal', 'Why this publication (one line)', 'e.g. Your recent piece on rural hospitals got me thinking about what happens to small-town diners.', 2],
      ['hook', 'The pitch: what the story is, why it matters now', 'Open with the most interesting fact or scene. Say what readers will learn.', 6],
      ['angle', 'Why you, and how you\'ll report it', 'Access, interviews, expertise.', 3],
      ['bio', 'About you and your clips', 'One or two lines, with links to two or three published pieces.', 3],
    ],
  };
  const SYN_FIELDS = [
    ['who', 'Main character and their world at the start', 3],
    ['want', 'What they want, and what sets the story going', 3],
    ['turns', 'The big turns in the middle (what goes wrong, what changes)', 5],
    ['dark', 'The lowest point', 3],
    ['climax', 'The final showdown or choice', 3],
    ['end', 'How it ends (yes, give away the ending)', 3],
  ];
  function buildLetter(kind, f, book, name, contact, words) {
    const title = (book.title || 'Untitled').toUpperCase();
    const p = (s) => String(s || '').trim();
    const out = [];
    out.push('Dear ' + (p(f.agent) || (kind === 'article' ? '[Editor\'s name]' : '[Agent\'s name]')) + ',');
    if (p(f.personal)) out.push(p(f.personal));
    if (kind === 'article') {
      out.push('I\'d like to pitch a ' + (words ? 'roughly ' + words.toLocaleString('en-US') + '-word ' : '') + 'piece titled "' + (book.title || 'Untitled') + '"' + (p(f.outlet) ? ' for ' + p(f.outlet) : '') + '.');
      if (p(f.hook)) out.push(p(f.hook));
      if (p(f.angle)) out.push(p(f.angle));
    } else {
      if (p(f.hook)) out.push(p(f.hook));
      out.push(title + ' is ' + (p(f.genre) ? (/^[aeiou]/i.test(p(f.genre)) ? 'an ' : 'a ') + p(f.genre) : 'a novel') + ' complete at ' + (words ? words.toLocaleString('en-US') : '[word count]') + ' words.' + (p(f.comps) ? ' It will appeal to readers of ' + p(f.comps).replace(/\.$/, '') + '.' : ''));
    }
    if (p(f.bio)) out.push(p(f.bio));
    out.push(kind === 'article' ? 'Thank you for considering it. I look forward to hearing from you.' : 'Thank you for your time and consideration.');
    out.push('Sincerely,\n' + (name || '[Your name]') + (contact ? '\n' + contact : ''));
    return out.join('\n\n');
  }
  function buildSynopsis(f) {
    return SYN_FIELDS.map(([k]) => String(f[k] || '').trim()).filter(Boolean).join('\n\n');
  }

  async function showQuery(bookId, token) {
    const book = await DB.getBook(bookId);
    if (!book) { replace('#/'); return; }
    const chapters = await DB.bookChapters(bookId);
    const saved = (await DB.getSetting('query:' + bookId)) || {};
    const authorSaved = await DB.getSetting('authorName');
    if (stale(token)) return;
    const kind = isArticle(book) ? 'article' : 'book';
    const d = Fmt.details(book);
    const name = d.author || authorSaved || '';
    const contact = (d.contact || '').split('\n').filter((l) => l.trim() && l.trim() !== name).join('\n');
    const rawWords = chapters.reduce((n, c) => n + DB.words(Fmt.accept(c.body)), 0);
    const words = kind === 'article' ? Math.round(rawWords / 100) * 100 || rawWords : rawWords < 1000 ? rawWords : Math.round(rawWords / 1000) * 1000;
    const st = { fields: Object.assign({}, saved.fields || {}), letter: saved.letter || '', letterHand: !!saved.letterHand, synopsis: saved.synopsis || '', synHand: !!saved.synHand };
    const save = debounce(() => DB.setSetting('query:' + bookId, st), 500);
    let tab = 'answers';
    setBar({ title: (kind === 'article' ? 'Pitch · ' : 'Query · ') + book.title, back: () => goBack(bookHash(book.id)) });
    const body = h('div', { class: 'entry query' });
    const tabs = h('div', { class: 'chip-row query-tabs' });
    const letterBox = h('textarea', { class: 'field query-text', rows: 18, 'aria-label': 'Letter' });
    const synBox = h('textarea', { class: 'field query-text', rows: 18, 'aria-label': 'Synopsis' });
    const wc = h('div', { class: 'sub' });
    letterBox.addEventListener('input', () => { st.letter = letterBox.value; st.letterHand = true; save(); });
    synBox.addEventListener('input', () => { st.synopsis = synBox.value; st.synHand = true; save(); countSyn(); });
    const countSyn = () => { const n = DB.words(synBox.value); wc.textContent = plural(n, 'word') + (n > 600 ? ' · most agents want one page, about 500 words' : n ? ' · about one page is right' : ''); };
    const rebuild = () => {
      if (!st.letterHand) st.letter = buildLetter(kind, st.fields, book, name, contact, words);
      if (!st.synHand) st.synopsis = buildSynopsis(st.fields);
    };
    rebuild();
    const field = ([k, label, ph, rows]) => {
      const el = rows > 1 ? h('textarea', { class: 'field', rows, placeholder: ph }) : h('input', { class: 'field', placeholder: ph, autocomplete: 'off' });
      el.value = st.fields[k] || '';
      el.addEventListener('input', () => { st.fields[k] = el.value; rebuild(); save(); });
      return [h('label', { class: 'label' }, label), el];
    };
    const exportWord = (which) => {
      const t = which === 'syn' ? synBox.value : letterBox.value;
      if (!t.trim()) { toast('Nothing to save yet.'); return; }
      const surname = (name || 'Author').trim().split(/\s+/).pop();
      download(safeName(book.title) + (which === 'syn' ? ' - synopsis.docx' : kind === 'article' ? ' - pitch.docx' : ' - query letter.docx'),
        which === 'syn' ? Docx.letter(t, { title: (book.title || '').toUpperCase() + ' · SYNOPSIS', header: surname + ' / ' + (book.title || '').toUpperCase() + ' / Synopsis' }) : Docx.letter(t),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    };
    const draw = () => {
      tabs.replaceChildren(...[['answers', 'Answers'], ['letter', kind === 'article' ? 'Pitch letter' : 'Query letter']].concat(kind === 'article' ? [] : [['synopsis', 'Synopsis']])
        .map(([k, t]) => h('button', { class: 'chip' + (tab === k ? ' on' : ''), onclick: () => { tab = k; draw(); } }, t)));
      if (tab === 'answers') {
        body.replaceChildren(
          h('p', { class: 'sub' }, kind === 'article'
            ? 'Answer these and Fablesmith writes the pitch email. Editors read hundreds: lead with the story, keep it under 300 words.'
            : 'Answer these and Fablesmith writes the query letter in the standard order: personal line, the story, the book\'s details, you. Title, word count (' + (words ? words.toLocaleString('en-US') : 'none yet') + '), your name and contact details come from the book.'),
          ...[].concat(...QUERY_FIELDS[kind].map(field)),
          ...(kind === 'article' ? [] : [h('h3', { class: 'query-h' }, 'For the synopsis'),
            h('p', { class: 'sub' }, 'A synopsis tells the whole story, ending included, in about a page. Present tense, third person.'),
            ...[].concat(...SYN_FIELDS.map(([k, l, r]) => field([k, l, '', r])))]),
          h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => { tab = 'letter'; draw(); } }, 'See the letter', icon('next'))));
      } else if (tab === 'letter') {
        letterBox.value = st.letter;
        body.replaceChildren(
          h('p', { class: 'sub' }, st.letterHand ? 'You have changed the letter by hand, so your answers no longer rewrite it.' : 'Built from your answers. Change anything you like.'),
          letterBox,
          h('div', { class: 'btns wrap' },
            st.letterHand ? h('button', { class: 'btn secondary', onclick: async () => { if (!await confirmBox({ title: 'Rebuild from your answers?', message: 'Your changes to the letter will be replaced.', ok: 'Rebuild' })) return; st.letterHand = false; rebuild(); save(); draw(); } }, 'Rebuild from answers') : null,
            h('button', { class: 'btn secondary', onclick: () => copyText(letterBox.value) }, 'Copy'),
            h('button', { class: 'btn secondary', onclick: () => exportWord('letter') }, icon('word'), 'Word file'),
            h('button', { class: 'btn', onclick: () => nav('#/submissions/' + encodeURIComponent(book.id)) }, icon('send'), 'Track where you send it')));
      } else {
        synBox.value = st.synopsis;
        const sums = chapters.filter((c) => (c.summary || '').trim());
        body.replaceChildren(
          h('p', { class: 'sub' }, st.synHand ? 'You have changed the synopsis by hand, so your answers no longer rewrite it.' : 'Built from your answers. Change anything you like.'),
          synBox, wc,
          h('div', { class: 'btns wrap' },
            sums.length ? h('button', { class: 'btn secondary', onclick: async () => {
              if (synBox.value.trim() && !await confirmBox({ title: 'Start from chapter summaries?', message: 'The synopsis is replaced by the one-line summaries from your outline board (' + plural(sums.length, 'chapter') + '), ready for you to smooth into paragraphs.', ok: 'Use summaries' })) return;
              st.synopsis = sums.map((c) => c.summary.trim().replace(/([^.!?])$/, '$1.')).join(' ');
              st.synHand = true; save(); draw();
            } }, 'Start from chapter summaries') : null,
            st.synHand ? h('button', { class: 'btn secondary', onclick: async () => { if (!await confirmBox({ title: 'Rebuild from your answers?', message: 'Your changes to the synopsis will be replaced.', ok: 'Rebuild' })) return; st.synHand = false; rebuild(); save(); draw(); } }, 'Rebuild from answers') : null,
            h('button', { class: 'btn secondary', onclick: () => copyText(synBox.value) }, 'Copy'),
            h('button', { class: 'btn', onclick: () => exportWord('syn') }, icon('word'), 'Word file')));
        countSyn();
      }
    };
    draw();
    view.replaceChildren(tabs, body);
  }

  async function showTrash(token) {
    await DB.emptyTrash(DB.TRASH_DAYS); // anything older than 30 days is gone for good
    const items = await DB.listTrash();
    if (stale(token)) return;
    setBar({ title: 'Trash', back: () => goBack('#/') });
    const kindLabel = (x) => x.kind === 'book' ? 'Book · ' + plural(x.chapters, 'chapter')
      : x.kind === 'chapter' ? 'Chapter' + (x.bookTitle ? ' from ' + x.bookTitle : '')
        : 'Vault entry' + (TYPES[x.type] ? ' · ' + TYPES[x.type].label : '');
    const left = (x) => { const d = Math.max(0, Math.ceil((x.deletedAt + DB.TRASH_DAYS * 864e5 - Date.now()) / 864e5)); return d <= 1 ? 'gone tomorrow' : d + ' days left'; };
    const rows = items.map((x) => h('div', { class: 'row trash-row' },
      icon(x.kind === 'book' ? 'book' : x.kind === 'chapter' ? 'list' : 'vault'),
      h('div', { class: 'text' }, h('div', { class: 't' }, x.title || 'Untitled'),
        h('div', { class: 'p' }, kindLabel(x) + ' · deleted ' + relTime(x.deletedAt) + ' · ' + left(x))),
      h('button', { class: 'btn secondary small', onclick: async () => {
        try {
          const r = await DB.restoreTrash(x.id);
          toast('"' + (x.title || 'Untitled') + '" is back.', r.kind === 'book' ? { label: 'Open', fn: () => nav(bookHash(r.id)) } : r.kind === 'chapter' ? { label: 'Open', fn: () => nav(writeHash(r.id)) } : { label: 'Open', fn: () => nav('#/entry/' + encodeURIComponent(r.id)) });
          route();
        } catch (e) { toast(e.message); }
      } }, 'Restore'),
      h('button', { class: 'icon-btn', 'aria-label': 'Delete forever', title: 'Delete forever', onclick: async () => {
        if (!await confirmBox({ title: 'Delete forever?', message: '"' + (x.title || 'Untitled') + '" will be gone for good. This cannot be undone.', ok: 'Delete forever', danger: true })) return;
        await DB.purgeTrash(x.id); route();
      } }, icon('trash'))));
    view.replaceChildren(
      items.length ? h('div', { class: 'section-head' }, h('span', null, plural(items.length, 'item') + ' · kept ' + DB.TRASH_DAYS + ' days'),
        h('button', { class: 'text-btn', onclick: async () => {
          if (!await confirmBox({ title: 'Empty the Trash?', message: 'Everything in the Trash will be gone for good. This cannot be undone.', ok: 'Empty Trash', danger: true })) return;
          await DB.emptyTrash(); route();
        } }, 'Empty Trash')) : null,
      items.length ? h('div', { class: 'list' }, ...rows)
        : h('div', { class: 'empty' }, icon('trash'), h('h2', null, 'The Trash is empty'), h('p', null, 'When you delete a book, chapter or vault entry, it waits here for ' + DB.TRASH_DAYS + ' days so you can bring it back.')));
  }

  async function showVault(token) {
    setBar({ title: 'Vault', back: () => goBack('#/'), actions: [iconBtn('map', 'Relationship map', () => nav('#/map'))] });
    view.replaceChildren();
    await vaultList(view, {});
    if (stale(token)) return;
  }

  // ---- Relationship map (#/map): who and what is connected ----
  const TYPE_COLOR = { character: '#c47a10', place: '#0d8a72', thing: '#7b4fc9', note: '#6b7280' };
  async function showMap(token) {
    const metas = await DB.listNoteMeta();
    if (stale(token)) return;
    setBar({ title: 'Relationship map', back: () => goBack('#/vault') });
    const byId = new Map(metas.map((m) => [m.id, m]));
    const edges = [];
    for (const m of metas) for (const l of m.links || []) if (byId.has(l.to)) edges.push({ a: m.id, b: l.to, label: l.label });
    const ids = [...new Set(edges.flatMap((e) => [e.a, e.b]))];
    if (!ids.length) {
      view.replaceChildren(h('div', { class: 'empty' }, icon('map'), h('h2', null, 'No connections yet'),
        h('p', null, 'Open a vault entry and use "Connect to…" to say how people, places and things are related: sister of, lives in, owns. They show up here as a map.'),
        h('button', { class: 'btn', onclick: () => nav('#/vault') }, 'Go to the vault')));
      return;
    }
    // A simple spring layout: connected entries pull together, everything else pushes apart.
    const P = new Map(ids.map((id, i) => { const a = (i / ids.length) * Math.PI * 2; return [id, { x: Math.cos(a) * 200, y: Math.sin(a) * 200, vx: 0, vy: 0 }]; }));
    for (let it = 0; it < 400; it++) {
      const cool = 1 - it / 400;
      for (const a of ids) for (const b of ids) {
        if (a >= b) continue;
        const p = P.get(a), q = P.get(b);
        let dx = p.x - q.x, dy = p.y - q.y; const d2 = Math.max(dx * dx + dy * dy, 25);
        const f = 9000 / d2; const d = Math.sqrt(d2); dx /= d; dy /= d;
        p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f;
      }
      for (const e of edges) {
        const p = P.get(e.a), q = P.get(e.b);
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = (d - 150) * 0.05;
        p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
      }
      for (const id of ids) { const p = P.get(id); p.vx -= p.x * 0.01; p.vy -= p.y * 0.01; p.x += Math.max(-20, Math.min(20, p.vx)) * cool; p.y += Math.max(-20, Math.min(20, p.vy)) * cool; p.vx *= 0.5; p.vy *= 0.5; }
    }
    const xs = ids.map((i) => P.get(i).x), ys = ids.map((i) => P.get(i).y);
    const pad = 70, minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad, w = Math.max(...xs) - minX + pad, hgt = Math.max(...ys) - minY + pad;
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
    const svg = el('svg', { viewBox: minX + ' ' + minY + ' ' + w + ' ' + hgt, class: 'rel-map', role: 'img', 'aria-label': 'Map of how your vault entries are connected' });
    for (const e of edges) {
      const p = P.get(e.a), q = P.get(e.b);
      svg.append(el('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, class: 'rm-edge' }));
      if (e.label) svg.append(el('text', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 4, class: 'rm-label', 'text-anchor': 'middle' }, e.label));
    }
    for (const id of ids) {
      const m = byId.get(id), p = P.get(id);
      const g = el('g', { class: 'rm-node', tabindex: '0', role: 'link', 'aria-label': m.title });
      g.append(el('circle', { cx: p.x, cy: p.y, r: 22, fill: TYPE_COLOR[m.type] || TYPE_COLOR.note }));
      g.append(el('text', { x: p.x, y: p.y + 5, 'text-anchor': 'middle', class: 'rm-initial' }, (m.title[0] || '?').toUpperCase()));
      g.append(el('text', { x: p.x, y: p.y + 40, 'text-anchor': 'middle', class: 'rm-name' }, m.title));
      const go = () => nav('#/entry/' + encodeURIComponent(id));
      g.addEventListener('click', go); g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
      svg.append(g);
    }
    view.className = 'map-main';
    view.replaceChildren(
      h('div', { class: 'map-legend' }, ...Object.keys(TYPES).map((k) => h('span', null, h('i', { style: 'background:' + TYPE_COLOR[k] }), TYPES[k].plural)),
        h('span', { class: 'sub' }, 'Tap a circle to open it.')),
      svg);
  }

  // ---- Outline board (#/board/:bookId): a card per chapter, drag to reorder ----
  const STATUS = { '': ['Not started', '#8a94a6'], idea: ['Idea', '#8a94a6'], draft: ['First draft', '#e08a1e'], revised: ['Revised', '#3a7bd5'], done: ['Done', '#10a38a'] };
  const CARD_COLORS = ['', '#e5484d', '#f59e0b', '#10a38a', '#3a7bd5', '#9b59d0', '#d94f8a'];
  // ---- Pictures in the book: a line [PICTURE: name | caption] shows a vault entry's picture ----
  const picCache = new Map(); // lower-case name or alias -> { id, at, src, w, h }
  async function loadPictures(book, chapters) {
    const want = new Set(), crops = new Map();
    for (const c of chapters || []) for (const b of Fmt.parse(c.body || '')) if (b.kind === 'pic') { want.add(b.name.toLowerCase()); const k = Fmt.picKey(b); if (k !== b.name.toLowerCase()) crops.set(k, b); }
    if (!want.size) return picCache;
    for (const m of forBook(await DB.listNoteMeta(), book)) {
      if (!m.img) continue;
      const names = [m.title].concat(m.aliases || []).map((x) => String(x).toLowerCase()).filter((x) => want.has(x));
      if (!names.length || names.every((k) => picCache.has(k) && picCache.get(k).id === m.id && picCache.get(k).at === m.updated)) continue;
      const n = await DB.getNote(m.id);
      if (!n || !n.image) continue;
      const size = await new Promise((res) => { const i = new Image(); i.onload = () => res([i.naturalWidth || 800, i.naturalHeight || 600]); i.onerror = () => res([800, 600]); i.src = n.image; });
      for (const k of names) picCache.set(k, { id: m.id, at: m.updated, src: n.image, w: size[0], h: size[1] });
    }
    // Zoomed-in pictures: the part that shows, cut out once and used everywhere.
    for (const [k, b] of crops) {
      const p = picCache.get(b.name.toLowerCase()), had = picCache.get(k);
      if (!p || (had && had.of === p.src)) continue;
      const w = Math.max(1, Math.round(p.w * 100 / b.crop.z)), hh = Math.max(1, Math.round(p.h * 100 / b.crop.z)), c = document.createElement('canvas');
      c.width = w; c.height = hh;
      const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = p.src; });
      if (!img) continue;
      c.getContext('2d').drawImage(img, (p.w - w) * b.crop.x / 100, (p.h - hh) * b.crop.y / 100, w, hh, 0, 0, w, hh);
      picCache.set(k, { id: p.id, at: p.at, of: p.src, src: c.toDataURL('image/jpeg', 0.9), w, h: hh });
    }
    return picCache;
  }

  // ---- Cover size calculator (Amazon KDP paperback numbers) ----
  // Spine = pages × paper thickness; full cover = bleed + back + spine + front + bleed (0.125" bleed).
  const PAPERS = { white: ['Black ink, white paper', 0.002252], cream: ['Black ink, cream paper', 0.0025], std: ['Standard color, white paper', 0.002252], premium: ['Premium color, white paper', 0.002347] };
  // The book's printed page count at its Page setup size (even: printers need an even count).
  async function countPages(book) {
    const chapters = await DB.bookChapters(book.id);
    await loadPictures(book, chapters);
    const root = h('div', { style: 'position:absolute;left:-99999px;top:0;width:2000px' });
    document.body.append(root);
    let pages = 0;
    try {
      const L = paginator(book, root, { scale: 1 });
      root.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      await L.run(L.steps(chapters));
      pages = L.pages.length;
    } finally { root.remove(); }
    return pages + (pages % 2);
  }
  // The pages exactly as Page view lays them out: run(L, root) sees the finished layout before it is taken away.
  async function withPages(book, chapters, opts, run) {
    await loadPictures(book, chapters);
    savedAuthor = (await DB.getSetting('authorName')) || '';
    const root = h('div', { style: 'position:absolute;left:-99999px;top:0;width:2000px' });
    document.body.append(root);
    try {
      const L = paginator(book, root, Object.assign({ scale: 1 }, opts));
      root.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      await L.run(L.steps(chapters));
      return await run(L, root);
    } finally { root.remove(); }
  }
  // ---- Fixed-layout ebook: the pages of Page view, one file each (Books.fixed) ----
  async function exportFixedEpub(book, chapters, author) {
    toast('Making the pages…');
    const bytes = await withPages(book, chapters, { ebook: true }, async (L, root) => {
      const fontName = L.font.split(',')[0].replace(/["']/g, '').trim(), rs = getComputedStyle(document.documentElement);
      // The style rules pages use, with the app's variables filled in (Kindle doesn't know them).
      const fill = (t) => t.replace(/var\(--pv-font[^)]*\)/g, "'" + fontName + "', serif").replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (x, n, d) => rs.getPropertyValue(n).trim() || d || 'inherit');
      let css = 'html, body { margin: 0; padding: 0; }\nimg { border: 0; }\n* { box-sizing: border-box; }\n';
      const fonts = [], seen = new Set();
      const walk = (rules) => { for (const r of rules) {
        if (r.type === 1 && /\.pv-/.test(r.selectorText) && !/::highlight|:root|body\./.test(r.selectorText)) css += fill(r.cssText) + '\n';
        else if (r.type === 5 && r.style.getPropertyValue('font-family').replace(/["']/g, '').trim() === fontName) { const u = (/url\(["']?([^"')]+)/.exec(r.style.getPropertyValue('src')) || [])[1]; if (u && !seen.has(u)) { seen.add(u); fonts.push([u, r]); } }
      } };
      for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { /* another site's sheet */ } }
      const files = [];
      for (const [u, r] of fonts) {
        try {
          const res = await fetch(u); if (!res.ok) continue;
          const n = u.split('/').pop().split('?')[0];
          files.push([n, new Uint8Array(await res.arrayBuffer())]);
          css += "@font-face { font-family: '" + fontName + "'; src: url('fonts/" + n + "'); font-weight: " + (r.style.getPropertyValue('font-weight') || '400') + '; font-style: ' + (r.style.getPropertyValue('font-style') || 'normal') + '; }\n';
        } catch (e) { /* the reader's own font then */ }
      }
      css += '.pv-page { position: relative; overflow: hidden; background: #fff; color: #111; margin: 0; box-shadow: none; }\n';
      const images = [], byUrl = new Map(), titles = new Map();
      const chapterName = new Map(chapters.map((c, i) => [c.id, c.title || 'Chapter ' + (i + 1)]));
      const pages = [], quiet = document.implementation.createHTMLDocument(''); // pictures in it don't load
      for (const pg of root.querySelectorAll('.pv-page')) {
        const p = quiet.importNode(pg, true); p.style.transform = '';
        p.querySelectorAll('img').forEach((im) => {
          const src = im.getAttribute('src');
          if (!byUrl.has(src)) { const m = /^data:([^;]+);base64,(.*)$/.exec(src); if (!m) return; const bin = atob(m[2]), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); const n = 'pic' + (images.length + 1) + (m[1] === 'image/png' ? '.png' : '.jpg'); images.push([n, m[1], b]); byUrl.set(src, 'images/' + n); }
          im.setAttribute('src', byUrl.get(src));
        });
        let title = '';
        const c = p.querySelector('[data-ch]'); if (c && !titles.has(c.dataset.ch)) { titles.set(c.dataset.ch, 1); title = chapterName.get(c.dataset.ch) || ''; }
        p.querySelectorAll('*').forEach((n) => { for (const a of Array.from(n.attributes)) if (/^data-|^title$/.test(a.name)) n.removeAttribute(a.name); });
        const wrap = new XMLSerializer().serializeToString(p).replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/, '');
        pages.push({ html: wrap, title });
      }
      return Books.fixed({ book, author, w: Math.round(L.pageW), h: Math.round(L.pageH), pages, css, fonts: files, images });
    });
    hideToast();
    download(safeName(book.title) + ' - fixed pages.epub', bytes, 'application/epub+zip');
  }
  // ---- Check for printing: the book's pages against the printers' own rules ----
  // Amazon KDP: 24 to 828 pages, inside margin by page count, outside 0.25" (0.375" with bleed), type 7 pt or
  // more, pictures 300 DPI. IngramSpark: 0.5" clear on every side, bleed 0.125" except at the binding.
  async function printReport(book, chapters) {
    const s = Fmt.settings(book), P = Fmt.PAGES[s.page] || Fmt.PAGES.letter, out = [];
    const say = (ok, what, fix) => out.push({ ok, what, fix });
    const pages = await countPages(book), blocks = chapters.flatMap((c) => Fmt.parse(c.body || '').map((b) => Object.assign(b, { ch: c })));
    say(pages >= 24 && pages <= 828, plural(pages, 'page') + '.', pages < 24 ? 'Amazon KDP needs at least 24. Bigger type, wider spacing or a smaller page size adds pages.' : pages > 828 ? 'Amazon KDP takes 828 at most. Smaller type, tighter spacing or a bigger page size takes pages away; or split the book in two.' : 'Amazon KDP takes 24 to 828.');
    const need = Fmt.gutterFor(pages), inside = s.margin + (s.print ? Fmt.gutterFor(Fmt.estimatePages(s, chapters.reduce((n, c) => n + DB.words(c.body), 0))) : 0);
    say(inside >= need, 'Inside margin (by the binding): ' + inside + ' in.', inside >= need ? 'For ' + pages + ' pages KDP asks for ' + need + ' in.' : 'For ' + pages + ' pages KDP asks for ' + need + ' in. Turn on "Printed book" in Page setup.');
    say(!!s.print || pages < 24, s.print ? 'The inside margin is wider than the outside one.' : 'Both sides have the same margin.', s.print ? 'The words stay out of the binding.' : 'It prints, but the words sit too near the binding in a thick book. Turn on "Printed book" in Page setup.');
    say(s.margin >= 0.5, 'Outside margins: ' + s.margin + ' in.', s.margin >= 0.5 ? 'KDP asks for 0.25 in (0.375 with bleed), IngramSpark for 0.5 in.' : 'IngramSpark asks for 0.5 in on every side.');
    say(s.size >= 7, 'Type size: ' + s.size + ' pt.', 'KDP asks for 7 pt or bigger.');
    const edge = blocks.filter((b) => b.kind === 'pic' && /^(edge|spread)$/.test(b.size));
    if (edge.length || s.bleed) say(!edge.length || !!s.bleed, edge.length ? plural(edge.length, 'picture') + ' to the edge of the paper.' : 'Print bleed is on.', edge.length && !s.bleed ? 'Turn on "Print bleed" in Page setup, or a thin white line can show at the edge.' : edge.length ? 'Print bleed is on, so they run 0.125 in past the edge.' : 'No picture goes to the edge, so you can turn Print bleed off in Page setup.');
    await loadPictures(book, chapters);
    const inW = P.w - 2 * s.margin - (s.print ? need : 0), inH = P.h - 2 * s.margin, soft = [], lost = [];
    for (const b of blocks) {
      if (b.kind !== 'pic') continue;
      const p = picCache.get(Fmt.picKey(b));
      if (!p) { lost.push(b); continue; }
      const S = Fmt.PIC_SIZES[b.size] || Fmt.PIC_SIZES.large, full = /^(edge|spread)$/.test(b.size);
      const wide = full ? Math.max(P.w * (b.size === 'spread' ? 2 : 1), P.h * p.w / p.h) : Math.min(inW * S.w, inH * S.h * p.w / p.h), dpi = Math.round(p.w / wide);
      if (dpi < 295) soft.push({ b, dpi });
    }
    if (lost.length) say(false, plural(lost.length, 'picture') + ' not found: ' + lost.slice(0, 5).map((b) => b.name).join(', ') + '.', 'Give a vault entry that name and a picture.');
    if (soft.length) say(false, plural(soft.length, 'picture') + ' may print soft: ' + soft.slice(0, 6).map((x) => x.b.name + ' (' + x.dpi + ' dots per inch)').join(', ') + '.', 'Printers ask for 300. Use a bigger picture file, or a smaller size in the book. Pictures added before today were stored smaller: add the file again to keep it sharp.');
    else if (blocks.some((b) => b.kind === 'pic')) say(true, 'Every picture is sharp enough (300 dots per inch).', '');
    const later = blocks.filter((b) => /\[DESCRIBE/.test(b.text || '')).length, changes = chapters.filter((c) => Fmt.hasChanges(c.body || '')).length;
    if (later) say(false, plural(later, 'Describe later reminder') + ' would print.', 'Fill them in or take them out.');
    if (changes) say(false, 'An editor’s suggested changes are still open in ' + plural(changes, 'chapter') + '.', 'Accept or turn them down first.');
    const empty = chapters.filter((c) => !c.part && !(c.body || '').trim()).length;
    if (empty) say(false, plural(empty, 'chapter') + ' with nothing in ' + (empty === 1 ? 'it' : 'them') + '.', 'A blank chapter page would print.');
    if (/^(letter|a4)$/.test(s.page)) say(false, 'Page size: ' + P.label + '.', 'Novels are usually 5 × 8 to 6 × 9 in. Change it in Page setup, unless you want a big book.');
    return { pages, out };
  }
  async function printCheck(bookId) {
    const book = await DB.getBook(bookId), chapters = await DB.bookChapters(bookId);
    toast('Checking the pages…');
    let R; try { R = await printReport(book, chapters); } finally { hideToast(); }
    const bad = R.out.filter((x) => !x.ok);
    const v = await openDialog((done) => [h('h2', null, bad.length ? plural(bad.length, 'thing') + ' to look at before printing' : 'Ready to print'),
      h('div', { class: 'check-list' }, ...bad.concat(R.out.filter((x) => x.ok)).map((x) => h('div', { class: 'check-item' }, h('b', { class: x.ok ? 'ok' : 'bad' }, x.ok ? '✓ Good' : '! Look'), h('div', null, h('div', null, x.what), x.fix ? h('div', { class: 'sub' }, x.fix) : null)))),
      h('p', { class: 'sub' }, 'These are Amazon KDP’s and IngramSpark’s own numbers. Their sites check your file too. IngramSpark likes PDF/X files, which a browser can’t make; it usually takes a normal PDF.'),
      h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done('setup') }, 'Page setup'), h('button', { class: 'btn', onclick: () => done(null) }, 'Close'))]);
    if (v === 'setup' && await pageSetup(bookId)) printCheck(bookId);
  }
  async function coverCalculator(bookId) {
    const book = await DB.getBook(bookId);
    const s = Fmt.settings(book), P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    toast('Counting the pages…');
    let pages = 0;
    try { pages = await countPages(book); } finally { hideToast(); }
    const f3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
    await openDialog((done) => {
      const n = h('input', { class: 'field', type: 'number', min: '24', max: '900', value: String(pages), 'aria-label': 'Page count' });
      const paper = h('select', { class: 'field', 'aria-label': 'Paper' }, ...Object.entries(PAPERS).map(([k, [l]]) => h('option', { value: k }, l)));
      paper.value = 'cream';
      const out = h('div', { class: 'cover-out' });
      let last = null;
      const calc = () => {
        const pc = Math.max(1, parseInt(n.value, 10) || 0), t = PAPERS[paper.value][1];
        const spine = pc * t, W = 0.125 + P.w + spine + P.w + 0.125, H = P.h + 0.25;
        last = { pc, spine, W, H };
        const row = (k, v) => h('div', { class: 'cover-row' }, h('span', null, k), h('b', null, v));
        out.replaceChildren(
          row('Book size (trim)', P.w + '" × ' + P.h + '"'),
          row('Spine width', f3(spine) + '"  (' + (spine * 25.4).toFixed(1) + ' mm)'),
          row('Full cover, with bleed', f3(W) + '" × ' + f3(H) + '"'),
          row('At 300 DPI', Math.ceil(W * 300) + ' × ' + Math.ceil(H * 300) + ' pixels'),
          h('p', { class: 'sub' }, pc > 79 ? 'Room for spine text (Amazon prints spine text only on books over 79 pages). Keep it 0.0625" in from each spine edge.'
            : 'No spine text: Amazon prints spine text only on books over 79 pages.'),
          pc < 24 ? h('p', { class: 'sub' }, 'Amazon paperbacks need at least 24 pages.') : null);
      };
      n.oninput = calc; paper.onchange = calc; calc();
      const tpl = () => {
        const { spine, W, H } = last, D = 300;
        const c = document.createElement('canvas');
        c.width = Math.ceil(W * D); c.height = Math.ceil(H * D);
        const g = c.getContext('2d'), X = (inch) => Math.round(inch * D);
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = 'rgba(220,60,60,.18)'; // bleed: trimmed off
        g.fillRect(0, 0, c.width, X(0.125)); g.fillRect(0, c.height - X(0.125), c.width, X(0.125));
        g.fillRect(0, 0, X(0.125), c.height); g.fillRect(c.width - X(0.125), 0, X(0.125), c.height);
        g.fillStyle = 'rgba(60,120,220,.12)'; g.fillRect(X(0.125 + P.w), 0, X(spine), c.height); // spine
        g.strokeStyle = '#000'; g.lineWidth = 3;
        g.strokeRect(X(0.125), X(0.125), X(2 * P.w + spine), X(P.h)); // trim line
        g.beginPath(); g.moveTo(X(0.125 + P.w), 0); g.lineTo(X(0.125 + P.w), c.height); g.moveTo(X(0.125 + P.w + spine), 0); g.lineTo(X(0.125 + P.w + spine), c.height); g.stroke();
        g.setLineDash([24, 18]); g.strokeStyle = '#2a7a2a'; // safe area: keep words inside
        g.strokeRect(X(0.25), X(0.25), X(P.w - 0.25), X(P.h - 0.25));
        g.strokeRect(X(0.125 + P.w + spine + 0.125), X(0.25), X(P.w - 0.25), X(P.h - 0.25));
        g.setLineDash([]); g.fillStyle = '#333'; g.textAlign = 'center'; g.font = X(0.35) + 'px sans-serif';
        g.fillText('BACK', X(0.125 + P.w / 2), X(H / 2)); g.fillText('FRONT', X(0.125 + P.w * 1.5 + spine), X(H / 2));
        g.font = X(0.16) + 'px sans-serif';
        g.fillText(book.title + ' · ' + f3(W) + '" × ' + f3(H) + '" · spine ' + f3(spine) + '"', c.width / 2, X(0.45));
        g.fillText('Red = bleed (trimmed off) · Black = trim · Green dashes = keep words inside · Blue = spine', c.width / 2, c.height - X(0.35));
        g.save(); g.translate(X(0.125 + P.w + spine / 2), X(H / 2)); g.rotate(Math.PI / 2); g.fillText('SPINE', 0, X(0.06)); g.restore();
        c.toBlob((blob) => blob.arrayBuffer().then((buf) => download(safeName(book.title) + ' - cover template.png', new Uint8Array(buf), 'image/png')), 'image/png');
      };
      return [h('h2', null, 'Cover size'), h('p', { class: 'sub' }, 'For an Amazon paperback, at your Page setup size. Check the final numbers in Amazon\'s own cover calculator before printing.'),
        h('div', { class: 'two' }, h('div', null, h('label', { class: 'lbl' }, 'Pages'), n), h('div', null, h('label', { class: 'lbl' }, 'Paper'), paper)),
        out,
        h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: tpl }, 'Download a cover template'), h('button', { class: 'btn', onclick: () => done(null) }, 'Done'))];
    });
  }

  // ---- Audiobook draft: what a narrator reads, one file per chapter ----
  // Text a voice can read: no picture lines, footnote marks or formatting; scene breaks become a pause.
  const narrationText = (t) => speakable(String(t || '').split('\n').filter((l) => !Fmt.PIC_RE.test(l)).join('\n')
    .replace(Fmt.FN_RE, '').replace(/^\s*(\*\s*){3,}\s*$|^\s*#\s*$/gm, '\n')).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  // Pieces short enough for the phone's voice (it takes about 4,000 letters at a time), split between sentences.
  function narrationPieces(text, max = 3000) {
    const out = []; let cur = '';
    const add = (s) => { if (cur && cur.length + s.length + 1 > max) { out.push(cur.trim()); cur = ''; } cur += (cur ? ' ' : '') + s; };
    for (const para of text.split(/\n\s*\n/)) {
      for (const sen of para.match(/[^.!?…]+[.!?…]+["”’')\]]*|[^.!?…]+$/g) || []) {
        let x = sen.trim();
        while (x.length > max) { const cut = x.lastIndexOf(' ', max) > 0 ? x.lastIndexOf(' ', max) : max; add(x.slice(0, cut)); x = x.slice(cut).trim(); }
        if (x) add(x);
      }
      if (cur) cur += '\n\n';
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  // The whole book as tracks: opening credits, parts, chapters, closing credits.
  function audiobookTracks(book, chapters, narrator) {
    const s = Fmt.settings(book), d = Fmt.details(book), nums = Fmt.chapterNumbers(chapters);
    const by = d.author ? ' Written by ' + d.author + '.' : '';
    const tracks = [{ title: 'Opening credits', text: book.title + (d.subtitle ? ': ' + d.subtitle : '') + '.' + by + (narrator ? ' Narrated by ' + narrator + '.' : '') }];
    for (const c of chapters) {
      const n = nums.get(c.id);
      const head = c.part ? (c.title || 'Part') : [n ? 'Chapter ' + Fmt.numberWord(n) : '', c.title && !/^chapter\s+\S+$/i.test(c.title) ? c.title : ''].filter(Boolean).join('. ');
      const body = c.part ? '' : narrationText(c.body);
      if (!body && !c.part) continue;
      tracks.push({ title: c.part ? (c.title || 'Part') : n ? (c.title && !/^chapter\b/i.test(c.title) ? 'Chapter ' + n + ' - ' + c.title : c.title || 'Chapter ' + n) : c.title || 'Chapter', text: (head ? head + '.\n\n' : '') + body });
    }
    tracks.push({ title: 'Closing credits', text: 'The end. You have been listening to ' + book.title + '.' + by + (narrator ? ' Narrated by ' + narrator + '.' : '') });
    const pad = String(tracks.length - 1).length < 2 ? 2 : String(tracks.length - 1).length;
    tracks.forEach((t, i) => { t.file = String(i).padStart(pad, '0') + ' ' + safeName(t.title).replace(/-+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) + '.wav'; t.words = (t.text.match(/\S+/g) || []).length; });
    return tracks;
  }
  const hoursMins = (min) => { min = Math.max(1, Math.round(min)); return min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + (min % 60) + ' min'; };
  async function audiobook(bookId) {
    const book = await DB.getBook(bookId);
    const chapters = await DB.bookChapters(book.id);
    const canRecord = !!(self.AndroidApp && AndroidApp.audioChapter && Sync && Sync.call);
    const saved = (await DB.getSetting('audiobook')) || {};
    await openDialog((done) => {
      const narrator = h('input', { class: 'field', value: saved.narrator || '', placeholder: 'Leave empty to skip', 'aria-label': 'Narrated by' });
      const speed = h('select', { class: 'field', 'aria-label': 'Speed' }, ...[0.8, 0.9, 1, 1.1, 1.2].map((r) => h('option', { value: String(r) }, r === 1 ? 'Normal' : r < 1 ? 'Slower (' + r + ')' : 'Faster (' + r + ')')));
      speed.value = String(saved.rate || 1);
      const info = h('div', { class: 'cover-out' }), status = h('p', { class: 'audio-status', role: 'status' });
      let stopping = false, busy = false;
      const tracks = () => audiobookTracks(book, chapters, narrator.value.trim());
      const keep = () => DB.setSetting('audiobook', { narrator: narrator.value.trim(), rate: parseFloat(speed.value) || 1 });
      const show = () => {
        const t = tracks(), words = t.reduce((n, x) => n + x.words, 0), rate = parseFloat(speed.value) || 1;
        const row = (k, v) => h('div', { class: 'cover-row' }, h('span', null, k), h('b', null, v));
        info.replaceChildren(row('Sound files', String(t.length) + ' (credits + ' + (t.length - 2) + ')'), row('Words read', words.toLocaleString()),
          row('Listening time, about', hoursMins(words / (155 * rate))));
      };
      narrator.oninput = show; speed.onchange = show; show();
      const script = async () => {
        await keep();
        const t = tracks();
        const txt = book.title + ' — narration script\n' + '='.repeat(40) + '\n\n' + t.map((x) => '[' + x.file.replace(/\.wav$/, '') + ']  (' + x.words.toLocaleString() + ' words, about ' + hoursMins(x.words / 155) + ')\n\n' + x.text).join('\n\n\n') + '\n';
        download(safeName(book.title) + ' - narration script.txt', txt, 'text/plain');
      };
      const sample = async () => {
        const t = tracks(); const x = t[1] || t[0];
        try { await Speech.say(narrationPieces(x.text, 600)[0] || x.text, parseFloat(speed.value) || 1); } catch (e) { toast(e.message); }
      };
      const stopBtn = h('button', { class: 'btn secondary', style: 'display:none', onclick: () => { stopping = true; AndroidApp.audioStop(); status.textContent = 'Stopping…'; } }, 'Stop');
      const makeBtn = h('button', { class: 'btn', onclick: async () => {
        if (busy) return;
        await keep();
        const t = tracks(), rate = parseFloat(speed.value) || 1;
        busy = true; stopping = false; makeBtn.disabled = true; stopBtn.style.display = '';
        let place = '', made = 0;
        try {
          for (let i = 0; i < t.length && !stopping; i++) {
            status.textContent = 'Recording ' + (i + 1) + ' of ' + t.length + ': ' + t[i].title + '… Keep Fablesmith open.';
            place = await Sync.call('audioChapter', book.title, t[i].file, JSON.stringify(narrationPieces(t[i].text)), rate);
            made++;
          }
          status.textContent = stopping ? 'Stopped after ' + made + ' of ' + t.length + ' files. They are in ' + (place || 'Downloads') + '.'
            : 'Done: ' + made + ' sound files in ' + place + '.';
        } catch (e) {
          status.textContent = e.message === 'stopped' ? 'Stopped after ' + made + ' of ' + t.length + ' files.' + (place ? ' They are in ' + place + '.' : '') : 'Stopped: ' + e.message;
        } finally { busy = false; makeBtn.disabled = false; stopBtn.style.display = 'none'; }
      } }, 'Make the sound files');
      return [h('h2', null, 'Audiobook'),
        h('p', null, canRecord ? 'Records every chapter with this phone\'s own reading voice, one .wav file each, saved in Downloads › Fablesmith audiobook. Free, and nothing leaves your phone.'
          : 'Recording the voice to sound files works in the Fablesmith phone app (Book menu → Audiobook). Here you can download the narration script: every chapter cleaned up and ready to read aloud, with credits and times.'),
        h('p', null, 'This is a draft to listen to and check your book. Audible (ACX) only takes books read by a person; give your narrator the script.'),
        h('div', { class: 'two' }, h('div', null, h('label', { class: 'lbl' }, 'Narrated by'), narrator), h('div', null, h('label', { class: 'lbl' }, 'Speed'), speed)),
        info, status,
        h('div', { class: 'btns' },
          Speech.available() ? h('button', { class: 'btn secondary', onclick: sample }, 'Listen to a sample') : null,
          h('button', { class: 'btn secondary', onclick: script }, 'Download the narration script'),
          canRecord ? makeBtn : null, canRecord ? stopBtn : null,
          h('button', { class: 'btn', onclick: () => { if (busy) { stopping = true; AndroidApp.audioStop(); } Speech.stop(); done(null); } }, 'Done'))];
    });
    if (canRecord) try { AndroidApp.audioStop(); } catch (e) { /* nothing running */ }
    Speech.stop();
  }

  // ---- AI help (the writer's own AI account; see ai.js) ----
  const AI_SYSTEM = 'You help a fiction writer with their own book. The book and its world belong to the writer: follow their facts, names and style, ' +
    'and never invent facts that contradict the notes you are given. Their story may contain violence or dark themes; treat it as fiction. ' +
    'When you talk to the writer, use plain, clear words.';
  function aiBusy(text) {
    const el = h('div', { class: 'ai-busy', role: 'status' }, icon('spark'), ' ' + (text || 'Thinking…'));
    document.body.append(el);
    return () => el.remove();
  }
  async function aiCall(text, opts, quiet) {
    const stop = quiet ? () => {} : aiBusy(text);
    try { return await FableAI.ask(Object.assign({ system: AI_SYSTEM }, opts)); } catch (e) { toast(e.message); return null; } finally { stop(); }
  }
  async function aiSettings() {
    const on = FableAI.ownKey(), free = FableAI.free();
    const v = await openDialog((done) => {
      const lv = h('select', { class: 'field', 'aria-label': 'Quality' }, ...Object.entries(FableAI.LEVELS).map(([k, l]) => h('option', { value: k }, l)));
      lv.value = FableAI.level();
      lv.onchange = () => FableAI.setLevel(lv.value);
      const key = h('input', { class: 'field', type: 'password', placeholder: 'Paste a key (sk-ant-… or sk-or-…)', autocomplete: 'off', 'aria-label': 'AI key' });
      return [h('h2', null, 'AI help'),
        free ? h('p', null, h('b', null, 'You are using the website\'s free AI. '), 'It costs nothing, needs you to be signed in to the website, and has a limit each day. Your words are sent to it only when you ask for help. It is a smaller AI: for the best writing, connect your own account below.') : null,
        h('p', null, on ? 'Connected to ' + FableAI.providerName() + '. It uses your own AI account, so you pay the AI company directly for what you use (usually a few cents a request). Your key stays on this device only.'
          : 'AI help uses your own AI account, so you pay the AI company directly for what you use (usually a few cents a request). Your key stays on this device only: it is never synced or put in backups. Your book is sent to the AI only when you ask for help.'),
        ...(free ? [] : [h('label', { class: 'lbl' }, 'Quality'), lv]),
        ...(on ? [] : [
          h('button', { class: 'btn wide', onclick: () => done('openrouter') }, icon('spark'), ' Connect with OpenRouter (sign in, nothing to copy)'),
          h('label', { class: 'lbl' }, 'Or paste a key from console.anthropic.com or openrouter.ai'), key]),
        h('div', { class: 'btns' },
          on ? h('button', { class: 'btn secondary', onclick: () => done('forget') }, 'Disconnect')
            : h('button', { class: 'btn secondary', onclick: () => done('paste:' + key.value) }, 'Save key'),
          h('button', { class: 'btn', onclick: () => done(null) }, 'Done'))].filter(Boolean);
    });
    if (v === 'openrouter') { try { await FableAI.connectOpenRouter(); } catch (e) { toast('OpenRouter sign-in can\'t start here. Paste a key instead.'); } }
    else if (v === 'forget') { FableAI.forget(); toast('AI help disconnected. The key was removed from this device.'); }
    else if (v && v.startsWith('paste:')) {
      const k = v.slice(6).trim();
      if (k.length < 20) { toast('That doesn\'t look like a whole key. Copy it again.'); return; }
      FableAI.setKey(/^sk-or-/.test(k) ? 'openrouter' : 'anthropic', k);
      toast('AI help is connected.');
    }
  }
  async function aiReady() { if (FableAI.connected()) return true; await aiSettings(); return FableAI.connected(); }
  const clip = (t, n) => (t.length > n ? t.slice(0, n) + '\n[…]' : t);

  // ---- Screenplay production (production.js has the logic) ----
  async function sceneNumbers(bookId) {
    const book = await DB.getBook(bookId), P = book.production || {};
    const parts = await DB.bookChapters(bookId), all = Production.scenes(parts), numbered = all.filter((x) => x.num).length;
    const act = await openDialog((done) => [h('h2', null, 'Scene numbers'),
      h('p', null, all.length + ' scenes, ' + numbered + ' numbered. ' + (P.locked ? 'Numbers are locked: scenes keep their numbers, and new ones get in-between numbers like 12A, the way a production does.' : 'Numbers are written into the script and shown in both margins of the pages.')),
      h('p', { class: 'sub' }, 'Lock the numbers once people start planning the shoot, so scene 12 stays scene 12.'),
      h('div', { class: 'btns' },
        numbered ? h('button', { class: 'btn secondary', onclick: () => done('remove') }, 'Take the numbers off') : null,
        h('button', { class: 'btn secondary', onclick: () => done('lock') }, P.locked ? 'Unlock' : 'Lock the numbers'),
        h('button', { class: 'btn', onclick: () => done('number') }, P.locked ? 'Number the new scenes' : numbered ? 'Renumber 1, 2, 3…' : 'Number the scenes'))]);
    if (!act) return false;
    if (act === 'lock') {
      if (!P.locked && numbered < all.length) await applyNumbers(parts, false);
      await DB.updateBook(bookId, { production: Object.assign({}, P, { locked: !P.locked }) });
      toast(P.locked ? 'Scene numbers unlocked.' : 'Scene numbers locked.');
      return true;
    }
    if (act === 'remove' && !(await confirmBox({ title: 'Take the scene numbers off?', message: 'The breakdown and schedule use them, so those will not match until you number the scenes again.', ok: 'Take them off' }))) return false;
    const n = await applyNumbers(parts, act === 'number' && P.locked, act === 'remove');
    if (act === 'remove') await DB.updateBook(bookId, { production: Object.assign({}, P, { locked: false }) });
    toast(act === 'remove' ? 'Scene numbers taken off.' : n ? plural(n, 'scene') + ' numbered.' : 'Every scene already has its number.');
    return true;
  }
  async function applyNumbers(parts, locked, remove) {
    const r = Production.numberScenes(parts, locked, remove);
    for (const id in r.bodies) { const c = parts.find((p) => p.id === id); await DB.addSnapshot(c, 'scene numbers'); await DB.updateChapter(id, { body: r.bodies[id] }); }
    return r.added;
  }
  async function revisions(bookId) {
    const book = await DB.getBook(bookId), P = book.production || {}, rev = P.rev;
    const next = rev ? Math.min(rev.n + 1, Production.COLORS.length - 1) : 1;
    const swatch = (n) => h('span', { class: 'rev-swatch', style: 'background:' + Production.COLORS[n][1] });
    let tint = P.tint !== false;
    const act = await openDialog((done) => [h('h2', null, 'Revisions'),
      rev ? h('p', null, swatch(rev.n), ' ', Production.COLORS[rev.n][0] + ' revision since ' + new Date(rev.date).toLocaleDateString() + '. Lines changed since then have a * in the right margin, and their pages say "' + Production.COLORS[rev.n][0].toUpperCase() + ' REVISION".')
        : h('p', null, 'Start a revision when the script goes out to others. From then on, every new or changed line gets a * in the margin, and changed pages are marked with the revision colour (White, then Blue, Pink, Yellow, Green, Goldenrod…), the way studios do it.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: tint, onchange: (e) => { tint = e.target.checked; } }), ' Colour the changed pages in Page view and PDF'),
      h('p', null, P.lock ? 'The pages are locked: page 12 stays page 12, and added words go on 12A, 12B…' : 'Lock the pages when paper copies are out: page 12 then stays page 12, and added words go on 12A, 12B…'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn secondary', onclick: () => done('lock') }, P.lock ? 'Unlock the pages' : 'Lock the pages'),
        rev && P.lock ? h('button', { class: 'btn secondary', onclick: () => done('changed') }, 'Print only the changed pages') : null,
        rev ? h('button', { class: 'btn secondary', onclick: () => done('stop') }, 'Stop marking changes') : null,
        h('button', { class: 'btn secondary', onclick: () => done('save') }, 'Close'),
        h('button', { class: 'btn', onclick: () => done('start') }, swatch(next), ' Start the ' + Production.COLORS[next][0] + ' revision'))]);
    if (!act) return false;
    if (act === 'lock') { await toggleLock(bookId); return true; }
    if (act === 'changed') { await exportPdf(bookId, { changed: true }); return false; }
    const np = Object.assign({}, P, { tint });
    if (act === 'start' && P.lock) np.lock = await pageLock(book); // the pages as they are now, A pages included
    if (act === 'start') {
      const base = {};
      for (const c of await DB.bookChapters(bookId)) base[c.id] = c.body || '';
      np.rev = { n: next, date: Date.now() }; np.base = base;
      toast(Production.COLORS[next][0] + ' revision started: changes from now on are marked.');
    } else if (act === 'stop') { np.rev = null; np.base = null; toast('Changes are no longer marked.'); }
    await DB.updateBook(bookId, { production: np });
    return true;
  }
  let prodTab = 'breakdown';
  async function showProduction(bookId, token) {
    const book = await DB.getBook(bookId);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/scripts') }); view.replaceChildren(h('div', { class: 'notice' }, 'This screenplay no longer exists.')); return; }
    setBar({ title: 'Production', back: () => goBack(bookHash(book.id)) });
    const parts = await DB.bookChapters(book.id);
    if (stale(token)) return;
    const P = Object.assign({ tags: {}, days: [], perDay: 5 }, book.production || {});
    const list = Production.scenes(parts), byNum = new Map(list.filter((x) => x.num).map((x) => [x.num, x]));
    const save = () => DB.updateBook(book.id, { production: Object.assign({}, book.production || {}, { tags: P.tags, days: P.days, perDay: P.perDay, cast: P.cast, crew: P.crew, info: P.info, budget: P.budget, start: P.start, off: P.off }), quiet: true });
    const E = Production.eighthsText;
    const open = (sc) => { jumpTo = { id: sc.chId, at: sc.at }; nav(writeHash(sc.chId)); };
    view.className = 'report-main prod-main';
    const C = { book, P, list, byNum, save, E, draw: () => draw() };
    const tabs = h('div', { class: 'prod-tabs', role: 'tablist' });
    const body = h('div', { class: 'prod-body' });
    const tab = (id, label) => h('button', { class: 'prod-tab' + (prodTab === id ? ' on' : ''), role: 'tab', 'aria-selected': String(prodTab === id), onclick: () => { prodTab = id; draw(); } }, label);
    const strip = (sc) => h('span', { class: 'prod-strip', style: 'background:' + Production.stripColor(sc) });
    function draw() {
      tabs.replaceChildren(tab('breakdown', 'Breakdown'), tab('schedule', 'Shooting schedule'), tab('cast', 'Cast'), tab('calls', 'Call sheets'), tab('budget', 'Budget'), tab('reports', 'Reports'));
      if (!list.length) { body.replaceChildren(h('p', { class: 'notice' }, 'This screenplay has no scene headings yet (INT. or EXT. lines).')); return; }
      if (!byNum.size) {
        body.replaceChildren(h('div', { class: 'notice' }, h('p', null, 'Production planning works from scene numbers, so scene 12 means the same scene to everyone.'),
          h('button', { class: 'btn', onclick: async () => { await applyNumbers(parts, false); route(); } }, 'Number the scenes')));
        return;
      }
      const missing = list.filter((x) => !x.num).length;
      const warn = missing ? h('p', { class: 'prod-warn' }, plural(missing, 'scene') + ' without a number (added since numbering). ', h('button', { class: 'btn secondary small', onclick: async () => { await applyNumbers(parts, !!P.locked); route(); } }, 'Number them')) : null;
      if (prodTab === 'breakdown') body.replaceChildren(warn || '', breakdown());
      else if (prodTab === 'schedule') body.replaceChildren(warn || '', schedule());
      else if (prodTab === 'cast') body.replaceChildren(warn || '', castTab(C));
      else if (prodTab === 'calls') body.replaceChildren(warn || '', callTab(C));
      else if (prodTab === 'budget') body.replaceChildren(budgetTab(C));
      else body.replaceChildren(reports());
    }
    function breakdown() {
      const tagged = (num) => (P.tags[num] = P.tags[num] || {});
      const total = list.reduce((n, x) => n + x.eighths, 0);
      return h('div', null, h('p', { class: 'rp-help' }, list.length + ' scenes, about ' + E(total) + ' pages. Write each thing once per scene, separated by commas. Words in CAPITALS in the action are offered below each scene.'),
        ...list.filter((x) => x.num).map((sc) => {
          const t = tagged(sc.num), inputs = {};
          let timer = 0;
          const field = ([k, label]) => h('label', { class: 'prod-field' }, h('span', null, label),
            (inputs[k] = h(k === 'notes' ? 'textarea' : 'input', { class: 'field', value: t[k] || '', 'aria-label': label + ' for scene ' + sc.num, oninput: (e) => { t[k] = e.target.value; clearTimeout(timer); timer = setTimeout(save, 500); } })));
          const used = new Set(Object.values(t).join(',').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean));
          const sugg = sc.caps.filter((w) => !used.has(w));
          return h('details', { class: 'prod-scene' },
            h('summary', null, strip(sc), h('b', { class: 'prod-num' }, sc.num), h('span', { class: 'prod-head' }, sc.heading), h('span', { class: 'prod-len' }, E(sc.eighths) + ' pg'),
              h('span', { class: 'prod-cast' }, sc.cast.length ? 'Cast: ' + sc.cast.join(', ') : 'No speaking cast')),
            h('div', { class: 'prod-grid' }, ...Production.CATS.map(field)),
            sugg.length ? h('div', { class: 'prod-sugg' }, h('span', null, 'Add as a prop: '), ...sugg.map((w) => h('button', { class: 'chip', onclick: (e) => {
              const v = inputs.props.value.trim(); inputs.props.value = (v ? v + ', ' : '') + w.toLowerCase(); t.props = inputs.props.value; e.target.remove(); save();
            } }, w.toLowerCase()))) : null,
            h('button', { class: 'btn secondary small', onclick: () => open(sc) }, 'Open this scene'));
        }));
    }
    function schedule() {
      const placed = new Set(P.days.flatMap((d) => d.scenes));
      P.days.forEach((d) => { d.scenes = d.scenes.filter((n) => byNum.has(n)); });
      const free = list.filter((x) => x.num && !placed.has(x.num)).map((x) => x.num);
      const move = (num, to) => { P.days.forEach((d) => { d.scenes = d.scenes.filter((n) => n !== num); }); if (to >= 0 && P.days[to]) P.days[to].scenes.push(num); save(); draw(); };
      const shift = (d, i, dir) => { const j = i + dir; if (j < 0 || j >= d.scenes.length) return; [d.scenes[i], d.scenes[j]] = [d.scenes[j], d.scenes[i]]; save(); draw(); };
      const row = (num, d, i, dayIdx) => {
        const sc = byNum.get(num);
        const sel = h('select', { class: 'field small', 'aria-label': 'Move scene ' + num, onchange: (e) => move(num, +e.target.value) },
          h('option', { value: '-1' }, 'Not scheduled'), ...P.days.map((x, k) => h('option', { value: String(k), selected: k === dayIdx }, 'Day ' + (k + 1))));
        return h('div', { class: 'prod-row', draggable: 'true', style: 'background:' + Production.stripColor(sc), 'data-num': num, ondragstart: (e) => e.dataTransfer.setData('text/plain', num) },
          h('b', { class: 'prod-num' }, num), h('span', { class: 'prod-ie' }, sc.ie), h('span', { class: 'prod-head' }, sc.place), h('span', { class: 'prod-time' }, sc.time),
          h('span', { class: 'prod-len' }, E(sc.eighths)), h('span', { class: 'prod-cast' }, sc.cast.join(', ')),
          d ? h('span', { class: 'prod-move' }, h('button', { class: 'icon-btn small', 'aria-label': 'Earlier', onclick: () => shift(d, i, -1) }, '↑'), h('button', { class: 'icon-btn small', 'aria-label': 'Later', onclick: () => shift(d, i, 1) }, '↓')) : null, sel);
      };
      const drop = (to) => ({ ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); const n = e.dataTransfer.getData('text/plain'); if (byNum.has(n)) move(n, to); } });
      return h('div', null,
        h('div', { class: 'prod-tools' },
          h('label', null, 'Pages a day ', h('input', { class: 'field small', type: 'number', min: '0.5', max: '20', step: '0.5', value: String(P.perDay), style: 'width:5em', onchange: (e) => { P.perDay = Math.max(0.5, +e.target.value || 5); save(); } })),
          h('button', { class: 'btn', onclick: async () => {
            if (P.days.length && !(await confirmBox({ title: 'Arrange the schedule again?', message: 'Scenes are grouped by place, then inside or outside, then day or night. Your current days are replaced.', ok: 'Arrange' }))) return;
            P.days = Production.autoSchedule(list, P.perDay); save(); draw();
          } }, 'Arrange by location'),
          h('button', { class: 'btn secondary', onclick: () => { P.days.push({ scenes: [], note: '' }); save(); draw(); } }, 'Add a shoot day'),
          P.days.length ? h('label', null, 'First day ', h('input', { class: 'field small', type: 'date', value: P.start || '', 'aria-label': 'First shoot day', onchange: (e) => { P.start = e.target.value; if (P.start) Production.fillDates(P.days, P.start, P.off || [0, 6]); save(); draw(); } })) : null,
          P.days.length ? h('label', null, 'Days off ', h('select', { class: 'field small', 'aria-label': 'Days off', onchange: (e) => { P.off = e.target.value ? e.target.value.split(',').map(Number) : []; if (P.start) Production.fillDates(P.days, P.start, P.off); save(); draw(); } }, ...[['0,6', 'Saturday and Sunday'], ['0', 'Sunday'], ['', 'None']].map(([v, t]) => h('option', { value: v, selected: v === (P.off || [0, 6]).join(',') }, t)))) : null),
        h('p', { class: 'rp-help' }, 'Strip colours: white inside by day, yellow outside by day, blue inside at night, green outside at night. Drag a strip onto a day, or use its list.'),
        ...P.days.map((d, k) => {
          const pages = d.scenes.reduce((n, x) => n + byNum.get(x).eighths, 0), cast = [...new Set(d.scenes.flatMap((x) => byNum.get(x).cast))];
          return h('section', Object.assign({ class: 'prod-day' }, drop(k)),
            h('div', { class: 'prod-dayhead' }, h('b', null, 'Day ' + (k + 1) + (d.date ? ' · ' + dayDate(d) : '')), h('span', null, E(pages) + ' pages · ' + plural(d.scenes.length, 'scene')), h('span', { class: 'prod-cast' }, cast.length ? 'Cast: ' + cast.join(', ') : ''),
              h('input', { class: 'field small', placeholder: 'Note', value: d.note || '', 'aria-label': 'Note for day ' + (k + 1), onchange: (e) => { d.note = e.target.value; save(); } }),
              h('button', { class: 'icon-btn small', 'aria-label': 'Remove day ' + (k + 1), title: 'Remove this day (its scenes go back to Not scheduled)', onclick: () => { P.days.splice(k, 1); save(); draw(); } }, '✕')),
            ...d.scenes.map((n, i) => row(n, d, i, k)));
        }),
        h('section', Object.assign({ class: 'prod-day prod-free' }, drop(-1)), h('div', { class: 'prod-dayhead' }, h('b', null, 'Not scheduled'), h('span', null, plural(free.length, 'scene'))), ...free.map((n) => row(n, null, 0, -1))));
    }
    function reports() {
      const name = safeName(book.title);
      const cats = Production.CATS;
      const sceneRows = () => [['Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Cast'], ...list.filter((x) => x.num).map((x) => [x.num, x.ie, x.place, x.time, E(x.eighths), x.cast.join(', ')])];
      const breakRows = () => [['Scene', 'Heading', 'Pages', 'Cast', ...cats.map((c) => c[1])], ...list.filter((x) => x.num).map((x) => [x.num, x.heading, E(x.eighths), x.cast.join(', '), ...cats.map((c) => ((P.tags[x.num] || {})[c[0]] || ''))])];
      const schedRows = () => { const r = [['Day', 'Note', 'Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Cast']]; P.days.forEach((d, k) => d.scenes.forEach((n) => { const x = byNum.get(n); if (x) r.push([k + 1, d.note || '', n, x.ie, x.place, x.time, E(x.eighths), x.cast.join(', ')]); })); return r; };
      const castRows = () => {
        const cast = [...new Set(list.flatMap((x) => x.cast))];
        return [['Cast', ...P.days.map((d, k) => 'Day ' + (k + 1)), 'Days'], ...cast.map((c) => { const on = P.days.map((d) => d.scenes.some((n) => (byNum.get(n) || { cast: [] }).cast.includes(c)) ? 'W' : ''); return [c, ...on, on.filter(Boolean).length]; })];
      };
      const thingRows = () => {
        const m = new Map();
        list.forEach((x) => cats.forEach(([k, label]) => { if (k === 'notes') return; String((P.tags[x.num] || {})[k] || '').split(',').map((v) => v.trim()).filter(Boolean).forEach((v) => { const key = label + '|' + v.toLowerCase(); const e = m.get(key) || { label, v, scenes: [] }; e.scenes.push(x.num); m.set(key, e); }); }));
        return [['Kind', 'Item', 'Scenes'], ...[...m.values()].sort((a, b) => a.label.localeCompare(b.label) || a.v.localeCompare(b.v)).map((e) => [e.label, e.v, e.scenes.join(' ')])];
      };
      const dl = (label, sub, file, rows) => h('button', { class: 'prod-report', onclick: () => download(name + ' - ' + file + '.csv', Production.csv(rows()), 'text/csv') }, h('b', null, label), h('span', null, sub));
      return h('div', null, h('p', { class: 'rp-help' }, 'Each list downloads as a spreadsheet file (.csv) that opens in Excel, Google Sheets or Numbers.'),
        h('div', { class: 'prod-reports' },
          dl('Scene list', 'Every scene with its place, time of day, length and cast', 'scene list', sceneRows),
          dl('Breakdown sheets', 'Every scene with everything tagged in it', 'breakdown', breakRows),
          dl('Shooting schedule', 'Shoot days in order, with notes', 'shooting schedule', schedRows),
          dl('Cast by day', 'Which actors work which days (W = working)', 'cast by day', castRows),
          P.days.length ? dl('Day out of days', 'When each actor starts, works, holds and finishes', 'day out of days', () => { const names = prodCastNames(C); return doodRows(C, names, Production.dayOutOfDays(P.days, byNum, names)); }) : null,
          dl('Props and other things', 'Each prop, costume, vehicle… and the scenes that need it', 'things to get', thingRows)),
        h('button', { class: 'btn', onclick: () => printSchedule() }, 'Print or save the shooting schedule as PDF'));
    }
    function printSchedule() {
      const old = document.getElementById('print-root'); if (old) old.remove();
      const oldStyle = document.getElementById('print-page'); if (oldStyle) oldStyle.remove();
      document.head.append(h('style', { id: 'print-page' }, '@page { size: 11in 8.5in; margin: 0.5in; }'));
      const root = h('div', { id: 'print-root', class: 'prod-print' }, h('h1', null, book.title + ' – Shooting schedule'),
        ...P.days.map((d, k) => h('table', null, h('caption', null, 'Day ' + (k + 1) + (d.note ? ' – ' + d.note : '') + ' – ' + E(d.scenes.reduce((n, x) => n + (byNum.get(x) || { eighths: 0 }).eighths, 0)) + ' pages'),
          h('tr', null, ...['Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Cast'].map((x) => h('th', null, x))),
          ...d.scenes.filter((n) => byNum.has(n)).map((n) => { const x = byNum.get(n); return h('tr', { style: 'background:' + Production.stripColor(x) }, ...[n, x.ie, x.place, x.time, E(x.eighths), x.cast.join(', ')].map((v) => h('td', null, v))); }))));
      document.body.append(root);
      const after = () => { root.remove(); const st = document.getElementById('print-page'); if (st) st.remove(); window.removeEventListener('afterprint', after); };
      window.addEventListener('afterprint', after);
      if (self.AndroidApp && AndroidApp.printPdf) AndroidApp.printPdf(safeName(book.title) + ' schedule', 11, 8.5);
      else if (self.WriterDesktop && WriterDesktop.printPdf) WriterDesktop.printPdf(safeName(book.title) + ' schedule');
      else window.print();
    }
    view.replaceChildren(h('div', { class: 'rp-head' }, h('h1', null, book.title), h('p', { class: 'rp-help' }, 'Breakdown, shooting schedule and production lists, worked out from the scene headings and the script.')), tabs, body);
    draw();
  }

  // ---- Sharing: a reading link on the website (window.FABLE_SHARE is set only where a server can keep it) ----
  async function shareCall(method, path, body) {
    const S = window.FABLE_SHARE;
    try {
      const r = await fetch(S.api + path, { method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      return Object.assign({ ok: r.ok, status: r.status }, j);
    } catch (e) { return { ok: false, error: 'No internet connection. Try again when you are online.' }; }
  }
  async function shareBook(bookId) {
    const S = window.FABLE_SHARE, book = await DB.getBook(bookId);
    const list = await shareCall('GET', '');
    if (list.status === 401) { toast('Sign in to the website first to share a book.'); if (S.signin) location.href = S.signin; return; }
    if (!list.ok) { toast(list.error || 'Sharing is not available right now.'); return; }
    let mine = (list.items || []).find((x) => x.book === book.id) || null;
    const pack = async () => {
      const chapters = await DB.bookChapters(book.id), d = Fmt.details(book);
      return { book: book.id, title: book.title || 'Untitled', author: d.author || (await DB.getSetting('authorName')) || '',
        chapters: chapters.map((c) => c.part ? { part: true, title: c.title || '' } : { title: c.title || '', text: c.body || '' }) };
    };
    await openDialog((done) => {
      const box = h('div');
      const linkOf = (x) => new URL(S.reader + '#' + x.id, location.href).href;
      const paint = () => {
        if (!mine) {
          box.replaceChildren(h('p', null, 'Make a private link to "' + (book.title || 'Untitled') + '". Anyone with the link can read the book. It is not listed anywhere or shown to search engines.'),
            h('p', { class: 'sub' }, 'Words only: pictures and notes from your vault are not included. Later changes are not shared until you tap Update.'),
            h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn', onclick: make }, 'Make the link')));
        } else {
          const url = linkOf(mine);
          box.replaceChildren(h('p', null, 'Anyone with this link can read the book:'),
            h('input', { class: 'field share-link', readonly: '', value: url, onfocus: (e) => e.target.select() }),
            h('p', { class: 'sub' }, 'Shared ' + new Date(mine.updated).toLocaleString() + ' · read ' + (mine.views || 0) + (mine.views === 1 ? ' time' : ' times')),
            h('div', { class: 'btns' },
              h('button', { class: 'btn secondary', onclick: stop }, 'Stop sharing'),
              h('button', { class: 'btn secondary', onclick: make }, 'Update with my latest changes'),
              h('button', { class: 'btn secondary', onclick: () => window.open(url, '_blank') }, 'Open'),
              h('button', { class: 'btn', onclick: () => copyText(url) }, 'Copy link')));
        }
      };
      const make = async () => {
        toast('Sharing…');
        const r = await shareCall('POST', '', await pack());
        hideToast();
        if (!r.ok) { toast(r.error || 'Could not share the book.'); return; }
        mine = r.share; paint(); toast('Your reading link is ready.');
      };
      const stop = async () => {
        if (!confirm('Stop sharing? The link will stop working for everyone.')) return;
        const r = await shareCall('DELETE', '/' + encodeURIComponent(mine.id));
        if (!r.ok) { toast(r.error || 'Could not stop sharing.'); return; }
        mine = null; paint(); toast('Sharing stopped.');
      };
      paint();
      return [h('h2', null, 'Share a reading link'), box];
    });
  }

  // ---- Revision report: the whole book's numbers for revising (see report.js) ----
  async function showReport(bookId, token) {
    const book = await DB.getBook(bookId);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/') }); view.replaceChildren(h('div', { class: 'notice' }, 'This book no longer exists.')); return; }
    setBar({ title: 'Revision report', back: () => goBack(bookHash(book.id)) });
    view.replaceChildren(h('div', { class: 'notice' }, 'Reading the whole book…'));
    const chapters = (await DB.bookChapters(book.id)).filter((c) => !c.part);
    if (stale(token)) return;
    const R = Report.analyze(chapters);
    const pct = (x) => Math.round(x * 100) + '%';
    const one = (x) => (Math.round(x * 10) / 10).toString();
    const open = (id, at) => { jumpTo = { id, at: at || 0 }; nav(writeHash(id)); };
    const level = (g) => (g < 6 ? 'very easy' : g < 9 ? 'easy, like most popular novels' : g < 12 ? 'medium' : g < 15 ? 'harder' : 'hard');
    const stat = (label, value, note) => h('div', { class: 'rp-stat' }, h('div', { class: 'rp-v' }, value), h('div', { class: 'rp-l' }, label), note ? h('div', { class: 'rp-n' }, note) : null);
    const bar = (frac, cls) => h('span', { class: 'rp-bar ' + (cls || '') }, h('span', { style: 'width:' + Math.max(2, Math.min(100, Math.round(frac * 100))) + '%' }));
    const section = (title, help, ...kids) => h('section', { class: 'rp-sec' }, ...[h('h2', null, title), help ? h('p', { class: 'rp-help' }, help) : null, ...kids].filter(Boolean));
    const kinds = Revise.KINDS;
    const people = forBook(await DB.listNoteMeta(), book).filter((m) => !m.deleted && m.type === 'character');
    if (stale(token)) return;
    const V = Report.voices(chapters, people); V.all = Report.lines(chapters, people);
    const readLines = async (p) => {
      const l = await openDialog((done) => [h('h2', null, p.name), h('p', { class: 'sub' }, plural(p.all.length, 'line') + (p.all.length > 400 ? '. The first 400:' : '. Tap one to open it in the chapter.')),
        h('div', { class: 'ai-findings' }, ...p.all.slice(0, 400).map((x) => h('button', { type: 'button', class: 'ai-finding', onclick: () => done(x) }, '“' + x.text + '”'))),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Close'))]);
      if (l) open(l.id, l.s);
    };
    const maxAvg = Math.max(25, ...R.chapters.map((c) => c.avg));
    const maxHist = Math.max(1, ...R.hist);
    const histLabels = ['1–5', '6–10', '11–15', '16–20', '21–25', '26–30', '31–35', '36–40', '41+'];
    view.className = 'report-main';
    view.replaceChildren(
      h('div', { class: 'rp-head' }, h('h1', null, book.title), h('p', { class: 'rp-help' }, 'Everything here is worked out on this device. Numbers are a guide, not rules: your book, your call.')),
      h('div', { class: 'rp-stats' },
        stat('words', fmt(R.words)), stat('chapters', String(R.chapters.length)), stat('sentences', fmt(R.sentences)),
        stat('words per sentence', one(R.avg), R.avg > 20 ? 'on the long side' : R.avg < 10 ? 'short and quick' : 'a comfortable mix'),
        stat('reading level (grade)', one(Math.max(0, R.grade)), level(R.grade)),
        stat('dialogue', pct(R.dialogue), 'of the words are inside quotes')),
      section('Chapter by chapter', 'Tap a chapter to open it. Bars help you spot a chapter that is much slower, wordier or quieter than the rest.',
        h('div', { class: 'rp-table-wrap' }, h('table', { class: 'rp-table' },
          h('thead', null, h('tr', null, h('th', null, 'Chapter'), h('th', null, 'Words'), h('th', null, 'Words per sentence'), h('th', null, 'Dialogue'), h('th', null, 'Grade'),
            ...Object.keys(kinds).map((k) => h('th', { title: kinds[k].tip }, kinds[k].label)))),
          h('tbody', null, ...R.chapters.map((c, i) => h('tr', { class: 'rp-row', tabindex: '0', onclick: () => open(c.id), onkeydown: (e) => { if (e.key === 'Enter') open(c.id); } },
            h('td', { class: 'rp-name' }, (i + 1) + '. ' + (c.title || 'Chapter ' + (i + 1))),
            h('td', null, fmt(c.words)),
            h('td', null, bar(c.avg / maxAvg), ' ', one(c.avg)),
            h('td', null, bar(c.dialogue, 'dlg'), ' ', pct(c.dialogue)),
            h('td', null, one(Math.max(0, c.grade))),
            ...Object.keys(kinds).map((k) => h('td', { class: c.counts[k] && c.words && c.counts[k] * 1000 / c.words > 8 ? 'rp-hot' : '' }, String(c.counts[k] || 0))))))))),
      section('Who says what', 'How each character talks. Worked out from "Mara said", the action beside a line, and people taking turns, so a few lines can land on the wrong person. Tap a name to read only their lines, out loud if you can: do they sound like themselves?',
        V.people.length ? h('div', { class: 'rp-table-wrap' }, h('table', { class: 'rp-table voices' },
          h('thead', null, h('tr', null, ...['Character', 'Lines', 'Words', 'Words per sentence', 'Asks', 'Exclaims', 'Short forms (don’t, I’m)', 'Words they lean on'].map((x) => h('th', null, x)))),
          h('tbody', null, ...V.people.slice(0, 40).map((p) => h('tr', { class: 'rp-row', tabindex: '0', onclick: () => readLines(p), onkeydown: (e) => { if (e.key === 'Enter') readLines(p); } },
            h('td', { class: 'rp-name' }, p.name), h('td', null, fmt(p.lines)), h('td', null, fmt(p.words)), h('td', null, one(p.per)), h('td', null, pct(p.asks)), h('td', null, pct(p.shouts)), h('td', null, pct(p.short)), h('td', { class: 'voice-own' }, p.own.join(', ') || '—')))))) : h('p', null, 'No dialogue found yet.'),
        ...V.alike.map(([a, b]) => h('p', { class: 'voice-alike' }, h('b', null, a + ' and ' + b + ' talk a lot alike. '), 'Same sentence length, questions and short forms. If that isn’t on purpose, give one of them a habit of their own.')),
        V.unsure ? h('p', { class: 'rp-help' }, plural(V.unsure, 'line') + ' of ' + fmt(V.total) + ' couldn’t be matched to anyone. A reader may wonder who is talking there too.') : null,
        V.unsure ? h('button', { class: 'text-btn', onclick: () => readLines({ name: 'Nobody named', all: V.all.filter((l) => !l.who) }) }, 'Show those lines') : null),
      section('Sentence lengths', 'A mix of short and long sentences keeps the reader moving. A tall bar on one side means many sentences are about the same length.',
        h('div', { class: 'rp-hist' }, ...R.hist.map((n, i) => h('div', { class: 'rp-col' }, h('div', { class: 'rp-colbar', style: 'height:' + Math.round(n / maxHist * 100) + '%' }), h('div', { class: 'rp-coln' }, String(n)), h('div', { class: 'rp-coll' }, histLabels[i] + ' words'))))),
      section('How sentences start', 'If many sentences start with the same word ("He", "She", "The"), try starting some differently.',
        h('div', { class: 'rp-list' }, ...R.starts.map((x) => h('div', { class: 'rp-li' }, h('b', null, x.word[0].toUpperCase() + x.word.slice(1)), ' ', bar(x.share * 4), ' ' + pct(x.share) + ' of sentences', x.share > 0.15 ? h('span', { class: 'rp-warn' }, ' — a lot') : null)))),
      section('Most-used words', 'Your most frequent words, leaving out small ones like "the" and "said". Character names belong here; other words near the top may be leaning too hard.',
        h('div', { class: 'rp-cloud' }, ...R.top.map(([w, n]) => h('span', { class: 'rp-word' }, w, h('small', null, ' ' + n))))),
      section('Repeated phrases', 'The same three words used again and again. Tap one to see the first time it appears.',
        R.phrases.length ? h('div', { class: 'rp-list' }, ...R.phrases.map((p) => h('button', { class: 'rp-li rp-go', onclick: () => open(p.at.id, p.at.s) }, h('b', null, '"' + p.text + '"'), ' × ' + p.n, h('span', { class: 'rp-where' }, ' first in ' + (p.at.title || 'a chapter')))))
          : h('p', null, 'No phrase comes up three times or more. Nice.')),
      section('Clichés', 'Well-worn phrases readers have seen many times. Tap one to open it in your chapter.',
        R.cliches.length ? h('div', { class: 'rp-list' }, ...R.cliches.slice(0, 60).map((x) => h('button', { class: 'rp-li rp-go', onclick: () => open(x.id, x.s) }, h('b', null, '"' + x.text + '"'), h('span', { class: 'rp-where' }, ' in ' + (x.title || 'a chapter')))))
          : h('p', null, 'No common clichés found.')),
      section('Longest sentences', 'Long sentences are fine on purpose. Tap one to look at it again.',
        h('div', { class: 'rp-list' }, ...R.longest.map((x) => h('button', { class: 'rp-li rp-go rp-long', onclick: () => open(x.id, x.s) }, h('b', null, x.words + ' words'), h('span', { class: 'rp-where' }, ' in ' + (x.title || 'a chapter')), h('span', { class: 'rp-quote' }, x.text.length > 220 ? x.text.slice(0, 220) + '…' : x.text))))),
      section('All the checks', 'Totals for the whole book. Open a chapter and turn on Revise mode to see each one underlined.',
        h('div', { class: 'rp-list' }, ...Object.keys(kinds).map((k) => h('div', { class: 'rp-li' }, h('b', null, kinds[k].label + ': ' + (R.checks[k] || 0)), h('span', { class: 'rp-where' }, ' ' + kinds[k].tip)))))
    );
  }

  // ---- Screenplay production, part two: locked pages, cast, call sheets, budget (sums in production.js) ----
  // Lays the script out off the screen; fn gets the finished pages.
  async function scriptPages(book, fn, opts) {
    const root = h('div', { style: 'position:absolute;left:-99999px;top:0;width:2000px' });
    document.body.append(root);
    try {
      const L = scriptPaginator(book, root, Object.assign({ scale: 1 }, opts));
      root.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      await L.run(L.steps(await DB.bookChapters(book.id)));
      return fn(L.pages.filter((p) => !p.title && p.el != null));
    } finally { root.remove(); }
  }
  // Remembers where every page begins now, and the words it was measured with.
  async function pageLock(book) {
    const base = {};
    for (const c of await DB.bookChapters(book.id)) base[c.id] = c.body || '';
    return { base, date: Date.now(), starts: await scriptPages(book, (pages) => pages.map((p) => ({ label: p.label, ch: p.ch, i: p.el, o: p.off || 0 }))) };
  }
  async function toggleLock(bookId) {
    const book = await DB.getBook(bookId), P = book.production || {};
    if (P.lock && !(await confirmBox({ title: 'Unlock the pages?', message: 'Pages are numbered 1, 2, 3 again, so page 12 may not be the page 12 people have on paper.', ok: 'Unlock' }))) return;
    if (!P.lock) toast('Locking the pages…');
    const lock = P.lock ? null : await pageLock(book);
    await DB.updateBook(bookId, { production: Object.assign({}, P, { lock }) });
    toast(lock ? plural(lock.starts.length, 'page') + ' locked. What no longer fits on page 12 goes on 12A.' : 'Pages unlocked.');
  }

  // Print or save as PDF: a landscape or upright letter page.
  function printProd(name, nodes, wide) {
    const old = document.getElementById('print-root'); if (old) old.remove();
    const oldStyle = document.getElementById('print-page'); if (oldStyle) oldStyle.remove();
    document.head.append(h('style', { id: 'print-page' }, '@page { size: ' + (wide ? '11in 8.5in' : '8.5in 11in') + '; margin: 0.5in; }'));
    const root = h('div', { id: 'print-root', class: 'prod-print' }, ...nodes);
    document.body.append(root);
    const after = () => { root.remove(); const st = document.getElementById('print-page'); if (st) st.remove(); window.removeEventListener('afterprint', after); };
    window.addEventListener('afterprint', after);
    if (self.AndroidApp && AndroidApp.printPdf) AndroidApp.printPdf(name, wide ? 11 : 8.5, wide ? 8.5 : 11);
    else if (self.WriterDesktop && WriterDesktop.printPdf) WriterDesktop.printPdf(name);
    else window.print();
  }
  const prodTable = (head, rows, cls) => h('table', { class: cls || null }, h('tr', null, ...head.map((x) => h('th', null, x))), ...rows.map((r) => h('tr', null, ...r.map((v) => h('td', null, v == null ? '' : String(v))))));
  const dayDate = (d) => (d.date ? new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '');
  const money = (n) => Math.round(n).toLocaleString('en-US');

  // C: { book, P, list, byNum, save, draw, E } from showProduction.
  const prodCastNames = (C) => { C.P.cast = Production.castIds(C.list, C.P.cast); return [...new Set(C.list.flatMap((x) => x.cast))].sort((a, b) => C.P.cast[a].id - C.P.cast[b].id); };
  function prodInput(obj, key, label, save, o) {
    const i = h((o && o.area) ? 'textarea' : 'input', Object.assign({ class: 'field', value: obj[key] == null ? '' : String(obj[key]), 'aria-label': label, onchange: () => { obj[key] = o && o.type === 'number' ? Math.max(0, +i.value || 0) : i.value; save(); if (o && o.after) o.after(); } }, o && o.type ? { type: o.type } : null, o && o.placeholder ? { placeholder: o.placeholder } : null, o && o.type === 'number' ? { min: '0', step: 'any' } : null));
    return i;
  }
  const prodField = (label, input) => h('label', { class: 'prod-field' }, h('span', null, label), input);

  function castTab(C) {
    const { P, list, byNum, save, draw } = C, names = prodCastNames(C), dood = Production.dayOutOfDays(P.days, byNum, names);
    const setId = (name, v) => { const n = Math.max(1, Math.round(+v || 0)), other = names.find((x) => x !== name && P.cast[x].id === n); if (other) P.cast[other].id = P.cast[name].id; P.cast[name].id = n; save(); draw(); };
    return h('div', null, h('p', { class: 'rp-help' }, 'Everyone who speaks, with a cast number. The numbers go on the call sheets and the day out of days. Whoever is in the most scenes starts as 1; change a number and the two trade places.'),
      h('div', { class: 'prod-scroll' }, h('table', { class: 'prod-table' }, h('tr', null, ...['No.', 'Character', 'Actor', 'Phone or email', 'Pay a day', 'Scenes', 'Days'].map((x) => h('th', null, x))),
        ...names.map((n, k) => { const c = P.cast[n]; return h('tr', null,
          h('td', null, h('input', { class: 'field small prod-id', type: 'number', min: '1', value: String(c.id), 'aria-label': 'Cast number of ' + n, onchange: (e) => setId(n, e.target.value) })), h('td', null, h('b', null, n)),
          h('td', null, prodInput(c, 'actor', 'Actor playing ' + n, save)), h('td', null, prodInput(c, 'phone', 'Contact for ' + n, save)), h('td', null, prodInput(c, 'rate', 'Pay a day for ' + n, save, { type: 'number' })),
          h('td', null, String(list.filter((x) => x.cast.includes(n)).length)), h('td', null, dood[k].work + (dood[k].hold ? ' + ' + dood[k].hold + ' hold' : ''))); }))),
      h('h2', null, 'Day out of days'), h('p', { class: 'rp-help' }, 'SW starts work, W works, H on hold, WF finishes, SWF works a single day.'),
      P.days.length ? h('div', null, h('div', { class: 'prod-scroll' }, doodTable(C, names, dood, 'prod-table prod-dood')), h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => printProd(safeName(C.book.title) + ' day out of days', [h('h1', null, C.book.title + ' – Day out of days'), doodTable(C, names, dood)], true) }, 'Print or save as PDF')))
        : h('p', { class: 'notice' }, 'Make the shooting schedule first. Then this shows who works on which day.'));
  }
  const doodRows = (C, names, dood) => [['No.', 'Character', ...C.P.days.map((d, k) => 'Day ' + (k + 1) + (d.date ? ' (' + new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) + ')' : '')), 'Work', 'Hold', 'Total'], ...names.map((n, k) => [C.P.cast[n].id, n, ...dood[k].codes, dood[k].work, dood[k].hold, dood[k].work + dood[k].hold])];
  const doodTable = (C, names, dood, cls) => { const [head, ...rows] = doodRows(C, names, dood); return prodTable(head, rows, cls); };

  // ---- Call sheets ----
  let callDay = 0;
  function callTab(C) {
    const { P, save, draw, byNum } = C;
    if (!P.days.length) return h('p', { class: 'notice' }, 'Make the shooting schedule first. Each shoot day then gets its call sheet here.');
    callDay = Math.min(callDay, P.days.length - 1);
    const d = P.days[callDay], I = (P.info = P.info || {}); P.crew = P.crew || []; d.calls = d.calls || {};
    const names = prodCastNames(C), today = names.filter((n) => d.scenes.some((x) => (byNum.get(x) || { cast: [] }).cast.includes(n)));
    const f = (obj, key, label, o) => prodField(label, prodInput(obj, key, label, () => { save(); show(); }, o));
    const preview = h('div', { class: 'prod-print call-sheet' }), show = () => preview.replaceChildren(...callSheet(C, callDay, names));
    const crew = h('div');
    const drawCrew = () => crew.replaceChildren(...P.crew.map((m, i) => h('div', { class: 'crew-row' }, ...[['dept', 'Department'], ['job', 'Job'], ['name', 'Name'], ['phone', 'Phone or email'], ['call', 'Call time, if different']].map(([k, l]) => prodInput(m, k, l + ' of crew member ' + (i + 1), () => { save(); show(); }, { placeholder: l })), h('button', { class: 'icon-btn small', 'aria-label': 'Remove crew member ' + (i + 1), onclick: () => { P.crew.splice(i, 1); save(); drawCrew(); show(); } }, '✕'))),
      h('button', { class: 'btn secondary small', onclick: () => { P.crew.push({ dept: (P.crew[P.crew.length - 1] || {}).dept || '', job: '', name: '', phone: '', call: '' }); save(); drawCrew(); } }, 'Add a crew member'));
    drawCrew(); show();
    return h('div', null,
      h('div', { class: 'prod-tools' }, h('label', null, 'Shoot day ', h('select', { class: 'field small', 'aria-label': 'Shoot day', onchange: (e) => { callDay = +e.target.value; draw(); } }, ...P.days.map((x, k) => h('option', { value: String(k), selected: k === callDay }, 'Day ' + (k + 1) + (x.date ? ', ' + x.date : ''))))),
        h('button', { class: 'btn', onclick: () => printProd(safeName(C.book.title) + ' call sheet day ' + (callDay + 1), callSheet(C, callDay, names)) }, 'Print or save as PDF')),
      h('div', { class: 'prod-grid' }, f(d, 'date', 'Date', { type: 'date' }), f(d, 'call', 'General crew call', { type: 'time' }), f(d, 'shoot', 'First shot', { type: 'time' }), f(d, 'wrap', 'Planned finish', { type: 'time' }),
        f(d, 'place', 'Location and address', { area: true }), f(d, 'parking', 'Parking and base camp', { area: true }), f(d, 'hospital', 'Nearest hospital: name, address, phone', { area: true }), f(d, 'weather', 'Weather, sunrise and sunset'), f(d, 'safety', 'Safety notes', { area: true }), f(d, 'note', 'Other notes', { area: true })),
      today.length ? h('details', { class: 'prod-scene', open: true }, h('summary', null, h('b', null, 'Cast call times')), h('div', { class: 'prod-grid' }, ...today.map((n) => prodField(P.cast[n].id + '. ' + n, h('span', { class: 'call-times' }, ...[['pickup', 'Pick up'], ['makeup', 'Makeup'], ['set', 'On set']].map(([k, l]) => { const o = (d.calls[n] = d.calls[n] || {}); return h('span', null, l, prodInput(o, k, l + ' time for ' + n, () => { save(); show(); }, { type: 'time' })); })))))) : null,
      h('details', { class: 'prod-scene' }, h('summary', null, h('b', null, 'Company and crew (the same on every call sheet)')), h('div', { class: 'prod-grid' }, f(I, 'company', 'Production company'), f(I, 'producer', 'Producer'), f(I, 'director', 'Director'), f(I, 'ad', 'Assistant director and phone'), f(I, 'office', 'Office phone or email')), h('div', { class: 'crew-list' }, crew)),
      h('h2', null, 'The call sheet'), h('div', { class: 'prod-scroll' }, preview));
  }
  const clock = (t) => { const m = /^(\d\d):(\d\d)/.exec(t || ''); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : t || ''; };
  function callSheet(C, k, names) {
    const { P, byNum, E, book } = C, d = P.days[k], I = P.info || {}, next = P.days[k + 1];
    const scs = d.scenes.map((n) => byNum.get(n)).filter(Boolean), ids = (x) => x.cast.map((n) => P.cast[n].id).sort((a, b) => a - b).join(', ');
    const dood = new Map(Production.dayOutOfDays(P.days, byNum, names).map((r) => [r.name, r.codes[k]]));
    const line = (label, v) => (v ? h('div', null, h('b', null, label + ' '), v) : null);
    const need = Production.CATS.filter(([c]) => c !== 'notes').map(([c, label]) => [label, [...new Set(scs.flatMap((x) => String((P.tags[x.num] || {})[c] || '').split(',').map((v) => v.trim()).filter(Boolean)))].join(', ')]).filter((x) => x[1]);
    const scene = (x) => [x.num, x.ie + ' ' + x.place, x.time, E(x.eighths), ids(x)];
    const depts = [...new Set((P.crew || []).filter((m) => m.name || m.job).map((m) => m.dept || 'Crew'))];
    return [
      h('div', { class: 'cs-top' }, h('div', null, line('', I.company), line('Producer', I.producer), line('Director', I.director), line('Assistant director', I.ad), line('Office', I.office)),
        h('div', { class: 'cs-title' }, h('h1', null, book.title), h('div', null, 'CALL SHEET'), h('div', { class: 'cs-call' }, clock(d.call) || 'Call time to come'), h('div', null, 'General crew call')),
        h('div', null, h('b', null, 'Day ' + (k + 1) + ' of ' + P.days.length), h('div', null, dayDate(d)), line('First shot', clock(d.shoot)), line('Planned finish', clock(d.wrap)), line('Weather', d.weather))),
      h('div', { class: 'cs-where' }, line('Location:', d.place), line('Parking:', d.parking), line('Nearest hospital:', d.hospital || 'not filled in yet')),
      prodTable(['Scene', 'Set', 'Time', 'Pages', 'Cast'], [...scs.map(scene), ['', 'Total', '', E(scs.reduce((n, x) => n + x.eighths, 0)), '']]),
      prodTable(['No.', 'Character', 'Actor', 'Status', 'Pick up', 'Makeup', 'On set'], names.filter((n) => /W/.test(dood.get(n))).map((n) => { const t = (d.calls || {})[n] || {}; return [P.cast[n].id, n, P.cast[n].actor || '', dood.get(n), clock(t.pickup), clock(t.makeup), clock(t.set)]; })),
      need.length ? prodTable(['Needed today', ''], need) : null,
      d.safety ? h('div', { class: 'cs-where' }, line('Safety:', d.safety)) : null, d.note ? h('div', { class: 'cs-where' }, line('Notes:', d.note)) : null,
      ...depts.map((dep) => prodTable([dep, 'Name', 'Contact', 'Call'], P.crew.filter((m) => (m.dept || 'Crew') === dep && (m.name || m.job)).map((m) => [m.job, m.name, m.phone, clock(m.call) || m.call || clock(d.call)]))),
      next ? h('div', null, h('b', null, 'Next: day ' + (k + 2) + (next.date ? ', ' + dayDate(next) : '')), prodTable(['Scene', 'Set', 'Time', 'Pages', 'Cast'], next.scenes.map((n) => byNum.get(n)).filter(Boolean).map(scene))) : null,
    ].filter(Boolean);
  }

  // ---- Budget ----
  function budgetTab(C) {
    const { P, save, draw, byNum } = C, B = (P.budget = P.budget || Production.newBudget()), names = prodCastNames(C);
    const R = Production.budget(B, Production.dayOutOfDays(P.days, byNum, names), P.cast), redo = { after: draw };
    const num = (o, k, l) => prodInput(o, k, l, save, Object.assign({ type: 'number' }, redo));
    const groups = [...new Set(B.lines.map((l) => l.group))];
    const rows = () => [['Group', 'Item', 'How many', 'Unit', 'Price', 'Total'], ...R.pay.map((r) => ['Cast', r.name, r.days, 'days', r.rate, r.total]), ...R.lines.filter((l) => l.total || l.unit).map((l) => [l.group, l.name, l.qty, l.unit, l.rate, l.total]), ['', 'Payroll costs, ' + (B.fringe || 0) + '%', '', '', '', Math.round(R.fringe)], ['', 'Subtotal', '', '', '', Math.round(R.sub)], ['', 'Just in case, ' + (B.extra || 0) + '%', '', '', '', Math.round(R.extra)], ['', 'TOTAL', '', '', '', Math.round(R.total)]];
    return h('div', null, h('p', { class: 'rp-help' }, 'A budget for a short or a small film. Cast pay comes from the Cast tab and the schedule: work days and hold days. For everything else, fill in how many and what each one costs.'),
      h('div', { class: 'prod-total' }, h('span', null, 'Total'), h('b', null, money(R.total))),
      h('div', { class: 'prod-tools' }, h('label', null, 'Payroll costs on people, % ', num(B, 'fringe', 'Payroll costs percent')), h('label', null, 'Just in case, % ', num(B, 'extra', 'Just in case percent'))),
      h('div', { class: 'prod-scroll' }, h('table', { class: 'prod-table' },
        h('tr', null, ...['Cast', 'Days', '', 'Pay a day', '', 'Total', ''].map((x) => h('th', null, x))),
        ...R.pay.map((r) => h('tr', null, ...[r.name, r.days, 'days', money(r.rate), '', money(r.total), ''].map((v) => h('td', null, String(v))))),
        ...groups.flatMap((g) => [h('tr', null, ...[g, 'How many', 'Unit', 'Price', 'A person?', 'Total', ''].map((x) => h('th', null, x))),
          ...B.lines.map((l, i) => [l, i]).filter(([l]) => l.group === g).map(([l, i]) => h('tr', null, h('td', null, prodInput(l, 'name', 'Item ' + (i + 1), save)), h('td', null, num(l, 'qty', 'How many: ' + l.name)), h('td', null, prodInput(l, 'unit', 'Unit: ' + l.name, save, { placeholder: 'days, weeks…' })), h('td', null, num(l, 'rate', 'Price: ' + l.name)),
            h('td', null, h('input', { type: 'checkbox', checked: !!l.people, 'aria-label': l.name + ' is paid to a person', onchange: (e) => { l.people = e.target.checked; save(); draw(); } })), h('td', null, h('b', null, money(R.lines[i].total))),
            h('td', null, h('button', { class: 'icon-btn small', 'aria-label': 'Remove ' + l.name, onclick: () => { B.lines.splice(i, 1); save(); draw(); } }, '✕')))),
          h('tr', null, h('td', { colspan: '7' }, h('button', { class: 'btn secondary small', onclick: () => { let at = B.lines.length; B.lines.forEach((l, i) => { if (l.group === g) at = i + 1; }); B.lines.splice(at, 0, { group: g, name: 'New item', qty: 1, unit: '', rate: 0, people: false }); save(); draw(); } }, 'Add an item')))]))),
      h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => download(safeName(C.book.title) + ' - budget.csv', Production.csv(rows()), 'text/csv') }, 'Download as a spreadsheet'),
        h('button', { class: 'btn', onclick: () => { const [head, ...body] = rows(); printProd(safeName(C.book.title) + ' budget', [h('h1', null, C.book.title + ' – Budget'), prodTable(head, body.map((r) => r.map((v, i) => (i > 3 && typeof v === 'number' ? money(v) : v))))]); } }, 'Print or save as PDF')));
  }

  // ---- Scenes: cards for the parts of a chapter between scene breaks ----
  // One line for a scene: color, name, where it stands, point of view, words.
  function sceneLine(sc, people, onclick) {
    const st = STATUS[sc.status || ''] || STATUS[''];
    return h('button', { class: 'scene-line', style: sc.color ? '--cc:' + sc.color : '', onclick, title: sc.summary || 'Scene card' },
      h('span', { class: 'sl-name' }, sc.name),
      sc.status ? h('span', { class: 'status-pill', style: '--st:' + st[1] }, st[0]) : null,
      sc.pov && people.get(sc.pov) ? h('span', { class: 'sl-pov' }, icon('person'), people.get(sc.pov)) : null,
      sc.labels ? h('span', { class: 'sl-labels' }, sc.labels) : null,
      h('span', { class: 'sl-words' }, plural(sc.words, 'word')));
  }
  // The scene card editor. opts.open(at) opens the scene (default: go to the writing page).
  // Returns 'saved', 'open' or null.
  async function editScene(chapterId, index, opts = {}) {
    const ch = await DB.getChapter(chapterId);
    if (!ch) return null;
    const book = await DB.getBook(ch.book_id);
    const sc = Scenes.list(ch)[index];
    if (!sc) return null;
    const people = forBook(await DB.listNoteMeta(), book).filter((m) => (m.type || 'note') === 'character').sort((a, b) => a.title.localeCompare(b.title));
    const res = await openDialog((done) => {
      const title = h('input', { class: 'field', value: sc.title, placeholder: sc.name, 'aria-label': 'Scene title' });
      const sum = h('textarea', { class: 'field', rows: 3, placeholder: 'What happens in this scene' });
      sum.value = sc.summary;
      const pov = h('select', { class: 'field', 'aria-label': 'Point of view' }, h('option', { value: '' }, 'Not set'),
        ...people.map((m) => h('option', { value: m.id }, m.title)));
      pov.value = people.some((m) => m.id === sc.pov) ? sc.pov : '';
      const labels = h('input', { class: 'field', value: sc.labels, placeholder: 'e.g. flashback, subplot, fight', 'aria-label': 'Labels' });
      let status = sc.status, color = sc.color;
      const stRow = h('div', { class: 'chips' }, ...Object.keys(STATUS).map((k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === status), onclick: (e) => { status = k; stRow.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }, STATUS[k][0])));
      const colRow = h('div', { class: 'swatches' }, ...CARD_COLORS.map((col) => h('button', { type: 'button', class: 'swatch' + (col === color ? ' on' : ''), style: col ? 'background:' + col : '', 'aria-label': col ? 'Color' : 'No color', onclick: (e) => { color = col; colRow.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === e.currentTarget)); } }, col ? '' : '∅')));
      return [h('h2', null, 'Scene ' + (index + 1) + ' card'), h('p', { class: 'sub' }, (ch.title || 'This chapter') + ' · ' + plural(sc.words, 'word')),
        h('label', { class: 'lbl' }, 'Title'), title, h('label', { class: 'lbl' }, 'Summary'), sum,
        h('label', { class: 'lbl' }, 'Where it stands'), stRow,
        h('label', { class: 'lbl' }, 'Point of view'), pov,
        h('label', { class: 'lbl' }, 'Labels'), labels,
        h('label', { class: 'lbl' }, 'Color label'), colRow,
        h('div', { class: 'btns' },
          h('button', { class: 'btn secondary', onclick: () => done({ open: true }) }, 'Open scene'),
          h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
          h('button', { class: 'btn', onclick: () => done({ title: title.value.trim(), summary: sum.value.trim(), status, pov: pov.value, labels: labels.value.trim(), color }) }, 'Save'))];
    });
    if (!res) return null;
    if (res.open) {
      if (opts.open) opts.open(sc.s); else { jumpTo = { id: chapterId, at: sc.s }; nav(writeHash(chapterId)); }
      return 'open';
    }
    const fresh = await DB.getChapter(chapterId);
    const cards = Scenes.align(fresh.scenes, fresh.body);
    if (!cards[index]) return null;
    Object.assign(cards[index], res);
    await DB.updateChapter(chapterId, { scenes: cards, noCount: true });
    return 'saved';
  }

  async function showBoard(bookId, token) {
    const [book, chapters] = await Promise.all([DB.getBook(bookId), DB.listChapters(bookId)]);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/') }); return; }
    setBar({ title: 'Outline · ' + book.title, back: () => goBack(bookHash(bookId)),
      actions: [iconBtn('timeline', 'Story timeline', () => nav('#/timeline/' + encodeURIComponent(bookId)))] });
    const grid = h('div', { class: 'board' });
    const bodies = new Map((await DB.bookChapters(bookId)).map((c) => [c.id, c]));
    const people = new Map((await DB.listNoteMeta()).map((m) => [m.id, m.title]));
    if (stale(token)) return;
    const counts = {};
    for (const c of chapters) if (!c.part) counts[c.status || ''] = (counts[c.status || ''] || 0) + 1;
    const nums = numbering(chapters);
    const summary = h('div', { class: 'board-sum' }, ...Object.keys(STATUS).filter((k) => counts[k]).map((k) => h('span', { class: 'status-pill', style: '--st:' + STATUS[k][1] }, STATUS[k][0] + ' · ' + counts[k])),
      h('span', { class: 'sub' }, 'Drag a card by its handle to move the chapter. Tap a card to edit its summary, or a scene to edit its scene card.'));
    function card(c, i) {
      if (c.part) {
        const handle = h('button', { class: 'card-grip', 'aria-label': 'Move "' + (c.title || 'Part') + '" (drag, or use arrow keys)', title: 'Drag to move' }, icon('grip'));
        const el = h('div', { class: 'board-card part-card', 'data-id': c.id },
          h('button', { class: 'bc-body', onclick: async () => { const t = await askText({ title: 'Rename part', value: c.title }); if (t != null) { await DB.updateChapter(c.id, { title: t }); route(); } } },
            h('div', { class: 'bc-title' }, icon('book'), ' ', c.title || 'Untitled part')), handle);
        drag(handle, el);
        return el;
      }
      const st = STATUS[c.status || ''] || STATUS[''];
      const scenes = Scenes.list(bodies.get(c.id) || c);
      const handle = h('button', { class: 'card-grip', 'aria-label': 'Move "' + chapterName(c, i) + '" (drag, or use arrow keys)', title: 'Drag to move' }, icon('grip'));
      const el = h('div', { class: 'board-card', 'data-id': c.id, style: c.color ? '--cc:' + c.color : '' },
        h('div', { class: 'bc-top' }, h('span', { class: 'bc-num' }, String(nums[i])), h('span', { class: 'status-pill', style: '--st:' + st[1] }, st[0]), handle),
        h('button', { class: 'bc-body', onclick: () => editCard(c) },
          h('div', { class: 'bc-title' }, c.title || 'Untitled chapter'),
          c.summary ? h('p', { class: 'bc-sum' }, c.summary) : h('p', { class: 'bc-sum empty-sum' }, 'Tap to add a one-line summary'),
          h('div', { class: 'bc-foot' }, plural(c.words, 'word') + (scenes.length > 1 ? ' · ' + plural(scenes.length, 'scene') : ''))),
        scenes.length > 1 || scenes.some(Scenes.hasInfo) ? h('div', { class: 'bc-scenes' }, ...scenes.map((sc) => sceneLine(sc, people, async () => { if (await editScene(c.id, sc.index) === 'saved') route(); }))) : null);
      drag(handle, el);
      handle.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const sib = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? el.previousElementSibling : el.nextElementSibling;
        if (!sib) return;
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') grid.insertBefore(el, sib); else grid.insertBefore(sib, el);
        handle.focus(); commit();
      });
      return el;
    }
    // Drag: the card follows your finger or mouse; the others make room.
    function drag(handle, el) {
      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('dragging');
        const move = (ev) => {
          const over = document.elementFromPoint(ev.clientX, ev.clientY);
          const target = over && over.closest('.board-card');
          if (target && target !== el) {
            const r = target.getBoundingClientRect();
            const after = ev.clientY > r.top + r.height / 2 || (Math.abs(ev.clientY - (r.top + r.height / 2)) < r.height / 3 && ev.clientX > r.left + r.width / 2);
            grid.insertBefore(el, after ? target.nextSibling : target);
          }
          if (ev.clientY < 80) window.scrollBy(0, -12); else if (ev.clientY > innerHeight - 60) window.scrollBy(0, 12);
        };
        // Listen on the whole window: moving the card in the page would drop a pointer capture.
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); el.classList.remove('dragging'); commit(); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
      });
    }
    async function commit() {
      const ids = [...grid.querySelectorAll('.board-card')].map((x) => x.dataset.id);
      if (ids.join() === chapters.map((c) => c.id).join()) return;
      await DB.reorderChapters(bookId, ids);
      const by = new Map(chapters.map((c) => [c.id, c]));
      chapters.splice(0, chapters.length, ...ids.map((x) => by.get(x)));
      grid.querySelectorAll('.bc-num').forEach((n, i) => { n.textContent = String(i + 1); });
    }
    async function editCard(c) {
      const res = await openDialog((done) => {
        const title = h('input', { class: 'field', value: c.title || '', placeholder: 'Chapter title' });
        const sum = h('textarea', { class: 'field', rows: 3, placeholder: 'What happens in this chapter, in a line or two' });
        sum.value = c.summary || '';
        let status = c.status || '', color = c.color || '';
        const stRow = h('div', { class: 'chips' }, ...Object.keys(STATUS).map((k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === status), onclick: (e) => { status = k; stRow.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === e.currentTarget))); } }, STATUS[k][0])));
        const colRow = h('div', { class: 'swatches' }, ...CARD_COLORS.map((col) => h('button', { type: 'button', class: 'swatch' + (col === color ? ' on' : ''), style: col ? 'background:' + col : '', 'aria-label': col ? 'Color' : 'No color', onclick: (e) => { color = col; colRow.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('on', x === e.currentTarget)); } }, col ? '' : '∅')));
        return [h('h2', null, 'Chapter card'), title, sum, h('label', { class: 'lbl' }, 'Where it stands'), stRow, h('label', { class: 'lbl' }, 'Color label'), colRow,
          h('div', { class: 'btns' },
            h('button', { class: 'btn secondary', onclick: () => done({ open: true }) }, 'Open chapter'),
            h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
            h('button', { class: 'btn', onclick: () => done({ title: title.value, summary: sum.value.trim(), status, color }) }, 'Save'))];
      });
      if (!res) return;
      if (res.open) { nav(writeHash(c.id)); return; }
      await DB.updateChapter(c.id, res);
      route();
    }
    view.className = 'board-main';
    view.replaceChildren(summary, grid);
    grid.replaceChildren(...chapters.map(card));
  }

  // ---- Story timeline (#/timeline/:bookId): what happens when ----
  // Cover maker (cover.js)
  async function showCover(bookId, token) {
    const book = await DB.getBook(bookId);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/') }); return; }
    setBar({ title: 'Cover maker', back: () => goBack('#/book/' + encodeURIComponent(bookId)) });
    view.className = 'cover-view';
    await FableCover.show(view, book, {
      h, toast, hideToast, openDialog, download, safeName, resizeImage, countPages, PAPERS, aiReady, aiSettings,
      setLeave: (fn) => { leave = fn; },
    });
  }
  async function showTimeline(bookId, token) {
    const [book, allCh, allMetas] = await Promise.all([DB.getBook(bookId), DB.listChapters(bookId), DB.listNoteMeta()]);
    const metas = forBook(allMetas, book);
    const chapters = allCh.filter((c) => !c.part);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/') }); return; }
    let events = (await DB.getSetting('timeline:' + bookId)) || [];
    const matcher = Links.build(metas);
    const metaById = new Map(metas.map((m) => [m.id, m]));
    setBar({ title: 'Timeline · ' + book.title, back: () => goBack(bookHash(bookId)) });
    const save = () => DB.setSetting('timeline:' + bookId, events);
    const list = h('div', { class: 'tl' });
    function render() {
      if (!events.length) {
        list.replaceChildren(h('div', { class: 'empty small' }, icon('timeline'), h('h2', null, 'Map out what happens when'),
          h('p', null, 'Add the events of your story in order: what happened before the book starts, what happens in each chapter, flashbacks too. Names from your vault are linked automatically.')));
        return;
      }
      list.replaceChildren(...events.map((ev, i) => {
        const who = [...new Set(Links.findLinks(matcher, ev.title + '\n' + (ev.detail || '')).map((r) => r.id))].map((x) => metaById.get(x)).filter(Boolean);
        const ch = chapters.find((c) => c.id === ev.chapterId);
        return h('div', { class: 'tl-item' },
          h('div', { class: 'tl-dot' }),
          h('div', { class: 'tl-card' },
            ev.when ? h('div', { class: 'tl-when' }, ev.when) : null,
            h('div', { class: 'tl-title' }, ev.title),
            ev.detail ? h('p', { class: 'tl-detail' }, ev.detail) : null,
            h('div', { class: 'conn-list' },
              ch ? h('button', { class: 'chip', onclick: () => nav(writeHash(ch.id)) }, icon('book'), chapterName(ch, chapters.indexOf(ch))) : null,
              ...who.map((m) => h('button', { class: 'chip', onclick: () => nav('#/entry/' + encodeURIComponent(m.id)) }, m.title))),
            h('div', { class: 'tl-btns' },
              h('button', { class: 'icon-btn', 'aria-label': 'Earlier', disabled: i === 0, onclick: () => { [events[i - 1], events[i]] = [events[i], events[i - 1]]; save(); render(); } }, icon('upc')),
              h('button', { class: 'icon-btn', 'aria-label': 'Later', disabled: i === events.length - 1, onclick: () => { [events[i + 1], events[i]] = [events[i], events[i + 1]]; save(); render(); } }, icon('downc')),
              h('button', { class: 'text-btn', onclick: () => edit(ev) }, 'Edit'))));
      }));
    }
    async function edit(ev) {
      const res = await openDialog((done) => {
        const when = h('input', { class: 'field', value: (ev && ev.when) || '', placeholder: 'When? e.g. Day 1, dawn · Spring 1862 · Ten years earlier' });
        const title = h('input', { class: 'field', value: (ev && ev.title) || '', placeholder: 'What happens' });
        const detail = h('textarea', { class: 'field', rows: 3, placeholder: 'More detail (optional)' });
        detail.value = (ev && ev.detail) || '';
        const chSel = h('select', { class: 'field' }, h('option', { value: '' }, 'Not in a chapter (backstory, off the page)'),
          ...chapters.map((c, i) => h('option', { value: c.id, selected: ev && ev.chapterId === c.id }, chapterName(c, i))));
        return [h('h2', null, ev ? 'Edit event' : 'Add an event'),
          h('label', { class: 'lbl' }, 'When'), when, h('label', { class: 'lbl' }, 'What happens'), title, detail,
          h('label', { class: 'lbl' }, 'Chapter'), chSel,
          h('div', { class: 'btns' },
            ev ? h('button', { class: 'btn secondary danger-text', onclick: () => done({ remove: true }) }, 'Delete') : null,
            h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
            h('button', { class: 'btn', onclick: () => { if (!title.value.trim()) { title.focus(); return; } done({ when: when.value.trim(), title: title.value.trim(), detail: detail.value.trim(), chapterId: chSel.value }); } }, 'Save'))];
      });
      if (!res) return;
      if (res.remove) events = events.filter((x) => x !== ev);
      else if (ev) Object.assign(ev, res);
      else {
        // New events go after the last event in the same chapter (or at the end).
        const after = res.chapterId ? events.map((x) => x.chapterId).lastIndexOf(res.chapterId) : -1;
        const item = Object.assign({ id: DB.uid() }, res);
        if (after >= 0) events.splice(after + 1, 0, item); else events.push(item);
      }
      events = events.slice(); save(); render();
    }
    view.className = 'timeline-main';
    view.replaceChildren(h('div', { class: 'btn-row tl-top' }, h('button', { class: 'btn', onclick: () => edit(null) }, icon('plus'), 'Add an event')), list);
    render();
  }

  // ---- Entry editor (a full screen on phones, inside the right-hand panel on computers) ----
  let focusEntry = null;

  // opts: { panel, onBack, onChange, isStale }. Returns { stop } (saves pending changes).
  // ---- Vault helpers: pictures, key facts, connections ----
  // Shrink a picture to at most 800 pixels so it stays small (it lives inside the entry).
  function resizeImage(file, max = 800) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That picture could not be opened.')); };
      img.src = url;
    });
  }
  // "Age: 30" style lines in an entry's details that have something filled in.
  const keyFacts = (body) => String(body || '').split('\n').map((l) => /^([^:\n]{1,28}):[ \t]*(\S.*)$/.exec(l)).filter(Boolean).map((m) => [m[1].trim(), m[2].trim()]);
  // ---- Facts that change over time ----
  // A change says "from this chapter on, <label> is <value>" (hair turns white in chapter 12).
  // factsAt gives the key facts as they stand at a chapter: changes in earlier chapters of the
  // same book, or in earlier books of the same series, are applied in story order.
  async function storyOrder() {
    const books = await DB.listBooks();
    const pos = new Map(); // chapter id -> { book, i, title }
    const bookOf = new Map(books.map((b) => [b.id, b]));
    for (const b of books) (await DB.listChapters(b.id)).forEach((c, i) => pos.set(c.id, { book: b.id, i, title: c.title }));
    return { pos, bookOf };
  }
  function changeApplies(c, at, order) {
    const a = order.pos.get(c.ch), here = order.pos.get(at);
    if (!a || !here) return false;
    if (a.book === here.book) return a.i <= here.i;
    const ba = order.bookOf.get(a.book), bh = order.bookOf.get(here.book);
    return !!(ba && bh && ba.series && bh.series && ba.series.name && ba.series.name === bh.series.name && (ba.series.num || 0) < (bh.series.num || 0));
  }
  function factsAt(note, at, order) {
    const facts = keyFacts(note.body).map(([k, v]) => ({ k, v, since: '' }));
    if (!at || !order) return facts;
    const sn = (c) => { const b = order.bookOf.get(order.pos.get(c.ch).book); return (b && b.series && b.series.num) || 0; };
    const list = (note.changes || []).filter((c) => changeApplies(c, at, order))
      .sort((x, y) => sn(x) - sn(y) || order.pos.get(x.ch).i - order.pos.get(y.ch).i);
    for (const c of list) {
      const p = order.pos.get(c.ch), bk = order.bookOf.get(p.book);
      const since = (p.book !== order.pos.get(at).book && bk ? bk.title + ', ' : '') + (p.title || 'chapter ' + (p.i + 1));
      const f = facts.find((x) => x.k.toLowerCase() === c.label.toLowerCase());
      if (f) { f.v = c.value; f.since = since; } else facts.push({ k: c.label, v: c.value, since });
    }
    return facts;
  }
  const factList = (facts) => h('dl', { class: 'facts' }, ...facts.flatMap((f) => [h('dt', null, f.k),
    h('dd', null, f.v, f.since ? h('span', { class: 'since' }, ' (since ' + f.since + ')') : null)]));

  // Connections both ways: links this entry made, and links other entries made to it.
  function connectionsOf(id, metas) {
    const byId = new Map(metas.map((m) => [m.id, m]));
    const out = [];
    const me = byId.get(id);
    for (const l of (me && me.links) || []) if (byId.has(l.to)) out.push({ other: byId.get(l.to), label: l.label, mine: true });
    for (const m of metas) for (const l of m.links || []) if (l.to === id && m.id !== id && !out.some((o) => o.other.id === m.id)) out.push({ other: m, label: l.label, mine: false });
    return out;
  }
  // "sister: Mara" for links this entry made; "Kira · works at" for links made to it.
  const connText = (c) => (c.mine ? (c.label ? c.label + ': ' : '') + c.other.title : c.other.title + (c.label ? ' · ' + c.label : ''));
  // Quick card when a linked name is tapped on a phone: picture, key facts, connections.
  // "Not this one": this spot (the name and the word beside it) stops linking to the entry, for good.
  async function notThisOne(eid, spot, after) {
    const n = await DB.getNote(eid);
    if (!n) return;
    const was = n.skip || [];
    await DB.updateNote(eid, { skip: was.concat(spot) });
    if (after) await after();
    toast('“' + spot + '” no longer links to ' + n.title + '.', { label: 'Undo', fn: async () => { await DB.updateNote(eid, { skip: was }); if (after) await after(); } });
  }
  async function entryCard(eid, at, { spot = '', onChange = null } = {}) {
    const [n, metas] = await Promise.all([DB.getNote(eid), DB.listNoteMeta()]);
    if (!n) return;
    const facts = factsAt(n, at, at && (n.changes || []).length ? await storyOrder() : null);
    const conns = connectionsOf(eid, metas);
    const v = await openDialog((done) => [
      h('div', { class: 'card-head' }, n.image ? h('img', { class: 'entry-pic small', src: n.image, alt: '' }) : h('span', { class: 'card-icon' }, icon(typeOf(n.type).icon)),
        h('div', null, h('h2', null, n.title), h('div', { class: 'sub' }, typeOf(n.type).label + (n.aliases.length ? ' · also ' + n.aliases.join(', ') : '')))),
      facts.length ? factList(facts) : h('p', { class: 'sub' }, 'No details filled in yet.'),
      conns.length ? h('div', { class: 'conn-list' }, ...conns.map((c) => h('span', { class: 'chip static' }, connText(c)))) : null,
      h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Close'), h('button', { class: 'btn', onclick: () => done('open') }, 'Open entry')),
      spot ? h('button', { class: 'text-btn not-this', onclick: () => done('not') }, icon('close'), 'Not this one: “' + spot + '”') : null].filter(Boolean), { sheet: true });
    if (v === 'open') nav('#/entry/' + encodeURIComponent(eid));
    else if (v === 'not') notThisOne(eid, spot, onChange || route);
  }

  async function entryEditor(root, id, opts) {
    const note = await DB.getNote(id);
    const back = opts.onBack;
    const stateEl = h('span', { class: 'save-state' });
    const delBtn = iconBtn('trash', 'Delete entry');
    const header = (title) => {
      if (opts.panel) return h('div', { class: 'panel-head' }, iconBtn('prev', 'Back to vault', back), h('b', null, title), stateEl, delBtn);
      setBar({ title, back, actions: [stateEl, delBtn] });
      return null;
    };
    if (!note || note.deleted) {
      root.replaceChildren(header(note ? 'Deleted entry' : 'Not found') || '', h('div', { class: 'notice' },
        h('p', { style: 'margin:0 0 12px' }, note ? '"' + note.title + '" was deleted.' : 'This entry no longer exists.'),
        note ? h('button', { class: 'btn', onclick: async () => { await DB.updateNote(id, { deleted: false }); if (opts.onChange) opts.onChange(); entryEditor(root, id, opts); } }, 'Restore') : null));
      delBtn.hidden = true;
      return { stop() {} };
    }

    const fTitle = h('input', { class: 'field', value: note.title, placeholder: 'Name', autocomplete: 'off', id: 'e-name' });
    const fType = h('select', { class: 'field', id: 'e-type' },
      ...Object.keys(TYPES).map((k) => h('option', { value: k, selected: k === (note.type || 'note') }, TYPES[k].label)));
    const fAliases = h('input', { class: 'field', value: note.aliases.join(', '), placeholder: 'Nicknames, titles, short names', autocomplete: 'off', id: 'e-aliases' });
    const fBody = h('textarea', { class: 'field', placeholder: 'Details…', id: 'e-body', rows: 6 });
    fBody.value = note.body;
    // World: which story's vault this entry belongs to ('' = Shared, every book can use it).
    const NEWW = '\u0001new';
    const fWorld = h('select', { class: 'field', id: 'e-world' });
    async function fillWorlds(sel) {
      const ws = await worldNames();
      if (sel && !ws.includes(sel)) ws.push(sel);
      fWorld.replaceChildren(h('option', { value: '' }, 'Shared — every book can use it'),
        ...ws.map((w) => h('option', { value: w }, w)), h('option', { value: NEWW }, 'New world…'));
      fWorld.value = sel || '';
    }
    await fillWorlds(note.world || '');
    fWorld.addEventListener('change', async () => {
      let w = fWorld.value;
      if (w === NEWW) {
        const name = await askText({ title: 'New world', placeholder: 'World name', ok: 'Create' });
        if (!name || !name.trim()) { fWorld.value = note.world || ''; return; }
        w = name.trim();
        await fillWorlds(w);
      }
      await DB.updateNote(id, { world: w });
      note.world = w;
      if (opts.onChange) opts.onChange();
      toast(w ? 'Now in the world "' + w + '". Books set in it (or in no world) link to it.' : 'Now Shared: every book can link to it.');
    });
    const appears = h('div', { class: 'appears' }, h('p', { class: 'sub' }, 'Looking through your books…'));
    const seenEl = h('div');
    const head = header(typeOf(note.type).label);
    // Picture
    let image = note.image || null;
    const picBox = h('div', { class: 'pic-box' });
    function drawPic() {
      picBox.replaceChildren(image
        ? h('div', { class: 'pic-wrap' }, h('img', { class: 'entry-pic', src: image, alt: 'Picture of ' + (fTitle.value || note.title) }),
          h('div', { class: 'pic-btns' }, h('button', { class: 'text-btn', onclick: choosePic }, 'Change picture'), h('button', { class: 'text-btn', onclick: async () => { image = null; await DB.updateNote(id, { image: null }); drawPic(); } }, 'Remove')))
        : h('button', { class: 'btn secondary add-pic', onclick: choosePic }, icon('plus'), 'Add a picture (a face, a map, a sketch)'));
    }
    async function choosePic() {
      const f = await pickFile('image/*');
      if (!f) return;
      try { image = await resizeImage(f); await DB.updateNote(id, { image }); drawPic(); if (opts.onChange) opts.onChange(); } catch (e) { toast(e.message); }
    }
    drawPic();
    // Connections to other entries (sister of, lives in, owns…)
    let links = (note.links || []).slice();
    const connBox = h('div', { class: 'conn-list' });
    async function drawConns() {
      const metas = await DB.listNoteMeta();
      const conns = connectionsOf(id, metas.map((m) => (m.id === id ? Object.assign({}, m, { links }) : m)));
      connBox.replaceChildren(...conns.map((c) => h('span', { class: 'chip conn' },
        h('button', { class: 'conn-go', title: 'Open ' + c.other.title, onclick: () => (opts.open ? opts.open(c.other.id) : nav('#/entry/' + encodeURIComponent(c.other.id))) }, connText(c)),
        c.mine ? h('button', { class: 'conn-x', 'aria-label': 'Remove connection', onclick: async () => { links = links.filter((l) => l.to !== c.other.id); await DB.updateNote(id, { links }); drawConns(); } }, '×') : null)),
      h('button', { class: 'chip add', onclick: addConn }, '+ Connect to…'));
    }
    async function addConn() {
      const metas = (await DB.listNoteMeta()).filter((m) => m.id !== id && !links.some((l) => l.to === m.id));
      if (!metas.length) { toast('Add more entries to your vault first.'); return; }
      const to = await actionSheet('Connect ' + (fTitle.value || note.title) + ' to…', metas.sort((a, b) => a.title.localeCompare(b.title)).map((m) => ({ label: m.title, sub: typeOf(m.type).label, icon: typeOf(m.type).icon, value: m.id })));
      if (!to) return;
      const other = metas.find((m) => m.id === to);
      const label = await askText({ title: 'How are they connected?', placeholder: 'For example: sister, lives in, owns, enemy of', ok: 'Connect', allowEmpty: true });
      if (label == null) return;
      links = links.concat([{ to, label }]);
      await DB.updateNote(id, { links });
      drawConns();
      if (opts.onChange) opts.onChange();
      toast((fTitle.value || note.title) + ' is connected to ' + other.title + '.');
    }
    drawConns();
    // Facts that change over time, and (beside the page) the facts as they stand in this chapter.
    // Spots the writer said aren't this entry; tapping one links it again.
    const skipBox = h('div', { class: 'skip-box' });
    const drawSkips = () => {
      const list = note.skip || [], spot = opts.spot && !list.includes(opts.spot) ? opts.spot : '';
      const save = async (next) => { note.skip = next; await DB.updateNote(id, { skip: next }); drawSkips(); if (opts.onChange) opts.onChange(); };
      skipBox.replaceChildren(...[
        spot ? h('button', { class: 'text-btn not-this', onclick: () => save(list.concat(spot)) }, icon('close'), 'Not this one: “' + spot + '”') : null,
        list.length ? h('div', { class: 'label' }, 'Not linked in (tap to link again)') : null,
        list.length ? h('div', { class: 'chips' }, ...list.map((x) => h('button', { class: 'chip', 'aria-label': 'Link “' + x + '” again', onclick: () => save((note.skip || []).filter((y) => y !== x)) }, x + '  ✕'))) : null].filter(Boolean));
    };
    drawSkips();
    const changesBox = h('div', { class: 'changes' });
    const nowBox = h('div', { class: 'facts-now' });
    async function drawChanges() {
      const order = await storyOrder();
      const changes = note.changes || [];
      changesBox.replaceChildren(
        ...changes.map((c) => {
          const p = order.pos.get(c.ch), bk = p && order.bookOf.get(p.book);
          return h('div', { class: 'change-row' },
            h('span', { class: 'cr-where' }, p ? (bk ? bk.title + ' · ' : '') + (p.title || 'Chapter ' + (p.i + 1)) : 'A deleted chapter'),
            h('span', { class: 'cr-what' }, h('b', null, c.label + ': '), c.value),
            iconBtn('close', 'Remove this change', async () => { note.changes = (note.changes || []).filter((x) => x.id !== c.id); await DB.updateNote(id, { changes: note.changes }); drawChanges(); }));
        }),
        h('button', { class: 'text-btn', onclick: addChange }, icon('plus'), 'Add a change'));
      if (opts.at) {
        const facts = factsAt({ body: fBody.value, changes }, opts.at, order);
        nowBox.replaceChildren(...(facts.length ? [h('div', { class: 'label' }, 'In this chapter'), factList(facts)] : []));
      }
    }
    async function addChange() {
      const order = await storyOrder();
      const w = note.world || '';
      const books = (await DB.listBooks()).filter((b) => !w || !b.world || b.world === w);
      const chs = [];
      for (const b of books) for (const c of await DB.listChapters(b.id)) if (!c.part) chs.push({ b, c });
      if (!chs.length) { toast('There are no chapters to pick yet.'); return; }
      const labels = [...new Set(keyFacts(fBody.value).map(([k]) => k).concat((note.changes || []).map((c) => c.label)))];
      const res = await openDialog((done) => {
        const where = h('select', { class: 'field', 'aria-label': 'From which chapter' },
          ...books.map((b) => h('optgroup', { label: b.title }, ...chs.filter((x) => x.b === b).map((x, i) => h('option', { value: x.c.id }, (i + 1) + '. ' + (x.c.title || 'Chapter ' + (i + 1)))))));
        if (opts.at && chs.some((x) => x.c.id === opts.at)) where.value = opts.at;
        const label = h('input', { class: 'field', list: 'chg-labels', placeholder: 'e.g. Hair', 'aria-label': 'What changes', autocomplete: 'off' });
        const value = h('input', { class: 'field', placeholder: 'e.g. white', 'aria-label': 'What it becomes', autocomplete: 'off' });
        const go = () => { if (label.value.trim()) done({ ch: where.value, label: label.value.trim(), value: value.value.trim() }); };
        value.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
        return [h('h2', null, 'A fact that changes'), h('p', { class: 'sub' }, 'From the chapter you pick on, this fact shows its new value while you write.'),
          h('label', { class: 'lbl' }, 'From chapter'), where,
          h('label', { class: 'lbl' }, 'What changes'), label, h('datalist', { id: 'chg-labels' }, ...labels.map((l) => h('option', { value: l }))),
          h('label', { class: 'lbl' }, 'What it becomes'), value,
          h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn', onclick: go }, 'Add'))];
      });
      if (!res) return;
      const p = order.pos.get(res.ch);
      note.changes = (note.changes || []).concat([{ id: 'c' + Date.now().toString(36), book: p ? p.book : '', ch: res.ch, label: res.label, value: res.value }]);
      await DB.updateNote(id, { changes: note.changes });
      drawChanges();
      toast(res.label + ' becomes "' + res.value + '" from that chapter on.');
    }
    drawChanges();
    if (opts.at) fBody.addEventListener('input', debounce(drawChanges, 600));
    root.replaceChildren(...[head, h('div', { class: 'entry' },
      opts.at ? nowBox : null,
      picBox,
      h('label', { for: 'e-name' }, 'Name'), fTitle,
      h('label', { for: 'e-type' }, 'Type'), fType,
      h('label', { for: 'e-aliases' }, 'Also called (separate with commas)'), fAliases,
      skipBox,
      h('label', { for: 'e-world' }, 'World'), fWorld,
      h('label', { for: 'e-body' }, 'Details'), fBody,
      h('div', { class: 'label' }, 'Changes over time'), changesBox,
      h('div', { class: 'label' }, 'Connections'), connBox,
      h('div', { class: 'label' }, 'Appears in'), seenEl, appears)].filter(Boolean));
    if (!opts.panel) grow(fBody);
    else requestAnimationFrame(() => { fBody.style.height = 'auto'; fBody.style.height = fBody.scrollHeight + 'px'; });

    const entryNow = () => ({ title: fTitle.value, type: fType.value, aliases: fAliases.value.split(','), body: fBody.value });
    const changed = debounce(() => { if (opts.onChange) opts.onChange(); }, 700);
    const saver = entrySaver({ id, note, stateEl, read: entryNow, after: changed });
    for (const f of [fTitle, fAliases]) f.addEventListener('input', saver.changed);
    fType.addEventListener('change', () => {
      saver.changed();
      if (opts.panel) head.querySelector('b').textContent = typeOf(fType.value).label;
      else setBar({ title: typeOf(fType.value).label, back, actions: [stateEl, delBtn] });
    });
    fBody.addEventListener('input', () => {
      if (opts.panel) { fBody.style.height = 'auto'; fBody.style.height = fBody.scrollHeight + 'px'; } else grow(fBody);
      saver.changed();
    });
    if (focusEntry === id) {
      focusEntry = null;
      fBody.focus();
      const p = fBody.value.indexOf(':');
      if (p >= 0) fBody.setSelectionRange(p + 1, p + 1);
    }

    delBtn.onclick = async () => {
      await saver.stop();
      await DB.updateNote(id, { deleted: true });
      const name = fTitle.value.trim() || note.title;
      if (opts.onChange) opts.onChange();
      back();
      toast('Deleted "' + name + '". It is no longer a link.', { label: 'Undo', fn: async () => { await DB.updateNote(id, { deleted: false }); if (opts.onChange) opts.onChange(); if (!opts.panel) route(); } });
    };

    // Chapters that link to this entry, across all books.
    const [metas, books] = await Promise.all([DB.listNoteMeta(), DB.listBooks()]);
    const matcher = Links.build(metas);
    const bookById = new Map(books.map((b) => [b.id, b]));
    const hits = [];
    // A book in another world never links to this entry, so it isn't counted.
    const matchers = new Map();
    const matcherFor = (b) => { const w = worldOf(b); if (!w) return matcher; if (!matchers.has(w)) matchers.set(w, Links.build(forBook(metas, b))); return matchers.get(w); };
    await DB.eachChapter(null, (c) => {
      const ranges = Links.findLinks(matcherFor(bookById.get(c.book_id)), c.body).filter((r) => r.id === id);
      if (ranges.length) hits.push({ c, n: ranges.length, word: c.body.slice(ranges[0].s, ranges[0].e) });
    });
    if (opts.isStale && opts.isStale()) return { stop: () => saver.stop() };
    hits.sort((a, b) => (a.c.book_id === b.c.book_id ? a.c.order - b.c.order : 0));
    // "Hasn't appeared in a while": for each book, how many chapters since the last mention.
    const warn = [];
    for (const bid of new Set(hits.map((x) => x.c.book_id))) {
      const list = await DB.listChapters(bid);
      const idxs = hits.filter((x) => x.c.book_id === bid).map((x) => list.findIndex((c) => c.id === x.c.id)).filter((i) => i >= 0);
      const last = Math.max(...idxs), since = list.length - 1 - last;
      if (since >= 4) warn.push(h('p', { class: 'seen-warn' }, 'Not seen in "' + (bookById.get(bid) || {}).title + '" since chapter ' + (last + 1) + ' (' + plural(since, 'chapter') + ' ago). Readers may wonder where ' + (fTitle.value || note.title) + ' went.'));
    }
    seenEl.replaceChildren(...warn);
    if (!hits.length) appears.replaceChildren(h('p', { class: 'sub' }, 'Not mentioned in any chapter yet.'));
    else appears.replaceChildren(...hits.map(({ c, n, word }) => h('button', {
      class: 'chip', onclick: () => { pendingFind = { text: word, nth: 0 }; nav(writeHash(c.id)); },
    }, (bookById.get(c.book_id) || {}).title + ' · ' + (c.title || 'Untitled chapter') + ' · ' + n)));
    return { stop: () => saver.stop() };
  }

  async function showEntry(id, token) {
    view.className = 'entry-main';
    const ed = await entryEditor(view, id, { onBack: () => goBack('#/vault'), isStale: () => stale(token) });
    leave = () => ed.stop();
  }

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
