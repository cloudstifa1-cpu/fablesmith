// Extra tools for the Cover maker (cover.js): ready-made looks by genre, a picture's plain background taken
// away, free stock photos (Openverse, public domain and CC0 only), and ad pictures with the book in 3D.
// Exposes `CoverTools`.
(function () {
  'use strict';

  // ---- Ready-made looks. Each only changes how the cover looks: never the words or the picture. ----
  const plain = { filter: 'none', frame: 'none', fx: 'none', curve: 0, move: {}, caps: true, glow: true, shade: 0.5 };
  const LOOKS = [
    ['Fantasy', { layout: 'classic', font: 'Cinzel Decorative', color: '#f6ead2', accent: '#e8b84a', bg: '#1d2b4a', bg2: '#05070d', frame: 'corners', fx: 'gradient', color2: '#d9a441', caps: false }],
    ['Epic', { layout: 'bold', font: 'Cinzel', color: '#ffffff', accent: '#d8c08a', bg: '#3a2a1c', bg2: '#0b0806', filter: 'drama', shade: 0.6 }],
    ['Romance', { layout: 'minimal', font: 'Great Vibes', color: '#fff4f0', accent: '#f6cfc4', bg: '#8c4a5b', bg2: '#3b1626', filter: 'warm', caps: false }],
    ['Sweet romance', { layout: 'banner', font: 'Pacifico', color: '#5a2a3a', accent: '#a8506a', bg: '#fbe4e2', bg2: '#f3c6c8', caps: false, glow: false, shade: 0 }],
    ['Thriller', { layout: 'bold', font: 'Bebas Neue', color: '#ffffff', accent: '#ffd23e', bg: '#20262c', bg2: '#050608', filter: 'cool', shade: 0.65 }],
    ['Mystery', { layout: 'classic', font: 'Playfair Display', color: '#f3efe4', accent: '#c9b27c', bg: '#22332f', bg2: '#070c0b', filter: 'faded', frame: 'line', caps: false }],
    ['Horror', { layout: 'minimal', font: 'Creepster', color: '#f2efe6', accent: '#c9d3a8', bg: '#26302a', bg2: '#030403', filter: 'bw', shade: 0.7 }],
    ['Science fiction', { layout: 'classic', font: 'Orbitron', color: '#eaf6ff', accent: '#8fd0ea', bg: '#10304a', bg2: '#02060c', filter: 'cool', fx: 'gradient', color2: '#7fb2d8' }],
    ['Literary', { layout: 'banner', font: 'Abril Fatface', color: '#1f2430', accent: '#7a4a2a', bg: '#f3ead8', bg2: '#d9c7a4', caps: false, glow: false, shade: 0 }],
    ['History', { layout: 'classic', font: 'MedievalSharp', color: '#f4e6c6', accent: '#d6a95c', bg: '#4a3420', bg2: '#150d07', filter: 'sepia', frame: 'double', caps: false }],
    ['Children', { layout: 'classic', font: 'Bangers', color: '#fff7d6', accent: '#ffffff', bg: '#3f8fb5', bg2: '#2b5f8a', fx: 'outline', color2: '#1d3557', curve: 0.45, caps: false, shade: 0.15 }],
    ['Nonfiction', { layout: 'bold', font: 'Montserrat', color: '#ffffff', accent: '#f0c987', bg: '#1f4a5f', bg2: '#10242f', glow: false, shade: 0.35 }],
  ].map(([name, set]) => ({ name, set: Object.assign({}, plain, set) }));

  // ---- Take a plain background away ----
  // Everything joined to the picture's edges that is close to the edge's own color becomes see-through.
  // Good on plain backgrounds (a studio photo, a drawing on white); a busy scene needs a picture made that way.
  function cutBackground(img, strength, max) {
    const w0 = img.naturalWidth || img.width, h0 = img.naturalHeight || img.height, k = Math.min(1, (max || 1400) / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k)), hh = Math.max(1, Math.round(h0 * k)), c = document.createElement('canvas');
    c.width = w; c.height = hh;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, hh);
    const D = g.getImageData(0, 0, w, hh), d = D.data, n = w * hh;
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(x, (hh - 1) * w + x);
    for (let y = 0; y < hh; y++) edge.push(y * w, y * w + w - 1);
    // The edge's usual color: the middle value of each channel (a figure touching the edge doesn't pull it)
    const mid = [0, 1, 2].map((ch) => edge.map((i) => d[i * 4 + ch]).sort((a, b) => a - b)[edge.length >> 1]);
    const far = (i) => { const q = i * 4; if (d[q + 3] < 8) return 0; return Math.hypot(d[q] - mid[0], d[q + 1] - mid[1], d[q + 2] - mid[2]); };
    const tol = 12 + strength * 150, soft = tol * 1.35, seen = new Uint8Array(n), stack = new Int32Array(n);
    let top = 0, gone = 0;
    for (const i of edge) if (!seen[i] && far(i) <= tol) { seen[i] = 1; stack[top++] = i; }
    while (top) {
      const i = stack[--top], x = i % w; gone++;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || seen[j]) continue;
        const f = far(j);
        if (f <= tol) { seen[j] = 1; stack[top++] = j; } else if (f <= soft) seen[j] = 2; // the soft rim
      }
    }
    for (let i = 0; i < n; i++) if (seen[i] === 1) d[i * 4 + 3] = 0; else if (seen[i] === 2) d[i * 4 + 3] = Math.min(d[i * 4 + 3], 128);
    g.putImageData(D, 0, 0);
    return { canvas: c, gone: gone / n };
  }

  // ---- Free stock photos ----
  // Openverse gives each person only 10 searches a day without an account, so Wikimedia Commons takes over after that.
  const API = 'https://api.openverse.org/v1/images/', COMMONS = 'https://commons.wikimedia.org/w/api.php';
  const RESTING = 'The photo libraries ask for a rest. Try again later today.';
  let spent = false; // Openverse said no more today
  async function ask(url) {
    try { return await fetch(url); }
    catch (e) { throw new Error('The photo library could not be reached. Check your internet and try again.'); }
  }
  async function openverse(words, page) {
    const r = await ask(API + '?' + new URLSearchParams({ q: words, license: 'cc0,pdm', page_size: '20', page: String(page) }));
    if (!r.ok) { spent = true; return null; }
    const j = await r.json();
    return { from: 'Openverse', more: (j.page_count || 1) > page, list: (j.results || []).filter((x) => /^https:/.test(x.url || '') && !x.mature).map((x) => ({ id: x.id, title: x.title || 'Photo', url: x.url, small: x.thumbnail || x.url, big: (x.thumbnail || x.url) + '?full_size=true', w: x.width || 0, h: x.height || 0 })) };
  }
  async function commons(words, page) {
    const q = { action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6', gsrlimit: '20', gsroffset: String((page - 1) * 20), prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatafilter: 'LicenseShortName', iiurlwidth: '400',
      gsrsearch: words + ' filetype:bitmap haswbstatement:P275=Q6938433|P6216=Q19652' }; // CC0, or public domain
    const r = await ask(COMMONS + '?' + new URLSearchParams(q));
    if (!r.ok) throw new Error(r.status === 429 ? RESTING : 'The photo library is not answering right now. Try again later.');
    const j = await r.json(), all = Object.values((j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index);
    // The license is looked at again on every picture: only CC0 and public domain are shown
    const list = all.map((p) => ({ p, i: (p.imageinfo || [])[0] })).filter(({ i }) => i && /^image\/(jpeg|png|webp)$/.test(i.mime) && /^(cc0|public domain|pd\b|pdm)/i.test(((i.extmetadata || {}).LicenseShortName || {}).value || ''))
      .map(({ p, i }) => ({ id: String(p.pageid), title: p.title.replace(/^File:|\.\w+$/g, ''), url: i.width > 4000 ? i.thumburl.replace(/\/400px-/, '/3840px-') : i.url, small: i.thumburl, big: i.url, w: i.width, h: i.height }));
    return { from: 'Wikimedia Commons', more: !!j.continue, list };
  }
  let source = null; // "Show more" keeps to the library the first page came from
  async function findPhotos(words, page) {
    page = page || 1;
    if (page === 1) source = null;
    if (source !== commons && !spent) { const r = await openverse(words, page); if (r) { source = openverse; return r; } if (page > 1) throw new Error(RESTING); }
    source = commons;
    return commons(words, page);
  }
  // The full picture when its own site allows it, or else the library's copy of it.
  async function getPhoto(p) {
    for (const u of [p.url, p.big, p.small]) {
      try { const r = await fetch(u); if (r.ok) { const b = await r.blob(); if (/^image\//.test(b.type)) return b; } } catch (e) { /* the next one */ }
    }
    throw new Error('That photo could not be brought in. Pick another one.');
  }

  // ---- Ad pictures ----
  const SHAPES = { square: ['Square (Instagram, Facebook)', 1080, 1080], wide: ['Wide (Facebook ad, website)', 1200, 628], tall: ['Tall (stories, TikTok)', 1080, 1920] };
  const KINDS = { book: 'Standing book, 3D', reader: 'On an e-reader', pair: 'Book and e-reader', flat: 'Cover only' };
  // One face of a standing book: drawn in thin slices that get shorter toward the far edge.
  function face(g, pic, x0, x1, cy, h0, h1, dark) {
    const n = Math.max(1, Math.round(Math.abs(x1 - x0))), W = pic.width, H = pic.height;
    for (let i = 0; i < n; i++) {
      const t = i / n, h = h0 + (h1 - h0) * t, h2 = h0 + (h1 - h0) * ((i + 1) / n);
      // The picture's column under this slice: far parts are squeezed (true perspective)
      const u = (t * h0) / (h1 + (h0 - h1) * t), u2 = ((i + 1) / n * h0) / (h1 + (h0 - h1) * ((i + 1) / n));
      const sx = Math.min(W - 1, u * W), sw = Math.max(0.5, Math.min(W - sx, (u2 - u) * W)), hh = (h + h2) / 2;
      g.drawImage(pic, sx, 0, sw, H, x0 + i, cy - hh / 2, 1.6, hh);
    }
    if (dark) { g.save(); g.beginPath(); g.moveTo(x0, cy - h0 / 2); g.lineTo(x1, cy - h1 / 2); g.lineTo(x1, cy + h1 / 2); g.lineTo(x0, cy + h0 / 2); g.closePath();
      const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(0,0,0,' + dark[0] + ')'); gr.addColorStop(1, 'rgba(0,0,0,' + dark[1] + ')'); g.fillStyle = gr; g.fill(); g.restore(); }
  }
  function ground(g, x, y, w, h) { g.save(); g.translate(x, y); g.scale(1, h / w); const gr = g.createRadialGradient(0, 0, 0, 0, 0, w); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, w, 0, 7); g.fill(); g.restore(); }
  function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // o: { shape, kind, front, spine (canvases), color, color2, words, ink, font }
  function adPicture(c, o) {
    const [, W, H] = SHAPES[o.shape] || SHAPES.square; c.width = W; c.height = H;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, o.color); gr.addColorStop(1, o.color2); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const words = String(o.words || '').trim(), side = W > H * 1.3;
    // Room for the picture, and room for the words (beside it on a wide one, under it otherwise)
    const box = words ? (side ? { x: 0, y: 0, w: W * 0.46, h: H } : { x: 0, y: 0, w: W, h: H * 0.74 }) : { x: 0, y: 0, w: W, h: H };
    const ratio = o.front.width / o.front.height, cy = box.y + box.h * 0.5;
    const book = (cx, h) => {
      const w = h * ratio * 0.9, s = h * (o.spine.width / o.spine.height) * 1.15, x = cx - (w + s) / 2;
      ground(g, cx + w * 0.05, cy + h / 2, w * 0.85, h * 0.07);
      face(g, o.spine, x, x + s, cy, h * 0.94, h, [0.42, 0.25]);
      face(g, o.front, x + s, x + s + w, cy, h, h * 0.9, [0, 0.22]);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + s - 1, cy - h / 2, 2, h);
    };
    const reader = (cx, h) => {
      const w = h * ratio + h * 0.09, x = cx - w / 2, y = cy - h / 2, m = h * 0.045;
      ground(g, cx, cy + h / 2, w * 0.7, h * 0.05);
      g.fillStyle = '#16181b'; round(g, x, y, w, h, h * 0.03); g.fill(); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2; g.stroke();
      const sh = h - m * 2.8, sw = Math.min(w - 2 * m, sh * ratio); g.drawImage(o.front, cx - sw / 2, y + m, sw, sh);
    };
    const most = (wide) => Math.min(box.h * 0.8, box.w * 0.84 / wide);
    if (o.kind === 'reader') reader(box.x + box.w / 2, most(ratio + 0.09));
    else if (o.kind === 'pair') { const h = most(ratio * 1.75 + 0.2); book(box.x + box.w / 2 - h * ratio * 0.42, h); reader(box.x + box.w / 2 + h * ratio * 0.52, h * 0.78); }
    else if (o.kind === 'flat') { const h = most(ratio), w = h * ratio; g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = h * 0.05; g.shadowOffsetY = h * 0.02; g.drawImage(o.front, box.x + box.w / 2 - w / 2, cy - h / 2, w, h); g.restore(); }
    else book(box.x + box.w / 2, most(ratio * 0.9 + 0.15));
    if (words) {
      const t = side ? { x: W * 0.48, y: H * 0.1, w: W * 0.47, h: H * 0.8 } : { x: W * 0.07, y: H * 0.74, w: W * 0.86, h: H * 0.2 };
      const F = o.fit(g, words, { fam: o.font, weight: o.weight, maxW: t.w, maxH: t.h, start: H * (side ? 0.13 : 0.06), maxLines: 7, lh: 1.15 });
      g.font = o.fontStr(F.size, o.font, o.weight); g.fillStyle = o.ink; g.textAlign = 'center'; g.textBaseline = 'top';
      F.lines.forEach((l, i) => g.fillText(l, t.x + t.w / 2, t.y + (t.h - F.height) / 2 + i * F.size * F.lh));
    }
    return c;
  }

  self.CoverTools = { LOOKS, cutBackground, findPhotos, getPhoto, SHAPES, KINDS, adPicture };
})();
