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

