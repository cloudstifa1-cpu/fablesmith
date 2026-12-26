  // ---- Query letter (books), pitch letter (articles) and synopsis ----
  const QUERY_FIELDS = {
    book: [
      ['agent', 'Agent\'s name', 'e.g. Ms. Smith', 1],
      ['personal', 'Why this agent (one line)', 'e.g. I saw on your wish list that you are looking for small-town thrillers with a supernatural edge.', 2],
      ['hook', 'The story: who, what they want, what stands in the way, what happens if they fail', 'Two short paragraphs, like the back of a book. Present tense. Don\'t give away the ending.', 7],
      ['genre', 'Genre', 'e.g. upmarket fantasy', 1],
      ['comps', 'Comparable books (recent, from the last 5 years)', 'e.g. The House in the Cerulean Sea meets The Ten Thousand Doors of January', 2],
      ['bio', 'About you', 'A few lines: anything that makes you the person to write this, publishing credits, or where you live and work.', 3],
    ],
    article: [
      ['agent', 'Editor\'s name', 'e.g. Mr. Lee', 1],
      ['outlet', 'Publication and section', 'e.g. The Atlantic, Ideas section', 1],
      ['personal', 'Why this publication (one line)', 'e.g. Your recent piece on rural hospitals got me thinking about what happens to small-town diners.', 2],
      ['hook', 'The pitch: what the story is, why it matters now', 'Open with the most interesting fact or scene. Say what readers will learn.', 6],
      ['angle', 'Why you, and how you\'ll report it', 'Access, interviews, expertise.', 3],
      ['bio', 'About you and your clips', 'One or two lines, with links to two or three published pieces.', 3],
    ],
  };
  const SYN_FIELDS = [
    ['who', 'Main character and their world at the start', 3],
    ['want', 'What they want, and what sets the story going', 3],
    ['turns', 'The big turns in the middle (what goes wrong, what changes)', 5],
    ['dark', 'The lowest point', 3],
    ['climax', 'The final showdown or choice', 3],
    ['end', 'How it ends (yes, give away the ending)', 3],
  ];
  function buildLetter(kind, f, book, name, contact, words) {
    const title = (book.title || 'Untitled').toUpperCase();
    const p = (s) => String(s || '').trim();
    const out = [];
    out.push('Dear ' + (p(f.agent) || (kind === 'article' ? '[Editor\'s name]' : '[Agent\'s name]')) + ',');
    if (p(f.personal)) out.push(p(f.personal));
    if (kind === 'article') {
      out.push('I\'d like to pitch a ' + (words ? 'roughly ' + words.toLocaleString('en-US') + '-word ' : '') + 'piece titled "' + (book.title || 'Untitled') + '"' + (p(f.outlet) ? ' for ' + p(f.outlet) : '') + '.');
      if (p(f.hook)) out.push(p(f.hook));
      if (p(f.angle)) out.push(p(f.angle));
    } else {
      if (p(f.hook)) out.push(p(f.hook));
      out.push(title + ' is ' + (p(f.genre) ? (/^[aeiou]/i.test(p(f.genre)) ? 'an ' : 'a ') + p(f.genre) : 'a novel') + ' complete at ' + (words ? words.toLocaleString('en-US') : '[word count]') + ' words.' + (p(f.comps) ? ' It will appeal to readers of ' + p(f.comps).replace(/\.$/, '') + '.' : ''));
    }
    if (p(f.bio)) out.push(p(f.bio));
    out.push(kind === 'article' ? 'Thank you for considering it. I look forward to hearing from you.' : 'Thank you for your time and consideration.');
    out.push('Sincerely,\n' + (name || '[Your name]') + (contact ? '\n' + contact : ''));
    return out.join('\n\n');
  }
  function buildSynopsis(f) {
    return SYN_FIELDS.map(([k]) => String(f[k] || '').trim()).filter(Boolean).join('\n\n');
  }

  async function showQuery(bookId, token) {
    const book = await DB.getBook(bookId);
    if (!book) { replace('#/'); return; }
    const chapters = await DB.bookChapters(bookId);
    const saved = (await DB.getSetting('query:' + bookId)) || {};
    const authorSaved = await DB.getSetting('authorName');
    if (stale(token)) return;
    const kind = isArticle(book) ? 'article' : 'book';
    const d = Fmt.details(book);
    const name = d.author || authorSaved || '';
    const contact = (d.contact || '').split('\n').filter((l) => l.trim() && l.trim() !== name).join('\n');
    const rawWords = chapters.reduce((n, c) => n + DB.words(Fmt.accept(c.body)), 0);
    const words = kind === 'article' ? Math.round(rawWords / 100) * 100 || rawWords : rawWords < 1000 ? rawWords : Math.round(rawWords / 1000) * 1000;
    const st = { fields: Object.assign({}, saved.fields || {}), letter: saved.letter || '', letterHand: !!saved.letterHand, synopsis: saved.synopsis || '', synHand: !!saved.synHand };
    const save = debounce(() => DB.setSetting('query:' + bookId, st), 500);
    let tab = 'answers';
    setBar({ title: (kind === 'article' ? 'Pitch · ' : 'Query · ') + book.title, back: () => goBack(bookHash(book.id)) });
    const body = h('div', { class: 'entry query' });
    const tabs = h('div', { class: 'chip-row query-tabs' });
    const letterBox = h('textarea', { class: 'field query-text', rows: 18, 'aria-label': 'Letter' });
    const synBox = h('textarea', { class: 'field query-text', rows: 18, 'aria-label': 'Synopsis' });
    const wc = h('div', { class: 'sub' });
    letterBox.addEventListener('input', () => { st.letter = letterBox.value; st.letterHand = true; save(); });
    synBox.addEventListener('input', () => { st.synopsis = synBox.value; st.synHand = true; save(); countSyn(); });
    const countSyn = () => { const n = DB.words(synBox.value); wc.textContent = plural(n, 'word') + (n > 600 ? ' · most agents want one page, about 500 words' : n ? ' · about one page is right' : ''); };
    const rebuild = () => {
      if (!st.letterHand) st.letter = buildLetter(kind, st.fields, book, name, contact, words);
      if (!st.synHand) st.synopsis = buildSynopsis(st.fields);
    };
    rebuild();
    const field = ([k, label, ph, rows]) => {
      const el = rows > 1 ? h('textarea', { class: 'field', rows, placeholder: ph }) : h('input', { class: 'field', placeholder: ph, autocomplete: 'off' });
      el.value = st.fields[k] || '';
      el.addEventListener('input', () => { st.fields[k] = el.value; rebuild(); save(); });
      return [h('label', { class: 'label' }, label), el];
    };
    const exportWord = (which) => {
      const t = which === 'syn' ? synBox.value : letterBox.value;
      if (!t.trim()) { toast('Nothing to save yet.'); return; }
      const surname = (name || 'Author').trim().split(/\s+/).pop();
      download(safeName(book.title) + (which === 'syn' ? ' - synopsis.docx' : kind === 'article' ? ' - pitch.docx' : ' - query letter.docx'),
        which === 'syn' ? Docx.letter(t, { title: (book.title || '').toUpperCase() + ' · SYNOPSIS', header: surname + ' / ' + (book.title || '').toUpperCase() + ' / Synopsis' }) : Docx.letter(t),
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    };
    const draw = () => {
      tabs.replaceChildren(...[['answers', 'Answers'], ['letter', kind === 'article' ? 'Pitch letter' : 'Query letter']].concat(kind === 'article' ? [] : [['synopsis', 'Synopsis']])
        .map(([k, t]) => h('button', { class: 'chip' + (tab === k ? ' on' : ''), onclick: () => { tab = k; draw(); } }, t)));
      if (tab === 'answers') {
        body.replaceChildren(
          h('p', { class: 'sub' }, kind === 'article'
            ? 'Answer these and Fablesmith writes the pitch email. Editors read hundreds: lead with the story, keep it under 300 words.'
            : 'Answer these and Fablesmith writes the query letter in the standard order: personal line, the story, the book\'s details, you. Title, word count (' + (words ? words.toLocaleString('en-US') : 'none yet') + '), your name and contact details come from the book.'),
          ...[].concat(...QUERY_FIELDS[kind].map(field)),
          ...(kind === 'article' ? [] : [h('h3', { class: 'query-h' }, 'For the synopsis'),
            h('p', { class: 'sub' }, 'A synopsis tells the whole story, ending included, in about a page. Present tense, third person.'),
            ...[].concat(...SYN_FIELDS.map(([k, l, r]) => field([k, l, '', r])))]),
          h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => { tab = 'letter'; draw(); } }, 'See the letter', icon('next'))));
      } else if (tab === 'letter') {
        letterBox.value = st.letter;
        body.replaceChildren(
          h('p', { class: 'sub' }, st.letterHand ? 'You have changed the letter by hand, so your answers no longer rewrite it.' : 'Built from your answers. Change anything you like.'),
          letterBox,
          h('div', { class: 'btns wrap' },
            st.letterHand ? h('button', { class: 'btn secondary', onclick: async () => { if (!await confirmBox({ title: 'Rebuild from your answers?', message: 'Your changes to the letter will be replaced.', ok: 'Rebuild' })) return; st.letterHand = false; rebuild(); save(); draw(); } }, 'Rebuild from answers') : null,
            h('button', { class: 'btn secondary', onclick: () => copyText(letterBox.value) }, 'Copy'),
            h('button', { class: 'btn secondary', onclick: () => exportWord('letter') }, icon('word'), 'Word file'),
            h('button', { class: 'btn', onclick: () => nav('#/submissions/' + encodeURIComponent(book.id)) }, icon('send'), 'Track where you send it')));
      } else {
        synBox.value = st.synopsis;
        const sums = chapters.filter((c) => (c.summary || '').trim());
        body.replaceChildren(
          h('p', { class: 'sub' }, st.synHand ? 'You have changed the synopsis by hand, so your answers no longer rewrite it.' : 'Built from your answers. Change anything you like.'),
          synBox, wc,
          h('div', { class: 'btns wrap' },
            sums.length ? h('button', { class: 'btn secondary', onclick: async () => {
              if (synBox.value.trim() && !await confirmBox({ title: 'Start from chapter summaries?', message: 'The synopsis is replaced by the one-line summaries from your outline board (' + plural(sums.length, 'chapter') + '), ready for you to smooth into paragraphs.', ok: 'Use summaries' })) return;
              st.synopsis = sums.map((c) => c.summary.trim().replace(/([^.!?])$/, '$1.')).join(' ');
              st.synHand = true; save(); draw();
            } }, 'Start from chapter summaries') : null,
            st.synHand ? h('button', { class: 'btn secondary', onclick: async () => { if (!await confirmBox({ title: 'Rebuild from your answers?', message: 'Your changes to the synopsis will be replaced.', ok: 'Rebuild' })) return; st.synHand = false; rebuild(); save(); draw(); } }, 'Rebuild from answers') : null,
            h('button', { class: 'btn secondary', onclick: () => copyText(synBox.value) }, 'Copy'),
            h('button', { class: 'btn', onclick: () => exportWord('syn') }, icon('word'), 'Word file')));
        countSyn();
      }
    };
    draw();
    view.replaceChildren(tabs, body);
  }

  async function showTrash(token) {
    await DB.emptyTrash(DB.TRASH_DAYS); // anything older than 30 days is gone for good
    const items = await DB.listTrash();
    if (stale(token)) return;
    setBar({ title: 'Trash', back: () => goBack('#/') });
    const kindLabel = (x) => x.kind === 'book' ? 'Book · ' + plural(x.chapters, 'chapter')
      : x.kind === 'chapter' ? 'Chapter' + (x.bookTitle ? ' from ' + x.bookTitle : '')
        : 'Vault entry' + (TYPES[x.type] ? ' · ' + TYPES[x.type].label : '');
    const left = (x) => { const d = Math.max(0, Math.ceil((x.deletedAt + DB.TRASH_DAYS * 864e5 - Date.now()) / 864e5)); return d <= 1 ? 'gone tomorrow' : d + ' days left'; };
    const rows = items.map((x) => h('div', { class: 'row trash-row' },
      icon(x.kind === 'book' ? 'book' : x.kind === 'chapter' ? 'list' : 'vault'),
      h('div', { class: 'text' }, h('div', { class: 't' }, x.title || 'Untitled'),
        h('div', { class: 'p' }, kindLabel(x) + ' · deleted ' + relTime(x.deletedAt) + ' · ' + left(x))),
      h('button', { class: 'btn secondary small', onclick: async () => {
        try {
          const r = await DB.restoreTrash(x.id);
          toast('"' + (x.title || 'Untitled') + '" is back.', r.kind === 'book' ? { label: 'Open', fn: () => nav(bookHash(r.id)) } : r.kind === 'chapter' ? { label: 'Open', fn: () => nav(writeHash(r.id)) } : { label: 'Open', fn: () => nav('#/entry/' + encodeURIComponent(r.id)) });
          route();
        } catch (e) { toast(e.message); }
      } }, 'Restore'),
      h('button', { class: 'icon-btn', 'aria-label': 'Delete forever', title: 'Delete forever', onclick: async () => {
        if (!await confirmBox({ title: 'Delete forever?', message: '"' + (x.title || 'Untitled') + '" will be gone for good. This cannot be undone.', ok: 'Delete forever', danger: true })) return;
        await DB.purgeTrash(x.id); route();
      } }, icon('trash'))));
    view.replaceChildren(
      items.length ? h('div', { class: 'section-head' }, h('span', null, plural(items.length, 'item') + ' · kept ' + DB.TRASH_DAYS + ' days'),
        h('button', { class: 'text-btn', onclick: async () => {
          if (!await confirmBox({ title: 'Empty the Trash?', message: 'Everything in the Trash will be gone for good. This cannot be undone.', ok: 'Empty Trash', danger: true })) return;
          await DB.emptyTrash(); route();
        } }, 'Empty Trash')) : null,
      items.length ? h('div', { class: 'list' }, ...rows)
        : h('div', { class: 'empty' }, icon('trash'), h('h2', null, 'The Trash is empty'), h('p', null, 'When you delete a book, chapter or vault entry, it waits here for ' + DB.TRASH_DAYS + ' days so you can bring it back.')));
  }

  async function showVault(token) {
    setBar({ title: 'Vault', back: () => goBack('#/'), actions: [iconBtn('map', 'Relationship map', () => nav('#/map'))] });
    view.replaceChildren();
    await vaultList(view, {});
    if (stale(token)) return;
  }

  // ---- Relationship map (#/map): who and what is connected ----
  const TYPE_COLOR = { character: '#c47a10', place: '#0d8a72', thing: '#7b4fc9', note: '#6b7280' };
  async function showMap(token) {
    const metas = await DB.listNoteMeta();
    if (stale(token)) return;
    setBar({ title: 'Relationship map', back: () => goBack('#/vault') });
    const byId = new Map(metas.map((m) => [m.id, m]));
    const edges = [];
    for (const m of metas) for (const l of m.links || []) if (byId.has(l.to)) edges.push({ a: m.id, b: l.to, label: l.label });
    const ids = [...new Set(edges.flatMap((e) => [e.a, e.b]))];
    if (!ids.length) {
      view.replaceChildren(h('div', { class: 'empty' }, icon('map'), h('h2', null, 'No connections yet'),
        h('p', null, 'Open a vault entry and use "Connect to…" to say how people, places and things are related: sister of, lives in, owns. They show up here as a map.'),
        h('button', { class: 'btn', onclick: () => nav('#/vault') }, 'Go to the vault')));
      return;
    }
    // A simple spring layout: connected entries pull together, everything else pushes apart.
    const P = new Map(ids.map((id, i) => { const a = (i / ids.length) * Math.PI * 2; return [id, { x: Math.cos(a) * 200, y: Math.sin(a) * 200, vx: 0, vy: 0 }]; }));
    for (let it = 0; it < 400; it++) {
      const cool = 1 - it / 400;
      for (const a of ids) for (const b of ids) {
        if (a >= b) continue;
        const p = P.get(a), q = P.get(b);
        let dx = p.x - q.x, dy = p.y - q.y; const d2 = Math.max(dx * dx + dy * dy, 25);
        const f = 9000 / d2; const d = Math.sqrt(d2); dx /= d; dy /= d;
        p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f;
      }
      for (const e of edges) {
        const p = P.get(e.a), q = P.get(e.b);
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = (d - 150) * 0.05;
        p.vx += (dx / d) * f; p.vy += (dy / d) * f; q.vx -= (dx / d) * f; q.vy -= (dy / d) * f;
      }
      for (const id of ids) { const p = P.get(id); p.vx -= p.x * 0.01; p.vy -= p.y * 0.01; p.x += Math.max(-20, Math.min(20, p.vx)) * cool; p.y += Math.max(-20, Math.min(20, p.vy)) * cool; p.vx *= 0.5; p.vy *= 0.5; }
    }
    const xs = ids.map((i) => P.get(i).x), ys = ids.map((i) => P.get(i).y);
    const pad = 70, minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad, w = Math.max(...xs) - minX + pad, hgt = Math.max(...ys) - minY + pad;
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
    const svg = el('svg', { viewBox: minX + ' ' + minY + ' ' + w + ' ' + hgt, class: 'rel-map', role: 'img', 'aria-label': 'Map of how your vault entries are connected' });
    for (const e of edges) {
      const p = P.get(e.a), q = P.get(e.b);
      svg.append(el('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, class: 'rm-edge' }));
      if (e.label) svg.append(el('text', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 4, class: 'rm-label', 'text-anchor': 'middle' }, e.label));
    }
    for (const id of ids) {
      const m = byId.get(id), p = P.get(id);
      const g = el('g', { class: 'rm-node', tabindex: '0', role: 'link', 'aria-label': m.title });
      g.append(el('circle', { cx: p.x, cy: p.y, r: 22, fill: TYPE_COLOR[m.type] || TYPE_COLOR.note }));
      g.append(el('text', { x: p.x, y: p.y + 5, 'text-anchor': 'middle', class: 'rm-initial' }, (m.title[0] || '?').toUpperCase()));
      g.append(el('text', { x: p.x, y: p.y + 40, 'text-anchor': 'middle', class: 'rm-name' }, m.title));
      const go = () => nav('#/entry/' + encodeURIComponent(id));
      g.addEventListener('click', go); g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
      svg.append(g);
    }
    view.className = 'map-main';
    view.replaceChildren(
      h('div', { class: 'map-legend' }, ...Object.keys(TYPES).map((k) => h('span', null, h('i', { style: 'background:' + TYPE_COLOR[k] }), TYPES[k].plural)),
        h('span', { class: 'sub' }, 'Tap a circle to open it.')),
      svg);
  }

  // ---- Outline board (#/board/:bookId): a card per chapter, drag to reorder ----
  const STATUS = { '': ['Not started', '#8a94a6'], idea: ['Idea', '#8a94a6'], draft: ['First draft', '#e08a1e'], revised: ['Revised', '#3a7bd5'], done: ['Done', '#10a38a'] };
  const CARD_COLORS = ['', '#e5484d', '#f59e0b', '#10a38a', '#3a7bd5', '#9b59d0', '#d94f8a'];
  // ---- Pictures in the book: a line [PICTURE: name | caption] shows a vault entry's picture ----
  const picCache = new Map(); // lower-case name or alias -> { id, at, src, w, h }
  async function loadPictures(book, chapters) {
    const want = new Set(), crops = new Map();
    for (const c of chapters || []) for (const b of Fmt.parse(c.body || '')) if (b.kind === 'pic') { want.add(b.name.toLowerCase()); const k = Fmt.picKey(b); if (k !== b.name.toLowerCase()) crops.set(k, b); }
    if (!want.size) return picCache;
    for (const m of forBook(await DB.listNoteMeta(), book)) {
      if (!m.img) continue;
      const names = [m.title].concat(m.aliases || []).map((x) => String(x).toLowerCase()).filter((x) => want.has(x));
      if (!names.length || names.every((k) => picCache.has(k) && picCache.get(k).id === m.id && picCache.get(k).at === m.updated)) continue;
      const n = await DB.getNote(m.id);
      if (!n || !n.image) continue;
      const size = await new Promise((res) => { const i = new Image(); i.onload = () => res([i.naturalWidth || 800, i.naturalHeight || 600]); i.onerror = () => res([800, 600]); i.src = n.image; });
      for (const k of names) picCache.set(k, { id: m.id, at: m.updated, src: n.image, w: size[0], h: size[1] });
    }
    // Zoomed-in pictures: the part that shows, cut out once and used everywhere.
    for (const [k, b] of crops) {
      const p = picCache.get(b.name.toLowerCase()), had = picCache.get(k);
      if (!p || (had && had.of === p.src)) continue;
      const w = Math.max(1, Math.round(p.w * 100 / b.crop.z)), hh = Math.max(1, Math.round(p.h * 100 / b.crop.z)), c = document.createElement('canvas');
      c.width = w; c.height = hh;
      const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = p.src; });
      if (!img) continue;
      c.getContext('2d').drawImage(img, (p.w - w) * b.crop.x / 100, (p.h - hh) * b.crop.y / 100, w, hh, 0, 0, w, hh);
      picCache.set(k, { id: p.id, at: p.at, of: p.src, src: c.toDataURL('image/jpeg', 0.9), w, h: hh });
    }
    return picCache;
  }

  // ---- Cover size calculator (Amazon KDP paperback numbers) ----
  // Spine = pages × paper thickness; full cover = bleed + back + spine + front + bleed (0.125" bleed).
  const PAPERS = { white: ['Black ink, white paper', 0.002252], cream: ['Black ink, cream paper', 0.0025], std: ['Standard color, white paper', 0.002252], premium: ['Premium color, white paper', 0.002347] };
  // The book's printed page count at its Page setup size (even: printers need an even count).
  async function countPages(book) {
    const chapters = await DB.bookChapters(book.id);
    await loadPictures(book, chapters);
    const root = h('div', { style: 'position:absolute;left:-99999px;top:0;width:2000px' });
    document.body.append(root);
    let pages = 0;
    try {
      const L = paginator(book, root, { scale: 1 });
      root.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      await L.run(L.steps(chapters));
      pages = L.pages.length;
    } finally { root.remove(); }
    return pages + (pages % 2);
  }
  // The pages exactly as Page view lays them out: run(L, root) sees the finished layout before it is taken away.
  async function withPages(book, chapters, opts, run) {
    await loadPictures(book, chapters);
    savedAuthor = (await DB.getSetting('authorName')) || '';
    const root = h('div', { style: 'position:absolute;left:-99999px;top:0;width:2000px' });
    document.body.append(root);
    try {
      const L = paginator(book, root, Object.assign({ scale: 1 }, opts));
      root.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      await L.run(L.steps(chapters));
      return await run(L, root);
    } finally { root.remove(); }
  }
  // ---- Fixed-layout ebook: the pages of Page view, one file each (Books.fixed) ----
  async function exportFixedEpub(book, chapters, author) {
    toast('Making the pages…');
    const bytes = await withPages(book, chapters, { ebook: true }, async (L, root) => {
      const fontName = L.font.split(',')[0].replace(/["']/g, '').trim(), rs = getComputedStyle(document.documentElement);
      // The style rules pages use, with the app's variables filled in (Kindle doesn't know them).
      const fill = (t) => t.replace(/var\(--pv-font[^)]*\)/g, "'" + fontName + "', serif").replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (x, n, d) => rs.getPropertyValue(n).trim() || d || 'inherit');
      let css = 'html, body { margin: 0; padding: 0; }\nimg { border: 0; }\n* { box-sizing: border-box; }\n';
      const fonts = [], seen = new Set();
      const walk = (rules) => { for (const r of rules) {
        if (r.type === 1 && /\.pv-/.test(r.selectorText) && !/::highlight|:root|body\./.test(r.selectorText)) css += fill(r.cssText) + '\n';
        else if (r.type === 5 && r.style.getPropertyValue('font-family').replace(/["']/g, '').trim() === fontName) { const u = (/url\(["']?([^"')]+)/.exec(r.style.getPropertyValue('src')) || [])[1]; if (u && !seen.has(u)) { seen.add(u); fonts.push([u, r]); } }
      } };
      for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { /* another site's sheet */ } }
      const files = [];
      for (const [u, r] of fonts) {
        try {
          const res = await fetch(u); if (!res.ok) continue;
          const n = u.split('/').pop().split('?')[0];
          files.push([n, new Uint8Array(await res.arrayBuffer())]);
          css += "@font-face { font-family: '" + fontName + "'; src: url('fonts/" + n + "'); font-weight: " + (r.style.getPropertyValue('font-weight') || '400') + '; font-style: ' + (r.style.getPropertyValue('font-style') || 'normal') + '; }\n';
        } catch (e) { /* the reader's own font then */ }
      }
      css += '.pv-page { position: relative; overflow: hidden; background: #fff; color: #111; margin: 0; box-shadow: none; }\n';
      const images = [], byUrl = new Map(), titles = new Map();
      const chapterName = new Map(chapters.map((c, i) => [c.id, c.title || 'Chapter ' + (i + 1)]));
      const pages = [], quiet = document.implementation.createHTMLDocument(''); // pictures in it don't load
      for (const pg of root.querySelectorAll('.pv-page')) {
        const p = quiet.importNode(pg, true); p.style.transform = '';
        p.querySelectorAll('img').forEach((im) => {
          const src = im.getAttribute('src');
          if (!byUrl.has(src)) { const m = /^data:([^;]+);base64,(.*)$/.exec(src); if (!m) return; const bin = atob(m[2]), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); const n = 'pic' + (images.length + 1) + (m[1] === 'image/png' ? '.png' : '.jpg'); images.push([n, m[1], b]); byUrl.set(src, 'images/' + n); }
          im.setAttribute('src', byUrl.get(src));
        });
        let title = '';
        const c = p.querySelector('[data-ch]'); if (c && !titles.has(c.dataset.ch)) { titles.set(c.dataset.ch, 1); title = chapterName.get(c.dataset.ch) || ''; }
        p.querySelectorAll('*').forEach((n) => { for (const a of Array.from(n.attributes)) if (/^data-|^title$/.test(a.name)) n.removeAttribute(a.name); });
        const wrap = new XMLSerializer().serializeToString(p).replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/, '');
        pages.push({ html: wrap, title });
      }
      return Books.fixed({ book, author, w: Math.round(L.pageW), h: Math.round(L.pageH), pages, css, fonts: files, images });
    });
    hideToast();
    download(safeName(book.title) + ' - fixed pages.epub', bytes, 'application/epub+zip');
  }
  // ---- Check for printing: the book's pages against the printers' own rules ----
  // Amazon KDP: 24 to 828 pages, inside margin by page count, outside 0.25" (0.375" with bleed), type 7 pt or
  // more, pictures 300 DPI. IngramSpark: 0.5" clear on every side, bleed 0.125" except at the binding.
  async function printReport(book, chapters) {
    const s = Fmt.settings(book), P = Fmt.PAGES[s.page] || Fmt.PAGES.letter, out = [];
    const say = (ok, what, fix) => out.push({ ok, what, fix });
    const pages = await countPages(book), blocks = chapters.flatMap((c) => Fmt.parse(c.body || '').map((b) => Object.assign(b, { ch: c })));
    say(pages >= 24 && pages <= 828, plural(pages, 'page') + '.', pages < 24 ? 'Amazon KDP needs at least 24. Bigger type, wider spacing or a smaller page size adds pages.' : pages > 828 ? 'Amazon KDP takes 828 at most. Smaller type, tighter spacing or a bigger page size takes pages away; or split the book in two.' : 'Amazon KDP takes 24 to 828.');
    const need = Fmt.gutterFor(pages), inside = s.margin + (s.print ? Fmt.gutterFor(Fmt.estimatePages(s, chapters.reduce((n, c) => n + DB.words(c.body), 0))) : 0);
    say(inside >= need, 'Inside margin (by the binding): ' + inside + ' in.', inside >= need ? 'For ' + pages + ' pages KDP asks for ' + need + ' in.' : 'For ' + pages + ' pages KDP asks for ' + need + ' in. Turn on "Printed book" in Page setup.');
    say(!!s.print || pages < 24, s.print ? 'The inside margin is wider than the outside one.' : 'Both sides have the same margin.', s.print ? 'The words stay out of the binding.' : 'It prints, but the words sit too near the binding in a thick book. Turn on "Printed book" in Page setup.');
    say(s.margin >= 0.5, 'Outside margins: ' + s.margin + ' in.', s.margin >= 0.5 ? 'KDP asks for 0.25 in (0.375 with bleed), IngramSpark for 0.5 in.' : 'IngramSpark asks for 0.5 in on every side.');
    say(s.size >= 7, 'Type size: ' + s.size + ' pt.', 'KDP asks for 7 pt or bigger.');
    const edge = blocks.filter((b) => b.kind === 'pic' && /^(edge|spread)$/.test(b.size));
    if (edge.length || s.bleed) say(!edge.length || !!s.bleed, edge.length ? plural(edge.length, 'picture') + ' to the edge of the paper.' : 'Print bleed is on.', edge.length && !s.bleed ? 'Turn on "Print bleed" in Page setup, or a thin white line can show at the edge.' : edge.length ? 'Print bleed is on, so they run 0.125 in past the edge.' : 'No picture goes to the edge, so you can turn Print bleed off in Page setup.');
    await loadPictures(book, chapters);
    const inW = P.w - 2 * s.margin - (s.print ? need : 0), inH = P.h - 2 * s.margin, soft = [], lost = [];
    for (const b of blocks) {
      if (b.kind !== 'pic') continue;
      const p = picCache.get(Fmt.picKey(b));
      if (!p) { lost.push(b); continue; }
      const S = Fmt.PIC_SIZES[b.size] || Fmt.PIC_SIZES.large, full = /^(edge|spread)$/.test(b.size);
      const wide = full ? Math.max(P.w * (b.size === 'spread' ? 2 : 1), P.h * p.w / p.h) : Math.min(inW * S.w, inH * S.h * p.w / p.h), dpi = Math.round(p.w / wide);
      if (dpi < 295) soft.push({ b, dpi });
    }
    if (lost.length) say(false, plural(lost.length, 'picture') + ' not found: ' + lost.slice(0, 5).map((b) => b.name).join(', ') + '.', 'Give a vault entry that name and a picture.');
    if (soft.length) say(false, plural(soft.length, 'picture') + ' may print soft: ' + soft.slice(0, 6).map((x) => x.b.name + ' (' + x.dpi + ' dots per inch)').join(', ') + '.', 'Printers ask for 300. Use a bigger picture file, or a smaller size in the book. Pictures added before today were stored smaller: add the file again to keep it sharp.');
    else if (blocks.some((b) => b.kind === 'pic')) say(true, 'Every picture is sharp enough (300 dots per inch).', '');
    const later = blocks.filter((b) => /\[DESCRIBE/.test(b.text || '')).length, changes = chapters.filter((c) => Fmt.hasChanges(c.body || '')).length;
    if (later) say(false, plural(later, 'Describe later reminder') + ' would print.', 'Fill them in or take them out.');
    if (changes) say(false, 'An editor’s suggested changes are still open in ' + plural(changes, 'chapter') + '.', 'Accept or turn them down first.');
    const empty = chapters.filter((c) => !c.part && !(c.body || '').trim()).length;
    if (empty) say(false, plural(empty, 'chapter') + ' with nothing in ' + (empty === 1 ? 'it' : 'them') + '.', 'A blank chapter page would print.');
    if (/^(letter|a4)$/.test(s.page)) say(false, 'Page size: ' + P.label + '.', 'Novels are usually 5 × 8 to 6 × 9 in. Change it in Page setup, unless you want a big book.');
    return { pages, out };
  }
  async function printCheck(bookId) {
    const book = await DB.getBook(bookId), chapters = await DB.bookChapters(bookId);
    toast('Checking the pages…');
    let R; try { R = await printReport(book, chapters); } finally { hideToast(); }
    const bad = R.out.filter((x) => !x.ok);
    const v = await openDialog((done) => [h('h2', null, bad.length ? plural(bad.length, 'thing') + ' to look at before printing' : 'Ready to print'),
      h('div', { class: 'check-list' }, ...bad.concat(R.out.filter((x) => x.ok)).map((x) => h('div', { class: 'check-item' }, h('b', { class: x.ok ? 'ok' : 'bad' }, x.ok ? '✓ Good' : '! Look'), h('div', null, h('div', null, x.what), x.fix ? h('div', { class: 'sub' }, x.fix) : null)))),
      h('p', { class: 'sub' }, 'These are Amazon KDP’s and IngramSpark’s own numbers. Their sites check your file too. IngramSpark likes PDF/X files, which a browser can’t make; it usually takes a normal PDF.'),
      h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done('setup') }, 'Page setup'), h('button', { class: 'btn', onclick: () => done(null) }, 'Close'))]);
    if (v === 'setup' && await pageSetup(bookId)) printCheck(bookId);
  }
  async function coverCalculator(bookId) {
    const book = await DB.getBook(bookId);
    const s = Fmt.settings(book), P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    toast('Counting the pages…');
    let pages = 0;
    try { pages = await countPages(book); } finally { hideToast(); }
    const f3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
    await openDialog((done) => {
      const n = h('input', { class: 'field', type: 'number', min: '24', max: '900', value: String(pages), 'aria-label': 'Page count' });
      const paper = h('select', { class: 'field', 'aria-label': 'Paper' }, ...Object.entries(PAPERS).map(([k, [l]]) => h('option', { value: k }, l)));
      paper.value = 'cream';
      const out = h('div', { class: 'cover-out' });
      let last = null;
      const calc = () => {
        const pc = Math.max(1, parseInt(n.value, 10) || 0), t = PAPERS[paper.value][1];
        const spine = pc * t, W = 0.125 + P.w + spine + P.w + 0.125, H = P.h + 0.25;
        last = { pc, spine, W, H };
        const row = (k, v) => h('div', { class: 'cover-row' }, h('span', null, k), h('b', null, v));
        out.replaceChildren(
          row('Book size (trim)', P.w + '" × ' + P.h + '"'),
          row('Spine width', f3(spine) + '"  (' + (spine * 25.4).toFixed(1) + ' mm)'),
          row('Full cover, with bleed', f3(W) + '" × ' + f3(H) + '"'),
          row('At 300 DPI', Math.ceil(W * 300) + ' × ' + Math.ceil(H * 300) + ' pixels'),
          h('p', { class: 'sub' }, pc > 79 ? 'Room for spine text (Amazon prints spine text only on books over 79 pages). Keep it 0.0625" in from each spine edge.'
            : 'No spine text: Amazon prints spine text only on books over 79 pages.'),
          pc < 24 ? h('p', { class: 'sub' }, 'Amazon paperbacks need at least 24 pages.') : null);
      };
      n.oninput = calc; paper.onchange = calc; calc();
      const tpl = () => {
        const { spine, W, H } = last, D = 300;
        const c = document.createElement('canvas');
        c.width = Math.ceil(W * D); c.height = Math.ceil(H * D);
        const g = c.getContext('2d'), X = (inch) => Math.round(inch * D);
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = 'rgba(220,60,60,.18)'; // bleed: trimmed off
        g.fillRect(0, 0, c.width, X(0.125)); g.fillRect(0, c.height - X(0.125), c.width, X(0.125));
        g.fillRect(0, 0, X(0.125), c.height); g.fillRect(c.width - X(0.125), 0, X(0.125), c.height);
        g.fillStyle = 'rgba(60,120,220,.12)'; g.fillRect(X(0.125 + P.w), 0, X(spine), c.height); // spine
        g.strokeStyle = '#000'; g.lineWidth = 3;
        g.strokeRect(X(0.125), X(0.125), X(2 * P.w + spine), X(P.h)); // trim line
        g.beginPath(); g.moveTo(X(0.125 + P.w), 0); g.lineTo(X(0.125 + P.w), c.height); g.moveTo(X(0.125 + P.w + spine), 0); g.lineTo(X(0.125 + P.w + spine), c.height); g.stroke();
        g.setLineDash([24, 18]); g.strokeStyle = '#2a7a2a'; // safe area: keep words inside
        g.strokeRect(X(0.25), X(0.25), X(P.w - 0.25), X(P.h - 0.25));
        g.strokeRect(X(0.125 + P.w + spine + 0.125), X(0.25), X(P.w - 0.25), X(P.h - 0.25));
        g.setLineDash([]); g.fillStyle = '#333'; g.textAlign = 'center'; g.font = X(0.35) + 'px sans-serif';
        g.fillText('BACK', X(0.125 + P.w / 2), X(H / 2)); g.fillText('FRONT', X(0.125 + P.w * 1.5 + spine), X(H / 2));
        g.font = X(0.16) + 'px sans-serif';
        g.fillText(book.title + ' · ' + f3(W) + '" × ' + f3(H) + '" · spine ' + f3(spine) + '"', c.width / 2, X(0.45));
        g.fillText('Red = bleed (trimmed off) · Black = trim · Green dashes = keep words inside · Blue = spine', c.width / 2, c.height - X(0.35));
        g.save(); g.translate(X(0.125 + P.w + spine / 2), X(H / 2)); g.rotate(Math.PI / 2); g.fillText('SPINE', 0, X(0.06)); g.restore();
        c.toBlob((blob) => blob.arrayBuffer().then((buf) => download(safeName(book.title) + ' - cover template.png', new Uint8Array(buf), 'image/png')), 'image/png');
      };
      return [h('h2', null, 'Cover size'), h('p', { class: 'sub' }, 'For an Amazon paperback, at your Page setup size. Check the final numbers in Amazon\'s own cover calculator before printing.'),
        h('div', { class: 'two' }, h('div', null, h('label', { class: 'lbl' }, 'Pages'), n), h('div', null, h('label', { class: 'lbl' }, 'Paper'), paper)),
        out,
        h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: tpl }, 'Download a cover template'), h('button', { class: 'btn', onclick: () => done(null) }, 'Done'))];
    });
  }

  // ---- Audiobook draft: what a narrator reads, one file per chapter ----
  // Text a voice can read: no picture lines, footnote marks or formatting; scene breaks become a pause.
  const narrationText = (t) => speakable(String(t || '').split('\n').filter((l) => !Fmt.PIC_RE.test(l)).join('\n')
    .replace(Fmt.FN_RE, '').replace(/^\s*(\*\s*){3,}\s*$|^\s*#\s*$/gm, '\n')).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  // Pieces short enough for the phone's voice (it takes about 4,000 letters at a time), split between sentences.
  function narrationPieces(text, max = 3000) {
    const out = []; let cur = '';
    const add = (s) => { if (cur && cur.length + s.length + 1 > max) { out.push(cur.trim()); cur = ''; } cur += (cur ? ' ' : '') + s; };
    for (const para of text.split(/\n\s*\n/)) {
      for (const sen of para.match(/[^.!?…]+[.!?…]+["”’')\]]*|[^.!?…]+$/g) || []) {
        let x = sen.trim();
        while (x.length > max) { const cut = x.lastIndexOf(' ', max) > 0 ? x.lastIndexOf(' ', max) : max; add(x.slice(0, cut)); x = x.slice(cut).trim(); }
        if (x) add(x);
      }
      if (cur) cur += '\n\n';
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  // The whole book as tracks: opening credits, parts, chapters, closing credits.
  function audiobookTracks(book, chapters, narrator) {
    const s = Fmt.settings(book), d = Fmt.details(book), nums = Fmt.chapterNumbers(chapters);
    const by = d.author ? ' Written by ' + d.author + '.' : '';
    const tracks = [{ title: 'Opening credits', text: book.title + (d.subtitle ? ': ' + d.subtitle : '') + '.' + by + (narrator ? ' Narrated by ' + narrator + '.' : '') }];
    for (const c of chapters) {
      const n = nums.get(c.id);
      const head = c.part ? (c.title || 'Part') : [n ? 'Chapter ' + Fmt.numberWord(n) : '', c.title && !/^chapter\s+\S+$/i.test(c.title) ? c.title : ''].filter(Boolean).join('. ');
      const body = c.part ? '' : narrationText(c.body);
      if (!body && !c.part) continue;
      tracks.push({ title: c.part ? (c.title || 'Part') : n ? (c.title && !/^chapter\b/i.test(c.title) ? 'Chapter ' + n + ' - ' + c.title : c.title || 'Chapter ' + n) : c.title || 'Chapter', text: (head ? head + '.\n\n' : '') + body });
    }
    tracks.push({ title: 'Closing credits', text: 'The end. You have been listening to ' + book.title + '.' + by + (narrator ? ' Narrated by ' + narrator + '.' : '') });
    const pad = String(tracks.length - 1).length < 2 ? 2 : String(tracks.length - 1).length;
    tracks.forEach((t, i) => { t.file = String(i).padStart(pad, '0') + ' ' + safeName(t.title).replace(/-+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) + '.wav'; t.words = (t.text.match(/\S+/g) || []).length; });
    return tracks;
  }
  const hoursMins = (min) => { min = Math.max(1, Math.round(min)); return min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + (min % 60) + ' min'; };
  async function audiobook(bookId) {
    const book = await DB.getBook(bookId);
    const chapters = await DB.bookChapters(book.id);
    const canRecord = !!(self.AndroidApp && AndroidApp.audioChapter && Sync && Sync.call);
    const saved = (await DB.getSetting('audiobook')) || {};
    await openDialog((done) => {
      const narrator = h('input', { class: 'field', value: saved.narrator || '', placeholder: 'Leave empty to skip', 'aria-label': 'Narrated by' });
      const speed = h('select', { class: 'field', 'aria-label': 'Speed' }, ...[0.8, 0.9, 1, 1.1, 1.2].map((r) => h('option', { value: String(r) }, r === 1 ? 'Normal' : r < 1 ? 'Slower (' + r + ')' : 'Faster (' + r + ')')));
      speed.value = String(saved.rate || 1);
      const info = h('div', { class: 'cover-out' }), status = h('p', { class: 'audio-status', role: 'status' });
      let stopping = false, busy = false;
      const tracks = () => audiobookTracks(book, chapters, narrator.value.trim());
      const keep = () => DB.setSetting('audiobook', { narrator: narrator.value.trim(), rate: parseFloat(speed.value) || 1 });
      const show = () => {
        const t = tracks(), words = t.reduce((n, x) => n + x.words, 0), rate = parseFloat(speed.value) || 1;
        const row = (k, v) => h('div', { class: 'cover-row' }, h('span', null, k), h('b', null, v));
        info.replaceChildren(row('Sound files', String(t.length) + ' (credits + ' + (t.length - 2) + ')'), row('Words read', words.toLocaleString()),
          row('Listening time, about', hoursMins(words / (155 * rate))));
      };
      narrator.oninput = show; speed.onchange = show; show();
      const script = async () => {
        await keep();
        const t = tracks();
        const txt = book.title + ' — narration script\n' + '='.repeat(40) + '\n\n' + t.map((x) => '[' + x.file.replace(/\.wav$/, '') + ']  (' + x.words.toLocaleString() + ' words, about ' + hoursMins(x.words / 155) + ')\n\n' + x.text).join('\n\n\n') + '\n';
        download(safeName(book.title) + ' - narration script.txt', txt, 'text/plain');
      };
      const sample = async () => {
        const t = tracks(); const x = t[1] || t[0];
        try { await Speech.say(narrationPieces(x.text, 600)[0] || x.text, parseFloat(speed.value) || 1); } catch (e) { toast(e.message); }
      };
      const stopBtn = h('button', { class: 'btn secondary', style: 'display:none', onclick: () => { stopping = true; AndroidApp.audioStop(); status.textContent = 'Stopping…'; } }, 'Stop');
      const makeBtn = h('button', { class: 'btn', onclick: async () => {
        if (busy) return;
        await keep();
        const t = tracks(), rate = parseFloat(speed.value) || 1;
        busy = true; stopping = false; makeBtn.disabled = true; stopBtn.style.display = '';
        let place = '', made = 0;
        try {
          for (let i = 0; i < t.length && !stopping; i++) {
            status.textContent = 'Recording ' + (i + 1) + ' of ' + t.length + ': ' + t[i].title + '… Keep Fablesmith open.';
            place = await Sync.call('audioChapter', book.title, t[i].file, JSON.stringify(narrationPieces(t[i].text)), rate);
            made++;
          }
          status.textContent = stopping ? 'Stopped after ' + made + ' of ' + t.length + ' files. They are in ' + (place || 'Downloads') + '.'
            : 'Done: ' + made + ' sound files in ' + place + '.';
        } catch (e) {
          status.textContent = e.message === 'stopped' ? 'Stopped after ' + made + ' of ' + t.length + ' files.' + (place ? ' They are in ' + place + '.' : '') : 'Stopped: ' + e.message;
        } finally { busy = false; makeBtn.disabled = false; stopBtn.style.display = 'none'; }
      } }, 'Make the sound files');
      return [h('h2', null, 'Audiobook'),
        h('p', null, canRecord ? 'Records every chapter with this phone\'s own reading voice, one .wav file each, saved in Downloads › Fablesmith audiobook. Free, and nothing leaves your phone.'
          : 'Recording the voice to sound files works in the Fablesmith phone app (Book menu → Audiobook). Here you can download the narration script: every chapter cleaned up and ready to read aloud, with credits and times.'),
        h('p', null, 'This is a draft to listen to and check your book. Audible (ACX) only takes books read by a person; give your narrator the script.'),
        h('div', { class: 'two' }, h('div', null, h('label', { class: 'lbl' }, 'Narrated by'), narrator), h('div', null, h('label', { class: 'lbl' }, 'Speed'), speed)),
        info, status,
        h('div', { class: 'btns' },
          Speech.available() ? h('button', { class: 'btn secondary', onclick: sample }, 'Listen to a sample') : null,
          h('button', { class: 'btn secondary', onclick: script }, 'Download the narration script'),
          canRecord ? makeBtn : null, canRecord ? stopBtn : null,
          h('button', { class: 'btn', onclick: () => { if (busy) { stopping = true; AndroidApp.audioStop(); } Speech.stop(); done(null); } }, 'Done'))];
    });
    if (canRecord) try { AndroidApp.audioStop(); } catch (e) { /* nothing running */ }
    Speech.stop();
  }

  // ---- AI help (the writer's own AI account; see ai.js) ----
  const AI_SYSTEM = 'You help a fiction writer with their own book. The book and its world belong to the writer: follow their facts, names and style, ' +
    'and never invent facts that contradict the notes you are given. Their story may contain violence or dark themes; treat it as fiction. ' +
    'When you talk to the writer, use plain, clear words.';
  function aiBusy(text) {
    const el = h('div', { class: 'ai-busy', role: 'status' }, icon('spark'), ' ' + (text || 'Thinking…'));
    document.body.append(el);
    return () => el.remove();
  }
  async function aiCall(text, opts, quiet) {
    const stop = quiet ? () => {} : aiBusy(text);
    try { return await FableAI.ask(Object.assign({ system: AI_SYSTEM }, opts)); } catch (e) { toast(e.message); return null; } finally { stop(); }
  }
  async function aiSettings() {
    const on = FableAI.ownKey(), free = FableAI.free();
    const v = await openDialog((done) => {
      const lv = h('select', { class: 'field', 'aria-label': 'Quality' }, ...Object.entries(FableAI.LEVELS).map(([k, l]) => h('option', { value: k }, l)));
      lv.value = FableAI.level();
      lv.onchange = () => FableAI.setLevel(lv.value);
      const key = h('input', { class: 'field', type: 'password', placeholder: 'Paste a key (sk-ant-… or sk-or-…)', autocomplete: 'off', 'aria-label': 'AI key' });
      return [h('h2', null, 'AI help'),
        free ? h('p', null, h('b', null, 'You are using the website\'s free AI. '), 'It costs nothing, needs you to be signed in to the website, and has a limit each day. Your words are sent to it only when you ask for help. It is a smaller AI: for the best writing, connect your own account below.') : null,
        h('p', null, on ? 'Connected to ' + FableAI.providerName() + '. It uses your own AI account, so you pay the AI company directly for what you use (usually a few cents a request). Your key stays on this device only.'
          : 'AI help uses your own AI account, so you pay the AI company directly for what you use (usually a few cents a request). Your key stays on this device only: it is never synced or put in backups. Your book is sent to the AI only when you ask for help.'),
        ...(free ? [] : [h('label', { class: 'lbl' }, 'Quality'), lv]),
        ...(on ? [] : [
          h('button', { class: 'btn wide', onclick: () => done('openrouter') }, icon('spark'), ' Connect with OpenRouter (sign in, nothing to copy)'),
          h('label', { class: 'lbl' }, 'Or paste a key from console.anthropic.com or openrouter.ai'), key]),
        h('div', { class: 'btns' },
          on ? h('button', { class: 'btn secondary', onclick: () => done('forget') }, 'Disconnect')
            : h('button', { class: 'btn secondary', onclick: () => done('paste:' + key.value) }, 'Save key'),
          h('button', { class: 'btn', onclick: () => done(null) }, 'Done'))].filter(Boolean);
    });
    if (v === 'openrouter') { try { await FableAI.connectOpenRouter(); } catch (e) { toast('OpenRouter sign-in can\'t start here. Paste a key instead.'); } }
    else if (v === 'forget') { FableAI.forget(); toast('AI help disconnected. The key was removed from this device.'); }
    else if (v && v.startsWith('paste:')) {
      const k = v.slice(6).trim();
      if (k.length < 20) { toast('That doesn\'t look like a whole key. Copy it again.'); return; }
      FableAI.setKey(/^sk-or-/.test(k) ? 'openrouter' : 'anthropic', k);
      toast('AI help is connected.');
    }
  }
  async function aiReady() { if (FableAI.connected()) return true; await aiSettings(); return FableAI.connected(); }
  const clip = (t, n) => (t.length > n ? t.slice(0, n) + '\n[…]' : t);

  // ---- Screenplay production (production.js has the logic) ----
  async function sceneNumbers(bookId) {
    const book = await DB.getBook(bookId), P = book.production || {};
    const parts = await DB.bookChapters(bookId), all = Production.scenes(parts), numbered = all.filter((x) => x.num).length;
    const act = await openDialog((done) => [h('h2', null, 'Scene numbers'),
      h('p', null, all.length + ' scenes, ' + numbered + ' numbered. ' + (P.locked ? 'Numbers are locked: scenes keep their numbers, and new ones get in-between numbers like 12A, the way a production does.' : 'Numbers are written into the script and shown in both margins of the pages.')),
      h('p', { class: 'sub' }, 'Lock the numbers once people start planning the shoot, so scene 12 stays scene 12.'),
      h('div', { class: 'btns' },
        numbered ? h('button', { class: 'btn secondary', onclick: () => done('remove') }, 'Take the numbers off') : null,
        h('button', { class: 'btn secondary', onclick: () => done('lock') }, P.locked ? 'Unlock' : 'Lock the numbers'),
        h('button', { class: 'btn', onclick: () => done('number') }, P.locked ? 'Number the new scenes' : numbered ? 'Renumber 1, 2, 3…' : 'Number the scenes'))]);
    if (!act) return false;
    if (act === 'lock') {
      if (!P.locked && numbered < all.length) await applyNumbers(parts, false);
      await DB.updateBook(bookId, { production: Object.assign({}, P, { locked: !P.locked }) });
      toast(P.locked ? 'Scene numbers unlocked.' : 'Scene numbers locked.');
      return true;
    }
    if (act === 'remove' && !(await confirmBox({ title: 'Take the scene numbers off?', message: 'The breakdown and schedule use them, so those will not match until you number the scenes again.', ok: 'Take them off' }))) return false;
    const n = await applyNumbers(parts, act === 'number' && P.locked, act === 'remove');
    if (act === 'remove') await DB.updateBook(bookId, { production: Object.assign({}, P, { locked: false }) });
    toast(act === 'remove' ? 'Scene numbers taken off.' : n ? plural(n, 'scene') + ' numbered.' : 'Every scene already has its number.');
    return true;
  }
  async function applyNumbers(parts, locked, remove) {
    const r = Production.numberScenes(parts, locked, remove);
    for (const id in r.bodies) { const c = parts.find((p) => p.id === id); await DB.addSnapshot(c, 'scene numbers'); await DB.updateChapter(id, { body: r.bodies[id] }); }
    return r.added;
  }
  async function revisions(bookId) {
    const book = await DB.getBook(bookId), P = book.production || {}, rev = P.rev;
    const next = rev ? Math.min(rev.n + 1, Production.COLORS.length - 1) : 1;
    const swatch = (n) => h('span', { class: 'rev-swatch', style: 'background:' + Production.COLORS[n][1] });
    let tint = P.tint !== false;
    const act = await openDialog((done) => [h('h2', null, 'Revisions'),
      rev ? h('p', null, swatch(rev.n), ' ', Production.COLORS[rev.n][0] + ' revision since ' + new Date(rev.date).toLocaleDateString() + '. Lines changed since then have a * in the right margin, and their pages say "' + Production.COLORS[rev.n][0].toUpperCase() + ' REVISION".')
        : h('p', null, 'Start a revision when the script goes out to others. From then on, every new or changed line gets a * in the margin, and changed pages are marked with the revision colour (White, then Blue, Pink, Yellow, Green, Goldenrod…), the way studios do it.'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: tint, onchange: (e) => { tint = e.target.checked; } }), ' Colour the changed pages in Page view and PDF'),
      h('p', null, P.lock ? 'The pages are locked: page 12 stays page 12, and added words go on 12A, 12B…' : 'Lock the pages when paper copies are out: page 12 then stays page 12, and added words go on 12A, 12B…'),
      h('div', { class: 'btns' },
        h('button', { class: 'btn secondary', onclick: () => done('lock') }, P.lock ? 'Unlock the pages' : 'Lock the pages'),
        rev && P.lock ? h('button', { class: 'btn secondary', onclick: () => done('changed') }, 'Print only the changed pages') : null,
        rev ? h('button', { class: 'btn secondary', onclick: () => done('stop') }, 'Stop marking changes') : null,
        h('button', { class: 'btn secondary', onclick: () => done('save') }, 'Close'),
        h('button', { class: 'btn', onclick: () => done('start') }, swatch(next), ' Start the ' + Production.COLORS[next][0] + ' revision'))]);
    if (!act) return false;
    if (act === 'lock') { await toggleLock(bookId); return true; }
    if (act === 'changed') { await exportPdf(bookId, { changed: true }); return false; }
    const np = Object.assign({}, P, { tint });
    if (act === 'start' && P.lock) np.lock = await pageLock(book); // the pages as they are now, A pages included
    if (act === 'start') {
      const base = {};
      for (const c of await DB.bookChapters(bookId)) base[c.id] = c.body || '';
      np.rev = { n: next, date: Date.now() }; np.base = base;
      toast(Production.COLORS[next][0] + ' revision started: changes from now on are marked.');
    } else if (act === 'stop') { np.rev = null; np.base = null; toast('Changes are no longer marked.'); }
    await DB.updateBook(bookId, { production: np });
    return true;
  }
  let prodTab = 'breakdown';
  async function showProduction(bookId, token) {
    const book = await DB.getBook(bookId);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/scripts') }); view.replaceChildren(h('div', { class: 'notice' }, 'This screenplay no longer exists.')); return; }
    setBar({ title: 'Production', back: () => goBack(bookHash(book.id)) });
    const parts = await DB.bookChapters(book.id);
    if (stale(token)) return;
    const P = Object.assign({ tags: {}, days: [], perDay: 5 }, book.production || {});
    const list = Production.scenes(parts), byNum = new Map(list.filter((x) => x.num).map((x) => [x.num, x]));
    const save = () => DB.updateBook(book.id, { production: Object.assign({}, book.production || {}, { tags: P.tags, days: P.days, perDay: P.perDay, cast: P.cast, crew: P.crew, info: P.info, budget: P.budget, start: P.start, off: P.off }), quiet: true });
    const E = Production.eighthsText;
    const open = (sc) => { jumpTo = { id: sc.chId, at: sc.at }; nav(writeHash(sc.chId)); };
    view.className = 'report-main prod-main';
    const C = { book, P, list, byNum, save, E, draw: () => draw() };
    const tabs = h('div', { class: 'prod-tabs', role: 'tablist' });
    const body = h('div', { class: 'prod-body' });
    const tab = (id, label) => h('button', { class: 'prod-tab' + (prodTab === id ? ' on' : ''), role: 'tab', 'aria-selected': String(prodTab === id), onclick: () => { prodTab = id; draw(); } }, label);
    const strip = (sc) => h('span', { class: 'prod-strip', style: 'background:' + Production.stripColor(sc) });
    function draw() {
      tabs.replaceChildren(tab('breakdown', 'Breakdown'), tab('schedule', 'Shooting schedule'), tab('cast', 'Cast'), tab('calls', 'Call sheets'), tab('budget', 'Budget'), tab('reports', 'Reports'));
      if (!list.length) { body.replaceChildren(h('p', { class: 'notice' }, 'This screenplay has no scene headings yet (INT. or EXT. lines).')); return; }
      if (!byNum.size) {
        body.replaceChildren(h('div', { class: 'notice' }, h('p', null, 'Production planning works from scene numbers, so scene 12 means the same scene to everyone.'),
          h('button', { class: 'btn', onclick: async () => { await applyNumbers(parts, false); route(); } }, 'Number the scenes')));
        return;
      }
      const missing = list.filter((x) => !x.num).length;
      const warn = missing ? h('p', { class: 'prod-warn' }, plural(missing, 'scene') + ' without a number (added since numbering). ', h('button', { class: 'btn secondary small', onclick: async () => { await applyNumbers(parts, !!P.locked); route(); } }, 'Number them')) : null;
      if (prodTab === 'breakdown') body.replaceChildren(warn || '', breakdown());
      else if (prodTab === 'schedule') body.replaceChildren(warn || '', schedule());
      else if (prodTab === 'cast') body.replaceChildren(warn || '', castTab(C));
      else if (prodTab === 'calls') body.replaceChildren(warn || '', callTab(C));
      else if (prodTab === 'budget') body.replaceChildren(budgetTab(C));
      else body.replaceChildren(reports());
    }
    function breakdown() {
      const tagged = (num) => (P.tags[num] = P.tags[num] || {});
      const total = list.reduce((n, x) => n + x.eighths, 0);
      return h('div', null, h('p', { class: 'rp-help' }, list.length + ' scenes, about ' + E(total) + ' pages. Write each thing once per scene, separated by commas. Words in CAPITALS in the action are offered below each scene.'),
        ...list.filter((x) => x.num).map((sc) => {
          const t = tagged(sc.num), inputs = {};
          let timer = 0;
          const field = ([k, label]) => h('label', { class: 'prod-field' }, h('span', null, label),
            (inputs[k] = h(k === 'notes' ? 'textarea' : 'input', { class: 'field', value: t[k] || '', 'aria-label': label + ' for scene ' + sc.num, oninput: (e) => { t[k] = e.target.value; clearTimeout(timer); timer = setTimeout(save, 500); } })));
          const used = new Set(Object.values(t).join(',').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean));
          const sugg = sc.caps.filter((w) => !used.has(w));
          return h('details', { class: 'prod-scene' },
            h('summary', null, strip(sc), h('b', { class: 'prod-num' }, sc.num), h('span', { class: 'prod-head' }, sc.heading), h('span', { class: 'prod-len' }, E(sc.eighths) + ' pg'),
              h('span', { class: 'prod-cast' }, sc.cast.length ? 'Cast: ' + sc.cast.join(', ') : 'No speaking cast')),
            h('div', { class: 'prod-grid' }, ...Production.CATS.map(field)),
            sugg.length ? h('div', { class: 'prod-sugg' }, h('span', null, 'Add as a prop: '), ...sugg.map((w) => h('button', { class: 'chip', onclick: (e) => {
              const v = inputs.props.value.trim(); inputs.props.value = (v ? v + ', ' : '') + w.toLowerCase(); t.props = inputs.props.value; e.target.remove(); save();
            } }, w.toLowerCase()))) : null,
            h('button', { class: 'btn secondary small', onclick: () => open(sc) }, 'Open this scene'));
        }));
    }
    function schedule() {
      const placed = new Set(P.days.flatMap((d) => d.scenes));
      P.days.forEach((d) => { d.scenes = d.scenes.filter((n) => byNum.has(n)); });
      const free = list.filter((x) => x.num && !placed.has(x.num)).map((x) => x.num);
      const move = (num, to) => { P.days.forEach((d) => { d.scenes = d.scenes.filter((n) => n !== num); }); if (to >= 0 && P.days[to]) P.days[to].scenes.push(num); save(); draw(); };
      const shift = (d, i, dir) => { const j = i + dir; if (j < 0 || j >= d.scenes.length) return; [d.scenes[i], d.scenes[j]] = [d.scenes[j], d.scenes[i]]; save(); draw(); };
      const row = (num, d, i, dayIdx) => {
        const sc = byNum.get(num);
        const sel = h('select', { class: 'field small', 'aria-label': 'Move scene ' + num, onchange: (e) => move(num, +e.target.value) },
          h('option', { value: '-1' }, 'Not scheduled'), ...P.days.map((x, k) => h('option', { value: String(k), selected: k === dayIdx }, 'Day ' + (k + 1))));
        return h('div', { class: 'prod-row', draggable: 'true', style: 'background:' + Production.stripColor(sc), 'data-num': num, ondragstart: (e) => e.dataTransfer.setData('text/plain', num) },
          h('b', { class: 'prod-num' }, num), h('span', { class: 'prod-ie' }, sc.ie), h('span', { class: 'prod-head' }, sc.place), h('span', { class: 'prod-time' }, sc.time),
          h('span', { class: 'prod-len' }, E(sc.eighths)), h('span', { class: 'prod-cast' }, sc.cast.join(', ')),
          d ? h('span', { class: 'prod-move' }, h('button', { class: 'icon-btn small', 'aria-label': 'Earlier', onclick: () => shift(d, i, -1) }, '↑'), h('button', { class: 'icon-btn small', 'aria-label': 'Later', onclick: () => shift(d, i, 1) }, '↓')) : null, sel);
      };
      const drop = (to) => ({ ondragover: (e) => e.preventDefault(), ondrop: (e) => { e.preventDefault(); const n = e.dataTransfer.getData('text/plain'); if (byNum.has(n)) move(n, to); } });
      return h('div', null,
        h('div', { class: 'prod-tools' },
          h('label', null, 'Pages a day ', h('input', { class: 'field small', type: 'number', min: '0.5', max: '20', step: '0.5', value: String(P.perDay), style: 'width:5em', onchange: (e) => { P.perDay = Math.max(0.5, +e.target.value || 5); save(); } })),
          h('button', { class: 'btn', onclick: async () => {
            if (P.days.length && !(await confirmBox({ title: 'Arrange the schedule again?', message: 'Scenes are grouped by place, then inside or outside, then day or night. Your current days are replaced.', ok: 'Arrange' }))) return;
            P.days = Production.autoSchedule(list, P.perDay); save(); draw();
          } }, 'Arrange by location'),
          h('button', { class: 'btn secondary', onclick: () => { P.days.push({ scenes: [], note: '' }); save(); draw(); } }, 'Add a shoot day'),
          P.days.length ? h('label', null, 'First day ', h('input', { class: 'field small', type: 'date', value: P.start || '', 'aria-label': 'First shoot day', onchange: (e) => { P.start = e.target.value; if (P.start) Production.fillDates(P.days, P.start, P.off || [0, 6]); save(); draw(); } })) : null,
          P.days.length ? h('label', null, 'Days off ', h('select', { class: 'field small', 'aria-label': 'Days off', onchange: (e) => { P.off = e.target.value ? e.target.value.split(',').map(Number) : []; if (P.start) Production.fillDates(P.days, P.start, P.off); save(); draw(); } }, ...[['0,6', 'Saturday and Sunday'], ['0', 'Sunday'], ['', 'None']].map(([v, t]) => h('option', { value: v, selected: v === (P.off || [0, 6]).join(',') }, t)))) : null),
        h('p', { class: 'rp-help' }, 'Strip colours: white inside by day, yellow outside by day, blue inside at night, green outside at night. Drag a strip onto a day, or use its list.'),
        ...P.days.map((d, k) => {
          const pages = d.scenes.reduce((n, x) => n + byNum.get(x).eighths, 0), cast = [...new Set(d.scenes.flatMap((x) => byNum.get(x).cast))];
          return h('section', Object.assign({ class: 'prod-day' }, drop(k)),
            h('div', { class: 'prod-dayhead' }, h('b', null, 'Day ' + (k + 1) + (d.date ? ' · ' + dayDate(d) : '')), h('span', null, E(pages) + ' pages · ' + plural(d.scenes.length, 'scene')), h('span', { class: 'prod-cast' }, cast.length ? 'Cast: ' + cast.join(', ') : ''),
              h('input', { class: 'field small', placeholder: 'Note', value: d.note || '', 'aria-label': 'Note for day ' + (k + 1), onchange: (e) => { d.note = e.target.value; save(); } }),
              h('button', { class: 'icon-btn small', 'aria-label': 'Remove day ' + (k + 1), title: 'Remove this day (its scenes go back to Not scheduled)', onclick: () => { P.days.splice(k, 1); save(); draw(); } }, '✕')),
            ...d.scenes.map((n, i) => row(n, d, i, k)));
        }),
        h('section', Object.assign({ class: 'prod-day prod-free' }, drop(-1)), h('div', { class: 'prod-dayhead' }, h('b', null, 'Not scheduled'), h('span', null, plural(free.length, 'scene'))), ...free.map((n) => row(n, null, 0, -1))));
    }
    function reports() {
      const name = safeName(book.title);
      const cats = Production.CATS;
      const sceneRows = () => [['Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Cast'], ...list.filter((x) => x.num).map((x) => [x.num, x.ie, x.place, x.time, E(x.eighths), x.cast.join(', ')])];
      const breakRows = () => [['Scene', 'Heading', 'Pages', 'Cast', ...cats.map((c) => c[1])], ...list.filter((x) => x.num).map((x) => [x.num, x.heading, E(x.eighths), x.cast.join(', '), ...cats.map((c) => ((P.tags[x.num] || {})[c[0]] || ''))])];
      const schedRows = () => { const r = [['Day', 'Note', 'Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Cast']]; P.days.forEach((d, k) => d.scenes.forEach((n) => { const x = byNum.get(n); if (x) r.push([k + 1, d.note || '', n, x.ie, x.place, x.time, E(x.eighths), x.cast.join(', ')]); })); return r; };
      const castRows = () => {
        const cast = [...new Set(list.flatMap((x) => x.cast))];
        return [['Cast', ...P.days.map((d, k) => 'Day ' + (k + 1)), 'Days'], ...cast.map((c) => { const on = P.days.map((d) => d.scenes.some((n) => (byNum.get(n) || { cast: [] }).cast.includes(c)) ? 'W' : ''); return [c, ...on, on.filter(Boolean).length]; })];
      };
      const thingRows = () => {
        const m = new Map();
        list.forEach((x) => cats.forEach(([k, label]) => { if (k === 'notes') return; String((P.tags[x.num] || {})[k] || '').split(',').map((v) => v.trim()).filter(Boolean).forEach((v) => { const key = label + '|' + v.toLowerCase(); const e = m.get(key) || { label, v, scenes: [] }; e.scenes.push(x.num); m.set(key, e); }); }));
        return [['Kind', 'Item', 'Scenes'], ...[...m.values()].sort((a, b) => a.label.localeCompare(b.label) || a.v.localeCompare(b.v)).map((e) => [e.label, e.v, e.scenes.join(' ')])];
      };
      const dl = (label, sub, file, rows) => h('button', { class: 'prod-report', onclick: () => download(name + ' - ' + file + '.csv', Production.csv(rows()), 'text/csv') }, h('b', null, label), h('span', null, sub));
      return h('div', null, h('p', { class: 'rp-help' }, 'Each list downloads as a spreadsheet file (.csv) that opens in Excel, Google Sheets or Numbers.'),
        h('div', { class: 'prod-reports' },
          dl('Scene list', 'Every scene with its place, time of day, length and cast', 'scene list', sceneRows),
          dl('Breakdown sheets', 'Every scene with everything tagged in it', 'breakdown', breakRows),
          dl('Shooting schedule', 'Shoot days in order, with notes', 'shooting schedule', schedRows),
          dl('Cast by day', 'Which actors work which days (W = working)', 'cast by day', castRows),
          P.days.length ? dl('Day out of days', 'When each actor starts, works, holds and finishes', 'day out of days', () => { const names = prodCastNames(C); return doodRows(C, names, Production.dayOutOfDays(P.days, byNum, names)); }) : null,
          dl('Props and other things', 'Each prop, costume, vehicle… and the scenes that need it', 'things to get', thingRows)),
        h('button', { class: 'btn', onclick: () => printSchedule() }, 'Print or save the shooting schedule as PDF'));
    }
    function printSchedule() {
      const old = document.getElementById('print-root'); if (old) old.remove();
      const oldStyle = document.getElementById('print-page'); if (oldStyle) oldStyle.remove();
      document.head.append(h('style', { id: 'print-page' }, '@page { size: 11in 8.5in; margin: 0.5in; }'));
      const root = h('div', { id: 'print-root', class: 'prod-print' }, h('h1', null, book.title + ' – Shooting schedule'),
        ...P.days.map((d, k) => h('table', null, h('caption', null, 'Day ' + (k + 1) + (d.note ? ' – ' + d.note : '') + ' – ' + E(d.scenes.reduce((n, x) => n + (byNum.get(x) || { eighths: 0 }).eighths, 0)) + ' pages'),
          h('tr', null, ...['Scene', 'Int/Ext', 'Place', 'Time', 'Pages', 'Cast'].map((x) => h('th', null, x))),
          ...d.scenes.filter((n) => byNum.has(n)).map((n) => { const x = byNum.get(n); return h('tr', { style: 'background:' + Production.stripColor(x) }, ...[n, x.ie, x.place, x.time, E(x.eighths), x.cast.join(', ')].map((v) => h('td', null, v))); }))));
      document.body.append(root);
      const after = () => { root.remove(); const st = document.getElementById('print-page'); if (st) st.remove(); window.removeEventListener('afterprint', after); };
      window.addEventListener('afterprint', after);
      if (self.AndroidApp && AndroidApp.printPdf) AndroidApp.printPdf(safeName(book.title) + ' schedule', 11, 8.5);
      else if (self.WriterDesktop && WriterDesktop.printPdf) WriterDesktop.printPdf(safeName(book.title) + ' schedule');
      else window.print();
    }
    view.replaceChildren(h('div', { class: 'rp-head' }, h('h1', null, book.title), h('p', { class: 'rp-help' }, 'Breakdown, shooting schedule and production lists, worked out from the scene headings and the script.')), tabs, body);
    draw();
  }

  // ---- Sharing: a reading link on the website (window.FABLE_SHARE is set only where a server can keep it) ----
  async function shareCall(method, path, body) {
    const S = window.FABLE_SHARE;
    try {
      const r = await fetch(S.api + path, { method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      return Object.assign({ ok: r.ok, status: r.status }, j);
    } catch (e) { return { ok: false, error: 'No internet connection. Try again when you are online.' }; }
  }
  async function shareBook(bookId) {
    const S = window.FABLE_SHARE, book = await DB.getBook(bookId);
    const list = await shareCall('GET', '');
    if (list.status === 401) { toast('Sign in to the website first to share a book.'); if (S.signin) location.href = S.signin; return; }
    if (!list.ok) { toast(list.error || 'Sharing is not available right now.'); return; }
    let mine = (list.items || []).find((x) => x.book === book.id) || null;
    const pack = async () => {
      const chapters = await DB.bookChapters(book.id), d = Fmt.details(book);
      return { book: book.id, title: book.title || 'Untitled', author: d.author || (await DB.getSetting('authorName')) || '',
        chapters: chapters.map((c) => c.part ? { part: true, title: c.title || '' } : { title: c.title || '', text: c.body || '' }) };
    };
    await openDialog((done) => {
      const box = h('div');
      const linkOf = (x) => new URL(S.reader + '#' + x.id, location.href).href;
      const paint = () => {
        if (!mine) {
          box.replaceChildren(h('p', null, 'Make a private link to "' + (book.title || 'Untitled') + '". Anyone with the link can read the book. It is not listed anywhere or shown to search engines.'),
            h('p', { class: 'sub' }, 'Words only: pictures and notes from your vault are not included. Later changes are not shared until you tap Update.'),
            h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn', onclick: make }, 'Make the link')));
        } else {
          const url = linkOf(mine);
          box.replaceChildren(h('p', null, 'Anyone with this link can read the book:'),
            h('input', { class: 'field share-link', readonly: '', value: url, onfocus: (e) => e.target.select() }),
            h('p', { class: 'sub' }, 'Shared ' + new Date(mine.updated).toLocaleString() + ' · read ' + (mine.views || 0) + (mine.views === 1 ? ' time' : ' times')),
            h('div', { class: 'btns' },
              h('button', { class: 'btn secondary', onclick: stop }, 'Stop sharing'),
              h('button', { class: 'btn secondary', onclick: make }, 'Update with my latest changes'),
              h('button', { class: 'btn secondary', onclick: () => window.open(url, '_blank') }, 'Open'),
              h('button', { class: 'btn', onclick: () => copyText(url) }, 'Copy link')));
        }
      };
      const make = async () => {
        toast('Sharing…');
        const r = await shareCall('POST', '', await pack());
        hideToast();
        if (!r.ok) { toast(r.error || 'Could not share the book.'); return; }
        mine = r.share; paint(); toast('Your reading link is ready.');
      };
      const stop = async () => {
        if (!confirm('Stop sharing? The link will stop working for everyone.')) return;
        const r = await shareCall('DELETE', '/' + encodeURIComponent(mine.id));
        if (!r.ok) { toast(r.error || 'Could not stop sharing.'); return; }
        mine = null; paint(); toast('Sharing stopped.');
      };
      paint();
      return [h('h2', null, 'Share a reading link'), box];
    });
  }

  // ---- Revision report: the whole book's numbers for revising (see report.js) ----
  async function showReport(bookId, token) {
    const book = await DB.getBook(bookId);
    if (stale(token)) return;
    if (!book) { setBar({ title: 'Not found', back: () => goBack('#/') }); view.replaceChildren(h('div', { class: 'notice' }, 'This book no longer exists.')); return; }
    setBar({ title: 'Revision report', back: () => goBack(bookHash(book.id)) });
    view.replaceChildren(h('div', { class: 'notice' }, 'Reading the whole book…'));
    const chapters = (await DB.bookChapters(book.id)).filter((c) => !c.part);
    if (stale(token)) return;
    const R = Report.analyze(chapters);
    const pct = (x) => Math.round(x * 100) + '%';
    const one = (x) => (Math.round(x * 10) / 10).toString();
    const open = (id, at) => { jumpTo = { id, at: at || 0 }; nav(writeHash(id)); };
    const level = (g) => (g < 6 ? 'very easy' : g < 9 ? 'easy, like most popular novels' : g < 12 ? 'medium' : g < 15 ? 'harder' : 'hard');
    const stat = (label, value, note) => h('div', { class: 'rp-stat' }, h('div', { class: 'rp-v' }, value), h('div', { class: 'rp-l' }, label), note ? h('div', { class: 'rp-n' }, note) : null);
    const bar = (frac, cls) => h('span', { class: 'rp-bar ' + (cls || '') }, h('span', { style: 'width:' + Math.max(2, Math.min(100, Math.round(frac * 100))) + '%' }));
    const section = (title, help, ...kids) => h('section', { class: 'rp-sec' }, ...[h('h2', null, title), help ? h('p', { class: 'rp-help' }, help) : null, ...kids].filter(Boolean));
    const kinds = Revise.KINDS;
    const people = forBook(await DB.listNoteMeta(), book).filter((m) => !m.deleted && m.type === 'character');
    if (stale(token)) return;
    const V = Report.voices(chapters, people); V.all = Report.lines(chapters, people);
    const readLines = async (p) => {
      const l = await openDialog((done) => [h('h2', null, p.name), h('p', { class: 'sub' }, plural(p.all.length, 'line') + (p.all.length > 400 ? '. The first 400:' : '. Tap one to open it in the chapter.')),
        h('div', { class: 'ai-findings' }, ...p.all.slice(0, 400).map((x) => h('button', { type: 'button', class: 'ai-finding', onclick: () => done(x) }, '“' + x.text + '”'))),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Close'))]);
      if (l) open(l.id, l.s);
    };
    const maxAvg = Math.max(25, ...R.chapters.map((c) => c.avg));
    const maxHist = Math.max(1, ...R.hist);
    const histLabels = ['1–5', '6–10', '11–15', '16–20', '21–25', '26–30', '31–35', '36–40', '41+'];
    view.className = 'report-main';
    view.replaceChildren(
      h('div', { class: 'rp-head' }, h('h1', null, book.title), h('p', { class: 'rp-help' }, 'Everything here is worked out on this device. Numbers are a guide, not rules: your book, your call.')),
      h('div', { class: 'rp-stats' },
        stat('words', fmt(R.words)), stat('chapters', String(R.chapters.length)), stat('sentences', fmt(R.sentences)),
        stat('words per sentence', one(R.avg), R.avg > 20 ? 'on the long side' : R.avg < 10 ? 'short and quick' : 'a comfortable mix'),
        stat('reading level (grade)', one(Math.max(0, R.grade)), level(R.grade)),
        stat('dialogue', pct(R.dialogue), 'of the words are inside quotes')),
      section('Chapter by chapter', 'Tap a chapter to open it. Bars help you spot a chapter that is much slower, wordier or quieter than the rest.',
        h('div', { class: 'rp-table-wrap' }, h('table', { class: 'rp-table' },
          h('thead', null, h('tr', null, h('th', null, 'Chapter'), h('th', null, 'Words'), h('th', null, 'Words per sentence'), h('th', null, 'Dialogue'), h('th', null, 'Grade'),
            ...Object.keys(kinds).map((k) => h('th', { title: kinds[k].tip }, kinds[k].label)))),
          h('tbody', null, ...R.chapters.map((c, i) => h('tr', { class: 'rp-row', tabindex: '0', onclick: () => open(c.id), onkeydown: (e) => { if (e.key === 'Enter') open(c.id); } },
            h('td', { class: 'rp-name' }, (i + 1) + '. ' + (c.title || 'Chapter ' + (i + 1))),
            h('td', null, fmt(c.words)),
            h('td', null, bar(c.avg / maxAvg), ' ', one(c.avg)),
            h('td', null, bar(c.dialogue, 'dlg'), ' ', pct(c.dialogue)),
            h('td', null, one(Math.max(0, c.grade))),
            ...Object.keys(kinds).map((k) => h('td', { class: c.counts[k] && c.words && c.counts[k] * 1000 / c.words > 8 ? 'rp-hot' : '' }, String(c.counts[k] || 0))))))))),
      section('Who says what', 'How each character talks. Worked out from "Mara said", the action beside a line, and people taking turns, so a few lines can land on the wrong person. Tap a name to read only their lines, out loud if you can: do they sound like themselves?',
        V.people.length ? h('div', { class: 'rp-table-wrap' }, h('table', { class: 'rp-table voices' },
          h('thead', null, h('tr', null, ...['Character', 'Lines', 'Words', 'Words per sentence', 'Asks', 'Exclaims', 'Short forms (don’t, I’m)', 'Words they lean on'].map((x) => h('th', null, x)))),
          h('tbody', null, ...V.people.slice(0, 40).map((p) => h('tr', { class: 'rp-row', tabindex: '0', onclick: () => readLines(p), onkeydown: (e) => { if (e.key === 'Enter') readLines(p); } },
            h('td', { class: 'rp-name' }, p.name), h('td', null, fmt(p.lines)), h('td', null, fmt(p.words)), h('td', null, one(p.per)), h('td', null, pct(p.asks)), h('td', null, pct(p.shouts)), h('td', null, pct(p.short)), h('td', { class: 'voice-own' }, p.own.join(', ') || '—')))))) : h('p', null, 'No dialogue found yet.'),
        ...V.alike.map(([a, b]) => h('p', { class: 'voice-alike' }, h('b', null, a + ' and ' + b + ' talk a lot alike. '), 'Same sentence length, questions and short forms. If that isn’t on purpose, give one of them a habit of their own.')),
        V.unsure ? h('p', { class: 'rp-help' }, plural(V.unsure, 'line') + ' of ' + fmt(V.total) + ' couldn’t be matched to anyone. A reader may wonder who is talking there too.') : null,
        V.unsure ? h('button', { class: 'text-btn', onclick: () => readLines({ name: 'Nobody named', all: V.all.filter((l) => !l.who) }) }, 'Show those lines') : null),
      section('Sentence lengths', 'A mix of short and long sentences keeps the reader moving. A tall bar on one side means many sentences are about the same length.',
        h('div', { class: 'rp-hist' }, ...R.hist.map((n, i) => h('div', { class: 'rp-col' }, h('div', { class: 'rp-colbar', style: 'height:' + Math.round(n / maxHist * 100) + '%' }), h('div', { class: 'rp-coln' }, String(n)), h('div', { class: 'rp-coll' }, histLabels[i] + ' words'))))),
      section('How sentences start', 'If many sentences start with the same word ("He", "She", "The"), try starting some differently.',
        h('div', { class: 'rp-list' }, ...R.starts.map((x) => h('div', { class: 'rp-li' }, h('b', null, x.word[0].toUpperCase() + x.word.slice(1)), ' ', bar(x.share * 4), ' ' + pct(x.share) + ' of sentences', x.share > 0.15 ? h('span', { class: 'rp-warn' }, ' — a lot') : null)))),
      section('Most-used words', 'Your most frequent words, leaving out small ones like "the" and "said". Character names belong here; other words near the top may be leaning too hard.',
        h('div', { class: 'rp-cloud' }, ...R.top.map(([w, n]) => h('span', { class: 'rp-word' }, w, h('small', null, ' ' + n))))),
      section('Repeated phrases', 'The same three words used again and again. Tap one to see the first time it appears.',
        R.phrases.length ? h('div', { class: 'rp-list' }, ...R.phrases.map((p) => h('button', { class: 'rp-li rp-go', onclick: () => open(p.at.id, p.at.s) }, h('b', null, '"' + p.text + '"'), ' × ' + p.n, h('span', { class: 'rp-where' }, ' first in ' + (p.at.title || 'a chapter')))))
          : h('p', null, 'No phrase comes up three times or more. Nice.')),
      section('Clichés', 'Well-worn phrases readers have seen many times. Tap one to open it in your chapter.',
        R.cliches.length ? h('div', { class: 'rp-list' }, ...R.cliches.slice(0, 60).map((x) => h('button', { class: 'rp-li rp-go', onclick: () => open(x.id, x.s) }, h('b', null, '"' + x.text + '"'), h('span', { class: 'rp-where' }, ' in ' + (x.title || 'a chapter')))))
          : h('p', null, 'No common clichés found.')),
      section('Longest sentences', 'Long sentences are fine on purpose. Tap one to look at it again.',
        h('div', { class: 'rp-list' }, ...R.longest.map((x) => h('button', { class: 'rp-li rp-go rp-long', onclick: () => open(x.id, x.s) }, h('b', null, x.words + ' words'), h('span', { class: 'rp-where' }, ' in ' + (x.title || 'a chapter')), h('span', { class: 'rp-quote' }, x.text.length > 220 ? x.text.slice(0, 220) + '…' : x.text))))),
      section('All the checks', 'Totals for the whole book. Open a chapter and turn on Revise mode to see each one underlined.',
        h('div', { class: 'rp-list' }, ...Object.keys(kinds).map((k) => h('div', { class: 'rp-li' }, h('b', null, kinds[k].label + ': ' + (R.checks[k] || 0)), h('span', { class: 'rp-where' }, ' ' + kinds[k].tip)))))
    );
  }

