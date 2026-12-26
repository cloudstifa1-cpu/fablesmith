/* Screenplay production, part two (production.js, app/07b-production.js): locked pages (12A), only the changed
   pages, cast numbers, dates, day out of days, call sheets and the budget. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });
const SHOTS = process.env.SHOTS;
async function until(page, fn, arg) { for (let i = 0; i < 100; i++) { if (await page.evaluate(fn, arg)) return; await page.waitForTimeout(100); } assert.fail('never became true: ' + fn); }
async function start(body, viewport) {
  const { ctx, page } = await openSite(b, site.base, { viewport: viewport || { width: 1440, height: 1000 } });
  const problems = watch(page, site.base);
  await page.addInitScript(() => { window.printed = 0; window.print = () => { window.printed++; }; });
  await page.goto(site.base); await page.waitForFunction(() => window.DB && window.Production);
  const ids = await page.evaluate(async (body) => { const bk = await DB.createBook('Night Shift', 'screenplay'); const ch = (await DB.listChapters(bk.id))[0]; await DB.updateChapter(ch.id, { body }); return { B: bk.id, C: ch.id }; }, body);
  const go = async (h) => { await page.goto(site.base + '#/' + h.replace(/^#\//, '')); await page.reload(); };
  const edit = (from, to) => page.evaluate(async ([C, from, to]) => { const c = await DB.getChapter(C); if (!c.body.includes(from)) throw new Error('no ' + from); await DB.updateChapter(C, { body: c.body.replace(from, () => to) }); }, [ids.C, from, to]);
  const menu = async (item) => { await go('#/book/' + encodeURIComponent(ids.B)); await page.click('button[aria-label="Screenplay options"]'); await page.click('text=' + item); };
  // Every page: its number and its words
  const pages = async () => { await go('#/pages/' + encodeURIComponent(ids.B)); await page.waitForFunction(() => /of \d+$/.test(document.querySelector('.pv-count').textContent)); return page.evaluate(() => [...document.querySelectorAll('.spp')].slice(1).map((p) => ({ n: (p.querySelector('.spp-num') || { textContent: '1.' }).textContent.replace(/\.$/, ''), text: [...p.querySelectorAll('.spp-el')].map((e) => e.textContent).join(' | '), marked: !!p.querySelector('.spp-rev') }))); };
  return { ctx, page, problems, go, edit, menu, pages, ...ids };
}
// A long script: long actions and long speeches, so pages begin inside both
const LONG = Array.from({ length: 60 }, (_, i) => `INT. ROOM ${i + 1} - ${i % 3 ? 'DAY' : 'NIGHT'}\n\n` + Array.from({ length: 5 }, (_, k) => `Line ${i + 1}.${k + 1} of the action goes here. Mara walks over to the far window. She looks out at the rain for a while.`).join(' ') + `\n\n${i % 2 ? 'MARA' : 'KAEL'}\n` + Array.from({ length: 6 }, (_, k) => `Speech ${i + 1}.${k + 1}, and I mean every word of it.`).join(' ') + '\n').join('\n');

test('Locked pages: every page stays the same, added words go on an A page, a page cut out joins the next, and later revisions keep them', { timeout: 180000 }, async () => {
  const S = await start(LONG), { page, ctx, problems } = S;
  const p0 = await S.pages();
  assert.ok(p0.length > 14);
  const inside = p0.filter((p) => /^\S+ \(CONT'D\)/.test(p.text)).length, midAction = p0.filter((p) => !/^(INT|MARA|KAEL|Line \d+\.1 )/.test(p.text)).length;
  assert.ok(inside >= 1 && midAction >= 1, 'some pages begin inside a speech and some inside an action: ' + inside + ', ' + midAction);
  await S.menu('Revisions'); await page.click('dialog[open] button:has-text("Lock the pages")');
  await until(page, async (B) => ((((await DB.getBook(B)).production || {}).lock || {}).starts || []).length, S.B);
  assert.deepEqual(await S.pages(), p0, 'locking changes nothing');
  // A long addition on page 5
  await S.menu('Revisions'); await page.click('dialog[open] button:has-text("Start the Blue revision")');
  await until(page, async (B) => !!(await DB.getBook(B)).production.rev, S.B);
  const mark = /Line (\d+\.2) /.exec(p0[4].text)[0];
  await S.edit(mark, mark.replace('Line', 'NEW WORDS. ' + 'Something else happens here, slowly. '.repeat(45) + 'Line'));
  const p1 = await S.pages();
  assert.deepEqual(p1.map((p) => p.n), [...p0.slice(0, 5).map((p) => p.n), '5A', ...p0.slice(5).map((p) => p.n)]);
  const same = (a, b, skip) => a.filter((p) => !skip.includes(p.n)).forEach((p) => assert.equal(p.text, b.find((x) => x.n === p.n).text, 'page ' + p.n + ' is the same'));
  same(p0, p1, ['5']);
  assert.deepEqual(p1.filter((p) => p.marked).map((p) => p.n).filter((n) => n !== '5' && n !== '5A'), [], 'only pages 5 and 5A are marked');
  // The next revision keeps 5A; more words there make 5B
  await S.menu('Revisions'); await page.click('dialog[open] button:has-text("Start the Pink revision")');
  await until(page, async (B) => (await DB.getBook(B)).production.rev.n === 2, S.B);
  const p2 = await S.pages(); assert.deepEqual(p2.map((p) => [p.n, p.text]), p1.map((p) => [p.n, p.text]));
  const more = /Speech \d+\.3|Line \d+\.\d/.exec(p2.find((p) => p.n === '5A').text)[0];
  await S.edit(more, 'MORE STILL. ' + 'And then another thing happens to her. '.repeat(50) + more);
  const p3 = await S.pages(); assert.ok(p3.some((p) => p.n === '5B'), p3.map((p) => p.n).join(' ')); same(p2, p3, ['5', '5A']);
  // Page 9's scenes cut out whole: everything after keeps its number
  const cut = await page.evaluate(async (C) => { const c = await DB.getChapter(C); const a = c.body.indexOf('INT. ROOM 32 '), z = c.body.indexOf('INT. ROOM 41 '); await DB.updateChapter(C, { body: c.body.slice(0, a) + c.body.slice(z) }); return z - a; }, S.C); assert.ok(cut > 3000);
  const p4 = await S.pages(); const joined = p4.find((p) => /-/.test(p.n)); assert.ok(joined, 'a joined page: ' + p4.map((p) => p.n).join(' '));
  same(p3.slice(-8), p4, []);
  // Only the changed pages
  await S.menu('Revisions'); await page.click('dialog[open] button:has-text("Print only the changed pages")');
  await page.waitForFunction(() => window.printed === 1);
  const out = await page.evaluate(() => [...document.querySelectorAll('#print-root .spp')].map((p) => [p.querySelector('.spp-num').textContent, !!p.querySelector('.spp-rev')]));
  assert.ok(out.length >= 2 && out.length < p4.length / 2 && out.every((x) => x[1]), JSON.stringify(out));
  // Unlocked: 1, 2, 3 again
  await S.menu('Revisions'); await page.click('dialog[open] button:has-text("Unlock the pages")'); await page.click('dialog[open] button:has-text("Unlock")');
  await until(page, async (B) => !(await DB.getBook(B)).production.lock, S.B);
  assert.ok((await S.pages()).every((p, i) => p.n === String(i + 1)));
  assert.deepEqual(problems, []); await ctx.close();
});

test('Page labels, words taken out, dates and day out of days', { timeout: 60000 }, async () => {
  const { page, ctx } = await start('INT. A - DAY\n\nX.\n');
  const r = await page.evaluate(() => {
    const P = Production, els = (t) => Script.parse(t), by = new Map([['1', { cast: ['MARA'] }], ['2', { cast: ['KAEL'] }], ['3', { cast: ['MARA', 'KAEL'] }]]);
    const days = [{ scenes: ['1'] }, { scenes: ['2'] }, { scenes: ['3'] }, { scenes: [] }];
    return {
      next: [P.nextPage('12', new Set(['12'])), P.nextPage('12A', new Set(['12A'])), P.nextPage('12', new Set(['12', '12A'])), P.nextPage('12H', new Set()), P.nextPage('12-14', new Set())],
      gone: [...P.changed(els('INT. A - DAY\n\nOne.\n\nThree.\n'), els('INT. A - DAY\n\nOne.\n\nTwo.\n\nThree.\n'))],
      swap: [...P.changed(els('INT. A - DAY\n\nOne.\n\nNew.\n\nThree.\n'), els('INT. A - DAY\n\nOne.\n\nTwo.\n\nThree.\n'))],
      same: [...P.changed(els('INT. A - DAY\n\nOne.\n'), els('INT. A - DAY\n\nOne.\n'))],
      dates: P.fillDates(JSON.parse(JSON.stringify(days)), '2027-01-07', [0, 6]).map((d) => d.date),
      dood: P.dayOutOfDays(days, by, ['MARA', 'KAEL', 'NOBODY']).map((x) => [x.codes.join(','), x.work, x.hold]),
      ids: P.castIds([{ cast: ['A', 'B'] }, { cast: ['B'] }, { cast: ['C'] }], { C: { id: 1 } }),
    };
  });
  assert.deepEqual(r.next, ['12A', '12B', 'A12A', '12J', '14A']);
  assert.deepEqual(r.gone, [2]); assert.deepEqual(r.swap, [2]); assert.deepEqual(r.same, []);
  assert.deepEqual(r.dates, ['2027-01-07', '2027-01-08', '2027-01-11', '2027-01-12'], 'the weekend is skipped');
  assert.deepEqual(r.dood, [['SW,H,WF,', 2, 1], [',SW,WF,', 2, 0], [',,,', 0, 0]]);
  assert.deepEqual([r.ids.A.id, r.ids.B.id, r.ids.C.id], [3, 2, 1], 'a number once given stays');
  await ctx.close();
});

test('Cast numbers, call sheet and budget: filled in, kept, printed, and the sums are right', { timeout: 120000 }, async () => {
  const S = await start('INT. KITCHEN - NIGHT #1#\n\nMara grabs a KNIFE.\n\nMARA\nWho is there?\n\nEXT. GARDEN - DAY #2#\n\nKael waits.\n\nKAEL\nHurry.\n\nMARA\nNo.\n\nINT. HALL - DAY #3#\n\nQuiet.\n\nKAEL\nOh.\n\nMARA\nYes.\n'), { page, ctx, problems } = S;
  await page.evaluate(async (B) => DB.updateBook(B, { production: { tags: { 1: { props: 'knife, lamp' } }, days: [{ scenes: ['2'], note: '' }, { scenes: ['1'], note: '' }, { scenes: ['3'], note: '' }], perDay: 5 } }), S.B);
  await S.menu('Production: breakdown'); await page.click('.prod-tab:has-text("Shooting schedule")');
  await page.fill('input[aria-label="First shoot date"], input[aria-label="First shoot day"]', '2027-01-08');
  await until(page, async (B) => (await DB.getBook(B)).production.days.map((d) => d.date).join() === '2027-01-08,2027-01-11,2027-01-12', S.B);
  await page.click('.prod-tab:has-text("Cast")');
  assert.equal(await page.inputValue('input[aria-label="Cast number of MARA"]'), '1');
  await page.fill('input[aria-label="Actor playing MARA"]', 'June Hart'); await page.fill('input[aria-label="Pay a day for MARA"]', '200'); await page.fill('input[aria-label="Pay a day for KAEL"]', '100'); await page.press('input[aria-label="Pay a day for KAEL"]', 'Tab');
  assert.match(await page.textContent('.prod-dood'), /KAELSWHWF213/);
  if (SHOTS) await page.screenshot({ path: SHOTS + '/cast.png' });
  await page.fill('input[aria-label="Cast number of KAEL"]', '1'); await page.press('input[aria-label="Cast number of KAEL"]', 'Tab'); await page.waitForTimeout(100);
  assert.equal(await page.inputValue('input[aria-label="Cast number of MARA"]'), '2', 'they trade places');
  await page.click('.prod-tab:has-text("Call sheets")'); await page.selectOption('select[aria-label="Shoot day"]', '1');
  await page.fill('input[aria-label="General crew call"]', '06:30'); await page.fill('textarea[aria-label="Location and address"]', '12 Oak Street, Tulsa'); await page.fill('input[aria-label="On set time for MARA"]', '08:00');
  await page.click('summary:has-text("Company and crew")'); await page.fill('input[aria-label="Director"]', 'Raven'); await page.click('text="Add a crew member"'); await page.fill('input[aria-label="Name of crew member 1"]', 'Sam Bell'); await page.fill('input[aria-label="Job of crew member 1"]', 'Camera'); await page.press('input[aria-label="Job of crew member 1"]', 'Tab');
  const sheet = await page.innerText('.call-sheet');
  for (const re of [/Day 2 of 3/, /January 11, 2027/, /6:30 AM/, /12 Oak Street, Tulsa/, /INT KITCHEN/, /MARA\s+June Hart\s+W\s/, /8:00 AM/, /knife, lamp/, /Camera\s+Sam Bell/, /Nearest hospital: not filled in yet/, /Next: day 3/]) assert.match(sheet, re);
  assert.ok(!/KAEL/.test(sheet), 'Kael is on hold that day');
  if (SHOTS) await (await page.$('.call-sheet')).screenshot({ path: SHOTS + '/call.png' });
  await page.click('button:has-text("Print or save as PDF")'); await page.waitForFunction(() => window.printed === 1); assert.match(await page.evaluate(() => document.getElementById('print-root').textContent), /Sam Bell/);
  await page.click('.prod-tab:has-text("Budget")');
  await page.fill('input[aria-label="How many: Camera"]', '3'); await page.press('input[aria-label="How many: Camera"]', 'Tab'); await page.fill('input[aria-label="Price: Camera"]', '500'); await page.press('input[aria-label="Price: Camera"]', 'Tab');
  await page.check('input[aria-label="Camera is paid to a person"]'); await page.fill('input[aria-label="Payroll costs percent"]', '10'); await page.press('input[aria-label="Payroll costs percent"]', 'Tab');
  // Mara 3 work days x 200, Kael 2 work + 1 hold x 100, camera 1,500: 2,400; payroll 240; 10% spare 264
  await page.waitForFunction(() => document.querySelector('.prod-total b').textContent === '2,904');
  if (SHOTS) await page.screenshot({ path: SHOTS + '/budget.png' });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text="Download as a spreadsheet"')]); assert.match(fs.readFileSync(await dl.path(), 'utf8'), /TOTAL,,,,2904/);
  // All kept, and the breakdown is still there
  await S.menu('Production: breakdown'); await page.click('.prod-tab:has-text("Budget")'); assert.equal(await page.textContent('.prod-total b'), '2,904');
  assert.equal(await page.evaluate(async (B) => (await DB.getBook(B)).production.tags[1].props, S.B), 'knife, lamp');
  assert.deepEqual(problems, []); await ctx.close();
});
