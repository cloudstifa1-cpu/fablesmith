/* Spell check that works offline and knows the writer's vault. Words come from lib/words-en.js (made by
   tools/make-words.py, loaded only when needed). A checker also takes the vault's names and the words the
   writer said are right. English only: `foreign(text)` says when a text is in another language. */
(function () {
  'use strict';
  const WORD = /[A-Za-z\u00c0-\u024f]+(?:['’][A-Za-z\u00c0-\u024f]+)*['’]?/g;
  // Not prose: reminders, pictures, words an editor took out, web and email addresses.
  const SKIP = /\[(?:DESCRIBE|PICTURE)[^\]]*\]|\{--[\s\S]*?--\}|(?:https?:\/\/|www\.)\S+|\S+@\S+\.\w+/g;
  const plain = (w) => w.replace(/’/g, "'");
  let dict = null, lower = null, sounds = null, list = null, loading = null; // dict: word -> how common (0 most … 3 never suggested) * 3 + where (0 both, 1 US, 2 UK)

  function unpack(d) {
    dict = new Map(); lower = new Map();
    let i = 0, p = '';
    while (i < d.length) {
      const n = d.charCodeAt(i) - 48;
      let j = i + 1, c;
      while ((c = d.charCodeAt(j)) < 48 || c > 59) j++;
      p = p.slice(0, n) + d.slice(i + 1, j);
      dict.set(p, c - 48);
      const l = p.toLowerCase(); if (l !== p && !lower.has(l)) lower.set(l, p);
      i = j + 1;
    }
  }
  function load() {
    if (dict) return Promise.resolve();
    if (!loading) {
      loading = new Promise((ok, no) => {
        const s = document.createElement('script');
        s.src = 'lib/words-en.js';
        s.onload = () => { try { unpack(self.WORDS_EN); self.WORDS_EN = null; s.remove(); ok(); } catch (e) { no(e); } };
        s.onerror = () => { loading = null; s.remove(); no(new Error('The spelling words could not load')); };
        document.head.append(s);
      });
    }
    return loading;
  }

  // What a word sounds like, roughly, so "fisical" finds "physical".
  const sound = (w) => w.toLowerCase().replace(/[^a-z]/g, '').replace(/^(kn|gn|pn)/, 'n').replace(/^wr/, 'r').replace(/^ps/, 's').replace(/ph/g, 'f').replace(/[ct]i(?=[ao])/g, 'x').replace(/sh|ch/g, 'x').replace(/gh/g, '')
    .replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/z/g, 's').replace(/dg/g, 'j').replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  const near = (a, b) => ROWS.some((r, y) => { const x = r.indexOf(a); return x >= 0 && ROWS.some((q, z) => { const k = q.indexOf(b); return k >= 0 && Math.abs(y - z) <= 1 && Math.abs(x - k) <= 1; }); });
  const letters = (w) => { let k = 0; for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 97; if (c >= 0 && c < 26) k |= 1 << c; } return k; };
  const bits = (k) => { let n = 0; while (k) { k &= k - 1; n++; } return n; };
  const VOWEL = /[aeiou]/;
  // Cost of turning a into b: swapped neighbors, doubled letters and vowel mix-ups are cheap. Over `max`: Infinity.
  function cost(a, b, max) {
    let p2 = null, p1 = [0];
    for (let j = 1; j <= b.length; j++) p1[j] = p1[j - 1] + (b[j - 1] === "'" ? 2 : b[j - 1] === b[j - 2] ? 6 : 9);
    for (let i = 1; i <= a.length; i++) {
      const row = [p1[0] + (a[i - 1] === "'" ? 2 : 9)];
      let low = row[0];
      for (let j = 1; j <= b.length; j++) {
        const x = a[i - 1], y = b[j - 1];
        let v = x === y ? p1[j - 1] : p1[j - 1] + (VOWEL.test(x) && VOWEL.test(y) ? 7 : near(x, y) ? 8 : 10);
        v = Math.min(v, p1[j] + (x === "'" ? 2 : x === a[i - 2] ? 6 : 9), row[j - 1] + (y === "'" ? 2 : y === b[j - 2] ? 6 : 9));
        if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, p2[j - 2] + 6);
        row[j] = v; if (v < low) low = v;
      }
      if (low > max && (!p1.length || Math.min(...p1) > max)) return Infinity;
      p2 = p1; p1 = row;
    }
    return p1[b.length] <= max ? p1[b.length] : Infinity;
  }

  // names: the vault's titles and aliases; mine: words the writer said are right; uk: British spelling.
  function create({ names = [], mine = [], uk = false } = {}) {
    const own = new Set(), ownLower = new Set(), nameWords = new Map(), seen = new Map(), tips = new Map();
    let lines = new Map();
    for (const n of names) for (const w of plain(n).match(new RegExp(WORD.source, 'g')) || []) {
      const x = w.replace(/'s?$/, ''); own.add(x); if (x === x.toLowerCase()) ownLower.add(x); if (x.length > 2) nameWords.set(x.toLowerCase(), x);
    }
    for (const w of mine) { const x = plain(w); own.add(x); ownLower.add(x.toLowerCase()); }
    const here = (tag) => tag != null && (tag % 3 === 0 || (tag % 3 === 2) === uk);
    const inDict = (w) => here(dict.get(w)) || (w !== w.toLowerCase() && here(dict.get(w.toLowerCase())));
    const inOwn = (w) => own.has(w) || ownLower.has(w.toLowerCase());
    const known = (w) => inDict(w) || inOwn(w);
    function good(w) {
      if (known(w)) return true;
      if (w.replace(/'/g, '').length < 2) return true;
      if (w === w.toUpperCase()) return true; // initials, and words in capitals
      let x = w.replace(/'s$/i, '').replace(/s'$/, 's'); // Mara's, the guards'
      if (x !== w && (known(x) || (x.endsWith('s') && known(x.slice(0, -1))))) return true;
      if (x.endsWith("'")) { x = x.slice(0, -1); if (known(x) || (/in$/.test(x) && known(x + 'g'))) return true; } // 'quoted', runnin'
      // Several of a name: "two Kaels", "the Ashes"
      if (own.has(x.replace(/s$/, '')) || own.has(x.replace(/es$/, ''))) return true;
      // Nooo, sooo, hmmm: the long-drawn way of saying a word
      if (/(.)\1\1/.test(x.toLowerCase())) { const one = x.replace(/(.)\1{2,}/gi, '$1'), two = x.replace(/(.)\1{2,}/gi, '$1$1'); if (known(one) || known(two)) return true; }
      return /^(?:[hmu]+|a+h+|o+h+|u+g+h+|a+r+g*h+|e+h+|z+)$/i.test(x);
    }
    const ok = (w) => { w = plain(w); let r = seen.get(w); if (r === undefined) { r = good(w); seen.set(w, r); } return r; };

    // Misspelled words: [{ s, e, w }]. `typing`: the cursor; the word it is at the end of is left alone for now.
    function find(text, typing) {
      const out = [], fresh = new Map(), gaps = [];
      let m;
      const skip = new RegExp(SKIP.source, 'g');
      while ((m = skip.exec(text))) gaps.push([m.index, m.index + m[0].length]);
      let at = 0;
      for (const line of text.split('\n')) {
        let hits = lines.get(line) || fresh.get(line);
        if (!hits) {
          hits = [];
          const re = new RegExp(WORD.source, 'g');
          while ((m = re.exec(line))) {
            let w = m[0];
            if (/\d/.test(line[m.index - 1] || '') || /\d/.test(line[m.index + w.length] || '')) continue; // 3rd, B2
            if (ok(w)) continue;
            const early = line[m.index - 1]; // 'cause, ’em
            if ((early === "'" || early === '’') && known("'" + plain(w))) continue;
            w = w.replace(/['’]$/, '').replace(/['’]s$/, '');
            hits.push([m.index, w]);
          }
        }
        fresh.set(line, hits);
        for (const [i, w] of hits) {
          const s = at + i, e = s + w.length;
          if (e === typing || gaps.some((g) => s < g[1] && e > g[0])) continue;
          out.push({ s, e, w });
        }
        at += line.length + 1;
      }
      lines = fresh;
      return out;
    }
    // Most of it unknown: another language, so marking every word would be no help.
    function foreign(text) {
      const all = String(text).slice(0, 20000).match(new RegExp(WORD.source, 'g')) || [];
      if (all.length < 40) return false;
      return all.filter((w) => !ok(w)).length / all.length > 0.4;
    }
    function suggest(word, n = 4) {
      const w0 = plain(word), w = w0.toLowerCase();
      if (tips.has(w0)) return tips.get(w0).slice(0, n);
      const best = new Map();
      const put = (x, c) => { if (x !== w0 && (!best.has(x) || best.get(x) > c)) best.set(x, c); };
      const max = w.length <= 4 ? 13 : w.length <= 7 ? 20 : 27;
      if (lower.has(w) && here(dict.get(lower.get(w)))) put(lower.get(w), 0); // monday -> Monday
      if (!list) list = [...dict].filter(([, tag]) => tag < 9).map(([x, tag]) => { const l = x.toLowerCase(); return [x, l, letters(l), tag]; });
      const has = letters(w), apart = w.length <= 4 ? 3 : w.length <= 7 ? 4 : 5;
      for (const [x, l, set, tag] of list) {
        if (Math.abs(x.length - w.length) > 3 || bits(set ^ has) > apart || !here(tag)) continue; // quick no's first
        const c = cost(w, l, max);
        if (c < Infinity) put(x, c + (tag / 3 | 0) * 4 + (l[0] !== w[0] ? 5 : 0) + (x !== l ? 4 : 0));
      }
      for (const [l, x] of nameWords) { const c = cost(w, l, max); if (c < Infinity) put(x, c - (w0[0] !== w[0] ? 6 : 0) + (l[0] !== w[0] ? 5 : 0)); }
      if (!sounds) { sounds = new Map(); for (const [x, tag] of dict) if (tag < 6) { const k = sound(x); if (k.length > 1) { if (!sounds.has(k)) sounds.set(k, []); sounds.get(k).push(x); } } }
      for (const x of sounds.get(sound(w)) || []) { const c = cost(w, x.toLowerCase(), 40); if (c < Infinity && here(dict.get(x))) put(x, c * 0.6 + (dict.get(x) / 3 | 0) * 4); }
      // Two words run together: alot, thankyou
      for (let i = 1; i < w.length; i++) {
        const a = w.slice(0, i), b = w.slice(i), t = (x) => (x.length > 1 || x === 'a' ? dict.get(x) : undefined);
        if (t(a) != null && t(b) != null && t(a) < 3 && t(b) < 3 && here(t(a)) && here(t(b))) put(a + ' ' + b, (a.length < 3 || b.length < 3) && a !== 'a' ? 16 : a === 'a' ? 4 : 9);
      }
      const cap = w0[0] !== w0[0].toLowerCase();
      const out = [...new Set([...best].sort((a, b) => a[1] - b[1] || a[0].length - b[0].length).map(([x]) => (cap ? x[0].toUpperCase() + x.slice(1) : x)))].filter((x) => x !== w0).slice(0, 8);
      const back = /’/.test(word) || !/'/.test(word) ? out.map((x) => x.replace(/'/g, '’')) : out; // print the way books do
      tips.set(w0, back);
      return back.slice(0, n);
    }
    return { ok: (w) => ok(w), find, foreign, suggest };
  }
  self.Spell = { load, create, ready: () => !!dict };
})();
