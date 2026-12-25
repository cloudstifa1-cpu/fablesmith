// Revise mode checks: plain rules that run on the phone or computer, nothing sent anywhere.
// Each check finds spans in a chapter: { s, e, kind }. Exposes a global `Revise`.
(function () {
  'use strict';

  const KINDS = {
    repeat: { label: 'Repeated words', tip: 'The same word again within a few lines. Sometimes on purpose; often an echo the reader notices.' },
    filter: { label: 'Filter words', tip: 'Words like felt, saw, heard, noticed put a layer between the reader and the moment. Try showing the thing itself: not "she heard the door slam" but "the door slammed".' },
    adverb: { label: 'Adverbs', tip: 'Words ending in -ly. Keep the ones that earn their place; a stronger verb often does the job ("ran quickly" → "sprinted").' },
    weak: { label: 'Weak words', tip: 'Very, really, just, suddenly, quite… they usually soften a sentence without adding anything.' },
    passive: { label: 'Passive voice', tip: '"The door was opened" hides who did it. "Mara opened the door" is usually stronger. Sometimes passive is right; it\'s a choice.' },
    tags: { label: 'Fancy dialogue tags', tip: '"Said" and "asked" disappear for the reader; hissed, exclaimed and "said angrily" pull attention to the tag. Let the words and actions carry the feeling.' },
    long: { label: 'Long sentences', tip: 'Over 35 words. Fine now and then for rhythm; several in a row get hard to follow.' },
  };

  const STOP = new Set(('a an the and or but nor so yet for of in on at to from by with as is was were be been being am are it its it\'s i me my mine you your yours he him his she her hers we us our they them their this that these those there then than not no do did does done have has had will would could should can may might must shall what which who whom whose when where why how all any each every some such own same other into onto out up down over under again once here just very too also only one two three said says say asked ask '
    + 'back like well about after before through while because if into off still even much more most many few now never ever always something nothing anything everything someone anyone nobody everyone himself herself themselves myself yourself itself').split(' '));

  const FILTER = /\b(?:felt|feel|feels|feeling|saw|see|sees|seeing|seemed|seem|seems|heard|hear|hears|hearing|noticed|notice|notices|noticing|realized|realised|realize|realise|realizes|wondered|wonder|wonders|watched|watch|watches|watching|smelled|smelt|tasted|knew|decided|thought|looked|could see|could hear|could feel|could smell)\b/gi;
  const WEAK = /\b(?:very|really|just|quite|rather|somewhat|suddenly|actually|basically|literally|totally|completely|absolutely|slightly|simply|truly|definitely|certainly|probably|perhaps|maybe)\b/gi;
  // -ly words that aren't adverbs (or are names).
  const NOT_ADVERB = new Set(('only family reply early likely unlikely ugly holy belly bully jelly lily rally supply apply fly july italy ally sly imply comply multiply rely silly lovely lonely friendly unfriendly lively costly elderly curly chilly daily weekly monthly yearly hourly oily wily bubbly prickly wrinkly smelly jolly burly surly bodily deadly ghostly kindly manly orderly woolly butterfly dragonfly firefly assembly anomaly emily molly kelly billy sally holly ally rely belly jelly bully gully folly melancholy homily lily '
    + 'reply apply supply comply imply multiply ply sly fly dally tally sully wholly scaly hilly frilly gangly ugly worldly heavenly cowardly scholarly motherly fatherly brotherly sisterly neighborly beastly cuddly crumbly wobbly grisly gristly measly portly stately timely untimely leisurely').split(' '));
  const BE = '(?:am|is|are|was|were|be|been|being|get|got|gets|getting)';
  const IRREGULAR = 'born|beaten|bitten|blown|broken|brought|built|bought|caught|chosen|done|drawn|driven|eaten|fallen|felt|forgotten|forgiven|frozen|given|gone|grown|hidden|held|hit|hung|hurt|kept|known|laid|led|left|lent|lost|made|meant|met|paid|put|read|ridden|run|said|seen|sent|set|shaken|shot|shown|shut|sold|spoken|spent|stolen|struck|sung|sunk|swept|sworn|taken|taught|thrown|told|torn|understood|woken|won|worn|written|wound';
  const PASSIVE = new RegExp('\\b' + BE + '(?:\\s+\\w+ly)?\\s+(?:\\w{3,}ed|' + IRREGULAR + ')\\b', 'gi');
  // After a closing quote: a tag that isn't said/asked, or said/asked plus an adverb.
  const TAG_VERBS = 'whispered|shouted|exclaimed|hissed|growled|snapped|retorted|muttered|mumbled|murmured|yelled|screamed|cried|barked|bellowed|snarled|sneered|grunted|groaned|sighed|laughed|chuckled|giggled|smiled|grinned|spat|stammered|stuttered|gasped|breathed|purred|cooed|scoffed|quipped|declared|announced|interjected|replied|responded|questioned|queried|demanded|insisted|pleaded|begged|admitted|confessed|explained|remarked|commented|noted|observed|stated|added|continued|began|offered|suggested|agreed|argued|protested|warned|threatened|ordered|commanded|called|chimed|blurted|ventured|countered';
  const TAGS = new RegExp('["”’]\\s*,?\\s*(?:(?:he|she|they|i|we|you|[A-Z][a-z]+)\\s+)?(?:(?:' + TAG_VERBS + ')\\b(?:\\s+\\w+ly\\b)?|(?:said|asked)\\s+\\w+ly\\b)', 'g');

  // Text the checks should skip: [DESCRIBE …] reminders and formatting marks.
  function masked(t) {
    return t.replace(/\[DESCRIBE[^\]]*\]/g, (m) => ' '.repeat(m.length)).replace(/\*\*|~~|(^|[^\w])_{1,3}|_{1,3}(?=[^\w]|$)|^>< /gm, (m) => ' '.repeat(m.length));
  }

  function find(text, kinds) {
    const t = masked(text);
    const out = [];
    const on = (k) => !kinds || kinds.has(k);
    const add = (re, kind, test) => { re.lastIndex = 0; let m; while ((m = re.exec(t))) { if (!test || test(m)) out.push({ s: m.index, e: m.index + m[0].length, kind }); } };

    if (on('filter')) add(FILTER, 'filter');
    if (on('weak')) add(WEAK, 'weak');
    if (on('adverb')) add(/\b[a-z]{3,}ly\b/g, 'adverb', (m) => !NOT_ADVERB.has(m[0].toLowerCase()) && !(WEAK.lastIndex = 0, WEAK.test(m[0])));
    if (on('passive')) add(PASSIVE, 'passive', (m) => !/\b(?:get|got|gets|getting)\s+(?:up|away|out|in|on|off|back|home)\b/i.test(m[0]) && !/\b(?:need|seed|feed|speed|bleed|breed|weed|reed|deed|greed|steed|bed|red|shed|sled|fled|led|wed|bred|hundred|kindred|naked|wicked|sacred|rugged|ragged|jagged|crooked|beloved|aged|tired|scared|bored|excited|interested|worried|surprised|pleased|married|used|supposed|related|concerned|confused|embarrassed|frightened|annoyed|amazed|ashamed|delighted|determined|disappointed|exhausted)$/i.test(m[0]));
    if (on('tags')) {
      TAGS.lastIndex = 0;
      let m;
      while ((m = TAGS.exec(t))) { const s = m.index + 1; out.push({ s: s + (m[0].slice(1).length - m[0].slice(1).trimStart().length), e: m.index + m[0].length, kind: 'tags' }); }
    }
    if (on('long')) {
      const re = /[^.!?\n]+[.!?]*["”’)]*/g;
      let m;
      while ((m = re.exec(t))) {
        const n = (m[0].match(/[\w’']+/g) || []).length;
        if (n > 35) { const lead = m[0].length - m[0].trimStart().length; out.push({ s: m.index + lead, e: m.index + m[0].trimEnd().length, kind: 'long', n }); }
      }
    }
    if (on('repeat')) {
      // The same word (4+ letters, not a common little word) again within 25 words.
      const re = /[A-Za-z][A-Za-z’']{3,}/g;
      const last = new Map();
      let m, i = 0;
      while ((m = re.exec(t))) {
        const w = m[0].toLowerCase().replace(/[’']s$/, '');
        i++;
        if (STOP.has(w)) continue;
        const p = last.get(w);
        if (p && i - p.i <= 25) {
          if (!p.marked) { out.push({ s: p.s, e: p.e, kind: 'repeat' }); p.marked = true; }
          out.push({ s: m.index, e: m.index + m[0].length, kind: 'repeat' });
          last.set(w, { i, s: m.index, e: m.index + m[0].length, marked: true });
        } else last.set(w, { i, s: m.index, e: m.index + m[0].length });
      }
    }
    return out.sort((a, b) => a.s - b.s || b.e - a.e);
  }

  // Most used words in a chapter (leaving out the little ones), for the "Overused words" list.
  function topWords(text, n) {
    const counts = new Map();
    for (const m of masked(text).matchAll(/[A-Za-z][A-Za-z’']{2,}/g)) {
      const w = m[0].toLowerCase().replace(/[’']s$/, '');
      if (STOP.has(w) || w.length < 4) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
    return [...counts].filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]).slice(0, n || 12);
  }

  self.Revise = { KINDS, find, topWords };
})();
