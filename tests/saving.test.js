/* Checks that writing is never lost: saving during steady typing, closing the page mid-word, and two
   windows open on the same chapter. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

const BOX = '.page-text';
async function start(body, kind) {
  const { ctx, page } = await openSite(b, site.base);
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  const id = await page.evaluate(async ([body, kind]) => {
    const bk = await DB.createBook('Saving Book', kind); const B = bk.id || bk;
    const chs = await DB.listChapters(B); const c = chs[0] || await DB.createChapter(B);
    await DB.updateChapter(c.id, { title: 'One', body }); return c.id;
  }, [body, kind]);
  return { ctx, page, problems, id };
}
async function open(page, id, box = BOX) {
  await page.goto(site.base + '#/write/' + encodeURIComponent(id)); await page.reload();
  await page.waitForSelector(box); await page.waitForTimeout(300);
}
const toEnd = async (page) => { await page.evaluate((q) => { const t = document.querySelector(q); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }, BOX); };
const stored = (page, id) => page.evaluate(async (id) => (await DB.getChapter(id)).body, id);
const versions = (page, id) => page.evaluate(async (id) => (await DB.listSnapshots(id)).map((s) => s.body), id);
const leftovers = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('writer-unsaved:')).length);

test('Steady typing saves every couple of seconds, without waiting for a pause', { timeout: 60000 }, async () => {
  const { ctx, page, problems, id } = await start('Start.');
  await open(page, id); await toEnd(page);
  let savedWhileTyping = '';
  for (let i = 0; i < 40; i++) {
    await page.keyboard.type('x'); await page.waitForTimeout(100);
    if (i === 34) savedWhileTyping = await stored(page, id);
  }
  assert.ok(savedWhileTyping.length > 'Start.'.length + 8, 'saved during the typing: ' + savedWhileTyping);
  assert.deepEqual(problems, []);
  await ctx.close();
});

for (const how of ['reload', 'close the window']) {
  test('Words typed just before the page goes away are kept: ' + how, { timeout: 60000 }, async () => {
    const { ctx, page, problems, id } = await start('Start.');
    await open(page, id); await toEnd(page);
    await page.keyboard.type(' The very last words');
    let p = page;
    if (how === 'reload') await page.reload();
    else { p = await ctx.newPage(); await page.close({ runBeforeUnload: true }); await p.waitForTimeout(300); await p.goto(site.base + '#/write/' + encodeURIComponent(id)); }
    await p.waitForSelector(BOX); await p.waitForTimeout(400);
    assert.equal(await stored(p, id), 'Start. The very last words');
    assert.match(await p.evaluate((q) => document.querySelector(q).value, BOX), /very last words$/, 'they show on the page');
    assert.equal(await leftovers(p), 0, 'the emergency copy is cleaned up');
    assert.deepEqual(problems, []);
    await ctx.close();
  });
}

test('Words that cannot be kept when the page closes: the writer is asked first', { timeout: 60000 }, async () => {
  const { ctx, page, id } = await start('Start.');
  await open(page, id); await toEnd(page);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await page.keyboard.type(' more');
  const asked = page.waitForEvent('dialog', { timeout: 5000 });
  page.close({ runBeforeUnload: true });
  assert.equal((await asked).type(), 'beforeunload');
  await ctx.close();
});

test('Rescued words never replace newer ones: they go to Version history', { timeout: 60000 }, async () => {
  const { ctx, page, id } = await start('Newer words from elsewhere.');
  await page.evaluate((id) => localStorage.setItem('writer-unsaved:t', JSON.stringify({ kind: 'chapter', id, title: 'One', body: 'Old start plus rescued words', base: 'Old start', at: Date.now() })), id);
  await open(page, id);
  assert.equal(await stored(page, id), 'Newer words from elsewhere.');
  assert.ok((await versions(page, id)).includes('Old start plus rescued words'));
  assert.equal(await leftovers(page), 0);
  await ctx.close();
});

// Two windows, both with new words of their own; the second one to save is asked.
async function clash() {
  const s = await start('Start.');
  const two = await s.ctx.newPage();
  await open(s.page, s.id); await open(two, s.id);
  await toEnd(s.page); await toEnd(two);
  await Promise.all([s.page.keyboard.type(' First window.'), two.waitForTimeout(200)]);
  await two.keyboard.type(' Second');
  await s.page.waitForFunction(async (id) => /First window/.test((await DB.getChapter(id)).body), s.id);
  await two.waitForTimeout(100);
  // whichever window saved last shows the question
  let asked = null;
  for (let i = 0; i < 50 && !asked; i++) {
    for (const p of [s.page, two]) if (await p.locator('dialog[open]:has-text("changed somewhere else")').count()) asked = p;
    await two.waitForTimeout(100);
  }
  assert.ok(asked, 'one window asks which words to keep');
  const mine = asked === two ? 'Start. Second' : 'Start. First window.', other = asked === two ? 'Start. First window.' : 'Start. Second';
  return { ...s, asked, idle: asked === two ? s.page : two, mine, other };
}

test('Two windows on one chapter: keep the words here, the others are in Version history', { timeout: 60000 }, async () => {
  const { ctx, asked, idle, id, mine, other, problems } = await clash();
  assert.equal(await stored(asked, id), other, 'nothing is replaced before the writer answers');
  await asked.click('dialog button:has-text("Keep the words here")');
  await asked.waitForFunction(async ([id, t]) => (await DB.getChapter(id)).body === t, [id, mine]);
  assert.ok((await versions(asked, id)).includes(other), 'the replaced words are kept');
  await idle.waitForFunction(([q, t]) => (document.querySelector(q) || {}).value === t, [BOX, mine], { timeout: 8000 }); // the other window catches up
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Two windows on one chapter: use the other words, these are in Version history', { timeout: 60000 }, async () => {
  const { ctx, asked, id, mine, other } = await clash();
  await asked.click('dialog button:has-text("Use the other words")');
  await asked.waitForFunction(([q, t]) => (document.querySelector(q) || {}).value === t, [BOX, other], { timeout: 8000 });
  assert.equal(await stored(asked, id), other);
  assert.ok((await versions(asked, id)).includes(mine), 'the words from this window are kept');
  await ctx.close();
});

test('Two windows on one chapter: an idle window shows the new words by itself, so nothing clashes', { timeout: 60000 }, async () => {
  const { ctx, page, id } = await start('Start.');
  const two = await ctx.newPage();
  await open(page, id); await open(two, id);
  await toEnd(page); await page.keyboard.type(' From one.');
  await two.waitForFunction((q) => /From one\.$/.test((document.querySelector(q) || {}).value || ''), BOX, { timeout: 8000 });
  await toEnd(two); await two.keyboard.type(' From two.');
  await two.waitForFunction(async (id) => (await DB.getChapter(id)).body === 'Start. From one. From two.', id, { timeout: 8000 });
  assert.equal(await two.locator('dialog[open]').count(), 0);
  await ctx.close();
});

test('Screenplay: words typed just before a reload are kept', { timeout: 60000 }, async () => {
  const { ctx, page, problems, id } = await start('INT. HOUSE - DAY\n\nRain falls.', 'screenplay');
  await open(page, id, '[contenteditable]');
  await page.locator('[contenteditable] >> text=Rain falls.').click(); await page.keyboard.press('End');
  await page.keyboard.type(' Hard.');
  await page.reload(); await page.waitForSelector('[contenteditable]'); await page.waitForTimeout(400);
  assert.match(await stored(page, id), /Rain falls\. Hard\./);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Vault entry: words typed just before a reload are kept', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start('Start.');
  const n = await page.evaluate(async () => { const n = await DB.createNote({ title: 'Mara', type: 'character', body: '' }); return n.id || n; });
  await page.goto(site.base + '#/entry/' + encodeURIComponent(n)); await page.reload();
  await page.waitForSelector('#e-body'); await page.waitForTimeout(300);
  await page.click('#e-body'); await page.keyboard.type('Tall, quiet, a liar.');
  await page.reload(); await page.waitForSelector('#e-body');
  assert.match(await page.evaluate(async (n) => (await DB.getNote(n)).body, n), /a liar\./);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Two windows on one vault entry: the writer picks, and the other words are in the Trash', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start('Start.');
  const n = await page.evaluate(async () => { const n = await DB.createNote({ title: 'Mara', type: 'character', body: 'Tall.' }); return n.id || n; });
  const two = await ctx.newPage();
  const openEntry = async (p) => { await p.goto(site.base + '#/entry/' + encodeURIComponent(n)); await p.reload(); await p.waitForSelector('#e-body'); await p.waitForTimeout(400); };
  await openEntry(page); await openEntry(two);
  const type = async (p, t) => { await p.evaluate(() => { const e = document.querySelector('#e-body'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); }); await p.keyboard.type(t); };
  await type(page, ' A liar.'); await type(two, ' A saint.');
  let asked = null;
  for (let i = 0; i < 50 && !asked; i++) { for (const p of [page, two]) if (await p.locator('dialog[open]:has-text("entry was changed somewhere else")').count()) asked = p; await two.waitForTimeout(100); }
  assert.ok(asked, 'one window asks');
  const mine = asked === two ? 'Tall. A saint.' : 'Tall. A liar.', other = asked === two ? 'Tall. A liar.' : 'Tall. A saint.';
  await asked.click('dialog button:has-text("Keep the words here")');
  await asked.waitForFunction(async ([n, t]) => (await DB.getNote(n)).body === t, [n, mine]);
  const trash = await asked.evaluate(async () => Promise.all((await DB.listTrash()).map(async (x) => (await DB.getNote(x.id.slice(5))).body)));
  assert.deepEqual(trash, [other]);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Restoring a backup loses nothing: newer books, chapters and entries go to the Trash, newer words to Version history', { timeout: 60000 }, async () => {
  const { ctx, page, problems, id } = await start('Old words.');
  await page.goto(site.base + '#/sync'); await page.waitForSelector('button:has-text("Save a backup file")');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Save a backup file")')]);
  const file = await d.path();
  await page.evaluate(async (id) => {
    await DB.updateChapter(id, { body: 'Newer words.' });
    const c = await DB.getChapter(id); const extra = await DB.createChapter(c.book_id); await DB.updateChapter(extra.id, { title: 'Extra', body: 'Extra chapter.' });
    const b = await DB.createBook('Newer Book'); const B = b.id || b; const ch = (await DB.listChapters(B))[0] || await DB.createChapter(B);
    await DB.updateChapter(ch.id, { body: 'Do not lose me.' });
    await DB.createNote({ title: 'New Person', type: 'character', body: 'x' });
  }, id);
  const [pick] = await Promise.all([page.waitForEvent('filechooser'), page.click('button:has-text("Restore a backup")')]);
  await pick.setFiles(file);
  await page.waitForSelector('dialog[open]');
  assert.match(await page.textContent('dialog'), /moved to the Trash: "Newer Book"/, 'the warning names the book');
  await page.click('dialog button:has-text("Restore")');
  await page.waitForFunction(() => /Backup restored/.test(document.body.textContent));
  assert.equal(await stored(page, id), 'Old words.');
  assert.ok((await versions(page, id)).includes('Newer words.'));
  const back = await page.evaluate(async () => {
    const t = await DB.listTrash(); const names = t.map((x) => x.title).sort();
    const r = await DB.restoreTrash(t.find((x) => x.title === 'Newer Book').id);
    return { names, body: (await DB.getChapter((await DB.listChapters(r.id))[0].id)).body };
  });
  assert.deepEqual(back.names, ['Extra', 'New Person', 'Newer Book']);
  assert.equal(back.body, 'Do not lose me.', 'the newer book comes back whole');
  assert.deepEqual(problems, []);
  await ctx.close();
});
