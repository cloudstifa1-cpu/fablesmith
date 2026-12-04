/* Sync between two devices (the phone and the computer) through one sync file.
   Two separate test browsers play the two devices. The sync file is a pretend one kept here in the
   test, standing in for the file Google Drive / Dropbox / OneDrive copies between devices.
   Checks: newest change wins, replaced text is kept in Version history, a chapter changed on both
   devices is never lost, deletions carry over to the Trash, a later edit beats an earlier delete,
   vault entries and shared settings sync, device-only settings don't, a damaged file is left alone. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, browser, openSite, watch } = require('./lib');

let site, b;
before(async () => { site = await serve(); b = await browser(); });
after(async () => { if (b) await b.close(); if (site) await site.close(); });

// The desktop app's sync file hooks, pretend: the file lives in window.__syncFile.
const FAKE_DESKTOP = () => {
  window.__syncFile = null;
  window.WriterDesktop = {
    syncLabel: async () => 'Test sync file',
    syncRead: async () => window.__syncFile,
    syncWrite: async (t) => { window.__syncFile = t; },
    syncPick: async () => 'Test sync file',
    syncForget: async () => true,
    autoBackup: async () => 'test backups',
    backupPlace: async () => 'test backups',
    openBackups: async () => false,
  };
};

async function device() {
  const d = await openSite(b, site.base, { viewport: { width: 1280, height: 800 }, init: FAKE_DESKTOP });
  d.problems = watch(d.page, site.base);
  await d.page.goto(site.base);
  await d.page.waitForFunction(() => window.DB && window.Sync);
  return d;
}
const tick = (page) => page.waitForTimeout(25); // so the next change has a later time
let file = null; // the shared sync file between the two devices
async function sync(d) {
  await d.page.evaluate((t) => { window.__syncFile = t; }, file);
  const r = await d.page.evaluate(async () => { const s = await Sync.syncNow(); return { changed: s.changed, conflicts: s.conflicts, off: !!s.off }; });
  file = await d.page.evaluate(() => window.__syncFile);
  return r;
}
const body = (d, id) => d.page.evaluate(async (id) => { const c = await DB.getChapter(id); return c ? c.body : null; }, id);
const history = (d, id) => d.page.evaluate(async (id) => (await DB.listSnapshots(id)).map((s) => s.body || ''), id);

test('sync: phone and computer stay in step without losing writing', { timeout: 120000 }, async () => {
  file = null;
  const A = await device(); // the computer
  const P = await device(); // the phone
  assert.equal(await A.page.evaluate(() => Sync.available), true, 'sync is switched on with the desktop hooks');

  // 1. A book written on the computer reaches the phone.
  const ids = await A.page.evaluate(async () => {
    const bk = await DB.createBook('The Salt Road', 'novel');
    const c1 = await DB.createChapter(bk.id, 'Landfall');
    const c2 = await DB.createChapter(bk.id, 'The Ferryman');
    await DB.updateChapter(c1.id, { body: 'The ship came in at dawn.' });
    await DB.updateChapter(c2.id, { body: 'He took two coins.' });
    const n = await DB.createNote({ title: 'Mara', type: 'character', body: 'Eyes: green' });
    await DB.setSetting('theme', 'light'); // this device only
    await DB.setSetting('goal:daily', 500); // shared
    return { B: bk.id, c1: c1.id, c2: c2.id, n: n.id };
  });
  await sync(A);
  assert.ok(JSON.parse(file).books.length === 1, 'the sync file holds the book');
  const first = await sync(P);
  assert.ok(first.changed >= 4);
  assert.equal(await body(P, ids.c1), 'The ship came in at dawn.');
  assert.equal(await P.page.evaluate(async (id) => (await DB.getNote(id)).body, ids.n), 'Eyes: green');
  assert.equal(await P.page.evaluate(() => DB.getSetting('goal:daily')), 500, 'shared settings come over');
  assert.notEqual(await P.page.evaluate(() => DB.getSetting('theme')), 'light', 'device-only settings stay on their device');

  // 2. An edit on the phone reaches the computer; the computer's old words go to Version history.
  await tick(P.page);
  await P.page.evaluate(async (id) => { await DB.updateChapter(id, { body: 'The ship came in at dusk, burning.' }); }, ids.c1);
  await sync(P); await sync(A);
  assert.equal(await body(A, ids.c1), 'The ship came in at dusk, burning.');
  assert.ok((await history(A, ids.c1)).includes('The ship came in at dawn.'), 'the replaced words are kept');

  // 3. The same chapter changed on both devices before syncing: the newer one wins on both,
  //    and the other one's words are kept in Version history on both. Nothing is lost.
  await tick(A.page);
  await A.page.evaluate(async (id) => { await DB.updateChapter(id, { body: 'Computer: he took three coins.' }); }, ids.c2);
  await tick(P.page);
  await P.page.evaluate(async (id) => { await DB.updateChapter(id, { body: 'Phone: he took no coins at all.' }); }, ids.c2);
  await sync(A);
  const pr = await sync(P);
  assert.deepEqual(pr.conflicts, ['The Ferryman'], 'the phone says the chapter was changed on both');
  assert.equal(await body(P, ids.c2), 'Phone: he took no coins at all.', 'newest wins');
  assert.ok((await history(P, ids.c2)).includes('Computer: he took three coins.'), 'the computer\'s version is kept on the phone');
  await sync(A);
  assert.equal(await body(A, ids.c2), 'Phone: he took no coins at all.');
  assert.ok((await history(A, ids.c2)).includes('Computer: he took three coins.'), 'the computer keeps its own version too');

  // 4. A vault entry changed on the phone: newest wins.
  await tick(P.page);
  await P.page.evaluate(async (id) => { await DB.updateNote(id, { body: 'Eyes: green\nHair: white' }); }, ids.n);
  await sync(P); await sync(A);
  assert.equal(await A.page.evaluate(async (id) => (await DB.getNote(id)).body, ids.n), 'Eyes: green\nHair: white');

  // 5. A chapter deleted on the computer goes to the phone's Trash, not into thin air.
  await tick(A.page);
  await A.page.evaluate(async (id) => { await DB.deleteChapter(id); }, ids.c2);
  await sync(A); await sync(P);
  assert.equal(await body(P, ids.c2), null, 'gone from the phone\'s book');
  const trash = await P.page.evaluate(async () => (await DB.listTrash()).map((t) => t.title));
  assert.ok(trash.includes('The Ferryman'), 'it is in the phone\'s Trash');
  await sync(A);
  assert.equal(await body(A, ids.c2), null, 'and it doesn\'t come back on the computer');

  // 6. A book deleted on the phone, but written in on the computer afterwards: the writing wins.
  await P.page.evaluate(async (B) => { await DB.deleteBook(B); }, ids.B);
  await tick(A.page);
  await A.page.evaluate(async (id) => { await DB.updateChapter(id, { body: 'The ship came in at dusk, burning. Nobody came ashore.' }); }, ids.c1);
  await sync(P); await sync(A);
  assert.equal(await body(A, ids.c1), 'The ship came in at dusk, burning. Nobody came ashore.', 'the computer keeps its later writing');
  await sync(P);
  assert.equal(await body(P, ids.c1), 'The ship came in at dusk, burning. Nobody came ashore.', 'and the phone gets it back');
  assert.ok(await P.page.evaluate(async (B) => !!(await DB.getBook(B)), ids.B), 'with its book');

  // 7. A damaged sync file: a plain message, and nothing is written over it.
  file = '{ this is not a sync file';
  await A.page.evaluate((t) => { window.__syncFile = t; }, file);
  const err = await A.page.evaluate(async () => { try { await Sync.syncNow(); return null; } catch (e) { return e.message; } });
  assert.match(err, /damaged/);
  assert.equal(await A.page.evaluate(() => window.__syncFile), '{ this is not a sync file', 'the file was left alone');
  assert.equal(await body(A, ids.c1), 'The ship came in at dusk, burning. Nobody came ashore.', 'the device\'s own writing is untouched');

  // 8. A file from another app is refused.
  const other = await A.page.evaluate(async () => { try { await Sync.merge({ app: 'something-else' }, 0); return null; } catch (e) { return e.message; } });
  assert.match(other, /not a Fablesmith sync file/);

  assert.deepEqual(A.problems, []); assert.deepEqual(P.problems, []);
  await A.ctx.close(); await P.ctx.close();
});
