  // ---- Search (#/search) ----
  const searchState = { q: '', scope: null }; // scope: a book id, or null for everything

  async function showSearch(token) {
    const books = await DB.listBooks();
    if (stale(token)) return;
    const bookById = new Map(books.map((b) => [b.id, b]));
    if (searchState.scope && !bookById.has(searchState.scope)) searchState.scope = null;

    setBar({ title: 'Search', back: () => goBack('#/') });
    const input = h('input', { type: 'search', placeholder: 'A word, a name, or part of a sentence', value: searchState.q, enterkeyhint: 'search', 'aria-label': 'Search' });
    const chipDefs = [[null, 'All books']];
    if (searchState.scope) chipDefs.push([searchState.scope, bookById.get(searchState.scope).title]);
    const chips = chipDefs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(searchState.scope === k),
      onclick: () => { searchState.scope = k; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(chipDefs[i][0] === k))); run(); },
    }, label));
    const results = h('div', { class: 'results' });

    view.replaceChildren(
      h('div', { class: 'tools' }, h('label', { class: 'search' }, icon('search'), input),
        chipDefs.length > 1 ? h('div', { class: 'chips' }, ...chips) : null),
      results);
    input.focus();

    let seq = 0;
    async function run() {
      const my = ++seq;
      const q = searchState.q.trim();
      if (q.length < 2) {
        results.replaceChildren(h('div', { class: 'empty small' }, h('p', null, 'Type at least 2 letters. Search looks through every chapter, book title and vault entry.')));
        return;
      }
      const low = q.toLowerCase();
      const entryHits = [], chapterHits = [];
      let total = 0;
      await DB.eachNote((n) => {
        const hay = (n.title + '\n' + n.aliases.join('\n') + '\n' + n.body).toLowerCase();
        if (hay.includes(low)) entryHits.push(n);
      });
      const bookHits = books.filter((b) => b.title.toLowerCase().includes(low) && (!searchState.scope || b.id === searchState.scope));
      // Chapters are read one at a time; only small snippets are kept.
      await DB.eachChapter(searchState.scope, (c) => {
        const text = c.body, l = text.toLowerCase();
        const snippets = [];
        let at = l.indexOf(low), nth = 0;
        while (at >= 0) {
          if (total < MAX_HITS) {
            const s = Math.max(0, at - 50), e = Math.min(text.length, at + low.length + 70);
            snippets.push({ nth, pre: (s > 0 ? '…' : '') + text.slice(s, at), match: text.slice(at, at + low.length), post: text.slice(at + low.length, e) + (e < text.length ? '…' : '') });
            total++;
          }
          nth++;
          at = l.indexOf(low, at + low.length);
        }
        const titleHit = (c.title || '').toLowerCase().includes(low);
        if (snippets.length || titleHit) chapterHits.push({ c, snippets, count: nth });
      });
      if (my !== seq || stale(token)) return;

      chapterHits.sort((a, b) => (a.c.book_id === b.c.book_id ? a.c.order - b.c.order : (bookById.get(a.c.book_id).title).localeCompare(bookById.get(b.c.book_id).title)));
      const chapterCount = chapterHits.reduce((n, x) => n + x.count, 0);
      const out = [];
      if (!entryHits.length && !bookHits.length && !chapterHits.length) {
        out.push(h('div', { class: 'empty small' }, h('h2', null, 'Nothing found'), h('p', null, 'Check the spelling, or try fewer words.')));
      }
      if (chapterHits.length) {
        out.push(h('div', { class: 'section-head' }, h('span', null, 'In your chapters · ' + plural(chapterCount, 'match', 'matches'))));
        for (const { c, snippets, count } of chapterHits) {
          const b = bookById.get(c.book_id);
          const open = (nth) => { pendingFind = { text: q, nth }; nav(writeHash(c.id)); };
          out.push(h('div', { class: 'hit-group' },
            h('button', { class: 'hit-head', onclick: () => open(0) },
              h('b', null, c.title || 'Untitled chapter'), h('span', { class: 'sub' }, ' · ' + b.title + (count ? ' · ' + plural(count, 'match', 'matches') : ''))),
            ...snippets.map((sn) => h('button', { class: 'snippet', onclick: () => open(sn.nth) },
              sn.pre, h('mark', null, sn.match), sn.post))));
        }
        if (total >= MAX_HITS) out.push(h('p', { class: 'sub pad' }, 'Showing the first ' + MAX_HITS + ' matches. Type more words to narrow it down.'));
      }
      if (entryHits.length) {
        out.push(h('div', { class: 'section-head' }, h('span', null, 'In your vault')));
        out.push(h('div', { class: 'list' }, ...entryHits.map((n) => entryRow(n))));
      }
      if (bookHits.length) {
        out.push(h('div', { class: 'section-head' }, h('span', null, 'Books')));
        out.push(h('div', { class: 'list' }, ...bookHits.map((b) => h('a', { class: 'row', href: bookHash(b.id), onclick: (e) => { e.preventDefault(); nav(bookHash(b.id)); } },
          h('div', { class: 'text' }, h('div', { class: 't' }, b.title), h('div', { class: 'p' }, plural(b.chapters, 'chapter')))))));
      }
      results.replaceChildren(...out);
    }
    input.addEventListener('input', debounce(() => { searchState.q = input.value; run(); }, 250));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { input.blur(); } });
    await run();
  }

  // ---- Vault list (a full screen on phones, the right-hand panel on computers) ----
  const vaultUi = { filter: 'all', q: '' };
  function entryRow(m, open) {
    const href = '#/entry/' + encodeURIComponent(m.id);
    return h('a', { class: 'row', href, onclick: (e) => { e.preventDefault(); open ? open(m.id) : nav(href); } },
      h('span', { class: 'type-ic' }, icon(typeOf(m.type).icon)),
      h('div', { class: 'text' },
        h('div', { class: 't' }, m.title, h('span', { class: 'typetag' }, typeOf(m.type).label), m.world ? h('span', { class: 'typetag world-tag' }, m.world) : null),
        h('div', { class: 'p' }, (m.preview != null ? m.preview : String(m.body || '').replace(/\s+/g, ' ').slice(0, 140)) || (m.aliases.length ? 'Also called ' + m.aliases.join(', ') : 'No details yet'))));
  }

  // Builds the searchable, filterable entry list into `root`. open(id) opens an entry.
  async function vaultList(root, { open, panel, book }) {
    const all = await DB.listNoteMeta();
    const metas = book ? forBook(all, book) : all;
    // Worlds: separate vaults for separate stories (chips only on the full vault page).
    const worlds = book ? [] : await worldNames();
    if (vaultUi.world == null || (vaultUi.world !== '*' && vaultUi.world !== '' && !worlds.includes(vaultUi.world))) vaultUi.world = '*';
    const wdefs = [['*', 'All worlds'], ['', 'Shared']].concat(worlds.map((w) => [w, w]));
    const wchips = worlds.length ? wdefs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(vaultUi.world === k), title: k === '' ? 'Entries every book can use' : k === '*' ? 'Every entry' : 'Entries in ' + k,
      onclick: () => { vaultUi.world = k; wchips.forEach((c, i) => c.setAttribute('aria-pressed', String(wdefs[i][0] === k))); render(); },
    }, k && k !== '*' ? h('span', null, icon('map'), ' ', label) : label)) : [];
    const input = h('input', { type: 'search', placeholder: 'Find an entry', value: vaultUi.q, enterkeyhint: 'search', 'aria-label': 'Find an entry' });
    const defs = [['all', 'All']].concat(Object.keys(TYPES).map((k) => [k, TYPES[k].plural]));
    const chips = defs.map(([k, label]) => h('button', {
      class: 'chip', 'aria-pressed': String(vaultUi.filter === k),
      onclick: () => { vaultUi.filter = k; chips.forEach((c, i) => c.setAttribute('aria-pressed', String(defs[i][0] === k))); render(); },
    }, label));
    const listEl = h('div');
    const newBtn = panel ? h('button', { class: 'btn secondary panel-new', onclick: newEntry }, icon('plus'), 'New entry')
      : h('button', { class: 'btn fab', onclick: newEntry }, icon('plus'), 'New entry');
    root.replaceChildren(...[
      h('div', { class: 'tools' }, h('label', { class: 'search' }, icon('search'), input), h('div', { class: 'chips' }, ...chips),
        wchips.length ? h('div', { class: 'chips world-chips', 'aria-label': 'Worlds' }, ...wchips) : null),
      panel ? newBtn : null, listEl, panel ? null : newBtn].filter(Boolean));

    function render() {
      const q = vaultUi.q.trim().toLowerCase();
      const wsel = book ? '*' : vaultUi.world;
      const rows = metas.filter((m) => (vaultUi.filter === 'all' || (m.type || 'note') === vaultUi.filter) &&
        (wsel === '*' || (m.world || '') === wsel) &&
        (!q || m.title.toLowerCase().includes(q) || m.aliases.some((a) => a.toLowerCase().includes(q)) || m.preview.toLowerCase().includes(q)));
      if (!metas.length) {
        listEl.replaceChildren(h('div', { class: 'empty small' }, icon('vault'), h('h2', null, 'Your vault is empty'),
          h('p', null, 'Put the cursor on a name and use Create link. It becomes an entry here, and every mention of it links back.')));
      } else if (!rows.length) {
        listEl.replaceChildren(h('div', { class: 'empty small' }, h('h2', null, 'No matching entries')));
      } else {
        listEl.replaceChildren(h('div', { class: 'list' }, ...rows.map((m) => entryRow(m, open))));
      }
    }
    async function newEntry() {
      const name = await askText({ title: 'New entry', placeholder: 'Name', ok: 'Next' });
      if (!name) return;
      const type = await pickType(name);
      if (!type) return;
      const n = await DB.createNote({ title: name, type, body: TYPES[type].template, world: book ? worldOf(book) : (vaultUi.world !== '*' ? vaultUi.world : '') });
      focusEntry = n.id;
      open ? open(n.id) : nav('#/entry/' + encodeURIComponent(n.id));
    }
    input.addEventListener('input', debounce(() => { vaultUi.q = input.value; render(); }, 150));
    render();
  }

  // ---- Book details and front matter: author, copyright, dedication, cover… ----
  async function bookDetails(bookId, script) {
    const book = await DB.getBook(bookId);
    const d = Fmt.details(book);
    const saved = await DB.getSetting('authorName');
    let cover = d.cover || '';
    const article = isArticle(book);
    const worldList = article ? [] : await worldNames();
    const res = await openDialog((done) => {
      const f = (name, label, value, ph, rows) => [h('label', { class: 'lbl' }, label), rows
        ? Object.assign(h('textarea', { class: 'field', name, rows, placeholder: ph || '' }), { value: value || '' })
        : h('input', { class: 'field', name, value: value || '', placeholder: ph || '' })];
      const coverBox = h('div', { class: 'cover-box' });
      const drawCover = () => coverBox.replaceChildren(cover ? h('img', { class: 'cover-img', src: cover, alt: 'Cover' }) : h('span', { class: 'sub' }, 'No cover yet.'),
        h('div', { class: 'pic-btns' }, h('button', { type: 'button', class: 'text-btn', onclick: pickCover }, cover ? 'Change cover' : 'Add a cover picture'),
          cover ? h('button', { type: 'button', class: 'text-btn', onclick: () => { cover = ''; drawCover(); } }, 'Remove') : null));
      async function pickCover() {
        const file = await pickFile('image/*');
        if (!file) return;
        try { cover = await resizeImage(file, 2560); drawCover(); } catch (e) { toast(e.message); }
      }
      drawCover();
      const form = h('form', { class: 'details-form', onsubmit: (e) => { e.preventDefault(); const x = Object.fromEntries(new FormData(form)); x.cover = cover; done(x); } },
        h('div', { class: 'dlg-head' },
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Back', onclick: () => done(null) }, backIcon()),
          h('h2', null, script ? 'Title page' : article ? 'Article details' : 'Book details')),
        ...(article ? [
          h('p', { class: 'sub' }, 'These go on the first page of the copy you send to editors. Leave anything blank to skip it.'),
          ...f('author', 'Byline (your name or pen name)', d.author || saved, 'Your name'),
          ...f('subtitle', 'Subhead (a short line under the headline; optional)', d.subtitle, 'e.g. What I learned walking the Camino'),
          ...f('contact', 'Your contact details (top left of the first page)', d.contact, 'Name\nStreet address\nCity, State ZIP\nemail@example.com · phone', 4),
          ...f('rights', 'Rights offered (optional, under the word count)', d.rights, 'e.g. First North American Serial Rights'),
          h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn' }, 'Save'))] : [
        h('p', { class: 'sub' }, script ? 'The title page says "Written by" your name, with your contact details in the corner, the way producers expect.' : 'These make the title page, copyright page, dedication and back pages in Page view, PDF, Word and ebook exports. Leave anything blank to skip it.'),
        ...(script ? [] : f('subtitle', 'Subtitle (a line under the title; most books leave this blank)', d.subtitle, 'e.g. A Novel')),
        ...f('author', script ? 'Written by' : 'Author name (or pen name)', d.author || saved, 'Your name'),
        // World and series: which vault this story uses, and where it sits in a series.
        h('label', { class: 'lbl', for: 'bd-world' }, 'World (its own vault of characters and places)'),
        h('input', { class: 'field', name: 'world', id: 'bd-world', value: book.world || '', list: 'bd-worlds', autocomplete: 'off', placeholder: 'None: links to every vault entry' }),
        h('datalist', { id: 'bd-worlds' }, ...worldList.map((w) => h('option', { value: w }))),
        h('p', { class: 'sub' }, 'Give books set in the same world the same name. They then link only to that world\'s entries and Shared ones, so a name in one story never lights up in another.'),
        ...(script ? [] : [
          h('label', { class: 'lbl', for: 'bd-series' }, 'Series (optional)'),
          h('div', { class: 'row-2' },
            h('input', { class: 'field', name: 'seriesName', id: 'bd-series', value: (book.series && book.series.name) || '', placeholder: 'Series name', autocomplete: 'off' }),
            h('input', { class: 'field', name: 'seriesNum', type: 'number', min: '1', max: '999', value: (book.series && book.series.num) || '', placeholder: 'Book #', 'aria-label': 'Book number in the series' }))]),
        ...(script ? f('contact', 'Contact details (bottom of the title page)', d.contact, 'Name\nemail@example.com · phone\nAgent or manager', 4) : []),
        ...(script ? [] : [
        ...f('copyright', 'Copyright line', d.copyright, 'Copyright © ' + new Date().getFullYear() + ' Your Name. All rights reserved.', 2),
        ...f('isbn', 'ISBN (if you have one)', d.isbn),
        ...f('dedication', 'Dedication', d.dedication, 'For…', 2),
        ...f('ack', 'Acknowledgments (at the back)', d.ack, '', 3),
        ...f('about', 'About the author (at the back)', d.about, '', 3),
        ...f('contact', 'Your contact details (for the manuscript you send to agents)', d.contact, 'Name\nStreet address\nCity, State ZIP\nemail@example.com · phone', 4),
        h('label', { class: 'lbl' }, 'Cover (for the ebook)'), coverBox,
        h('p', { class: 'sub' }, 'Ebook stores like a cover 1600 × 2560 pixels or bigger.')]),
        h('div', { class: 'btns' }, h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn' }, 'Save'))]));
      return [form];
    });
    if (!res) return false;
    const { world, seriesName, seriesNum, ...det } = res;
    const extra = {};
    if (world !== undefined) extra.world = world;
    if (seriesName !== undefined) extra.series = { name: seriesName, num: seriesNum };
    await DB.updateBook(bookId, Object.assign({ details: det }, extra));
    if (res.author) await DB.setSetting('authorName', res.author);
    toast(article ? 'Article details saved.' : 'Book details saved.');
    return true;
  }

  // ---- Goals: words per day, streaks, book deadlines ----
  async function goalStatus() {
    const [days, goal] = await Promise.all([DB.wordsByDay(), DB.getSetting('goal:daily')]);
    const g = +goal || 0;
    const today = DB.dayKey();
    const met = (w) => (g ? w >= g : w > 0);
    // Streak: days in a row that met the goal (today counts once it's met; otherwise it starts yesterday).
    let streak = 0;
    const d = new Date();
    if (!met(days.get(today) || 0)) d.setDate(d.getDate() - 1);
    for (;;) { if (met(days.get(DB.dayKey(d)) || 0)) { streak++; d.setDate(d.getDate() - 1); } else break; }
    let best = 0, run = 0, prev = null;
    for (const k of [...days.keys()].sort()) {
      if (!met(days.get(k))) { run = 0; prev = k; continue; }
      const p = new Date(k + 'T12:00'); p.setDate(p.getDate() - 1);
      run = prev === DB.dayKey(p) && run ? run + 1 : 1;
      best = Math.max(best, run); prev = k;
    }
    return { days, goal: g, today: days.get(today) || 0, streak, best: Math.max(best, streak) };
  }
  function todayCard(st) {
    const pct = st.goal ? Math.min(100, Math.round((st.today / st.goal) * 100)) : 0;
    return h('button', { class: 'today-card', onclick: () => nav('#/goals') },
      h('div', { class: 'today-top' },
        h('span', null, h('b', null, fmt(st.today)), st.goal ? ' / ' + fmt(st.goal) : '', ' words today'),
        st.streak ? h('span', { class: 'streak' }, plural(st.streak, 'day') + ' in a row') : h('span', { class: 'sub' }, st.goal ? '' : 'Set a daily goal')),
      st.goal ? h('div', { class: 'progress' }, h('i', { style: 'width:' + pct + '%' })) : null);
  }
  const GOAL_PRESETS = [[250, 'A page a day'], [500, 'Steady'], [1000, 'Serious'], [1667, 'NaNoWriMo pace (50,000 in a month)'], [2000, 'Full speed']];
  async function setDailyGoal() {
    const cur = +(await DB.getSetting('goal:daily')) || 0;
    const v = await actionSheet('Daily word goal', GOAL_PRESETS.map(([n, l]) => ({ label: fmt(n) + ' words', sub: l, icon: n === cur ? 'check' : 'target', value: String(n) }))
      .concat([{ label: 'Another number…', icon: 'edit', value: 'other' }, { label: 'No daily goal', icon: cur ? 'trash' : 'check', value: '0' }]));
    if (v == null) return false;
    let n = +v;
    if (v === 'other') {
      const t = await askText({ title: 'Words a day', value: cur ? String(cur) : '', placeholder: 'For example 750', ok: 'Set goal' });
      if (!t) return false;
      n = Math.max(0, Math.round(+t.replace(/[^\d]/g, '')));
    }
    await DB.setSetting('goal:daily', n);
    return true;
  }
  // Book goal: total words and (optionally) a finish date.
  async function setBookGoal(bookId) {
    const book = await DB.getBook(bookId);
    const g = book.goal || {};
    const res = await openDialog((done) => {
      const words = h('input', { class: 'field', type: 'number', min: '1000', step: '1000', value: g.words || '', placeholder: 'For example 80000' });
      const date = h('input', { class: 'field', type: 'date', value: g.deadline || '' });
      return [h('h2', null, 'Goal for "' + book.title + '"'),
        h('label', { class: 'lbl' }, 'How many words in the finished book?'), words,
        h('div', { class: 'chips' }, ...[[50000, 'Novella / NaNo'], [80000, 'Novel'], [100000, 'Long novel']].map(([n, l]) => h('button', { type: 'button', class: 'chip', onclick: () => { words.value = n; } }, fmt(n) + ' · ' + l))),
        h('label', { class: 'lbl' }, 'Finish by (optional)'), date,
        h('div', { class: 'btns' },
          g.words ? h('button', { class: 'btn secondary', onclick: () => done({ clear: true }) }, 'Remove goal') : null,
          h('button', { class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
          h('button', { class: 'btn', onclick: () => { const n = Math.round(+words.value); if (n > 0) done({ words: n, deadline: date.value || '' }); else words.focus(); } }, 'Save'))];
    });
    if (!res) return false;
    await DB.updateBook(bookId, { goal: res.clear ? null : { words: res.words, deadline: res.deadline } });
    return true;
  }
  function bookGoalLine(book, words) {
    const g = book.goal;
    if (!g || !g.words) return null;
    const left = Math.max(0, g.words - words);
    const pct = Math.min(100, Math.round((words / g.words) * 100));
    let plan = left ? fmt(left) + ' words to go' : 'Goal reached!';
    if (left && g.deadline) {
      const end = new Date(g.deadline + 'T23:59');
      const daysLeft = Math.ceil((end - Date.now()) / 864e5);
      plan += daysLeft > 0 ? ' · ' + plural(daysLeft, 'day') + ' left · about ' + fmt(Math.ceil(left / daysLeft)) + ' words a day' : ' · the finish date has passed';
    }
    return h('div', { class: 'book-goal' }, h('div', { class: 'today-top' }, h('span', null, h('b', null, pct + '%'), ' of ' + fmt(g.words) + ' words'), h('span', { class: 'sub' }, plan)),
      h('div', { class: 'progress' }, h('i', { style: 'width:' + pct + '%' })));
  }
  async function showGoals(token) {
    const [st, books] = await Promise.all([goalStatus(), DB.listBooks()]);
    if (stale(token)) return;
    setBar({ title: 'Goals', back: () => goBack('#/') });
    const last = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); last.push([DB.dayKey(d), d]); }
    const max = Math.max(st.goal || 0, ...last.map(([k]) => st.days.get(k) || 0), 1);
    const sum = (n) => last.slice(30 - n).reduce((a, [k]) => a + (st.days.get(k) || 0), 0);
    let bestDay = 0; for (const v of st.days.values()) bestDay = Math.max(bestDay, v);
    view.className = 'goals-main';
    view.replaceChildren(
      h('section', { class: 'sync-card' },
        h('h2', null, 'Today'),
        todayCard(st),
        h('div', { class: 'btn-row' }, h('button', { class: 'btn secondary', onclick: async () => { if (await setDailyGoal()) route(); } }, icon('target'), st.goal ? 'Change daily goal (' + fmt(st.goal) + ')' : 'Set a daily goal'))),
      h('section', { class: 'sync-card' },
        h('h2', null, 'The last 30 days'),
        h('div', { class: 'chart', role: 'img', 'aria-label': 'Words written each day for the last 30 days' },
          ...last.map(([k, d]) => { const w = st.days.get(k) || 0; return h('div', { class: 'col' + (st.goal && w >= st.goal ? ' met' : ''), title: d.toLocaleDateString() + ': ' + fmt(w) + ' words' },
            h('i', { style: 'height:' + Math.round((w / max) * 100) + '%' })); }),
          st.goal ? h('div', { class: 'goal-line', style: 'bottom:' + Math.round((st.goal / max) * 100) + '%' }) : null),
        h('div', { class: 'stats' },
          h('div', null, h('b', null, fmt(sum(7))), h('span', null, 'this week')),
          h('div', null, h('b', null, fmt(sum(30))), h('span', null, 'last 30 days')),
          h('div', null, h('b', null, fmt(st.streak)), h('span', null, 'days in a row')),
          h('div', null, h('b', null, fmt(st.best)), h('span', null, 'best streak')),
          h('div', null, h('b', null, fmt(bestDay)), h('span', null, 'best day')))),
      h('section', { class: 'sync-card' },
        h('h2', null, 'Book goals'),
        books.length ? h('div', null, ...books.map((b) => h('div', { class: 'goal-book' },
          h('div', { class: 'today-top' }, h('b', null, b.title), h('button', { class: 'text-btn', onclick: async () => { if (await setBookGoal(b.id)) route(); } }, b.goal && b.goal.words ? 'Change' : 'Set a goal')),
          bookGoalLine(b, b.words) || h('p', { class: 'sub' }, plural(b.words, 'word') + ' so far. Set a goal and a finish date to see how many words a day it takes.'))))
          : h('p', { class: 'sub' }, 'Your books will show up here.')));
  }

  // ---- Version history (#/history/:chapterId) ----
  const SNAP_REASONS = {
    auto: 'Saved automatically', 'before-replace': 'Before Replace all', 'before-restore': 'Before going back to an older version',
    sync: 'From your other device', 'before-sync': 'Before syncing', 'before-move': 'Before it became an article', 'before-review': 'Before reviewing suggested changes', 'before-editor': 'Before bringing in an editor\'s copy', 'before-restore-backup': 'Before restoring a backup',
    'other-window': 'Replaced when two windows had different words', unsaved: 'Typed just before the page closed',
  };
  async function showHistory(chId, token) {
    const ch = await DB.getChapter(chId);
    if (stale(token)) return;
    if (!ch) { setBar({ title: 'Not found', back: () => goBack('#/') }); view.replaceChildren(h('div', { class: 'notice' }, 'This chapter no longer exists.')); return; }
    const [snaps, book] = await Promise.all([DB.listSnapshots(chId), DB.getBook(ch.book_id)]);
    if (stale(token)) return;
    const name = ch.title || 'Untitled chapter';
    setBar({ title: 'Versions of ' + name, back: () => goBack(writeHash(chId)) });
    const nowWords = DB.words(ch.body);
    const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const diff = (w) => { const d = nowWords - w; return d === 0 ? 'same length as now' : d > 0 ? Math.abs(d).toLocaleString() + ' fewer words than now' : Math.abs(d).toLocaleString() + ' more words than now'; };
    const list = snaps.filter((x) => x.body !== ch.body || x.title !== ch.title);
    const preview = h('div', { class: 'snap-preview' });
    async function show(x) {
      view.querySelectorAll('.snap-row').forEach((r) => r.classList.toggle('on', r.dataset.id === x.id));
      preview.replaceChildren(
        h('div', { class: 'snap-head' }, h('div', null, h('b', null, when(x.at)), h('div', { class: 'sub' }, plural(x.words, 'word') + ' · ' + (SNAP_REASONS[x.reason] || ''))),
          h('div', { class: 'snap-btns' },
            h('button', { class: 'btn secondary small', onclick: () => { copyText(x.body); } }, 'Copy text'),
            h('button', { class: 'btn small', onclick: () => restore(x) }, 'Go back to this version'))),
        h('div', { class: 'paper snap-text' }, x.title ? h('h2', null, x.title) : null, ...x.body.split('\n').map((l) => l.trim() ? h('p', null, l) : null)));
      if (!isWide()) preview.scrollIntoView({ block: 'start' });
    }
    async function restore(x) {
      const ok = await confirmBox({ title: 'Go back to this version?', message: 'The chapter changes to the version from ' + when(x.at) + '. What it says now is saved as a version first, so you can come back to it.', ok: 'Go back' });
      if (!ok) return;
      const cur = await DB.getChapter(chId);
      await DB.addSnapshot(cur, 'before-restore');
      await DB.updateChapter(chId, { title: x.title || cur.title, body: x.body, noCount: true });
      toast('The chapter is back to the version from ' + when(x.at) + '.');
      replace(writeHash(chId));
    }
    if (!list.length) {
      view.replaceChildren(h('div', { class: 'empty' }, icon('undo'), h('h2', null, 'No earlier versions yet'),
        h('p', null, 'Fablesmith saves a version of each chapter when you open it, every 15 minutes while you write, and before big changes like Replace all. They will show up here.')));
      return;
    }
    view.className = 'history' + (isWide() ? ' wide' : '');
    view.replaceChildren(
      h('div', { class: 'snap-list' },
        h('div', { class: 'section-head' }, h('span', null, plural(list.length, 'saved version') + (book ? ' · ' + book.title : ''))),
        h('div', { class: 'list' }, ...list.map((x) => h('button', { class: 'row snap-row', 'data-id': x.id, onclick: () => show(x) },
          h('div', { class: 'text' }, h('div', { class: 't' }, when(x.at)), h('div', { class: 'p' }, plural(x.words, 'word') + ' · ' + diff(x.words) + (x.reason !== 'auto' ? ' · ' + SNAP_REASONS[x.reason] : ''))))))),
      preview);
    if (isWide()) show(list[0]);
  }
  function copyText(t) {
    const done = () => toast('Copied. You can paste it anywhere.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
    function fallback() { const x = h('textarea'); x.value = t; document.body.append(x); x.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Could not copy.'); } x.remove(); }
  }

  // ---- Trash (#/trash) ----
  // ---- Submissions: where each book or article went, when, and what came back ----
  const SUB_KIND = { agent: 'Literary agent', publisher: 'Publisher', magazine: 'Magazine or website', contest: 'Contest or prize', other: 'Other' };
  const SUB_WHAT = ['Query letter', 'Query and sample pages', 'Query, synopsis and sample pages', 'Partial manuscript', 'Full manuscript', 'Pitch', 'Full article', 'Other'];
  const SUB_STATUS = {
    waiting: ['Waiting', '#8a6d1f'], requested: ['Asked for more', '#2f6db3'], accepted: ['Offer or yes', '#1d7a3a'],
    declined: ['Declined', '#9a3a32'], noreply: ['No reply', '#6b6b6b'], withdrawn: ['Withdrawn', '#6b6b6b'],
  };
  const daysSince = (d) => (d ? Math.floor((new Date(DB.dayKey()) - new Date(d)) / 864e5) : 0);
  const niceDate = (d) => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); return isNaN(x) ? d : x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); };
  async function listSubs(bookId) {
    const all = (await DB.settingsWithPrefix('sub:')).map((x) => x.value).filter((x) => x && !x.deleted);
    return all.filter((x) => !bookId || x.bookId === bookId).sort((a, b) => (b.sent || '').localeCompare(a.sent || '') || (b.at || 0) - (a.at || 0));
  }
  const saveSub = (x) => DB.setSetting('sub:' + x.id, Object.assign(x, { at: Date.now() }));
  const nudgeDue = (x) => (x.status === 'waiting' || x.status === 'requested') && x.sent && daysSince(x.sent) >= (Number(x.followUp) || 60);

  async function showSubmissions(bookId, token) {
    const book = bookId ? await DB.getBook(bookId) : null;
    const [subs, books] = await Promise.all([listSubs(bookId), DB.listBooks()]);
    if (stale(token)) return;
    const titles = new Map(books.map((b) => [b.id, b.title]));
    setBar({ title: book ? 'Submissions · ' + book.title : 'Submissions', back: () => goBack(book ? bookHash(book.id) : '#/'),
      actions: [iconBtn('plus', 'Add a submission', () => editSub(null, book))] });
    let filter = 'all';
    const listEl = h('div', { class: 'list' });
    const counts = {};
    for (const x of subs) counts[x.status] = (counts[x.status] || 0) + 1;
    const due = subs.filter(nudgeDue).length;
    const queries = subs.filter((x) => x.status !== 'withdrawn').length;
    const good = (counts.requested || 0) + (counts.accepted || 0);
    const chips = h('div', { class: 'chip-row sub-filters' });
    const drawChips = () => chips.replaceChildren(
      ...[['all', 'All · ' + subs.length]].concat(due ? [['due', 'Follow up · ' + due]] : [], Object.keys(SUB_STATUS).filter((k) => counts[k]).map((k) => [k, SUB_STATUS[k][0] + ' · ' + counts[k]]))
        .map(([k, label]) => h('button', { class: 'chip' + (filter === k ? ' on' : ''), onclick: () => { filter = k; drawChips(); draw(); } }, label)));
    const draw = () => {
      const show = subs.filter((x) => filter === 'all' || (filter === 'due' ? nudgeDue(x) : x.status === filter));
      listEl.replaceChildren(...show.map((x) => {
        const st = SUB_STATUS[x.status] || SUB_STATUS.waiting;
        const wait = (x.status === 'waiting' || x.status === 'requested') && x.sent ? plural(daysSince(x.sent), 'day') + ' waiting' : x.reply ? 'replied ' + niceDate(x.reply) : '';
        return h('button', { class: 'card sub-card', onclick: () => editSub(x, book) },
          h('div', { class: 'main' },
            h('div', { class: 'name' }, x.to || 'Untitled', h('span', { class: 'status-pill', style: '--st:' + st[1] }, st[0])),
            h('div', { class: 'sub' }, [book ? '' : titles.get(x.bookId) || x.bookTitle || '', x.what, x.sent ? 'sent ' + niceDate(x.sent) : '', wait].filter(Boolean).join(' · ')),
            nudgeDue(x) ? h('div', { class: 'sub nudge' }, icon('timer'), 'No answer in ' + plural(daysSince(x.sent), 'day') + '. Time for a polite follow-up, or mark it No reply.') : null));
      }));
      if (!show.length && subs.length) listEl.replaceChildren(h('p', { class: 'sub pad' }, 'Nothing here.'));
    };
    drawChips(); draw();
    view.replaceChildren(subs.length
      ? h('div', null,
        h('div', { class: 'sub-stats' },
          h('div', null, h('b', null, String(queries)), h('span', null, 'sent')),
          h('div', null, h('b', null, String(counts.waiting || 0)), h('span', null, 'waiting')),
          h('div', null, h('b', null, String(good)), h('span', null, 'asked for more or said yes')),
          h('div', null, h('b', null, queries ? Math.round(100 * good / queries) + '%' : '–'), h('span', null, 'request rate'))),
        chips, listEl,
        h('button', { class: 'btn fab-like', onclick: () => editSub(null, book) }, icon('plus'), 'Add a submission'))
      : h('div', { class: 'empty' }, icon('send'), h('h2', null, 'Keep track of your submissions'),
        h('p', null, 'Every agent, publisher or magazine you send ' + (book ? '"' + book.title + '"' : 'your work') + ' to: when, what you sent, and what they said. Fablesmith reminds you when it is time to follow up.'),
        h('button', { class: 'btn', onclick: () => editSub(null, book) }, icon('plus'), 'Add a submission')));
  }

  async function editSub(x, book) {
    const books = (await DB.listBooks()).filter((b) => kindOf(b) !== 'screenplay' || true);
    const isNew = !x;
    const bookId = x ? x.bookId : book ? book.id : (books[0] || {}).id;
    const startBook = books.find((b) => b.id === bookId);
    x = x ? Object.assign({}, x) : { id: DB.uid(), bookId, to: '', kind: startBook && isArticle(startBook) ? 'magazine' : 'agent', what: startBook && isArticle(startBook) ? 'Pitch' : 'Query letter', sent: DB.dayKey(), status: 'waiting', reply: '', followUp: startBook && isArticle(startBook) ? 30 : 60, contact: '', notes: '' };
    const res = await openDialog((done) => {
      const inp = (name, label, value, attrs) => [h('label', { class: 'label', for: 's-' + name }, label), h('input', Object.assign({ class: 'field', id: 's-' + name, name, value: value == null ? '' : value, autocomplete: 'off' }, attrs || {}))];
      const sel = (name, label, options, value) => [h('label', { class: 'label', for: 's-' + name }, label),
        h('select', { class: 'field', id: 's-' + name, name }, ...options.map(([v, t]) => h('option', { value: v, selected: v === value ? '' : null }, t)))];
      const form = h('form', { class: 'entry dlg-form', onsubmit: (e) => {
        e.preventDefault();
        const f = new FormData(form), o = {};
        for (const [k, v] of f.entries()) o[k] = String(v).trim();
        if (!o.to) { toast('Who did you send it to?'); return; }
        done(o);
      } },
      h('div', { class: 'dlg-head' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Back', onclick: () => done(null) }, backIcon()),
        h('h2', null, isNew ? 'Add a submission' : 'Submission')),
      ...inp('to', 'Sent to (agent, publisher or publication)', x.to, { placeholder: 'e.g. Jane Smith, Smith Literary' }),
      ...(book ? [] : sel('bookId', 'Which piece', books.map((b) => [b.id, b.title + (isArticle(b) ? ' (article)' : kindOf(b) === 'screenplay' ? ' (screenplay)' : '')]), x.bookId)),
      ...sel('kind', 'Who they are', Object.entries(SUB_KIND), x.kind),
      ...sel('what', 'What you sent', SUB_WHAT.map((w) => [w, w]), x.what),
      ...inp('sent', 'Date sent', x.sent, { type: 'date' }),
      ...sel('status', 'Where it stands', Object.entries(SUB_STATUS).map(([k, v]) => [k, v[0]]), x.status),
      ...inp('reply', 'Date they replied (if they did)', x.reply, { type: 'date' }),
      ...inp('followUp', 'Remind me to follow up after (days)', x.followUp, { type: 'number', min: 1, max: 365, inputmode: 'numeric' }),
      ...inp('contact', 'Email, website or submission page', x.contact, { placeholder: 'Optional' }),
      h('label', { class: 'label', for: 's-notes' }, 'Notes'),
      h('textarea', { class: 'field', id: 's-notes', name: 'notes', rows: 3, placeholder: 'What they asked for, their reply, who referred you…' }, x.notes || ''),
      h('div', { class: 'btns' },
        isNew ? null : h('button', { type: 'button', class: 'btn secondary danger-text', onclick: () => done({ remove: true }) }, 'Delete'),
        h('button', { type: 'button', class: 'btn secondary', onclick: () => done(null) }, 'Cancel'),
        h('button', { class: 'btn' }, 'Save')));
      return [form];
    });
    if (!res) return;
    if (res.remove) {
      if (!await confirmBox({ title: 'Delete this submission?', message: '"' + (x.to || 'Untitled') + '" comes off your list.', ok: 'Delete', danger: true })) return;
      await DB.setSetting('sub:' + x.id, { id: x.id, deleted: true, at: Date.now() });
    } else {
      Object.assign(x, res);
      if (book) x.bookId = book.id;
      const b = books.find((y) => y.id === x.bookId);
      x.bookTitle = b ? b.title : '';
      x.followUp = Math.max(1, Math.min(365, Number(x.followUp) || 60));
      if ((x.status === 'waiting' || x.status === 'requested') && res.reply === '') x.reply = '';
      if (x.status !== 'waiting' && x.status !== 'requested' && !x.reply) x.reply = DB.dayKey();
      await saveSub(x);
      toast(isNew ? 'Added. Good luck!' : 'Saved.');
    }
    route();
  }

