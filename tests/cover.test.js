/* The Cover maker (cover.js): Book menu → Cover maker. Ebook and full paperback covers, the words on
   the front, spine and back, pictures (upload, vault, AI with a pretend AI), the downloads (a real
   1600 × 2560 JPEG; a one-page PDF at the exact full-cover size, opened again with pdf.js), the design
   kept after reloading, "use as the ebook cover", and a phone-sized screen. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

async function setup(page, extra) {
  await page.goto(site.base);
  await page.waitForFunction(() => window.DB && window.FableCover);
  return page.evaluate(async (extra) => {
    const bk = await DB.createBook('The Salt Road', 'novel');
    await DB.updateBook(bk.id, { format: { page: 'trade' }, details: { author: 'Raven Ashley', subtitle: 'A Tale of the Black Shore' } });
    const ch = (await DB.listChapters(bk.id))[0] || await DB.createChapter(bk.id, 'Landfall');
    await DB.updateChapter(ch.id, { title: 'Landfall', body: 'The ship came in at dawn. Mara watched from the black rocks.', summary: 'Mara sees the ship that will take her brother.' });
    let note = null;
    if (extra) {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const g = c.getContext('2d'); g.fillStyle = '#2050d0'; g.fillRect(0, 0, 64, 64);
      const n = await DB.createNote({ title: 'Mara', type: 'character', body: 'Eyes: green' });
      await DB.updateNote(n.id, { image: c.toDataURL('image/png') });
      note = n.id;
    }
    return { B: bk.id, ch: ch.id, note };
  }, !!extra);
}
async function openCover(page, B) {
  await page.goto(site.base + '#/book/' + encodeURIComponent(B)); await page.reload();
  await page.click('button[aria-label="Book options"]'); await page.click('text=Cover maker');
  await page.waitForFunction(() => window.__cover && document.querySelector('.cover-canvas'));
  await page.waitForTimeout(300);
}
// A small fingerprint of a part of the cover (inches), drawn at 40 pixels an inch with no guide lines.
const region = (page, r) => page.evaluate(async (r) => {
  const c = document.createElement('canvas'); __cover.draw(c, 40, false);
  const g = c.getContext('2d'), d = g.getImageData(Math.round(r.x * 40), Math.round(r.y * 40), Math.max(1, Math.round(r.w * 40)), Math.max(1, Math.round(r.h * 40))).data;
  let sum = 0, sq = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; sum += v; sq += v * v; n++; }
  const mean = sum / n; return { mean, spread: Math.sqrt(Math.max(0, sq / n - mean * mean)) };
}, r);
async function grab(page, click) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click(click)]);
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) };
}

test('Cover maker: ebook cover with the title and author, a real 1600 × 2560 JPEG, kept after reloading, used as the ebook cover', { timeout: 120000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  const ids = await setup(page);
  await openCover(page, ids.B);
  const D = await page.evaluate(() => __cover.D());
  assert.equal(D.mode, 'ebook');
  assert.equal(D.title, 'The Salt Road', 'starts from the book\'s title');
  assert.equal(D.author, 'Raven Ashley', 'and the author from Book details');
  assert.equal(D.subtitle, 'A Tale of the Black Shore');
  assert.match(await page.textContent('.cover-info'), /1600 × 2560/);
  // Words really drawn: the top of the front changes when the title is taken away.
  const top = { x: 0.5, y: 0.5, w: 5.25, h: 3 };
  const withTitle = await region(page, top);
  await page.fill('input[data-k="title"]', ''); await page.waitForTimeout(150);
  await page.evaluate(() => __cover.set({ title: ' ' }));
  const without = await region(page, top);
  assert.ok(withTitle.spread > without.spread + 5, 'the title shows on the cover');
  await page.fill('input[data-k="title"]', 'The Salt Road');
  // Every layout and font draws without trouble
  for (const layout of ['classic', 'bold', 'minimal', 'banner']) {
    await page.selectOption('select[data-k="layout"]', layout);
    const r = await region(page, { x: 0, y: 0, w: 6.25, h: 10 });
    assert.ok(r.spread > 5, layout + ' draws something');
  }
  const fonts = await page.evaluate(() => __cover.fonts.map((f) => f[0]));
  for (const f of fonts) {
    await page.selectOption('select[data-k="font"]', f);
    await page.waitForFunction((f) => document.fonts.check('40px "' + f + '"'), f, { timeout: 5000 });
  }
  await page.selectOption('select[data-k="font"]', 'Cinzel');
  // The download
  const jpg = await grab(page, 'text=Download the ebook cover (JPEG)');
  assert.match(jpg.name, /^The.Salt.Road - ebook cover\.jpg$/);
  assert.equal(jpg.bytes[0], 0xff); assert.equal(jpg.bytes[1], 0xd8, 'a JPEG');
  const size = await page.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b64; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, jpg.bytes.toString('base64'));
  assert.deepEqual(size, [1600, 2560]);
  // Kept after reloading
  await page.fill('input[data-k="tagline"]', 'Book One of the Black Shore');
  await page.waitForTimeout(900);
  await page.reload(); await page.waitForFunction(() => window.__cover);
  assert.equal(await page.inputValue('input[data-k="tagline"]'), 'Book One of the Black Shore');
  assert.equal(await page.evaluate(() => __cover.D().layout), 'banner');
  // Use it as the book's ebook cover
  await page.click('text=Use it as this book\'s ebook cover');
  let cover = null;
  for (let i = 0; i < 100 && !cover; i++) { cover = await page.evaluate(async (B) => ((await DB.getBook(B)).details || {}).cover, ids.B); if (!cover) await page.waitForTimeout(100); }
  assert.match(cover, /^data:image\/jpeg;base64,/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Cover maker: the whole paperback cover at the right size, spine words only over 79 pages, back-cover words, a real PDF', { timeout: 120000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  const ids = await setup(page);
  await openCover(page, ids.B);
  await page.click('button[data-mode="paper"]');
  await page.waitForFunction(() => __cover.D().mode === 'paper' && __cover.D().pages > 0);
  // KDP numbers: 6 × 9, cream paper, 300 pages: spine 0.750", whole cover 13.000" × 9.250" (the same as Cover size)
  await page.fill('input[aria-label="Pages"]', '300'); await page.waitForTimeout(200);
  const G = await page.evaluate(() => { const g = __cover.G(); return { W: g.W, H: g.H, spine: g.spineW, pages: g.pages }; });
  assert.equal(G.W.toFixed(3), '13.000'); assert.equal(G.H.toFixed(3), '9.250'); assert.equal(G.spine.toFixed(3), '0.750');
  assert.match(await page.textContent('.cover-info'), /3900 × 2775 pixels/);
  // Spine words: there with 300 pages, not with 60 (Amazon prints them only on books over 79 pages)
  const spine = { x: 6.125 + 0.1, y: 1, w: 0.55, h: 7 };
  const s300 = await region(page, spine);
  await page.fill('input[aria-label="Pages"]', '60'); await page.waitForTimeout(200);
  const sp60 = await page.evaluate(() => __cover.G().spine);
  const s60 = await region(page, { x: sp60.x, y: 1, w: sp60.w, h: 7 });
  assert.ok(s300.spread > s60.spread + 5, 'spine words on 300 pages, none on 60');
  await page.fill('input[aria-label="Pages"]', '300'); await page.waitForTimeout(200);
  // Back-cover words appear on the back
  const back = { x: 0.5, y: 0.5, w: 5.25, h: 5 };
  const before = await region(page, back);
  await page.fill('textarea[data-k="blurb"]', 'The tide came in black, and with it the ship that would take her brother.\n\nMara has one night to get him back.');
  await page.waitForTimeout(200);
  const afterB = await region(page, back);
  assert.ok(afterB.spread > before.spread + 5, 'the back-cover words show');
  // Guide lines show on the preview only
  assert.equal(await page.evaluate(() => __cover.D().guides), true);
  // The PDF: one page at exactly 13 × 9.25 inches (936 × 666 points) with a 3900 × 2775 picture inside
  const pdf = await grab(page, 'text=Download the paperback cover (PDF)');
  assert.match(pdf.name, /^The.Salt.Road - paperback cover\.pdf$/);
  const txt = pdf.bytes.toString('latin1');
  assert.ok(txt.startsWith('%PDF-1.4'));
  assert.match(txt, /\/MediaBox \[0 0 936 666\]/);
  assert.match(txt, /\/Width 3900 \/Height 2775/);
  await page.addScriptTag({ url: site.base + 'lib/pdf.min.js' });
  const opened = await page.evaluate(async (args) => {
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = args.base + 'lib/pdf.worker.min.js';
    const doc = await lib.getDocument({ data: Uint8Array.from(atob(args.b64), (c) => c.charCodeAt(0)) }).promise;
    const p = await doc.getPage(1); const v = p.getViewport({ scale: 1 });
    return { pages: doc.numPages, w: v.width, h: v.height };
  }, { base: site.base, b64: pdf.bytes.toString('base64') });
  assert.deepEqual(opened, { pages: 1, w: 936, h: 666 }, 'pdf.js opens it at the right size');
  // The front alone, trimmed: 6 × 9 inches at 300 DPI
  const front = await grab(page, 'text=Download the front (JPEG)');
  const fsz = await page.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b64; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, front.bytes.toString('base64'));
  assert.deepEqual(fsz, [1800, 2700]);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Cover maker: pictures from a file, the vault and the AI (website free pictures and own OpenRouter account); AI back-cover words', { timeout: 120000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 1440, height: 900 } });
  const problems = watch(page, site.base);
  const ids = await setup(page, true);
  await openCover(page, ids.B);
  const frontMid = { x: 2, y: 4, w: 2, h: 2 };
  const blank = await region(page, frontMid);
  // 1. Upload a picture (a red one made here)
  const red = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#e02020'; g.fillRect(0, 0, 400, 600); return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('.cover-panel input[type="file"]', { name: 'red.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') });
  await page.waitForFunction(() => __cover.D().art.startsWith('data:image/jpeg'));
  await page.waitForTimeout(200);
  const withRed = await page.evaluate(() => { const c = document.createElement('canvas'); __cover.draw(c, 20, false); const d = c.getContext('2d').getImageData(60, 100, 1, 1).data; return [d[0], d[1], d[2]]; });
  assert.ok(withRed[0] > 120 && withRed[1] < 60, 'the red picture is on the front (under the shading): ' + withRed);
  // 2. From the vault
  await page.click('text=From the vault'); await page.click('.cover-vault-item:has-text("Mara")');
  await page.waitForFunction(() => { const c = document.createElement('canvas'); __cover.draw(c, 20, false); const d = c.getContext('2d').getImageData(60, 100, 1, 1).data; return d[2] > d[0] + 40; });
  // 3. AI with the website's free pictures (pretend)
  await page.evaluate(() => {
    window.FABLE_IMAGINE = async (prompt, o) => { window.__asked = { prompt, o }; const c = document.createElement('canvas'); c.width = 832; c.height = 1216; const g = c.getContext('2d'); g.fillStyle = '#20c040'; g.fillRect(0, 0, 832, 1216); return c.toDataURL('image/png'); };
  });
  await page.click('text=✦ AI picture');
  await page.fill('dialog textarea', 'A lighthouse on black rocks in a storm');
  await page.click('dialog >> text=✦ Make the picture');
  await page.click('dialog >> text=Use this picture');
  await page.waitForFunction(() => { const c = document.createElement('canvas'); __cover.draw(c, 20, false); const d = c.getContext('2d').getImageData(60, 100, 1, 1).data; return d[1] > d[0] + 40; });
  const asked = await page.evaluate(() => window.__asked);
  assert.match(asked.prompt, /^A lighthouse on black rocks in a storm/);
  assert.match(asked.prompt, /no words, no letters/, 'the AI is told to leave the words out');
  assert.equal(asked.o.model, 'flux-2-dev'); assert.equal(asked.o.height, 1216);
  assert.equal(await page.evaluate(() => __cover.D().prompt), 'A lighthouse on black rocks in a storm', 'the description is kept');
  // 4. No website and no OpenRouter: a plain message, nothing changes
  await page.evaluate(() => { delete window.FABLE_IMAGINE; FableAI.setKey('anthropic', 'sk-test'); });
  await page.click('text=✦ AI picture'); await page.click('dialog >> text=✦ Make the picture');
  await page.waitForSelector('dialog .cover-warn');
  assert.match(await page.textContent('dialog .cover-warn'), /OpenRouter/);
  await page.click('dialog >> text=Close');
  // 5. Own OpenRouter account (pretend OpenRouter), also when the website's free pictures say no
  const sent = [];
  const yellow = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#f0e020'; g.fillRect(0, 0, 64, 96); return c.toDataURL('image/png'); });
  await ctx.route('https://openrouter.ai/**', async (route) => {
    sent.push({ auth: route.request().headers().authorization, body: JSON.parse(route.request().postData()) });
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: '', images: [{ image_url: { url: yellow } }] } }] }) });
  });
  // The website says no (e.g. pictures are owner-only for now): their own OpenRouter account is used instead
  await page.evaluate(() => { window.FABLE_IMAGINE = async () => { throw new Error('Only the owner can make pictures for now.'); }; FableAI.setKey('openrouter', 'or-test'); });
  await page.click('text=✦ AI picture'); await page.click('dialog >> text=✦ Make the picture'); await page.click('dialog >> text=Use this picture');
  await page.waitForFunction(() => { const c = document.createElement('canvas'); __cover.draw(c, 20, false); const d = c.getContext('2d').getImageData(60, 100, 1, 1).data; return d[0] > 100 && d[1] > 100 && d[2] < 60; });
  assert.equal(sent[0].auth, 'Bearer or-test');
  assert.deepEqual(sent[0].body.modalities, ['image', 'text']);
  assert.equal(sent[0].body.image_config.aspect_ratio, '2:3');
  // 6. Moving and zooming the picture
  await page.evaluate(() => __cover.set({ artX: 0.5 }));
  const box = await page.locator('.cover-canvas').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2); await page.mouse.up();
  assert.ok((await page.evaluate(() => __cover.D().artX)) < 0.5, 'dragging moves the picture');
  // 7. AI back-cover words, from the book (pretend Claude)
  await page.evaluate(() => FableAI.setKey('anthropic', 'sk-test'));
  const asks = [];
  await ctx.route('https://api.anthropic.com/**', async (route) => {
    asks.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ content: [{ type: 'text', text: 'The tide came in black.\n\nMara has one night.' }] }) });
  });
  await page.click('text=✦ Write it for me');
  await page.waitForFunction(() => __cover.D().blurb === 'The tide came in black.\n\nMara has one night.');
  assert.ok(JSON.stringify(asks[0]).includes('Mara sees the ship'), 'the AI is told the chapter summaries');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Cover maker fits a phone screen with no sideways scrolling', { timeout: 60000 }, async () => {
  const { ctx, page } = await openSite(b, site.base, { viewport: { width: 360, height: 740 } });
  const problems = watch(page, site.base);
  const ids = await setup(page);
  await openCover(page, ids.B);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(wide <= 362, 'no sideways scroll: ' + wide);
  const cw = await page.evaluate(() => document.querySelector('.cover-canvas').getBoundingClientRect().width);
  assert.ok(cw > 200 && cw <= 360, 'the preview fits: ' + cw);
  await page.click('button[data-mode="paper"]');
  await page.waitForFunction(() => __cover.D().mode === 'paper');
  assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 362);
  assert.deepEqual(problems, []);
  await ctx.close();
});
