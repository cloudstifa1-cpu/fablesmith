/* Typing on pages that turn side to side, and paper color. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch, until } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

const LONG = Array.from({ length: 40 }, (_, i) => 'Paragraph ' + (i + 1) + '. The rain came down on the old stone bridge while Mara counted the lanterns along the river, one by one, until morning.').join('\n');
const SHOTS = process.env.SHOTS;

async function start(viewport, settings) {
  const { ctx, page } = await openSite(b, site.base, { viewport });
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  const ids = await page.evaluate(async ([text, set]) => {
    for (const k in set) await DB.setSetting(k, set[k]);
    await DB.createNote({ title: 'Mara', type: 'character' });
    const bk = await DB.createBookFrom('River Book', [{ title: 'One', body: text }, { title: 'Two', body: 'A short second chapter.' }]);
    return { book: bk.id, ch: (await DB.listChapters(bk.id)).map((c) => c.id) };
  }, [LONG, settings || {}]);
  const go = async (hash) => { await page.goto(site.base + '#/' + hash.replace(/^#\//, '')); await page.reload(); await page.waitForTimeout(500); };
  return { ctx, page, problems, ids, go };
}
const state = (page) => page.evaluate(() => {
  const ta = document.querySelector('.page-text'), box = ta.getBoundingClientRect(), stride = ta.clientWidth + 40;
  const r = ta.rectAt(ta.selectionEnd);
  return { count: document.querySelector('.wf-count').textContent, page: ta.scrollLeft / stride, s: ta.selectionEnd, len: ta.value.length,
    caretIn: r.x >= box.left - 2 && r.x <= box.right + 2 && r.y >= box.top - 2 && r.y + r.h <= box.bottom + 3,
    barBottom: document.querySelector('.wf-bar').getBoundingClientRect().bottom, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
});

for (const [name, viewport] of [['phone', { width: 360, height: 740 }], ['computer', { width: 1280, height: 800 }]]) {
  test('Side to side writing on a ' + name + ': type on pages, turn them, and the page follows the cursor', { timeout: 90000 }, async () => {
    const { ctx, page, problems, ids, go } = await start(viewport);
    const wr = '#/write/' + encodeURIComponent(ids.ch[0]);
    // Off until chosen: the writing page scrolls as before
    await go(wr); await page.waitForSelector('.page-text');
    assert.equal(await page.locator('.wf-bar').count(), 0);
    // Turned on from Options
    await page.click('button[aria-label="Chapter tools and options"]');
    await page.click('.sheet >> text=Light or dark');
    await page.click('.sheet >> text=Writing page: Scroll up and down'); await page.click('.sheet >> text=sized to my screen');
    await page.waitForSelector('.wf-bar'); await page.waitForTimeout(400);
    let st = await state(page);
    const total = +st.count.split(' of ')[1];
    assert.ok(/^1 of/.test(st.count) && total > 2, st.count);
    assert.ok(st.barBottom <= st.vh && st.sw <= viewport.width && st.sh <= st.vh, 'fits the screen: ' + JSON.stringify(st));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '-1.png' });
    // Arrows turn a whole page
    await page.click('.wf-bar button[aria-label="Next page"]'); await page.waitForTimeout(700);
    st = await state(page);
    assert.ok(/^2 of/.test(st.count) && Math.abs(st.page - 1) < 0.01, JSON.stringify(st));
    // Tap on page 2 and type there: the words land there and it stays on page 2
    const box = await page.locator('.page-text').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(150);
    const at = (await state(page)).s;
    await page.keyboard.type('ZEBRA ');
    await page.waitForTimeout(250);
    st = await state(page);
    assert.ok(at > 0 && st.s === at + 6 && Math.abs(st.page - 1) < 0.01 && st.caretIn, JSON.stringify([at, st]));
    // Typing past the end of the last page makes a new page and moves to it
    await page.evaluate(() => { const t = document.querySelector('.page-text'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await page.waitForTimeout(250);
    st = await state(page);
    assert.equal(st.count, total + ' of ' + total); assert.ok(st.caretIn);
    for (let i = 0; i < 24; i++) { await page.keyboard.press('Enter'); await page.keyboard.type('new ' + i); }
    await page.waitForTimeout(300);
    st = await state(page);
    assert.ok(+st.count.split(' of ')[1] > total && st.caretIn && Math.abs(st.page - Math.round(st.page)) < 0.01, JSON.stringify(st));
    // Page Up turns back; typing again returns to the cursor
    await page.keyboard.press('PageUp'); await page.waitForTimeout(700);
    assert.ok((await state(page)).page < st.page - 0.5);
    await page.keyboard.type('!'); await page.waitForTimeout(300);
    assert.ok((await state(page)).caretIn);
    // Everything typed is saved
    await until(page, async (id) => { const c = await DB.getChapter(id); return /ZEBRA /.test(c.body) && /new 23!$/.test(c.body); }, ids.ch[0]);
    // Past the last page is the next chapter; back from its first page is this chapter's last page
    await page.click('.wf-bar button[aria-label="Next page"]');
    await page.waitForFunction(() => /short second/.test((document.querySelector('.page-text') || {}).value || '')); await page.waitForTimeout(400);
    await page.click('.wf-bar button[aria-label="Previous page"]');
    await page.waitForFunction(() => /ZEBRA/.test((document.querySelector('.page-text') || {}).value || '')); await page.waitForTimeout(400);
    const c = (await state(page)).count.split(' of '); assert.equal(c[0], c[1]);
    // And it goes back to scrolling
    await page.click('button[aria-label="Chapter tools and options"]'); await page.click('.sheet >> text=Light or dark');
    await page.click('.sheet >> text=Writing page: Side to side'); await page.click('.sheet >> text=Scroll up and down'); await page.waitForTimeout(400);
    assert.equal(await page.locator('.wf-bar').count(), 0);
    assert.ok(!(await page.evaluate(() => document.body.classList.contains('write-flip'))));
    assert.deepEqual(problems, []);
    await ctx.close();
  });
}

test('Side to side writing: finger swipes, a small keyboard-open screen, the cursor pad and Find all turn pages', { timeout: 90000 }, async () => {
  const { ctx, page, problems, ids, go } = await start({ width: 360, height: 740 }, { writeFlip: true, cursorPad: true });
  await go('#/write/' + encodeURIComponent(ids.ch[0])); await page.waitForSelector('.wf-bar .cursor-pad');
  let st = await state(page);
  assert.ok(st.barBottom <= st.vh && st.sw <= 360);
  const swipe = (from, to) => page.evaluate(async ([a, z]) => {
    const el = document.querySelector('.page-text');
    const ev = (type, x) => { const t = new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t], changedTouches: [t] })); };
    ev('touchstart', a);
    for (let i = 1; i <= 6; i++) { ev('touchmove', a + (z - a) * i / 6); await new Promise((r) => setTimeout(r, 16)); }
    ev('touchend', z); await new Promise((r) => setTimeout(r, 700));
  }, [from, to]);
  await swipe(300, 60); st = await state(page); assert.ok(/^2 of/.test(st.count) && Math.abs(st.page - 1) < 0.01, st.count);
  await swipe(60, 300); st = await state(page); assert.ok(/^1 of/.test(st.count) && Math.abs(st.page) < 0.01, st.count);
  await swipe(300, 285); assert.ok(/^1 of/.test((await state(page)).count), 'a tiny move does not turn');
  // Cursor pad: down from the last line of page 1 goes to the first line of page 2, and up comes back
  await page.evaluate(() => { const t = document.querySelector('.page-text'); t.focus(); t.setSelectionRange(0, 0); });
  let last = 0, turned = false;
  for (let i = 0; i < 30 && !turned; i++) {
    last = (await state(page)).s; await page.click('.pad-down'); await page.waitForTimeout(60);
    st = await state(page); turned = /^2 of/.test(st.count);
    assert.ok(st.s > last && st.s - last < 90, 'one line at a time: ' + last + ' to ' + st.s);
  }
  assert.ok(turned && st.caretIn);
  await page.click('.pad-up'); await page.waitForTimeout(100);
  assert.ok(/^1 of/.test((await state(page)).count), 'up goes back a page');
  // The keyboard opens (less room): still fits, cursor still on the page
  await page.setViewportSize({ width: 360, height: 420 }); await page.waitForTimeout(400);
  st = await state(page);
  assert.ok(st.caretIn && st.barBottom <= 420, JSON.stringify(st));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/keyboard.png' });
  await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(400);
  // Find turns to the page with the word
  await page.evaluate(() => document.activeElement.blur());
  await page.click('button[aria-label="Chapter tools and options"]'); await page.click('text=Find and replace');
  await page.waitForFunction(() => document.activeElement.matches('.find-in'));   // typing before the box opens loses letters
  await page.keyboard.type('Paragraph 30'); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  assert.equal(await page.inputValue('.find-in'), 'Paragraph 30');
  const seen = await page.evaluate(() => { const t = document.querySelector('.page-text'), r = t.rectAt(t.value.indexOf('Paragraph 30')), q = t.getBoundingClientRect(); return r.x >= q.left - 1 && r.x < q.right; });
  assert.ok(seen, 'the found words are on the page showing');
  // The keyboard opening and closing (a new page size) stays with those words; so does any page being read
  const where = (words) => page.evaluate((w) => { const t = document.querySelector('.page-text'), r = t.rectAt(typeof w === 'number' ? w : t.value.indexOf(w)), q = t.getBoundingClientRect(); return r.x >= q.left - 1 && r.x < q.right; }, words);
  for (const height of [430, 740, 600]) { await page.setViewportSize({ width: 360, height }); await page.waitForTimeout(400); assert.ok(await where('Paragraph 30.'), 'still there at ' + height); }
  await page.click('.wf-bar button[aria-label="Previous page"]'); await page.waitForTimeout(700);
  const top = await page.evaluate(() => { const t = document.querySelector('.page-text'), q = t.getBoundingClientRect(); const v = t.value; for (let i = 0; i < v.length; i++) { if (i && !/\s/.test(v[i - 1])) continue; const r = t.rectAt(i); if (r.x >= q.left - 1 && r.x < q.right) return i; } return -1; });
  await page.setViewportSize({ width: 360, height: 430 }); await page.waitForTimeout(400);
  assert.ok(top > 0 && await where(top), 'the top of the page being read is still showing');
  assert.deepEqual(problems, []);
  await ctx.close();
});

const lum = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, z) => { const [x, y] = [lum(a), lum(z)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('Paper color: picked in Options, on the writing page, Page view, ebook preview, ebook file and PDF; printing stays white', { timeout: 90000 }, async () => {
  const { ctx, page, problems, ids, go } = await start({ width: 360, height: 740 }, { theme: 'dark' });
  const wr = '#/write/' + encodeURIComponent(ids.ch[0]);
  await go(wr); await page.waitForSelector('.page-text');
  await page.click('button[aria-label="Chapter tools and options"]'); await page.click('.sheet >> text=Light or dark');
  await page.click('.sheet >> text=Paper color: Standard'); await page.click('.sheet >> text=Cream');
  const CREAM = 'rgb(246, 236, 212)';
  const bg = (sel) => page.evaluate((s) => { const c = getComputedStyle(document.querySelector(s)); return [c.backgroundColor, c.color]; }, sel);
  await page.waitForFunction(() => document.documentElement.dataset.paper === 'cream');
  assert.equal((await bg('.paper'))[0], CREAM);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/cream-dark.png' });
  await go(wr); assert.equal((await bg('.paper'))[0], CREAM, 'kept after closing');
  // Every color is easy to read: words, title, small text, vault names
  for (const p of ['cream', 'tan', 'gray', 'black', 'white']) for (const theme of ['dark', 'light']) {
    const got = await page.evaluate(([k, t]) => { const d = document.documentElement; d.dataset.paper = k; d.dataset.theme = t; if (k === 'black') d.dataset.ink = 'light'; else delete d.dataset.ink;
      const back = getComputedStyle(document.querySelector('.paper')).backgroundColor;
      const ed = document.querySelector('.page-text');
      return { back, rows: ['.page-text', '.page-title', '.page-foot', '.pages-label', '.mode-pill'].map((s) => [s, getComputedStyle(document.querySelector(s)).color]).concat(['character', 'place', 'thing', 'note'].map((n) => [n, getComputedStyle(ed, '::highlight(fs-lk-' + n + ')').color])) }; }, [p, theme]);
    for (const [what, c] of got.rows) assert.ok(ratio(c, got.back) >= 4.5, p + '/' + theme + ' ' + what + ' ' + c + ' on ' + got.back);
  }
  // Page view and the ebook preview
  await go('#/pages/' + encodeURIComponent(ids.book)); await page.waitForSelector('.pv-page');
  assert.equal((await bg('.pv-page'))[0], CREAM);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/pageview.png' });
  // The ebook file carries the color; without one it has none
  const css = await page.evaluate(async (id) => { const bk = await DB.getBook(id), chs = await DB.listChapters(id); const t = (u) => new TextDecoder().decode(u); return [t(Books.epub(bk, chs, 'R', null, ['#f6ecd4', '#1f1a12'])).includes('background-color: #f6ecd4'), t(Books.epub(bk, chs, 'R')).includes('background-color')]; }, ids.book);
  assert.deepEqual(css, [true, false]);
  // PDF: asks; cream for a screen, white for printing
  await page.evaluate(() => { window.print = () => { window.printed = (window.printed || 0) + 1; }; });
  const pdf = async (choice, n) => {
    await page.evaluate((id) => { location.hash = '#/book/' + encodeURIComponent(id); }, ids.book); await page.waitForTimeout(400);
    await page.click('button[aria-label="Book options"]'); await page.click('.sheet >> text=Export as PDF'); await page.click('.sheet >> text=' + choice);
    await page.waitForFunction((k) => window.printed === k, n);
    await page.emulateMedia({ media: 'print' }); const c = (await bg('#print-root .pv-page'))[0]; await page.emulateMedia({ media: null }); return c;
  };
  assert.equal(await pdf('For reading on a screen', 1), CREAM);
  assert.equal(await pdf('For printing', 2), 'rgb(255, 255, 255)');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Side to side writing on real book pages: the same size and page breaks as Page view, blank lines and all', { timeout: 120000 }, async () => {
  for (const [name, viewport, format] of [
    ['computer', { width: 1280, height: 800 }, { page: 'trade', spacing: 1.15, margin: 0.75, print: true, theme: 'fantasy', chapterLabel: 'word' }],
    ['phone', { width: 360, height: 740 }, { page: 'letter', spacing: 2, indent: false }]]) {
    const { ctx, page, problems, ids, go } = await start(viewport, { writeFlip: 'book', cursorPad: false });
    await page.evaluate(async ([bk, ch, f]) => {
      const say = (i) => (i % 9 === 4 ? '> "Wait for me by the water," she said, and he did, for as long as the light held on.' : i % 13 === 6 ? '## A smaller heading' : 'Paragraph ' + i + '. ' + 'The rain came down on the **old** stone bridge while Mara counted the _lanterns_ along the river, one by one. '.repeat(1 + i % 5));
      await DB.updateBook(bk, { format: f });
      await DB.updateChapter(ch, { body: Array.from({ length: 60 }, (_, i) => say(i)).join('\n\n') });   // blank lines between paragraphs
    }, [ids.book, ids.ch[0], format]);
    await go('#/write/' + encodeURIComponent(ids.ch[0]));
    await page.waitForSelector('.bk-page .page-text'); await page.waitForFunction(() => /Pages/.test(document.querySelector('.pages-label').textContent));
    await page.waitForTimeout(300);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/book-' + name + '.png' });
    assert.ok(await page.evaluate(() => { const g = CSS.highlights.get('fs-lk-character'); return !!g && [...g].every((r) => r.toString() === 'Mara') && g.size > 5; }), 'vault names are colored on the page');
    // Where Page view starts each page is where each typing page starts
    const real = await page.evaluate(async () => { const n = document.querySelector('.pages-label').textContent.match(/\d+/g).map(Number); return n[1] - n[0] + 1; });
    const mine = await page.evaluate(() => { const t = document.querySelector('.page-text'); const starts = []; let last = -1; const w = t.clientWidth + 40, k = t.getBoundingClientRect().width / t.offsetWidth;
      const v = t.value; for (let i = 0; i < v.length; i += 1) { if (v[i] === '\n' || /[*_>#]/.test(v[i]) || (i && !/[\s*_]/.test(v[i - 1]))) continue; const r = t.rectAt(i); const p = Math.floor(((r.x - t.getBoundingClientRect().left) / k + t.scrollLeft + 20) / w); if (p > last) { starts.push(v.slice(i, i + 25)); last = p; } } return starts; });
    assert.equal(+(await page.textContent('.wf-count')).split(' of ')[1], real, name + ': as many pages as Page view');
    await go('#/pages/' + encodeURIComponent(ids.book)); await page.waitForFunction(() => /of \d+$/.test(document.querySelector('.pv-count').textContent)); await page.waitForTimeout(300);
    const theirs = await page.evaluate(([bk, ch]) => DB.getChapter(ch).then((c) => { const seen = []; for (const pg of document.querySelectorAll('.pv-page')) { const e = [...pg.querySelectorAll('.pv-content > [data-ch]')].find((x) => x.dataset.ch === ch && !x.classList.contains('pv-chapter')); if (e) seen.push(c.body.slice(+e.dataset.at, +e.dataset.at + 25)); } return seen; }), [ids.book, ids.ch[0]]);
    const plain = (s) => s.replace(/[*_>#]/g, '').trim().slice(0, 14);
    assert.ok(theirs.length > 4);
    assert.deepEqual(mine.map(plain), theirs.map(plain), name + ': pages start with the same words');
    // Type on page 2, and the page number of the book shows
    await go('#/write/' + encodeURIComponent(ids.ch[0])); await page.waitForSelector('.bk-page .page-text'); await page.waitForTimeout(900);
    await page.click('.wf-bar button[aria-label="Next page"]'); await page.waitForTimeout(700);
    const box = await page.locator('.editor').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.keyboard.type('ZEBRA '); await page.waitForTimeout(400);
    let st = await page.evaluate(() => { const t = document.querySelector('.page-text'), e = document.querySelector('.editor').getBoundingClientRect(), r = t.rectAt(t.selectionEnd); return { count: document.querySelector('.wf-count').textContent, ok: r.x > e.left && r.x < e.right && r.y >= e.top - 1 && r.y + r.h <= e.bottom + 1, v: /ZEBRA /.test(t.value), sh: document.documentElement.scrollHeight, vh: innerHeight, sw: document.documentElement.scrollWidth, num: document.querySelector('.bk-page .pv-num').textContent }; });
    assert.ok(/^2 of/.test(st.count) && st.ok && st.v && st.sh <= st.vh && st.sw <= viewport.width, JSON.stringify(st));
    assert.ok(+st.num >= 3, 'the book\'s page number: ' + st.num);
    // Going to the end of the chapter keeps the cursor in sight, even on a page taller than the screen
    await page.evaluate(() => { const t = document.querySelector('.page-text'); t.setSelectionRange(t.value.length, t.value.length); });
    await page.waitForTimeout(300); await page.keyboard.press('Enter'); await page.keyboard.type('The end'); await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => { const t = document.querySelector('.page-text'), e = document.querySelector('.editor').getBoundingClientRect(), r = t.rectAt(t.selectionEnd); return r.x > e.left && r.x < e.right && r.y >= e.top - 1 && r.y + r.h <= e.bottom + 1; }));
    await until(page, async (id) => { const c = await DB.getChapter(id); return /\nThe end$/.test(c.body) && /ZEBRA/.test(c.body) && /\n\nParagraph 1\./.test(c.body); }, ids.ch[0]);   // blank lines are still saved
    // Tapping the chapter title on the page changes it
    for (let i = 0; i < 40 && !(await page.isVisible('.bk-head')); i++) { await page.click('.wf-bar button[aria-label="Previous page"]'); await page.waitForTimeout(80); }
    await page.click('.bk-head .pv-chapter'); await page.fill('dialog input', 'The River'); await page.click('dialog >> text=Save');
    await page.waitForFunction(() => /The River/.test((document.querySelector('.bk-head') || {}).textContent || ''));
    assert.deepEqual(problems, []);
    await ctx.close();
  }
});

test('Paper color: any color of your own, always with readable words, kept after closing', { timeout: 60000 }, async () => {
  const { ctx, page, problems, ids, go } = await start({ width: 360, height: 740 });
  await go('#/write/' + encodeURIComponent(ids.ch[0])); await page.waitForSelector('.page-text');
  const mix = async (h, s, l) => {
    await page.click('button[aria-label="Chapter tools and options"]'); await page.click('.sheet >> text=Light or dark'); await page.click('.sheet >> text=Paper color'); await page.click('.sheet >> text=Any color');
    for (const [n, v] of [['Color', h], ['Strength', s], ['Light or dark', l]]) await page.locator('input[type=range][aria-label="' + n + '"]').fill(String(v));
    if (SHOTS) await page.screenshot({ path: SHOTS + '/mix.png' });
    await page.click('text=Use this color'); await page.waitForTimeout(200);
    return page.evaluate(() => { const g = (s) => getComputedStyle(document.querySelector(s)), ed = document.querySelector('.page-text');
      return { back: g('.paper').backgroundColor, cs: [g('.page-text').color, g('.mode-pill').color, g('.pages-label').color].concat(['character', 'place', 'thing', 'note'].map((n) => getComputedStyle(ed, '::highlight(fs-lk-' + n + ')').color)) }; });
  };
  for (const c of [[210, 60, 85], [300, 50, 50], [120, 40, 12], [30, 80, 60]]) {
    const got = await mix(...c);
    for (const x of got.cs) assert.ok(ratio(x, got.back) >= 4.5, c + ': ' + x + ' on ' + got.back);
  }
  const before = await page.evaluate(() => getComputedStyle(document.querySelector('.paper')).backgroundColor);
  await go('#/write/' + encodeURIComponent(ids.ch[0]));
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.paper')).backgroundColor), before);
  await go('#/pages/' + encodeURIComponent(ids.book)); await page.waitForSelector('.pv-page');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.pv-page')).backgroundColor), before);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Real book pages with a big first letter, small capitals, footnotes and pictures break where Page view does', { timeout: 180000 }, async () => {
  for (const [name, format, seed] of [['plain', { page: 'trade', spacing: 1.15, margin: 0.75 }, 1], ['novel', { page: 'trade', spacing: 1.15, margin: 0.75, print: true, dropCap: true, smallCaps: true }, 2], ['wide', { page: 'letter', spacing: 2, dropCap: true, indent: false }, 3], ['digest', { page: 'digest', spacing: 1.3, smallCaps: true }, 4]]) {
    if (process.env.BROWSER === 'webkit' && name === 'wide') continue; // Safari can be a line off with spaced paragraphs (GAPS.md)
    const { ctx, page, problems, ids, go } = await start({ width: 1280, height: 900 }, { writeFlip: 'book', cursorPad: false });
    await page.evaluate(async ([bk, ch, f, seed]) => {
      const c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#2050d0'; g.fillRect(0, 0, 300, 200);
      const n = await DB.createNote({ title: 'Boat', type: 'thing', body: '' }); await DB.updateNote(n.id, { image: c.toDataURL() });
      const pics = { 7: '[PICTURE: Boat | A blue boat | small]', 13: '[PICTURE: Boat]', 19: '[PICTURE: Boat | The boat again | medium]', 27: '[PICTURE: Boat || whole page]', 35: '[PICTURE: Boat | On the water | half]', 44: '[PICTURE: Boat | | small, left]', 50: '[PICTURE: Missing one]' };
      const say = (i) => pics[i] || (i % 11 === 5 ? '## A heading ' + i : 'P' + i + ' ' + 'The rain came down on the **old** stone bridge while Mara counted the lanterns along the water. '.repeat(1 + ((i * 7 + seed) % 5)) + (i % 4 === 1 ? 'It was never the same again.[^A long note about this, number ' + i + ', that nobody reads until the very end of the book.] So they say.' : ''));
      await DB.updateBook(bk, { format: f });
      await DB.updateChapter(ch, { body: Array.from({ length: 62 }, (_, i) => say(i)).join('\n\n') });
    }, [ids.book, ids.ch[0], format, seed]);
    await go('#/write/' + encodeURIComponent(ids.ch[0]));
    await page.waitForSelector('.bk-page .page-text'); await page.waitForFunction(() => /Pages/.test(document.querySelector('.pages-label').textContent) && document.querySelectorAll('.rb-picimg').length >= 6); await page.waitForTimeout(600);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/real-' + name + '.png' });
    // The page each paragraph, heading and picture begins on, and the last page of each
    const mine = await page.evaluate(() => { const t = document.querySelector('.page-text'), k = t.getBoundingClientRect().width / t.offsetWidth, w = t.clientWidth + 40, left = t.getBoundingClientRect().left; const of = (r) => Math.floor(((r.left - left) / k + t.scrollLeft + 20) / w); return [...t.children].filter((b) => b.textContent.trim()).map((b) => { const r = [...b.getClientRects()].filter((x) => x.height > 1); return [b.textContent.slice(0, 14), of(r[0]), of(r[r.length - 1])]; }); });
    const fnText = await page.evaluate(() => document.querySelector('.page-text').value.includes('[^A long note about this, number 1,')); assert.ok(fnText, 'the note is still in the text');
    await go('#/pages/' + encodeURIComponent(ids.book)); await page.waitForFunction(() => /of \d+$/.test(document.querySelector('.pv-count').textContent)); await page.waitForTimeout(300);
    const theirs = await page.evaluate(([ch]) => DB.getChapter(ch).then((c) => { const at = new Map(); let base = -1; [...document.querySelectorAll('.pv-page')].forEach((pg, i) => { for (const e of pg.querySelectorAll('[data-ch]')) if (e.dataset.ch === ch && !e.classList.contains('pv-chapter') && !e.classList.contains('pv-note')) { if (base < 0) base = i; const key = e.textContent.slice(0, 14); (at.get(+e.dataset.at) || at.set(+e.dataset.at, [key, i - base, i - base]).get(+e.dataset.at)); } }); return [...at.values()]; }), [ids.ch[0]]);
    // Page view cuts a paragraph into pieces: compare where every paragraph starts
    const starts = (list) => list.filter((x) => /^(P\d+|A heading \d+|## A heading)/.test(x[0])).map((x) => x[0].replace(/^## /, '').split(' ').slice(0, x[0].startsWith('P') ? 1 : 3).join(' ') + '@' + x[1]);
    const a = starts(mine), z = starts(theirs);
    assert.ok(z.length > 40);
    assert.deepEqual(a, z, name + ': every paragraph and heading begins on the same page');
    assert.deepEqual(problems, []); await ctx.close();
  }
});
