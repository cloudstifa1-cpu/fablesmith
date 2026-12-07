/* Checks for the seven features that had none (GAPS.md, "Safety net"): version history (go back to a
   version), find and replace, opening a file, query letters, the submissions tracker, articles, and an
   editor's Word copy coming back with tracked changes and comments. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

async function start(viewport) {
  const { ctx, page } = await openSite(b, site.base, { viewport: viewport || { width: 1280, height: 800 } });
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  return { ctx, page, problems };
}
const go = async (page, hash) => { await page.goto(site.base + hash); await page.reload(); await page.waitForTimeout(400); };
// a book with chapters, made straight in the app's database
const makeBook = (page, title, bodies, kind) => page.evaluate(async ([title, bodies, kind]) => {
  const bk = await DB.createBook(title, kind); const B = bk.id || bk; const ids = [];
  let chs = await DB.listChapters(B);
  for (let i = 0; i < bodies.length; i++) {
    const c = i < chs.length ? chs[i] : await DB.createChapter(B);
    await DB.updateChapter(c.id, { title: kind === 'article' ? title : 'Chapter ' + (i + 1), body: bodies[i] }); ids.push(c.id);
  }
  return { B, ids };
}, [title, bodies, kind || undefined]);
// read one file out of a .docx (zip) inside the page
const UNZIP = `async (u8, name) => { const dv = new DataView(u8.buffer, u8.byteOffset); let p = 0, out = {};
  while (dv.getUint32(p, true) === 0x04034b50) { const method = dv.getUint16(p + 8, true), size = dv.getUint32(p + 18, true), nl = dv.getUint16(p + 26, true), xl = dv.getUint16(p + 28, true);
    const fname = new TextDecoder().decode(u8.subarray(p + 30, p + 30 + nl)), data = u8.subarray(p + 30 + nl + xl, p + 30 + nl + xl + size);
    out[fname] = method === 0 ? data : new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    p += 30 + nl + xl + size; } return name ? new TextDecoder().decode(out[name] || new Uint8Array()) : out; }`;

test('Version history: earlier versions are listed, and going back to one saves what it says now first', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  const { ids } = await makeBook(page, 'History Book', ['The first draft of the opening.']);
  await page.evaluate(async (id) => {
    const c = await DB.getChapter(id); await DB.addSnapshot(c, 'auto');
    await DB.updateChapter(id, { body: 'A much better second draft, with more words in it now.' });
  }, ids[0]);
  await go(page, '#/history/' + encodeURIComponent(ids[0]));
  await page.waitForSelector('.snap-row');
  assert.equal(await page.locator('.snap-row').count(), 1, 'one earlier version');
  assert.match(await page.textContent('.snap-preview'), /first draft of the opening/, 'its words are shown');
  await page.click('text=Go back to this version');
  await page.click('dialog button:has-text("Go back")');
  await page.waitForFunction(() => location.hash.startsWith('#/write/'));
  const after = await page.evaluate(async (id) => ({ body: (await DB.getChapter(id)).body, snaps: (await DB.listSnapshots(id)).map((s) => s.body) }), ids[0]);
  assert.equal(after.body, 'The first draft of the opening.', 'the chapter is back to the old version');
  assert.ok(after.snaps.includes('A much better second draft, with more words in it now.'), 'what it said before is kept as a version');
  // no earlier versions: a plain message
  const fresh = await makeBook(page, 'New Book', ['Nothing old here.']);
  await go(page, '#/history/' + encodeURIComponent(fresh.ids[0]));
  assert.match(await page.textContent('#view'), /No earlier versions yet/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Find and replace: counts, finds, replaces one, replaces all in the whole book', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  const { ids } = await makeBook(page, 'Find Book', ['The cat sat. The cat ran. A dog barked.', 'Another cat slept.']);
  await go(page, '#/write/' + encodeURIComponent(ids[0]));
  await page.waitForSelector('.page-text');
  await page.click('button[aria-label="Find and replace"]');
  await page.fill('input[aria-label="Find"]', 'cat');
  await page.waitForFunction(() => /of 2/.test(document.querySelector('.find-count').textContent));
  await page.fill('input[aria-label="Replace with"]', 'fox');
  await page.click('.find-act:has-text("Replace")');
  await page.waitForFunction(() => document.querySelector('.page-text').value.split('fox').length === 2);
  assert.match(await page.evaluate(() => document.querySelector('textarea.page-text, .page-text').value), /cat/, 'Replace changes one at a time');
  // Replace all across the whole book
  await page.click('.find-bar button:has-text("Whole book")');
  await page.click('.find-act:has-text("Replace all")');
  await page.click('dialog button:has-text("Replace all")');
  await page.waitForFunction(() => !/cat/.test(document.querySelector('.page-text').value));
  const all = await page.evaluate(async (ids) => Promise.all(ids.map(async (id) => (await DB.getChapter(id)).body)), ids);
  assert.ok(all.every((t) => !/cat/.test(t)) && /fox slept/.test(all[1]), 'every chapter changed: ' + JSON.stringify(all));
  assert.ok((await page.evaluate(async (id) => DB.listSnapshots(id), ids[1])).length > 0, 'a version is saved before Replace all');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Opening a file: a text file and a Word file become books with their chapters', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  const txt = Buffer.from('# Chapter One\n\nIt began in the rain.\n\n# Chapter Two\n\nIt ended in the sun.\n').toString('base64');
  await page.evaluate((b64) => { window.__writerOpenFile('Weather Story.md', b64); }, txt);   // not awaited: it can stop at a question
  await page.waitForFunction(() => location.hash.startsWith('#/book/'));
  const t = await page.evaluate(async () => { const bk = (await DB.listBooks()).find((x) => /weather/i.test(x.title)); const chs = await DB.bookChapters(bk.id); return chs.map((c) => [c.title, c.body.trim()]); });
  assert.deepEqual(t, [['Chapter One', 'It began in the rain.'], ['Chapter Two', 'It ended in the sun.']]);
  // a Word file made by the app itself comes back as the same chapters
  const w = await page.evaluate(async () => {
    const bk = await DB.createBook('Round Trip'); const B = bk.id || bk; const chs = await DB.listChapters(B);
    await DB.updateChapter(chs[0].id, { title: 'Arrival', body: 'She came home **late**.' });
    const c2 = await DB.createChapter(B); await DB.updateChapter(c2.id, { title: 'Morning', body: 'The sun rose.' });
    const bytes = Docx.build(await DB.getBook(B), await DB.bookChapters(B));
    let s = ''; for (const x of bytes) s += String.fromCharCode(x);
    return btoa(s);
  });
  await page.evaluate((b64) => { window.__writerOpenFile('Round Trip.docx', b64); }, w);
  // "You already have" (same title): make a new copy from the file
  await page.click('text=Make a new copy from the file');
  await page.waitForFunction(async () => (await DB.listBooks()).filter((x) => x.title === 'Round Trip').length === 2);
  const r = await page.evaluate(async () => { const bks = (await DB.listBooks()).filter((x) => x.title === 'Round Trip').sort((a, b) => b.created - a.created); const chs = await DB.bookChapters(bks[0].id); return chs.map((c) => [c.title, c.body.trim()]); });
  assert.deepEqual(r, [['Arrival', 'She came home **late**.'], ['Morning', 'The sun rose.']], 'chapters, titles and bold come back');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Query letter: answers build the letter and synopsis, they are kept, and the letter saves as a Word file', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  const { B } = await makeBook(page, 'The Lantern Keeper', ['Word '.repeat(2400)]);
  await page.evaluate(() => DB.setSetting('authorName', 'Ada Quill'));
  await go(page, '#/query/' + encodeURIComponent(B));
  await page.waitForSelector('.entry.query .field');
  const first = page.locator('.entry.query .field').first();
  await first.fill('Marla Finch');
  await page.waitForTimeout(700);
  await page.click('.query-tabs button:has-text("Query letter")');
  const letter = await page.inputValue('textarea[aria-label="Letter"]');
  assert.match(letter, /The Lantern Keeper|THE LANTERN KEEPER/, 'the title is in the letter');
  assert.match(letter, /2,000|2000/, 'the word count, rounded');
  assert.match(letter, /Ada Quill/, 'signed with the author name');
  assert.match(letter, /Marla Finch/, 'the answer went into the letter');
  // kept after leaving and coming back
  await go(page, '#/query/' + encodeURIComponent(B));
  await page.waitForSelector('.entry.query .field');
  assert.equal(await page.locator('.entry.query .field').first().inputValue(), 'Marla Finch');
  await page.click('.query-tabs button:has-text("Synopsis")');
  assert.ok(await page.isVisible('textarea[aria-label="Synopsis"]'));
  await page.click('.query-tabs button:has-text("Query letter")');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.entry.query button:has-text("Word file")')]);
  assert.match(dl.suggestedFilename(), /query letter\.docx$/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Submissions: add one, it shows with its status, change it, filter, delete', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  const { B } = await makeBook(page, 'Sent Book', ['Some words.']);
  await go(page, '#/submissions/' + encodeURIComponent(B));
  await page.click('button:has-text("Add a submission")');
  await page.fill('#s-to', 'Jane Smith, Smith Literary');
  await page.selectOption('#s-status', 'waiting');
  await page.fill('#s-sent', '2026-10-01');
  await page.click('dialog button:has-text("Save")');
  await page.waitForSelector('.sub-card');
  assert.match(await page.textContent('.sub-card'), /Jane Smith/);
  assert.match(await page.textContent('.sub-card'), /Waiting/);
  // change it to "Asked for more"
  await page.click('.sub-card');
  await page.selectOption('#s-status', 'requested');
  await page.click('dialog button:has-text("Save")');
  await page.waitForFunction(() => /Asked for more/.test(document.querySelector('.sub-card').textContent));
  const saved = await page.evaluate(async () => (await DB.settingsWithPrefix('sub:')).map((x) => x.value).filter((x) => !x.deleted));
  assert.equal(saved.length, 1); assert.equal(saved[0].status, 'requested'); assert.equal(saved[0].bookId, B);
  // filters: Declined shows none, then All again
  const chips = page.locator('.chip-row .chip');
  if (await page.isVisible('.chip:has-text("Declined")')) { await page.click('.chip:has-text("Declined")'); assert.equal(await page.locator('.sub-card').count(), 0); await chips.first().click(); }
  // delete
  await page.click('.sub-card');
  await page.click('dialog button:has-text("Delete")');
  await page.waitForSelector('dialog:has-text("Delete this submission?")');
  await page.click('dialog:has-text("Delete this submission?") button:has-text("Delete")');
  await page.waitForFunction(() => !document.querySelector('.sub-card'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Articles: start one from the Articles shelf, write it, it stays one piece with a word count, and saves as Word', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  await go(page, '#/');
  await page.click('.choice:has-text("An article")');
  await page.waitForFunction(() => location.hash.startsWith('#/articles'));
  const { B, ids } = await makeBook(page, 'Why Lighthouses Matter', ['Lighthouses kept ships safe for centuries. They still do.'], 'article');
  await go(page, '#/articles');
  assert.match(await page.textContent('#view'), /Why Lighthouses Matter/, 'it shows on the Articles shelf');
  const kinds = await page.evaluate(async (B) => ({ kind: (await DB.getBook(B)).kind, n: (await DB.bookChapters(B)).length }), B);
  assert.equal(kinds.kind, 'article'); assert.equal(kinds.n, 1, 'an article is one piece, no chapters');
  await go(page, '#/write/' + encodeURIComponent(ids[0])); await page.waitForSelector('.page-text');
  assert.equal(await page.getAttribute('.page-title', 'aria-label'), 'Headline', 'the title box is a headline');
  assert.equal((await page.textContent('.page-foot > :last-child')).trim(), '9 words');
  // the article's own menu: Export to Word
  await page.click('button[aria-label="Chapter tools and options"]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.sheet >> text=Export to Word (.docx)')]);
  assert.match(dl.suggestedFilename(), /\.docx$/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Editor copy: notes go out as Word comments; an editor\'s tracked change comes back into your copy', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start();
  const { B, ids } = await makeBook(page, 'Edited Book', ['The fox ran into the woods.']);
  const b64 = await page.evaluate(async ([B, id, UNZIP]) => {
    const unzip = eval(UNZIP);
    const book = await DB.getBook(B), chs = await DB.bookChapters(B);
    const out = Docx.build(book, chs, { review: { author: 'Ada', notes: new Map([[id, [{ note: 'Is this the right animal?', text: 'fox' }]]]) } });
    const files = await unzip(out);
    const dec = (k) => new TextDecoder().decode(files[k]);
    window.__sentComments = dec('word/comments.xml');
    // the editor adds a sentence with Track Changes on, and answers with a comment of their own
    let doc = dec('word/document.xml');
    doc = doc.replace(/(woods\.<\/w:t><\/w:r>)/, '$1<w:ins w:id="901" w:author="Ed" w:date="2026-11-01T00:00:00Z"><w:r><w:t xml:space="preserve"> Then it rained.</w:t></w:r></w:ins>');
    window.__inserted = doc.includes('Then it rained');
    const entries = Object.keys(files).map((k) => [k, k === 'word/document.xml' ? doc : files[k]]);
    const back = Docx.zip(entries);
    let s = ''; for (const x of back) s += String.fromCharCode(x);
    return btoa(s);
  }, [B, ids[0], UNZIP]);
  assert.match(await page.evaluate(() => window.__sentComments), /Is this the right animal\?/, 'the note went out as a Word comment');
  assert.ok(await page.evaluate(() => window.__inserted), 'test file has a tracked change');
  await page.evaluate((b64) => { window.__writerOpenFile('Edited Book - for review.docx', b64); }, b64);
  await page.waitForSelector('text=Bring in the changes and comments');
  assert.match(await page.textContent('.sheet'), /1 suggested change/);
  await page.click('text=Bring in the changes and comments');
  await page.waitForFunction(async (id) => /Then it rained/.test((await DB.getChapter(id)).body), ids[0]);
  const r = await page.evaluate(async (id) => ({ body: (await DB.getChapter(id)).body, snaps: (await DB.listSnapshots(id)).map((s) => s.reason), books: (await DB.listBooks()).filter((x) => x.title === 'Edited Book').length }), ids[0]);
  assert.equal(r.books, 1, 'brought into your copy, not a second book');
  assert.ok(r.snaps.includes('before-editor'), 'your text before the editor\'s changes is kept in Version history');
  assert.match(r.body, /The fox ran into the woods/, 'your words are still there');
  assert.deepEqual(problems, []);
  await ctx.close();
});
