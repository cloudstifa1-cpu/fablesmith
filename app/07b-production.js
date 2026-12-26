  // ---- Screenplay production, part two: locked pages, cast, call sheets, budget (sums in production.js) ----
  // Lays the script out off the screen; fn gets the finished pages.
  async function scriptPages(book, fn, opts) {
    const root = h('div', { style: 'position:absolute;left:-99999px;top:0;width:2000px' });
    document.body.append(root);
    try {
      const L = scriptPaginator(book, root, Object.assign({ scale: 1 }, opts));
      root.style.setProperty('--pv-font', L.font);
      await L.fontsReady();
      await L.run(L.steps(await DB.bookChapters(book.id)));
      return fn(L.pages.filter((p) => !p.title && p.el != null));
    } finally { root.remove(); }
  }
  // Remembers where every page begins now, and the words it was measured with.
  async function pageLock(book) {
    const base = {};
    for (const c of await DB.bookChapters(book.id)) base[c.id] = c.body || '';
    return { base, date: Date.now(), starts: await scriptPages(book, (pages) => pages.map((p) => ({ label: p.label, ch: p.ch, i: p.el, o: p.off || 0 }))) };
  }
  async function toggleLock(bookId) {
    const book = await DB.getBook(bookId), P = book.production || {};
    if (P.lock && !(await confirmBox({ title: 'Unlock the pages?', message: 'Pages are numbered 1, 2, 3 again, so page 12 may not be the page 12 people have on paper.', ok: 'Unlock' }))) return;
    if (!P.lock) toast('Locking the pages…');
    const lock = P.lock ? null : await pageLock(book);
    await DB.updateBook(bookId, { production: Object.assign({}, P, { lock }) });
    toast(lock ? plural(lock.starts.length, 'page') + ' locked. What no longer fits on page 12 goes on 12A.' : 'Pages unlocked.');
  }

  // Print or save as PDF: a landscape or upright letter page.
  function printProd(name, nodes, wide) {
    const old = document.getElementById('print-root'); if (old) old.remove();
    const oldStyle = document.getElementById('print-page'); if (oldStyle) oldStyle.remove();
    document.head.append(h('style', { id: 'print-page' }, '@page { size: ' + (wide ? '11in 8.5in' : '8.5in 11in') + '; margin: 0.5in; }'));
    const root = h('div', { id: 'print-root', class: 'prod-print' }, ...nodes);
    document.body.append(root);
    const after = () => { root.remove(); const st = document.getElementById('print-page'); if (st) st.remove(); window.removeEventListener('afterprint', after); };
    window.addEventListener('afterprint', after);
    if (self.AndroidApp && AndroidApp.printPdf) AndroidApp.printPdf(name, wide ? 11 : 8.5, wide ? 8.5 : 11);
    else if (self.WriterDesktop && WriterDesktop.printPdf) WriterDesktop.printPdf(name);
    else window.print();
  }
  const prodTable = (head, rows, cls) => h('table', { class: cls || null }, h('tr', null, ...head.map((x) => h('th', null, x))), ...rows.map((r) => h('tr', null, ...r.map((v) => h('td', null, v == null ? '' : String(v))))));
  const dayDate = (d) => (d.date ? new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) : '');
  const money = (n) => Math.round(n).toLocaleString('en-US');

  // C: { book, P, list, byNum, save, draw, E } from showProduction.
  const prodCastNames = (C) => { C.P.cast = Production.castIds(C.list, C.P.cast); return [...new Set(C.list.flatMap((x) => x.cast))].sort((a, b) => C.P.cast[a].id - C.P.cast[b].id); };
  function prodInput(obj, key, label, save, o) {
    const i = h((o && o.area) ? 'textarea' : 'input', Object.assign({ class: 'field', value: obj[key] == null ? '' : String(obj[key]), 'aria-label': label, onchange: () => { obj[key] = o && o.type === 'number' ? Math.max(0, +i.value || 0) : i.value; save(); if (o && o.after) o.after(); } }, o && o.type ? { type: o.type } : null, o && o.placeholder ? { placeholder: o.placeholder } : null, o && o.type === 'number' ? { min: '0', step: 'any' } : null));
    return i;
  }
  const prodField = (label, input) => h('label', { class: 'prod-field' }, h('span', null, label), input);

  function castTab(C) {
    const { P, list, byNum, save, draw } = C, names = prodCastNames(C), dood = Production.dayOutOfDays(P.days, byNum, names);
    const setId = (name, v) => { const n = Math.max(1, Math.round(+v || 0)), other = names.find((x) => x !== name && P.cast[x].id === n); if (other) P.cast[other].id = P.cast[name].id; P.cast[name].id = n; save(); draw(); };
    return h('div', null, h('p', { class: 'rp-help' }, 'Everyone who speaks, with a cast number. The numbers go on the call sheets and the day out of days. Whoever is in the most scenes starts as 1; change a number and the two trade places.'),
      h('div', { class: 'prod-scroll' }, h('table', { class: 'prod-table' }, h('tr', null, ...['No.', 'Character', 'Actor', 'Phone or email', 'Pay a day', 'Scenes', 'Days'].map((x) => h('th', null, x))),
        ...names.map((n, k) => { const c = P.cast[n]; return h('tr', null,
          h('td', null, h('input', { class: 'field small prod-id', type: 'number', min: '1', value: String(c.id), 'aria-label': 'Cast number of ' + n, onchange: (e) => setId(n, e.target.value) })), h('td', null, h('b', null, n)),
          h('td', null, prodInput(c, 'actor', 'Actor playing ' + n, save)), h('td', null, prodInput(c, 'phone', 'Contact for ' + n, save)), h('td', null, prodInput(c, 'rate', 'Pay a day for ' + n, save, { type: 'number' })),
          h('td', null, String(list.filter((x) => x.cast.includes(n)).length)), h('td', null, dood[k].work + (dood[k].hold ? ' + ' + dood[k].hold + ' hold' : ''))); }))),
      h('h2', null, 'Day out of days'), h('p', { class: 'rp-help' }, 'SW starts work, W works, H on hold, WF finishes, SWF works a single day.'),
      P.days.length ? h('div', null, h('div', { class: 'prod-scroll' }, doodTable(C, names, dood, 'prod-table prod-dood')), h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => printProd(safeName(C.book.title) + ' day out of days', [h('h1', null, C.book.title + ' – Day out of days'), doodTable(C, names, dood)], true) }, 'Print or save as PDF')))
        : h('p', { class: 'notice' }, 'Make the shooting schedule first. Then this shows who works on which day.'));
  }
  const doodRows = (C, names, dood) => [['No.', 'Character', ...C.P.days.map((d, k) => 'Day ' + (k + 1) + (d.date ? ' (' + new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' }) + ')' : '')), 'Work', 'Hold', 'Total'], ...names.map((n, k) => [C.P.cast[n].id, n, ...dood[k].codes, dood[k].work, dood[k].hold, dood[k].work + dood[k].hold])];
  const doodTable = (C, names, dood, cls) => { const [head, ...rows] = doodRows(C, names, dood); return prodTable(head, rows, cls); };

  // ---- Call sheets ----
  let callDay = 0;
  function callTab(C) {
    const { P, save, draw, byNum } = C;
    if (!P.days.length) return h('p', { class: 'notice' }, 'Make the shooting schedule first. Each shoot day then gets its call sheet here.');
    callDay = Math.min(callDay, P.days.length - 1);
    const d = P.days[callDay], I = (P.info = P.info || {}); P.crew = P.crew || []; d.calls = d.calls || {};
    const names = prodCastNames(C), today = names.filter((n) => d.scenes.some((x) => (byNum.get(x) || { cast: [] }).cast.includes(n)));
    const f = (obj, key, label, o) => prodField(label, prodInput(obj, key, label, () => { save(); show(); }, o));
    const preview = h('div', { class: 'prod-print call-sheet' }), show = () => preview.replaceChildren(...callSheet(C, callDay, names));
    const crew = h('div');
    const drawCrew = () => crew.replaceChildren(...P.crew.map((m, i) => h('div', { class: 'crew-row' }, ...[['dept', 'Department'], ['job', 'Job'], ['name', 'Name'], ['phone', 'Phone or email'], ['call', 'Call time, if different']].map(([k, l]) => prodInput(m, k, l + ' of crew member ' + (i + 1), () => { save(); show(); }, { placeholder: l })), h('button', { class: 'icon-btn small', 'aria-label': 'Remove crew member ' + (i + 1), onclick: () => { P.crew.splice(i, 1); save(); drawCrew(); show(); } }, '✕'))),
      h('button', { class: 'btn secondary small', onclick: () => { P.crew.push({ dept: (P.crew[P.crew.length - 1] || {}).dept || '', job: '', name: '', phone: '', call: '' }); save(); drawCrew(); } }, 'Add a crew member'));
    drawCrew(); show();
    return h('div', null,
      h('div', { class: 'prod-tools' }, h('label', null, 'Shoot day ', h('select', { class: 'field small', 'aria-label': 'Shoot day', onchange: (e) => { callDay = +e.target.value; draw(); } }, ...P.days.map((x, k) => h('option', { value: String(k), selected: k === callDay }, 'Day ' + (k + 1) + (x.date ? ', ' + x.date : ''))))),
        h('button', { class: 'btn', onclick: () => printProd(safeName(C.book.title) + ' call sheet day ' + (callDay + 1), callSheet(C, callDay, names)) }, 'Print or save as PDF')),
      h('div', { class: 'prod-grid' }, f(d, 'date', 'Date', { type: 'date' }), f(d, 'call', 'General crew call', { type: 'time' }), f(d, 'shoot', 'First shot', { type: 'time' }), f(d, 'wrap', 'Planned finish', { type: 'time' }),
        f(d, 'place', 'Location and address', { area: true }), f(d, 'parking', 'Parking and base camp', { area: true }), f(d, 'hospital', 'Nearest hospital: name, address, phone', { area: true }), f(d, 'weather', 'Weather, sunrise and sunset'), f(d, 'safety', 'Safety notes', { area: true }), f(d, 'note', 'Other notes', { area: true })),
      today.length ? h('details', { class: 'prod-scene', open: true }, h('summary', null, h('b', null, 'Cast call times')), h('div', { class: 'prod-grid' }, ...today.map((n) => prodField(P.cast[n].id + '. ' + n, h('span', { class: 'call-times' }, ...[['pickup', 'Pick up'], ['makeup', 'Makeup'], ['set', 'On set']].map(([k, l]) => { const o = (d.calls[n] = d.calls[n] || {}); return h('span', null, l, prodInput(o, k, l + ' time for ' + n, () => { save(); show(); }, { type: 'time' })); })))))) : null,
      h('details', { class: 'prod-scene' }, h('summary', null, h('b', null, 'Company and crew (the same on every call sheet)')), h('div', { class: 'prod-grid' }, f(I, 'company', 'Production company'), f(I, 'producer', 'Producer'), f(I, 'director', 'Director'), f(I, 'ad', 'Assistant director and phone'), f(I, 'office', 'Office phone or email')), h('div', { class: 'crew-list' }, crew)),
      h('h2', null, 'The call sheet'), h('div', { class: 'prod-scroll' }, preview));
  }
  const clock = (t) => { const m = /^(\d\d):(\d\d)/.exec(t || ''); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : t || ''; };
  function callSheet(C, k, names) {
    const { P, byNum, E, book } = C, d = P.days[k], I = P.info || {}, next = P.days[k + 1];
    const scs = d.scenes.map((n) => byNum.get(n)).filter(Boolean), ids = (x) => x.cast.map((n) => P.cast[n].id).sort((a, b) => a - b).join(', ');
    const dood = new Map(Production.dayOutOfDays(P.days, byNum, names).map((r) => [r.name, r.codes[k]]));
    const line = (label, v) => (v ? h('div', null, h('b', null, label + ' '), v) : null);
    const need = Production.CATS.filter(([c]) => c !== 'notes').map(([c, label]) => [label, [...new Set(scs.flatMap((x) => String((P.tags[x.num] || {})[c] || '').split(',').map((v) => v.trim()).filter(Boolean)))].join(', ')]).filter((x) => x[1]);
    const scene = (x) => [x.num, x.ie + ' ' + x.place, x.time, E(x.eighths), ids(x)];
    const depts = [...new Set((P.crew || []).filter((m) => m.name || m.job).map((m) => m.dept || 'Crew'))];
    return [
      h('div', { class: 'cs-top' }, h('div', null, line('', I.company), line('Producer', I.producer), line('Director', I.director), line('Assistant director', I.ad), line('Office', I.office)),
        h('div', { class: 'cs-title' }, h('h1', null, book.title), h('div', null, 'CALL SHEET'), h('div', { class: 'cs-call' }, clock(d.call) || 'Call time to come'), h('div', null, 'General crew call')),
        h('div', null, h('b', null, 'Day ' + (k + 1) + ' of ' + P.days.length), h('div', null, dayDate(d)), line('First shot', clock(d.shoot)), line('Planned finish', clock(d.wrap)), line('Weather', d.weather))),
      h('div', { class: 'cs-where' }, line('Location:', d.place), line('Parking:', d.parking), line('Nearest hospital:', d.hospital || 'not filled in yet')),
      prodTable(['Scene', 'Set', 'Time', 'Pages', 'Cast'], [...scs.map(scene), ['', 'Total', '', E(scs.reduce((n, x) => n + x.eighths, 0)), '']]),
      prodTable(['No.', 'Character', 'Actor', 'Status', 'Pick up', 'Makeup', 'On set'], names.filter((n) => /W/.test(dood.get(n))).map((n) => { const t = (d.calls || {})[n] || {}; return [P.cast[n].id, n, P.cast[n].actor || '', dood.get(n), clock(t.pickup), clock(t.makeup), clock(t.set)]; })),
      need.length ? prodTable(['Needed today', ''], need) : null,
      d.safety ? h('div', { class: 'cs-where' }, line('Safety:', d.safety)) : null, d.note ? h('div', { class: 'cs-where' }, line('Notes:', d.note)) : null,
      ...depts.map((dep) => prodTable([dep, 'Name', 'Contact', 'Call'], P.crew.filter((m) => (m.dept || 'Crew') === dep && (m.name || m.job)).map((m) => [m.job, m.name, m.phone, clock(m.call) || m.call || clock(d.call)]))),
      next ? h('div', null, h('b', null, 'Next: day ' + (k + 2) + (next.date ? ', ' + dayDate(next) : '')), prodTable(['Scene', 'Set', 'Time', 'Pages', 'Cast'], next.scenes.map((n) => byNum.get(n)).filter(Boolean).map(scene))) : null,
    ].filter(Boolean);
  }

  // ---- Budget ----
  function budgetTab(C) {
    const { P, save, draw, byNum } = C, B = (P.budget = P.budget || Production.newBudget()), names = prodCastNames(C);
    const R = Production.budget(B, Production.dayOutOfDays(P.days, byNum, names), P.cast), redo = { after: draw };
    const num = (o, k, l) => prodInput(o, k, l, save, Object.assign({ type: 'number' }, redo));
    const groups = [...new Set(B.lines.map((l) => l.group))];
    const rows = () => [['Group', 'Item', 'How many', 'Unit', 'Price', 'Total'], ...R.pay.map((r) => ['Cast', r.name, r.days, 'days', r.rate, r.total]), ...R.lines.filter((l) => l.total || l.unit).map((l) => [l.group, l.name, l.qty, l.unit, l.rate, l.total]), ['', 'Payroll costs, ' + (B.fringe || 0) + '%', '', '', '', Math.round(R.fringe)], ['', 'Subtotal', '', '', '', Math.round(R.sub)], ['', 'Just in case, ' + (B.extra || 0) + '%', '', '', '', Math.round(R.extra)], ['', 'TOTAL', '', '', '', Math.round(R.total)]];
    return h('div', null, h('p', { class: 'rp-help' }, 'A budget for a short or a small film. Cast pay comes from the Cast tab and the schedule: work days and hold days. For everything else, fill in how many and what each one costs.'),
      h('div', { class: 'prod-total' }, h('span', null, 'Total'), h('b', null, money(R.total))),
      h('div', { class: 'prod-tools' }, h('label', null, 'Payroll costs on people, % ', num(B, 'fringe', 'Payroll costs percent')), h('label', null, 'Just in case, % ', num(B, 'extra', 'Just in case percent'))),
      h('div', { class: 'prod-scroll' }, h('table', { class: 'prod-table' },
        h('tr', null, ...['Cast', 'Days', '', 'Pay a day', '', 'Total', ''].map((x) => h('th', null, x))),
        ...R.pay.map((r) => h('tr', null, ...[r.name, r.days, 'days', money(r.rate), '', money(r.total), ''].map((v) => h('td', null, String(v))))),
        ...groups.flatMap((g) => [h('tr', null, ...[g, 'How many', 'Unit', 'Price', 'A person?', 'Total', ''].map((x) => h('th', null, x))),
          ...B.lines.map((l, i) => [l, i]).filter(([l]) => l.group === g).map(([l, i]) => h('tr', null, h('td', null, prodInput(l, 'name', 'Item ' + (i + 1), save)), h('td', null, num(l, 'qty', 'How many: ' + l.name)), h('td', null, prodInput(l, 'unit', 'Unit: ' + l.name, save, { placeholder: 'days, weeks…' })), h('td', null, num(l, 'rate', 'Price: ' + l.name)),
            h('td', null, h('input', { type: 'checkbox', checked: !!l.people, 'aria-label': l.name + ' is paid to a person', onchange: (e) => { l.people = e.target.checked; save(); draw(); } })), h('td', null, h('b', null, money(R.lines[i].total))),
            h('td', null, h('button', { class: 'icon-btn small', 'aria-label': 'Remove ' + l.name, onclick: () => { B.lines.splice(i, 1); save(); draw(); } }, '✕')))),
          h('tr', null, h('td', { colspan: '7' }, h('button', { class: 'btn secondary small', onclick: () => { let at = B.lines.length; B.lines.forEach((l, i) => { if (l.group === g) at = i + 1; }); B.lines.splice(at, 0, { group: g, name: 'New item', qty: 1, unit: '', rate: 0, people: false }); save(); draw(); } }, 'Add an item')))]))),
      h('div', { class: 'btns' }, h('button', { class: 'btn secondary', onclick: () => download(safeName(C.book.title) + ' - budget.csv', Production.csv(rows()), 'text/csv') }, 'Download as a spreadsheet'),
        h('button', { class: 'btn', onclick: () => { const [head, ...body] = rows(); printProd(safeName(C.book.title) + ' budget', [h('h1', null, C.book.title + ' – Budget'), prodTable(head, body.map((r) => r.map((v, i) => (i > 3 && typeof v === 'number' ? money(v) : v))))]); } }, 'Print or save as PDF')));
  }

