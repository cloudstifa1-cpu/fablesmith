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
    return '';
  }
  // The part after the name: "caption", "caption | size", or "| size" (no caption).
  // Trailing parts that are a size or a "words over" place are settings; the rest is the caption.
  // over: '' (words under the picture, as a caption), 'top' or 'bottom' (the caption's words on the picture).
  function picParts(rest) {
    let caption = String(rest || '').trim(), size = 'large', over = '', sizeSet = false;
    for (let i = 0; i < 2; i++) {
      const m = /^(.*?)\s*\|\s*([^|]*)$/.exec(caption);
      if (m && !sizeSet && picSize(m[2])) { caption = m[1].trim(); size = picSize(m[2]); sizeSet = true; }
      else if (m && !over && overOf(m[2])) { caption = m[1].trim(); over = overOf(m[2]); }
      else break;
    }
    if (/^\|/.test(String(rest || '').trim())) {   // "| size" with no caption at all
      if (!sizeSet && picSize(caption)) { size = picSize(caption); caption = ''; }
      else if (!over && overOf(caption)) { over = overOf(caption); caption = ''; }
    }
    return { caption, size, over };
  }
  function picLine(name, caption, size, over) {
    const n = String(name).replace(/[\]|]/g, ' ').trim(), c = String(caption || '').replace(/\]/g, ')').trim();
    const z = size && size !== 'large' && PIC_SIZES[size] ? PIC_SIZES[size].label.toLowerCase() : '';
    const o = OVER[over] ? OVER[over].toLowerCase() : '';
    const tail = (z ? ' | ' + z : '') + (o ? ' | ' + o : '');
    return '[PICTURE: ' + n + (c ? ' | ' + c : tail ? ' |' : '') + tail + ']';
  }
  function parse(body, opts) {
    if (!(opts && opts.track) && hasChanges(body)) body = accept(body);
    const out = [];
    let pos = 0;
    for (const line of String(body || '').split('\n')) {
      const at = pos;
      pos += line.length + 1;
      if (!line.trim()) continue;
      let m;
      if (BREAK_RE.test(line)) { out.push({ kind: 'break', text: '', at }); continue; }
      if ((m = PIC_RE.exec(line))) { const ps = picParts(m[2]); out.push({ kind: 'pic', name: m[1].trim(), caption: ps.caption, text: ps.caption, size: ps.size, over: ps.over, at }); continue; }
      if ((m = HEAD_RE.exec(line))) { out.push({ kind: m[1].length === 1 ? 'h1' : 'h2', text: m[2].trim(), at: at + m[1].length + 1 }); continue; }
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

  // Inline runs: [{ t, b, i }] from **bold** and _italic_. With { track: true }, suggested changes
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
  function plainRuns(text) {
    const out = [];
    const re = /\*\*(.+?)\*\*|(^|[^\w])_(.+?)_(?=[^\w]|$)/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m[1] != null) {
        if (m.index > last) out.push({ t: text.slice(last, m.index) });
        const bi = /^_(.+)_$/.exec(m[1]); // **_bold italic_**
        out.push(bi ? { t: bi[1], b: true, i: true } : { t: m[1], b: true });
      } else {
        const s = m.index + m[2].length;
        if (s > last) out.push({ t: text.slice(last, s) });
        out.push({ t: m[3], i: true });
      }
      last = re.lastIndex;
    }
    if (last < text.length) out.push({ t: text.slice(last) });
    return out;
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

  self.Fmt = { FN_RE, footnotes, SUP, PIC_RE, PIC_SIZES, OVER, picSize, picParts, picLine, THEMES, ORNAMENTS, ORNAMENT_LABELS, LABELS, chapterLabel, ornament, chapterNumbers, opening, numberWord, roman, BULLETS, parse, runs, hasChanges, accept, reject, CHANGE_RE, PAGES, FONTS, SPACING, DEFAULTS, settings, linesPerPage, gutterFor, estimatePages, details, copyrightLines, backMatter };
})();
