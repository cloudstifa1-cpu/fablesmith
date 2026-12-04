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
  });

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bold = (fam) => !!(FONTS.find((f) => f[0] === fam) || [0, 0, false])[2];
  const fontStr = (px, fam, weight, italic) => (italic ? 'italic ' : '') + (weight || 400) + ' ' + Math.max(1, Math.round(px)) + 'px "' + fam + '"';

  // ---- Sizes, in inches ----
  function geometry(D, book, PAPERS) {
    if (D.mode !== 'paper') {
      const f = { x: 0, y: 0, w: EBOOK.w, h: EBOOK.h };
      return { kind: 'ebook', W: EBOOK.w, H: EBOOK.h, dpi: EBOOK.dpi, bleed: 0, front: f, trimFront: f, spine: null, back: null };
    }
    const s = Fmt.settings(book), P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    const thick = (PAPERS[D.paper] || PAPERS.cream)[1];
    const pages = Math.max(24, parseInt(D.pages, 10) || 24);
    const sp = pages * thick, b = 0.125;
    const W = b + P.w + sp + P.w + b, H = P.h + 2 * b;
    return {
      kind: 'paper', W, H, dpi: 300, bleed: b, pages, spineW: sp, trim: P,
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
  function put(g, F, x, y, o) {
    const { fam, weight, italic, color, align = 'center', glow } = o;
    g.save();
    g.font = fontStr(F.size, fam, weight, italic);
    g.textAlign = align; g.textBaseline = 'top'; g.fillStyle = color;
    if (glow) { g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = Math.max(2, F.size * 0.18); g.shadowOffsetY = F.size * 0.03; }
    F.lines.forEach((l, i) => g.fillText(l, x, y + i * F.size * F.lh));
    g.restore();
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
    const T = { fam: D.font, weight: tw, color: D.color, glow: D.glow };
    const A = { fam: D.font, weight: 400, color: D.accent, glow: D.glow };
    const title = caps(D, D.title || 'Untitled'), author = caps(D, D.author);
    let y = S.y;
    // A short line at the top (classic, banner, minimal)
    if (D.tagline && L !== 'bold') {
      const Tg = fit(g, D.tagline, { fam: BODY, italic: true, maxW: S.w, maxH: S.h * 0.07, start: S.w * 0.055, maxLines: 2 });
      put(g, Tg, S.x + S.w / 2, y, { fam: BODY, italic: true, color: D.accent, glow: D.glow });
      y += Tg.height + S.h * 0.025;
    }
    const sub = (Ti, yy, align, x) => {
      if (!D.subtitle) return 0;
      const Sb = fit(g, D.subtitle, { fam: BODY, italic: true, maxW: S.w * 0.9, maxH: S.h * 0.09, start: Math.min(Ti.size * 0.34, S.w * 0.06), maxLines: 2 });
      put(g, Sb, x, yy, { fam: BODY, italic: true, color: D.accent, glow: D.glow, align });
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
      if (D.tagline) { const Tg = fit(g, D.tagline, { fam: BODY, italic: true, maxW: S.w, maxH: S.h * 0.07, start: S.w * 0.055, maxLines: 2 }); put(g, Tg, S.x + S.w / 2, S.y + S.h - Tg.height, { fam: BODY, italic: true, color: D.accent, glow: D.glow }); }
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
  function drawSpine(g, D, G, k) {
    if (!G.spine || !D.spine || G.pages <= 79) return;
    const sp = px(G.spine, k), room = (G.spineW - 0.125) * k; // 0.0625" in from each edge
    if (room < k * 0.1) return;
    const text = caps(D, D.title || 'Untitled') + (D.author ? '   ·   ' + caps(D, D.author) : '');
    const len = (G.trim.h - 0.75) * k;
    const Fi = fit(g, text, { fam: D.font, weight: bold(D.font) ? 700 : 400, maxW: len, maxH: room * 0.8, start: room * 0.7, maxLines: 1, lh: 1 });
    g.save();
    g.translate(sp.x + sp.w / 2, sp.y + sp.h / 2); g.rotate(Math.PI / 2);
    g.font = fontStr(Fi.size, D.font, bold(D.font) ? 700 : 400);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = D.color;
    if (D.glow) { g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = Fi.size * 0.15; }
    g.fillText(Fi.lines[0] || '', 0, 0);
    g.restore();
  }
  function drawBack(g, D, G, k, hasArt) {
    if (!G.back) return;
    const S = px(safeBox(G.trimBack, G), k);
    const barH = 1.2 * k + 0.25 * k; // room kept for Amazon's barcode
    if (!D.blurb) return;
    const B = fit(g, D.blurb, { fam: BODY, maxW: S.w, maxH: S.h - barH, start: k * 0.19, maxLines: 60, lh: 1.38, min: k * 0.1 });
    if (hasArt && D.artWrap) { // a dark panel so the words can be read over the picture
      g.save(); g.fillStyle = 'rgba(0,0,0,' + clamp(0.35 + (+D.shade || 0) * 0.5, 0, 0.85) + ')';
      const p = k * 0.15; g.fillRect(S.x - p, S.y - p, S.w + 2 * p, B.height + 2 * p); g.restore();
    }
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
  function draw(c, D, G, k, img, guides) {
    c.width = Math.max(1, Math.round(G.W * k)); c.height = Math.max(1, Math.round(G.H * k));
    const g = c.getContext('2d');
    if (!g) throw new Error('Not enough memory to draw the cover. Close other apps and try again.');
    const gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, D.bg); gr.addColorStop(1, D.bg2);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    if (img) drawArt(g, img, px(G.kind === 'paper' && D.artWrap ? { x: 0, y: 0, w: G.W, h: G.H } : G.front, k), D);
    drawFront(g, D, G, k);
    drawSpine(g, D, G, k);
    drawBack(g, D, G, k, !!img);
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
    let img = await loadImg(D.art);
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
          G = geometry(D, book, PAPERS);
          await fontsReady(D);
          const room = Math.max(200, (stage.clientWidth || 340) - 4);
          const tall = Math.max(260, (window.innerHeight || 700) * (G.kind === 'paper' ? 0.5 : 0.62));
          const k = Math.min(room / G.W, tall / G.H);
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          draw(canvas, D, G, k * dpr, img, D.guides);
          canvas.style.width = Math.round(G.W * k) + 'px'; canvas.style.height = Math.round(G.H * k) + 'px';
          canvas.__k = k;
          const f3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
          info.textContent = G.kind === 'paper'
            ? 'Full paperback cover ' + f3(G.W) + '" × ' + f3(G.H) + '" (' + Math.ceil(G.W * 300) + ' × ' + Math.ceil(G.H * 300) + ' pixels at 300 DPI) · ' + G.pages + ' pages · spine ' + f3(G.spineW) + '"' + (G.pages <= 79 ? ' · no spine words under 80 pages' : '')
            : 'Ebook cover 1600 × 2560 pixels';
        } while (again);
      } finally { painting = false; }
    }

    // Drag the preview to move the picture
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { if (!img) return; drag = { x: e.clientX, y: e.clientY, ax: D.artX, ay: D.artY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const k = canvas.__k || 1, box = G.kind === 'paper' && D.artWrap ? { w: G.W, h: G.H } : G.front;
      D.artX = clamp(drag.ax - (e.clientX - drag.x) / Math.max(20, box.w * k), 0, 1);
      D.artY = clamp(drag.ay - (e.clientY - drag.y) / Math.max(20, box.h * k), 0, 1);
      paint();
    });
    const endDrag = () => { if (drag) { drag = null; changed(); } };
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
        h('button', { type: 'button', class: 'chip', 'aria-pressed': String(D.mode === 'paper'), 'data-mode': 'paper', onclick: () => setMode('paper') }, 'Paperback (whole cover)'));
      paperBox.hidden = D.mode !== 'paper';
      dlBox.replaceChildren(...downloads());
    };
    async function setMode(m) {
      D.mode = m;
      if (m === 'paper' && !(parseInt(D.pages, 10) > 0)) await recount();
      pagesIn.value = String(D.pages || ''); drawKind(); changed();
    }
    const pagesIn = h('input', { class: 'field', type: 'number', min: '24', max: '900', value: String(D.pages || ''), 'aria-label': 'Pages', oninput: () => { D.pages = parseInt(pagesIn.value, 10) || 0; changed(); } });
    async function recount() {
      toast('Counting the pages…');
      try { D.pages = await countPages(book); } catch (e) { D.pages = 200; } finally { hideToast(); }
      pagesIn.value = String(D.pages);
    }
    paperBox.append(
      h('div', { class: 'two' }, h('div', null, lbl('Pages'), pagesIn), h('div', null, ...select('paper', 'Paper', Object.entries(PAPERS).map(([k, [l]]) => [k, l])))),
      btn('Count my pages again', async () => { await recount(); changed(); }, 'text-btn'),
      check('spine', 'Words on the spine (books over 79 pages)'),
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
      draw(c, D, G, G.dpi, img, false);
      if (!front || G.kind !== 'paper') return c;
      const t = G.trimFront, k = G.dpi; // the front, trimmed, for an ebook or a web shop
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
      if (D.mode !== 'paper') {
        const j = btn('Download the ebook cover (JPEG)', () => busy(j, async () => { const c = await full(); download(name('ebook cover.jpg'), new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.92)).arrayBuffer()), 'image/jpeg'); }), 'btn');
        const u = btn('Use it as this book\'s ebook cover', () => busy(u, async () => { await useAsCover(await full()); }));
        return [j, u, h('p', { class: 'cover-note' }, 'Ebook stores ask for 1600 × 2560 pixels. This is that size.')];
      }
      const p = btn('Download the paperback cover (PDF)', () => busy(p, async () => {
        const c = await full();
        const jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.92)).arrayBuffer());
        const pdf = pdfFromJpeg(jpg, c.width, c.height, G.W * 72, G.H * 72);
        c.width = c.height = 1;
        download(name('paperback cover.pdf'), pdf, 'application/pdf');
      }), 'btn');
      const fj = btn('Download the front (JPEG)', () => busy(fj, async () => { const c = await full(true); download(name('front cover.jpg'), new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.92)).arrayBuffer()), 'image/jpeg'); }));
      const u = btn('Use the front as this book\'s ebook cover', () => busy(u, async () => { await useAsCover(await full(true)); }));
      return [p, fj, u, h('p', { class: 'cover-note' }, 'The PDF is the whole cover at 300 DPI with 0.125" bleed, the way Amazon KDP asks for it. Check it with Amazon\'s cover previewer before you publish: the page count must match your final book.')];
    }
    async function useAsCover(c) {
      const b = await blobOf(c, 'image/jpeg', 0.92);
      c.width = c.height = 1;
      const src = await resizeImage(b, 2560);
      await DB.updateBook(book.id, { details: { cover: src } });
      toast('Done. It is the cover in Book details, ebooks and Word files.');
    }

    const panel = h('div', { class: 'cover-panel' },
      section('Cover for', true, kindBtns, paperBox),
      section('Picture', true,
        h('div', { class: 'btns cover-btns' }, btn('Upload a picture', () => fileIn.click()), btn('From the vault', fromVault), btn('✦ AI picture', aiDialog), btn('No picture', () => setArt(''))), fileIn,
        lbl('Zoom'), zoomIn, h('p', { class: 'cover-note' }, 'Drag the cover to move the picture.'),
        h('div', { class: 'cover-colors' }, color('bg', 'Top color'), color('bg2', 'Bottom color')),
        ...slider('shade', 'Darken behind the words', 0, 1, 0.05)),
      section('Words', true,
        ...textIn('title', 'Title'), ...textIn('subtitle', 'Subtitle', 'Optional'), ...textIn('tagline', 'A short line at the top', 'Optional. A hook, or "Book One of the …"'), ...textIn('author', 'Author'),
        lbl('Back cover (paperback)'), blurb, h('div', { class: 'btns' }, writeBlurb)),
      section('Look', true,
        ...select('layout', 'Layout', Object.entries(LAYOUTS)),
        ...select('font', 'Title font', FONTS.map((f) => [f[0], f[1]])),
        check('caps', 'Capital letters'), check('glow', 'Soft shadow behind the words (easier to read)'),
        h('div', { class: 'cover-colors' }, color('color', 'Words'), color('accent', 'Second color'))),
      section('Download', true, check('guides', 'Show guide lines on the preview (never in the download)'), dlBox));

    view.replaceChildren(h('div', { class: 'cover-wrap' }, stage, panel));
    drawKind();
    await paint();
    const onResize = () => { if (canvas.isConnected) paint(); };
    window.addEventListener('resize', onResize);
    api.setLeave(async () => { window.removeEventListener('resize', onResize); await flush(); });

    window.__cover = {
      D: () => JSON.parse(JSON.stringify(D)), G: () => G, set: async (o) => { Object.assign(D, o); if ('art' in o) img = await loadImg(D.art); changed(); await paint(); },
      flush, paint, full: (front) => full(front), draw: (c, k, guides) => draw(c, D, G, k, img, guides), pdfFromJpeg, aiPicture, fonts: FONTS,
    };
  }

  self.FableCover = { show, geometry, draw, pdfFromJpeg, FONTS, LAYOUTS };
})();
