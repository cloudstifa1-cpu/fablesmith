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

