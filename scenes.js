// Scenes: a chapter is split into scenes by its scene breaks (* * *, ---, or a lone #).
// Each scene can have a card: title, summary, where it stands, point-of-view character, labels
// and a color. Cards are kept on the chapter (chapter.scenes) in scene order. Each card also
// keeps the scene's first words (head), so cards stay with the right scene when a break is
// added or removed.
// Exposes a global `Scenes`.
(function () {
  'use strict';
  const BREAK_RE = /^\s*(\*\s*\*\s*\*|-{3,}|#)\s*$/;
  const FIELDS = ['title', 'summary', 'status', 'pov', 'labels', 'color', 'head'];

  // [{ s, e }] text ranges of each scene (break lines left out). A chapter always has one scene.
  function split(body) {
    body = String(body || '');
    const out = [];
    let start = 0, at = 0;
    for (const line of body.split('\n')) {
      if (BREAK_RE.test(line)) { out.push({ s: start, e: Math.max(start, at - 1) }); start = at + line.length + 1; }
      at += line.length + 1;
    }
    out.push({ s: Math.min(start, body.length), e: body.length });
    return out;
  }

  // First words of a scene, without marks or extra spaces (used to recognise it later).
  function head(text) {
    return String(text || '').replace(/\*\*|~~|_|^#+ |^>< |^> /gm, '').replace(/\s+/g, ' ').trim().slice(0, 60);
  }
  const words = (t) => { const m = String(t || '').replace(/\*\*|~~|\{[+-]{2}|[+-]{2}\}/g, ' ').match(/[A-Za-z0-9À-ɏЀ-ӿ'’-]+/g); return m ? m.length : 0; };

  const blank = () => ({ title: '', summary: '', status: '', pov: '', labels: '', color: '', head: '' });
  function clean(c) {
    const o = blank();
    if (c) for (const k of FIELDS) if (c[k] != null) o[k] = String(c[k]).slice(0, k === 'summary' ? 2000 : 200);
    return o;
  }
  const hasInfo = (c) => !!(c && (c.title || c.summary || c.status || c.pov || c.labels || c.color));

  // The cards for the chapter's scenes as they are now: same count as split(body).
  function align(cards, body) {
    const parts = split(body);
    const heads = parts.map((p) => head(String(body || '').slice(p.s, p.e)));
    cards = (cards || []).map(clean);
    let out;
    if (cards.length === parts.length) out = cards.map((c) => Object.assign({}, c));
    else {
      out = parts.map(() => null);
      const used = new Set();
      const near = (a, b) => a && b && (a === b || (a.length >= 20 && b.startsWith(a.slice(0, 20))) || (b.length >= 20 && a.startsWith(b.slice(0, 20))));
      // 1. Same first words.
      heads.forEach((hd, i) => {
        const j = cards.findIndex((c, k) => !used.has(k) && near(c.head, hd));
        if (j >= 0) { used.add(j); out[i] = Object.assign({}, cards[j]); }
      });
      // 2. New scenes get an empty card; cards whose scene is gone are dropped.
      for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = blank();
    }
    out.forEach((c, i) => { c.head = heads[i]; });
    return out;
  }

  // Everything about the scenes of one chapter, ready to show.
  function list(chapter) {
    const body = String((chapter && chapter.body) || '');
    const parts = split(body);
    const cards = align(chapter && chapter.scenes, body);
    return parts.map((p, i) => {
      const text = body.slice(p.s, p.e);
      return Object.assign({ index: i, s: p.s, e: p.e, words: words(text), name: cards[i].title || head(text).slice(0, 48) || 'Empty scene' }, cards[i]);
    });
  }

  self.Scenes = { split, head, align, list, clean, hasInfo, BREAK: '* * *' };
})();
