/* The Cover maker's extra tools (covertools.js and cover.js): moving and sizing words, ready-made looks,
   letters and frames, more pictures and background removal, back cover and spine extras, hardcover and
   IngramSpark sizes, ad pictures in 3D, free photos (a pretend library), and the cover on the library card. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });
const SHOTS = process.env.SHOTS;

async function start(design, viewport) {
  const { ctx, page } = await openSite(b, site.base, { viewport: viewport || { width: 1440, height: 1000 } });
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB && window.FableCover);
  const B = await page.evaluate(async (design) => {
    const bk = await DB.createBook('The Salt Road', 'novel');
    await DB.updateBook(bk.id, { format: { page: 'trade' }, details: { author: 'Raven Ashley', subtitle: 'A Tale of the Black Shore' }, coverDesign: design || null });
    return bk.id;
  }, design);
  const open = async () => { await page.goto(site.base + '#/cover/' + encodeURIComponent(B)); await page.reload(); await page.waitForFunction(() => window.__cover && document.querySelector('.cover-canvas') && (__cover.G().boxes || []).length); await page.waitForTimeout(300); };
  await open();
  return { ctx, page, problems, B, open };
}
async function until(page, fn, arg) {
  for (let i = 0; i < 80; i++) { if (await page.evaluate(fn, arg)) return; await page.waitForTimeout(100); }
  assert.fail('never became true: ' + fn);
}
const box = (page, key) => page.evaluate((k) => __cover.G().boxes.find((x) => x.key === k), key);
// A spot on the cover (inches) as a spot on the screen
const at = (page, x, y) => page.evaluate(([x, y]) => { const c = document.querySelector('.cover-canvas'), r = c.getBoundingClientRect(), G = __cover.G(); return [r.left + x / G.W * r.width, r.top + y / G.H * r.height]; }, [x, y]);
async function drag(page, from, to) { const a = await at(page, ...from), z = await at(page, ...to); await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move((a[0] + z[0]) / 2, (a[1] + z[1]) / 2); await page.mouse.move(...z); await page.mouse.up(); await page.waitForTimeout(150); }
const pixel = (page, x, y) => page.evaluate(([x, y]) => { const c = document.createElement('canvas'); __cover.draw(c, 40, false); return [...c.getContext('2d').getImageData(Math.round(x * 40), Math.round(y * 40), 1, 1).data]; }, [x, y]);
const picture = (page, how) => page.evaluate((how) => { const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 200, 200); g.fillStyle = how || '#2050d0'; g.beginPath(); g.arc(100, 100, 60, 0, 7); g.fill(); return c.toDataURL('image/png'); }, how);

test('Cover words: dragged, sized by the corner, kept after closing, warned near the edge, put back', { timeout: 90000 }, async () => {
  const { ctx, page, problems, B, open } = await start();
  const t0 = await box(page, 'title'), s0 = await box(page, 'subtitle');
  const mid = [t0.x + t0.w / 2, t0.y + t0.h / 2];
  await drag(page, mid, [mid[0] + 0.02, mid[1] + 3]);
  let t1 = await box(page, 'title');
  assert.ok(Math.abs(t1.y - t0.y - 3) < 0.1, 'the title went down 3 inches: ' + (t1.y - t0.y));
  assert.ok(Math.abs(t1.x + t1.w / 2 - 3.125) < 0.02, 'and settled on the middle');
  assert.equal((await box(page, 'subtitle')).y, s0.y, 'the subtitle stayed');
  const c = [t1.x + t1.w, t1.y + t1.h];
  await drag(page, c, [c[0] - t1.w / 4, c[1] - t1.h / 4]);
  const t2 = await box(page, 'title');
  assert.ok(Math.abs(t2.w / t1.w - 0.5) < 0.08, 'half as big: ' + t2.w / t1.w);
  await until(page, async (B) => (((await DB.getBook(B)).coverDesign || {}).move || {}).title?.s < 0.7, B);
  await open();
  assert.ok(Math.abs((await box(page, 'title')).w - t2.w) < 0.02, 'the same after opening again');
  assert.ok(!(await page.textContent('.cover-info')).includes('too close'));
  await drag(page, [t2.x + t2.w / 2, t2.y + t2.h / 2], [t2.w / 2 + 0.05, t2.y + t2.h / 2]);
  assert.match(await page.textContent('.cover-info'), /The title is too close to the edge/);
  // Tap picks it; the buttons and slider work without dragging
  const y0 = (await box(page, 'title')).y; await page.click('button[aria-label="Move down"]'); await page.waitForTimeout(100);
  assert.ok((await box(page, 'title')).y > y0);
  await page.click('.cover-picked >> text="Put it back"'); await page.waitForTimeout(150);
  assert.ok(Math.abs((await box(page, 'title')).y - t0.y) < 0.01);
  assert.deepEqual(problems, []); await ctx.close();
});

test('Ready-made looks, letters, curve, filter and frame: change the look, never the words, and undo', { timeout: 90000 }, async () => {
  const { ctx, page, problems } = await start();
  const D0 = await page.evaluate(() => __cover.D());
  await page.click('summary:has-text("Ready-made looks")'); await page.waitForFunction(() => document.querySelectorAll('.cover-look canvas').length === 12); await page.waitForTimeout(500);
  if (SHOTS) await (await page.$('.cover-looks')).screenshot({ path: SHOTS + '/looks.png' });
  await page.click('.cover-look:has-text("Children")'); await page.waitForTimeout(300);
  const D1 = await page.evaluate(() => __cover.D());
  assert.equal(D1.font, 'Bangers'); assert.equal(D1.title, D0.title); assert.equal(await page.inputValue('select[data-k="font"]'), 'Bangers', 'the controls follow');
  await page.click('text="Undo"'); await page.waitForTimeout(200);
  const D2 = await page.evaluate(() => __cover.D());
  assert.equal(D2.font, D0.font); assert.equal(D2.fx, 'none');
  // Every new font is really there (a missing one would be drawn in the fallback font)
  const missing = await page.evaluate(async () => { const out = []; for (const [f, , bold] of __cover.fonts) for (const w of bold ? [400, 700] : [400]) { const got = await document.fonts.load(w + ' 40px "' + f + '"'); if (!got.length || got.some((x) => x.status !== 'loaded')) out.push(f + w); } return out; });
  assert.deepEqual(missing, []); assert.equal(D0 && (await page.evaluate(() => __cover.fonts.length)), 19);
  // The curve makes the title taller; outline and two colors change the letters
  const flat = await box(page, 'title'); await page.evaluate(() => __cover.set({ curve: 0.6 })); assert.ok((await box(page, 'title')).h > flat.h + 0.2);
  const shot = () => page.evaluate(() => { const c = document.createElement('canvas'); __cover.draw(c, 30, false); return c.toDataURL(); });
  const seen = new Set([await shot()]);
  for (const o of [{ curve: -0.6 }, { fx: 'outline', color2: '#a01010' }, { fx: 'gradient' }, { frame: 'line' }, { frame: 'double' }, { frame: 'corners' }]) { await page.evaluate((o) => __cover.set(o), o); seen.add(await shot()); }
  assert.equal(seen.size, 7, 'each one changes the cover');
  // Black and white takes the color out of the picture
  const art = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 100; c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#d04020'; g.fillRect(0, 0, 100, 160); return c.toDataURL(); });
  await page.evaluate((art) => __cover.set({ art, shade: 0, frame: 'none' }), art);
  const c1 = await pixel(page, 0.2, 5); assert.ok(c1[0] - c1[2] > 100);
  await page.selectOption('select[data-k="filter"]', 'bw'); await page.waitForTimeout(150);
  const c2 = await pixel(page, 0.2, 5); assert.ok(Math.abs(c2[0] - c2[2]) < 12, 'gray now: ' + c2);
  assert.deepEqual(problems, []); await ctx.close();
});

test('More pictures: added, moved, the plain background taken away, taken off; back-cover photo, bio and spine logo', { timeout: 90000 }, async () => {
  const { ctx, page, problems } = await start({ bg: '#104010', bg2: '#104010' });
  const src = await picture(page);
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('text="Add a picture"')]);
  await fc.setFiles({ name: 'ball.png', mimeType: 'image/png', buffer: Buffer.from(src.split(',')[1], 'base64') });
  await page.waitForFunction(() => __cover.D().pics.length === 1 && __cover.G().boxes.some((x) => /^pic:/.test(x.key)));
  const key = await page.evaluate(() => 'pic:' + __cover.D().pics[0].id);
  const p0 = await box(page, key);
  const corner = [p0.x + 0.1, p0.y + 0.1];
  assert.ok((await pixel(page, ...corner))[0] > 240, 'its white background shows');
  await page.click('text="Remove its plain background"'); await page.waitForSelector('.cover-cut-pic');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/cut.png' });
  await page.click('dialog >> text="Use it"'); await page.waitForTimeout(400);
  const g = await pixel(page, ...corner); assert.ok(g[0] < 40 && g[1] > 50, 'the cover shows through: ' + g);
  assert.ok((await pixel(page, p0.x + p0.w / 2, p0.y + p0.h / 2))[2] > 180, 'the ball is still there');
  await drag(page, [p0.x + p0.w / 2, p0.y + p0.h / 2], [p0.x + p0.w / 2 + 1, p0.y + p0.h / 2 - 1]);
  const p1 = await box(page, key); assert.ok(Math.abs(p1.x - p0.x - 1) < 0.1);
  await page.click('text="Take it off"'); await page.waitForTimeout(150); assert.equal(await box(page, key), undefined);
  // Back cover and spine
  await page.evaluate(async (src) => __cover.set({ mode: 'paper', pages: 400, blurb: 'A ship comes in at dawn.', bio: 'Raven writes from Oklahoma.', photo: src, logo: src, spine: false }), src);
  const G = await page.evaluate(() => __cover.G()), y = G.trimBack.y + G.trimBack.h - 0.25 - 1.45 - 1.25;
  assert.ok((await pixel(page, G.trimBack.x + 0.25 + 0.62, y + 0.55))[2] > 180, 'the photo is above the barcode');
  const logo = await page.evaluate(() => { const c = document.createElement('canvas'); __cover.draw(c, 40, false); const G = __cover.G(), d = c.getContext('2d').getImageData(Math.round((G.spine.x + G.spineW / 2) * 40), 0, 1, c.height).data; const ys = []; for (let i = 0; i < c.height; i++) if (d[i * 4 + 2] > 180) ys.push(i / 40); return [ys[0], ys[ys.length - 1], G.H]; });
  assert.ok(logo[0] > logo[2] - 1.5 && logo[1] < logo[2] - 0.45, 'the logo is at the foot of the spine: ' + logo);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/back.png' });
  assert.deepEqual(problems, []); await ctx.close();
});

test('Hardcover and IngramSpark: the printer\'s own sizes, no download on a guess, a PDF at exactly that size', { timeout: 90000 }, async () => {
  const { ctx, page, problems } = await start({ pages: 300 });
  await page.click('button[data-mode="hard"]'); await page.waitForTimeout(300);
  assert.match(await page.textContent('.cover-info'), /Full hardcover.*A guess until you type in the sizes from Amazon/s);
  let saved = 0; page.on('download', () => saved++);
  await page.click('text="Download the hardcover (PDF)"'); await page.waitForFunction(() => /First type in the sizes/.test(document.body.textContent)); assert.equal(saved, 0);
  await page.selectOption('select[data-k="printer"]', 'ingram');
  await page.fill('input[data-k="fullW"]', '14.38'); await page.fill('input[data-k="fullH"]', '10.5'); await page.fill('input[data-k="spineIn"]', '0.5'); await page.waitForTimeout(200);
  const G = await page.evaluate(() => __cover.G());
  assert.equal(G.W, 14.38); assert.equal(G.H, 10.5); assert.ok(Math.abs(G.spine.x + G.spine.w / 2 - 7.19) < 0.001, 'the spine is in the middle');
  const t = await box(page, 'title'); assert.ok(t.x > G.spine.x + G.spine.w + 0.5, 'the title keeps off the hinge'); assert.ok(t.x + t.w < G.W - 0.625, 'and off the wrap');
  assert.ok(!/A guess/.test(await page.textContent('.cover-info')));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/hard.png' });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text="Download the hardcover (PDF)"')]);
  assert.match(fs.readFileSync(await dl.path()).toString('latin1'), /MediaBox \[0 0 1035\.36 756\]/);
  // A paperback from the same printer needs its own spine; Amazon's needs nothing typed
  await page.click('button[data-mode="paper"]'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => __cover.G().typed), false);
  await page.fill('input[data-k="spineIn"]', '0.7'); await page.waitForTimeout(150); assert.ok(Math.abs(await page.evaluate(() => __cover.G().W) - (12 + 0.7 + 0.25)) < 0.001);
  await page.selectOption('select[data-k="printer"]', 'kdp'); await page.waitForTimeout(150); assert.equal(await page.evaluate(() => __cover.G().typed), true);
  assert.deepEqual(problems, []); await ctx.close();
});

test('Ad pictures in 3D in every shape, free photos, and the cover on the library card', { timeout: 90000 }, async () => {
  const { ctx, page, problems, B } = await start({ tagline: 'The sea keeps its own', bg: '#7a3020', bg2: '#201010' });
  await page.click('text="Ad pictures and the book in 3D"'); await page.waitForSelector('.cover-ad');
  const looks = await page.evaluate(() => { const out = []; for (const shape of ['square', 'wide', 'tall']) for (const kind of ['book', 'reader', 'pair', 'flat']) { Object.assign(__ad.o, { shape, kind }); __ad.go(); out.push([__ad.c.width, __ad.c.height, __ad.c.toDataURL('image/jpeg', 0.4)]); } return out; });
  assert.deepEqual([looks[0], looks[4], looks[8]].map((x) => x.slice(0, 2)), [[1080, 1080], [1200, 628], [1080, 1920]]);
  assert.equal(new Set(looks.map((x) => x[2])).size, 12);
  if (SHOTS) for (const [i, n] of [[0, 'book'], [6, 'pair'], [9, 'reader']]) fs.writeFileSync(SHOTS + '/ad-' + n + '.jpg', Buffer.from(looks[i][2].split(',')[1], 'base64'));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('dialog >> text="Download the picture"')]); assert.match(dl.suggestedFilename(), /ad tall\.jpg$/);
  await page.click('dialog >> text="Close"');
  // Free photos: only public domain and CC0 are asked for; the first address refuses, so the library's copy is used
  const png = Buffer.from((await picture(page, '#c01010')).split(',')[1], 'base64'), asked = [];
  await ctx.route('https://api.openverse.org/**', (r) => { const u = new URL(r.request().url()); if (/thumb/.test(u.pathname)) return r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png }); asked.push(u.searchParams.get('license') + '|' + u.searchParams.get('q')); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ page_count: 1, results: [{ id: '1', title: 'Red castle', url: 'https://photos.example/1.png', thumbnail: 'https://api.openverse.org/v1/images/1/thumb/', width: 3000, height: 4000 }] }) }); });
  await ctx.route('https://photos.example/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: png })); // no permission header: the browser refuses it
  await page.click('text="Free photos"'); await page.fill('dialog input', 'castle'); await page.click('dialog >> text="Look"');
  await page.click('dialog >> text=Red castle'); await until(page, () => /^data:image/.test(__cover.D().art));
  assert.deepEqual(asked, ['cc0,pdm|castle']);
  // Openverse's 10 searches a day used up: Commons takes over, and only free licenses are shown
  await ctx.route('https://api.openverse.org/**', (r) => r.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  const info = (n, lic) => [{ mime: 'image/jpeg', width: 2000, height: 3000, url: 'https://upload.wikimedia.org/' + n + '.jpg', thumburl: 'https://upload.wikimedia.org/thumb/400px-' + n + '.jpg', extmetadata: { LicenseShortName: { value: lic } } }];
  await ctx.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png }));
  await ctx.route('https://commons.wikimedia.org/**', (r) => { asked.push(new URL(r.request().url()).searchParams.get('gsrsearch')); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ query: { pages: { 7: { pageid: 7, index: 2, title: 'File:Old tower.jpg', imageinfo: info('a', 'Public domain') }, 8: { pageid: 8, index: 1, title: 'File:Not free.jpg', imageinfo: info('b', 'CC BY-SA 4.0') } } } }) }); });
  const art = await page.evaluate(() => __cover.D().art);
  await page.click('text="Free photos"'); await page.fill('dialog input', 'tower'); await page.click('dialog >> text="Look"'); await page.waitForSelector('dialog >> text=Old tower');
  assert.equal(await page.locator('dialog >> text=Not free').count(), 0);
  assert.match(asked[1], /^tower .*Q6938433/);
  await page.evaluate(() => __cover.set({ art: '' })); await page.click('dialog >> text=Old tower'); await until(page, () => /^data:image/.test(__cover.D().art)); assert.ok(art);
  // On the library card
  await page.click('text="Use it as this book\'s ebook cover"'); await page.waitForFunction(() => /It is the cover in Book details/.test(document.body.textContent));
  await page.goto(site.base + '#/books'); await page.waitForFunction(() => { const i = document.querySelector('.card .card-cover'); return i && i.naturalWidth > 0; });
  assert.ok(await page.evaluate(() => Math.max(document.querySelector('.card-cover').naturalWidth, document.querySelector('.card-cover').naturalHeight)) <= 200, 'a small copy, not the big one');
  await until(page, async (B) => { const d = (await DB.getBook(B)).details; return !!d.thumb && d.thumb.length < d.cover.length; }, B);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/lib.png' });
  assert.deepEqual(problems.filter((p) => !/photos\.example|CORS|ERR_FAILED/.test(p)), []); await ctx.close();
});

test('The new cover tools fit a phone', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start(null, { width: 360, height: 740 });
  await page.click('button[data-mode="hard"]'); await page.click('summary:has-text("Ready-made looks")'); await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
  assert.deepEqual(problems, []); await ctx.close();
});
