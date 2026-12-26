/* Checks for the spell check: it knows the vault, remembers words, fixes one or all, in books and screenplays. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch, until } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

const BOX = '.page-text';
async function start(bodies, { kind, viewport, vault = [], mode = 'revise', settings = {} } = {}) {
  const { ctx, page } = await openSite(b, site.base, viewport ? { viewport } : undefined);
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  const r = await page.evaluate(async ([bodies, kind, vault, mode, settings]) => {
    const bk = await DB.createBookFrom('Spell Book', bodies.map((body, i) => ({ title: 'Ch ' + (i + 1), body })), kind);
    for (const v of vault) { const n = await DB.createNote({ title: v[0], type: 'character' }); await DB.updateNote(n.id, { aliases: v.slice(1) }); }
    await DB.setSetting('writeMode', mode); for (const k in settings) await DB.setSetting(k, settings[k]);
    return { bk: bk.id, ids: (await DB.listChapters(bk.id)).map((c) => c.id) };
  }, [bodies, kind, vault, mode, settings]);
  const open = async (i = 0) => { await page.goto(site.base + '#/write/' + encodeURIComponent(r.ids[i])); await page.reload(); await page.waitForSelector(kind === 'screenplay' ? '.sp-editor' : BOX); await page.waitForTimeout(400); };
  await open();
  return { ctx, page, problems, open, ...r };
}
const value = (page) => page.evaluate((q) => document.querySelector(q).value, BOX);
const marked = (page) => page.evaluate(() => { const h = CSS.highlights.get('fs-sw'); return h ? [...h].map((r) => r.toString()) : []; });
const waitMarked = (page, want) => until(page, (want) => { const h = CSS.highlights.get('fs-sw'); return JSON.stringify(h ? [...h].map((r) => r.toString()) : []) === want; }, JSON.stringify(want)).catch(async () => assert.deepEqual(await marked(page), want));
const tap = (page, word) => page.evaluate(([q, w]) => { const t = document.querySelector(q), at = t.value.indexOf(w) + 2; t.focus(); t.setSelectionRange(at, at); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); }, [BOX, word]);
const body = (page, id) => page.evaluate(async (id) => (await DB.getChapter(id)).body, id);

test('The word list and the suggestions', { timeout: 60000 }, async () => {
  const { ctx, page } = await start(['x'], { mode: 'draft' });
  const r = await page.evaluate(async () => {
    await Spell.load();
    const c = Spell.create({ names: ['Kael Thornwood'], mine: ['zorble'] }), uk = Spell.create({ uk: true });
    const wrong = (t, s = c) => s.find(t).map((x) => t.slice(x.s, x.e));
    return {
      fine: wrong('Kael’s sword; two Kaels ran to Thornwood\'s hall. The guards’ torches. ‘Cause he’s runnin’ from ’em. Nooooo! Hmmm. The 3rd, B2B, NASA. A café, zorbles? Zorble! '
        + 'http://foo.bzr/xq [DESCRIBE: qqx] [PICTURE: Zzqx | qqz] {--delted--} grey o’clock **bold** _italic_ __under__ rock ’n’ roll, y’all, gonna.'),
      bad: wrong('He recieved teh leter on monday.'), us: wrong('colour color'), uk: wrong('colour color', uk),
      tips: Object.fromEntries(['teh', 'recieve', 'definately', 'alot', 'dont', 'monday', 'freind', 'Kaell', 'neccessary', 'Whisperd'].map((w) => [w, c.suggest(w)[0]])),
      typing: c.find('the leter', 9).length, es: c.foreign('El perro corre por la calle y la mujer mira desde su ventana mientras el sol se pone sobre los tejados viejos del pueblo donde nadie habla nunca de la guerra ni de los hombres que se fueron hace tantos años ya'),
    };
  });
  assert.deepEqual(r.fine, []); assert.deepEqual(r.bad, ['recieved', 'teh', 'leter', 'monday']);
  assert.deepEqual(r.us, ['colour']); assert.deepEqual(r.uk, ['color']);
  assert.deepEqual(r.tips, { teh: 'the', recieve: 'receive', definately: 'definitely', alot: 'a lot', dont: 'don’t', monday: 'Monday', freind: 'friend', Kaell: 'Kael', neccessary: 'necessary', Whisperd: 'Whispered' });
  assert.equal(r.typing, 0, 'the word being typed is left alone'); assert.equal(r.es, true);
  await ctx.close();
});

test('Revise mode marks misspelled words, not vault names; tap one to fix it, keep it, or put it in the vault', { timeout: 60000 }, async () => {
  const { ctx, page, problems, ids, open } = await start(['Kael recieved the zorble from Vessra. Old Thorny laughed.'], { vault: [['Kael', 'Old Thorny']] });
  await waitMarked(page, ['recieved', 'zorble', 'Vessra']);
  assert.equal(await page.getAttribute(BOX, 'spellcheck'), 'false', 'the browser does not mark names on top');
  await tap(page, 'recieved'); await page.click('dialog >> text="received"');
  await until(page, async (id) => /^Kael received the/.test((await DB.getChapter(id)).body), ids[0]);
  await waitMarked(page, ['zorble', 'Vessra']);
  await tap(page, 'zorble'); await page.click('dialog >> text=It’s spelled right'); await waitMarked(page, ['Vessra']);
  await tap(page, 'Vessra'); await page.click('dialog >> text=add it to the vault'); await page.locator('dialog .sheet-item').first().click(); await waitMarked(page, []);
  assert.ok(await page.evaluate(async () => (await DB.listNoteMeta()).some((m) => m.title === 'Vessra')));
  await open(); await page.waitForTimeout(500); assert.deepEqual(await marked(page), [], 'remembered');
  // while typing, a word is only marked once it is finished
  await page.evaluate((q) => { const t = document.querySelector(q); t.focus(); t.setSelectionRange(t.value.length, t.value.length); }, BOX);
  await page.keyboard.type(' The leter'); assert.deepEqual(await marked(page), []);
  await page.keyboard.type(' '); await waitMarked(page, ['leter']);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Draft mode stays quiet, another language is left to the browser, and it can be switched off', { timeout: 60000 }, async () => {
  const a = await start(['A leter.'], { mode: 'draft' }); await a.page.waitForTimeout(500); assert.deepEqual(await marked(a.page), []); assert.equal(await a.page.getAttribute(BOX, 'spellcheck'), 'false'); await a.ctx.close();
  const es = await start([('El perro corre por la calle y la mujer mira desde su ventana mientras el sol se pone. ').repeat(4)]);
  await es.page.waitForFunction((q) => document.querySelector(q).getAttribute('spellcheck') === 'true', BOX); assert.deepEqual(await marked(es.page), []); await es.ctx.close();
  const off = await start(['A leter.'], { settings: { spellCheck: false } }); await off.page.waitForTimeout(400); assert.equal(await off.page.getAttribute(BOX, 'spellcheck'), 'true'); assert.deepEqual(await marked(off.page), []); await off.ctx.close();
});

test('The spelling list: fix a word everywhere in the book, undo it, keep a word, and get a checked word back', { timeout: 60000 }, async () => {
  const { ctx, page, problems, ids } = await start(['A leter and a leter. Zorble.', 'One more leter.'], { mode: 'draft', viewport: { width: 360, height: 740 } });
  await page.evaluate((id) => DB.setSetting('notes:' + id, [{ id: 'n', text: 'more leter', note: 'x', at: 1 }]), ids[1]);
  await page.click('button[aria-label="Chapter tools and options"]'); await page.click('dialog >> text=Spelling…');
  await page.waitForSelector('.spell-row:has-text("“leter” × 2")');
  await page.click('dialog >> text="Whole book"'); await page.waitForSelector('.spell-row:has-text("“leter” × 3")');
  assert.ok(await page.evaluate(() => document.querySelector('dialog').scrollWidth <= 360), 'fits a phone');
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/spell.png' });
  await page.click('button[aria-label="Change leter to letter"]'); await page.waitForSelector('text=is now “letter” in 3 places');
  assert.equal(await body(page, ids[0]), 'A letter and a letter. Zorble.'); assert.equal(await body(page, ids[1]), 'One more letter.');
  assert.equal(await page.evaluate(async (id) => (await DB.getSetting('notes:' + id))[0].text, ids[1]), 'more letter', 'the note still finds its place');
  assert.ok(await page.evaluate(async (id) => (await DB.listSnapshots(id)).some((s) => /leter/.test(s.body)), ids[1]), 'the old words are in Version history');
  await page.click('.spell-row >> text=Undo'); await page.waitForSelector('button[aria-label="Change leter to letter"]');
  assert.equal(await body(page, ids[0]), 'A leter and a leter. Zorble.'); assert.equal(await body(page, ids[1]), 'One more leter.');
  await page.click('button[aria-label="Zorble is right"]'); await page.waitForSelector('text=Words you said are right (1)');
  await page.click('summary:has-text("Words you said")'); await page.click('button[aria-label="Check Zorble again"]'); await page.waitForSelector('button[aria-label="Zorble is right"]');
  await page.click('.spell-word:has-text("Zorble")'); await page.waitForSelector('dialog', { state: 'hidden' });
  assert.equal(await value(page), 'A leter and a leter. Zorble.');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Screenplays: marked, fixed from the page and from the list, with undo', { timeout: 60000 }, async () => {
  const { ctx, page, problems, ids } = await start(['INT. KAEL\'S HOUSE - DAY\n\nRain fals on teh roof.\n\nKAEL\nI recieved it.'], { kind: 'screenplay' });
  await waitMarked(page, ['fals', 'teh', 'recieved']);
  await page.evaluate(() => { const d = [...document.querySelectorAll('.sp-editor > *')].find((x) => /teh/.test(x.textContent)), n = d.firstChild, at = n.data.indexOf('teh') + 1; document.querySelector('.sp-editor').focus(); getSelection().collapse(n, at); d.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  await page.click('dialog >> text="the"'); await waitMarked(page, ['fals', 'recieved']);
  await page.click('button[aria-label="Screenplay tools"]'); await page.click('dialog >> text=Spelling…');
  await page.click('button[aria-label="Change recieved to received"]'); await page.waitForSelector('text=is now “received”'); await page.click('dialog >> text="Done"');
  await until(page, async (id) => /fals on the roof[\s\S]*I received it/.test((await DB.getChapter(id)).body), ids[0]);
  assert.match(await body(page, ids[0]), /INT\. KAEL'S HOUSE - DAY/);
  assert.deepEqual(problems, []);
  await ctx.close();
});
