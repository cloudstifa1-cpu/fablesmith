// Screenplay production tools (no screen code here; app.js draws them). Exposes a global `Production`.
//   scenes(parts)              every scene with its number, INT/EXT, place, time of day, length in eighths of a page,
//                              speaking cast and capitalised words from the action (props and sounds, by habit)
//   numberScenes(parts, lock)  writes scene numbers into the script (#12#); when locked, keeps old numbers and gives
//                              new scenes in-between numbers (12A, 12B), the way productions do
//   changed(els, baseEls)      which elements are new or different since a revision started (for the * marks)
//   autoSchedule(scenes, ...)  shoot days grouped by place, then inside/outside, then day/night
// Book record: book.production = { locked, rev: { n, date }, base: { chapterId: text }, tags: { num: { cat: text } },
//                                  days: [{ scenes: [num], note }], perDay }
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
    return out;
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
  self.Production = { COLORS, CATS, stripColor, splitHeading, scenes, eighthsText, between, numberScenes, changed, autoSchedule, csv };
})();
