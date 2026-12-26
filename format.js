// Text formatting and page setup, shared by the page view and the Word export.
//
// Writing stays plain text. Formatting is marked at the start of a line:
//   # Heading            ## Subheading         > Block quote
//   • item  ◦ item  ▪ item  – item  ➤ item  ✓ item  ☐ item  ☑ item  (also "- item" / "* item")
//   1. item   2) item   a. item   b) item     ***  or  ---   (scene break)
// Two leading spaces per level indent a list item. Inside a line:
//   **bold**   _italic_
// Suggested changes (from an editor's Word file, until you accept or reject them):
//   {++added words++}   {--removed words--}
// Everything except the Word export shows the text as if the changes were accepted.
// Exposes a global `Fmt`.
(function () {
  'use strict';

  const BULLETS = '•◦▪–➤✓☐☑';
  const BULLET_RE = new RegExp('^( *)([' + BULLETS + ']|[-*])\\s+(.*)$');
  const NUM_RE = /^( *)(\d{1,3}|[a-zA-Z])([.)])\s+(.*)$/;
  const HEAD_RE = /^(#{1,2})\s+(.*)$/;
  const CENTER_RE = /^><\s?(.*)$/;
  const QUOTE_RE = /^>\s?(.*)$/;
  const BREAK_RE = /^\s*(\*\s*\*\s*\*|-{3,}|#)\s*$/;

  // Split a chapter into blocks. Each block keeps where its text starts in
  // the chapter (`at`), so the page view can open the editor at that spot.
  const CHANGE_RE = /\{\+\+([\s\S]*?)\+\+\}|\{--([\s\S]*?)--\}/g;
  const hasChanges = (t) => /\{\+\+[\s\S]*?\+\+\}|\{--[\s\S]*?--\}/.test(String(t || ''));
  // The text with every suggested change accepted.
  const accept = (t) => String(t || '').replace(CHANGE_RE, (m, a) => (a != null ? a : ''));
  // ...or every suggested change turned down.
  const reject = (t) => String(t || '').replace(CHANGE_RE, (m, a, d) => (d != null ? d : ''));

  // Footnotes: [^the note's text] right after the word it belongs to.
  const FN_RE = /\[\^([^\]]+)\]/g;
  const SUP = (n) => String(n).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');
  // Replace each footnote with mark(n) and collect the notes: { body, notes: [text] }.
  function footnotes(body, mark) {
    const notes = [];
    const out = String(body || '').replace(FN_RE, (m, t) => { notes.push(t.trim()); return (mark || SUP)(notes.length); });
    return { body: out, notes };
  }

  // A picture on its own line: [PICTURE: name of a vault entry with a picture | optional caption]
  const PIC_RE = /^\s*\[PICTURE:\s*([^\]|]+?)\s*(?:\|\s*([^\]]*?))?\s*\]\s*$/i;
  // Picture sizes (for picture books): [PICTURE: name | caption | whole page]. w/h = share of the text
  // area's width and height the picture may fill. Large is how pictures were before sizes (the default).
  // A whole-page picture gets a page to itself and fills it.
  const PIC_SIZES = {
    small: { label: 'Small', w: 0.4, h: 0.3 },
    medium: { label: 'Medium', w: 0.7, h: 0.45 },
    large: { label: 'Large', w: 1, h: 0.62 },
    half: { label: 'Half a page, words below', w: 1, h: 0.5 },   // starts a new page; the words after it go under it
    page: { label: 'Whole page', w: 1, h: 1 },
    // to the very edge of the paper (no margins); with Page setup → Print bleed it runs 0.125" past the edge
    edge: { label: 'Whole page, to the edges', w: 1, h: 1 },
    // one picture across two facing pages (left page + right page), to the edges, like an open book
    spread: { label: 'Two facing pages, to the edges', w: 1, h: 1 },
  };
  const OVER = { top: 'Words over the picture, at the top', bottom: 'Words over the picture, at the bottom' };
  function overOf(word) {
    const w = String(word || '').trim().toLowerCase();
    let m = /^words (?:over the picture, )?(?:at the )?(top|bottom)$/.exec(w);
    return m ? m[1] : '';
  }
  function picSize(word) {
    const w = String(word || '').trim().toLowerCase();
    if (PIC_SIZES[w]) return w;
    if (/^two (facing )?pages(, to the edges)?$|^(two-page )?spread$/.test(w)) return 'spread';
    if (/^(whole page, )?to the edges?$|^(full )?bleed$|^edges?$/.test(w)) return 'edge';
    if (/^(whole|full)( page)?$|^page$/.test(w)) return 'page';
    if (/^half( a)?( page)?(, words below)?$/.test(w)) return 'half';
    return '';
  }
  // More settings for a picture, each a part of its own after the size:
  //   look: the box behind words over the picture   ('' = light)
  //   spot: where the middle of those words goes, { x, y } in % of the picture
  //   crop: { z, x, y } = zoomed in z % at x %, y %
  //   side: beside the words, 'left' or 'right' (small and medium pictures; the text runs around it)
  const LOOKS = { dark: 'dark box', none: 'no box', shadow: 'words with a shadow' };
  const num = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));
  function picExtra(word) {
    const w = String(word || '').trim().toLowerCase();
    for (const k in LOOKS) if (w === LOOKS[k]) return { look: k };
    let m = /^words at (\d+)% ?,? ?(\d+)%$/.exec(w); if (m) return { spot: { x: num(m[1], 0, 100), y: num(m[2], 0, 100) } };
    m = /^zoom (\d+)% at (\d+)% ?,? ?(\d+)%$/.exec(w); if (m) return { crop: { z: num(m[1], 100, 400), x: num(m[2], 0, 100), y: num(m[3], 0, 100) } };
    m = /^beside the words, on the (left|right)$/.exec(w); if (m) return { side: m[1] };
    return null;
  }
  // The part after the name: "caption", "caption | size | …", or "| size | …" (no caption). Parts at the
  // end that are settings are read as settings; the rest is the caption.
  // over: '' (words under the picture, as a caption), 'top' or 'bottom' (the caption's words on the picture).
  function picParts(rest) {
    const out = { caption: '', size: 'large', over: '' }, parts = String(rest || '').split('|').map((x) => x.trim());
    let sized = false;
    while (parts.length) {
      const w = parts[parts.length - 1], x = picExtra(w), key = x && Object.keys(x)[0];
      if (x && out[key] == null) Object.assign(out, x);
      else if (!sized && picSize(w) && (parts.length > 1 || parts[0] === '')) { out.size = picSize(w); sized = true; }
      else if (!out.over && overOf(w)) out.over = overOf(w);
      else break;
      parts.pop();
    }
    out.caption = parts.join(' | ').trim();
    return out;
  }
  // extra: { look, spot, crop, side }
  function picLine(name, caption, size, over, extra) {
    const n = String(name).replace(/[\]|]/g, ' ').trim(), c = String(caption || '').replace(/\]/g, ')').trim(), e = extra || {};
    const set = [size && size !== 'large' && PIC_SIZES[size] ? PIC_SIZES[size].label.toLowerCase() : '', OVER[over] ? OVER[over].toLowerCase() : '',
      over && LOOKS[e.look] || '', over && e.spot ? 'words at ' + num(e.spot.x, 0, 100) + '% ' + num(e.spot.y, 0, 100) + '%' : '',
      e.crop && e.crop.z > 100 ? 'zoom ' + num(e.crop.z, 100, 400) + '% at ' + num(e.crop.x, 0, 100) + '% ' + num(e.crop.y, 0, 100) + '%' : '',
      e.side && /^(small|medium)$/.test(size) ? 'beside the words, on the ' + e.side : ''].filter(Boolean);
    return '[PICTURE: ' + n + (c ? ' | ' + c : set.length ? ' |' : '') + set.map((x) => ' | ' + x).join('') + ']';
  }
  const picLineOf = (b) => picLine(b.name, b.caption, b.size, b.over, b);
  // Which stored picture a block shows: a cropped one is kept beside the whole one (loadPictures makes it).
  const picKey = (b) => String(b.name).toLowerCase() + (b.crop && b.crop.z > 100 ? '\u0001' + b.crop.z + ',' + b.crop.x + ',' + b.crop.y : '');
  function parse(body, opts) {
    if (!(opts && opts.track) && hasChanges(body)) body = accept(body);
    const out = [];
    let pos = 0, prevLine = '';
    for (const line of String(body || '').split('\n')) {
      const at = pos;
      pos += line.length + 1;
      if (!line.trim()) { prevLine = ''; continue; }
      let m;
      if (!isRow(line)) prevLine = '';
      if (BREAK_RE.test(line)) { out.push({ kind: 'break', text: '', at }); continue; }
      if ((m = PIC_RE.exec(line))) { const ps = picParts(m[2]); out.push({ kind: 'pic', name: m[1].trim(), caption: ps.caption, text: ps.caption, size: ps.size, over: ps.over, look: ps.look, spot: ps.spot, crop: ps.crop, side: ps.side, at }); continue; }
      if ((m = HEAD_RE.exec(line))) { out.push({ kind: m[1].length === 1 ? 'h1' : 'h2', text: m[2].trim(), at: at + m[1].length + 1 }); continue; }
      if (ROW_LINE_RE.test(line)) { const r = out[out.length - 1]; if (r && r.kind === 'row' && r.first) r.head = true; else if (r && r.kind === 'row') { /* a line inside the table */ } continue; }
      if (ROW_RE.test(line)) {
        const prev = out[out.length - 1], cells = cellsOf(line), more = prev && prev.kind === 'row' && prevLine === 'row';
        const b = { kind: 'row', cells, text: cells.join(' \u2003'), at, len: line.length, first: !more, group: more ? prev.group : { cols: 0 } };
        b.group.cols = Math.max(b.group.cols, cells.length);
        out.push(b); prevLine = 'row'; continue;
      }
      if ((m = CENTER_RE.exec(line))) { if (m[1].trim()) out.push({ kind: 'center', text: m[1].trim(), at: at + line.length - m[1].trimStart().length }); continue; }
      if ((m = QUOTE_RE.exec(line))) { out.push({ kind: 'quote', text: m[1].trim(), at: at + line.indexOf(m[1]) }); continue; }
      if ((m = BULLET_RE.exec(line))) {
        const mark = m[2] === '-' || m[2] === '*' ? '•' : m[2];
        out.push({ kind: 'item', mark, level: Math.min(4, Math.floor(m[1].length / 2)), text: m[3], at: at + line.length - m[3].length });
        continue;
      }
      if ((m = NUM_RE.exec(line))) {
        out.push({ kind: 'item', mark: m[2] + m[3], level: Math.min(4, Math.floor(m[1].length / 2)), text: m[4], at: at + line.length - m[4].length });
        continue;
      }
      out.push({ kind: 'p', text: line.trim(), at: at + (line.length - line.trimStart().length) });
    }
    return out;
  }

  // Inline runs: [{ t, b, i, u, s }] from **bold**, _italic_, __underline__ and ~~crossed out~~. With { track: true }, suggested changes
  // stay in, marked ins/del (for the Word export); otherwise they read as accepted.
  function runs(text, opts) {
    text = String(text || '');
    if (!hasChanges(text)) return plainRuns(text);
    if (!(opts && opts.track)) return plainRuns(accept(text));
    const out = [];
    let last = 0, m;
    CHANGE_RE.lastIndex = 0;
    const re = new RegExp(CHANGE_RE.source, 'g');
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(...plainRuns(text.slice(last, m.index)));
      const ins = m[1] != null;
      for (const r of plainRuns(ins ? m[1] : m[2])) out.push(Object.assign(r, ins ? { ins: true } : { del: true }));
      last = re.lastIndex;
    }
    if (last < text.length) out.push(...plainRuns(text.slice(last)));
    return out;
  }
  // The marks inside a line: **bold**, _italic_, __underline__, ~~crossed out~~. One place finds them for
  // the writing page, Page view and every export. Returns [{ s, e, mk, is, ie }] (outer marks only;
  // look inside is..ie again for marks within marks).
  const SPAN_RE = /\*\*(?=\S)(.+?)\*\*|~~(?=[^\s~])(.+?)~~|(^|[^\w])__(?=[^\s_]|_[^\s_])(.+?)__(?=[^\w]|$)|(^|[^\w])_(?=[^\s_])(.+?)_(?=[^\w]|$)/g;
  function spans(text) {
    const out = [], re = new RegExp(SPAN_RE.source, 'g');
    let m;
    while ((m = re.exec(text))) {
      const mk = m[1] != null ? '**' : m[2] != null ? '~~' : m[4] != null ? '__' : '_';
      const s = m.index + (m[3] || m[5] || '').length, e = m.index + m[0].length;
      out.push({ s, e, mk, is: s + mk.length, ie: e - mk.length });
    }
    return out;
  }
  const FLAG = { '**': 'b', _: 'i', __: 'u', '~~': 's' };
  function plainRuns(text, on, depth) {
    const out = [], d = depth || 0;
    const put = (t) => { if (t) out.push(Object.assign({ t }, on)); };
    let last = 0;
    if (d < 4) for (const x of spans(text)) {
      put(text.slice(last, x.s));
      out.push(...plainRuns(text.slice(x.is, x.ie), Object.assign({}, on, { [FLAG[x.mk]]: true }), d + 1));
      last = x.e;
    }
    put(text.slice(last));
    return out;
  }
  // The other way: pieces [{ t, b, i, u, s, ins, del }] (from Word, or pasted) -> text with marks.
  // Marks never touch a space on the inside, and neighbors with the same look share one pair.
  function marked(segs) {
    const list = [];
    for (const g of segs) {
      const x = Object.assign({}, g, { t: String(g.t).replace(/\n/g, ' ') });
      if (x.t) list.push(x);
    }
    const same = (a, b) => a && b && ['b', 'i', 'u', 's'].every((k) => !a[k] === !b[k]);
    list.forEach((x, n) => { if (!x.t.trim() && same(list[n - 1], list[n + 1])) for (const k of ['b', 'i', 'u', 's']) x[k] = list[n - 1][k]; });
    const word = (c) => !!c && /\w/.test(c);
    const emit = (l, keys, before, after) => {
      if (!keys.length) return l.map((x) => x.t).join('');
      const [mk, k] = keys[0];
      let out = '';
      for (let n = 0; n < l.length;) {
        let z = n; while (z < l.length && !l[z][k] === !l[n][k]) z++;
        const part = l.slice(n, z);
        const prev = n ? l[n - 1].t.slice(-1) : before, next = z < l.length ? l[z].t[0] : after;
        const inner = emit(part, keys.slice(1), l[n][k] ? '' : prev, l[n][k] ? '' : next);
        const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
        // _ and __ only work at the edge of a word.
        const ok = l[n][k] && m[2] && !(mk[0] === '_' && ((!m[1] && word(prev)) || (!m[3] && word(next))));
        out += ok ? m[1] + mk + m[2] + mk + m[3] : inner;
        n = z;
      }
      return out;
    };
    const KEYS = [['**', 'b'], ['~~', 's'], ['__', 'u'], ['_', 'i']];
    let out = '';
    for (let n = 0; n < list.length;) {
      const mode = list[n].ins ? 'ins' : list[n].del ? 'del' : '';
      let z = n; while (z < list.length && (list[z].ins ? 'ins' : list[z].del ? 'del' : '') === mode) z++;
      const t = emit(list.slice(n, z), KEYS, mode ? '' : n ? list[n - 1].t.slice(-1) : '', mode ? '' : z < list.length ? list[z].t[0] : '');
      out += mode === 'ins' ? '{++' + t + '++}' : mode === 'del' ? '{--' + t + '--}' : t;
      n = z;
    }
    return out;
  }
  // Put a mark around the selected words, or take it off again. Each line gets its own pair.
  // Returns { v, s, e }: the new text and selection.
  const LINE_START = /^(#{1,2} |>< ?|> ?| *(?:[•◦▪–➤✓☐☑]|[-*]|\d{1,3}[.)]|[a-zA-Z][.)]) +)/;
  function toggle(v, s, e, mk) {
    const n = mk.length, bits = [];
    let at = s;
    for (const line of v.slice(s, e).split('\n')) {
      let a = at, b = at + line.length;
      at = b + 1;
      if (a === 0 || v[a - 1] === '\n') { const m = LINE_START.exec(line); if (m) a += m[0].length; }
      while (a < b && /\s/.test(v[a])) a++;
      while (b > a && /\s/.test(v[b - 1])) b--;
      // Down to the words themselves: any marks around them are looked at below.
      const inner = /^[*_~]*([\s\S]*?)[*_~]*$/.exec(v.slice(a, b))[1];
      if (!inner) continue;
      a += v.slice(a, b).indexOf(inner); b = a + inner.length;
      bits.push([a, b, /[*_~]*$/.exec(v.slice(0, a))[0], /^[*_~]*/.exec(v.slice(b))[0]]);
    }
    if (!bits.length) return { v, s, e };
    // '_' and '__' share a character: 1 = italic, 2 = underline, 3 = both.
    const count = (t) => t.split(mk[0]).length - 1;
    const has = (t) => (mk === '_' ? count(t) % 2 === 1 : count(t) >= 2);
    const state = bits.map(([, , l, r]) => has(l) && has(r));
    const off = state.every(Boolean), edits = []; // [place, characters to take out, characters to put in]
    bits.forEach(([a, b, l, r], k) => {
      if (off) edits.push([a - l.length + l.lastIndexOf(mk), n, ''], [b + r.indexOf(mk), n, '']);
      else if (!state[k]) edits.push([a, 0, mk], [b, 0, mk]);
    });
    let out = '', last = 0;
    for (const [p, del, ins] of edits) { out += v.slice(last, p) + ins; last = p + del; }
    out += v.slice(last);
    // Where the selection ends up: inside the new marks.
    const map = (q, start) => { let d = 0; for (const [p, del, ins] of edits) { if (p < q || (p === q && start)) d += ins.length - Math.min(del, Math.max(0, q - p)); } return q + d; };
    return { v: out, s: map(s, true), e: map(e, false) };
  }

  // ---- Tables: each row is a line, | like | this |. A | --- | --- | line under the first row makes it a heading row. ----
  const ROW_RE = /^\s*\|(.*\|.*)\|\s*$/, ROW_LINE_RE = /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/;
  const isRow = (line) => ROW_RE.test(line) || ROW_LINE_RE.test(line);
  const cellsOf = (line) => { const m = ROW_RE.exec(line); return m ? m[1].split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|')) : null; };
  const rowLine = (cells) => '| ' + cells.map((c) => String(c == null ? '' : c).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|')).join(' | ') + ' |';
  function tableLines(rows, head) {
    const cols = Math.max(2, ...rows.map((r) => r.length));
    const out = rows.map((r) => rowLine(Array.from({ length: cols }, (_, i) => r[i] || '')));
    if (head && out.length) out.splice(1, 0, '|' + ' --- |'.repeat(cols));
    return out.join('\n');
  }

  // ---- Page setup ----
  const PAGES = {
    letter: { label: 'Letter (8.5 × 11 in)', w: 8.5, h: 11 },
    a4: { label: 'A4 (8.27 × 11.69 in)', w: 8.27, h: 11.69 },
    trade: { label: 'Book 6 × 9 in', w: 6, h: 9 },
    digest: { label: 'Book 5.5 × 8.5 in', w: 5.5, h: 8.5 },
    novel: { label: 'Book 5.25 × 8 in', w: 5.25, h: 8 },
    pocket: { label: 'Book 5 × 8 in', w: 5, h: 8 },
    // Picture-book sizes (Amazon KDP's usual children's book trims)
    sq85: { label: 'Picture book 8.5 × 8.5 in (square)', w: 8.5, h: 8.5 },
    sq8: { label: 'Picture book 8 × 8 in (square)', w: 8, h: 8 },
    pb810: { label: 'Picture book 8 × 10 in (tall)', w: 8, h: 10 },
    pb108: { label: 'Picture book 10 × 8 in (wide)', w: 10, h: 8 },
    pb118: { label: 'Picture book 11 × 8.5 in (wide)', w: 11, h: 8.5 },
  };
  // css: font used on screen (bundled, works offline); word: font name in the Word file.
  const FONTS = {
    times: { label: 'Times New Roman style', css: 'Tinos', word: 'Times New Roman' },
    garamond: { label: 'Garamond', css: 'EB Garamond', word: 'Garamond' },
    courier: { label: 'Courier (typewriter)', css: 'Courier Prime', word: 'Courier New' },
    arial: { label: 'Arial style', css: 'Arimo', word: 'Arial' },
  };
  const SPACING = { 1: 'Single', 1.5: '1.5 lines', 2: 'Double' };
  const DEFAULTS = { page: 'letter', font: 'times', size: 12, spacing: 2, margin: 1, indent: true, border: false, bleed: false, pageNumbers: true, chapterNewPage: true, view: 'flip',
    print: false, chapterRight: false,
    // Book design: the look of chapter openings and scene breaks (Page view, PDF, ebook and Word).
    theme: 'classic', chapterLabel: 'none', dropCap: false, smallCaps: false, ornament: 'stars' };

  // ---- Book design ----
  const THEMES = {
    classic: 'Classic: bold, centered chapter titles',
    elegant: 'Elegant: small capitals, italic title, a thin rule',
    fantasy: 'Fantasy: an ornament above a large title',
    modern: 'Modern: big chapter number, title on the left',
    minimal: 'Minimal: just the title, lots of space',
  };
  const ORNAMENTS = { stars: '*   *   *', fleuron: '❦', asterism: '⁂', diamond: '◆  ◆  ◆', tilde: '~  ~  ~', line: '———', blank: ' ' };
  const ORNAMENT_LABELS = { stars: '* * *', fleuron: '❦ (leaf)', asterism: '⁂', diamond: '◆ ◆ ◆', tilde: '~ ~ ~', line: '——— (a line)', blank: 'Blank space' };
  const LABELS = { none: 'No label', word: 'Chapter One', number: 'Chapter 1', roman: 'Chapter I', numeral: '1 (number only)' };
  const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function numberWord(n) {
    if (n < 20) return ONES[n] || String(n);
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + numberWord(n % 100) : '');
    return String(n);
  }
  function roman(n) {
    let out = '';
    for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { out += r; n -= v; }
    return out;
  }
  // The small line above a chapter title ("Chapter One"), or '' for none.
  function chapterLabel(s, n) {
    const k = s.chapterLabel || 'none';
    if (k === 'none' || !n) return '';
    return k === 'word' ? 'Chapter ' + numberWord(n) : k === 'roman' ? 'Chapter ' + roman(n) : k === 'numeral' ? String(n) : 'Chapter ' + n;
  }
  const ornament = (s) => ORNAMENTS[s.ornament] || ORNAMENTS.stars;
  // Chapter numbers for a list of chapters (parts and back matter left out): Map(id -> n).
  function chapterNumbers(chapters) {
    const out = new Map(); let n = 0;
    for (const c of chapters) if (!c.part && !c.back) out.set(c.id, ++n);
    return out;
  }
  // The first letter (after any opening quote) and the next few words, for drop caps and small caps.
  function opening(text) {
    const m = /^([“"‘'(\[]*)(\S)(\S*(?:\s+\S+){0,3})/.exec(text);
    if (!m) return null;
    return { lead: m[1], letter: m[2], rest: m[3], len: m[0].length };
  }

  // ---- Printed books: the inside margin (gutter) grows with the page count, as Amazon KDP asks ----
  function gutterFor(pages) {
    if (pages <= 150) return 0.375;
    if (pages <= 300) return 0.5;
    if (pages <= 500) return 0.625;
    if (pages <= 700) return 0.75;
    return 0.875;
  }
  // A rough page count before laying out (words per page from the page size, font and spacing).
  function estimatePages(s, words) {
    const p = PAGES[s.page] || PAGES.letter;
    const perLine = ((p.w - 2 * s.margin) * 72) / (s.size * 0.5) / 5.8;
    return Math.max(1, Math.ceil(words / Math.max(1, perLine * linesPerPage(s))));
  }

  // ---- Front and back matter from a book's details ----
  function details(book) { return Object.assign({ subtitle: '', author: '', copyright: '', isbn: '', dedication: '', ack: '', about: '', contact: '', cover: '', rights: '' }, (book && book.details) || {}); }
  function copyrightLines(book) {
    const d = details(book);
    if (book && book.kind === 'article') return [];
    if (!d.author && !d.copyright && !d.isbn) return [];
    const lines = (d.copyright || ('Copyright © ' + new Date().getFullYear() + ' ' + (d.author || '') + '. All rights reserved.')).split('\n');
    if (d.isbn) lines.push('ISBN ' + d.isbn);
    return lines.filter((l) => l.trim());
  }
  // Extra sections that go after the last chapter.
  function backMatter(book) {
    const d = details(book), out = [];
    if (book && book.kind === 'article') return out;
    if (d.ack.trim()) out.push({ id: '', title: 'Acknowledgments', body: d.ack, back: true });
    if (d.about.trim()) out.push({ id: '', title: 'About the Author', body: d.about, back: true });
    return out;
  }

  function settings(book) { return Object.assign({}, DEFAULTS, (book && book.format) || {}); }

  // Approximate lines per page: content height / line height (Word's single line ≈ 1.15 × font size).
  function linesPerPage(s) {
    const p = PAGES[s.page] || PAGES.letter;
    const contentPt = (p.h - 2 * s.margin) * 72;
    return Math.max(1, Math.floor(contentPt / (s.size * 1.15 * s.spacing)));
  }

  self.Fmt = { LOOKS, picLineOf, picKey, spans, marked, toggle, isRow, cellsOf, tableLines, FN_RE, footnotes, SUP, PIC_RE, PIC_SIZES, OVER, picSize, picParts, picLine, THEMES, ORNAMENTS, ORNAMENT_LABELS, LABELS, chapterLabel, ornament, chapterNumbers, opening, numberWord, roman, BULLETS, parse, runs, hasChanges, accept, reject, CHANGE_RE, PAGES, FONTS, SPACING, DEFAULTS, settings, linesPerPage, gutterFor, estimatePages, details, copyrightLines, backMatter };
})();
