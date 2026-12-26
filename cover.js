// Cover maker (Book menu → Cover maker, route #/cover/<book>).
// Makes the cover itself: a picture, the title, subtitle, a short line at the top, the author, and the
// back-cover words. Two kinds:
//   - Ebook: 1600 × 2560 pixels (what Amazon and the other stores ask for).
//   - Paperback: the full cover in one piece (back, spine, front) with 0.125" bleed at 300 DPI, sized from
//     the book's Page setup size and page count, the same sums as Book menu → Cover size.
// Saved with the book as `book.coverDesign`. Downloads: ebook JPEG, paperback PDF (one page at the exact
// full-cover size, what Amazon KDP takes), the front as JPEG. "Use as the ebook cover" puts it in Book details.
// Pictures: upload, a vault entry's picture, or AI: the website's free pictures (window.FABLE_IMAGINE, set by
// the website) or the member's own OpenRouter account (FableAI). Text AI (own key) writes the back-cover
// words and describes a picture. Exposes `FableCover`; `window.__cover` is the test hook.
(function () {
  'use strict';

  // [family, name in the list, has bold]
  const FONTS = [
    ['Cinzel', 'Cinzel (fantasy, history)', true],
    ['Playfair Display', 'Playfair (literary, mystery)', true],
    ['Bebas Neue', 'Bebas Neue (thriller, action)', false],
    ['UnifrakturMaguntia', 'Blackletter (gothic, horror)', false],
    ['Cormorant Garamond', 'Cormorant (romance, poetry)', true],
    ['Great Vibes', 'Great Vibes (handwriting)', false],
    ['EB Garamond', 'EB Garamond (classic)', true],
    ['Tinos', 'Tinos (plain serif)', true],
    ['Arimo', 'Arimo (plain, modern)', true],
    ['Cinzel Decorative', 'Cinzel Decorative (epic fantasy)', true],
    ['MedievalSharp', 'MedievalSharp (medieval, history)', false],
    ['Oswald', 'Oswald (tall, thriller)', true],
    ['Montserrat', 'Montserrat (nonfiction, business)', true],
    ['Abril Fatface', 'Abril Fatface (literary, bold)', false],
    ['Orbitron', 'Orbitron (science fiction)', true],
    ['Creepster', 'Creepster (horror)', false],
    ['Bangers', 'Bangers (children, comics)', false],
    ['Pacifico', 'Pacifico (sweet, funny)', false],
    ['Dancing Script', 'Dancing Script (romance)', true],
  ];
  const BODY = 'EB Garamond';
  const LAYOUTS = { classic: 'Classic: title at the top, author at the bottom', bold: 'Big title in the middle', minimal: 'Title near the bottom', banner: 'Title on a band across the middle' };
  const EBOOK = { w: 6.25, h: 10, dpi: 256 }; // 1600 × 2560 pixels
  const AI_MODEL = 'flux-2-dev';              // the website's free picture model for covers
  const OR_MODEL = 'google/gemini-2.5-flash-image'; // own OpenRouter account
  const NO_WORDS = ' Book cover artwork only: no words, no letters, no title, no lettering, no logos. Tall portrait picture, strong focal point, room at the top and bottom for the title and author.';

  const DEF = () => ({
    mode: 'ebook', pages: 0, paper: 'cream',
    art: '', artWrap: false, artZoom: 1, artX: 0.5, artY: 0.5,
    bg: '#16203a', bg2: '#05070d', shade: 0.5,
    layout: 'classic', font: 'Cinzel', caps: true, color: '#f6ead2', accent: '#e8b84a', glow: true,
    title: '', subtitle: '', tagline: '', author: '', blurb: '', spine: true, prompt: '', guides: true,
    move: {},                                   // words moved by hand: { title: { x, y, s } }, shares of the front, and a size
    fx: 'none', color2: '#d9a441', curve: 0,    // the title's letters
    filter: 'none', frame: 'none', pics: [],    // pics: more pictures on the front, { id, src, x, y, w, r }
    photo: '', bio: '', logo: '',               // back cover and spine extras
    printer: 'kdp', spineIn: 0, fullW: 0, fullH: 0, // the printer's own numbers, typed in
  });
  const FX = { none: 'Plain', outline: 'Outline', gradient: 'Two colors, top to bottom' };
  const FILTERS = { none: 'None', bw: 'Black and white', sepia: 'Old photo', warm: 'Warm', cool: 'Cool', drama: 'Deep and dramatic', faded: 'Faded' };
  const FRAMES = { none: 'None', line: 'Thin line', double: 'Double line', corners: 'Corners' };
  const PIECES = { title: 'Title', subtitle: 'Subtitle', tagline: 'Short line', author: 'Author' };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bold = (fam) => !!(FONTS.find((f) => f[0] === fam) || [0, 0, false])[2];
  const fontStr = (px, fam, weight, italic) => (italic ? 'italic ' : '') + (weight || 400) + ' ' + Math.max(1, Math.round(px)) + 'px "' + fam + '"';

  // ---- Sizes, in inches ----
  function geometry(D, book, PAPERS) {
    if (D.mode !== 'paper' && D.mode !== 'hard') {
      const f = { x: 0, y: 0, w: EBOOK.w, h: EBOOK.h };
      return { kind: 'ebook', W: EBOOK.w, H: EBOOK.h, dpi: EBOOK.dpi, bleed: 0, front: f, trimFront: f, spine: null, back: null };
    }
    const s = Fmt.settings(book), P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    const thick = (PAPERS[D.paper] || PAPERS.cream)[1];
    const pages = Math.max(24, parseInt(D.pages, 10) || 24);
    const ingram = D.printer === 'ingram';
    if (D.mode === 'hard') {
      // Printed on the hard cover itself. Boards, hinge and wrap are the printer's: the full size and the spine come
      // from the printer's own calculator. Until they are typed in, these are close guesses for the preview only.
      const wrapIn = ingram ? 0.625 : 0.59, hinge = ingram ? 0.5 : 0.4;
      const sw = +D.spineIn || pages * thick + 0.2, H = +D.fullH || P.h + (ingram ? 1.5 : 1.42), W = +D.fullW || 2 * (P.w + (ingram ? 0.94 : 0.99)) + sw;
      const side = (W - sw) / 2, x2 = side + sw;
      return {
        kind: 'paper', hard: true, W, H, dpi: 300, bleed: wrapIn, hinge, pages, spineW: sw, trim: { w: side - wrapIn, h: H - 2 * wrapIn }, typed: !!(+D.spineIn && +D.fullW && +D.fullH),
        back: { x: 0, y: 0, w: side, h: H }, trimBack: { x: wrapIn, y: wrapIn, w: side - wrapIn - hinge, h: H - 2 * wrapIn },
        spine: { x: side, y: 0, w: sw, h: H },
        front: { x: x2, y: 0, w: side, h: H }, trimFront: { x: x2 + hinge, y: wrapIn, w: side - wrapIn - hinge, h: H - 2 * wrapIn },
        face: { x: x2, y: wrapIn, w: side - wrapIn, h: H - 2 * wrapIn },
      };
    }
    const sp = (ingram && +D.spineIn) || pages * thick, b = 0.125;
    const W = b + P.w + sp + P.w + b, H = P.h + 2 * b;
    return {
      kind: 'paper', W, H, dpi: 300, bleed: b, pages, spineW: sp, trim: P, typed: !ingram || !!+D.spineIn,
      back: { x: 0, y: 0, w: b + P.w, h: H }, trimBack: { x: b, y: b, w: P.w, h: P.h },
      spine: { x: b + P.w, y: 0, w: sp, h: H },
      front: { x: b + P.w + sp, y: 0, w: P.w + b, h: H }, trimFront: { x: b + P.w + sp, y: b, w: P.w, h: P.h },
    };
  }
  // Where words may go: 0.25" inside the trim on paper (Amazon asks for at least 0.125"), 6% in on an ebook.
  function safeBox(t, G) {
    const m = G.kind === 'paper' ? 0.25 : t.w * 0.06;
    return { x: t.x + m, y: t.y + m * (G.kind === 'paper' ? 1 : 0.8), w: t.w - 2 * m, h: t.h - 2 * m * (G.kind === 'paper' ? 1 : 0.8) };
  }
  const px = (r, k) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k });

  // ---- Words ----
  function wrap(g, text, maxW) {
    const out = [];
    for (const para of String(text || '').split('\n')) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); continue; }
      let line = words[0];
      for (const w of words.slice(1)) {
        if (g.measureText(line + ' ' + w).width <= maxW) line += ' ' + w;
        else { out.push(line); line = w; }
      }
      out.push(line);
    }
    return out;
  }
  // The biggest size (from `start` down) at which the words fit the box.
  function fit(g, text, o) {
    const { fam, weight, italic, maxW, maxH, start, maxLines = 4, lh = 1.12, min = 6 } = o;
    let size = start, lines = [];
    for (let i = 0; i < 80; i++) {
      g.font = fontStr(size, fam, weight, italic);
      lines = wrap(g, text, maxW);
      const wide = Math.max(0, ...lines.map((l) => g.measureText(l).width));
      if ((lines.length <= maxLines && wide <= maxW + 0.5 && lines.length * size * lh <= maxH) || size <= min) break;
      size *= 0.95;
    }
    return { size, lines, height: lines.length * size * lh, lh };
  }
  // The cover being drawn: words with a key can be moved and sized by hand, and where they land is remembered.
  let NOW = null;
  function put(g, F, x, y, o) {
    const { fam, weight, italic, color, align = 'center', glow } = o;
    const M = (o.key && NOW && (NOW.D.move || {})[o.key]) || null, fx = o.key === 'title' && NOW ? NOW.D : null;
    const size = F.size * (M ? clamp(+M.s || 1, 0.2, 6) : 1), step = size * F.lh;
    g.save();
    g.font = fontStr(F.size, fam, weight, italic);
    const wide0 = Math.max(1, ...F.lines.map((l) => g.measureText(l).width)), grow = size / F.size;
    let cx = align === 'left' ? x + wide0 / 2 : x, cy = y + F.height / 2;
    if (M) { cx += (+M.x || 0) * NOW.F.w; cy += (+M.y || 0) * NOW.F.h; }
    const wide = wide0 * grow, tall = F.lines.length * step, top = cy - tall / 2;
    g.font = fontStr(size, fam, weight, italic);
    g.textBaseline = 'top'; g.fillStyle = color; g.lineJoin = 'round';
    const shadow = () => { if (glow) { g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = Math.max(2, size * 0.18); g.shadowOffsetY = size * 0.03; } };
    const letters = (t, lx, ly) => {
      shadow();
      if (fx && fx.fx === 'outline') { g.strokeStyle = fx.color2; g.lineWidth = Math.max(1, size * 0.11); g.strokeText(t, lx, ly); g.shadowColor = 'transparent'; }
      if (fx && fx.fx === 'gradient') { const gr = g.createLinearGradient(0, ly + size * 0.1, 0, ly + size * 0.9); gr.addColorStop(0, color); gr.addColorStop(1, fx.color2); g.fillStyle = gr; }
      g.fillText(t, lx, ly);
    };
    const bend = fx ? clamp(+fx.curve || 0, -1, 1) * 1.7 : 0; // how much of a circle the widest line goes round
    let sag = 0;
    if (Math.abs(bend) > 0.05) {
      const R = wide / Math.abs(bend), up = bend > 0; sag = R * (1 - Math.cos(Math.abs(bend) / 2));
      g.textAlign = 'center';
      F.lines.forEach((l, i) => {
        const all = g.measureText(l).width, rr = up ? R - i * step : R + i * step, chars = [...l];
        let done = '';
        for (const ch of chars) {
          const before = g.measureText(done).width; done += ch;
          const a = ((before + g.measureText(done).width) / 2 - all / 2) / Math.max(rr, size) * (up ? 1 : -1);
          g.save(); g.translate(cx, up ? top - sag / 2 + R : top + sag / 2 - R); g.rotate(a); letters(ch, 0, up ? -rr : rr); g.restore();
        }
      });
    } else {
      g.textAlign = align;
      F.lines.forEach((l, i) => letters(l, align === 'left' ? cx - wide / 2 : cx, top + i * step));
    }
    g.restore();
    if (o.key && NOW) NOW.boxes.push({ key: o.key, x: cx - wide / 2, y: top - sag / 2, w: wide, h: tall + sag });
  }
  const caps = (D, t) => (D.caps ? String(t || '').toUpperCase() : String(t || ''));

  // ---- Drawing (k = pixels per inch) ----
  function drawArt(g, img, box, D) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(box.w / iw, box.h / ih) * clamp(+D.artZoom || 1, 1, 4);
    const dw = iw * s, dh = ih * s;
    g.save();
    g.beginPath(); g.rect(box.x, box.y, box.w, box.h); g.clip();
    g.drawImage(img, box.x + (box.w - dw) * clamp(+D.artX, 0, 1), box.y + (box.h - dh) * clamp(+D.artY, 0, 1), dw, dh);
    g.restore();
  }
  // Filters: colors laid over the picture (works the same in every browser and in the full-size file).
  function drawFilter(g, box, name) {
    const lay = { bw: [['saturation', '#808080']], sepia: [['saturation', '#808080'], ['soft-light', '#c08a48'], ['multiply', '#f2dcb8']], warm: [['soft-light', 'rgba(255,150,60,.55)']], cool: [['soft-light', 'rgba(40,120,220,.6)']],
      drama: [['overlay', 'rgba(20,20,26,.45)'], ['saturation', 'rgba(128,128,128,.35)']], faded: [['saturation', 'rgba(128,128,128,.45)'], ['screen', 'rgba(70,72,80,.7)']] }[name];
    if (!lay) return;
    g.save();
    for (const [how, color] of lay) { g.globalCompositeOperation = how; g.fillStyle = color; g.fillRect(box.x, box.y, box.w, box.h); }
    g.restore();
  }
  function drawFrame(g, D, G, k) {
    if (!(D.frame in FRAMES) || D.frame === 'none') return;
    const m = G.kind === 'paper' ? 0.19 : 0.2, t = px({ x: G.trimFront.x + m, y: G.trimFront.y + m, w: G.trimFront.w - 2 * m, h: G.trimFront.h - 2 * m }, k), n = k * 0.45;
    g.save(); g.strokeStyle = D.accent; g.lineWidth = Math.max(1, k * 0.018);
    if (D.frame === 'corners') {
      for (const [x, y, a, b] of [[t.x, t.y, 1, 1], [t.x + t.w, t.y, -1, 1], [t.x, t.y + t.h, 1, -1], [t.x + t.w, t.y + t.h, -1, -1]]) {
        g.beginPath(); g.moveTo(x + a * n, y); g.lineTo(x, y); g.lineTo(x, y + b * n);
        g.moveTo(x + a * n * 0.6, y + b * n * 0.16); g.lineTo(x + a * n * 0.16, y + b * n * 0.16); g.lineTo(x + a * n * 0.16, y + b * n * 0.6); g.stroke();
      }
    } else { g.strokeRect(t.x, t.y, t.w, t.h); if (D.frame === 'double') { const e = k * 0.06; g.lineWidth = Math.max(1, k * 0.009); g.strokeRect(t.x + e, t.y + e, t.w - 2 * e, t.h - 2 * e); } }
    g.restore();
  }
  // More pictures on the front, in the order they were added, under the words.
  function drawPics(g, D, G, k, imgs) {
    const F = px(G.front, k);
    for (const p of D.pics || []) {
      const im = imgs && imgs.get(p.id); if (!im) continue;
      const w = F.w * clamp(+p.w || 0.5, 0.03, 3), hh = w * (im.naturalHeight || im.height) / (im.naturalWidth || im.width), cx = F.x + F.w * p.x, cy = F.y + F.h * p.y;
      g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip(); g.translate(cx, cy); g.rotate((+p.r || 0) * Math.PI / 180); g.drawImage(im, -w / 2, -hh / 2, w, hh); g.restore();
      if (NOW) NOW.boxes.push({ key: 'pic:' + p.id, x: cx - w / 2, y: cy - hh / 2, w, h: hh });
    }
  }
  function shadeBand(g, box, from, to, a, peakAt) {
    const gr = g.createLinearGradient(0, box.y + box.h * from, 0, box.y + box.h * to);
    const c = (x) => 'rgba(0,0,0,' + clamp(x, 0, 1) + ')';
    if (peakAt === 'top') { gr.addColorStop(0, c(a)); gr.addColorStop(1, c(0)); }
    else if (peakAt === 'bottom') { gr.addColorStop(0, c(0)); gr.addColorStop(1, c(a)); }
    else { gr.addColorStop(0, c(0)); gr.addColorStop(0.5, c(a)); gr.addColorStop(1, c(0)); }
    g.fillStyle = gr; g.fillRect(box.x, box.y + box.h * from, box.w, box.h * (to - from));
  }
  function drawFront(g, D, G, k) {
    const F = px(G.front, k), S = px(safeBox(G.trimFront, G), k);
    const a = clamp(+D.shade || 0, 0, 1);
    const L = D.layout in LAYOUTS ? D.layout : 'classic';
    if (a > 0) {
      if (L === 'classic') { shadeBand(g, F, 0, 0.42, a, 'top'); shadeBand(g, F, 0.72, 1, a, 'bottom'); }
      else if (L === 'bold') { shadeBand(g, F, 0, 0.18, a * 0.8, 'top'); shadeBand(g, F, 0.22, 0.78, a, 'mid'); }
      else if (L === 'minimal') shadeBand(g, F, 0.45, 1, a * 1.1, 'bottom');
    }
    const tw = bold(D.font) ? 700 : 400;
    const T = { fam: D.font, weight: tw, color: D.color, glow: D.glow, key: 'title' };
    const A = { fam: D.font, weight: 400, color: D.accent, glow: D.glow, key: 'author' };
    const title = caps(D, D.title || 'Untitled'), author = caps(D, D.author);
    let y = S.y;
    // A short line at the top (classic, banner, minimal)
    if (D.tagline && L !== 'bold') {
      const Tg = fit(g, D.tagline, { fam: BODY, italic: true, maxW: S.w, maxH: S.h * 0.07, start: S.w * 0.055, maxLines: 2 });
      put(g, Tg, S.x + S.w / 2, y, { key: 'tagline', fam: BODY, italic: true, color: D.accent, glow: D.glow });
      y += Tg.height + S.h * 0.025;
    }
    const sub = (Ti, yy, align, x) => {
      if (!D.subtitle) return 0;
      const Sb = fit(g, D.subtitle, { fam: BODY, italic: true, maxW: S.w * 0.9, maxH: S.h * 0.09, start: Math.min(Ti.size * 0.34, S.w * 0.06), maxLines: 2 });
      put(g, Sb, x, yy, { key: 'subtitle', fam: BODY, italic: true, color: D.accent, glow: D.glow, align });
      return Sb.height;
    };
    const authorFit = (maxH) => fit(g, author, { fam: D.font, weight: 400, maxW: S.w, maxH, start: S.w * 0.085, maxLines: 2 });
    if (L === 'classic') {
      const Ti = fit(g, title, Object.assign({ maxW: S.w, maxH: S.h * 0.34, start: S.w * 0.2, maxLines: 4, lh: 1.05 }, T));
      put(g, Ti, S.x + S.w / 2, y + S.h * 0.02, T);
      sub(Ti, y + S.h * 0.02 + Ti.height + S.h * 0.015, 'center', S.x + S.w / 2);
      if (author) { const Au = authorFit(S.h * 0.11); put(g, Au, S.x + S.w / 2, S.y + S.h - Au.height, A); }
    } else if (L === 'bold') {
      if (author) { const Au = authorFit(S.h * 0.09); put(g, Au, S.x + S.w / 2, S.y, A); }
      const Ti = fit(g, title, Object.assign({ maxW: S.w, maxH: S.h * 0.42, start: S.w * 0.3, maxLines: 5, lh: 1.02 }, T));
      const top = S.y + S.h * 0.5 - Ti.height / 2;
      put(g, Ti, S.x + S.w / 2, top, T);
      sub(Ti, top + Ti.height + S.h * 0.02, 'center', S.x + S.w / 2);
      if (D.tagline) { const Tg = fit(g, D.tagline, { fam: BODY, italic: true, maxW: S.w, maxH: S.h * 0.07, start: S.w * 0.055, maxLines: 2 }); put(g, Tg, S.x + S.w / 2, S.y + S.h - Tg.height, { key: 'tagline', fam: BODY, italic: true, color: D.accent, glow: D.glow }); }
    } else if (L === 'minimal') {
      const Au = author ? authorFit(S.h * 0.08) : null;
      const Ti = fit(g, title, Object.assign({ maxW: S.w, maxH: S.h * 0.3, start: S.w * 0.17, maxLines: 4, lh: 1.04 }, T));
      const bottom = S.y + S.h - (Au ? Au.height + S.h * 0.03 : 0);
      let top = bottom - Ti.height;
      if (D.subtitle) top -= S.h * 0.1;
      put(g, Ti, S.x, top, Object.assign({ align: 'left' }, T));
      sub(Ti, top + Ti.height + S.h * 0.012, 'left', S.x);
      if (Au) put(g, Au, S.x, S.y + S.h - Au.height, Object.assign({ align: 'left' }, A));
    } else { // banner
      const Ti = fit(g, title, Object.assign({ maxW: S.w * 0.92, maxH: S.h * 0.24, start: S.w * 0.18, maxLines: 3, lh: 1.04 }, T));
      const subH = D.subtitle ? S.h * 0.07 : 0;
      const bandH = Ti.height + subH + S.h * 0.08, bandY = S.y + S.h * 0.46 - bandH / 2;
      g.save(); g.globalAlpha = 0.82; g.fillStyle = D.bg; g.fillRect(F.x, bandY, F.w, bandH);
      g.globalAlpha = 1; g.fillStyle = D.accent; g.fillRect(F.x, bandY, F.w, Math.max(2, k * 0.02)); g.fillRect(F.x, bandY + bandH - Math.max(2, k * 0.02), F.w, Math.max(2, k * 0.02)); g.restore();
      put(g, Ti, S.x + S.w / 2, bandY + S.h * 0.04, T);
      sub(Ti, bandY + S.h * 0.04 + Ti.height + S.h * 0.008, 'center', S.x + S.w / 2);
      if (author) { const Au = authorFit(S.h * 0.11); put(g, Au, S.x + S.w / 2, S.y + S.h - Au.height, A); }
    }
  }
  // Spine words read top to bottom (the US and UK way). Amazon prints them only on books over 79 pages.
  function drawSpine(g, D, G, k, imgs) {
    if (!G.spine) return;
    let foot = 0; // room the publisher's logo takes at the bottom
    const logo = imgs && imgs.get('logo');
    if (logo && G.spineW >= 0.25) {
      const iw = logo.naturalWidth || logo.width, ih = logo.naturalHeight || logo.height, q = Math.min((G.spineW - 0.125) / iw, 0.75 / ih);
      g.drawImage(logo, (G.spine.x + G.spineW / 2 - iw * q / 2) * k, ((G.H + G.trim.h) / 2 - 0.375 - ih * q) * k, iw * q * k, ih * q * k);
      foot = ih * q + 0.15;
    }
    if (!D.spine || (G.pages <= 79 && !G.hard && D.printer !== 'ingram')) return;
    const sp = px(G.spine, k), room = (G.spineW - 0.125) * k; // 0.0625" in from each edge
    if (room < k * 0.1) return;
    const text = caps(D, D.title || 'Untitled') + (D.author ? '   ·   ' + caps(D, D.author) : '');
    const len = (G.trim.h - 0.75 - foot) * k;
    const Fi = fit(g, text, { fam: D.font, weight: bold(D.font) ? 700 : 400, maxW: len, maxH: room * 0.8, start: room * 0.7, maxLines: 1, lh: 1 });
    g.save();
    g.translate(sp.x + sp.w / 2, sp.y + sp.h / 2 - foot * k / 2); g.rotate(Math.PI / 2);
    g.font = fontStr(Fi.size, D.font, bold(D.font) ? 700 : 400);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = D.color;
    if (D.glow) { g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = Fi.size * 0.15; }
    g.fillText(Fi.lines[0] || '', 0, 0);
    g.restore();
  }
  function drawBack(g, D, G, k, hasArt, imgs) {
    if (!G.back) return;
    const S = px(safeBox(G.trimBack, G), k);
    const barH = 1.2 * k + 0.25 * k; // room kept for Amazon's barcode
    const panel = (y, hh) => { // a dark panel so the words can be read over the picture
      if (!hasArt || !D.artWrap) return;
      g.save(); g.fillStyle = 'rgba(0,0,0,' + clamp(0.35 + (+D.shade || 0) * 0.5, 0, 0.85) + ')';
      const p = k * 0.15; g.fillRect(S.x - p, y - p, S.w + 2 * p, hh + 2 * p); g.restore();
    };
    // About the author, above the barcode: a square photo and a few lines
    const photo = imgs && imgs.get('photo'); let aboutH = 0;
    if (photo || (D.bio || '').trim()) {
      const side = photo ? Math.min(1.25 * k, S.w * 0.3) : 0, gap = photo ? k * 0.15 : 0, y = S.y + S.h - barH - 1.25 * k;
      panel(y, 1.25 * k);
      if (photo) { const iw = photo.naturalWidth || photo.width, ih = photo.naturalHeight || photo.height, m = Math.min(iw, ih); g.drawImage(photo, (iw - m) / 2, (ih - m) * 0.3, m, m, S.x, y, side, side); }
      if ((D.bio || '').trim()) { const Bi = fit(g, D.bio, { fam: BODY, maxW: S.w - side - gap, maxH: 1.25 * k, start: k * 0.16, maxLines: 14, lh: 1.3, min: k * 0.09 }); put(g, Bi, S.x + side + gap, y, { fam: BODY, color: D.color, align: 'left' }); }
      aboutH = 1.55 * k;
    }
    if (!D.blurb) return;
    const B = fit(g, D.blurb, { fam: BODY, maxW: S.w, maxH: S.h - barH - aboutH, start: k * 0.19, maxLines: 60, lh: 1.38, min: k * 0.1 });
    panel(S.y, B.height);
    put(g, B, S.x, S.y, { fam: BODY, color: D.color, align: 'left', glow: D.glow && !D.artWrap ? false : D.glow });
  }
  function drawGuides(g, G, k) {
    if (G.kind !== 'paper') {
      const S = px(safeBox(G.trimFront, G), k);
      g.save(); g.setLineDash([k * 0.08, k * 0.06]); g.strokeStyle = 'rgba(90,230,120,.9)'; g.lineWidth = Math.max(1, k * 0.012);
      g.strokeRect(S.x, S.y, S.w, S.h); g.restore(); return;
    }
    const W = G.W * k, H = G.H * k, b = G.bleed * k, lw = Math.max(1, k * 0.012);
    g.save();
    g.fillStyle = 'rgba(255,60,60,.28)';
    g.fillRect(0, 0, W, b); g.fillRect(0, H - b, W, b); g.fillRect(0, 0, b, H); g.fillRect(W - b, 0, b, H);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = lw;
    g.strokeRect(b, b, W - 2 * b, H - 2 * b);
    g.strokeStyle = 'rgba(90,170,255,.95)';
    g.beginPath(); g.moveTo(G.spine.x * k, 0); g.lineTo(G.spine.x * k, H); g.moveTo((G.spine.x + G.spine.w) * k, 0); g.lineTo((G.spine.x + G.spine.w) * k, H); g.stroke();
    if (G.hard) { g.fillStyle = 'rgba(90,170,255,.2)'; for (const x of [G.spine.x - G.hinge, G.spine.x + G.spine.w]) g.fillRect(x * k, 0, G.hinge * k, H); } // the hinge folds here
    g.setLineDash([k * 0.08, k * 0.06]); g.strokeStyle = 'rgba(90,230,120,.9)';
    for (const t of [G.trimBack, G.trimFront]) { const S = px(safeBox(t, G), k); g.strokeRect(S.x, S.y, S.w, S.h); }
    // Barcode: 2" × 1.2", 0.25" in from the trim at the back's bottom right
    const bx = (G.trimBack.x + G.trimBack.w - 0.25 - 2) * k, by = (G.trimBack.y + G.trimBack.h - 0.25 - 1.2) * k;
    g.strokeStyle = 'rgba(255,190,60,.95)'; g.strokeRect(bx, by, 2 * k, 1.2 * k);
    g.setLineDash([]); g.fillStyle = 'rgba(255,190,60,.95)'; g.font = fontStr(k * 0.14, 'Arimo', 700); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Barcode', bx + k, by + 0.6 * k);
    g.restore();
  }
  // Draws the whole cover on canvas `c` at k pixels per inch.
  function draw(c, D, G, k, img, guides, imgs) {
    c.width = Math.max(1, Math.round(G.W * k)); c.height = Math.max(1, Math.round(G.H * k));
    const g = c.getContext('2d');
    if (!g) throw new Error('Not enough memory to draw the cover. Close other apps and try again.');
    const gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, D.bg); gr.addColorStop(1, D.bg2);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    const artBox = px(G.kind === 'paper' && D.artWrap ? { x: 0, y: 0, w: G.W, h: G.H } : G.front, k);
    if (img) { drawArt(g, img, artBox, D); drawFilter(g, artBox, D.filter); }
    NOW = { D, F: px(G.front, k), boxes: [] };
    try {
      drawPics(g, D, G, k, imgs);
      drawFront(g, D, G, k);
      drawFrame(g, D, G, k);
      G.boxes = NOW.boxes.map((b) => ({ key: b.key, x: b.x / k, y: b.y / k, w: b.w / k, h: b.h / k })); // in inches
    } finally { NOW = null; }
    drawSpine(g, D, G, k, imgs);
    drawBack(g, D, G, k, !!img, imgs);
    if (guides) drawGuides(g, G, k);
    return c;
  }

  // ---- Files ----
  function blobOf(c, type, q) {
    return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Not enough memory to make the full-size cover. Close other apps and try again.'))), type, q));
  }
  // One-page PDF holding one JPEG at the full size (W × H points). Amazon KDP takes this for a paperback cover.
  function pdfFromJpeg(jpg, pw, ph, W, H) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0;
    const add = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    const obj = (n, s) => { offs[n] = len; add(n + ' 0 obj\n' + s + '\nendobj\n'); };
    const f = (v) => (Math.round(v * 1000) / 1000).toString();
    add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f(W) + ' ' + f(H) + '] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
    const cs = 'q ' + f(W) + ' 0 0 ' + f(H) + ' 0 0 cm /Im0 Do Q';
    obj(4, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    offs[5] = len;
    add('5 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pw + ' /Height ' + ph + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n');
    add(jpg); add('\nendstream\nendobj\n');
    const xref = len;
    let x = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    add(x + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }
  function loadImg(src) {
    return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  }
  function fontsReady(D) {
    const want = [fontStr(40, D.font, bold(D.font) ? 700 : 400), fontStr(40, D.font, 400), fontStr(40, BODY, 400), fontStr(40, BODY, 400, true)];
    return Promise.all(want.map((f) => document.fonts.load(f).catch(() => null))).then(() => document.fonts.ready).catch(() => null);
  }

  // ---- AI ----
  // A picture from the AI. The website's free pictures first, then the member's own OpenRouter account.
  async function aiPicture(prompt) {
    const full = prompt.trim() + NO_WORDS;
    const c = self.FableAI ? FableAI.cfg() : {};
    if (typeof window.FABLE_IMAGINE === 'function') {
      try { return await window.FABLE_IMAGINE(full, { model: AI_MODEL, width: 832, height: 1216 }); }
      catch (e) { if (!(c.provider === 'openrouter' && c.key)) throw e; } // the website said no: try their own account
    }
    if (c.provider !== 'openrouter' || !c.key) {
      const e = new Error('AI pictures need the website (free) or an OpenRouter account connected in AI settings. Claude itself can\'t paint pictures.');
      e.needSetup = true; throw e;
    }
    const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key, 'X-Title': 'Fablesmith' },
      body: JSON.stringify({ model: OR_MODEL, messages: [{ role: 'user', content: [{ type: 'text', text: full + '\nMake one picture.' }] }], modalities: ['image', 'text'], image_config: { aspect_ratio: '2:3' } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(r.status === 401 ? 'OpenRouter did not accept your key. Check AI settings.' : ((j.error && j.error.message) || 'The AI did not make a picture. Try again.'));
    const m = (j.choices && j.choices[0] && j.choices[0].message) || {};
    const im = (m.images || [])[0];
    const url = im && ((im.image_url && im.image_url.url) || (im.imageUrl && im.imageUrl.url));
    if (!url) throw new Error('The AI sent words back but no picture. Try again, or change the description.');
    return url;
  }
  async function bookContext(book) {
    const chs = await DB.listChapters(book.id);
    const sums = chs.filter((c) => !c.part && c.summary).map((c) => c.title + ': ' + c.summary);
    if (sums.length) return 'Chapter summaries:\n' + sums.join('\n').slice(0, 6000);
    let text = '';
    for (const c of chs.filter((x) => !x.part)) {
      const full = await DB.getChapter(c.id);
      text += '\n\n' + (full.body || '');
      if (text.length > 7000) break;
    }
    return 'The opening of the book:\n' + (Fmt.accept ? Fmt.accept(text) : text).slice(0, 7000);
  }

  // ---- The page ----
  async function show(view, book, api) {
    const { h, toast, hideToast, openDialog, download, safeName, resizeImage, countPages, PAPERS, aiReady } = api;
    const d0 = Fmt.details(book) || {};
    const D = Object.assign(DEF(), { title: book.title || '', subtitle: d0.subtitle || '', author: d0.author || '' }, book.coverDesign || {});
    D.move = Object.assign({}, D.move); D.pics = (D.pics || []).map((p) => Object.assign({}, p));
    let img = await loadImg(D.art);
    const imgs = new Map(); // the other pictures: added ones by id, 'photo' and 'logo'
    async function loadMore() {
      const want = [...D.pics.map((p) => [p.id, p.src]), ['photo', D.photo], ['logo', D.logo]].filter((x) => x[1]);
      for (const id of [...imgs.keys()]) if (!want.some((x) => x[0] === id)) imgs.delete(id);
      for (const [id, src] of want) if (!imgs.get(id) || imgs.get(id).__src !== src) { const i = await loadImg(src); if (i) { i.__src = src; imgs.set(id, i); } }
    }
    await loadMore();
    let G = geometry(D, book, PAPERS);

    // Saving: a moment after each change, and when leaving the page.
    let saveT = null;
    const flush = async () => { if (saveT) { clearTimeout(saveT); saveT = null; await DB.updateBook(book.id, { coverDesign: Object.assign({}, D) }); } };
    const changed = () => { if (saveT) clearTimeout(saveT); saveT = setTimeout(() => { saveT = 1; flush(); }, 700); paint(); };
    api.setLeave(flush);

    // Preview
    const canvas = h('canvas', { class: 'cover-canvas', 'aria-label': 'Cover preview' });
    const info = h('div', { class: 'cover-info' });
    const stage = h('div', { class: 'cover-stage' }, canvas, info);
    let painting = false, again = false;
    async function paint() {
      if (painting) { again = true; return; }
      painting = true;
      try {
        do {
          again = false;
          const spots = G.boxes; G = geometry(D, book, PAPERS); G.boxes = spots; // where the words are, until it's drawn again
          await fontsReady(D);
          const room = Math.max(200, (stage.clientWidth || 340) - 4);
          const tall = Math.max(260, (window.innerHeight || 700) * (G.kind === 'paper' ? 0.5 : 0.62));
          const k = Math.min(room / G.W, tall / G.H);
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          draw(canvas, D, G, k * dpr, img, D.guides, imgs);
          drawPicked(canvas.getContext('2d'), k * dpr);
          canvas.style.width = Math.round(G.W * k) + 'px'; canvas.style.height = Math.round(G.H * k) + 'px';
          canvas.__k = k;
          const f3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
          info.textContent = G.kind === 'paper'
            ? (G.hard ? 'Full hardcover ' : 'Full paperback cover ') + f3(G.W) + '" × ' + f3(G.H) + '" (' + Math.ceil(G.W * 300) + ' × ' + Math.ceil(G.H * 300) + ' pixels at 300 DPI) · ' + G.pages + ' pages · spine ' + f3(G.spineW) + '"' + (G.pages <= 79 && !G.hard && D.printer !== 'ingram' ? ' · no spine words under 80 pages' : '')
            : 'Ebook cover 1600 × 2560 pixels';
          const out = tooClose();
          if (out.length) info.append(h('div', { class: 'cover-warn' }, out.join(' and ') + (out.length > 1 ? ' are' : ' is') + ' too close to the edge and could be cut off.'));
          if (G.kind === 'paper' && !G.typed) info.append(h('div', { class: 'cover-warn' }, 'A guess until you type in the sizes from ' + (D.printer === 'ingram' ? 'IngramSpark' : 'Amazon') + '.'));
        } while (again);
      } finally { painting = false; }
    }

    // Drag a piece of text or an added picture to move it, its corner to size it, or the cover behind to move the picture.
    let picked = null, drag = null;
    const boxOf = (key) => (G.boxes || []).find((b) => b.key === key) || null;
    const picOf = (key) => (/^pic:/.test(key || '') ? D.pics.find((p) => 'pic:' + p.id === key) : null);
    const CORNER = 11; // screen pixels round the corner that size it
    function drawPicked(g, k) {
      const b = picked && boxOf(picked); if (!b) return;
      const n = k / canvas.__k * CORNER || CORNER;
      g.save(); g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(2, k * 0.014); g.shadowColor = '#000'; g.shadowBlur = 4; g.strokeRect(b.x * k, b.y * k, b.w * k, b.h * k);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc((b.x + b.w) * k, (b.y + b.h) * k, n * 0.7, 0, 7); g.fill(); g.restore();
    }
    // Words that reach past the green line
    function tooClose() {
      const S = safeBox(G.trimFront, G), e = 0.03;
      return (G.boxes || []).filter((b) => PIECES[b.key] && D.move[b.key] && (b.x < S.x - e || b.y < S.y - e || b.x + b.w > S.x + S.w + e || b.y + b.h > S.y + S.h + e)).map((b, i) => (i ? 'the ' : 'The ') + PIECES[b.key].toLowerCase());
    }
    const spotOf = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * G.W, y: (e.clientY - r.top) / r.height * G.H }; };
    const pick = (key) => { if (picked === key) return; picked = key; drawPick(); paint(); };
    const placed = (key) => picOf(key) || (D.move[key] = Object.assign({ x: 0, y: 0, s: 1 }, D.move[key]));
    canvas.addEventListener('pointerdown', (e) => {
      const at = spotOf(e), near = CORNER * 1.6 / (canvas.__k || 1), was = picked && boxOf(picked);
      if (was && Math.hypot(at.x - was.x - was.w, at.y - was.y - was.h) < near) drag = { key: picked, size: true };
      else {
        const hit = (G.boxes || []).slice().reverse().find((b) => at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h);
        pick(hit ? hit.key : null);
        drag = hit ? { key: hit.key } : img ? { ax: D.artX, ay: D.artY } : null;
      }
      if (!drag) return;
      const m = drag.key && Object.assign({ x: 0, y: 0, s: 1 }, picOf(drag.key) || D.move[drag.key]), b = drag.key && boxOf(drag.key);
      Object.assign(drag, { x: e.clientX, y: e.clientY, m, b, at });
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const k = canvas.__k || 1, dx = (e.clientX - drag.x) / k, dy = (e.clientY - drag.y) / k;
      if (!drag.key) {
        const box = G.kind === 'paper' && D.artWrap ? { w: G.W, h: G.H } : G.front;
        D.artX = clamp(drag.ax - dx / Math.max(0.5, box.w), 0, 1);
        D.artY = clamp(drag.ay - dy / Math.max(0.5, box.h), 0, 1);
      } else {
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return; // a tap only picks it
        drag.moved = true;
        const t = placed(drag.key);
        if (drag.size) {
          const cx = drag.b.x + drag.b.w / 2, cy = drag.b.y + drag.b.h / 2, at = spotOf(e);
          const grow = Math.max(0.05, Math.hypot(at.x - cx, at.y - cy) / Math.max(0.05, Math.hypot(drag.b.w / 2, drag.b.h / 2)));
          if (picOf(drag.key)) t.w = clamp(drag.m.w * grow, 0.03, 3); else t.s = clamp(drag.m.s * grow, 0.2, 6);
        } else {
          t.x = drag.m.x + dx / G.front.w; t.y = drag.m.y + dy / G.front.h;
          // Near the middle of the cover it settles on the middle
          const mid = drag.b.x + drag.b.w / 2 + dx - (G.trimFront.x + G.trimFront.w / 2);
          if (Math.abs(mid) < 5 / k) t.x -= mid / G.front.w;
        }
      }
      paint();
    });
    const endDrag = () => { if (drag) { const did = !drag.key || drag.moved; drag = null; if (did) { changed(); drawPick(); } } };
    canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

    // ---- Controls ----
    const lbl = (t) => h('label', { class: 'lbl' }, t);
    const textIn = (key, label, ph) => { const i = h('input', { class: 'field', value: D[key] || '', placeholder: ph || '', 'data-k': key, oninput: () => { D[key] = i.value; changed(); } }); return [lbl(label), i]; };
    const color = (key, label) => { const i = h('input', { type: 'color', class: 'cover-color', value: D[key], 'data-k': key, oninput: () => { D[key] = i.value; changed(); } }); return h('label', { class: 'cover-pick' }, i, h('span', null, label)); };
    const check = (key, label, after) => { const i = h('input', { type: 'checkbox', 'data-k': key, onchange: () => { D[key] = i.checked; if (after) after(); changed(); } }); i.checked = !!D[key]; return h('label', { class: 'cover-check' }, i, h('span', null, label)); };
    const slider = (key, label, min, max, step) => { const i = h('input', { type: 'range', min, max, step, value: String(D[key]), 'data-k': key, oninput: () => { D[key] = +i.value; changed(); } }); return [lbl(label), i]; };
    const select = (key, label, opts, after) => { const s = h('select', { class: 'field', 'data-k': key, onchange: () => { D[key] = s.value; if (after) after(); changed(); } }, ...opts.map(([v, t]) => h('option', { value: v }, t))); s.value = D[key]; return [lbl(label), s]; };
    const section = (title, open, ...kids) => { const s = h('details', { class: 'cover-sec' }, h('summary', null, title), ...kids.flat().filter(Boolean)); if (open) s.open = true; return s; };
    const btn = (t, fn, cls) => h('button', { type: 'button', class: cls || 'btn secondary', onclick: fn }, t);

    // Kind of cover
    const paperBox = h('div', { class: 'cover-paper' });
    const kindBtns = h('div', { class: 'cover-kinds' });
    const drawKind = () => {
      kindBtns.replaceChildren(
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(D.mode === 'ebook'), 'data-mode': 'ebook', onclick: () => setMode('ebook') }, 'Ebook'),
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(D.mode === 'paper'), 'data-mode': 'paper', onclick: () => setMode('paper') }, 'Paperback (whole cover)'),
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(D.mode === 'hard'), 'data-mode': 'hard', onclick: () => setMode('hard') }, 'Hardcover (whole cover)'));
      paperBox.hidden = D.mode === 'ebook';
      drawSizes();
      dlBox.replaceChildren(...downloads());
    };
    async function setMode(m) {
      if (m !== D.mode) D.spineIn = D.fullW = D.fullH = 0;
      D.mode = m;
      if (m !== 'ebook' && !(parseInt(D.pages, 10) > 0)) await recount();
      pagesIn.value = String(D.pages || ''); drawKind(); changed();
    }
    const pagesIn = h('input', { class: 'field', type: 'number', min: '24', max: '900', value: String(D.pages || ''), 'aria-label': 'Pages', oninput: () => { D.pages = parseInt(pagesIn.value, 10) || 0; changed(); } });
    async function recount() {
      toast('Counting the pages…');
      try { D.pages = await countPages(book); } catch (e) { D.pages = 200; } finally { hideToast(); }
      pagesIn.value = String(D.pages);
    }
    // The printer's own numbers. Amazon paperbacks need none; the others come from the printer's cover calculator.
    const sizesBox = h('div', { class: 'cover-sizes' });
    const numIn = (key, label) => { const i = h('input', { class: 'field', type: 'number', step: '0.001', min: '0', value: D[key] ? String(D[key]) : '', 'data-k': key, oninput: () => { D[key] = parseFloat(i.value) || 0; changed(); } }); return h('div', null, lbl(label), i); };
    function drawSizes() {
      const who = D.printer === 'ingram' ? 'IngramSpark' : 'Amazon';
      sizesBox.replaceChildren(...(D.mode === 'hard'
        ? [h('p', { class: 'cover-note' }, 'Hardcover sizes depend on the boards the printer uses. Ask ' + who + '\'s own cover calculator for a template (it is free), then type in its three numbers, in inches.'),
          h('div', { class: 'two' }, numIn('fullW', 'Whole cover, wide'), numIn('fullH', 'Whole cover, tall')), numIn('spineIn', 'Spine width')]
        : D.printer === 'ingram' ? [h('p', { class: 'cover-note' }, 'IngramSpark\'s paper is not the same thickness as Amazon\'s. Type in the spine width from its cover template, in inches.'), numIn('spineIn', 'Spine width')] : []));
    }
    // Numbers from one printer or kind of cover are never right for another
    const newSizes = () => { D.spineIn = D.fullW = D.fullH = 0; drawSizes(); };
    paperBox.append(
      ...select('printer', 'Printer', [['kdp', 'Amazon KDP'], ['ingram', 'IngramSpark']], () => { newSizes(); dlBox.replaceChildren(...downloads()); }),
      h('div', { class: 'two' }, h('div', null, lbl('Pages'), pagesIn), h('div', null, ...select('paper', 'Paper', Object.entries(PAPERS).map(([k, [l]]) => [k, l])))),
      btn('Count my pages again', async () => { await recount(); changed(); }, 'text-btn'),
      check('spine', 'Words on the spine (books over 79 pages)'),
      sizesBox,
      check('artWrap', 'Spread the picture across the whole cover'));

    // Picture
    const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = fileIn.files[0]; fileIn.value = '';
      if (f) { try { await setArt(await resizeImage(f, 3200)); } catch (e) { toast(e.message); } }
    } });
    async function setArt(src) {
      D.art = src || ''; img = await loadImg(D.art);
      D.artX = 0.5; D.artY = 0.5; D.artZoom = 1; zoomIn.value = '1';
      changed();
    }
    async function fromVault() {
      const metas = (await DB.listNoteMeta()).filter((n) => n.img && !n.deleted);
      if (!metas.length) { toast('No vault entries have a picture yet.'); return; }
      const list = [];
      for (const m of metas.slice(0, 60)) { const n = await DB.getNote(m.id); if (n && n.image) list.push({ id: n.id, title: n.title, img: n.image }); }
      const id = await openDialog((done) => [h('h2', null, 'A picture from the vault'),
        h('div', { class: 'cover-vault' }, ...list.map((n) => h('button', { type: 'button', class: 'cover-vault-item', onclick: () => done(n.id) }, h('img', { src: n.img, alt: '' }), h('span', null, n.title)))),
        h('div', { class: 'btns' }, btn('Cancel', () => done(null)))]);
      if (!id) return;
      const n = await DB.getNote(id);
      if (n && n.image) { const b = await (await fetch(n.image)).blob(); await setArt(await resizeImage(b, 3200)); }
    }
    async function aiDialog() {
      let made = null;
      const res = await openDialog((done) => {
        const ta = h('textarea', { class: 'field', rows: '5', placeholder: 'What the picture shows. For example: a lone lighthouse on black rocks at night, a storm coming in, painted, dark blue and gold', 'aria-label': 'Picture description' });
        ta.value = D.prompt || '';
        const out = h('div', { class: 'cover-ai-out' });
        const msg = h('p', { class: 'cover-note' }, typeof window.FABLE_IMAGINE === 'function' ? 'Free AI pictures from the website. Words are added by the Cover maker, not the AI.' : 'AI pictures use your own OpenRouter account (it charges a few cents a picture). On the website they are free.');
        const go = btn('✦ Make the picture', async () => {
          if (!ta.value.trim()) { toast('Describe the picture first.'); return; }
          D.prompt = ta.value.trim();
          go.disabled = true; go.textContent = 'Painting… (up to a minute)';
          try {
            const url = await aiPicture(D.prompt);
            made = url;
            out.replaceChildren(h('img', { class: 'cover-ai-img', src: url, alt: 'AI picture' }), h('div', { class: 'btns' }, btn('Use this picture', () => done(made), 'btn')));
          } catch (e) {
            out.replaceChildren(h('p', { class: 'cover-warn' }, e.message), e.needSetup && api.aiSettings ? btn('AI settings', async () => { done(null); await api.aiSettings(); }) : null);
          } finally { go.disabled = false; go.textContent = made ? '✦ Make another' : '✦ Make the picture'; }
        }, 'btn');
        const describe = btn('✦ Describe it for me', async () => {
          if (!(await aiReady())) return;
          describe.disabled = true; describe.textContent = 'Thinking…';
          try {
            const text = await FableAI.ask({
              system: 'You design book covers. Answer with one paragraph only: a description of a single striking cover picture for a painter. No words or lettering in the picture. Under 80 words.',
              prompt: 'Book title: ' + (D.title || book.title) + (D.subtitle ? '\nSubtitle: ' + D.subtitle : '') + '\n\n' + (await bookContext(book)),
              max: 400,
            });
            ta.value = String(text || '').trim();
          } catch (e) { toast(e.message); } finally { describe.disabled = false; describe.textContent = '✦ Describe it for me'; }
        });
        return [h('h2', null, 'AI picture'), msg, ta, h('div', { class: 'btns' }, describe, go), out, h('div', { class: 'btns' }, btn('Close', () => done(null)))];
      });
      if (res) {
        try { const b = await (await fetch(res)).blob(); await setArt(await resizeImage(b, 3200)); }
        catch (e) { toast('That picture could not be opened.'); }
      }
    }
    const zoomIn = h('input', { type: 'range', min: '1', max: '3', step: '0.05', value: String(D.artZoom), 'data-k': 'artZoom', oninput: () => { D.artZoom = +zoomIn.value; changed(); } });

    // Back-cover words
    const blurb = h('textarea', { class: 'field', rows: '7', 'data-k': 'blurb', placeholder: 'What the book is about, in a few short paragraphs. This goes on the back.', oninput: () => { D.blurb = blurb.value; changed(); } });
    blurb.value = D.blurb || '';
    const writeBlurb = btn('✦ Write it for me', async () => {
      if (!(await aiReady())) return;
      writeBlurb.disabled = true; writeBlurb.textContent = 'Writing…';
      try {
        const text = await FableAI.ask({
          system: 'You write back-cover copy for books. Write 120 to 170 words in two or three short paragraphs: a hook line, the main character and what they want, what stands in the way, and the stakes. No spoilers for the ending, no review quotes, no headings. Plain text only.',
          prompt: 'Title: ' + (D.title || book.title) + (D.author ? '\nAuthor: ' + D.author : '') + '\n\n' + (await bookContext(book)),
          max: 800,
        });
        blurb.value = String(text || '').trim(); D.blurb = blurb.value; changed();
      } catch (e) { toast(e.message); } finally { writeBlurb.disabled = false; writeBlurb.textContent = '✦ Write it for me'; }
    });

    // Downloads
    const dlBox = h('div', { class: 'cover-dl' });
    async function full(front) {
      await flush(); await fontsReady(D);
      const c = document.createElement('canvas');
      draw(c, D, G, G.dpi, img, false, imgs);
      if (!front || G.kind !== 'paper') return c;
      const t = G.face || G.trimFront, k = G.dpi; // the front, trimmed, for an ebook or a web shop
      const f = document.createElement('canvas');
      f.width = Math.round(t.w * k); f.height = Math.round(t.h * k);
      f.getContext('2d').drawImage(c, Math.round(t.x * k), Math.round(t.y * k), f.width, f.height, 0, 0, f.width, f.height);
      c.width = c.height = 1; // let go of the big one
      return f;
    }
    const name = (x) => safeName(D.title || book.title) + ' - ' + x;
    async function busy(b, fn) {
      const t = b.textContent; b.disabled = true; b.textContent = 'Making it…';
      try { await fn(); } catch (e) { toast(e.message); } finally { b.disabled = false; b.textContent = t; }
    }
    function downloads() {
      if (D.mode === 'ebook') {
        const j = btn('Download the ebook cover (JPEG)', () => busy(j, async () => { const c = await full(); download(name('ebook cover.jpg'), new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.92)).arrayBuffer()), 'image/jpeg'); }), 'btn');
        const u = btn('Use it as this book\'s ebook cover', () => busy(u, async () => { await useAsCover(await full()); }));
        return [j, u, h('p', { class: 'cover-note' }, 'Ebook stores ask for 1600 × 2560 pixels. This is that size.')];
      }
      const what = D.mode === 'hard' ? 'hardcover' : 'paperback cover';
      const p = btn('Download the ' + what + ' (PDF)', () => busy(p, async () => {
        if (!G.typed) throw new Error('First type in the sizes from the printer\'s own template, under "Cover for". A guess could be printed wrong.');
        const c = await full();
        const jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.92)).arrayBuffer());
        const pdf = pdfFromJpeg(jpg, c.width, c.height, G.W * 72, G.H * 72);
        c.width = c.height = 1;
        download(name(what + '.pdf'), pdf, 'application/pdf');
      }), 'btn');
      const fj = btn('Download the front (JPEG)', () => busy(fj, async () => { const c = await full(true); download(name('front cover.jpg'), new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.92)).arrayBuffer()), 'image/jpeg'); }));
      const u = btn('Use the front as this book\'s ebook cover', () => busy(u, async () => { await useAsCover(await full(true)); }));
      return [p, fj, u, h('p', { class: 'cover-note' }, D.mode === 'paper' && D.printer !== 'ingram' ? 'The PDF is the whole cover at 300 DPI with 0.125" bleed, the way Amazon KDP asks for it. Check it with Amazon\'s cover previewer before you publish: the page count must match your final book.'
        : 'The PDF is the whole cover at 300 DPI, at the size you typed in.' + (D.printer === 'ingram' ? ' It uses screen colors (RGB); IngramSpark prints in CMYK, so colors can come out a little duller. Look at its proof before you publish.' : ' Check it with Amazon\'s cover previewer before you publish.'))];
    }
    async function useAsCover(c) {
      const b = await blobOf(c, 'image/jpeg', 0.92);
      c.width = c.height = 1;
      const src = await resizeImage(b, 2560);
      await DB.updateBook(book.id, { details: { cover: src } }); // the library card makes its own small copy
      toast('Done. It is the cover in Book details, ebooks and Word files.');
    }

    // ---- The piece you tapped ----
    const pickBox = h('div', { class: 'cover-picked', 'aria-live': 'polite' });
    function drawPick() {
      const p = picOf(picked), m = !p && picked && D.move[picked];
      if (!picked || (!p && !PIECES[picked])) { pickBox.replaceChildren(h('p', { class: 'cover-note' }, 'Tap any words or added picture on the cover, then drag to move it or drag its white dot to size it.')); return; }
      const size = h('input', { type: 'range', min: '0', max: '100', value: String(Math.round(Math.log((p ? p.w / 0.05 : (m && m.s || 1) / 0.3)) / Math.log(p ? 40 : 12) * 100)), 'aria-label': 'Size', oninput: () => { const t = placed(picked), q = Math.pow(p ? 40 : 12, +size.value / 100); if (p) t.w = 0.05 * q; else t.s = 0.3 * q; changed(); } });
      const nudge = (label, x, y) => h('button', { type: 'button', class: 'btn secondary', 'aria-label': 'Move ' + label, onclick: () => { const t = placed(picked); t.x += x; t.y += y; changed(); } }, { left: '←', right: '→', up: '↑', down: '↓' }[label]);
      pickBox.replaceChildren(h('h3', null, p ? 'Added picture' : PIECES[picked]), lbl('Size'), size,
        h('div', { class: 'btns cover-btns' }, nudge('left', -0.01, 0), nudge('right', 0.01, 0), nudge('up', 0, -0.008), nudge('down', 0, 0.008)),
        ...(p ? [lbl('Turn'), (() => { const t = h('input', { type: 'range', min: '-180', max: '180', value: String(p.r || 0), 'aria-label': 'Turn', oninput: () => { p.r = +t.value; changed(); } }); return t; })(),
          h('div', { class: 'btns cover-btns' }, btn('Remove its plain background', () => cutDialog(p)),
            btn('Bring to the front', () => { D.pics = D.pics.filter((x) => x !== p).concat(p); changed(); }), btn('Take it off', () => { D.pics = D.pics.filter((x) => x !== p); picked = null; loadMore(); drawPick(); changed(); }))]
          : [h('div', { class: 'btns cover-btns' }, btn('Put it back', () => { delete D.move[picked]; drawPick(); changed(); }))]));
    }
    // A picture that can be see-through stays a PNG; a photo becomes a JPEG.
    async function keepPicture(blob, max) {
      const url = URL.createObjectURL(blob);
      try {
        const i = await loadImg(url); if (!i) throw new Error('That picture could not be opened.');
        const q = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(i.naturalWidth * q)); c.height = Math.max(1, Math.round(i.naturalHeight * q));
        const g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height);
        const d = g.getImageData(0, 0, c.width, c.height).data; let clear = false;
        for (let n = 3; n < d.length; n += 4) if (d[n] < 250) { clear = true; break; }
        return c.toDataURL(clear ? 'image/png' : 'image/jpeg', 0.88);
      } finally { URL.revokeObjectURL(url); }
    }
    // Asks for a picture file; null when none was picked.
    const askFile = () => new Promise((res) => { const i = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { res(i.files[0] || null); i.remove(); } }); i.addEventListener('cancel', () => { res(null); i.remove(); }); view.append(i); i.click(); });
    async function addPic(blob) {
      if (!blob) return;
      try {
        const src = await keepPicture(blob, 1600), id = Math.random().toString(36).slice(2, 9);
        D.pics.push({ id, src, x: 0.5, y: 0.55, w: 0.5, r: 0 }); await loadMore(); picked = 'pic:' + id; drawPick(); changed();
      } catch (e) { toast(e.message); }
    }
    async function cutDialog(p) {
      const orig = await loadImg(p.src);
      const src = await openDialog((done) => {
        const box = h('div', { class: 'cover-cut' }), note = h('p', { class: 'cover-note' }); let cut = null;
        const go = () => { cut = CoverTools.cutBackground(orig, +s.value / 100); cut.canvas.className = 'cover-cut-pic'; box.replaceChildren(cut.canvas); note.textContent = Math.round(cut.gone * 100) + '% of the picture taken away.'; };
        const s = h('input', { type: 'range', min: '0', max: '100', value: '20', 'aria-label': 'How much to take away', oninput: go });
        setTimeout(go, 0);
        return [h('h2', null, 'Remove the background'), h('p', { class: 'cover-note' }, 'Works on a plain background: one color, or close to it. A busy scene behind someone won\'t come away cleanly.'), box, lbl('How much to take away'), s, note,
          h('div', { class: 'btns' }, btn('Cancel', () => done(null)), btn('Use it', () => done(cut.canvas.toDataURL('image/png')), 'btn'))];
      });
      if (src) { p.src = src; await loadMore(); changed(); }
    }
    async function photosDialog(use) {
      const got = await openDialog((done) => {
        const q = h('input', { class: 'field', placeholder: 'For example: stormy castle', 'aria-label': 'Look for', enterkeyhint: 'search' }), out = h('div', { class: 'cover-vault' }), msg = h('p', { class: 'cover-note', 'aria-live': 'polite' });
        let page = 1; const more = btn('Show more', () => look(page + 1)); more.hidden = true;
        async function look(n) {
          const words = q.value.trim(); if (!words) return;
          page = n; if (n === 1) out.replaceChildren(); msg.textContent = 'Looking…'; more.hidden = true;
          try {
            const r = await CoverTools.findPhotos(words, n);
            out.append(...r.list.map((p) => h('button', { type: 'button', class: 'cover-vault-item', onclick: () => done(p) }, h('img', { src: p.small, alt: '', loading: 'lazy' }), h('span', null, p.title.slice(0, 50)), p.w ? h('span', null, p.w + ' × ' + p.h + (Math.min(p.w, p.h) < 1200 ? ' (small)' : '')) : null)));
            msg.textContent = out.children.length ? '' : 'Nothing found. Try other words.'; more.hidden = !r.more;
          } catch (e) { msg.textContent = e.message; }
        }
        return [h('h2', null, 'Free photos'), h('p', { class: 'cover-note' }, 'Public domain and CC0 pictures: free to use on a book you sell, no credit needed. If a real person\'s face or a brand is in one, pick another. Found with Openverse and Wikimedia Commons; neither one endorses Fablesmith.'),
          h('form', { class: 'cover-find', onsubmit: (e) => { e.preventDefault(); look(1); } }, q, h('button', { type: 'submit', class: 'btn' }, 'Look')), msg, out, h('div', { class: 'btns' }, more, btn('Close', () => done(null)))];
      });
      if (!got) return;
      toast('Bringing in the photo…');
      try { await use(await CoverTools.getPhoto(got)); hideToast(); } catch (e) { toast(e.message); }
    }

    // ---- Ready-made looks: small pictures of this very cover in each one ----
    const looksBox = h('div', { class: 'cover-looks' });
    async function drawLooks() {
      const E = geometry({ mode: 'ebook' }, book, PAPERS), base = Object.assign({}, D, { mode: 'ebook', pics: [] });
      looksBox.replaceChildren(...CoverTools.LOOKS.map((L) => { const c = h('canvas', { 'aria-hidden': 'true' }); return h('button', { type: 'button', class: 'cover-look', onclick: () => useLook(L) }, c, h('span', null, L.name)); }));
      await Promise.all(CoverTools.LOOKS.map((L) => fontsReady(L.set)));
      [...looksBox.querySelectorAll('canvas')].forEach((c, i) => draw(c, Object.assign({}, base, CoverTools.LOOKS[i].set), E, 32, img, false, null));
    }
    async function useLook(L) {
      const was = {}; for (const key of Object.keys(L.set)) was[key] = D[key];
      const put2 = (o) => { Object.assign(D, o, { move: Object.assign({}, o.move) }); picked = null; showValues(); drawPick(); changed(); };
      put2(L.set);
      toast(L.name + ' look', { label: 'Undo', fn: () => put2(was) });
    }
    // Controls follow the design when something else changed it
    const showValues = () => { for (const el of view.querySelectorAll('[data-k]')) { const v = D[el.dataset.k]; if (v === undefined) continue; if (el.type === 'checkbox') el.checked = !!v; else if (el.type !== 'file') el.value = String(v); } };
    const looks = section('Ready-made looks', false, looksBox);
    looks.addEventListener('toggle', () => { if (looks.open) drawLooks(); });

    // ---- Ad pictures and the book in 3D ----
    async function adDialog() {
      await flush(); await fontsReady(D);
      const E = G.kind === 'paper' ? G : null, face = await full(true), k = 100;
      const front = document.createElement('canvas'), q = Math.min(1, 1500 / face.height); front.width = Math.round(face.width * q); front.height = Math.round(face.height * q);
      const fg = front.getContext('2d'); fg.imageSmoothingQuality = 'high'; fg.drawImage(face, 0, 0, front.width, front.height); face.width = face.height = 1;
      // The spine as a strip: the real one, or a likely one for an ebook
      const H = E ? E.trim.h : EBOOK.h, sw = Math.max(0.6, E ? E.spineW : 0), spine = document.createElement('canvas'); spine.width = Math.round(sw * k * 1.5); spine.height = Math.round(H * k * 1.5);
      const sg = spine.getContext('2d'), gr = sg.createLinearGradient(0, 0, 0, spine.height); gr.addColorStop(0, D.bg); gr.addColorStop(1, D.bg2); sg.fillStyle = gr; sg.fillRect(0, 0, spine.width, spine.height);
      drawSpine(sg, Object.assign({}, D, { spine: true }), { spine: { x: 0, y: 0, w: sw, h: H }, spineW: sw, pages: 300, H, trim: { h: H } }, k * 1.5, imgs);
      const o = { shape: 'square', kind: 'book', front, spine, color: D.bg, color2: D.bg2, ink: D.color, words: D.tagline || '', font: D.font, weight: bold(D.font) ? 700 : 400, fit, fontStr };
      await openDialog((done) => {
        const c = h('canvas', { class: 'cover-ad' }), go = () => CoverTools.adPicture(c, o);
        const sel = (key, label, opts) => { const s = h('select', { class: 'field', 'aria-label': label, onchange: () => { o[key] = s.value; go(); } }, ...opts.map(([v, t]) => h('option', { value: v }, t))); s.value = o[key]; return h('div', null, lbl(label), s); };
        const col = (key, label) => { const i = h('input', { type: 'color', class: 'cover-color', value: o[key], oninput: () => { o[key] = i.value; go(); } }); return h('label', { class: 'cover-pick' }, i, h('span', null, label)); };
        const words = h('input', { class: 'field', value: o.words, placeholder: 'For example: Out now', 'aria-label': 'Words on the ad', oninput: () => { o.words = words.value; go(); } });
        const save = btn('Download the picture', () => busy(save, async () => download(name('ad ' + o.shape + '.jpg'), new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.93)).arrayBuffer()), 'image/jpeg')), 'btn');
        go();
        window.__ad = { o, go, c };
        return [h('h2', null, 'Ad picture'), c, h('div', { class: 'two' }, sel('kind', 'Show', Object.entries(CoverTools.KINDS)), sel('shape', 'Shape', Object.entries(CoverTools.SHAPES).map(([v, x]) => [v, x[0]]))),
          lbl('Words'), words, h('div', { class: 'cover-colors' }, col('color', 'Top color'), col('color2', 'Bottom color'), col('ink', 'Words')), h('div', { class: 'btns' }, btn('Close', () => done(null)), save)];
      });
    }
    // Back cover and spine pictures
    const extra = (key, label) => { const box = h('div', { class: 'btns cover-btns' }); const go = () => box.replaceChildren(btn((D[key] ? 'Change the ' : 'Add ') + label, async () => { const f = await askFile(); if (!f) return; try { D[key] = await keepPicture(f, 900); await loadMore(); go(); changed(); } catch (e) { toast(e.message); } }), D[key] ? btn('Take it off', async () => { D[key] = ''; await loadMore(); go(); changed(); }) : ''); go(); return box; };
    const bio = h('textarea', { class: 'field', rows: '3', 'data-k': 'bio', placeholder: 'Two or three lines about you', oninput: () => { D.bio = bio.value; changed(); } }); bio.value = D.bio || '';

    const panel = h('div', { class: 'cover-panel' },
      section('Cover for', true, kindBtns, paperBox),
      looks,
      section('Picture', true,
        h('div', { class: 'btns cover-btns' }, btn('Upload a picture', () => fileIn.click()), btn('From the vault', fromVault), btn('✦ AI picture', aiDialog), btn('Free photos', () => photosDialog(async (b) => setArt(await resizeImage(b, 3200)))), btn('No picture', () => setArt(''))), fileIn,
        lbl('Zoom'), zoomIn, h('p', { class: 'cover-note' }, 'Drag the cover to move the picture.'),
        h('div', { class: 'cover-colors' }, color('bg', 'Top color'), color('bg2', 'Bottom color')),
        ...slider('shade', 'Darken behind the words', 0, 1, 0.05),
        ...select('filter', 'Filter', Object.entries(FILTERS)),
        h('h3', null, 'More pictures on the front'),
        h('div', { class: 'btns cover-btns' }, btn('Add a picture', async () => addPic(await askFile())), btn('Add a free photo', () => photosDialog(addPic)))),
      section('Move and size', true, pickBox, h('div', { class: 'btns cover-btns' }, btn('Put all the words back', () => { D.move = {}; drawPick(); changed(); }, 'text-btn'))),
      section('Words', true,
        ...textIn('title', 'Title'), ...textIn('subtitle', 'Subtitle', 'Optional'), ...textIn('tagline', 'A short line at the top', 'Optional. A hook, or "Book One of the …"'), ...textIn('author', 'Author'),
        lbl('Back cover (paperback)'), blurb, h('div', { class: 'btns' }, writeBlurb),
        lbl('About the author (back cover)'), bio, extra('photo', 'your photo'), lbl('Publisher logo (spine)'), extra('logo', 'a logo')),
      section('Look', true,
        ...select('layout', 'Layout', Object.entries(LAYOUTS)),
        ...select('font', 'Title font', FONTS.map((f) => [f[0], f[1]])),
        ...select('fx', 'Title letters', Object.entries(FX)), ...slider('curve', 'Curve the title', -1, 1, 0.05), ...select('frame', 'Frame', Object.entries(FRAMES)),
        check('caps', 'Capital letters'), check('glow', 'Soft shadow behind the words (easier to read)'),
        h('div', { class: 'cover-colors' }, color('color', 'Words'), color('accent', 'Second color'), color('color2', 'Title letters: outline or bottom color'))),
      section('Download', true, check('guides', 'Show guide lines on the preview (never in the download)'), dlBox, btn('Ad pictures and the book in 3D', adDialog)));

    view.replaceChildren(h('div', { class: 'cover-wrap' }, stage, panel));
    drawKind(); drawPick();
    await paint();
    const onResize = () => { if (canvas.isConnected) paint(); };
    window.addEventListener('resize', onResize);
    api.setLeave(async () => { window.removeEventListener('resize', onResize); await flush(); });

    window.__cover = {
      D: () => JSON.parse(JSON.stringify(D)), G: () => G, set: async (o) => { Object.assign(D, o); if ('art' in o) img = await loadImg(D.art); await loadMore(); changed(); await paint(); },
      flush, paint, full: (front) => full(front), draw: (c, k, guides) => draw(c, D, G, k, img, guides, imgs), addPic, cutDialog, pdfFromJpeg, aiPicture, fonts: FONTS,
    };
  }

  self.FableCover = { show, geometry, draw, pdfFromJpeg, FONTS, LAYOUTS };
})();
