// Revision report: numbers about a whole book (or one chapter) for revising, all worked out on
// this device. Per chapter: words, sentences, sentence length, reading level, how much is dialogue,
// and the Revise checks. For the book: most-used words, repeated phrases, clichés, how sentences
// start, the spread of sentence lengths and the longest sentences.
// Exposes a global `Report`.
(function () {
  'use strict';

  // Text as a reader sees it: no formatting marks, reminders, pictures, footnotes or suggested changes.
  // Same length as the original (marks become spaces) so places found here point into the chapter.
  function plain(body) {
    return String(body || '')
      .replace(/\{--[\s\S]*?--\}/g, (m) => ' '.repeat(m.length))
      .replace(/\{\+\+|\+\+\}/g, '   ')
      .replace(/\[(?:DESCRIBE|PICTURE)[^\]]*\]|\[\^[^\]]*\]/gi, (m) => ' '.repeat(m.length))
      .replace(/\*\*|~~/g, '  ')
      .replace(/(^|[^\w])_{1,3}(?=\S)|(\S)_{1,3}(?=[^\w]|$)/g, (m) => m.replace(/_/g, ' '))
      .replace(/^\s*\|.*\|\s*$/gm, (m) => m.replace(/\||-{3,}/g, (x) => ' '.repeat(x.length)))
      .replace(/^(#{1,2} |>< ?|> ?)/gm, (m) => ' '.repeat(m.length))
      .replace(/^\s*(\*\s*\*\s*\*|-{3,}|#)\s*$/gm, (m) => ' '.repeat(m.length));
  }

  const WORD = /[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’-]*/g;
  function syllables(w) {
    w = w.toLowerCase().replace(/[^a-z]/g, '');
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    const m = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, m ? m.length : 1);
  }
  // Sentences with where they start and end in the text.
  function sentences(text) {
    const out = [];
    const re = /[^.!?…\n]+(?:[.!?…]+["”’)]*|\n|$)/g;
    let m;
    while ((m = re.exec(text))) {
      const s = m[0];
      const words = s.match(WORD);
      if (words && words.length) {
        const lead = s.length - s.trimStart().length;
        out.push({ s: m.index + lead, e: m.index + s.trimEnd().length, words: words.length, first: words[0].toLowerCase(), text: s.trim() });
      }
      if (!m[0].length) re.lastIndex++;
    }
    return out;
  }
  function dialogueShare(text) {
    let inQ = 0, total = 0;
    for (const m of text.matchAll(/“[^”]*”|"[^"\n]*"/g)) inQ += m[0].length;
    total = text.replace(/\s+/g, '').length + (text.match(/\s+/g) || []).length;
    return total ? inQ / total : 0;
  }
  const grade = (w, s, syl) => (w && s ? 0.39 * (w / s) + 11.8 * (syl / w) - 15.59 : 0);
  const ease = (w, s, syl) => (w && s ? 206.835 - 1.015 * (w / s) - 84.6 * (syl / w) : 0);

  const CLICHES = ['at the end of the day', 'avoid(?:ed)? (?:it )?like the plague', 'better late than never', 'bit(?:e|ing) the bullet', 'br(?:eak|oke) the ice',
    'calm before the storm', 'cold as ice', 'dead as a doornail', 'easier said than done', 'every cloud has a silver lining', 'fit as a fiddle', 'heart of gold',
    'in the nick of time', 'it goes without saying', 'last but not least', 'light as a feather', 'only time will tell', 'piece of cake', 'quiet as a mouse',
    'sharp as a tack', 'slept like a log', 'sleep like a log', 'slowly but surely', 'stood the test of time', 'think outside the box', 'tip of the iceberg',
    'under the weather', 'when all is said and done', 'white as a sheet', 'writing on the wall', 'a blessing in disguise', 'as luck would have it',
    '(?:his|her|my|their) blood ran cold', 'butterflies in (?:his|her|my|their) stomach', 'crystal clear', 'dark and stormy night', 'in the dead of night',
    'eyes (?:wide )?like saucers', 'few and far between', 'in the blink of an eye', 'let out a breath (?:he|she|they|I) didn.t know', 'little did (?:he|she|they|I|we) know',
    'all hell broke loose', 'needle in a haystack', 'pale as a ghost', 'read between the lines', 'scared to death', 'shiver(?:s)? (?:ran )?down (?:his|her|my|their) spine',
    'tears streamed down', 'the rest is history', 'time stood still', 'without a doubt', 'worth (?:its|his|her) weight in gold', 'heart skipped a beat',
    'deafening silence', 'hung in the air', 'jaw dropped', 'only the beginning', 'out of the blue', 'over the moon', 'in the heat of the moment', 'hit the ground running',
    'a chill ran', 'like a bat out of hell', 'raining cats and dogs', 'every fiber of (?:his|her|my|their) being', 'all of a sudden', 'time and time again'];
  const CLICHE_RE = new RegExp('\\b(?:' + CLICHES.join('|') + ')\\b', 'gi');

  const STOP = new Set(('a an the and or but nor so yet for of in on at to from by with as is was were be been being am are it its it\'s this that these those ' +
    'he she they them him her his hers their theirs we us our i me my you your what which who whom whose not no do did does had has have there then than ' +
    'if when while into out up down over under again just so very too can could would should will shall may might must one all any some each').split(' '));

  // chapters: [{ id, title, body }]. Returns everything the report shows.
  function analyze(chapters) {
    const per = [], longest = [], cliches = [], starts = new Map(), hist = new Array(9).fill(0), phrases = new Map();
    let W = 0, S = 0, SYL = 0, dlgChars = 0, allChars = 0;
    const checks = {};
    for (const k of Object.keys(self.Revise ? Revise.KINDS : {})) checks[k] = 0;
    let allText = '';
    for (const c of chapters) {
      const t = plain(c.body);
      allText += t + '\n';
      const sents = sentences(t);
      let w = 0, syl = 0;
      for (const m of t.matchAll(WORD)) { w++; syl += syllables(m[0]); }
      const lens = sents.map((x) => x.words);
      const found = self.Revise ? Revise.find(c.body || '') : [];
      const counts = {};
      for (const f of found) counts[f.kind] = (counts[f.kind] || 0) + 1;
      for (const k in counts) checks[k] = (checks[k] || 0) + counts[k];
      const d = dialogueShare(t);
      per.push({ id: c.id, title: c.title, words: w, sentences: sents.length, avg: sents.length ? w / sents.length : 0,
        grade: grade(w, sents.length, syl), dialogue: d, counts, adverbs: w ? (counts.adverb || 0) * 1000 / w : 0 });
      W += w; S += sents.length; SYL += syl;
      const chars = t.replace(/\s+/g, ' ').length; dlgChars += d * chars; allChars += chars;
      for (const x of sents) {
        hist[Math.min(8, Math.floor((x.words - 1) / 5))]++;
        starts.set(x.first, (starts.get(x.first) || 0) + 1);
        longest.push({ id: c.id, title: c.title, s: x.s, words: x.words, text: x.text });
        // three-word phrases
        const ws = (x.text.match(WORD) || []).map((v) => v.toLowerCase().replace(/[’']/g, '\''));
        for (let i = 0; i + 2 < ws.length; i++) {
          const g = ws.slice(i, i + 3);
          if (g.every((v) => STOP.has(v))) continue;
          const k = g.join(' ');
          const p = phrases.get(k) || { n: 0, at: null };
          p.n++; if (!p.at) p.at = { id: c.id, title: c.title, s: x.s };
          phrases.set(k, p);
        }
      }
      CLICHE_RE.lastIndex = 0;
      let m;
      while ((m = CLICHE_RE.exec(t))) cliches.push({ id: c.id, title: c.title, s: m.index, text: m[0] });
    }
    longest.sort((a, b) => b.words - a.words);
    return {
      words: W, sentences: S, avg: S ? W / S : 0, grade: grade(W, S, SYL), ease: ease(W, S, SYL), dialogue: allChars ? dlgChars / allChars : 0,
      chapters: per, checks, hist,
      top: self.Revise ? Revise.topWords(allText, 25) : [],
      phrases: [...phrases].filter(([, p]) => p.n >= 3).sort((a, b) => b[1].n - a[1].n).slice(0, 20).map(([k, p]) => ({ text: k, n: p.n, at: p.at })),
      cliches,
      starts: [...starts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, n]) => ({ word: w, n, share: S ? n / S : 0 })),
      longest: longest.slice(0, 8),
    };
  }

  // ---- Who says what ----
  // Lines of dialogue with their speaker, worked out from the tag ("Mara said"), the action beside the line,
  // or, with neither, the two people taking turns. people: [{ id, title, aliases }].
  const SAY = 'said|says|asked|asks|replied|answered|whispered|shouted|muttered|murmured|called|cried|yelled|added|told|went on|continued|snapped|growled|hissed|sighed|laughed|agreed|began|repeated|demanded|warned|explained|admitted|insisted|begged|offered|barked|drawled|grumbled|mumbled|screamed|breathed|ordered|suggested|wondered|promised|lied|joked|teased|countered|protested|interrupted|finished';
  function lines(chapters, people) {
    const canon = new Map();
    for (const p of people || []) for (const n of [p.title].concat(p.aliases || [])) if (n && n.length > 1) { canon.set(n.toLowerCase(), p.title); const f = n.split(' ')[0]; if (f.length > 2 && !/^(the|old|sir|lady|lord|dr|mr|mrs|ms|king|queen|captain|father|mother)$/i.test(f) && !canon.has(f.toLowerCase())) canon.set(f.toLowerCase(), p.title); }
    const names = [...canon.keys()].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const known = names.length ? new RegExp('(?<![A-Za-z])(?:' + names.join('|') + ')(?![A-Za-z])', 'gi') : null;
    const NAME = "([A-Z][A-Za-z'’-]+(?: [A-Z][A-Za-z'’-]+)?)";
    const after = new RegExp('^\\W{0,3}(?:' + SAY + ')\\s+' + NAME), after2 = new RegExp('^\\W{0,3}' + NAME + '\\s+(?:\\w+ly\\s+)?(?:' + SAY + ')\\b'), pre = new RegExp(NAME + '\\s+(?:\\w+ly\\s+)?(?:' + SAY + ')\\b[^.!?]*[,:]\\s*$');
    const NOT = /^(He|She|They|It|We|I|You|The|A|An|And|But|Then|His|Her|Their|My|When|As|So|If|That|This|There|What|Who)\b/;
    const who = (n) => (n && !NOT.test(n) ? canon.get(n.toLowerCase()) || canon.get(n.split(' ')[0].toLowerCase()) || n : '');
    const out = [];
    for (const c of chapters) {
      const text = plain(c.body); let at = 0, recent = [], gap = 9;
      for (const para of text.split('\n')) {
        const qs = [...para.matchAll(/“([^”]*)(?:”|$)|"([^"]*)(?:"|$)/g)];
        if (!qs.length) { if (para.trim()) { gap++; if (gap > 2) recent = []; } at += para.length + 1; continue; }
        let sp = '', sure = false;
        const said = para.replace(/“[^”]*(?:”|$)|"[^"]*(?:"|$)/g, (m) => '\u0001'.repeat(m.length));
        for (const q of qs) {
          const e = q.index + q[0].length, tail = para.slice(e, e + 80), front = para.slice(Math.max(0, q.index - 80), q.index);
          sp = who((after.exec(tail) || [])[1]) || who((after2.exec(tail) || [])[1]) || who((pre.exec(front) || [])[1]);
          if (sp) { sure = true; break; }
        }
        if (!sp && known) { const f = [...new Set((said.match(known) || []).map((n) => canon.get(n.toLowerCase())))]; if (f.length === 1) { sp = f[0]; sure = true; } }
        const pron = new RegExp('\\b(?:he|she|they|I)\\s+(?:' + SAY + ')\\b').test(said);
        if (!sp && recent.length === 2 && gap <= 1) sp = pron && !out.length ? '' : recent[0]; // taking turns
        const lineText = qs.map((q) => (q[1] != null ? q[1] : q[2])).join(' ').replace(/\s+/g, ' ').trim();
        if (lineText) out.push({ id: c.id, title: c.title, s: at + qs[0].index, text: lineText, who: sp, sure });
        if (sp) { recent = recent.filter((x) => x !== sp).concat(sp).slice(-2); }
        gap = 0; at += para.length + 1;
      }
    }
    return out;
  }
  // How each character talks. Returns { people: [{ name, lines, words, per, asks, shouts, short, own }], unsure, alike }.
  function voices(chapters, people) {
    const all = lines(chapters, people), by = new Map(), total = new Map(); let sum = 0;
    const toks = (t) => (t.toLowerCase().match(/[a-z]+(?:['’][a-z]+)?/g) || []).map((w) => w.replace(/’/g, "'"));
    for (const l of all) { if (!l.who) continue; if (!by.has(l.who)) by.set(l.who, []); by.get(l.who).push(l); for (const w of toks(l.text)) { total.set(w, (total.get(w) || 0) + 1); sum++; } }
    const list = [...by].map(([name, ls]) => {
      const text = ls.map((l) => l.text).join('\n'), w = toks(text), sent = (text.match(/[^.!?…\n]+[.!?…]*/g) || []).filter((x) => /\w/.test(x)), mine = new Map();
      for (const x of w) mine.set(x, (mine.get(x) || 0) + 1);
      // words this character leans on far more than everyone else does
      const own = [...mine].filter(([x, n]) => n >= 3 && !STOP.has(x) && x.length > 2 && !x.includes("'")).map(([x, n]) => [x, (n / w.length) / Math.max(0.0002, ((total.get(x) - n) + 0.5) / Math.max(1, sum - w.length + 1)), n]).filter((x) => x[1] > 2).sort((a, b) => b[1] * b[2] - a[1] * a[2]).slice(0, 6).map((x) => x[0]);
      return { name, lines: ls.length, words: w.length, per: sent.length ? w.length / sent.length : 0, asks: ls.filter((l) => /\?/.test(l.text)).length / ls.length, shouts: ls.filter((l) => /!/.test(l.text)).length / ls.length,
        short: w.length ? w.filter((x) => x.includes("'") && !/'s$/.test(x)).length / w.length : 0, own, all: ls };
    }).sort((a, b) => b.words - a.words);
    const alike = [], big = list.filter((p) => p.lines >= 12 && p.words >= 120).slice(0, 8);
    for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
      const a = big[i], b = big[j], far = Math.abs(a.per - b.per) / 5 + Math.abs(a.asks - b.asks) / 0.2 + Math.abs(a.shouts - b.shouts) / 0.2 + Math.abs(a.short - b.short) / 0.04;
      if (far < 0.9) alike.push([a.name, b.name]);
    }
    return { people: list, unsure: all.filter((l) => !l.who).length, total: all.length, alike };
  }

  self.Report = { lines, voices, analyze, plain, sentences, syllables, CLICHE_RE };
})();
