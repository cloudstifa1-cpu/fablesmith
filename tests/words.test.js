/* Checks for the words themselves: pasting, underline and friends, tables, curly quotes, and Word files
   coming in and going out whole. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch, until } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

const BOX = '.page-text';
async function start(body) {
  const { ctx, page } = await openSite(b, site.base);
  const problems = watch(page, site.base);
  await page.goto(site.base); await page.waitForFunction(() => window.DB); await page.waitForTimeout(300);
  const r = await page.evaluate(async (body) => { const bk = await DB.createBookFrom('Word Book', [{ title: 'One', body }]); return { bk: bk.id, id: (await DB.listChapters(bk.id))[0].id }; }, body);
  const open = async () => { await page.goto(site.base + '#/write/' + encodeURIComponent(r.id)); await page.reload(); await page.waitForSelector(BOX); await page.waitForTimeout(300); };
  await open();
  return { ctx, page, problems, open, ...r };
}
const value = (page) => page.evaluate((q) => document.querySelector(q).value, BOX);
const select = (page, s, e) => page.evaluate(([q, s, e]) => { const t = document.querySelector(q); t.focus(); if (s == null) s = e = t.value.length; t.setSelectionRange(s, e); }, [BOX, s, e]);
const paste = (page, html, plain) => page.evaluate(([q, html, plain]) => {
  const d = new DataTransfer(); if (html) d.setData('text/html', html); d.setData('text/plain', plain);
  document.querySelector(q).dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
}, [BOX, html, plain]);

const WORD = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style><!-- p.MsoNormal {margin:0in} --></style></head><body lang=EN-US><!--StartFragment-->
<p class=MsoNormal>First para with <b>bold</b>, <i>ital</i>,\n<u>under</u> and <b><i>both</i></b>.<o:p></o:p></p>
<p class=MsoNormal><s>Second</s> para.<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p>
<p class=MsoNormal align=center style='text-align:center'>Middle.<o:p></o:p></p>
<p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp; </span></span><![endif]>One<o:p></o:p></p>
<p class=MsoListParagraphCxSpLast style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>·<span>&nbsp; </span></span>Dot<o:p></o:p></p>
<!--EndFragment--></body></html>`;
const WORD_OUT = 'First para with **bold**, _ital_, __under__ and **_both_**.\n~~Second~~ para.\n\n>< Middle.\n1. One\n• Dot';
const GDOC = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><h1 dir="ltr"><span style="font-weight:400;">Big</span></h1><p dir="ltr"><span style="font-weight:400;font-style:normal;text-decoration:none;">First para. </span><span style="font-weight:700;">Loud</span></p><br><p dir="ltr"><span style="font-style:italic;">Second para.</span></p><ul><li dir="ltr"><p dir="ltr"><span>Item</span></p></li></ul></b>`;
const GDOC_OUT = '# Big\nFirst para. **Loud**\n\n_Second para._\n• Item';
const PLAIN = 'First para.\nSecond para.\r\nThird para.';

test('Pasting keeps paragraphs and formatting: Word, Google Docs and plain text, into an empty chapter and one with words', { timeout: 90000 }, async () => {
  const { ctx, page, problems } = await start('');
  for (const [name, html, out] of [['Word', WORD, WORD_OUT], ['Google Docs', GDOC, GDOC_OUT], ['Plain', '', PLAIN.replace(/\r/g, '')]]) {
    for (const had of ['', 'Before.\n']) {
      await page.evaluate(([q, v]) => { document.querySelector(q).value = v; }, [BOX, had]); await select(page);
      await paste(page, html, html ? 'fallback' : PLAIN);
      assert.equal(await value(page), had + out, name + (had ? ' into words' : ' into an empty chapter'));
    }
  }
  // into the middle of a line, and undo takes it back in one step
  await page.evaluate((q) => { document.querySelector(q).value = 'ab'; }, BOX); await select(page, 1, 1);
  await paste(page, '', 'X\nY'); assert.equal(await value(page), 'aX\nYb');
  await page.keyboard.press('Control+z'); assert.equal(await value(page), 'ab', 'undo');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Pasting with the real clipboard and Ctrl+V keeps paragraphs, and saves them', { timeout: 60000 }, async () => {
  const { ctx, page, id } = await start('');
  if (!process.env.BROWSER) await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  for (const html of [false, true]) {
    await page.evaluate(async (html) => {
      const items = { 'text/plain': new Blob(['First para.\nSecond para.'], { type: 'text/plain' }) };
      if (html) items['text/html'] = new Blob(['<p>First para.</p><p>Second <b>para</b>.</p>'], { type: 'text/html' });
      await navigator.clipboard.write([new ClipboardItem(items)]);
    }, html);
    await page.evaluate((q) => { document.querySelector(q).value = ''; }, BOX); await select(page);
    await page.keyboard.press('Control+v');
    const want = html ? 'First para.\nSecond **para**.' : 'First para.\nSecond para.';
    await page.waitForFunction(([q, w]) => document.querySelector(q).value === w, [BOX, want], { timeout: 5000 });
    await until(page, async ([id, w]) => (await DB.getChapter(id)).body === w, [id, want]);
  }
  // a table from a spreadsheet or web page; a picture is left out and the writer is told
  await page.evaluate((q) => { document.querySelector(q).value = ''; }, BOX); await select(page);
  await paste(page, '<table><tr><th>Name</th><th>Age</th></tr><tr><td>Mara</td><td>30</td></tr></table><p>After<img src="x.png"></p>', 'x');
  assert.equal(await value(page), '| Name | Age |\n| --- | --- |\n| Mara | 30 |\nAfter');
  assert.match(await page.textContent('body'), /Pictures don't come in by pasting/);
  await ctx.close();
});

test('Underline, strikethrough and centering: shown on the page, switched off again, and in Page view, Word and ebook', { timeout: 60000 }, async () => {
  const { ctx, page, problems, bk } = await start('One two three\nMiddle line');
  await select(page, 4, 7); await page.keyboard.press('Control+u');
  assert.equal(await value(page), 'One __two__ three\nMiddle line');
  assert.equal(await page.textContent(BOX + ' u'), 'two');
  await page.keyboard.press('Control+i'); assert.equal(await value(page), 'One ___two___ three\nMiddle line'); assert.equal(await page.textContent(BOX + ' u i'), 'two');
  await page.keyboard.press('Control+i'); await page.keyboard.press('Control+u');
  assert.equal(await value(page), 'One two three\nMiddle line', 'the same keys take it off');
  await page.keyboard.press('Control+b'); await page.keyboard.press('Control+b');
  assert.equal(await value(page), 'One two three\nMiddle line');
  // across two lines: each line gets its own marks
  await select(page, 8, 20); await page.keyboard.press('Control+b');
  assert.equal(await value(page), 'One two **three**\n**Middle** line');
  await page.keyboard.press('Control+b'); assert.equal(await value(page), 'One two three\nMiddle line');
  await select(page, 16, 16); await page.keyboard.press('Control+e');
  assert.match(await value(page), /\n>< Middle line$/);
  assert.equal(await page.evaluate((q) => getComputedStyle(document.querySelector(q + ' .rb-center')).textAlign, BOX), 'center');
  // typing next to and inside the marks keeps them whole
  await page.evaluate((q) => { document.querySelector(q).value = 'a ~~gone~~ b __low__ c'; }, BOX);
  assert.equal(await page.textContent(BOX + ' s'), 'gone');
  await select(page, 6, 6); await page.keyboard.type('XY'); assert.equal(await value(page), 'a ~~goXYne~~ b __low__ c');
  // blanks to fill in are not underline
  assert.deepEqual(await page.evaluate(() => Fmt.runs('Name: ______ and ____ ok')), [{ t: 'Name: ______ and ____ ok' }]);
  const out = await page.evaluate(async (bk) => {
    const [c] = await DB.listChapters(bk); await DB.updateChapter(c.id, { body: 'x __low__ ~~gone~~ **bold _and italic_**\n>< Middle' });
    const book = await DB.getBook(bk), chs = await DB.bookChapters(bk), dec = (u) => new TextDecoder('latin1').decode(u);
    return { doc: dec(Docx.build(book, chs)), ms: dec(Docx.manuscript(book, chs)), ep: dec(Books.epub(book, chs, 'R')) };
  }, bk);
  for (const d of [out.doc, out.ms]) { assert.match(d, /<w:u w:val="single"\/>/); assert.match(d, /<w:strike\/>/); assert.match(d, /<w:b\/><w:i\/>/); }
  assert.match(out.ep, /<u>low<\/u>/); assert.match(out.ep, /<s>gone<\/s>/); assert.match(out.ep, /class="ctr">Middle/);
  await page.goto(site.base + '#/pages/' + bk); await page.reload(); await page.waitForSelector('.pv-center');
  assert.equal(await page.textContent('.pv-content u'), 'low'); assert.equal(await page.textContent('.pv-content s'), 'gone');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Tables: made and changed in boxes, shown with borders in Page view, and real tables in Word and ebook', { timeout: 60000 }, async () => {
  const { ctx, page, problems, bk, id } = await start('Before.\nAfter.');
  await select(page, 3, 3);
  const menu = async (t) => { await page.click('button[aria-label="Format"], button:has-text("Format")'); await page.click('dialog >> text=' + t); };
  await menu('Table…');
  await page.fill('input[aria-label="Row 1, column 1"]', 'Name'); await page.fill('input[aria-label="Row 1, column 2"]', 'Age|years'); await page.fill('input[aria-label="Row 2, column 1"]', 'Mara');
  await page.click('dialog >> text=Remove last column'); await page.click('dialog >> text=Remove last row'); await page.click('dialog >> text=Insert table');
  await page.waitForFunction((q) => /Mara/.test(document.querySelector(q).value), BOX);
  assert.equal(await value(page), 'Before.\n| Name | Age\\|years |\n| --- | --- |\n| Mara |  |\nAfter.');
  await select(page, 12, 12); await menu('Change this table…');
  assert.equal(await page.inputValue('input[aria-label="Row 1, column 2"]'), 'Age|years');
  await page.fill('input[aria-label="Row 2, column 2"]', '30'); await page.click('dialog >> text=Save table');
  await page.waitForFunction((q) => /30/.test(document.querySelector(q).value), BOX);
  assert.match(await value(page), /\| Mara \| 30 \|\nAfter\.$/);
  await until(page, async (id) => /30/.test((await DB.getChapter(id)).body), id);
  assert.equal(await page.evaluate(() => DB.words('a b\n| Name | Age |\n| --- | --- |\n>< c')), 5, 'bars are not words');
  const out = await page.evaluate(async (bk) => { const book = await DB.getBook(bk), chs = await DB.bookChapters(bk), dec = (u) => new TextDecoder('latin1').decode(u);
    return { doc: dec(Docx.build(book, chs)), ms: dec(Docx.manuscript(book, chs)), ep: dec(Books.epub(book, chs, 'R')) }; }, bk);
  assert.equal((out.doc.match(/<w:tr>/g) || []).length, 2); assert.match(out.ms, /Mara/); assert.match(out.ep, /<th>Age\|years<\/th>/); assert.match(out.ep, /<td>30<\/td>/);
  await page.goto(site.base + '#/pages/' + bk); await page.reload(); await page.waitForSelector('.pv-row');
  assert.deepEqual(await page.$$eval('.pv-row', (r) => r.map((x) => Array.from(x.children).map((c) => c.textContent))), [['Name', 'Age|years'], ['Mara', '30']]);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.pv-row')).borderTopWidth), '1px', 'a line across the top');
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/table.png' });
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Curly quotes as you type, off in Options, and Find matches both kinds', { timeout: 60000 }, async () => {
  const { ctx, page, problems, open } = await start('');
  await select(page);
  await page.keyboard.type('"Don\'t," she said. "He said \'no\'—" (\'x\')');
  assert.equal(await value(page), '“Don’t,” she said. “He said ‘no’—” (‘x’)');
  await page.keyboard.press('Enter'); await page.keyboard.type('**"Hi"**'); assert.match(await value(page), /\n\*\*“Hi”\*\*$/);
  await page.click('button[aria-label="Find and replace"]'); await page.fill('input[aria-label="Find"]', '"Don\'t');
  await page.waitForFunction(() => /of 1/.test(document.querySelector('.find-count').textContent));
  assert.equal(await page.evaluate(() => { const m = Links.build([{ id: 'a', title: "O'Brien" }]); return Links.findLinks(m, 'Then O’Brien and O\'Brien left.').length; }), 2, 'names link with either apostrophe');
  await page.evaluate(() => DB.setSetting('curlyQuotes', false)); await open();
  await select(page); await page.keyboard.type(' "x"'); assert.match(await value(page), / "x"/);
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('A Word file comes in whole: picture, bold with italic, underline, centering, table, lists, footnote; and says what it left out', { timeout: 60000 }, async () => {
  const { ctx, page, problems } = await start('x');
  page.setDefaultTimeout(8000);
  const bytes = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30);
    const png = Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]), (x) => x.charCodeAt(0));
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
    const r = (t, f) => '<w:r>' + (f ? '<w:rPr>' + f + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + t + '</w:t></w:r>', p = (x, pr) => '<w:p>' + (pr ? '<w:pPr>' + pr + '</w:pPr>' : '') + x + '</w:p>';
    const li = (id, t, lv) => p(r(t), '<w:numPr><w:ilvl w:val="' + (lv || 0) + '"/><w:numId w:val="' + id + '"/></w:numPr>');
    const cell = (t) => '<w:tc><w:tcPr/>' + p(r(t)) + '</w:tc>';
    const doc = '<w:document ' + NS + '><w:body>' + p(r('My Title'), '<w:pStyle w:val="Title"/>') + p(r('First'), '<w:pStyle w:val="Heading1"/>') +
      p(r('both ', '<w:b/><w:i/>') + r('more', '<w:b/><w:i/>') + r(' and ') + r('low', '<w:u w:val="single"/>') + r(' ') + r('gone', '<w:strike/>') + r(' plain', '<w:u w:val="none"/><w:b w:val="0"/>') + '<w:r><w:footnoteReference w:id="2"/></w:r>') +
      p(r('Middle'), '<w:jc w:val="center"/>') + p('<w:r><w:drawing><wp:inline><a:graphic><a:blip r:embed="rId9"/></a:graphic></wp:inline></w:drawing></w:r>') + p(r('A black box'), '<w:pStyle w:val="Caption"/>') +
      li(1, 'one') + li(1, 'two') + li(2, 'dot') + '<w:tbl><w:tblPr/><w:tr>' + cell('A') + cell('B') + '</w:tr><w:tr>' + cell('C') + cell('D') + '</w:tr></w:tbl>' +
      p('<w:r><w:pict><w:txbxContent>' + p(r('boxed')) + '</w:txbxContent></w:pict></w:r>' + r('End') + '<m:oMath/>') + '</w:body></w:document>';
    const num = '<w:numbering ' + NS + '><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>';
    const z = Docx.zip([['word/document.xml', doc], ['word/numbering.xml', num], ['word/footnotes.xml', '<w:footnotes ' + NS + '><w:footnote w:id="2">' + p(r('A note.')) + '</w:footnote></w:footnotes>'],
      ['word/_rels/document.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Target="media/image1.png"/></Relationships>'], ['word/media/image1.png', png]]);
    return Array.from(z);
  });
  await page.goto(site.base); await page.reload(); await page.waitForFunction(() => window.__writerOpenFile);
  await page.evaluate((a) => { window.__writerOpenFile('test.docx', btoa(String.fromCharCode(...a))); }, bytes);
  await page.waitForSelector('dialog[open]:has-text("didn\'t come along")');
  assert.match(await page.textContent('dialog'), /equations/); assert.match(await page.textContent('dialog'), /text boxes/);
  await page.click('dialog button:has-text("OK")');
  const got = await page.evaluate(async () => { const bk = (await DB.listBooks()).find((x) => x.title === 'My Title'); const chs = await DB.bookChapters(bk.id);
    const pic = (await DB.listNoteMeta()).find((m) => m.title === 'My Title picture 1'); return { title: chs[0].title, body: chs[0].body, img: !!(pic && pic.img) }; });
  assert.equal(got.title, 'First');
  assert.equal(got.body, '**_both more_** and __low__ ~~gone~~ plain[^A note.]\n>< Middle\n[PICTURE: My Title picture 1 | A black box]\n1. one\n2. two\n• dot\n| A | B |\n| C | D |\n\nEnd');
  assert.ok(got.img, 'the picture is in the vault');
  assert.deepEqual(problems, []);
  await ctx.close();
});

test('Fablesmith\'s own Word file comes back the same', { timeout: 60000 }, async () => {
  const body = 'Plain, **bold**, _italic_, **_both_**, __low__ and ~~gone~~.\n>< Middle\n# Head\n1. one\n• dot\n| Name | Age |\n| --- | --- |\n| Mara | 30 |\nEnd.';
  const { ctx, page } = await start(body);
  const back = await page.evaluate(async () => { const bk = (await DB.listBooks())[0]; return (await Books.read('x.docx', Docx.build(bk, await DB.bookChapters(bk.id)))).chapters[0].body; });
  assert.equal(back.replace(/\n+/g, '\n'), body);
  await ctx.close();
});

test('Name links: everyday words at the start of a sentence are left alone, and "Not this one" is remembered', { timeout: 60000 }, async () => {
  const { ctx, page } = await start('');
  const linked = (names, text, skip) => page.evaluate(([names, text, skip]) => { const m = Links.build(names.map((t) => ({ id: t, title: t, skip }))); return Links.findLinks(m, text).map((r) => text.slice(r.s, r.e + 6)); }, [names, text, skip]);
  const N = ['Will', 'Rose', 'Mark', 'Grace', 'Kael'];
  assert.deepEqual(await linked(N, 'Will you go? Mark my words. The Roses bloomed. “Will he?” Rose the next day.\nGrace the table.'), []);
  assert.equal((await linked(N, 'Will ran. Then Will you know left. Mark, the baker, met Rose. Rose said no. Will’s dog. Kael the Bold and two Kaels. "Will!"')).length, 9);
  assert.deepEqual(await linked(['Will'], 'Where Will went, Will ran.', ['Will went']), ['Will ran.']);
  await ctx.close();
  // on a computer (panel) and a phone (card)
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 800 }]) {
    const s = await start('In spring Will grows. Will ran.');
    await s.page.setViewportSize(viewport);
    const nid = await s.page.evaluate(async () => (await DB.createNote({ title: 'Will', type: 'character' })).id);
    await s.open();
    const count = () => s.page.evaluate(() => Links.findLinks(Links.build([]), '').length + (CSS.highlights ? [...CSS.highlights.entries()].filter(([k]) => /character/.test(k)).reduce((n, [, h]) => n + h.size, 0) : 0));
    assert.equal(await count(), 2);
    await s.page.evaluate((q) => { const t = document.querySelector(q); t.focus(); t.setSelectionRange(12, 12); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); }, BOX);
    await s.page.click('.not-this:has-text("Will grows")');
    await until(s.page, async (n) => ((await DB.getNote(n)).skip || []).join() === 'Will grows', nid);
    await s.page.waitForTimeout(300); assert.equal(await count(), 1);
    await s.open(); assert.equal(await count(), 1, 'still remembered');
    await s.page.goto(site.base + '#/entry/' + nid); await s.page.reload(); await s.page.click('button[aria-label="Link “Will grows” again"]');
    await until(s.page, async (n) => !(await DB.getNote(n)).skip.length, nid);
    assert.deepEqual(s.problems, []);
    await s.ctx.close();
  }
});
