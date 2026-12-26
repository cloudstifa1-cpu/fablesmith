/* Checks for writing tools: free AI, a scene drafted from its card, split screen, and who says what. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch, until } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

const BOX = '.page-text';
async function start(bodies, viewport) {
  const { ctx, page } = await openSite(b, site.base, { viewport: viewport || { width: 1400, height: 900 } });
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  const r = await page.evaluate(async (bodies) => { const bk = await DB.createBookFrom('Tool Book', bodies.map((body, i) => ({ title: 'Ch ' + (i + 1), body }))); return { bk: bk.id, ids: (await DB.listChapters(bk.id)).map((c) => c.id) }; }, bodies);
  const open = async (i = 0) => { await page.goto(site.base + '#/write/' + encodeURIComponent(r.ids[i])); await page.reload(); await page.waitForSelector(BOX); await page.waitForTimeout(400); };
  return { ctx, page, problems, open, ...r };
}
const body = (page, id) => page.evaluate(async (id) => (await DB.getChapter(id)).body, id);

test('AI without a key: the website\'s free AI drafts the scene from its card, and nothing goes in until you say so', { timeout: 60000 }, async () => {
  const { ctx, page, problems, open, ids } = await start(['Mara ran.\n* * *\nThe gate.']);
  await page.evaluate(async () => { const n = await DB.createNote({ title: 'Toll', type: 'character', body: 'A one-eyed smith.' }); return n; });
  await open();
  await page.evaluate(() => { window.asked = []; window.FABLE_FREE_AI = async (o) => { window.asked.push(o); return 'She pushed it open.\n\n“Hello?”'; }; }); // after the page opens: the website brings its own
  assert.deepEqual(await page.evaluate(() => [FableAI.connected(), FableAI.free(), FableAI.ownKey()]), [true, true, false]);
  await page.evaluate((q) => { const t = document.querySelector(q); t.focus(); t.setSelectionRange(22, 22); }, BOX);
  await page.click('button[aria-label="AI help"]'); await page.click('dialog >> text=Draft this scene from its card');
  await page.fill('dialog textarea', 'Toll lets Mara through the gate.'); await page.click('dialog button:has-text("Save")');
  await page.waitForSelector('.draft-box');
  const sent = await page.evaluate(() => window.asked[0].messages[0].content);
  assert.match(sent, /Toll lets Mara through/); assert.match(sent, /one-eyed smith/, 'vault notes on who the card names'); assert.match(sent, /The scene so far[\s\S]*The gate\./);
  assert.equal(await body(page, ids[0]), 'Mara ran.\n* * *\nThe gate.', 'nothing went in yet');
  await page.click('dialog >> text="Put it in"');
  await until(page, async (id) => (await DB.getChapter(id)).body === 'Mara ran.\n* * *\nThe gate.\nShe pushed it open.\n“Hello?”', ids[0]);
  await page.click('button[aria-label="Undo"]'); await until(page, async (id) => (await DB.getChapter(id)).body === 'Mara ran.\n* * *\nThe gate.', ids[0]);
  await page.click('button[aria-label="AI help"]'); await page.click('dialog >> text=AI settings'); assert.match(await page.textContent('dialog'), /website's free AI/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Split screen: a second chapter beside the page, written in and saved on its own, remembered, and back to the vault', { timeout: 60000 }, async () => {
  const { ctx, page, problems, open, ids } = await start(['One.', 'Two.', 'Three.']);
  await open(0);
  await page.click('.split-tabs >> text=Second chapter'); await page.waitForSelector('.split-text');
  assert.equal(await page.evaluate(() => document.querySelector('.split-text').value), 'Two.');
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/split.png' });
  const type = async (q, t) => { await page.evaluate((q) => { const x = document.querySelector(q); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, q); await page.keyboard.type(t); };
  await type('.split-text', ' More.'); await type(BOX, ' Also.');
  await until(page, async (ids) => (await DB.getChapter(ids[0])).body === 'One. Also.' && (await DB.getChapter(ids[1])).body === 'Two. More.', ids);
  await page.evaluate(() => document.querySelector('.split-text').focus()); await page.keyboard.press('Control+z');
  await until(page, async (ids) => (await DB.getChapter(ids[0])).body === 'One. Also.' && (await DB.getChapter(ids[1])).body === 'Two.', ids);
  await page.selectOption('select[aria-label="Chapter beside this one"]', ids[2]); await page.waitForFunction(() => document.querySelector('.split-text').value === 'Three.');
  await open(0); await page.waitForSelector('.split-text'); assert.equal(await page.evaluate(() => document.querySelector('.split-text').value), 'Three.', 'remembered');
  await page.click('.split-tabs >> text=Vault'); await page.waitForSelector('text=New entry'); assert.ok(await page.isHidden('.split-box'));
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Who says what: lines go to the right person, voices are compared, and a line opens in the chapter', { timeout: 60000 }, async () => {
  const text = ['“Where are you going?” Mara asked.', '“Out,” said Toll.', '“Out where?”', '“You always ask that.”', 'Mara folded her arms. “Because you never say.”', 'The rain kept on.', 'The street was empty.', 'Nobody moved for a while.', '“Hello?”', 'Old Vess said, "Leave him be."'].join('\n');
  const { ctx, page, problems, bk } = await start([text]);
  const who = await page.evaluate((t) => Report.lines([{ id: 'a', title: '', body: t }], [{ title: 'Mara Quill', aliases: ['Mara'] }, { title: 'Toll', aliases: [] }]).map((l) => l.who), text);
  assert.deepEqual(who, ['Mara Quill', 'Toll', 'Mara Quill', 'Toll', 'Mara Quill', '', 'Old Vess']);
  const alike = await page.evaluate(() => {
    const say = (n, t) => Array.from({ length: 15 }, (_, i) => '“' + t + ' number ' + i + '.” ' + n + ' said.').join('\n');
    return Report.voices([{ id: 'a', title: '', body: say('Ann', 'I will go to the market and buy bread') + '\n' + say('Bob', 'We shall walk to the river and catch fish') + '\n' + say('Cid', 'Why? Don’t you see? I can’t! Isn’t it odd? Zounds') }], []);
  });
  assert.deepEqual(alike.alike, [['Ann', 'Bob']]); assert.ok(alike.people.find((p) => p.name === 'Cid').own.includes('zounds'));
  await page.evaluate(async () => { await DB.createNote({ title: 'Mara', type: 'character' }); await DB.createNote({ title: 'Toll', type: 'character' }); });
  await page.goto(site.base + '#/report/' + bk); await page.reload(); await page.waitForSelector('table.voices');
  assert.match(await page.textContent('table.voices tbody'), /Mara3/); assert.match(await page.textContent('.report-main'), /1 line of 7 couldn’t be matched/);
  await page.click('table.voices tr:has-text("Toll")'); await page.click('.ai-finding:has-text("You always ask that")'); await page.waitForSelector(BOX);
  assert.deepEqual(problems, []);
  await ctx.close();
});
