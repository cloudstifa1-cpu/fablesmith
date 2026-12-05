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
  const speakable = (t) => t.replace(/^\s*(\*\s*\*\s*\*|-{3,}|#)\s*$/gm, ' ').replace(Fmt.FN_RE, '').replace(/\[DESCRIBE[^\]]*\]/g, ' ').replace(/\*\*|(^|\s)_|_(?=\s|[.,;:!?]|$)/g, '$1').replace(/^\s*(#{1,2}|>|[•◦▪–➤✓☐☑\-*]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/gm, '').replace(/\*\s*\*\s*\*/g, ' ').trim();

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
    const ed = h('div', { class: 'sp-editor', contenteditable: 'true', spellcheck: mode === 'revise' ? 'true' : 'false', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Screenplay' });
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
    const saver = autosave(() => DB.updateChapter(id, { body: Script.serialize(elems()) }), stateEl);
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
    }, 250);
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
      const r = Links.findLinks(matcher, textOf(c.d)).find((x) => c.off > x.s && c.off < x.e);
      if (r) { ed.blur(); entryCard(r.id); }
    });

    // ---- Screen ----
    async function menu() {
      const v = await actionSheet(book.title, [
        { label: 'How screenplay typing works', icon: 'film', value: 'help' },
        { label: 'Page view', sub: 'Standard screenplay pages', icon: 'pages', value: 'pages' },
        { label: 'Add characters and places to the vault', icon: 'vault', value: 'vault' },
        { label: 'Title page details', icon: 'edit', value: 'details' },
        { label: 'Version history', icon: 'undo', value: 'history' },
        { label: mode === 'draft' ? 'Switch to Revise mode (spell check on)' : 'Switch to Draft mode (no corrections)', icon: 'pencil', value: 'mode' },
        { sep: true }, { label: 'Options', icon: 'setup', value: 'options' }]);
      if (v === 'help') help();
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
      if ((m = /^#{1,2} /.exec(line)) || (m = /^> ?/.exec(line))) out.push({ s: at, e: at + m[0].length, cls: 'fm' });
      else if ((m = LIST_PREFIX.exec(line))) out.push({ s: at + m[1].length, e: at + m[0].length, cls: 'fm fl' });
      const re = /\*\*(?=\S)(.+?)\*\*|(^|[^\w])_(?=\S)(.+?)_(?=[^\w]|$)/g;
      while ((m = re.exec(line))) {
        if (m[1] != null) {
          out.push({ s: at + m.index, e: at + m.index + 2, cls: 'fm' });
          out.push({ s: at + m.index + 2 + m[1].length, e: at + m.index + 4 + m[1].length, cls: 'fm' });
        } else {
          const u = at + m.index + m[2].length;
          out.push({ s: u, e: u + 1, cls: 'fm' });
          out.push({ s: u + 1 + m[3].length, e: u + 2 + m[3].length, cls: 'fm' });
        }
      }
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
        const lh = parseFloat(getComputedStyle(ta).lineHeight) || cur.h || 20;
        if (goalX == null) goalX = cur.x;
        const targetY = cur.y + (dir === 'up' ? -lh : lh);
        let best = null, bestD = Infinity;
        const step = dir === 'up' ? -1 : 1;
        for (let i = c + step, k = 0; i >= 0 && i <= v.length && k < 4000; i += step, k++) {
          const r = rectAt(i);
          if (!r) continue;
          if (Math.abs(r.y - targetY) < lh / 2) {
            const d = Math.abs(r.x - goalX);
            if (d < bestD) { bestD = d; best = i; }
          } else if (dir === 'up' ? r.y < targetY - lh / 2 : r.y > targetY + lh / 2) break;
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

  async function optionsMenu(bookId) {
    const [theme, pad, marks, book] = await Promise.all([DB.getSetting('theme'), padOn(), DB.getSetting('pageMarkers'), bookId ? DB.getBook(bookId) : null]);
    const s = book ? Fmt.settings(book) : null;
    const items = [{ label: 'Appearance', sub: THEMES[theme || 'system'], icon: 'setup', value: 'theme' }];
    if (s) {
      items.push({ label: 'Page view: ' + (s.view === 'flip' ? 'Turn pages side to side' : 'Scroll up and down'),
        sub: 'Switch to ' + (s.view === 'flip' ? 'scrolling up and down like a PDF' : 'turning pages side to side like a book'), icon: s.view === 'flip' ? 'scroll' : 'flip', value: 'view' });
      items.push({ label: 'Page setup', sub: 'Page size, font, spacing, margins', icon: 'setup', value: 'setup' });
    }
    items.push({ label: 'Page markers while writing: ' + (marks === false ? 'Off' : 'On'), sub: 'A line where each page ends', icon: 'pages', value: 'marks' });
    const richOn = (await DB.getSetting('richText')) !== false;
    if (self.RichText && RichText.supported()) items.push({ label: 'Show formatting: ' + (richOn ? 'On' : 'Off'),
      sub: richOn ? 'Bold, italics and headings look finished (turn off to see the ** and # marks)' : 'Turn on to see bold, italics and headings as they will look', icon: 'format', value: 'rich' });
    const locked = !!(await DB.getSetting('lock:pin'));
    items.push({ label: 'App lock (PIN): ' + (locked ? 'On' : 'Off'), sub: 'Ask for a PIN when Fablesmith opens', icon: 'lock', value: 'lock' });
    items.push({ label: 'Cursor pad: ' + (pad ? 'On' : 'Off'), sub: 'Arrows at the bottom right for moving the cursor', icon: 'pad', value: 'pad' });
    const v = await actionSheet('Options', items);
    if (v === 'theme') {
      const t = await actionSheet('Appearance', Object.keys(THEMES).map((k) => ({ label: THEMES[k], icon: k === (theme || 'system') ? 'check' : 'setup', value: k })));
      if (!t) return;
      await DB.setSetting('theme', t); applyTheme(t);
    } else if (v === 'view') {
      await DB.updateBook(bookId, { format: { view: s.view === 'flip' ? 'scroll' : 'flip' }, quiet: true });
      if (parse().name === 'pages') route();
      else toast('Page view will ' + (s.view === 'flip' ? 'scroll up and down.' : 'turn pages side to side.'));
    } else if (v === 'setup') {
      if (await pageSetup(bookId)) route();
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

