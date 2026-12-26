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

