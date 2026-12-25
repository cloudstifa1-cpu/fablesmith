// Linking engine, ported from writebook.html.
// All entry titles and aliases go into one search pattern, longest first, so
// "Iron Keep" wins over "Keep". Names need at least 3 letters, and names of
// 4 letters or less must match case exactly.
// Exposes a global `Links` object.
(function () {
  'use strict';

  const MIN_LEN = 3;
  const CASE_SENSITIVE_MAX = 4;
  const WORDCH = /[A-Za-z0-9_'’\-]/;

  // "Describe later" reminders. Text inside them is never linked.
  const PH = {
    person:    '[DESCRIBE PERSON — what is the first thing you notice about them? how do they look and move? what does their voice sound like? how do others feel around them? are they comfortable or uneasy?]',
    inside:    '[DESCRIBE PLACE, INSIDE — what is the first thing you notice? what is the lighting like? what is the mood of the room? does it smell like anything? what can you hear? is the character comfortable or uneasy?]',
    outside:   '[DESCRIBE PLACE, OUTSIDE — what is the first thing you notice? what are the light and weather like? what is the mood? does it smell like anything? what can you hear? is the character comfortable or uneasy?]',
    structure: '[DESCRIBE STRUCTURE — what is the first thing you notice? how big is it and what shape? what is it made of? is it old or new? what mood does it give off? is the character comfortable or uneasy near it?]',
    object:    '[DESCRIBE THING — what is the first thing you notice? its size, color and weight? how does it feel to touch? does it smell or make a sound? what does it mean to the character?]',
    creature:  '[DESCRIBE CREATURE — what is the first thing you notice? how big is it? skin, fur or scales? how does it move? what sound does it make? does it smell like anything? is the character comfortable or uneasy?]',
  };
  const PH_RE = /\[DESCRIBE[^\]]*\]/g;

  const keyOf = (t) => t.toLowerCase().replace(/’/g, "'");
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // entries: [{ id, title, aliases, deleted }] (metadata is enough).
  // Returns a matcher: { re, lookup } where lookup maps lowercase term -> [{ t, id }].
  // Plural forms of a name, so "Wolf" also links "Wolfs"/"Wolves" is not
  // guessed, but regular plurals are: Dragon -> Dragons, Witch -> Witches,
  // City -> Cities. Possessives ("Kael's") already link to the name.
  function plurals(t) {
    const out = [];
    if (/[^aeiou]y$/i.test(t)) out.push(t.slice(0, -1) + (t.endsWith('Y') ? 'IES' : 'ies'));
    else if (/(s|x|z|ch|sh)$/i.test(t)) out.push(t + (/[A-Z]$/.test(t) ? 'ES' : 'es'));
    else out.push(t + (/[A-Z]{2}$/.test(t) ? 'S' : 's'));
    return out;
  }

  // entries: [{ id, title, aliases, deleted, type }] (metadata is enough).
  // Returns a matcher: { re, lookup, types } where lookup maps lowercase
  // term -> [{ t, base, id }].
  function build(entries) {
    const lookup = Object.create(null);
    const types = Object.create(null);
    const terms = new Set();
    const add = (t, base, id) => {
      const k = keyOf(t);
      (lookup[k] = lookup[k] || []).push({ t, base, id });
      terms.add(t);
    };
    for (const n of entries) {
      if (n.deleted) continue;
      types[n.id] = n.type || 'note';
      for (let t of [n.title].concat(n.aliases || [])) {
        t = (t || '').trim();
        if (t.length < MIN_LEN) continue;
        add(t, t, n.id);
        for (const p of plurals(t)) add(p, t, n.id);
      }
    }
    // Exact names first, so a real entry named "Dragons" wins over the plural of "Dragon".
    for (const k in lookup) lookup[k].sort((a, b) => (a.t === a.base ? 0 : 1) - (b.t === b.base ? 0 : 1));
    const sorted = Array.from(terms).sort((a, b) => b.length - a.length);
    const re = sorted.length
      ? new RegExp('(^|[^A-Za-z0-9_])(' + sorted.map((t) => escRe(t).replace(/['’]/g, "['’]")).join('|') + ')(?![A-Za-z0-9_])', 'gi')
      : null;
    return { re, lookup, types };
  }

  // Entry id for a word as written, applying the case rule (short names must
  // match capitals exactly); null if none.
  function resolve(matcher, word) {
    const list = matcher.lookup[keyOf(word)] || [];
    for (const it of list) {
      if (it.base.length > CASE_SENSITIVE_MAX || it.t.replace(/’/g, "'") === word.replace(/’/g, "'")) return it.id;
    }
    return null;
  }

  // Link ranges in text: [{ s, e, id }], in order, non-overlapping.
  function findLinks(matcher, text) {
    const out = [];
    const re = matcher.re;
    if (!re) return out;
    re.lastIndex = 0;
    // Blank out [DESCRIBE ...] reminders (same length) so they are never linked.
    text = text.replace(PH_RE, (x) => ' '.repeat(x.length));
    let m;
    while ((m = re.exec(text))) {
      const word = m[2];
      const start = m.index + m[1].length;
      const id = resolve(matcher, word);
      if (id) out.push({ s: start, e: start + word.length, id, type: matcher.types[id] });
      if (m[0].length === 0) re.lastIndex++;
    }
    return out;
  }

  // Map of entry id -> number of times it is linked in text.
  function countMentions(matcher, text) {
    const c = new Map();
    for (const r of findLinks(matcher, text)) c.set(r.id, (c.get(r.id) || 0) + 1);
    return c;
  }

  // The word under the caret (or the selected words), trimmed of punctuation.
  // Returns { text, end } where end is the index just after the word.
  function selectedWord(value, s, e) {
    if (s === e) {
      while (s > 0 && WORDCH.test(value[s - 1])) s--;
      while (e < value.length && WORDCH.test(value[e])) e++;
    }
    const w = value.slice(s, e);
    const lead = w.match(/^[^A-Za-z0-9]*/)[0].length;
    const trail = w.match(/[^A-Za-z0-9]*$/)[0].length;
    if (lead >= w.length) return { text: '', end: e };
    return { text: w.slice(lead, w.length - trail).replace(/\s+/g, ' '), end: e - trail };
  }

  self.Links = { PH, PH_RE, MIN_LEN, build, resolve, findLinks, countMentions, selectedWord };
})();
