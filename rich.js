// Show formatting: a page that shows bold as bold, italics as italics, headings as headings and
// quotes as quotes, the way Word does, while the chapter is still saved as plain text with marks
// (**bold**, _italic_, # Heading, ## Subheading, > quote). The marks are hidden, not removed.
//
// RichText.create(attrs) returns a contenteditable element that behaves like a <textarea> for the
// rest of the app: value, selectionStart, selectionEnd, setSelectionRange, setRangeText, focus.
// Offsets always count the marks, so links, notes, find, undo and sync work unchanged.
// Extra: paint(marks, hit) colors ranges (links, checks, notes…) with the CSS Highlight API,
// rectAt(i) gives the screen spot of character i, anchor({s,e}) can scroll a range into view.
// Typing inside a paragraph is left to the browser (so phone keyboards work normally); new
// lines, deleting across paragraphs, pasting and Ctrl+B / Ctrl+I go through the plain text.
// Exposes a global `RichText`.
(function () {
  'use strict';

  const BREAK = /^\s*(\*\s*\*\s*\*|-{3,})\s*$/;
  const INLINE = /\*\*(?=\S)(.+?)\*\*|(^|[^\w])_(?=\S)(.+?)_(?=[^\w]|$)/g;
  const MARK = { B: 2, I: 1 };
  const MARKTXT = { B: '**', I: '_' };

  const supported = () => !!(self.CSS && CSS.highlights && self.Highlight);

  // ---- One line of text -> one block ----
  function kindOf(line) {
    if (/\{\+\+|\{--/.test(line)) return { kind: 'raw', pre: '' }; // suggested changes: shown with their marks
    if (BREAK.test(line)) return { kind: 'brk', pre: '' };
    let m;
    if ((m = /^## /.exec(line))) return { kind: 'h2', pre: m[0] };
    if ((m = /^# /.exec(line))) return { kind: 'h1', pre: m[0] };
    if ((m = /^> ?/.exec(line))) return { kind: 'quote', pre: m[0] };
    if (/^( *)([•◦▪–➤✓☐☑]|[-*]|\d{1,3}[.)]|[a-zA-Z][.)]) +/.test(line)) return { kind: 'li', pre: '' };
    return { kind: 'p', pre: '' };
  }

  // The bold or italic mark that ends exactly at p in v ('**' or '_'), or ''.
  function closesAt(v, p) {
    const ls = v.lastIndexOf('\n', p - 1) + 1;
    let le = v.indexOf('\n', ls); if (le < 0) le = v.length;
    const line = v.slice(ls, le), re = new RegExp(INLINE.source, 'g');
    let m;
    while ((m = re.exec(line))) if (ls + m.index + m[0].length === p) return m[1] != null ? '**' : '_';
    return '';
  }

  // Inline text -> DOM nodes (bold and italic, one inside the other at most once).
  function inline(text, parent, depth) {
    if (!text) return;
    if (depth > 1) { parent.append(text); return; }
    const re = new RegExp(INLINE.source, 'g');
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m[1] != null) {
        if (m.index > last) parent.append(text.slice(last, m.index));
        const b = document.createElement('b'); inline(m[1], b, depth + 1); parent.append(b);
        last = m.index + m[0].length;
      } else {
        const at = m.index + m[2].length;
        if (at > last) parent.append(text.slice(last, at));
        const i = document.createElement('i'); inline(m[3], i, depth + 1); parent.append(i);
        last = at + m[3].length + 2;
        re.lastIndex = last;
      }
    }
    if (last < text.length) parent.append(text.slice(last));
  }

  // Pictures on the writing page: a [PICTURE: name | caption | size] line keeps its words (so offsets,
  // undo and sync don't change) and shows the picture under them. The <img> holds no text, so it counts
  // as nothing. The app fills the pictures in with RichText.setPictures(Map lower-case name -> data URL).
  let pictures = new Map();
  function picOf(line) {
    const F = self.Fmt;
    if (!F || !F.PIC_RE.test(line)) return null;
    const b = F.parse(line)[0];
    return b && b.kind === 'pic' ? b : null;
  }
  function picImg(el, b) {
    let img = el.querySelector('img.rb-picimg');
    const src = pictures.get(String(b.name).toLowerCase());
    if (!src) { if (img) img.remove(); el.classList.add('rb-pic-none'); return; }
    el.classList.remove('rb-pic-none');
    if (!img) { img = document.createElement('img'); img.className = 'rb-picimg'; img.contentEditable = 'false'; img.draggable = false; el.append(img); }
    img.alt = b.caption || b.name;
    img.dataset.size = b.size || 'large';
    if (img.getAttribute('src') !== src) img.src = src;
  }
  function setPictures(map) {
    pictures = map instanceof Map ? map : new Map();
    for (const el of document.querySelectorAll('.rich-ed .rb-pic')) {
      const b = picOf(serBlock(el));
      if (b) picImg(el, b);
    }
  }

  function block(line) {
    const pb = picOf(line);
    if (pb) {
      const el = document.createElement('div');
      el.className = 'rb rb-pic';
      el.append(line);
      picImg(el, pb);
      return el;
    }
    const k = kindOf(line);
    const el = document.createElement('div');
    el.className = 'rb rb-' + k.kind;
    if (k.pre) el.dataset.pre = k.pre;
    if (k.kind === 'li') { const sp = /^ */.exec(line)[0].length; if (sp) el.style.paddingLeft = (sp * 0.5) + 'em'; }
    const body = line.slice(k.pre.length);
    if (k.kind === 'raw' || k.kind === 'brk') { if (body) el.append(body); } else inline(body, el, 0);
    if (!el.firstChild) el.append(document.createElement('br'));
    return el;
  }

  // ---- Block -> plain text, and offsets inside a block ----
  function ser(node) {
    if (node.nodeType === 3) return node.data;
    if (node.nodeName === 'BR') return '';
    let s = '';
    for (let c = node.firstChild; c; c = c.nextSibling) s += ser(c);
    const mk = MARKTXT[node.nodeName];
    return mk && s ? mk + s + mk : s;
  }
  const serBlock = (b) => (b.dataset.pre || '') + ser(b).replace(/\n/g, ' ');

  // Count serialized characters before (target, off) inside `node`; returns -1 if not found.
  function countTo(node, target, off) {
    let n = 0, found = -1;
    (function walk(x) {
      if (found >= 0) return;
      if (x === target) {
        if (x.nodeType === 3) { found = n + off; return; }
        const mk = x !== node && MARK[x.nodeName] && ser(x) ? MARK[x.nodeName] : 0;
        n += mk;
        let i = 0;
        for (let c = x.firstChild; c && i < off; c = c.nextSibling, i++) n += ser(c).length;
        found = n; return;
      }
      if (x.nodeType === 3) { n += x.data.length; return; }
      if (x.nodeName === 'BR') return;
      const mk = x !== node && MARK[x.nodeName] && ser(x) ? MARK[x.nodeName] : 0;
      n += mk;
      for (let c = x.firstChild; c; c = c.nextSibling) { walk(c); if (found >= 0) return; }
      n += mk;
    })(node);
    return found;
  }

  // Serialized offset k inside a block's content -> a DOM spot. Offsets inside hidden marks snap
  // to the nearest text: at an opening mark, into the formatted text; at a closing one, just after.
  function spotIn(b, k) {
    let n = 0, res = null, lastText = null;
    (function walk(x) {
      if (res) return;
      if (x.nodeType === 3) {
        if (k <= n + x.data.length) { res = [x, Math.max(0, k - n)]; return; }
        n += x.data.length; lastText = x; return;
      }
      if (x.nodeName === 'BR') return;
      const mk = x !== b && MARK[x.nodeName] && ser(x) ? MARK[x.nodeName] : 0;
      if (mk && k < n + mk) { n = k; } else n += mk;  // inside an opening mark: treat as its start
      for (let c = x.firstChild; c; c = c.nextSibling) { walk(c); if (res) return; }
      if (mk) { if (k < n + mk && k >= n) { n = k; } else n += mk; }
    })(b);
    if (res) return res;
    if (lastText) return [lastText, lastText.data.length];
    return [b, 0];
  }

  function create(attrs) {
    const root = document.createElement('div');
    root.className = 'rich-ed';
    root.contentEditable = 'true';
    root.setAttribute('role', 'textbox');
    root.setAttribute('aria-multiline', 'true');
    for (const k in attrs || {}) if (attrs[k] != null && k !== 'class') root.setAttribute(k, attrs[k]);
    if (attrs && attrs.class) root.classList.add(...attrs.class.split(/\s+/).filter(Boolean));
    let saved = { s: 0, e: 0 };
    const blocks = () => Array.from(root.children);

    function layout() {
      const bs = blocks(), starts = [], lens = [];
      let at = 0;
      for (const b of bs) { const l = serBlock(b).length; starts.push(at); lens.push(l); at += l + 1; }
      return { bs, starts, lens };
    }
    function getValue() { return blocks().map(serBlock).join('\n'); }
    function render(v) {
      const frag = document.createDocumentFragment();
      for (const line of String(v).split('\n')) frag.append(block(line));
      root.replaceChildren(frag);
      root.classList.toggle('is-empty', !v);
    }

    // DOM spot -> plain offset
    function offsetOf(node, off, L) {
      L = L || layout();
      if (node === root) {
        if (off >= L.bs.length) return L.bs.length ? L.starts[L.bs.length - 1] + L.lens[L.bs.length - 1] : 0;
        return L.starts[off] || 0;
      }
      let b = node;
      while (b && b.parentNode !== root) b = b.parentNode;
      if (!b) return null;
      const i = L.bs.indexOf(b);
      const c = countTo(b, node, off);
      const pre = (b.dataset.pre || '').length;
      return L.starts[i] + pre + Math.max(0, c);
    }
    // plain offset -> DOM spot
    function spotOf(p, L) {
      L = L || layout();
      if (!L.bs.length) return [root, 0];
      let i = 0;
      while (i + 1 < L.bs.length && L.starts[i + 1] <= p) i++;
      const b = L.bs[i];
      const k = Math.max(0, Math.min(L.lens[i], p - L.starts[i]) - (b.dataset.pre || '').length);
      return spotIn(b, k);
    }
    const inside = (n) => n && (n === root || root.contains(n));
    function readSel() {
      const sel = getSelection();
      if (!sel.rangeCount || !inside(sel.anchorNode) || !inside(sel.focusNode)) return null;
      const r = sel.getRangeAt(0), L = layout();
      const s = offsetOf(r.startContainer, r.startOffset, L), e = offsetOf(r.endContainer, r.endOffset, L);
      if (s == null || e == null) return null;
      return { s: Math.min(s, e), e: Math.max(s, e) };
    }
    function current() { const x = document.activeElement === root ? readSel() : null; if (x) saved = x; return saved; }
    function applySel(s, e) {
      const L = layout(), a = spotOf(s, L), b = s === e ? a : spotOf(e, L);
      const r = document.createRange();
      r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
    function setSel(s, e) {
      const len = getValue().length;
      s = Math.max(0, Math.min(len, s | 0)); e = Math.max(s, Math.min(len, e == null ? s : e | 0));
      saved = { s, e };
      if (document.activeElement === root) applySel(s, e);
    }

    // Replace a stretch of the plain text and redraw only the lines it touches.
    function edit(s, e, text) {
      const v = getValue();
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      let le = v.indexOf('\n', e); if (le < 0) le = v.length;
      const first = v.slice(0, ls).split('\n').length - 1;
      const count = v.slice(ls, le).split('\n').length;
      const lines = (v.slice(ls, s) + text + v.slice(e, le)).split('\n');
      const bs = blocks();
      const frag = document.createDocumentFragment();
      for (const line of lines) frag.append(block(line));
      if (bs[first]) bs[first].before(frag); else root.append(frag);
      for (let i = 0; i < count; i++) if (bs[first + i]) bs[first + i].remove();
      root.classList.toggle('is-empty', !root.textContent);
    }

    Object.defineProperty(root, 'value', {
      configurable: true,
      get: getValue,
      set(v) { v = String(v == null ? '' : v); if (v !== getValue()) { const sel = saved; render(v); setSel(sel.s, sel.e); } },
    });
    Object.defineProperty(root, 'selectionStart', { configurable: true, get: () => current().s, set: (s) => setSel(s, Math.max(s, current().e)) });
    Object.defineProperty(root, 'selectionEnd', { configurable: true, get: () => current().e, set: (e) => setSel(Math.min(current().s, e), e) });
    root.setSelectionRange = (s, e) => setSel(s, e);
    root.setRangeText = function (text, s, e, mode) {
      const cur = current();
      if (s == null) { s = cur.s; e = cur.e; }
      text = String(text);
      const delta = text.length - (e - s);
      edit(s, e, text);
      if (mode === 'select') setSel(s, s + text.length);
      else if (mode === 'start') setSel(s, s);
      else if (mode === 'end') setSel(s + text.length, s + text.length);
      else {
        const fix = (p) => (p > e ? p + delta : p > s ? s : p);
        const a = fix(cur.s), b = fix(cur.e);
        setSel(a, b < a ? a : b);
      }
    };
    const baseFocus = HTMLElement.prototype.focus;
    root.focus = function (o) { const keep = saved; baseFocus.call(root, o); setSel(keep.s, keep.e); };
    const onSel = () => {
      if (!root.isConnected && root.dataset.used) { document.removeEventListener('selectionchange', onSel); document.removeEventListener('beforeinput', onBefore); return; }
      if (root.isConnected) root.dataset.used = '1';
      if (document.activeElement === root) { const x = readSel(); if (x) saved = x; }
    };
    document.addEventListener('selectionchange', onSel);
    root.addEventListener('blur', () => { /* keep `saved` */ });

    // ---- Edits ----
    const fire = (type, data) => root.dispatchEvent(new InputEvent('input', { inputType: type, data: data == null ? null : data, bubbles: true }));
    // Redraw the paragraph the caret is in if its look no longer matches its text
    // (for example "# " typed at the start, or "**" closing a bold word).
    function settle() {
      const sel = getSelection();
      if (!sel.rangeCount) return;
      let b = sel.anchorNode;
      while (b && b.parentNode !== root) b = b.parentNode;
      // Something landed outside the paragraphs (rare browser behaviour): redraw everything.
      if (blocks().some((x) => !x.classList || !x.classList.contains('rb')) || Array.from(root.childNodes).some((n) => n.nodeType === 3)) {
        const v = Array.from(root.childNodes).map((n) => (n.nodeType === 3 ? n.data : n.classList && n.classList.contains('rb') ? serBlock(n) : n.textContent)).join('\n');
        const c = current(); render(v); setSel(c.s, c.e); return;
      }
      if (!b) return;
      // Just typed the closing ** or _: wait for the next letter, so it doesn't land inside the bold.
      const c0 = readSel();
      if (c0 && c0.s === c0.e) { const v = getValue(); if (v.slice(c0.s - 2, c0.s) === '**' || v[c0.s - 1] === '_') return; }
      const fresh = block(serBlock(b));
      if (fresh.className === b.className && fresh.innerHTML === b.innerHTML && (fresh.dataset.pre || '') === (b.dataset.pre || '')) return;
      const c = readSel() || current();
      b.replaceWith(fresh);
      setSel(c.s, c.e);
    }
    // Listened for on the document, so the app's own listeners on the editor (undo history)
    // see the text before it changes.
    const onBefore = (e) => {
      if (e.target !== root || e.defaultPrevented) return;
      const t = e.inputType;
      if (t === 'historyUndo' || t === 'historyRedo') return; // handled by the app's own history
      if (/^format/.test(t)) {
        e.preventDefault();
        const mk = t === 'formatBold' ? '**' : t === 'formatItalic' ? '_' : null;
        if (!mk) return;
        const c = current();
        const v = getValue();
        const sel = v.slice(c.s, c.e);
        if (sel.startsWith(mk) && sel.endsWith(mk) && sel.length >= mk.length * 2) { root.setRangeText(sel.slice(mk.length, sel.length - mk.length), c.s, c.e, 'select'); }
        else if (v.slice(c.s - mk.length, c.s) === mk && v.slice(c.e, c.e + mk.length) === mk) { root.setRangeText(sel, c.s - mk.length, c.e + mk.length, 'select'); }
        else { root.setRangeText(mk + sel + mk, c.s, c.e, 'end'); if (!sel) setSel(c.s + mk.length, c.s + mk.length); else setSel(c.s + mk.length, c.e + mk.length); }
        fire(t);
        return;
      }
      if (e.isComposing || t === 'insertCompositionText') return;
      const c = readSel() || current();
      const v = getValue();
      const ls = v.lastIndexOf('\n', c.s - 1) + 1;
      const k = kindOf(v.slice(ls, (v.indexOf('\n', ls) + 1 || v.length + 1) - 1));
      const contentStart = ls + k.pre.length;
      const multi = v.slice(c.s, c.e).indexOf('\n') >= 0;
      let s = c.s, en = c.e, text = null;
      if (t === 'insertParagraph' || t === 'insertLineBreak') {
        text = '\n';
        if (s === en && k.pre && s <= contentStart) { s = en = ls; } // Enter at the start of a heading: new line above it
        else if (s === en) {
          // Inside bold or italics: end them on this line and start them again on the next.
          let le = v.indexOf('\n', ls); if (le < 0) le = v.length;
          const line = v.slice(ls, le), rel = s - ls, re = new RegExp(INLINE.source, 'g');
          let m;
          while ((m = re.exec(line))) {
            const mk = m[1] != null ? '**' : '_';
            const ms = m[1] != null ? m.index : m.index + m[2].length, me = m.index + m[0].length;
            const cs = ms + mk.length, ce = me - mk.length;
            if (rel < cs || rel > ce) continue;
            if (rel === ce) s = en = ls + me;
            else if (rel === cs) s = en = ls + ms;
            else text = mk + '\n' + mk;
            break;
          }
        }
      } else if (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertReplacementText' && multi) {
        const dt = e.dataTransfer;
        text = (dt && dt.getData('text/plain')) || e.data || '';
        text = text.replace(/\r\n?/g, '\n');
      } else if (t === 'deleteContentBackward' && s === en && s <= contentStart) {
        if (k.pre && s === contentStart) { s = ls; en = contentStart; text = ''; } // remove the heading/quote style first
        else if (s > 0) { s = s - 1; text = ''; if (s < ls) s = ls - 1; }
        else { e.preventDefault(); return; }
      } else if (t === 'deleteContentForward' && s === en) {
        let le = v.indexOf('\n', s); if (le < 0) le = v.length;
        if (s === le && s < v.length) { en = s + 1; text = ''; }
      } else if (multi) {
        text = /^insert/.test(t) ? (e.data || '') : '';
      } else if (/^delete(Soft|Hard)?Line|deleteWord/.test(t) && s === en && s <= contentStart) {
        if (s > 0) { s = Math.max(0, ls - 1); text = ''; }
      }
      // Typing right after bold or italics: the browser would put it inside; put it after.
      if (text == null && t === 'insertText' && s === en && e.data && closesAt(v, s)) text = e.data;
      if (text == null) return; // ordinary typing inside a paragraph: the browser does it
      e.preventDefault();
      root.setRangeText(text, s, en, 'end');
      fire(t, text || null);
    };
    document.addEventListener('beforeinput', onBefore);
    root.addEventListener('input', (e) => {
      if (e.isComposing || e.inputType === 'insertCompositionText') return;
      if (e.inputType && /^(insertText|deleteContent|deleteWord|insertReplacementText)/.test(e.inputType)) settle();
      root.classList.toggle('is-empty', !root.textContent);
    }, true);
    // Phone keyboards type whole words as "compositions", which can't be redirected while they
    // happen. If one starts right after bold or italics, move the closing mark in front of it after.
    let comp = null;
    root.addEventListener('compositionstart', () => {
      const c = readSel(), v = getValue();
      comp = c && c.s === c.e ? { p: c.s, v, mk: closesAt(v, c.s) } : null;
    });
    root.addEventListener('compositionend', () => setTimeout(() => {
      const k = comp; comp = null;
      if (k && k.mk) {
        const v = getValue(), n = v.length - k.v.length, mk = k.mk, at = k.p - mk.length;
        if (n > 0 && v.slice(0, at) === k.v.slice(0, at) && v.slice(at + n, k.p + n) === mk && v.slice(k.p + n) === k.v.slice(k.p)) {
          root.setRangeText(mk + v.slice(at, at + n), at, k.p + n, 'end');
          fire('insertText', v.slice(at, at + n));
          return;
        }
      }
      settle();
    }, 0));
    // Copy and cut keep the marks, the same as the old text box, so pasting back keeps bold.
    const clip = (e, cut) => {
      const c = current();
      if (c.s === c.e) return;
      e.preventDefault();
      e.clipboardData.setData('text/plain', getValue().slice(c.s, c.e));
      if (cut) { root.setRangeText('', c.s, c.e, 'start'); fire('deleteByCut'); }
    };
    root.addEventListener('copy', (e) => clip(e, false));
    root.addEventListener('cut', (e) => clip(e, true));

    // ---- Colored ranges (links, checks, notes, find) ----
    // Only the paragraphs on or near the screen are colored (fast on long chapters); scrolling
    // colors the rest as they come into view.
    let lastPaint = null, scrollQueued = false;
    function segsOf(b, cache) {
      let sg = cache.get(b);
      if (sg) return sg;
      sg = []; let n = 0;
      (function walk(x) {
        if (x.nodeType === 3) { sg.push([x, n, n + x.data.length]); n += x.data.length; return; }
        if (x.nodeName === 'BR') return;
        const mk = x !== b && MARK[x.nodeName] && ser(x) ? MARK[x.nodeName] : 0;
        n += mk;
        for (let c = x.firstChild; c; c = c.nextSibling) walk(c);
        n += mk;
      })(b);
      cache.set(b, sg);
      return sg;
    }
    function fastSpot(p, L, cache) {
      let lo = 0, hi = L.bs.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (L.starts[mid] <= p) lo = mid; else hi = mid - 1; }
      const b = L.bs[lo];
      const k = Math.max(0, Math.min(L.lens[lo], p - L.starts[lo]) - (b.dataset.pre || '').length);
      const sg = segsOf(b, cache);
      for (const g of sg) { if (k <= g[2]) return k >= g[1] ? [g[0], k - g[1]] : [g[0], 0]; }
      return sg.length ? [sg[sg.length - 1][0], sg[sg.length - 1][0].data.length] : [b, 0];
    }
    function paintNow() {
      for (const n of HL) CSS.highlights.delete(n);
      HL.clear();
      if (!lastPaint || !supported() || !root.isConnected) return;
      const { marks, hit } = lastPaint;
      const L = layout(), cache = new Map();
      if (!L.bs.length) return;
      // Paragraphs within about a screen above and below what is showing.
      const top = -innerHeight, bottom = innerHeight * 2;
      const find = (y, wantBottom) => {
        let lo = 0, hi = L.bs.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1, r = L.bs[mid].getBoundingClientRect();
          if ((wantBottom ? r.bottom : r.top) < y) lo = mid + 1; else hi = mid;
        }
        return lo;
      };
      const first = find(top, true), last = Math.max(first, Math.min(L.bs.length - 1, find(bottom, false)));
      const s0 = L.starts[first], e0 = L.starts[last] + L.lens[last] + 1;
      const groups = new Map();
      const add = (cls, s, e) => {
        if (e <= s || e < s0 || s > e0) return;
        const a = fastSpot(Math.max(s, s0), L, cache), b = fastSpot(Math.min(e, e0), L, cache);
        const r = new Range();
        try { r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); } catch (x) { return; }
        if (r.collapsed) return;
        for (const c of cls.split(/\s+/)) {
          if (!c) continue;
          const name = 'fs-' + c;
          if (!groups.has(name)) groups.set(name, new Highlight());
          groups.get(name).add(r);
        }
      };
      for (const m of marks) if (!/^fm\b/.test(m.cls)) add(m.cls, m.s, m.e);
      if (hit) add('hit', hit.s, hit.e);
      for (const [n, h] of groups) { CSS.highlights.set(n, h); HL.add(n); }
    }
    const HL = new Set();
    root.paint = function (marks, hit) { lastPaint = { marks, hit }; paintNow(); };
    const onScroll = () => {
      if (!root.isConnected) { window.removeEventListener('scroll', onScroll, true); return; }
      if (scrollQueued || !lastPaint) return;
      scrollQueued = true;
      requestAnimationFrame(() => { scrollQueued = false; paintNow(); });
    };
    window.addEventListener('scroll', onScroll, true);
    root.clearPaint = () => { lastPaint = null; for (const n of HL) CSS.highlights.delete(n); HL.clear(); };

    // Screen spot of character i: { x, y, h } like the app's caretRect.
    root.rectAt = function (i) {
      const v = getValue(), L = layout();
      const r = document.createRange();
      const box = (s, e) => { const a = spotOf(s, L), b = spotOf(e, L); try { r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); } catch (x) { return null; } return r; };
      if (i < v.length && v[i] !== '\n' && box(i, i + 1)) { const b = r.getClientRects()[0]; if (b) return { x: b.left, y: b.top, h: b.height }; }
      if (i > 0 && v[i - 1] !== '\n' && box(i - 1, i)) { const b = r.getClientRects(); const last = b[b.length - 1]; if (last) return { x: last.right, y: last.top, h: last.height }; }
      const a = spotOf(i, L);
      const el = a[0].nodeType === 3 ? a[0].parentNode : a[0];
      let blk = el; while (blk && blk.parentNode !== root) blk = blk.parentNode;
      const bb = (blk || root).getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(blk || root).lineHeight) || bb.height || 20;
      return { x: bb.left, y: bb.top, h: Math.min(bb.height || lh, lh) };
    };
    // Something with scrollIntoView / getBoundingClientRect for a stretch of text.
    root.anchor = function (sp) {
      if (!sp) return null;
      const L = layout(), a = spotOf(sp.s, L), b = spotOf(Math.max(sp.s, sp.e), L);
      const r = document.createRange();
      try { r.setStart(a[0], a[1]); r.setEnd(b[0], b[1]); } catch (x) { return null; }
      return {
        getBoundingClientRect: () => r.getBoundingClientRect(),
        scrollIntoView: () => { const q = r.getBoundingClientRect(); if (root.turnTo) root.turnTo(q); else window.scrollBy(0, q.top - innerHeight / 2 + q.height / 2); },
      };
    };

    render('');
    return root;
  }

  self.RichText = { create, supported, kindOf, setPictures };
})();
