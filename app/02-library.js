  // ---- Library (#/) ----
  let librarySort = 'recent';
  const SORTS = { recent: 'Last edited', title: 'Title A–Z', newest: 'Newest first', series: 'By series' };

  // ---- Front page (#/): what are you writing? ----
  const kindOf = (b) => (b && (b.kind === 'screenplay' || b.kind === 'article') ? b.kind : 'book');
  const isArticle = (b) => kindOf(b) === 'article';
  const shelfHash = (b) => (kindOf(b) === 'screenplay' ? '#/scripts' : kindOf(b) === 'article' ? '#/articles' : '#/books');
  async function showHome(token) {
    const [books, lastId, today] = await Promise.all([DB.listBooks(), DB.getSetting('lastChapter'), goalStatus()]);
    const last = lastId ? await DB.getChapter(lastId) : null;
    const lastBook = last ? books.find((b) => b.id === last.book_id) : null;
    if (stale(token)) return;
    setBar({ title: APP, actions: [iconBtn('search', 'Search', () => nav('#/search')), iconBtn('vault', 'Vault', () => nav('#/vault')), iconBtn('more', 'More', libraryMenu)] });
    const nBooks = books.filter((b) => kindOf(b) === 'book').length, nScripts = books.filter((b) => kindOf(b) === 'screenplay').length, nArticles = books.filter(isArticle).length;
    const choice = (kind, ic, title, sub, count, hash) => h('button', { class: 'choice choice-' + kind, onclick: () => nav(hash) },
      h('span', { class: 'choice-icon' }, icon(ic)),
      h('span', { class: 'choice-text' }, h('b', null, title), h('span', null, sub), h('small', null, count)),
      icon('next'));
    view.className = 'home-main';
    view.replaceChildren(
      h('h2', { class: 'home-q' }, 'What are you writing?'),
      h('div', { class: 'choices' },
        choice('book', 'book', 'A book', 'Novels, stories, memoir, nonfiction', nBooks ? plural(nBooks, 'book') : 'Start your first one', '#/books'),
        choice('screenplay', 'film', 'A screenplay', 'Film and TV scripts, in standard screenplay format', nScripts ? plural(nScripts, 'screenplay') : 'Start your first one', '#/scripts'),
        choice('article', 'edit', 'An article', 'Essays, blog posts, magazine and news pieces', nArticles ? plural(nArticles, 'article') : 'Start your first one', '#/articles')),
      last && lastBook ? h('button', { class: 'continue', onclick: () => nav(writeHash(last.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastBook.title), h('span', null, kindOf(lastBook) === 'screenplay' ? 'Screenplay' : isArticle(lastBook) ? 'Article' : (last.title || 'Untitled chapter'))),
        icon('next')) : null,
      books.length ? todayCard(today) : null);
  }

  // The cover on a book's card: a small copy (b.details.thumb), made once for each new cover so a long library stays light.
  const coverKey = (d) => d.cover.length + ':' + d.cover.slice(-24);
  function cardCover(b) {
    const d = b.details || {};
    if (!d.cover) return null;
    const im = h('img', { class: 'card-cover', alt: '' });
    if (d.thumb && d.thumbOf === coverKey(d)) { im.src = d.thumb; return im; }
    thumbs = thumbs.then(async () => {
      try {
        const thumb = await resizeImage(await (await fetch(d.cover)).blob(), 200);
        im.src = thumb;
        await DB.updateBook(b.id, { details: { thumb, thumbOf: coverKey(d) }, quiet: true });
      } catch (e) { im.remove(); }
    });
    return im;
  }
  let thumbs = Promise.resolve(); // one at a time
  async function showLibrary(token, kind) {
    kind = kind === 'screenplay' || kind === 'article' ? kind : 'book';
    const script = kind === 'screenplay', article = kind === 'article';
    const noun = script ? 'screenplay' : article ? 'article' : 'book';
    const [all, lastId, savedSort, today] = await Promise.all([DB.listBooks(), DB.getSetting('lastChapter'), DB.getSetting('librarySort'), goalStatus()]);
    const books = all.filter((b) => kindOf(b) === kind);
    if (savedSort) librarySort = savedSort;
    const last = lastId ? await DB.getChapter(lastId) : null;
    const lastBook = last ? books.find((b) => b.id === last.book_id) : null;
    if (stale(token)) return;

    setBar({ title: script ? 'Screenplays' : article ? 'Articles' : 'Books', back: () => goBack('#/'), actions: [iconBtn('vault', 'Vault', () => nav('#/vault')), iconBtn('more', 'More', libraryMenu)] });

    const searchBox = h('button', { class: 'search search-btn', onclick: () => nav('#/search') },
      icon('search'), h('span', null, 'Search all your writing'));
    const sortBtn = h('button', { class: 'text-btn', onclick: chooseSort }, icon('sort'), SORTS[librarySort]);
    const listEl = h('div', { class: 'book-grid' });

    view.replaceChildren(
      h('div', { class: 'tools' }, searchBox),
      last && lastBook ? h('button', { class: 'continue', onclick: () => nav(writeHash(last.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastBook.title), h('span', null, article ? 'Article' : last.title || 'Untitled chapter')),
        icon('next')) : null,
      books.length ? todayCard(today) : null,
      h('div', { class: 'section-head' }, h('span', null, books.length ? plural(books.length, noun) : ''), sortBtn),
      listEl,
      h('button', { class: 'btn fab', onclick: () => newBook(kind) }, icon('plus'), 'New ' + noun));

    function render() {
      const sorted = books.slice().sort(
        librarySort === 'title' ? (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
          : librarySort === 'newest' ? (a, b) => b.created - a.created
            : librarySort === 'series' ? (a, b) => {
              const x = (a.series && a.series.name) || '\uffff' + a.title, y = (b.series && b.series.name) || '\uffff' + b.title;
              return x.localeCompare(y, undefined, { sensitivity: 'base' }) || ((a.series && a.series.num) || 0) - ((b.series && b.series.num) || 0);
            }
            : (a, b) => b.updated - a.updated);
      if (!sorted.length) {
        listEl.replaceChildren(article
          ? h('div', { class: 'empty' }, icon('edit'), h('h2', null, 'Start your first article'),
            h('p', null, 'Articles are one piece, no chapters: essays, blog posts, magazine and news stories. Export them in the format editors expect.'),
            h('button', { class: 'btn', onclick: () => newBook(kind) }, icon('plus'), 'New article'))
          : script
          ? h('div', { class: 'empty' }, icon('film'), h('h2', null, 'Start your first screenplay'),
            h('p', null, 'Type, and Fablesmith formats it as a screenplay: Tab or the buttons switch between scene heading, action, character and dialogue.'),
            h('button', { class: 'btn', onclick: () => newBook(kind) }, icon('plus'), 'New screenplay'))
          : h('div', { class: 'empty' }, icon('book'),
            h('h2', null, 'Start your first book'),
            h('p', null, 'Books and stories you write live here. Each one has its own chapters.'),
            h('button', { class: 'btn', onclick: () => newBook(kind) }, icon('plus'), 'New book')));
        return;
      }
      listEl.replaceChildren(...sorted.map((b) => h('div', { class: 'card' }, cardCover(b),
        h('a', { class: 'main', href: bookHash(b.id), onclick: (e) => { e.preventDefault(); nav(bookHash(b.id)); } },
          h('div', { class: 'name' }, b.title),
          seriesText(b) || worldOf(b) ? h('div', { class: 'sub series-line' }, [seriesText(b), worldOf(b) ? 'World: ' + worldOf(b) : ''].filter(Boolean).join(' · ')) : null,
          h('div', { class: 'sub' }, (script ? 'About ' + plural(Math.max(1, Math.round(b.words / 170)), 'page') + ' · ' : article ? '' : plural(b.chapters, 'chapter') + ' · ') + plural(b.words, 'word') + ' · edited ' + relTime(b.updated))),
        iconBtn('more', 'Book options', () => bookMenu(b)))));
    }
    async function chooseSort() {
      const v = await actionSheet('Sort books', Object.keys(SORTS).map((k) => ({ label: SORTS[k], icon: k === librarySort ? 'check' : 'sort', value: k })));
      if (!v) return;
      librarySort = v; DB.setSetting('librarySort', v);
      sortBtn.replaceChildren(icon('sort'), SORTS[v]);
      render();
    }
    render();
  }

  async function newBook(kind) {
    const script = kind === 'screenplay', article = kind === 'article';
    const title = await askText({ title: script ? 'New screenplay' : article ? 'New article' : 'New book', placeholder: script ? 'Screenplay title' : article ? 'Headline' : 'Book or story title', ok: 'Create' });
    if (!title) return;
    const b = await DB.createBook(title, script ? 'screenplay' : article ? 'article' : 'book');
    nav(writeHash(b.lastChapter));
  }

  async function bookMenu(b) {
    if (kindOf(b) === 'screenplay') return scriptMenu(b);
    const article = isArticle(b);
    const v = await actionSheet(b.title, article ? [
      { label: 'Page view', sub: 'See it as finished pages', icon: 'pages', value: 'pages' },
      { label: 'Page setup', sub: 'Page size, font, spacing, margins', icon: 'setup', value: 'setup' },
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Article details', sub: 'Byline, subhead, your contact details, rights offered', icon: 'edit', value: 'details' },
      { label: 'Word goal and deadline', icon: 'target', value: 'goal' },
      { label: 'Pitch letter', sub: 'Build the email you send an editor', icon: 'note', value: 'query' },
      { label: 'Submissions', sub: 'Where you sent it, when, and what they said', icon: 'send', value: 'subs' },
      { label: 'Submission copy for editors (.docx)', sub: 'Standard article format: contact details, word count, byline, double spaced, ends with ###', icon: 'word', value: 'manuscript' },
      { label: 'Export as PDF', sub: 'Looks exactly like Page view', icon: 'pages', value: 'pdf' },
      { label: 'Export to Word (.docx)', icon: 'word', value: 'docx' },
      { label: 'Copy for an editor (.docx)', sub: 'Your notes as comments; their edits come back as changes you accept or turn down', icon: 'edit', value: 'review' },
      { label: 'Export as text (.txt)', icon: 'download', value: 'txt' },
      { label: 'Move to Books', sub: 'Make it a book with chapters', icon: 'book', value: 'tobook' },
      { label: 'Delete article', icon: 'trash', value: 'delete', danger: true },
    ] : [
      { label: 'Page view', sub: 'See it as finished pages', icon: 'pages', value: 'pages' },
      { label: 'Page setup', sub: 'Page size, font, spacing, margins', icon: 'setup', value: 'setup' },
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Book details and front matter', sub: 'Author, copyright, dedication, about the author, cover', icon: 'edit', value: 'details' },
      { label: 'Word goal and finish date', icon: 'target', value: 'goal' },
      { label: 'Outline board', sub: 'A card per chapter and scene: summary, status, drag to reorder', icon: 'board', value: 'board' },
      { label: 'Revision report', sub: 'Pacing, sentence lengths, most-used words, repeated phrases, clichés, chapter by chapter', icon: 'check', value: 'report' },
      { label: 'Cover maker', sub: 'Make the cover: picture (yours, the vault\'s or AI), title, author, back-cover words. Ebook, or the whole paperback cover', icon: 'image', value: 'covermake' },
      { label: 'Cover size', sub: 'Spine width and full cover size for a paperback, plus a template', icon: 'image', value: 'cover' },
      { label: 'Audiobook', sub: 'Each chapter as a sound file in the phone app\'s voice, or a narration script', icon: 'play', value: 'audio' },
      ...(window.FABLE_BOOK_LINKS || []).map((x, i) => ({ label: x.label, sub: x.sub, icon: x.icon || 'send', value: 'link:' + i })),
      ...(window.FABLE_SHARE ? [{ label: 'Share a reading link', sub: 'A private link anyone can open to read the book. Update it or stop sharing any time', icon: 'send', value: 'share' }] : []),
      { label: 'Add a part', sub: 'A "Part One" title page at the end; move it where it goes', icon: 'book', value: 'part' },
      { label: 'Story timeline', sub: 'What happens when, in order', icon: 'timeline', value: 'timeline' },
      { label: 'Preview as ebook', sub: 'See it the way an e-reader shows it', icon: 'book', value: 'ebookview' },
      { label: 'Check for printing', sub: 'Margins, page count and pictures against Amazon KDP and IngramSpark rules', icon: 'check', value: 'printcheck' },
      { label: 'Export as ebook (.epub)', sub: 'For Kindle, Apple Books, Google Play Books, Kobo', icon: 'book', value: 'epub' },
      { label: 'Export as PDF', sub: 'Looks exactly like Page view', icon: 'pages', value: 'pdf' },
      { label: 'Export to Word (.docx)', icon: 'word', value: 'docx' },
      { label: 'Manuscript for agents and publishers (.docx)', sub: 'Standard manuscript format: double spaced, title page, word count, page headers', icon: 'word', value: 'manuscript' },
      { label: 'Copy for an editor (.docx)', sub: 'Your notes as comments; their edits come back as changes you accept or turn down', icon: 'edit', value: 'review' },
      { label: 'Query letter and synopsis', sub: 'Build the letter agents ask for, and a one-page synopsis', icon: 'note', value: 'query' },
      { label: 'Submissions', sub: 'Where you sent it, when, and what they said', icon: 'send', value: 'subs' },
      { label: 'Export as text (.txt)', icon: 'download', value: 'txt' },
      { label: 'Move to Articles', sub: 'For an essay, blog post or magazine piece: one piece, no chapters', icon: 'edit', value: 'toarticle' },
      { label: 'Delete book', icon: 'trash', value: 'delete', danger: true },
    ]);
    if (v === 'pages') nav('#/pages/' + encodeURIComponent(b.id));
    else if (v === 'setup') { if (await pageSetup(b.id)) route(); }
    else if (v === 'rename') {
      const t = await askText({ title: article ? 'Rename article' : 'Rename book', value: b.title });
      if (t && t !== b.title) {
        await DB.updateBook(b.id, { title: t });
        if (article) { const [c] = await DB.listChapters(b.id); if (c) await DB.updateChapter(c.id, { title: t }); }
        route();
      }
    } else if (v === 'pdf') {
      await exportPdf(b.id);
    } else if (v === 'printcheck') { await printCheck(b.id);
    } else if (v === 'epub') {
      await exportEpub(b.id);
    } else if (v === 'details') {
      if (await bookDetails(b.id) && parse().name !== 'library') route();
    } else if (v === 'board') {
      nav('#/board/' + encodeURIComponent(b.id));
    } else if (v === 'report') {
      nav('#/report/' + encodeURIComponent(b.id));
    } else if (v === 'covermake') {
      nav('#/cover/' + encodeURIComponent(b.id));
    } else if (v === 'cover') {
      coverCalculator(b.id);
    } else if (v === 'audio') {
      audiobook(b.id);
    } else if (String(v).startsWith('link:')) {
      const L = (window.FABLE_BOOK_LINKS || [])[+String(v).slice(5)];
      if (L) await L.run(b.id);
    } else if (v === 'share') {
      shareBook(b.id);
    } else if (v === 'part') {
      const all = await DB.listChapters(b.id);
      const t = await askText({ title: 'New part', value: 'Part ' + (all.filter((x) => x.part).length + 1), placeholder: 'e.g. Part One: The Fall' });
      if (t != null) { await DB.createChapter(b.id, t, { part: true }); if (parse().name === 'book') route(); else nav(bookHash(b.id)); }
    } else if (v === 'timeline') {
      nav('#/timeline/' + encodeURIComponent(b.id));
    } else if (v === 'goal') {
      if (await setBookGoal(b.id)) route();
    } else if (v === 'ebookview') {
      nav('#/ebook/' + encodeURIComponent(b.id));
    } else if (v === 'manuscript') {
      await exportManuscript(b.id);
    } else if (v === 'docx' || v === 'txt' || v === 'review') {
      await exportBook(b.id, v);
    } else if (v === 'query') {
      nav('#/query/' + encodeURIComponent(b.id));
    } else if (v === 'subs') {
      nav('#/submissions/' + encodeURIComponent(b.id));
    } else if (v === 'toarticle' || v === 'tobook') {
      await moveKind(b, v === 'toarticle' ? 'article' : 'book');
    } else if (v === 'delete') {
      const ok = await confirmBox({ title: 'Delete "' + b.title + '"?', message: article ? 'It moves to the Trash, and stays there for ' + DB.TRASH_DAYS + ' days in case you change your mind.' : 'It moves to the Trash with all its chapters, and stays there for ' + DB.TRASH_DAYS + ' days in case you change your mind. Your vault entries are kept.', ok: 'Delete', danger: true });
      if (!ok) return;
      const tid = await DB.deleteBook(b.id);
      if (parse().name === 'library') route(); else replace('#/');
      toast('"' + b.title + '" moved to the Trash.', { label: 'Undo', fn: async () => { await DB.restoreTrash(tid); route(); } });
    }
  }

  // PDF: lay the book out on real pages (the same engine as Page view) in a hidden
  // area that only shows when printing, then hand it to the device's "save as PDF".
  // o.changed: a screenplay with locked pages, only the pages this revision changed.
  async function exportPdf(bookId, o) {
    const [book, chapters] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    if (!book) return;
    // A colored page is for reading on a screen; a printer needs plain white pages.
    const paper = await getPaper();
    let keepPaper = false;
    if (paper && paper.k !== 'white') {
      const v = await actionSheet('Page color in the PDF', [
        { label: paper.name, sub: 'For reading on a screen', icon: 'pages', value: 'color' },
        { label: 'White', sub: 'For printing, or for Amazon KDP', icon: 'pages', value: 'white' }]);
      if (!v) return;
      keepPaper = v === 'color';
    }
    const old = document.getElementById('print-root'); if (old) old.remove();
    const oldStyle = document.getElementById('print-page'); if (oldStyle) oldStyle.remove();
    const s = kindOf(book) === 'screenplay' ? Object.assign(Fmt.settings(book), { page: 'letter' }) : Fmt.settings(book);
    const P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    const root = h('div', { id: 'print-root', class: keepPaper ? 'keep-paper' : null });
    document.body.append(root);
    const bleed = s.bleed && kindOf(book) !== 'screenplay' ? 0.125 : 0;   // KDP: +0.125" wide, +0.25" tall
    document.head.append(h('style', { id: 'print-page' }, '@page { size: ' + (P.w + bleed) + 'in ' + (P.h + 2 * bleed) + 'in; margin: 0; }'));
    toast('Making your PDF…');
    savedAuthor = (await DB.getSetting('authorName')) || '';
    if (kindOf(book) !== 'screenplay') await loadPictures(book, await DB.bookChapters(book.id));
    const L = kindOf(book) === 'screenplay' ? scriptPaginator(book, root, { scale: 1 }) : paginator(book, root, { scale: 1 });
    root.style.setProperty('--pv-font', L.font);
    await L.fontsReady();
    await L.run(L.steps(chapters));
    if (o && o.changed) {
      for (const p of L.pages) if (p.title || !p.item.querySelector('.spp-rev')) p.item.remove();
      if (!root.children.length) { root.remove(); toast('No page has changed since this revision started.'); return; }
    }
    hideToast();
    const name = safeName(book.title);
    const oldTitle = document.title;
    document.title = book.title; // becomes the PDF's title
    setTimeout(() => { document.title = oldTitle; }, 60000);
    if (self.AndroidApp && AndroidApp.printPdf) {
      AndroidApp.printPdf(name, P.w + bleed, P.h + 2 * bleed);   // Android's print screen: choose "Save as PDF"
    } else if (self.WriterDesktop && WriterDesktop.printPdf) {
      const ok = await WriterDesktop.printPdf(name);
      if (ok) toast('PDF saved.');
    } else {
      window.print();
    }
  }

  async function exportManuscript(bookId) {
    let book = await DB.getBook(bookId);
    if (!book) return;
    const d = Fmt.details(book);
    if (!d.author || !d.contact) {
      const ok = await confirmBox({ title: 'Your name and contact details', message: isArticle(book) ? 'The first page of an article you send to an editor has your name, address, email and phone in the top corner, and your byline under the headline. Add them now? (You can also skip this.)' : 'A manuscript\'s first page has your name, address, email and phone, so agents can reach you. Add them now? (You can also skip this.)', ok: 'Add them' });
      if (ok) { await bookDetails(bookId); book = await DB.getBook(bookId); }
    }
    const chapters = await DB.bookChapters(bookId);
    download(safeName(book.title) + (isArticle(book) ? ' - submission.docx' : ' - manuscript.docx'), Docx.manuscript(book, chapters, { author: Fmt.details(book).author || (await DB.getSetting('authorName')), article: isArticle(book) }), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  }

  async function exportEpub(bookId) {
    const [book, chapters, saved] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId), DB.getSetting('authorName')]);
    if (!book) return;
    let author = Fmt.details(book).author;
    if (!author) {
      author = await askText({ title: 'Author name for the ebook', value: saved || '', placeholder: 'Your name or pen name', ok: 'Make ebook', allowEmpty: true });
      if (author == null) return;
      await DB.setSetting('authorName', author);
      if (author) await DB.updateBook(bookId, { details: { author }, quiet: true });
    }
    if (chapters.some((c) => Fmt.parse(c.body || '').some((b) => b.kind === 'pic' && /^(page|edge|spread|half)$/.test(b.size)))) {
      const v = await actionSheet('Which kind of ebook?', [
        { label: 'Fixed pages', sub: 'Every page looks exactly like Page view. Best for picture books on Kindle and Apple Books', icon: 'pages', value: 'fixed' },
        { label: 'Flowing text', sub: 'Readers can change the text size. Best when it is mostly words', icon: 'book', value: 'flow' }]);
      if (!v) return;
      if (v === 'fixed') { await exportFixedEpub(await DB.getBook(bookId), chapters, author); return; }
    }
    download(safeName(book.title) + '.epub', Books.epub(book, chapters, author, await loadPictures(book, chapters), await getPaper().then((p) => (p ? [p.bg, p.fg] : null))), 'application/epub+zip');
  }

  // Characters and places brought in from a Scrivener project become vault entries (unless they exist).
  async function addImportedEntries(entries) {
    if (!entries || !entries.length) return 0;
    const have = new Set((await DB.listNoteMeta()).map((m) => m.title.toLowerCase()));
    let n = 0;
    for (const e of entries) {
      if (!e.title || have.has(e.title.toLowerCase())) continue;
      await DB.createNote({ title: e.title, type: e.type, body: e.body || TYPES[e.type].template });
      have.add(e.title.toLowerCase()); n++;
    }
    if (n) setTimeout(() => toast('Also added ' + plural(n, 'character or place', 'characters and places') + ' to your vault.'), 3500);
    return n;
  }
  // A Scrivener project: a zipped .scriv folder (any device) or the .scriv folder itself (computers).
  async function importScrivener() {
    const canFolder = 'webkitdirectory' in document.createElement('input') && !self.AndroidApp;
    const how = canFolder ? await actionSheet('Import a Scrivener project', [
      { label: 'Choose the project folder (.scriv)', sub: 'On Windows it is a folder ending in .scriv. On a Mac, zip it first (right-click › Compress).', icon: 'upload', value: 'folder' },
      { label: 'Choose a zipped project (.zip)', icon: 'upload', value: 'zip' }]) : 'zip';
    if (!how) return;
    if (how === 'zip') {
      if (!canFolder) toast('Pick the project as a .zip file (zip the .scriv folder on your computer first).');
      const f = await pickFile('.zip,application/zip');
      if (f) openDocument(f.name.replace(/\.zip$/i, '') + '.zip', new Uint8Array(await f.arrayBuffer()));
      return;
    }
    const files = await new Promise((resolve) => {
      const inp = h('input', { type: 'file', style: 'display:none' });
      inp.webkitdirectory = true;
      inp.addEventListener('change', () => { resolve([...inp.files]); inp.remove(); });
      inp.addEventListener('cancel', () => { resolve(null); inp.remove(); });
      document.body.append(inp); inp.click();
    });
    if (!files || !files.length) return;
    const byPath = new Map(files.map((f) => [f.webkitRelativePath || f.name, f]));
    let doc;
    try { doc = await Books.fromScrivener([...byPath.keys()], (p) => byPath.get(p).text()); } catch (e) { toast(e.message); return; }
    if (!doc.chapters.length) doc.chapters = [{ title: 'Chapter 1', body: '' }];
    const b = await DB.createBookFrom(doc.title, doc.chapters, doc.kind);
    await addImportedEntries(doc.entries);
    replace(bookHash(b.id));
    toast('Imported "' + doc.title + '": ' + plural(doc.chapters.length, 'chapter') + '.');
  }

  // Pictures in a Word file become vault entries, like pictures added with Format → Picture.
  async function importPictures(doc, book) {
    if (!doc.pictures || !doc.pictures.length) return 0;
    const taken = new Set((await DB.listNoteMeta()).map((m) => m.title.toLowerCase()));
    let n = 0, no = 0;
    for (const p of doc.pictures) {
      let image = null, title;
      try { image = await resizeImage(new Blob([p.bytes], { type: p.type }), 1800); } catch (e) { doc.missed.push('a picture that wouldn\'t open'); }
      do { title = (doc.title || 'Word file').replace(/[\]|[]/g, ' ').trim() + ' picture ' + (++no); } while (taken.has(title.toLowerCase()));
      for (const c of doc.chapters) {
        c.body = image ? c.body.split(p.key).join(title) : c.body.split('\n').filter((l) => l.indexOf(p.key) < 0).join('\n');
      }
      if (!image) continue;
      const e = await DB.createNote({ title, type: 'thing', body: 'A picture for the book.', world: book ? worldOf(book) : '' });
      await DB.updateNote(e.id, { image }); taken.add(title.toLowerCase()); n++;
    }
    return n;
  }

  // Open a document (Word, ePub, text, Markdown) as a new book.
  async function openDocument(name, bytes) {
    let doc;
    try { doc = await Books.read(name, bytes); } catch (e) { toast(e.message || 'Fablesmith couldn\'t open that file.'); return; }
    // Already opened this file before? Offer the copy with your edits instead of making another one.
    const key = String(name || '').toLowerCase();
    const mine = (await DB.listBooks()).filter((x) => (x.source && x.source.toLowerCase() === key) || x.title === doc.title)
      .sort((a, b) => (b.updated || 0) - (a.updated || 0));
    const rv = doc.review || { changes: 0, comments: 0 };
    const fromEditor = rv.changes || rv.comments;
    const what = [rv.changes ? plural(rv.changes, 'suggested change') : '', rv.comments ? plural(rv.comments, 'comment') : ''].filter(Boolean).join(' and ');
    if (mine.length) {
      const have = mine[0];
      const v = await actionSheet('You already have "' + have.title + '"', [
        fromEditor ? { label: 'Bring in the changes and comments', sub: what + ' go into your copy for you to accept or turn down', icon: 'edit', value: 'editor' } : null,
        { label: 'Open my copy', sub: 'The one with your edits, changed ' + relTime(have.updated), icon: 'book', value: 'mine' },
        { label: 'Make a new copy from the file', sub: 'Your edited copy stays in your shelf too', icon: 'upload', value: 'new' }].filter(Boolean));
      if (!v) return;
      if (v === 'mine') { replace(bookHash(have.id)); return; }
      if (v === 'editor') { await bringInEditorCopy(have, doc, what); return; }
    }
    // Opened from the Articles shelf: it becomes an article (one piece, no chapters).
    const asArticle = parse().kind === 'article' && doc.kind !== 'screenplay';
    const pics = await importPictures(doc);
    const b = await DB.createBookFrom(doc.title, doc.chapters, asArticle ? 'article' : doc.kind, name);
    await addImportedEntries(doc.entries);
    replace(bookHash(b.id));
    const isBook = /\.epub$/i.test(name);
    if (doc.missed && doc.missed.length) {
      await openDialog((done) => [h('h2', null, 'Some things didn\'t come along'),
        h('p', null, '"' + b.title + '" is open, but Fablesmith couldn\'t bring in: ' + doc.missed.join(', ') + '.'),
        h('p', null, 'Your Word file is unchanged, so you can copy what you need from it.'),
        h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => done(true) }, 'OK'))]);
    }
    toast('Opened "' + b.title + '"' + (asArticle ? '' : ': ' + plural(doc.chapters.length, 'chapter')) + (pics ? ' and ' + plural(pics, 'picture') : '') + (fromEditor ? '. It has ' + what + ' to go through.' : '.'), isBook ? { label: 'Read it', fn: () => nav('#/ebook/' + encodeURIComponent(b.id)) } : null);
  }
  // An editor sent your Word file back with tracked changes and comments: put them into your copy.
  // Each chapter is matched by its title (or place); the old text is kept in Version history.
  async function bringInEditorCopy(book, doc, what) {
    await importPictures(doc, book);
    const mine = await DB.bookChapters(book.id);
    let theirs = doc.chapters;
    if (isArticle(book) && theirs.length > 1) {
      theirs = [{ title: book.title, body: theirs.map((c, i) => (i && c.title ? '# ' + c.title + '\n\n' : '') + c.body.trim()).join('\n\n'), notes: [].concat(...theirs.map((c) => c.notes || [])) }];
    }
    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const nameOf = (c, i) => norm(c.title || 'Chapter ' + (i + 1));
    const used = new Set();
    let updated = 0, added = 0;
    for (let i = 0; i < theirs.length; i++) {
      const t = theirs[i];
      let m = mine.find((c, k) => !used.has(c.id) && nameOf(c, k) === norm(t.title || 'Chapter ' + (i + 1)));
      if (!m && theirs.length === mine.length && !used.has(mine[i].id)) m = mine[i];
      if (isArticle(book) && !m) m = mine[0];
      if (m) {
        used.add(m.id);
        if (m.body !== t.body) { await DB.addSnapshot(m, 'before-editor'); await DB.updateChapter(m.id, { body: t.body }); updated++; }
        if (t.notes && t.notes.length) {
          const have = (await DB.getSetting('notes:' + m.id)) || [];
          const seen = new Set(have.map((n) => n.note + '\u0000' + n.text));
          await DB.setSetting('notes:' + m.id, have.concat(t.notes.filter((n) => !seen.has(n.note + '\u0000' + n.text))));
        }
      } else {
        const c = await DB.createChapter(book.id, t.title || 'Chapter ' + (mine.length + added + 1));
        await DB.updateChapter(c.id, { body: t.body });
        if (t.notes && t.notes.length) await DB.setSetting('notes:' + c.id, t.notes);
        added++;
      }
    }
    replace(bookHash(book.id));
    toast('Brought in ' + what + (added ? ', and ' + plural(added, 'new chapter') : '') + '. Open a chapter to go through them; its old text is in Version history.');
  }
  async function pickDocument() {
    const f = await pickFile('.docx,.pdf,.epub,.txt,.md,.markdown,.zip,.fountain,.fdx,application/zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/epub+zip,text/plain,text/markdown');
    if (f) openDocument(f.name, new Uint8Array(await f.arrayBuffer()));
  }
  // Files handed over by the phone ("Open with", "Share") or the computer ("Open with").
  function fromBase64(b64) { const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  self.__writerOpenFile = (name, b64) => openDocument(name, fromBase64(b64));
  async function checkHandedFile() {
    try {
      if (self.AndroidApp && AndroidApp.takePendingFile) {
        const j = AndroidApp.takePendingFile();
        if (j) { const f = JSON.parse(j); await openDocument(f.name, fromBase64(f.data)); }
      } else if (self.WriterDesktop && WriterDesktop.takePendingFile) {
        const f = await WriterDesktop.takePendingFile();
        if (f) await openDocument(f.name, fromBase64(f.data));
      }
    } catch (e) { console.error(e); }
  }
  self.__writerCheckFile = checkHandedFile;

  // Books <-> Articles. Chapters join into one piece (each title becomes a heading) when it becomes an article.
  async function moveKind(b, kind) {
    const chapters = await DB.bookChapters(b.id);
    if (kind === 'article' && chapters.length > 1) {
      const ok = await confirmBox({ title: 'Make "' + b.title + '" an article?', message: 'Its ' + chapters.length + ' chapters join into one piece, and each chapter title becomes a heading in the text. Version history keeps the chapters as they were.', ok: 'Make it an article' });
      if (!ok) return;
      for (const c of chapters) await DB.addSnapshot({ id: c.id, book_id: b.id, title: c.title, body: c.body }, 'before-move').catch(() => {});
      const body = chapters.map((c, i) => (i && c.title ? '# ' + c.title + '\n\n' : '') + c.body.trim()).join('\n\n');
      await DB.updateChapter(chapters[0].id, { title: b.title, body });
      for (const c of chapters.slice(1)) await DB.deleteChapter(c.id);
    } else if (kind === 'article' && chapters[0]) {
      await DB.updateChapter(chapters[0].id, { title: b.title });
    }
    await DB.updateBook(b.id, { kind });
    toast('"' + b.title + '" is now in ' + (kind === 'article' ? 'Articles.' : 'Books.'), { label: 'Go there', fn: () => nav(kind === 'article' ? '#/articles' : '#/books') });
    route();
  }

  async function exportBook(bookId, kind) {
    const [book, chapters] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    if (!book) return;
    const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (kind === 'docx' || kind === 'review') {
      // Notes and unfinished suggested changes: ask whether this copy is for an editor.
      const notes = new Map();
      for (const c of chapters) { const n = (await DB.getSetting('notes:' + c.id)) || []; if (n.length) notes.set(c.id, n); }
      const pending = chapters.some((c) => Fmt.hasChanges(c.body));
      if (kind === 'docx' && (notes.size || pending)) {
        const v = await actionSheet('Which Word copy?', [
          { label: 'Copy for an editor or beta reader', sub: 'Your notes as Word comments' + (pending ? ', suggested changes still marked' : '') + ', and Track Changes switched on', icon: 'edit', value: 'review' },
          { label: 'Clean copy', sub: 'No notes' + (pending ? ', suggested changes accepted' : ''), icon: 'word', value: 'docx' }]);
        if (!v) return;
        kind = v;
      }
      if (kind === 'review') {
        const author = Fmt.details(book).author || (await DB.getSetting('authorName')) || 'Author';
        if (download(safeName(book.title) + ' - for review.docx', Docx.build(book, chapters, { review: { author, notes }, pics: await loadPictures(book, chapters) }), DOCX)) toast('Made a copy for review. When it comes back with changes, open it in Fablesmith and choose "Bring in the changes and comments".');
      } else download(safeName(book.title) + '.docx', Docx.build(book, chapters, { pics: await loadPictures(book, chapters) }), DOCX);
    } else {
      let out = book.title + '\n';
      if (isArticle(book)) { const d = Fmt.details(book); out += (d.subtitle ? d.subtitle + '\n' : '') + (d.author ? 'By ' + d.author + '\n' : '') + '\n' + chapters.map((c) => Fmt.accept(c.body)).join('\n\n') + '\n'; }
      else chapters.forEach((c, i) => { out += '\n\n' + chapterName(c, i) + '\n\n' + Fmt.accept(c.body) + '\n'; });
      download(safeName(book.title) + '.txt', out, 'text/plain');
    }
  }

  async function libraryMenu() {
    const v = await actionSheet(APP, [
      { label: 'Open a document', sub: 'Word, PDF, ePub, text, Markdown; screenplays from Final Draft (.fdx) or Fountain', icon: 'upload', value: 'open' },
      { label: 'Import a Scrivener project', sub: 'Chapters, scenes, characters and places', icon: 'upload', value: 'scrivener' },
      { label: 'Options', sub: 'Light or dark, page markers, cursor pad', icon: 'setup', value: 'options' },
      { label: 'Goals and streaks', sub: 'Words a day, days in a row, book deadlines', icon: 'target', value: 'goals' },
      { label: 'Submissions', sub: 'Agents, publishers and magazines you sent work to', icon: 'send', value: 'subs' },
      { label: 'Trash', sub: 'Deleted books, chapters and vault entries, kept ' + DB.TRASH_DAYS + ' days', icon: 'trash', value: 'trash' },
      { label: 'Backups and sync', sub: Sync.available ? 'Automatic backups, and syncing your phone and computer' : 'Save or restore a backup file', icon: 'download', value: 'sync' },
      { label: 'About Fablesmith and updates', sub: 'Version, and checking for a new one', icon: 'book', value: 'about' },
    ]);
    if (v === 'open') {
      pickDocument();
    } else if (v === 'trash') {
      nav('#/trash');
    } else if (v === 'subs') {
      nav('#/submissions');
    } else if (v === 'scrivener') {
      importScrivener();
    } else if (v === 'goals') {
      nav('#/goals');
    } else if (v === 'options') {
      optionsMenu(null);
    } else if (v === 'sync') {
      nav('#/sync');
    } else if (v === 'about') {
      aboutMenu();
    }
  }

  // ---- Book (#/book/:id): chapter list ----
  async function showBook(id, token) {
    const [book, chapters] = await Promise.all([DB.getBook(id), DB.listChapters(id)]);
    if (stale(token)) return;
    const back = () => goBack(shelfHash(book));
    if (!book) { setBar({ title: 'Not found', back }); view.replaceChildren(h('div', { class: 'notice' }, 'This book no longer exists.')); return; }
    if (kindOf(book) === 'screenplay') { await showScriptHome(book, chapters, token); return; }
    // An article is one piece: go straight to writing it.
    if (isArticle(book)) {
      const c = chapters[0] || await DB.createChapter(book.id);
      if (stale(token)) return;
      history.replaceState({ d: depth() }, '', writeHash(c.id)); route(); return;
    }

    setBar({
      title: book.title, back,
      actions: [iconBtn('search', 'Search this book', () => { searchState.scope = book.id; nav('#/search'); }),
        iconBtn('more', 'Book options', () => bookMenu(book))],
    });
    const total = chapters.reduce((n, c) => n + c.words, 0);
    const lastCh = chapters.find((c) => c.id === book.lastChapter && !c.part);
    // Scenes: the full text is needed to find each chapter's scenes.
    const bodies = new Map((await DB.bookChapters(book.id)).map((c) => [c.id, c]));
    if (stale(token)) return;
    const people = new Map((await DB.listNoteMeta()).map((m) => [m.id, m.title]));
    const nums = numbering(chapters);
    const realChapters = chapters.filter((c) => !c.part);
    const chapterRow = (c, i) => {
      if (c.part) return h('div', { class: 'row part-row' },
        h('button', { class: 'text', onclick: () => chapterMenu(c, i, chapters.length) }, h('div', { class: 't' }, icon('book'), c.title || 'Untitled part')),
        iconBtn('more', 'Part options', () => chapterMenu(c, i, chapters.length)));
      const scenes = Scenes.list(bodies.get(c.id) || c);
      const showScenes = scenes.length > 1 || scenes.some(Scenes.hasInfo);
      return h('div', { class: 'row chapter-row' + (showScenes ? ' has-scenes' : '') },
        h('a', { class: 'text', href: writeHash(c.id), onclick: (e) => { e.preventDefault(); nav(writeHash(c.id)); } },
          h('div', { class: 't' }, h('span', { class: 'num' }, nums[i] + '.'), c.title || 'Chapter ' + nums[i]),
          h('div', { class: 'p' }, plural(c.words, 'word') + (scenes.length > 1 ? ' · ' + plural(scenes.length, 'scene') : '') + ' · edited ' + relTime(c.updated))),
        iconBtn('more', 'Chapter options', () => chapterMenu(c, i, chapters.length)),
        showScenes ? h('div', { class: 'scene-lines' }, ...scenes.map((sc) => sceneLine(sc, people, async () => { if (await editScene(c.id, sc.index)) route(); }))) : null);
    };

    // The top of the book page: cover, title, author and size, like a book's own page in Scrivener or Atticus.
    const det = Fmt.details(book), byName = det.author || (await DB.getSetting('authorName')) || '';
    if (stale(token)) return;
    const estPages = Math.max(1, Math.round(Fmt.estimatePages(Fmt.settings(book), total)));
    const openDetails = async () => { if (await bookDetails(book.id)) route(); };
    view.replaceChildren(
      h('div', { class: 'book-head' },
        h('button', { class: 'bh-cover' + (det.cover ? '' : ' blank'), title: 'Cover maker', 'aria-label': 'Cover maker', onclick: () => nav('#/cover/' + encodeURIComponent(book.id)) },
          det.cover ? h('img', { src: det.cover, alt: '' }) : h('span', null, book.title)),
        h('div', { class: 'bh-info' },
          h('h1', { class: 'bh-title' }, book.title),
          byName ? h('div', { class: 'bh-author' }, 'by ' + byName) : h('button', { class: 'bh-add', onclick: openDetails }, '+ Add the author and details'),
          h('div', { class: 'bh-stats' }, plural(realChapters.length, 'chapter') + ' · ' + plural(total, 'word') + ' · about ' + plural(estPages, 'page')),
          lastCh ? h('button', { class: 'continue', onclick: () => nav(writeHash(lastCh.id)) },
            h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, lastCh.title || 'Untitled chapter')), icon('next')) : null)),
      h('div', { class: 'book-tools' },
        h('button', { class: 'chip', onclick: () => nav('#/board/' + encodeURIComponent(book.id)) }, icon('board'), 'Outline board'),
        h('button', { class: 'chip', onclick: () => nav('#/timeline/' + encodeURIComponent(book.id)) }, icon('timeline'), 'Timeline'),
        h('button', { class: 'chip', onclick: () => nav('#/pages/' + encodeURIComponent(book.id)) }, icon('pages'), 'Page view'),
        h('button', { class: 'chip', onclick: () => nav('#/query/' + encodeURIComponent(book.id)) }, icon('note'), 'Query letter'),
        h('button', { class: 'chip', onclick: () => nav('#/submissions/' + encodeURIComponent(book.id)) }, icon('send'), 'Submissions')),
      bookGoalLine(book, total),
      h('div', { class: 'section-head' }, h('span', null, 'Chapters')),
      h('div', { class: 'list' }, ...chapters.map(chapterRow)),
      h('button', { class: 'btn fab', onclick: addChapter }, icon('plus'), 'New chapter'));

    async function addChapter() {
      const c = await DB.createChapter(id);
      nav(writeHash(c.id));
    }
    async function chapterMenu(c, i, n) {
      const what = c.part ? 'part' : 'chapter';
      const items = [{ label: 'Rename', icon: 'edit', value: 'rename' }];
      if (!c.part) items.push({ label: 'Version history', icon: 'undo', value: 'history' }, { label: 'Start a new part here', sub: 'A "Part" title page just before this chapter', icon: 'book', value: 'part' });
      if (i > 0) items.push({ label: 'Move up', icon: 'up', value: 'up' });
      if (i < n - 1) items.push({ label: 'Move down', icon: 'down', value: 'down' });
      items.push({ label: 'Delete ' + what, icon: 'trash', value: 'delete', danger: true });
      const v = await actionSheet(c.part ? (c.title || 'Part') : chapterName(c, i), items);
      if (v === 'part') {
        const t = await askText({ title: 'New part', value: 'Part ' + (chapters.filter((x) => x.part).length + 1), placeholder: 'e.g. Part One: The Fall' });
        if (t == null) return;
        const p = await DB.createChapter(book.id, t, { part: true });
        const ids = chapters.map((x) => x.id); ids.splice(i, 0, p.id);
        await DB.reorderChapters(book.id, ids); route();
      } else if (v === 'rename') {
        const t = await askText({ title: 'Rename ' + what, value: c.title, allowEmpty: !c.part });
        if (t != null) { await DB.updateChapter(c.id, { title: t }); route(); }
      } else if (v === 'history') {
        nav('#/history/' + encodeURIComponent(c.id));
      } else if (v === 'up' || v === 'down') {
        await DB.moveChapter(c.id, v === 'up' ? -1 : 1); route();
      } else if (v === 'delete') {
        if (!c.part && realChapters.length === 1) { toast('A book needs at least one chapter.'); return; }
        const ok = await confirmBox({ title: 'Delete "' + chapterName(c, i) + '"?', message: 'It moves to the Trash for ' + DB.TRASH_DAYS + ' days in case you change your mind.', ok: 'Delete', danger: true });
        if (ok) {
          const tid = await DB.deleteChapter(c.id); route();
          toast('"' + chapterName(c, i) + '" moved to the Trash.', { label: 'Undo', fn: async () => { await DB.restoreTrash(tid); route(); } });
        }
      }
    }
  }

  async function scriptMenu(b) {
    const v = await actionSheet(b.title, [
      { label: 'Page view', sub: 'Standard screenplay pages (about a minute each)', icon: 'pages', value: 'pages' },
      { label: 'Title page details', sub: 'Written by, contact details', icon: 'edit', value: 'details' },
      { label: 'Rename', icon: 'edit', value: 'rename' },
      { label: 'Add characters and places to the vault', sub: 'From character names and scene headings', icon: 'vault', value: 'vault' },
      { label: 'Story timeline', icon: 'timeline', value: 'timeline' },
      { label: 'Page goal and finish date', icon: 'target', value: 'goal' },
      { label: 'Add a part', sub: 'For an act, an episode or a sequence', icon: 'plus', value: 'part' },
      { label: 'Production: breakdown, schedule, reports', sub: 'Scene breakdown sheets, a stripboard of shoot days, cast numbers, call sheets, a budget', icon: 'film', value: 'production' },
      { label: 'Scene numbers', sub: b.production && b.production.locked ? 'Locked: new scenes get numbers like 12A' : 'Number the scenes, lock the numbers', icon: 'list', value: 'numbers' },
      { label: 'Revisions', sub: b.production && b.production.rev ? Production.COLORS[b.production.rev.n][0] + ' revision: changes are marked with *' : 'Mark changes with * and coloured pages', icon: 'edit', value: 'revisions' },
      { label: 'Export as PDF', sub: 'Standard screenplay format', icon: 'pages', value: 'pdf' },
      { label: 'Export for Final Draft (.fdx)', sub: 'Opens in Final Draft, WriterDuet, Fade In, Highland', icon: 'download', value: 'fdx' },
      { label: 'Export as Fountain (.fountain)', sub: 'Plain-text screenplay, opens almost anywhere', icon: 'download', value: 'fountain' },
      { label: 'Delete screenplay', icon: 'trash', value: 'delete', danger: true },
    ]);
    if (v === 'pages') nav('#/pages/' + encodeURIComponent(b.id));
    else if (v === 'details') { if (await bookDetails(b.id, true)) route(); }
    else if (v === 'rename') { const t = await askText({ title: 'Rename screenplay', value: b.title }); if (t && t !== b.title) { await DB.updateBook(b.id, { title: t }); route(); } }
    else if (v === 'vault') await scriptToVault(b.id);
    else if (v === 'timeline') nav('#/timeline/' + encodeURIComponent(b.id));
    else if (v === 'goal') { if (await setBookGoal(b.id)) route(); }
    else if (v === 'part') { const parts = await DB.listChapters(b.id); const c = await DB.createChapter(b.id, 'Part ' + (parts.length + 1)); nav(writeHash(c.id)); }
    else if (v === 'production') nav('#/production/' + encodeURIComponent(b.id));
    else if (v === 'numbers') { if (await sceneNumbers(b.id)) route(); }
    else if (v === 'revisions') { if (await revisions(b.id)) route(); }
    else if (v === 'pdf') await exportPdf(b.id);
    else if (v === 'fdx' || v === 'fountain') await exportScript(b.id, v);
    else if (v === 'delete') {
      const ok = await confirmBox({ title: 'Delete "' + b.title + '"?', message: 'It moves to the Trash for ' + DB.TRASH_DAYS + ' days in case you change your mind.', ok: 'Delete', danger: true });
      if (!ok) return;
      const tid = await DB.deleteBook(b.id);
      replace('#/scripts');
      toast('"' + b.title + '" moved to the Trash.', { label: 'Undo', fn: async () => { await DB.restoreTrash(tid); route(); } });
    }
  }
  async function exportScript(bookId, kind) {
    const [book, parts] = await Promise.all([DB.getBook(bookId), DB.bookChapters(bookId)]);
    const els = parts.flatMap((c) => Script.parse(c.body));
    const d = Fmt.details(book);
    if (kind === 'fountain') {
      const head = 'Title: ' + book.title + '\nCredit: Written by\nAuthor: ' + (d.author || '') + (d.contact ? '\nContact:\n' + d.contact.split('\n').map((l) => '    ' + l).join('\n') : '') + '\n\n';
      download(safeName(book.title) + '.fountain', head + Script.serialize(els), 'text/plain');
    } else {
      download(safeName(book.title) + '.fdx', Script.toFdx(book.title, d.author, els, d.contact), 'application/xml');
    }
  }
  // Speaking characters and scene locations become vault entries (with their CAPITALS as a nickname,
  // so "MARA" in the script links to Mara).
  async function scriptToVault(bookId) {
    const parts = await DB.bookChapters(bookId);
    const els = parts.flatMap((c) => Script.parse(c.body));
    const sbook = await DB.getBook(bookId), world = worldOf(sbook);
    const metas = forBook(await DB.listNoteMeta(), sbook);
    const known = new Set(metas.flatMap((m) => [m.title, ...m.aliases]).map((x) => x.toUpperCase()));
    const nice = (t) => t.toLowerCase().replace(/(^|[\s'’-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
    let n = 0;
    for (const [name] of Script.characters(els)) if (!known.has(name)) { await DB.createNote({ title: nice(name), type: 'character', aliases: [name], body: TYPES.character.template, world }); known.add(name); n++; }
    for (const [loc] of Script.locations(els)) if (!known.has(loc)) { await DB.createNote({ title: nice(loc), type: 'place', aliases: [loc], body: TYPES.place.template, world }); known.add(loc); n++; }
    toast(n ? 'Added ' + plural(n, 'entry', 'entries') + ' to the vault.' : 'Everyone and everywhere is already in the vault.', n ? { label: 'Open vault', fn: () => nav('#/vault') } : null);
  }

  // ---- A screenplay's page: its scenes, and its parts if there is more than one ----
  async function showScriptHome(book, parts, token) {
    const full = await DB.bookChapters(book.id);
    if (stale(token)) return;
    setBar({ title: book.title, back: () => goBack('#/scripts'),
      actions: [iconBtn('search', 'Search this screenplay', () => { searchState.scope = book.id; nav('#/search'); }), iconBtn('more', 'Screenplay options', () => bookMenu(book))] });
    const scenes = [];
    let pages = 0;
    for (const c of full) {
      const els = Script.parse(c.body);
      pages += Script.estimatePages(els);
      els.forEach((e, k) => { if (e.t === 'scene') { const next = els.slice(k + 1).find((x) => x.t === 'action'); scenes.push({ c, e, next: next ? next.text : '' }); } });
    }
    const cast = Script.characters(full.flatMap((c) => Script.parse(c.body)));
    const lastCh = full.find((c) => c.id === book.lastChapter) || full[0];
    view.replaceChildren(
      lastCh ? h('button', { class: 'continue', onclick: () => nav(writeHash(lastCh.id)) },
        h('span', { class: 'si-text' }, h('small', null, 'Continue writing'), h('b', null, book.title), h('span', null, 'About ' + plural(Math.max(1, Math.round(pages)), 'page') + ' · about ' + plural(Math.max(1, Math.round(pages)), 'minute') + ' on screen')), icon('next')) : null,
      h('div', { class: 'book-tools' },
        h('button', { class: 'chip', onclick: () => nav('#/pages/' + encodeURIComponent(book.id)) }, icon('pages'), 'Page view'),
        h('button', { class: 'chip', onclick: () => nav('#/timeline/' + encodeURIComponent(book.id)) }, icon('timeline'), 'Timeline'),
        h('button', { class: 'chip', onclick: () => exportPdf(book.id) }, icon('download'), 'PDF'),
        h('button', { class: 'chip', onclick: () => exportScript(book.id, 'fdx') }, icon('download'), 'Final Draft')),
      bookGoalLine(book, full.reduce((n, c) => n + DB.words(c.body), 0)),
      cast.length ? h('div', { class: 'cast' }, h('span', { class: 'sub' }, 'Speaking parts: '), ...cast.slice(0, 12).map(([n, k]) => h('span', { class: 'chip static' }, n + ' · ' + k))) : null,
      h('div', { class: 'section-head' }, h('span', null, scenes.length ? plural(scenes.length, 'scene') : 'No scenes yet')),
      scenes.length ? h('div', { class: 'list' }, ...scenes.map((x, i) => h('a', { class: 'row scene-row', href: writeHash(x.c.id), onclick: (ev) => { ev.preventDefault(); pendingFind = { s: x.e.at, e: x.e.at }; nav(writeHash(x.c.id)); } },
        h('span', { class: 'num' }, String(i + 1)),
        h('div', { class: 'text' }, h('div', { class: 't' }, x.e.text.toUpperCase()), x.next ? h('div', { class: 'p' }, x.next) : null))))
        : h('p', { class: 'sub pad' }, 'Scene headings like "INT. KITCHEN - NIGHT" show up here as you write.'),
      parts.length > 1 ? h('div', { class: 'section-head' }, h('span', null, plural(parts.length, 'part'))) : null,
      parts.length > 1 ? h('div', { class: 'list' }, ...parts.map((c, i) => h('a', { class: 'row', href: writeHash(c.id), onclick: (ev) => { ev.preventDefault(); nav(writeHash(c.id)); } },
        h('div', { class: 'text' }, h('div', { class: 't' }, (i + 1) + '. ' + (c.title || 'Part ' + (i + 1))), h('div', { class: 'p' }, plural(c.words, 'word')))))) : null);
  }

