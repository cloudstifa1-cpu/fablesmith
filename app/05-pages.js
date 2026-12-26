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

