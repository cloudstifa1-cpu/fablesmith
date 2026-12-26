// Screenplay production tools (no screen code here; app.js draws them). Exposes a global `Production`.
//   scenes(parts)              every scene with its number, INT/EXT, place, time of day, length in eighths of a page,
//                              speaking cast and capitalised words from the action (props and sounds, by habit)
//   numberScenes(parts, lock)  writes scene numbers into the script (#12#); when locked, keeps old numbers and gives
//                              new scenes in-between numbers (12A, 12B), the way productions do
//   changed(els, baseEls)      which elements are new or different since a revision started (for the * marks)
//   lockedStarts(lock, parts)  where each locked page begins in the script as it is now (locked A pages)
//   nextPage(prev, used)       the label of an added page: 12 → 12A → 12B, or A12A between 12 and 12A
//   dayOutOfDays, castIds, fillDates, budget: the cast's work days, cast numbers, dates, and costs
//   autoSchedule(scenes, ...)  shoot days grouped by place, then inside/outside, then day/night
// Book record: book.production = { locked, rev: { n, date }, base: { chapterId: text }, tags: { num: { cat: text } },
//                                  days: [{ scenes: [num], note, date, call, place, hospital, weather, calls: { NAME: time } }], perDay,
//                                  lock: { base: { chapterId: text }, starts: [{ label, ch, i, o }] },
//                                  cast: { NAME: { id, actor, phone, rate } }, crew: [{ dept, name, job, phone, call }], info, budget }
(function () {
  'use strict';
  // The order studios use for revision pages.
  const COLORS = [['White', '#ffffff'], ['Blue', '#cfe0ff'], ['Pink', '#ffd3e2'], ['Yellow', '#fff2a0'], ['Green', '#cff2c8'],
    ['Goldenrod', '#f3d27e'], ['Buff', '#f1dfbd'], ['Salmon', '#ffc6ad'], ['Cherry', '#ff9db0'],
    ['Double White', '#ffffff'], ['Double Blue', '#cfe0ff'], ['Double Pink', '#ffd3e2'], ['Double Yellow', '#fff2a0'], ['Double Green', '#cff2c8']];
  // Breakdown sheet categories (cast is found by itself from who speaks).
  const CATS = [['extras', 'Extras'], ['props', 'Props'], ['wardrobe', 'Wardrobe'], ['makeup', 'Makeup & hair'], ['vehicles', 'Vehicles'],
    ['animals', 'Animals'], ['sfx', 'Special effects'], ['stunts', 'Stunts'], ['sound', 'Sound & music'], ['set', 'Set dressing'], ['notes', 'Notes']];
  // Stripboard colours: inside by day white, outside by day yellow, inside by night blue, outside by night green.
  function stripColor(sc) {
    const night = /NIGHT|EVENING|DUSK|DAWN|MAGIC/.test(sc.time || '');
    const outside = /EXT/.test(sc.ie) && !/INT/.test(sc.ie);
    return outside ? (night ? '#bfe8b5' : '#fff1a0') : (night ? '#bcd3ff' : '#ffffff');
  }
  const W = { scene: 57, shot: 57, action: 57, character: 38, paren: 25, dialogue: 33, transition: 57, centered: 57 };
  const lineCount = (els) => els.reduce((n, e) => n + (e.t !== 'paren' && e.t !== 'dialogue' ? 1 : 0) + Math.max(1, Math.ceil((e.text || '').length / W[e.t])), 0);
  const nameOf = (t) => t.toUpperCase().replace(/\(.*?\)/g, '').replace(/\^$/, '').trim();
  const SKIP = new Set(['CONTINUOUS', 'LATER', 'MOMENTS', 'CONT', "CONT'D", 'THE', 'END', 'FADE', 'CUT', 'INT', 'EXT', 'DAY', 'NIGHT', 'V.O', 'O.S', 'POV', 'BACK', 'SCENE']);
  function splitHeading(text) {
    const t = String(text || '').toUpperCase();
    const m = t.match(/^(INT\.?\s*\/\s*EXT\.?|EXT\.?\s*\/\s*INT\.?|I\/E\.?|INT\.?|EXT\.?|EST\.?)\s*/);
    const ie = m ? (/I\/E|\//.test(m[1]) ? 'INT/EXT' : m[1].replace(/\./g, '').replace('EST', 'EXT')) : '';
    const rest = (m ? t.slice(m[0].length) : t).split(/\s+[-–—]\s+/);
    return { ie, place: (rest[0] || '').trim(), time: rest.length > 1 ? rest[rest.length - 1].trim() : '' };
  }
  function scenes(parts) {
    const out = [];
    for (const p of parts) {
      const els = Script.parse(p.body);
      let cur = null;
      const close = () => {
        if (!cur) return;
        cur.eighths = Math.max(1, Math.ceil(lineCount(cur.els) / 55 * 8));
        const cast = new Map();
        for (const e of cur.els) if (e.t === 'character') { const k = nameOf(e.text); if (k) cast.set(k, (cast.get(k) || 0) + 1); }
        cur.cast = [...cast.keys()];
        const caps = new Set();
        for (const e of cur.els) if (e.t === 'action') (e.text.match(/\b[A-Z][A-Z'’.-]{2,}(?:\s+[A-Z][A-Z'’.-]{2,})*\b/g) || []).forEach((w) => {
          w = w.replace(/[.'’-]+$/, '');
          if (w.length > 2 && !SKIP.has(w) && !cast.has(w) && !/^(INT|EXT)\b/.test(w)) caps.add(w);
        });
        cur.caps = [...caps].slice(0, 30);
        delete cur.els;
        out.push(cur);
        cur = null;
      };
      for (const e of els) {
        if (e.t === 'scene') { close(); cur = Object.assign({ num: e.num || '', heading: e.text, chId: p.id, at: e.at, els: [e] }, splitHeading(e.text)); }
        else if (cur) cur.els.push(e);
      }
      close();
    }
    return out;
  }
  function eighthsText(n) {
    const whole = Math.floor(n / 8), r = n % 8;
    return (whole ? String(whole) : '') + (whole && r ? ' ' : '') + (r ? r + '/8' : '') || '0';
  }
  // The next free in-between number after `prev` (12 → 12A → 12B), or before the first scene (A1, B1).
  function between(prev, used) {
    const m = String(prev || '').match(/^(\d+)([A-Z]*)$/);
    const base = m ? m[1] : '', start = m && m[2] ? m[2] : '';
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // I and O are skipped, like studios do
    let k = start ? letters.indexOf(start.slice(-1)) + 1 : 0;
    for (; k < letters.length; k++) {
      const n = base ? base + (start.length > 1 ? start.slice(0, -1) : '') + letters[k] : letters[k] + '1';
      if (!used.has(n)) return n;
    }
    return (base || '0') + start + 'A';
  }
  // Returns { bodies: { chapterId: newText }, added } — only parts whose text changes.
  function numberScenes(parts, locked, remove) {
    const parsed = parts.map((p) => ({ id: p.id, body: p.body, els: Script.parse(p.body) }));
    const all = parsed.flatMap((p) => p.els.filter((e) => e.t === 'scene'));
    let added = 0;
    if (remove) all.forEach((e) => { delete e.num; });
    else if (!locked) all.forEach((e, i) => { if (e.num !== String(i + 1)) added++; e.num = String(i + 1); });
    else {
      const used = new Set(), seen = new Set();
      all.forEach((e) => { if (e.num && !seen.has(e.num)) { used.add(e.num); seen.add(e.num); } else delete e.num; });
      let prev = '';
      all.forEach((e) => { if (e.num) { prev = e.num; return; } e.num = between(prev, used); used.add(e.num); prev = e.num; added++; });
    }
    const bodies = {};
    for (const p of parsed) {
      if (!p.els.some((e) => e.t === 'scene')) continue;
      const nb = Script.serialize(p.els);
      if (nb !== p.body) bodies[p.id] = nb;
    }
    return { bodies, added };
  }
  // Elements (by index) that are new or changed compared with the text when the revision started.
  function changed(els, baseEls) {
    const pool = new Map();
    for (const e of baseEls) { const k = e.t + '|' + e.text.trim(); pool.set(k, (pool.get(k) || 0) + 1); }
    const out = new Set();
    els.forEach((e, i) => { const k = e.t + '|' + e.text.trim(); const n = pool.get(k) || 0; if (n) pool.set(k, n - 1); else out.add(i); });
    // Words taken out with nothing put in their place: the line after the gap is marked, so the page counts as changed.
    const map = align(baseEls, els); let last = -1;
    for (let k = 0; k <= map.length; k++) {
      if (k < map.length && map[k] < 0) continue;
      const next = k < map.length ? map[k] : els.length, from = last < 0 ? 0 : map[last] + 1;
      if (k - last > 1 && next === from && els.length) out.add(Math.min(next, els.length - 1));
      last = k;
    }
    return out;
  }
  // ---- Locked pages ----
  // For each element of `was`, its place in `now` (or -1): the longest run of unchanged elements, in order.
  function align(was, now) {
    const key = (e) => e.t + '|' + (e.text || '').trim(), a = was.map(key), b = now.map(key), map = new Array(a.length).fill(-1);
    let s = 0, ea = a.length, eb = b.length;
    while (s < ea && s < eb && a[s] === b[s]) { map[s] = s; s++; }
    while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; map[ea] = eb; }
    const n = ea - s, m = eb - s;
    if (n && m && n * m < 4e7) {
      const w = m + 1, T = new Uint16Array((n + 1) * w);
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) T[i * w + j] = a[s + i] === b[s + j] ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
      for (let i = 0, j = 0; i < n && j < m;) { if (a[s + i] === b[s + j]) { map[s + i] = s + j; i++; j++; } else if (T[(i + 1) * w + j] >= T[i * w + j + 1]) i++; else j++; }
    }
    return map;
  }
  // Map 'chapterId:element' → { labels, o }: the page that must begin there. A page whose words are all gone joins the
  // page after it (12-13), the way productions print it. o = letters into the element, when a page began inside one.
  function lockedStarts(lock, parts) {
    const out = new Map(), order = parts.map((p) => p.id), els = new Map(parts.map((p) => [p.id, Script.parse(p.body)])), maps = new Map();
    const mapOf = (id) => { if (!maps.has(id)) maps.set(id, align(Script.parse(lock.base[id] || ''), els.get(id) || [])); return maps.get(id); };
    let spare = [];
    for (const st of lock.starts) {
      let at = -1, ch = st.ch, whole = false;
      if (els.has(ch)) { const m = mapOf(ch); for (let k = st.i; k < m.length; k++) if (m[k] >= 0) { at = m[k]; whole = k === st.i; break; } }
      if (at < 0) { // nothing left after it in this part: the first kept words of a later part
        const locked = Object.keys(lock.base), from = locked.indexOf(st.ch);
        for (const id of locked.slice(from + 1)) { if (!els.has(id)) continue; at = mapOf(id).find((x) => x >= 0); if (at >= 0) { ch = id; break; } at = -1; }
      }
      if (at < 0 || !order.includes(ch)) { spare.push(st.label); continue; }
      const key = ch + ':' + at, had = out.get(key);
      if (had) { had.labels.push(st.label); had.o = whole ? st.o || 0 : had.o; } else out.set(key, { labels: spare.concat(st.label), o: whole ? st.o || 0 : 0 });
      spare = [];
    }
    return { at: out, end: spare };   // end: pages whose words were all cut from the end
  }
  const AZ = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  function nextPage(prev, used) {
    const last = String(prev).split('-').pop(), m = last.match(/^([A-Z]*\d+)([A-Z]*)$/) || [0, last, ''];
    const k = m[2] ? AZ.indexOf(m[2].slice(-1)) + 1 : 0, after = m[1] + m[2].slice(0, -1) + (AZ[k] || m[2].slice(-1) + 'A');
    if (!used.has(after)) return after;
    for (const l of AZ) if (!used.has(l + after)) return l + after;
    return after + 'A';
  }

  // ---- Planning ----
  // Cast numbers: whoever is in the most scenes is 1. Numbers already given never change.
  function castIds(list, cast) {
    const count = new Map();
    list.forEach((s) => s.cast.forEach((c) => count.set(c, (count.get(c) || 0) + 1)));
    const out = Object.assign({}, cast), used = new Set(Object.values(out).map((x) => +x.id));
    let n = 1;
    [...count.entries()].sort((a, b) => b[1] - a[1]).forEach(([name]) => {
      if (out[name] && out[name].id) return;
      while (used.has(n)) n++;
      out[name] = Object.assign({}, out[name], { id: n }); used.add(n);
    });
    return out;
  }
  // Day out of days: SW starts, W works, H on hold (paid, not working), WF finishes, SWF a single day.
  function dayOutOfDays(days, byNum, names) {
    return names.map((name) => {
      const on = days.map((d) => d.scenes.some((n) => (byNum.get(n) || { cast: [] }).cast.includes(name)));
      const a = on.indexOf(true), z = on.lastIndexOf(true);
      const codes = on.map((w, i) => (a < 0 || i < a || i > z ? '' : !w ? 'H' : a === z ? 'SWF' : i === a ? 'SW' : i === z ? 'WF' : 'W'));
      return { name, codes, work: on.filter(Boolean).length, hold: codes.filter((c) => c === 'H').length };
    });
  }
  // Gives each shoot day a date from `start` (YYYY-MM-DD), skipping the days off (0 = Sunday … 6 = Saturday).
  function fillDates(days, start, off) {
    const d = new Date(start + 'T12:00:00Z');
    if (isNaN(d) || off.length > 6) return days;
    for (const day of days) { while (off.includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1); day.date = d.toISOString().slice(0, 10); d.setUTCDate(d.getUTCDate() + 1); }
    return days;
  }
  // The usual accounts of a small film. The cast's pay is worked out from their work and hold days.
  const ACCOUNTS = [
    ['Above the line', ['Story and script', 'Producers', 'Director', 'Casting']],
    ['Production', ['Production manager and assistants', 'Camera', 'Sound', 'Lighting and grip', 'Art and props', 'Wardrobe', 'Makeup and hair', 'Stunts and effects', 'Locations and permits', 'Vehicles', 'Travel and hotels', 'Food']],
    ['After the shoot', ['Editing', 'Music', 'Sound mix', 'Color and visual effects', 'Titles and files']],
    ['Other', ['Insurance', 'Legal and accounting', 'Office', 'Publicity and festivals']]];
  const newBudget = () => ({ fringe: 0, extra: 10, lines: ACCOUNTS.flatMap(([group, names]) => names.map((name) => ({ group, name, qty: 1, unit: '', rate: 0, people: false }))) });
  function budget(B, dood, cast) {
    const num = (v) => Math.max(0, +v || 0), lines = B.lines.map((l) => Object.assign({}, l, { total: num(l.qty) * num(l.rate) }));
    const pay = dood.map((r) => ({ name: r.name, days: r.work + r.hold, rate: num((cast[r.name] || {}).rate) })).map((r) => Object.assign(r, { total: r.days * r.rate }));
    const castTotal = pay.reduce((n, r) => n + r.total, 0), people = castTotal + lines.filter((l) => l.people).reduce((n, l) => n + l.total, 0);
    const fringe = people * num(B.fringe) / 100, sub = castTotal + lines.reduce((n, l) => n + l.total, 0) + fringe, extra = sub * num(B.extra) / 100;
    return { lines, pay, castTotal, fringe, sub, extra, total: sub + extra };
  }
  function autoSchedule(list, perDay) {
    const cap = Math.max(0.5, perDay || 5) * 8;
    const order = list.filter((s) => s.num).slice().sort((a, b) =>
      a.place.localeCompare(b.place) || a.ie.localeCompare(b.ie) || (/NIGHT/.test(a.time) ? 1 : 0) - (/NIGHT/.test(b.time) ? 1 : 0) || 0);
    const days = [];
    let day = null, size = 0;
    for (const s of order) {
      if (!day || (size + s.eighths > cap && day.scenes.length)) { day = { scenes: [], note: '' }; days.push(day); size = 0; }
      day.scenes.push(s.num); size += s.eighths;
    }
    return days;
  }
  const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  self.Production = { COLORS, CATS, stripColor, splitHeading, scenes, eighthsText, between, numberScenes, changed, align, lockedStarts, nextPage, castIds, dayOutOfDays, fillDates, ACCOUNTS, newBudget, budget, autoSchedule, csv };
})();
