/* Checks for printed pages and picture books: page breaks, printer rules, cropping, words on pictures,
   wrapping, the fold guide, the fixed-layout ebook and Word. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { serve, browser, openSite, watch, until } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

const BOX = '.page-text';
async function start(body, format, viewport) {
  const { ctx, page } = await openSite(b, site.base, viewport ? { viewport } : undefined);
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  const r = await page.evaluate(async ([body, format]) => {
    const bk = await DB.createBookFrom('Print Book', [{ title: 'One', body }]);
    if (format) await DB.updateBook(bk.id, { format: Object.assign(Fmt.settings(null), format), quiet: true });
    const c = document.createElement('canvas'); c.width = 400; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 200, 200); g.fillStyle = '#00c'; g.fillRect(200, 0, 200, 200); // red left, blue right
    const n = await DB.createNote({ title: 'Fox', type: 'thing' }); await DB.updateNote(n.id, { image: c.toDataURL('image/png') });
    return { bk: bk.id, id: (await DB.listChapters(bk.id))[0].id };
  }, [body, format]);
  const go = async (h, sel) => { await page.goto(site.base + '#/' + h.replace(/^#\//, '')); await page.reload(); await page.waitForSelector(sel); await page.waitForTimeout(500); };
  return { ctx, page, problems, go, ...r };
}

test('Picture lines: every setting reads back the same, and old lines still work', { timeout: 60000 }, async () => {
  const { ctx, page } = await start('x');
  const r = await page.evaluate(() => {
    const one = (l) => { const x = Fmt.parse(l)[0]; return { c: x.caption, s: x.size, o: x.over, l: x.look, p: x.spot, z: x.crop, d: x.side }; };
    const line = Fmt.picLine('Fox', 'Run, fox!', 'edge', 'top', { look: 'shadow', spot: { x: 30.4, y: 70 }, crop: { z: 150, x: 10, y: 90 } });
    return { line, back: one(line), again: Fmt.picLineOf(Fmt.parse(line)[0]), old: ['[PICTURE: Fox]', '[PICTURE: Fox | A fox]', '[PICTURE: Fox | A fox | whole page]', '[PICTURE: Fox | | small]', '[PICTURE: Fox | Page | to the edge | words over the picture, at the top]', '[PICTURE: Fox | small]'].map(one), side: Fmt.picLine('Fox', '', 'medium', '', { side: 'left' }) };
  });
  assert.equal(r.line, '[PICTURE: Fox | Run, fox! | whole page, to the edges | words over the picture, at the top | words with a shadow | words at 30% 70% | zoom 150% at 10% 90%]');
  assert.deepEqual(r.back, { c: 'Run, fox!', s: 'edge', o: 'top', l: 'shadow', p: { x: 30, y: 70 }, z: { z: 150, x: 10, y: 90 }, d: undefined }); assert.equal(r.again, r.line);
  assert.deepEqual(r.old.map((x) => [x.c, x.s, x.o]), [['', 'large', ''], ['A fox', 'large', ''], ['A fox', 'page', ''], ['', 'small', ''], ['Page', 'edge', 'top'], ['small', 'large', '']]);
  assert.equal(r.side, '[PICTURE: Fox | | medium | beside the words, on the left]');
  await ctx.close();
});

test('Pages never end or start with one line alone, or end with a heading, in Page view and while typing on real pages', { timeout: 90000 }, async () => {
  const para = (n) => ('Word ' + 'and another word after it '.repeat(n)).trim() + '.';
  const text = Array.from({ length: 60 }, (_, i) => (i % 9 === 8 ? '# Part ' + i : para(3 + (i * 7) % 13))).join('\n');
  const { ctx, page, problems, bk, id, go } = await start(text, { page: 'trade', size: 11, spacing: 1.5, margin: 0.75 }, { width: 1400, height: 1000 });
  await page.evaluate(() => { DB.setSetting('pageMarkers', false); });
  await go('#/pages/' + bk, '.pv-p');
  const bad = await page.evaluate(() => {
    const out = [], rows = (n) => { const r = document.createRange(); r.selectNodeContents(n); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; };
    const pages = [...document.querySelectorAll('.pv-content')].filter((c) => c.querySelector('.pv-p'));
    pages.forEach((c, i) => { const k = [...c.children], last = k[k.length - 1], next = pages[i + 1] && pages[i + 1].firstChild;
      if (next && /^H[34]$/.test(last.nodeName)) out.push('heading ' + i);
      if (next && next.classList.contains('cont')) { if (!last.classList.contains('cont') && rows(last) < 2) out.push('first line alone ' + i); if (rows(next) < 2) out.push('last line alone ' + i); } });
    return { n: pages.length, out, starts: pages.map((c) => +(c.querySelector('.pv-p, h3') || c.firstChild).dataset.at) };
  });
  assert.ok(bad.n > 5); assert.deepEqual(bad.out, []);
  const words = await page.evaluate(() => [...document.querySelectorAll('.pv-content .pv-p')].map((p) => p.textContent).join(' ').split(/\s+/).length);
  assert.equal(words, text.split('\n').filter((l) => l[0] !== '#').join(' ').split(/\s+/).length, 'no words lost at a break');
  await page.evaluate(() => DB.setSetting('writeFlip', 'book')); await go('#/write/' + id, '.wf-count');
  await page.waitForFunction((n) => document.querySelector('.wf-count').textContent.endsWith('of ' + n), bad.n, { timeout: 8000 });
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Picture book pages: crop, words dragged with their own look, wrapping, half page and the fold guide', { timeout: 60000 }, async () => {
  const body = 'Start.\n[PICTURE: Fox | Hi | medium | zoom 200% at 0% 50%]\n[PICTURE: Fox | | small | beside the words, on the right]\nWords that run beside the little picture for a while so they wrap around it nicely.\n[PICTURE: Fox | | half a page, words below]\nUnder it.\n[PICTURE: Fox | Boo | whole page, to the edges | words over the picture, at the top | dark box | words at 25% 60%]\n[PICTURE: Fox | Right side | two facing pages, to the edges | words over the picture, at the top | words at 75% 20%]\nEnd.';
  const { ctx, page, problems, bk, go } = await start(body, { page: 'sq85', spacing: 1 });
  await go('#/pages/' + bk, '.pv-pic-medium img');
  const r = await page.evaluate(async () => {
    const im = document.querySelector('.pv-pic-medium img'); const c = document.createElement('canvas'); c.width = c.height = 1; await im.decode(); c.getContext('2d').drawImage(im, im.naturalWidth - 2, 5, 1, 1, 0, 0, 1, 1);
    const px = [...c.getContext('2d').getImageData(0, 0, 1, 1).data], side = document.querySelector('.pv-beside-right'), p = side.nextElementSibling, half = document.querySelector('.pv-pic-half'), over = document.querySelector('.pv-pic-edge .pv-over'), rect = (n) => n.getBoundingClientRect();
    const pg = rect(document.querySelector('.pv-pic-edge')), o = rect(over);
    return { ratio: im.naturalWidth / im.naturalHeight, px, float: getComputedStyle(side).cssFloat, wraps: rect(p).top < rect(side).bottom, first: half === half.parentNode.firstElementChild, below: half.nextElementSibling.textContent, look: over.className, at: [Math.round((o.left + o.width / 2 - pg.left) / pg.width * 100), Math.round((o.top + o.height / 2 - pg.top) / pg.height * 100)],
      left: !!document.querySelector('.pv-spread-L .pv-over'), right: document.querySelector('.pv-spread-R .pv-over').textContent, folds: document.querySelectorAll('.pv-fold').length };
  });
  assert.equal(r.ratio, 2); assert.ok(r.px[0] > 150 && r.px[2] < 90, 'zoomed into the red half: ' + r.px);
  assert.equal(r.float, 'right'); assert.ok(r.wraps); assert.ok(r.first && r.below === 'Under it.'); assert.match(r.look, /pv-look-dark/); assert.deepEqual(r.at, [25, 60]);
  assert.deepEqual([r.left, r.right, r.folds], [false, 'Right side', 2]);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('The picture dialog: a ready-made layout, words dragged on the preview, then changed again from its line', { timeout: 60000 }, async () => {
  const { ctx, page, problems, id, go } = await start('Hello.', { page: 'sq85' });
  await go('#/write/' + id, BOX);
  const menu = async (t) => { await page.click('button:has-text("Format")'); await page.click('dialog >> text=' + t); };
  await page.evaluate((q) => { const t = document.querySelector(q); t.focus(); t.setSelectionRange(6, 6); }, BOX); await menu('Picture…');
  await page.selectOption('select[aria-label="Picture"]', { label: 'Fox' }); await page.fill('textarea[aria-label="Caption"]', 'Run!');
  await page.click('.layouts >> text=Full page, words over it'); await page.waitForSelector('.pic-stage .pv-over');
  await page.evaluate(() => document.querySelector('.pic-stage').scrollIntoView({ block: 'center' }));
  const o = await page.locator('.pic-stage .pv-over').boundingBox(), s = await page.locator('.pic-stage').boundingBox();
  await page.mouse.move(o.x + o.width / 2, o.y + o.height / 2); await page.mouse.down(); await page.mouse.move(s.x + s.width * 0.3, s.y + s.height * 0.4, { steps: 5 }); await page.mouse.up();
  await page.selectOption('select[aria-label="Behind the words"]', 'shadow');
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/pic.png' });
  await page.click('dialog button:has-text("Insert")');
  await until(page, async (id) => /\| words with a shadow \| words at 3[01]% (39|40|41)%\]/.test((await DB.getChapter(id)).body), id);
  await page.evaluate((q) => { const t = document.querySelector(q); t.focus(); t.setSelectionRange(12, 12); }, BOX); await menu('Change this picture…');
  assert.equal(await page.inputValue('textarea[aria-label="Caption"]'), 'Run!'); await page.click('.layouts >> text=Small picture'); await page.fill('textarea[aria-label="Caption"]', ''); await page.click('dialog button:has-text("Save")');
  await until(page, async (id) => (await DB.getChapter(id)).body.trim() === 'Hello.\n[PICTURE: Fox | | medium | beside the words, on the right]', id);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Fixed-layout ebook and Word: pages, pictures, words on pictures, and spreads on a left-hand page', { timeout: 90000 }, async () => {
  const body = 'Start.\n[PICTURE: Fox | On a small one | small | words over the picture, at the bottom]\n[PICTURE: Fox | Boo | two facing pages, to the edges | words over the picture, at the top]\nEnd.';
  const { ctx, page, problems, bk, go } = await start(body, { page: 'sq85', spacing: 1 });
  await page.evaluate((bk) => DB.updateBook(bk, { details: { author: 'Raven' }, quiet: true }), bk);
  await go('#/book/' + bk, 'button[aria-label="Book options"]');
  await page.click('button[aria-label="Book options"]'); await page.click('dialog >> text=Export as ebook');
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('dialog >> text=Fixed pages')]);
  const bytes = fs.readFileSync(await d.path()); if (process.env.SHOTS) fs.writeFileSync(process.env.SHOTS + '/fixed.epub', bytes);
  const t = bytes.toString('latin1');
  assert.match(t, /rendition:layout">pre-paginated/); assert.match(t, /name="viewport" content="width=816, height=816"/); assert.match(t, /page-spread-left/); assert.match(t, /fonts\/tinos/); assert.ok(!/data:image/.test(t), 'pictures are files'); assert.ok(!/var\(--/.test(t));
  const doc = await page.evaluate(async (bk) => { const u = Docx.build(await DB.getBook(bk), await DB.bookChapters(bk), { pics: await (async () => { const n = (await DB.listNoteMeta()).find((m) => m.title === 'Fox'), x = await DB.getNote(n.id); return new Map([['fox', { src: x.image, w: 400, h: 200 }]]); })() });
    const back = await Books.read('x.docx', u); return { t: new TextDecoder('latin1').decode(u), bytes: Array.from(u), body: back.chapters[back.chapters.length - 1].body, missed: back.missed }; }, bk);
  if (process.env.SHOTS) fs.writeFileSync(process.env.SHOTS + '/pics.docx', Buffer.from(doc.bytes));
  assert.equal((doc.t.match(/<w:sectPr>/g) || []).length, 3); assert.match(doc.t, /<w:type w:val="evenPage"\/>/); assert.equal((doc.t.match(/<wps:txbx>/g) || []).length, 2); assert.ok(!/[\uE100\uE101]/.test(doc.t));
  assert.equal(doc.body.trim().replace(/\n+/g, '\n'), body, 'comes back the same'); assert.deepEqual(doc.missed, []);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Check for printing: names what a printer would send back, and passes a book that is ready', { timeout: 60000 }, async () => {
  const { ctx, page, problems, bk, go } = await start('Short.\n[PICTURE: Fox | | whole page, to the edges]\n[PICTURE: Ghost]\nShe wore [DESCRIBE HER].', { page: 'trade', margin: 0.5 });
  await go('#/book/' + bk, 'button[aria-label="Book options"]');
  await page.click('button[aria-label="Book options"]'); await page.click('dialog >> text=Check for printing'); await page.waitForSelector('.check-list');
  const t = await page.textContent('dialog');
  for (const re of [/needs at least 24/, /Turn on "Printed book"/, /Turn on "Print bleed"/, /not found: Ghost/, /may print soft: Fox/, /Describe later reminder/]) assert.match(t, re);
  await page.click('dialog >> text="Close"');
  await page.evaluate(async (bk) => { const c = (await DB.listChapters(bk))[0]; await DB.updateChapter(c.id, { body: ('A line of the story goes here. '.repeat(12) + '\n').repeat(120) }); await DB.updateBook(bk, { format: Object.assign(Fmt.settings(null), { page: 'trade', margin: 0.75, print: true, spacing: 1.5 }), quiet: true }); }, bk);
  await page.click('button[aria-label="Book options"]'); await page.click('dialog >> text=Check for printing'); await page.waitForSelector('text=Ready to print');
  assert.deepEqual(problems, []);
  await ctx.close();
});
