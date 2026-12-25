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

