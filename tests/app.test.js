/* Fablesmith's own checks (copied from the website repo's tests/fable.test.js, the parts that are the app
   itself, not the website's extras). They run on every push before the APK and desktop builds. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

async function openFable(page) {
  await page.goto(site.base);
  await page.waitForFunction(() => window.DB);
  await page.waitForTimeout(300);
  return 0;
}

async function until(page, fn, arg) {
  for (let i = 0; i < 100; i++) { if (await page.evaluate(fn, arg)) return; await page.waitForTimeout(100); }
  throw new Error('waited too long');
}

test('FableSmith opens cleanly with no errors or missing files', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page); await page.waitForTimeout(600);
  assert.match(await page.title(), /fablesmith/i);
  assert.match(await page.textContent('#view'), /What are you writing\?/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('FableSmith makes a real Word file and e-book', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  await openFable(page);
  const sig = await page.evaluate(async () => {
    const bk = await DB.createBookFrom('Legend', [{ title: 'One', body: '# The Shore\nThe tide came in **black**.' }]);
    const chs = await DB.listChapters(bk.id), book = await DB.getBook(bk.id);
    const d = Docx.build(book, chs), e = Books.epub(book, chs, 'R. D. Ashley');
    const s = (u) => String.fromCharCode(u[0], u[1]);
    return [s(d), d.length > 1000, s(e), new TextDecoder().decode(e.slice(30, 58))];
  });
  assert.deepEqual(sig, ['PK', true, 'PK', 'mimetypeapplication/epub+zip']);
  await ctx.close();
});

test('Show formatting: bold, italics and headings look finished while the chapter keeps its marks', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const id = await page.evaluate(async () => {
    const bk = await DB.createBook('Formatting'); const ch = await DB.createChapter(bk.id || bk, 'One');
    await DB.createNote({ title: 'Kael', type: 'character' });
    await DB.updateChapter(ch.id || ch, { body: '# The Gate\nKael saw **the old** gate and _ran_.\n> A quote\nLast line.' });
    return ch.id || ch;
  });
  await page.goto(site.base + '#/write/' + encodeURIComponent(id));
  await page.waitForSelector('.rich-ed .rb');
  const ed = '.rich-ed';
  // Shown finished: no marks on the page, real heading, bold and italics.
  assert.equal(await page.textContent(ed + ' .rb-h1'), 'The Gate');
  assert.equal(await page.textContent(ed + ' b'), 'the old');
  assert.equal(await page.textContent(ed + ' i'), 'ran');
  assert.ok(!(await page.textContent(ed)).includes('**'), 'no ** on the page');
  assert.ok(await page.evaluate(() => CSS.highlights.has('fs-lk-character')), 'vault names still light up');
  // Typing: closing ** makes bold, "# " makes a heading, the text is saved with its marks.
  await page.click(ed + ' .rb:last-child'); await page.keyboard.press('End');
  await page.keyboard.type(' More **bold** text');
  await page.keyboard.press('Enter'); await page.keyboard.type('# New head');
  await page.keyboard.press('Enter'); await page.keyboard.type('After.');
  const want = '# The Gate\nKael saw **the old** gate and _ran_.\n> A quote\nLast line. More **bold** text\n# New head\nAfter.';
  assert.equal(await page.evaluate(() => document.querySelector('.rich-ed').value), want);
  assert.equal(await page.textContent(ed + ' .rb-h1 >> nth=1'), 'New head');
  // Backspace at the start of a heading makes it a normal line; Ctrl+Z brings it back.
  await page.keyboard.press('ArrowUp'); await page.keyboard.press('Home'); await page.keyboard.press('Backspace');
  assert.ok((await page.evaluate(() => document.querySelector('.rich-ed').value)).includes('\nNew head\n'));
  await page.keyboard.press('Control+z');
  assert.equal(await page.evaluate(() => document.querySelector('.rich-ed').value), want);
  // Ctrl+B on a selection
  await page.evaluate(() => { const ta = document.querySelector('.rich-ed'); ta.focus(); const i = ta.value.indexOf('After'); ta.setSelectionRange(i, i + 5); });
  await page.keyboard.press('Control+b');
  assert.ok((await page.evaluate(() => document.querySelector('.rich-ed').value)).endsWith('**After**.'));
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(async (id) => (await DB.getChapter(id)).body, id), want.replace('After.', '**After**.'), 'saved with its marks');
  // Options > Show formatting: Off goes back to the marks.
  await page.evaluate(() => DB.setSetting('richText', false));
  await page.goto(site.base + '#/'); await page.goto(site.base + '#/write/' + encodeURIComponent(id));
  await page.waitForSelector('textarea.page-text');
  assert.ok((await page.inputValue('textarea.page-text')).startsWith('# The Gate'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Worlds: a book links only to its world\'s vault entries and Shared ones; series show in the library', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const a = await DB.createBook('Terra One'), s = await DB.createBook('Space Saga'), l = await DB.createBook('Loose Pages');
    const A = a.id || a, S = s.id || s, L = l.id || l;
    await DB.updateBook(A, { world: "Terra Max'ia", series: { name: 'Terra Chronicles', num: 1 } });
    await DB.updateBook(S, { world: 'Starfall' });
    const out = {};
    for (const [k, id] of [['A', A], ['S', S], ['L', L]]) { const c = await DB.createChapter(id, 'One'); out[k] = c.id || c; await DB.updateChapter(out[k], { body: 'Mara met Kael at the Gate.' }); }
    await DB.createNote({ title: 'Mara', type: 'character', world: "Terra Max'ia" });
    await DB.createNote({ title: 'Kael', type: 'character', world: 'Starfall' });
    await DB.createNote({ title: 'Gate', type: 'place' });
    return out;
  });
  const linked = async (id) => {
    await page.goto(site.base + '#/write/' + encodeURIComponent(id));
    await page.reload();
    await page.waitForSelector('.appears .chip');
    await page.waitForTimeout(600);
    return page.evaluate(() => [...document.querySelectorAll('.appears .chip')].map((x) => x.textContent.split(' ·')[0]).sort());
  };
  assert.deepEqual(await linked(ids.A), ['Gate', 'Mara'], 'Terra book: its world + Shared');
  assert.deepEqual(await linked(ids.S), ['Gate', 'Kael'], 'Starfall book: its world + Shared');
  assert.deepEqual(await linked(ids.L), ['Gate', 'Kael', 'Mara'], 'a book with no world links to everything, as before');
  await page.goto(site.base + '#/vault'); await page.waitForSelector('.world-chips');
  await page.click(".world-chips .chip:has-text('Starfall')");
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#view .list .row .t')].map((x) => x.firstChild.textContent)), ['Kael']);
  await page.goto(site.base + '#/books'); await page.waitForSelector('.series-line');
  assert.ok((await page.textContent('.card:has-text("Terra One") .series-line')).includes('Terra Chronicles · Book 1'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Scenes and parts: scene cards stay with their scene, parts show as title pages', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const bk = await DB.createBook('Scenes Book'); const B = bk.id || bk;
    const ch = (await DB.listChapters(B))[0] || await DB.createChapter(B, 'One');
    await DB.updateChapter(ch.id, { title: 'The Gate', body: 'Kael reached the gate at dawn.\n* * *\nMara watched from the tower, counting guards.\n* * *\nNight fell over the camp.' });
    const c2 = await DB.createChapter(B, 'The Fall');
    await DB.createNote({ title: 'Mara', type: 'character' });
    return { B, c1: ch.id, c2: c2.id || c2 };
  });
  // Book page lists the scenes; give scene 2 a card.
  await page.goto(site.base + '#/book/' + encodeURIComponent(ids.B)); await page.reload();
  await page.waitForSelector('.scene-line');
  assert.equal(await page.locator('.scene-line').count(), 3);
  await page.click('.scene-line >> nth=1');
  await page.fill('dialog input[aria-label="Scene title"]', 'Watching the guards');
  await page.click('dialog .chip:has-text("First draft")');
  await page.selectOption('dialog select', { label: 'Mara' });
  await page.click('dialog .btn:has-text("Save")');
  await page.waitForSelector('.scene-line:has-text("Watching the guards")');
  assert.ok((await page.textContent('.scene-line >> nth=1')).includes('Mara'));
  // A part before chapter 2: a header, left out of chapter numbers.
  await page.click('.chapter-row >> nth=1 >> button[aria-label="Chapter options"]');
  await page.click('text=Start a new part here');
  await page.fill('dialog input', 'Part Two: The Fall'); await page.keyboard.press('Enter');
  await page.waitForSelector('.part-row');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#view .list > .row > .text .t')].map((x) => x.textContent)), ['1.The Gate', 'Part Two: The Fall', '2.The Fall']);
  // Writing: a new scene break before scene 2 keeps the card on its scene.
  await page.goto(site.base + '#/write/' + encodeURIComponent(ids.c1)); await page.reload();
  await page.waitForSelector('.scene-item');
  await page.evaluate(() => { const ta = document.querySelector('.page-text'); ta.focus(); ta.setSelectionRange(ta.value.indexOf('at dawn.') + 8, ta.value.indexOf('at dawn.') + 8); });
  await page.keyboard.press('Enter'); await page.keyboard.type('Inside, it was dark.');
  await page.evaluate(() => { const ta = document.querySelector('.page-text'); const i = ta.value.indexOf('Inside'); ta.setSelectionRange(i, i); });
  await page.click('text=New scene here');
  await page.waitForFunction(() => document.querySelectorAll('.scene-item').length === 4);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.scene-item .ct')].map((x) => x.textContent)),
    ['Kael reached the gate at dawn.', 'Inside, it was dark.', 'Watching the guards', 'Night fell over the camp.']);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.chap-part')].map((x) => x.textContent)), ['Part Two: The Fall']);
  await page.click('.scene-item >> nth=3 >> .si-go');
  assert.equal(await page.evaluate(() => { const ta = document.querySelector('.page-text'); return ta.value.slice(ta.selectionStart, ta.selectionStart + 10); }), 'Night fell');
  // Word and e-book files carry the part as its own page.
  await page.waitForTimeout(1200);
  const files = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B);
    const d = Docx.build(book, chs), e = Books.epub(book, chs, 'R. D. Ashley');
    return [d.length > 1000, e.length > 1000, chs.map((c) => (c.part ? 'PART:' : '') + c.title)];
  }, ids.B);
  assert.deepEqual(files, [true, true, ['The Gate', 'PART:Part Two: The Fall', 'The Fall']]);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Facts that change over time: the entry beside the page shows facts as they stand in that chapter', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const b1 = await DB.createBook('Saga One'), b2 = await DB.createBook('Saga Two');
    const B1 = b1.id || b1, B2 = b2.id || b2;
    await DB.updateBook(B1, { series: { name: 'Saga', num: 1 } }); await DB.updateBook(B2, { series: { name: 'Saga', num: 2 } });
    const c = [];
    for (const t of ['One', 'Two', 'Three']) { const x = await DB.createChapter(B1, t); c.push(x.id || x); await DB.updateChapter(x.id || x, { body: 'Kael waited.' }); }
    const d = await DB.createChapter(B2, 'Return'); await DB.updateChapter(d.id || d, { body: 'Kael returned.' });
    await DB.createNote({ title: 'Kael', type: 'character', body: 'Hair: black\nAge: 30' });
    return { c, d: d.id || d };
  });
  const factsIn = async (chId) => {
    await page.goto(site.base + '#/write/' + encodeURIComponent(chId)); await page.reload();
    await page.click('.appears .chip:has-text("Kael")');
    await page.waitForSelector('.facts-now dl');
    return page.evaluate(() => document.querySelector('.facts-now').innerText.replace(/\n+/g, ' | '));
  };
  // Add the change from chapter Two through the entry beside the page.
  await factsIn(ids.c[1]);
  await page.click('text=Add a change');
  await page.fill('dialog input[aria-label="What changes"]', 'Hair');
  await page.fill('dialog input[aria-label="What it becomes"]', 'white');
  await page.click('dialog .btn:has-text("Add")');
  await page.waitForSelector('.facts-now .since');
  assert.equal(await factsIn(ids.c[0]), 'In this chapter | Hair | black | Age | 30');
  assert.equal(await factsIn(ids.c[2]), 'In this chapter | Hair | white (since Two) | Age | 30');
  assert.equal(await factsIn(ids.d), 'In this chapter | Hair | white (since Saga One, Two) | Age | 30', 'carries into the next book of the series');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('AI help: own key stays in the browser; Describe later, continuity, new names and summary use the book', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  const sent = [];
  await ctx.route('https://api.anthropic.com/**', async (route) => {
    const body = JSON.parse(route.request().postData());
    sent.push({ key: route.request().headers()['x-api-key'], body });
    const p = JSON.stringify(body.messages);
    const text = /three different versions/.test(p) ? '["The hall was cold.", "Torches guttered along the hall.", "Dust hung in the hall."]'
      : /contradicts/.test(p) ? '[{"quote": "Mara\'s blue eyes", "problem": "The vault says her eyes are green."}]'
        : /not in the vault yet/.test(p) ? '[{"name": "Iron Keep", "type": "place", "facts": ["Walls: black stone"]}, {"name": "Mara", "type": "character", "facts": []}]'
          : 'Kael enters the keep and meets Mara.';
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ content: [{ type: 'text', text }] }) });
  });
  await openFable(page);
  const id = await page.evaluate(async () => {
    const bk = await DB.createBook('AI Book'); const B = bk.id || bk;
    const ch = (await DB.listChapters(B))[0] || await DB.createChapter(B, 'One');
    await DB.updateChapter(ch.id, { title: 'The Keep', body: 'Kael walked into the Iron Keep. [DESCRIBE PLACE, INSIDE — what does it smell like?] He saw Mara\'s blue eyes.' });
    await DB.createNote({ title: 'Mara', type: 'character', body: 'Eyes: green' });
    return ch.id;
  });
  await page.goto(site.base + '#/write/' + encodeURIComponent(id)); await page.reload();
  await page.waitForSelector('button[aria-label="AI help"]');
  // Not connected yet: asking for help opens AI settings; the pasted key stays in this browser.
  await page.click('button[aria-label="AI help"]'); await page.click('text=Check continuity');
  await page.fill('dialog input[aria-label="AI key"]', 'sk-ant-test-key-1234567890');
  await page.click('dialog .btn:has-text("Save key")');
  await page.waitForSelector('.ai-finding');
  assert.ok((await page.textContent('.ai-finding')).includes('green'));
  assert.ok(JSON.stringify(sent[0].body).includes('Eyes: green'), 'the AI is told the vault facts');
  await page.click('.ai-finding');
  await page.waitForFunction(() => { const t = document.querySelector('.page-text'); return t.value.slice(t.selectionStart, t.selectionEnd) === 'Mara\'s blue eyes'; });
  // Describe later: three versions, pick one, it goes in the chapter.
  await page.evaluate(() => { const t = document.querySelector('.page-text'); t.focus(); const i = t.value.indexOf('[DESCRIBE') + 3; t.setSelectionRange(i, i); });
  await page.click('button[aria-label="AI help"]'); await page.click('text=Fill this Describe later');
  await page.click('.ai-btn'); await page.waitForSelector('.ai-option');
  assert.equal(await page.locator('.ai-option').count(), 3);
  await page.click('.ai-option >> nth=1'); await page.click('dialog .btn:has-text("Put it in my chapter")');
  await page.waitForFunction(() => document.querySelector('.page-text').value.includes('Torches guttered along the hall.'));
  // New names: only ones not in the vault, added to the vault.
  await page.click('button[aria-label="AI help"]'); await page.click('text=Find new names for the vault');
  await page.waitForSelector('.ai-pick');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.ai-pick b')].map((x) => x.textContent)), ['Iron Keep']);
  await page.click('dialog .btn:has-text("Add to vault")');
  await until(page, async () => (await DB.listNoteMeta()).some((m) => m.title === 'Iron Keep'));
  // Summary goes to the outline board.
  await page.click('button[aria-label="AI help"]'); await page.click('text=Summarize this chapter');
  await page.waitForSelector('dialog input'); await page.keyboard.press('Enter');
  await until(page, async (id) => (await DB.getChapter(id)).summary === 'Kael enters the keep and meets Mara.', id);
  // The key is never in the synced settings or backups.
  assert.equal(await page.evaluate(async () => JSON.stringify(await DB.exportAll ? await DB.exportAll() : {}).includes('sk-ant-test')), false);
  assert.deepEqual([...new Set(sent.map((x) => x.key))], ['sk-ant-test-key-1234567890']);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Book design: chapter labels, drop caps, small caps, ornaments and part pages in Page view, ebook and Word', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const B = await page.evaluate(async () => {
    const bk = await DB.createBook('Design Book'); const B = bk.id || bk;
    const chs = await DB.listChapters(B);
    const text = 'Kael reached the gate at dawn, when the frost still clung to the iron bars. ';
    await DB.updateChapter(chs[0].id, { title: 'The Gate', body: text + '\n* * *\n' + text });
    await DB.createChapter(B, 'Part Two: The Fall', { part: true });
    const c2 = await DB.createChapter(B, 'The Fall'); await DB.updateChapter(c2.id || c2, { body: '“Run,” she said. ' + text });
    await DB.updateBook(B, { format: { page: 'trade', theme: 'fantasy', chapterLabel: 'word', dropCap: true, smallCaps: true, ornament: 'fleuron', view: 'scroll' } });
    return B;
  });
  await page.goto(site.base + '#/pages/' + encodeURIComponent(B)); await page.reload();
  await page.waitForSelector('.pv-drop');
  assert.deepEqual(await page.evaluate(() => ({
    labels: [...document.querySelectorAll('.pv-chlabel')].map((x) => x.textContent),
    parts: [...document.querySelectorAll('.pv-part')].map((x) => x.textContent),
    drops: [...document.querySelectorAll('.pv-drop')].map((x) => x.textContent),
    breaks: [...document.querySelectorAll('.pv-break')].map((x) => x.textContent),
    themed: document.querySelectorAll('.pv-chapter.pvt-fantasy').length,
  })), { labels: ['Chapter One', 'Chapter Two'], parts: ['Part Two: The Fall'], drops: ['K', '“R'], breaks: ['❦'], themed: 2 });
  const files = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B);
    const unzip = async (u8, name) => { // read one stored or deflated file from the zip
      const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0;
      while (dv.getUint32(p, true) === 0x04034b50) {
        const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
        const fname = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl)), data = u8.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
        if (fname === name) return method === 0 ? new TextDecoder().decode(data) : new TextDecoder().decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        p += 30 + nl + xl + size;
      }
      return '';
    };
    const e = Books.epub(book, chs, 'R'), d = Docx.build(book, chs);
    return { ch1: await unzip(e, 'OEBPS/ch1.xhtml'), doc: await unzip(d, 'word/document.xml') };
  }, B);
  assert.ok(files.ch1.includes('<span class="chlabel">Chapter One</span>The Gate') && files.ch1.includes('<span class="drop">K</span>') && files.ch1.includes('❦'));
  assert.ok(files.doc.includes('w:dropCap="drop"') && files.doc.includes('Chapter One') && files.doc.includes('PartTitle') && files.doc.includes('❦'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Pictures in the book and the cover size calculator', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); g.fillStyle = '#5a8'; g.fillRect(0, 0, 600, 400);
    const bk = await DB.createBook('Picture Book'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    const n = await DB.createNote({ title: 'Map of Terra', type: 'thing' }); await DB.updateNote(n.id, { image: c.toDataURL('image/jpeg', 0.8) });
    await DB.updateChapter(chs[0].id, { title: 'One', body: 'Kael looked at the map.\n[PICTURE: Map of Terra | The known lands]\n' + ('Then he walked on through the long night. '.repeat(40) + '\n').repeat(40) });
    await DB.updateBook(B, { format: { page: 'trade', view: 'scroll' } });
    return { B, c: chs[0].id };
  });
  await page.goto(site.base + '#/pages/' + encodeURIComponent(ids.B)); await page.reload();
  await page.waitForSelector('.pv-pic img');
  assert.equal(await page.textContent('.pv-pic figcaption'), 'The known lands');
  // Word and ebook carry the picture as a real image file.
  const got = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B);
    const m = (await DB.listNoteMeta()).find((x) => x.title === 'Map of Terra'); const n = await DB.getNote(m.id);
    const pics = new Map([['map of terra', { src: n.image, w: 600, h: 400 }]]);
    const names = (u8) => { const out = []; const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0;
      while (dv.getUint32(p, true) === 0x04034b50) { const size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
        out.push(new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl))); p += 30 + nl + xl + size; } return out; };
    return { docx: names(Docx.build(book, chs, { pics })), epub: names(Books.epub(book, chs, 'R', pics)) };
  }, ids.B);
  assert.ok(got.docx.includes('word/media/image1.jpeg'), 'Word file has the picture');
  assert.ok(got.epub.includes('OEBPS/images/pic1.jpg'), 'ebook has the picture');
  // Cover size: KDP numbers (300 pages, cream paper: spine 0.750", 6x9 cover 13.000" x 9.250").
  await page.goto(site.base + '#/book/' + encodeURIComponent(ids.B)); await page.reload();
  await page.click('button[aria-label="Book options"]'); await page.click('text=Cover size');
  await page.waitForSelector('.cover-row');
  await page.fill('dialog input[aria-label="Page count"]', '300');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.cover-row')].map((x) => x.textContent));
  assert.ok(rows.some((r) => r.includes('0.750"')) && rows.some((r) => r.includes('13.000" × 9.250"')), rows.join(' | '));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=Download a cover template')]);
  assert.ok(dl.suggestedFilename().endsWith('cover template.png'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Picture books: pictures show on the writing page, sizes, a whole page to itself, square page sizes', { timeout: 90000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const body = 'Once upon a time there was a fox.\n[PICTURE: Fox | The fox | whole page]\nThe fox ran home.\n[PICTURE: Moon | | small]\n[PICTURE: Fox]\nThe end.';
  const ids = await page.evaluate(async (body) => {
    const pic = (col, w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, w, hh); return c.toDataURL('image/png'); };
    const bk = await DB.createBook('The Fox'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    const f = await DB.createNote({ title: 'Fox', type: 'thing' }); await DB.updateNote(f.id, { image: pic('#d60', 800, 600) });
    const m = await DB.createNote({ title: 'Moon', type: 'thing' }); await DB.updateNote(m.id, { image: pic('#eec', 400, 400) });
    await DB.updateChapter(chs[0].id, { title: 'One', body });
    await DB.updateBook(B, { format: { page: 'sq85', view: 'scroll' } });
    return { B, c: chs[0].id };
  }, body);
  // the line format: sizes and captions
  const parsed = await page.evaluate(() => [Fmt.parse('[PICTURE: Fox | The fox | whole page]')[0], Fmt.parse('[PICTURE: Moon | | small]')[0], Fmt.parse('[PICTURE: Fox | A | B]')[0], Fmt.picLine('Fox', '', 'page'), Fmt.picLine('Fox', 'Hi', 'large')]);
  assert.equal(parsed[0].size, 'page'); assert.equal(parsed[0].caption, 'The fox');
  assert.equal(parsed[1].size, 'small'); assert.equal(parsed[1].caption, '');
  assert.equal(parsed[2].size, 'large'); assert.equal(parsed[2].caption, 'A | B', 'a caption with a | that is not a size stays a caption');
  assert.equal(parsed[3], '[PICTURE: Fox | | whole page]'); assert.equal(parsed[4], '[PICTURE: Fox | Hi]');
  // the writing page shows the pictures under their lines, and the saved text is unchanged
  await page.goto(site.base + '#/write/' + encodeURIComponent(ids.c)); await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('.rb-picimg').length === 3);
  const w = await page.evaluate(() => ({ sizes: [...document.querySelectorAll('.rb-picimg')].map((i) => i.dataset.size), loaded: [...document.querySelectorAll('.rb-picimg')].every((i) => i.complete && i.naturalWidth > 0),
    value: document.querySelector('.page-text').value, smallW: document.querySelectorAll('.rb-picimg')[1].getBoundingClientRect().width, bigW: document.querySelectorAll('.rb-picimg')[2].getBoundingClientRect().width }));
  assert.deepEqual(w.sizes, ['page', 'small', 'large']); assert.ok(w.loaded);
  assert.equal(w.value, body, 'pictures add nothing to the text');
  assert.ok(w.smallW < w.bigW, 'small is smaller');
  // typing after a picture still lands in the right place
  const after = await page.evaluate(() => { const ta = document.querySelector('.page-text'); const at = ta.value.indexOf('The end.'); ta.focus(); ta.setSelectionRange(at, at); ta.setRangeText('Really. ', at, at, 'end'); ta.dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: 'x', bubbles: true })); return ta.value; });
  assert.ok(after.endsWith('Really. The end.')); assert.equal(await page.locator('.rb-picimg').count(), 3, 'pictures stay after an edit');
  // Page view: the whole-page picture is alone on its page, square pages
  await page.evaluate(async (c) => DB.updateChapter(c, { body: document.querySelector('.page-text').value }), ids.c);
  await page.goto(site.base + '#/pages/' + encodeURIComponent(ids.B)); await page.reload();
  await page.waitForSelector('.pv-pic-page img');
  const pv = await page.evaluate(() => {
    const pg = document.querySelector('.pv-pic-page').closest('.pv-page'), r = pg.getBoundingClientRect(), img = pg.querySelector('.pv-pic-page img').getBoundingClientRect();
    return { square: Math.abs(r.width - r.height) < 2, alone: pg.querySelectorAll('p.pv-p, .pv-pic').length, fill: Math.max(img.width / r.width, img.height / r.height),
      next: (() => { const all = [...document.querySelectorAll('.pv-page')], i = all.indexOf(pg); return !!all[i + 1] && all[i + 1].textContent.includes('The fox ran home') && !pg.textContent.includes('The fox ran home') && all[i - 1].textContent.includes('Once upon'); })(), small: document.querySelector('.pv-pic-small img').getBoundingClientRect().width < document.querySelector('.pv-pic-large img').getBoundingClientRect().width };
  });
  assert.ok(pv.square, 'square 8.5 × 8.5 page'); assert.equal(pv.alone, 1, 'the whole-page picture has the page to itself');
  assert.ok(pv.fill > 0.6, 'and fills it (' + pv.fill.toFixed(2) + ')'); assert.ok(pv.next, 'the story carries on on the next page'); assert.ok(pv.small);
  // Word: the whole-page picture starts a page and the text after it goes to the next; ebook: sizes kept
  const files = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B), pics = new Map();
    for (const t of ['Fox', 'Moon']) { const m = (await DB.listNoteMeta()).find((x) => x.title === t); const n = await DB.getNote(m.id); pics.set(t.toLowerCase(), { src: n.image, w: t === 'Fox' ? 800 : 400, h: t === 'Fox' ? 600 : 400 }); }
    const unzip = async (u8, name) => { const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0;
      while (dv.getUint32(p, true) === 0x04034b50) { const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
        const fname = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl)), data = u8.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
        if (fname === name) return method === 0 ? new TextDecoder().decode(data) : new TextDecoder().decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        p += 30 + nl + xl + size; } return ''; };
    const doc = await unzip(Docx.build(book, chs, { pics }), 'word/document.xml'), ep = await unzip(Books.epub(book, chs, 'R', pics), 'OEBPS/ch1.xhtml');
    const ext = [...doc.matchAll(/<wp:extent cx="(\d+)"/g)].map((m) => +m[1]);
    return { brk: (doc.match(/<w:pStyle w:val="Picture"\/><w:pageBreakBefore\/>/g) || []).length, pageAfter: doc.includes('<w:br w:type="page"/>'), ext, sect: /<w:pgSz w:w="(\d+)" w:h="(\d+)"/.exec(doc).slice(1), ep: ['pic-page', 'pic-small', 'pic-large'].map((c) => ep.includes('class="pic ' + c + '"')) };
  }, ids.B);
  assert.equal(files.brk, 1); assert.ok(files.pageAfter);
  assert.ok(files.ext[1] < files.ext[2] && files.ext[0] >= files.ext[2], 'Word sizes: small < large <= whole page ' + files.ext);
  assert.deepEqual(files.sect, ['12240', '12240'], 'Word page is 8.5 × 8.5 in');
  assert.deepEqual(files.ep, [true, true, true]);
  // the Insert picture box has a Size choice and writes the size into the line
  const sizes = await page.evaluate(() => Object.values(Fmt.PIC_SIZES).map((x) => x.label));
  assert.deepEqual(sizes, ['Small', 'Medium', 'Large', 'Half a page, words below', 'Whole page', 'Whole page, to the edges', 'Two facing pages, to the edges']);
  const pages = await page.evaluate(() => Object.keys(Fmt.PAGES));
  for (const k of ['sq85', 'sq8', 'pb810', 'pb108', 'pb118']) assert.ok(pages.includes(k), k);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Picture books: pictures to the edges, words over the picture, print bleed', { timeout: 90000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const body = 'The owl woke up.\n[PICTURE: Owl | Hoo is there? | whole page, to the edges | words over the picture, at the top]\nShe flew away.\n[PICTURE: Owl | Goodnight. | words over the picture, at the bottom]';
  const ids = await page.evaluate(async (body) => {
    const c = document.createElement('canvas'); c.width = 1000; c.height = 500; const g = c.getContext('2d'); g.fillStyle = '#235'; g.fillRect(0, 0, 1000, 500);
    const bk = await DB.createBook('The Owl'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    const n = await DB.createNote({ title: 'Owl', type: 'thing' }); await DB.updateNote(n.id, { image: c.toDataURL('image/png') });
    await DB.updateChapter(chs[0].id, { title: 'One', body });
    await DB.updateBook(B, { format: { page: 'sq85', view: 'scroll' } });
    return { B, c: chs[0].id };
  }, body);
  const p = await page.evaluate(() => [Fmt.parse('[PICTURE: Owl | Hoo | whole page, to the edges | words over the picture, at the top]')[0], Fmt.picLine('Owl', 'Hi', 'edge', 'bottom'), Fmt.parse('[PICTURE: Owl | | to the edges]')[0]]);
  assert.deepEqual([p[0].caption, p[0].size, p[0].over], ['Hoo', 'edge', 'top']);
  assert.equal(p[1], '[PICTURE: Owl | Hi | whole page, to the edges | words over the picture, at the bottom]');
  assert.equal(p[2].size, 'edge');
  const look = async () => {
    await page.goto(site.base + '#/pages/' + encodeURIComponent(ids.B)); await page.reload();
    await page.waitForSelector('.pv-pic-edge img');
    return page.evaluate(() => {
      const fig = document.querySelector('.pv-pic-edge'), pg = fig.closest('.pv-page'), r = pg.getBoundingClientRect(), i = fig.querySelector('img').getBoundingClientRect();
      const w = fig.querySelector('.pv-over').getBoundingClientRect(), all = [...document.querySelectorAll('.pv-page')], k = all.indexOf(pg);
      const box = document.querySelector('.pv-picbox'), bi = box && box.querySelector('img').getBoundingClientRect(), bw = box && box.querySelector('.pv-over-bottom').getBoundingClientRect();
      return { pw: r.width, ph: r.height, cover: Math.abs(i.left - r.left) < 1 && Math.abs(i.top - r.top) < 1 && Math.abs(i.width - r.width) < 1 && Math.abs(i.height - r.height) < 1,
        top: w.top - r.top < r.height / 3, words: fig.querySelector('.pv-over').textContent, num: getComputedStyle(pg.querySelector('.pv-num') || document.body).display,
        alone: !pg.textContent.includes('owl woke') && !pg.textContent.includes('flew away'), prev: all[k - 1].textContent.includes('owl woke'), next: all[k + 1].textContent.includes('flew away'),
        overBottom: !!box && bw.bottom <= bi.bottom + 1 && bw.top > bi.top + bi.height / 2 };
    });
  };
  const a = await look();
  assert.ok(a.cover, 'the picture covers the whole sheet'); assert.ok(a.top); assert.equal(a.words, 'Hoo is there?');
  assert.equal(a.num, 'none', 'no page number on an edge-to-edge picture');
  assert.ok(a.alone && a.prev && a.next, 'a page to itself, the story either side');
  assert.ok(a.overBottom, 'words over a smaller picture sit on its lower part');
  assert.ok(Math.abs(a.pw - a.ph) < 2, 'square without bleed');
  // print bleed: 0.125" wider and 0.25" taller, the words stay inside the trim
  await page.evaluate((B) => DB.getBook(B).then((bk) => DB.updateBook(B, { format: Object.assign({}, bk.format, { bleed: true }) })), ids.B);
  const c = await look();
  assert.ok(Math.abs(c.pw - a.pw - 12) < 1.5 && Math.abs(c.ph - a.ph - 24) < 1.5, 'bleed adds 0.125" × 0.25" (' + (c.pw - a.pw) + ', ' + (c.ph - a.ph) + ')');
  assert.ok(c.cover, 'and the picture fills the bleed too');
  // Word: the edge picture is behind the words, pinned to the page and cut to fill it; the words come first on top
  const doc = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B), m = (await DB.listNoteMeta()).find((x) => x.title === 'Owl'), n = await DB.getNote(m.id);
    const pics = new Map([['owl', { src: n.image, w: 1000, h: 500 }]]);
    const u8 = Docx.build(book, chs, { pics }); const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0;
    while (dv.getUint32(p, true) === 0x04034b50) { const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
      const fname = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl)), data = u8.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
      if (fname === 'word/document.xml') return method === 0 ? new TextDecoder().decode(data) : new TextDecoder().decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      p += 30 + nl + xl + size; } return '';
  }, ids.B);
  assert.ok(doc.includes('behindDoc="1"') && doc.includes('relativeFrom="page"'), 'anchored behind the text');
  assert.ok(doc.includes('<wp:extent cx="7772400" cy="7772400"/>'), 'the full 8.5 × 8.5 in page');
  assert.ok(/<a:srcRect l="25000" r="25000"\/>/.test(doc), 'a 2:1 picture is cut at the sides to fill a square page');
  assert.ok(doc.indexOf('behindDoc') < doc.indexOf('Hoo is there?'), 'the words come on top');
  // the Insert picture box offers the edge size and the words-over choice
  assert.deepEqual(await page.evaluate(() => [Object.keys(Fmt.PIC_SIZES), Object.keys(Fmt.OVER)]), [['small', 'medium', 'large', 'half', 'page', 'edge', 'spread'], ['top', 'bottom']]);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Picture books: one picture across two facing pages', { timeout: 90000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const body = 'The sea was wide.\n[PICTURE: Sea | Far, far away. | two facing pages, to the edges]\nThe boat came home.';
  const ids = await page.evaluate(async (body) => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 400; const g = c.getContext('2d');
    g.fillStyle = '#f00'; g.fillRect(0, 0, 800, 400); g.fillStyle = '#00f'; g.fillRect(800, 0, 800, 400);   // red left half, blue right half
    const bk = await DB.createBook('The Sea'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    const n = await DB.createNote({ title: 'Sea', type: 'thing' }); await DB.updateNote(n.id, { image: c.toDataURL('image/png') });
    await DB.updateChapter(chs[0].id, { title: 'One', body });
    await DB.updateBook(B, { format: { page: 'sq85', view: 'scroll', pageNumbers: true } });
    return { B, c: chs[0].id };
  }, body);
  const f = await page.evaluate(() => { const b = Fmt.parse('[PICTURE: Sea | | two facing pages]')[0]; return [b.size, Fmt.picLine('Sea', 'Hi', 'spread'), Fmt.picSize('spread')]; });
  assert.deepEqual(f, ['spread', '[PICTURE: Sea | Hi | two facing pages, to the edges]', 'spread']);
  const look = async () => {
    await page.goto(site.base + '#/pages/' + encodeURIComponent(ids.B)); await page.reload();
    await page.waitForSelector('.pv-spread-R img');
    return page.evaluate(async () => {
      const all = [...document.querySelectorAll('.pv-page')], L = document.querySelector('.pv-spread-L').closest('.pv-page'), R = document.querySelector('.pv-spread-R').closest('.pv-page');
      const li = all.indexOf(L), ri = all.indexOf(R);
      // what colour shows in the middle of each page (red = the left half of the picture, blue = the right)
      const colorAt = (pg) => { const img = pg.querySelector('img'), r = pg.getBoundingClientRect(), ir = img.getBoundingClientRect();
        const c = document.createElement('canvas'); c.width = 1; c.height = 1; const g = c.getContext('2d');
        const x = (r.left + r.width / 2 - ir.left) / ir.width * img.naturalWidth, y = (r.top + r.height / 2 - ir.top) / ir.height * img.naturalHeight;
        g.drawImage(img, x, y, 1, 1, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return d[0] > 200 ? 'red' : d[2] > 200 ? 'blue' : 'other'; };
      return { li, ri, even: (li + 1) % 2 === 0, next: ri === li + 1, left: colorAt(L), right: colorAt(R),
        alone: !L.textContent.match(/sea was wide|boat came/) && !R.textContent.match(/sea was wide|boat came/),
        before: all[li - 1].textContent.includes('sea was wide') || (/^\d*$/.test(all[li - 1].textContent.trim()) && all[li - 2].textContent.includes('sea was wide')), after: all[ri + 1].textContent.includes('boat came home'),
        words: L.querySelector('.pv-over') && L.querySelector('.pv-over').textContent, noNums: getComputedStyle(L.querySelector('.pv-num')).display === 'none' && getComputedStyle(R.querySelector('.pv-num')).display === 'none' };
    });
  };
  const a = await look();
  assert.ok(a.even, 'starts on a left-hand (even) page: page ' + (a.li + 1));
  assert.ok(a.next, 'the right half is on the very next page');
  assert.equal(a.left, 'red'); assert.equal(a.right, 'blue');
  assert.ok(a.alone && a.before && a.after, 'pages to themselves, the story either side ' + JSON.stringify(a));
  assert.equal(a.words, 'Far, far away.'); assert.ok(a.noNums);
  // with print bleed too
  await page.evaluate((B) => DB.getBook(B).then((bk) => DB.updateBook(B, { format: Object.assign({}, bk.format, { bleed: true }) })), ids.B);
  const c = await look();
  assert.ok(c.even && c.next && c.left === 'red' && c.right === 'blue');
  // Word: the same picture twice, left half then right half
  const doc = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B), m = (await DB.listNoteMeta()).find((x) => x.title === 'Sea'), n = await DB.getNote(m.id);
    const u8 = Docx.build(book, chs, { pics: new Map([['sea', { src: n.image, w: 1600, h: 400 }]]) }); const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0;
    while (dv.getUint32(p, true) === 0x04034b50) { const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
      const fname = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl)), data = u8.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
      if (fname === 'word/document.xml') return method === 0 ? new TextDecoder().decode(data) : new TextDecoder().decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      p += 30 + nl + xl + size; } return '';
  }, ids.B);
  const rects = [...doc.matchAll(/<a:srcRect([^/]*)\/>/g)].map((m) => m[1].trim());
  assert.deepEqual(rects, ['l="25000" r="50000"', 'l="50000" r="25000"'], 'a 4:1 picture on a square spread (2:1): cut a quarter off each side, then halves');
  assert.equal((doc.match(/behindDoc="1"/g) || []).length, 2);
  assert.ok(await page.evaluate(() => Object.keys(Fmt.PIC_SIZES).includes('spread')));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Footnotes: added from the Format menu; real footnotes in Word, pop-up notes in ebooks, notes at the chapter end in Page view', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const bk = await DB.createBook('Footnote Book'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { title: 'One', body: 'The Iron Keep[^Built in the Third Age.] stood over the river.\nMara knew its name.' });
    return { B, c: chs[0].id };
  });
  await page.goto(site.base + '#/write/' + encodeURIComponent(ids.c)); await page.reload();
  await page.waitForSelector('.page-text');
  await page.evaluate(() => { const t = document.querySelector('.page-text'); t.focus(); const i = t.value.indexOf('its name') + 2; t.setSelectionRange(i, i); });
  await page.click('button.tool:has-text("Format") >> nth=0'); await page.click('text=Footnote…');
  await page.fill('dialog input', 'Old Terran for home.'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.page-text').value.includes('its[^Old Terran for home.] name'));
  await page.waitForTimeout(1200);
  await page.goto(site.base + '#/pages/' + encodeURIComponent(ids.B)); await page.reload();
  await page.waitForSelector('.pv-note');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.pv-p, .pv-note')].map((x) => x.textContent)),
    ['The Iron Keep¹ stood over the river.', 'Mara knew its² name.', 'Notes', '¹ Built in the Third Age.', '² Old Terran for home.']);
  const got = await page.evaluate(async (B) => {
    const book = await DB.getBook(B), chs = await DB.bookChapters(B);
    const read = async (u8, name) => { const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0;
      while (dv.getUint32(p, true) === 0x04034b50) { const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
        const fname = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl)), data = u8.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
        if (fname === name) return method === 0 ? new TextDecoder().decode(data) : new TextDecoder().decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        p += 30 + nl + xl + size; } return ''; };
    const d = Docx.build(book, chs), e = Books.epub(book, chs, 'R');
    return { notes: await read(d, 'word/footnotes.xml'), doc: await read(d, 'word/document.xml'), ch1: await read(e, 'OEBPS/ch1.xhtml') };
  }, ids.B);
  assert.ok(got.notes.includes('Built in the Third Age.') && got.doc.includes('<w:footnoteReference w:id="2"/>'), 'real Word footnotes');
  assert.ok(got.ch1.includes('epub:type="noteref"') && got.ch1.includes('epub:type="footnote"'), 'ebook pop-up notes');
  assert.deepEqual(problems, []);
  await ctx.close();
});

// A book with credits, a part, a picture, a footnote, formatting, a scene break and one long chapter.
async function audioBook(page) {
  return page.evaluate(async () => {
    const bk = await DB.createBook('Black Sand'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateBook(B, { details: { author: 'Raven Ashley', subtitle: 'A Tale of Swinn' } });
    await DB.updateChapter(chs[0].id, { title: 'The Tide', body: 'The tide came in **black**.[^Swinn has black sand.]\n[PICTURE: Map | The shore]\n\n* * *\n\nAria waited by the _water_.' });
    await DB.createChapter(B, 'Part Two', { part: true });
    const c2 = await DB.createChapter(B, 'The Long Night');
    await DB.updateChapter(c2.id || c2, { body: ('Kael walked on through the long night without a word to anyone. '.repeat(30) + '\n\n').repeat(6) });
    return B;
  });
}

test('Audiobook on the website: the narration script, credits and listening time (recording is in the phone app)', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const B = await audioBook(page);
  await page.goto(site.base + '#/book/' + encodeURIComponent(B)); await page.reload();
  await page.click('button[aria-label="Book options"]'); await page.click('text=Audiobook');
  await page.waitForSelector('dialog .cover-row');
  assert.match(await page.textContent('dialog'), /works in the Fablesmith phone app/);
  assert.equal(await page.$('dialog button:has-text("Make the sound files")'), null, 'no recording on the website');
  const rows = await page.evaluate(() => [...document.querySelectorAll('dialog .cover-row')].map((x) => x.textContent));
  assert.ok(rows.some((r) => /Sound files5 \(credits \+ 3\)/.test(r)), rows.join(' | '));
  assert.ok(rows.some((r) => /Listening time, about\d+ min/.test(r)), rows.join(' | '));
  await page.fill('dialog input[aria-label="Narrated by"]', 'Mara Lee');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog button:has-text("Download the narration script")')]);
  assert.ok(dl.suggestedFilename().endsWith('narration script.txt'));
  const txt = require('fs').readFileSync(await dl.path(), 'utf8');
  assert.match(txt, /\[00 Opening credits\][\s\S]*Black Sand: A Tale of Swinn\. Written by Raven Ashley\. Narrated by Mara Lee\./);
  assert.match(txt, /\[01 Chapter 1 The Tide\][\s\S]*Chapter One\. The Tide\.\s+The tide came in black\.\s+Aria waited by the water\./);
  assert.match(txt, /\[02 Part Two\]/);
  assert.match(txt, /\[04 Closing credits\][\s\S]*The end\. You have been listening to Black Sand\./);
  assert.doesNotMatch(txt, /\[PICTURE|\[\^|\*\*|\* \* \*|_water_/, 'no marks a voice would read out');
  assert.equal(await page.evaluate(async () => (await DB.getSetting('audiobook')).narrator), 'Mara Lee', 'narrator kept for next time');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Audiobook in the phone app: every chapter recorded to its own file, in pieces the phone voice can take, and Stop works', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await page.addInitScript(() => {
    // A pretend Android app: records what it was asked to make and answers like the real one.
    const made = (window.__made = []);
    const answer = (id, ok, data) => setTimeout(() => window.__writerNative(id, ok, data), 30);
    const own = {
      syncRead: (id) => answer(id, true, ''), syncLabel: () => '', syncForget: () => true, backupPlace: () => 'Downloads', appVersion: () => '',
      takePendingFile: () => '', autoBackup: (id) => answer(id, true, 'Downloads'), speak: (id) => answer(id, true, ''), stopSpeaking() {},
      audioChapter(id, folder, name, parts, rate) {
        if (window.__stopAt === made.length) { window.__pending = id; return; }
        made.push({ folder, name, parts: JSON.parse(parts), rate }); answer(id, true, 'Downloads › Fablesmith audiobook › ' + folder);
      },
      audioStop() { if (window.__pending) { const id = window.__pending; window.__pending = 0; answer(id, false, 'stopped'); } },
    };
    window.AndroidApp = new Proxy(own, { get: (o, k) => (k in o ? o[k] : undefined) });
  });
  await openFable(page);
  const B = await audioBook(page);
  await page.goto(site.base + '#/book/' + encodeURIComponent(B)); await page.reload();
  await page.click('button[aria-label="Book options"]'); await page.click('text=Audiobook');
  await page.waitForSelector('dialog button:has-text("Make the sound files")');
  assert.match(await page.textContent('dialog'), /Records every chapter with this phone's own reading voice/);
  await page.selectOption('dialog select[aria-label="Speed"]', '0.9');
  await page.click('dialog button:has-text("Make the sound files")');
  await page.waitForFunction(() => /Done: 5 sound files/.test(document.querySelector('.audio-status').textContent));
  assert.match(await page.textContent('.audio-status'), /in Downloads › Fablesmith audiobook › Black Sand/);
  const made = await page.evaluate(() => window.__made);
  assert.deepEqual(made.map((m) => m.name), ['00 Opening credits.wav', '01 Chapter 1 The Tide.wav', '02 Part Two.wav', '03 Chapter 2 The Long Night.wav', '04 Closing credits.wav']);
  assert.ok(made.every((m) => m.folder === 'Black Sand' && m.rate === 0.9));
  const long = made[3].parts;
  assert.ok(long.length > 1 && long.every((p) => p.length <= 3000), 'the long chapter goes in pieces of 3,000 letters or fewer: ' + long.map((p) => p.length));
  assert.ok(long.every((p) => /[.!?]$/.test(p)), 'pieces end at the end of a sentence');
  assert.equal(long.join(' ').replace(/\s+/g, ' ').match(/Kael walked/g).length, 180, 'nothing lost between pieces');
  // Stop part-way: the files made so far stay, and it says so.
  await page.evaluate(() => { window.__made.length = 0; window.__stopAt = 2; });
  await page.click('dialog button:has-text("Make the sound files")');
  await page.waitForFunction(() => window.__pending);
  await page.click('dialog button:has-text("Stop")');
  await page.waitForFunction(() => /Stopped after 2 of 5 files/.test(document.querySelector('.audio-status').textContent));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Talk to type: spoken words, punctuation, vault names and commands (pretend microphone)', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await ctx.addInitScript(() => {
    class FakeRec { constructor() { window.__rec = this; } start() { window.__recOn = true; setTimeout(() => this.onstart && this.onstart(), 0); } abort() { window.__recOn = false; } stop() { window.__recOn = false; } }
    window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
    window.__say = (t, partial) => window.__rec.onresult({ resultIndex: 0, results: [{ 0: { transcript: t }, isFinal: !partial, length: 1 }] });
    SpeechSynthesis.prototype.speak = function (u) { window.__spoken = u.text; setTimeout(() => u.onend && u.onend(), 0); };
  });
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const bk = await DB.createBook('Voice Book'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { title: 'One', body: '' });
    await DB.createNote({ title: "Terra Max'ia", type: 'place' });
    return { B, c: chs[0].id };
  });
  await page.goto(site.base + '#/write/' + encodeURIComponent(ids.c)); await page.reload();
  await page.click('button[aria-label="Talk to type"]'); await page.waitForSelector('.voice-bar');
  const V = () => page.evaluate(() => document.querySelector('.page-text').value);
  await page.evaluate(() => __say('kael walked into terra maxia', true));
  assert.ok((await page.textContent('.vb-live')).includes('terra maxia'), 'words show while still talking');
  await page.evaluate(() => __say('kael walked into terra maxia period then he stopped comma listening'));
  await page.evaluate(() => __say('new paragraph quote run end quote she said'));
  assert.equal(await V(), 'Kael walked into Terra Max\'ia. Then he stopped, listening\n“Run” she said');
  await page.evaluate(() => __say('scratch that'));
  assert.equal(await V(), 'Kael walked into Terra Max\'ia. Then he stopped, listening');
  await page.evaluate(() => __say('new scene'));
  assert.ok((await V()).endsWith('\n* * *\n'));
  await page.evaluate(() => { window.__oldRec = window.__rec; __say('read it back'); });
  await page.waitForFunction(() => window.__spoken === 'Kael walked into Terra Max\'ia. Then he stopped, listening');
  // read-back stops the microphone, speaks, then listens again with a new recognizer: wait for that
  await page.waitForFunction(() => window.__rec !== window.__oldRec && window.__recOn && document.querySelector('.voice-bar:not(.voice-reading)'));
  await page.evaluate(() => __say('stop listening'));
  await page.waitForFunction(() => !document.querySelector('.voice-bar') && !window.__recOn);
  await until(page, async (id) => (await DB.getChapter(id)).body.startsWith('Kael walked into Terra Max\'ia.'), ids.c);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Talk to type: stopping during "read it back" keeps the microphone off (Stop, the microphone button, leaving the page)', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await ctx.addInitScript(() => {
    class FakeRec { constructor() { window.__rec = this; } start() { window.__recOn = true; setTimeout(() => this.onstart && this.onstart(), 0); } abort() { window.__recOn = false; setTimeout(() => this.onend && this.onend(), 0); } stop() { window.__recOn = false; setTimeout(() => this.onend && this.onend(), 0); } }
    window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
    window.__say = (t) => window.__rec.onresult({ resultIndex: 0, results: [{ 0: { transcript: t }, isFinal: true, length: 1 }] });
    // speaking takes 600 ms, so there's time to stop it; cancel() ends it like a real browser
    SpeechSynthesis.prototype.speak = function (u) { window.__u = u; window.__spoken = u.text; u.__t = setTimeout(() => u.onend && u.onend(), 600); };
    SpeechSynthesis.prototype.cancel = function () { const u = window.__u; if (u) { clearTimeout(u.__t); window.__u = null; u.onerror && u.onerror({ error: 'canceled' }); } };
  });
  await openFable(page);
  const c = await page.evaluate(async () => {
    const bk = await DB.createBook('Quiet Book'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { title: 'One', body: 'The wind rose. The door shut.' });
    return chs[0].id;
  });
  const start = async () => {
    await page.goto(site.base + '#/write/' + encodeURIComponent(c)); await page.reload();
    await page.waitForSelector('.page-text');
    await page.evaluate(() => { const t = document.querySelector('.page-text'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await page.click('button[aria-label="Talk to type"]'); await page.waitForSelector('.voice-bar');
    await page.evaluate(() => { window.__spoken = null; __say('read it back'); });
    await page.waitForSelector('.voice-reading');
    assert.equal(await page.evaluate(() => window.__recOn), false, 'listening pauses while it reads');
  };
  const off = async (how) => { await page.waitForTimeout(1000); const r = await page.evaluate(() => ({ on: !!window.__recOn, bar: !!document.querySelector('.voice-bar') })); assert.deepEqual(r, { on: false, bar: false }, how); };
  // 1. Stop on the reading bar
  await start();
  await page.click('.voice-reading button');
  await off('Stop during the reading');
  // 2. the microphone button during the reading
  await start();
  await page.click('button[aria-label="Talk to type"]');
  await off('microphone button during the reading');
  // 3. leaving the page during the reading
  await start();
  await page.evaluate(() => { location.hash = '#/'; });
  await off('left the page during the reading');
  // and without stopping it, listening comes back as before
  await start();
  await page.waitForFunction(() => window.__recOn && document.querySelector('.voice-bar:not(.voice-reading)'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Writing page fits a 360 px phone screen: no sideways scrolling, every top-bar button on screen', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 360, height: 740 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const c = await page.evaluate(async () => { const bk = await DB.createBook('A Rather Long Book Title For A Small Phone'); const chs = await DB.listChapters(bk.id || bk); await DB.updateChapter(chs[0].id, { title: 'One', body: 'Hello there.' }); return chs[0].id; });
  await page.goto(site.base + '#/write/' + encodeURIComponent(c)); await page.reload(); await page.waitForSelector('.page-text'); await page.waitForTimeout(300);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, all: [...document.querySelectorAll('.bar > *, .bar .actions > *')].map((x) => (x.getAttribute('aria-label') || x.className || x.tagName) + ':' + Math.round(x.getBoundingClientRect().left) + '+' + Math.round(x.getBoundingClientRect().width)).join(' '),
    out: [...document.querySelectorAll('.bar button, .bar a')].filter((x) => x.offsetParent && x.getBoundingClientRect().right > innerWidth + 0.5).map((x) => x.getAttribute('aria-label') || x.textContent.trim()) }));
  assert.ok(m.sw <= 360 && m.bw <= 360, 'page is ' + m.sw + ' px wide: ' + m.all);
  assert.deepEqual(m.out, [], 'buttons past the right edge');
  assert.ok(await page.evaluate(() => document.getElementById('title').getBoundingClientRect().width) >= 60, 'room left for the book title');
  // Page view and Find and replace moved into the ⋯ menu on a phone, and still work from there
  await page.click('button[aria-label="Chapter tools and options"]');
  await page.click('text=Find and replace'); await page.waitForSelector('.find-bar, [aria-label="Find"], input[placeholder^="Find"]');
  await page.keyboard.press('Escape');
  await page.click('button[aria-label="Chapter tools and options"]');
  await page.click('.sheet >> text=Page view'); await page.waitForFunction(() => location.hash.startsWith('#/pages/'));
  // on a wide screen they stay in the top bar
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(site.base + '#/write/' + encodeURIComponent(c)); await page.waitForSelector('.page-text');
  assert.ok(await page.isVisible('.bar button[aria-label="Page view"]') && await page.isVisible('.bar button[aria-label="Find and replace"]'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Dark screens: no dim gray text (small text as bright as the main text)', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1280, height: 800 } });
  const problems = watch(page, site.base);
  await ctx.addInitScript(() => { try { localStorage.setItem('writer-theme', 'dark'); } catch (e) { /* */ } });
  await openFable(page);
  const ids = await page.evaluate(async () => {
    await DB.setSetting('theme', 'dark');
    const bk = await DB.createBook('Gray Book'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { title: 'One', body: 'Some words here to count.' });
    await DB.createChapter(B);
    return { B, c: chs[0].id };
  });
  // every visible gray-ish piece of text: its brightness (with see-through settings) against the main text's
  const dim = () => page.evaluate(() => {
    const lum = (c) => { const m = c.match(/[\d.]+/g).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return { L: 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]), gray: Math.max(m[0], m[1], m[2]) - Math.min(m[0], m[1], m[2]) < 40, a: m[3] == null ? 1 : m[3] }; };
    const fg = lum(getComputedStyle(document.body).color).L, out = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!el.offsetParent || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (el.closest('.pv-page, .pv-pic, [disabled]')) continue;   // book pages are printed black on white
      let bg = null; for (let x = el; x && !bg; x = x.parentElement) { const v = getComputedStyle(x).backgroundColor; if (v && !/rgba\(0, 0, 0, 0\)|transparent/.test(v)) bg = lum(v); }
      if (bg && bg.L > 0.4) continue;   // dark text on a light surface (chips, pages) is fine
      const c = lum(getComputedStyle(el).color); let op = c.a;
      for (let x = el; x; x = x.parentElement) op *= +getComputedStyle(x).opacity;
      if (c.gray && c.L * op < fg * 0.85) out.push(el.textContent.trim().slice(0, 30) + ' (' + getComputedStyle(el).color + ', ' + op.toFixed(2) + ')');
    }
    return out;
  });
  await page.goto(site.base + '#/'); await page.reload(); await page.waitForSelector('.choice');
  assert.deepEqual(await dim(), [], 'front page');
  await page.goto(site.base + '#/write/' + encodeURIComponent(ids.c)); await page.reload(); await page.waitForSelector('.page-foot');
  await page.waitForTimeout(300);
  assert.deepEqual(await dim(), [], 'writing page');
  await page.goto(site.base + '#/book/' + encodeURIComponent(ids.B)); await page.reload(); await page.waitForTimeout(600);
  assert.deepEqual(await dim(), [], 'book page');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Revision report: book numbers, chapter table, phrases, clichés and long sentences that open the chapter', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    const bk = await DB.createBook('Report Book'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { title: 'The Gate', body: 'Kael walked to the gate. He felt the cold wind. “Run,” she hissed.\nIn the blink of an eye the gate was opened by Mara.\n* * *\nHe walked to the gate again.' });
    const c2 = await DB.createChapter(B, 'The Fall'); await DB.updateChapter(c2.id, { body: 'He walked to the gate. “Come with me,” she said.' });
    return { B, c1: chs[0].id };
  });
  await page.goto(site.base + '#/book/' + encodeURIComponent(ids.B)); await page.reload();
  await page.click('button[aria-label="Book options"]'); await page.click('text=Revision report');
  await page.waitForSelector('.rp-row');
  assert.equal(await page.locator('.rp-row').count(), 2);
  const text = await page.textContent('#view');
  assert.ok(/"walked to the" × 3/.test(text), 'repeated phrase found');
  assert.ok(text.includes('"In the blink of an eye"'), 'cliché found');
  assert.ok(/He\s*\S*\s*\d+% of sentences/.test(text.replace(/\s+/g, ' ')), 'sentence starts');
  // A cliché opens the chapter right there.
  await page.click('.rp-go:has-text("In the blink of an eye")');
  await page.waitForFunction(() => { const t = document.querySelector('.page-text'); return t && t.value.slice(t.selectionStart, t.selectionStart + 12) === 'In the blink'; });
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Screenplay production: scene numbers (locked 12A), revisions with * and colour, breakdown, schedule, reports', { timeout: 120000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  await openFable(page);
  const S = await page.evaluate(async () => {
    const bk = await DB.createBook('Night Shift', 'screenplay'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { body: 'INT. KITCHEN - NIGHT\n\nMara grabs a KNIFE. A GUNSHOT outside.\n\nMARA\nWho is there?\n\nEXT. GARDEN - DAY\n\nKael waits by the TRUCK.\n\nKAEL\nHurry.\n\nINT. KITCHEN - DAY\n\nMara cleans up.\n' });
    return { B, ch: chs[0].id };
  });
  const body = () => page.evaluate((id) => DB.getChapter(id).then((c) => c.body), S.ch);
  const menu = async (item) => { await page.goto(site.base + '#/book/' + encodeURIComponent(S.B)); await page.reload(); await page.click('button[aria-label="Screenplay options"]'); await page.click('text=' + item); };
  // Scene numbers
  await menu('Scene numbers'); await page.click('dialog[open] button:has-text("Number the scenes")');
  await until(page, (id) => DB.getChapter(id).then((c) => /#3#/.test(c.body)), S.ch);
  assert.match(await body(), /INT\. KITCHEN - NIGHT #1#[\s\S]*EXT\. GARDEN - DAY #2#/);
  await menu('Scene numbers'); await page.click('dialog[open] button:has-text("Lock the numbers")');
  await until(page, (B) => DB.getBook(B).then((b) => b.production && b.production.locked), S.B);
  await page.evaluate((id) => DB.getChapter(id).then((c) => DB.updateChapter(id, { body: c.body.replace('EXT. GARDEN', 'INT. HALL - DAY\n\nQuiet.\n\nEXT. GARDEN') })), S.ch);
  await menu('Scene numbers'); await page.click('dialog[open] button:has-text("Number the new scenes")');
  await until(page, (id) => DB.getChapter(id).then((c) => /HALL - DAY #1A#/.test(c.body)), S.ch);
  assert.match(await body(), /GARDEN - DAY #2#/, 'locked numbers stay');
  // the numbers survive the editor and go into Final Draft files
  assert.match(await page.evaluate(async (B) => { const parts = await DB.bookChapters(B); return Script.toFdx('T', 'A', parts.flatMap((c) => Script.parse(c.body))); }, S.B), /Number="1A"/);
  // Revisions
  await menu('Revisions'); await page.click('dialog[open] button:has-text("Start the Blue revision")');
  await until(page, (B) => DB.getBook(B).then((b) => b.production.rev && b.production.rev.n === 1), S.B);
  await page.evaluate((id) => DB.getChapter(id).then((c) => DB.updateChapter(id, { body: c.body.replace('Hurry.', 'Hurry up, now.') })), S.ch);
  await page.goto(site.base + '#/pages/' + encodeURIComponent(S.B)); await page.reload();
  await page.waitForSelector('.spp-rev');
  assert.equal(await page.locator('.spp-rev').count(), 1, 'only the changed line is marked');
  assert.match(await page.textContent('.spp-rev'), /HURRY UP, NOW|Hurry up, now/);
  assert.equal(await page.locator('.spp-revlabel:visible').count(), 1);
  assert.match(await page.textContent('.spp-revlabel:visible'), /BLUE REVISION/);
  assert.ok(await page.locator('.spp-sn.l', { hasText: '1A' }).count() >= 1, 'scene numbers in the margins');
  // Breakdown
  await menu('Production: breakdown, schedule, reports');
  await page.waitForSelector('.prod-scene');
  assert.equal(await page.locator('.prod-scene').count(), 4);
  await page.click('.prod-scene:has(.prod-num:text-is("1")) summary');
  await page.click('.prod-scene:has(.prod-num:text-is("1")) .chip:has-text("knife")');
  await page.fill('input[aria-label="Wardrobe for scene 1"]', 'apron');
  await until(page, (B) => DB.getBook(B).then((b) => ((b.production.tags || {})['1'] || {}).wardrobe === 'apron'), S.B);
  assert.equal(await page.evaluate((B) => DB.getBook(B).then((b) => b.production.tags['1'].props), S.B), 'knife');
  // Schedule
  await page.click('.prod-tab:has-text("Shooting schedule")');
  await page.fill('input[type=number]', '0.5'); await page.press('input[type=number]', 'Tab');
  await page.click('button:has-text("Arrange by location")');
  await page.waitForSelector('.prod-day:not(.prod-free) .prod-row');
  const days = await page.evaluate((B) => DB.getBook(B).then((b) => b.production.days.map((d) => d.scenes)), S.B);
  assert.ok(days.length >= 2, 'split into days');
  assert.deepEqual(days.flat().sort(), ['1', '1A', '2', '3'], 'every scene scheduled once');
  // the two kitchen scenes sit next to each other
  const flat = days.flat(); assert.equal(Math.abs(flat.indexOf('1') - flat.indexOf('3')), 1);
  await page.selectOption('select[aria-label="Move scene 2"]', '-1');
  await until(page, (B) => DB.getBook(B).then((b) => !b.production.days.flatMap((d) => d.scenes).includes('2')), S.B);
  assert.equal(await page.locator('.prod-free .prod-row').count(), 1);
  // Reports
  await page.click('.prod-tab:has-text("Reports")');
  const csvOf = async (label) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('.prod-report:has-text("' + label + '")')]); return require('fs').readFileSync(await d.path(), 'utf8'); };
  assert.match(await csvOf('Breakdown sheets'), /1,INT\. KITCHEN - NIGHT,.*MARA,.*knife.*apron/);
  assert.match(await csvOf('Props and other things'), /Props,knife,1/);
  assert.match(await csvOf('Cast by day'), /MARA,[W,]*W,1/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Looks finished on a computer: one-row toolbar, clear reminder button, book page top, book-style title page, own sliders', { timeout: 90000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1280, height: 800 } });
  const errs = watch(page);
  await openFable(page);
  const ids = await page.evaluate(async () => {
    await DB.setSetting('authorName', 'Ada Quill');
    const bk = await DB.createBook('The Lantern Keeper'); const chs = await DB.listChapters(bk.id);
    await DB.updateChapter(chs[0].id, { title: 'The Storm', body: 'The lighthouse stood alone. ' + 'Words go here. '.repeat(400) });
    return { B: bk.id, C: chs[0].id };
  });
  // Book page: cover, title, author, size, then Continue writing.
  await page.goto(site.base + '#/book/' + encodeURIComponent(ids.B)); await page.waitForSelector('.book-head');
  const head = await page.evaluate(() => ({ t: document.querySelector('.bh-title').textContent, a: (document.querySelector('.bh-author') || {}).textContent, s: document.querySelector('.bh-stats').textContent, c: !!document.querySelector('.book-head .bh-cover'), cont: !!document.querySelector('.book-head .continue') }));
  assert.equal(head.t, 'The Lantern Keeper'); assert.equal(head.a, 'by Ada Quill'); assert.match(head.s, /1 chapter · [\d,]+ words · about \d+ pages?/); assert.ok(head.c); assert.ok(head.cont);
  // Writing page: the toolbar fits on one row, the reminder button only shows with reminders and says what it is.
  await page.goto(site.base + '#/write/' + encodeURIComponent(ids.C)); await page.waitForSelector('.desk-tools');
  await page.waitForTimeout(600);
  const bar = await page.evaluate(() => { const t = document.querySelector('.desk-tools'); const tops = new Set([...t.children].filter((x) => !x.hidden).map((x) => Math.round(x.getBoundingClientRect().top))); return { rows: tops.size, fits: t.scrollWidth <= t.clientWidth + 1, ph: document.querySelector('.ph-label').closest('button').hidden, odd: /\[ \]/.test(t.textContent) }; });
  assert.equal(bar.rows, 1, 'toolbar on one row'); assert.ok(bar.fits, 'toolbar fits without scrolling'); assert.ok(bar.ph, 'no reminders: no reminder button'); assert.ok(!bar.odd);
  await page.evaluate(() => { const ta = document.querySelector('.page-text'); ta.value = ta.value + ' [DESCRIBE the lamp] [DESCRIBE the sea]'; ta.dispatchEvent(new Event('input', { bubbles: true })); });
  await until(page, () => !document.querySelector('.ph-label').closest('button').hidden);
  assert.match(await page.evaluate(() => document.querySelector('.ph-label').closest('button').title), /^2 Describe later reminders/);
  // The chapter's first page has no "Page 2" line over the first words.
  const firstMark = await page.evaluate(() => { const m = document.querySelector('.page-mark.first'); return m ? getComputedStyle(m).display : 'none'; });
  assert.equal(firstMark, 'none');
  // Page view: the title page carries the author (from Settings when the book has none).
  await page.goto(site.base + '#/pages/' + encodeURIComponent(ids.B)); await page.waitForSelector('.pv-title');
  assert.equal(await page.evaluate(() => document.querySelector('.pv-title .pv-author').textContent), 'Ada Quill');
  // Cover maker sliders use Fablesmith's look, not the browser's.
  await page.goto(site.base + '#/cover/' + encodeURIComponent(ids.B)); await page.waitForSelector('input[type=range]');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('input[type=range]')).appearance), 'none');
  assert.deepEqual(errs, []);
  await ctx.close();
});
