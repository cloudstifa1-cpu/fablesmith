// Screenplays: stored as Fountain (the open plain-text screenplay format), edited as elements.
//   scene       INT. KITCHEN - NIGHT
//   action      What we see.
//   character   MARA (V.O.)
//   paren       (quietly)
//   dialogue    What she says.
//   transition  CUT TO:
//   centered    > THE END <
// Also reads and writes Final Draft (.fdx). Exposes a global `Script`.
(function () {
  'use strict';

  const TYPES = ['scene', 'shot', 'action', 'character', 'paren', 'dialogue', 'transition', 'centered'];
  const LABEL = { scene: 'Scene heading', shot: 'Shot (camera angle)', action: 'Action', character: 'Character', paren: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition', centered: 'Centered' };
  // Camera angles and shots, written in capitals on their own line ("CLOSE ON MARA").
  const SHOTS = [
    ['Close', [['CLOSE ON ', 'Close on someone or something'], ['CLOSE UP - ', 'Close-up'], ['EXTREME CLOSE UP - ', 'Extreme close-up: eyes, a hand, a detail'], ['INSERT - ', 'A detail: a note, a phone screen, a key']]],
    ['Wide', [['WIDE SHOT', 'The whole space'], ['ESTABLISHING SHOT', 'Where we are, before the scene starts'], ['AERIAL SHOT', 'From above: drone or helicopter'], ['FULL SHOT', 'Someone head to toe']]],
    ['People', [['MEDIUM SHOT', 'Waist up'], ['TWO SHOT', 'Two people in frame'], ['OVER THE SHOULDER - ', 'Past one person to another'], ['POV - ', 'What a character sees'], ['REVERSE ANGLE', 'The other side of the conversation']]],
    ['Angle', [['ANGLE ON ', 'A new angle on someone or something'], ['LOW ANGLE', 'Looking up: power, size'], ['HIGH ANGLE', 'Looking down: smallness, danger'], ['DUTCH ANGLE', 'Tilted: unease']]],
    ['Movement', [['TRACKING SHOT', 'Moving alongside'], ['PUSH IN', 'Moving closer'], ['PULL BACK', 'Moving away, revealing more'], ['PAN TO ', 'Turning to something'], ['HANDHELD', 'Shaky, in the moment']]],
    ['Back and time', [['BACK TO SCENE', 'After a close-up or insert'], ['MOMENTS LATER', 'A little time has passed'], ['CONTINUOUS', 'No time has passed'], ['SERIES OF SHOTS', 'Quick moments in a row'], ['MONTAGE', 'Time passing in pieces']]],
  ];
  const SHOT_RE = /^(?:CLOSE ON|CLOSE UP|CLOSEUP|EXTREME CLOSE|ECU\b|INSERT\b|WIDE SHOT|WIDE ON|ESTABLISHING|AERIAL|FULL SHOT|MEDIUM SHOT|MED\. SHOT|TWO SHOT|OVER THE SHOULDER|OTS\b|POV\b|.+'S POV|REVERSE ANGLE|ANGLE ON|LOW ANGLE|HIGH ANGLE|DUTCH ANGLE|TRACKING|PUSH IN|PULL BACK|PAN TO|HANDHELD|BACK TO SCENE|MOMENTS LATER|CONTINUOUS|SERIES OF SHOTS|MONTAGE|ON [A-Z])/;
  const SCENE_RE = /^(?:INT|EXT|EST|INT\.?\/EXT|I\/E)(?:[.\s])/i;
  const UPPER = new Set(['scene', 'shot', 'character', 'transition']);
  const isCaps = (t) => /[A-Z]/.test(t) && t === t.toUpperCase();

  // A scene number is written the Fountain way at the end of the heading: INT. KITCHEN - NIGHT #12A#
  const NUM_RE = /\s*#([0-9A-Za-z][0-9A-Za-z.-]{0,9})#\s*$/;
  function sceneEl(text, at) {
    const m = text.match(NUM_RE);
    return m ? { t: 'scene', text: text.slice(0, m.index).trim(), at, num: m[1].toUpperCase() } : { t: 'scene', text, at };
  }
  // ---- Fountain text → elements [{ t, text, at }] (at = where the element starts in the text) ----
  function parse(src) {
    const text = String(src || '').replace(/\r\n?/g, '\n');
    const lines = text.split('\n');
    const out = [];
    let i = 0, pos = 0;
    const offs = []; { let p = 0; for (const l of lines) { offs.push(p); p += l.length + 1; } }
    // Skip a title page ("Title: …" lines at the very top).
    if (/^(title|credit|author|authors|source|draft date|contact|notes|copyright)\s*:/i.test(lines[0] || '')) {
      while (i < lines.length && lines[i].trim()) i++;
    }
    while (i < lines.length) {
      if (!lines[i].trim()) { i++; continue; }
      // A paragraph: lines up to the next blank line.
      const start = i;
      while (i < lines.length && lines[i].trim()) i++;
      const para = lines.slice(start, i);
      const first = para[0].trim();
      const at = offs[start] + (para[0].length - para[0].trimStart().length);
      if (/^\.[^.]/.test(first)) { out.push(sceneEl(first.slice(1).trim(), at)); para.slice(1).forEach((l, k) => out.push({ t: 'action', text: l.trim(), at: offs[start + k + 1] })); continue; }
      if (SCENE_RE.test(first) && para.length === 1) { out.push(sceneEl(first, at)); continue; }
      if (para.length === 1 && isCaps(first) && SHOT_RE.test(first) && !/TO:$/.test(first)) { out.push({ t: 'shot', text: first, at }); continue; }
      if (/^>.*<$/.test(first)) { out.push({ t: 'centered', text: first.slice(1, -1).trim(), at }); continue; }
      if (/^>/.test(first) || (para.length === 1 && isCaps(first) && /TO:$/.test(first))) { out.push({ t: 'transition', text: first.replace(/^>\s*/, ''), at }); continue; }
      if (/^!/.test(first)) { para.forEach((l, k) => out.push({ t: 'action', text: (k ? l : l.replace(/^!/, '')).trim(), at: offs[start + k] })); continue; }
      const forcedChar = /^@/.test(first);
      if (para.length > 1 && (forcedChar || (isCaps(first.replace(/\(.*?\)/g, '')) && !/^[^A-Za-z]*$/.test(first)))) {
        out.push({ t: 'character', text: first.replace(/^@/, '').trim(), at });
        for (let k = 1; k < para.length; k++) {
          const l = para[k].trim();
          out.push({ t: /^\(.*\)$/.test(l) ? 'paren' : 'dialogue', text: l, at: offs[start + k] + (para[k].length - para[k].trimStart().length) });
        }
        continue;
      }
      para.forEach((l, k) => out.push({ t: 'action', text: l.trim(), at: offs[start + k] }));
    }
    return out;
  }

  // ---- Elements → Fountain text ----
  function serialize(els) {
    let out = '';
    let prev = null;
    for (const e of els) {
      let t = String(e.text || '').replace(/\n/g, ' ');
      if (UPPER.has(e.t)) t = t.toUpperCase();
      let line;
      switch (e.t) {
        case 'scene': line = (SCENE_RE.test(t) ? t : '.' + t) + (e.num ? ' #' + String(e.num).toUpperCase() + '#' : ''); break;
        case 'shot': line = t; break; // a capitals line on its own reads as a shot
        case 'character': line = isCaps(t) ? t : '@' + t; break;
        case 'paren': line = /^\(.*\)$/.test(t) ? t : '(' + t.replace(/^\(|\)$/g, '') + ')'; break;
        case 'transition': line = /TO:$/.test(t) ? t : '> ' + t; break;
        case 'centered': line = '> ' + t + ' <'; break;
        case 'dialogue': line = t; break;
        default: line = SCENE_RE.test(t) || /^[.@>!]/.test(t) ? '!' + t : t; // only when it would read as something else
      }
      const inDialogue = (e.t === 'paren' || e.t === 'dialogue') && prev && (prev.t === 'character' || prev.t === 'paren' || prev.t === 'dialogue');
      out += (out ? (inDialogue ? '\n' : '\n\n') : '') + line;
      prev = e;
    }
    return out + (out ? '\n' : '');
  }

  // What comes next after pressing Enter (Final Draft's habits).
  const NEXT = { scene: 'action', shot: 'action', action: 'action', character: 'dialogue', paren: 'dialogue', dialogue: 'action', transition: 'scene', centered: 'action' };
  // Tab cycles through these.
  const CYCLE = ['action', 'character', 'transition', 'scene', 'shot'];

  // Who speaks and where scenes happen, for the vault.
  function characters(els) {
    const n = new Map();
    for (const e of els) if (e.t === 'character') { const k = e.text.toUpperCase().replace(/\(.*?\)/g, '').replace(/\^$/, '').trim(); if (k) n.set(k, (n.get(k) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1]);
  }
  function locations(els) {
    const n = new Map();
    for (const e of els) if (e.t === 'scene') {
      const k = e.text.toUpperCase().replace(SCENE_RE, '').replace(/^[.\s]+/, '').split(/\s+[-–—]\s+/)[0].trim();
      if (k) n.set(k, (n.get(k) || 0) + 1);
    }
    return [...n].sort((a, b) => b[1] - a[1]);
  }
  // A rough page count: about 55 lines a page in standard format.
  function estimatePages(els) {
    const W = { scene: 57, shot: 57, action: 57, character: 38, paren: 25, dialogue: 33, transition: 57, centered: 57 };
    let lines = 0;
    for (const e of els) {
      if (e.t !== 'paren' && e.t !== 'dialogue') lines++; // the blank line before
      lines += Math.max(1, Math.ceil((e.text || '').length / W[e.t]));
    }
    return Math.max(1, Math.round(lines / 55 * 10) / 10);
  }

  // ---- Final Draft (.fdx) ----
  const FDX_TYPE = { scene: 'Scene Heading', shot: 'Shot', action: 'Action', character: 'Character', paren: 'Parenthetical', dialogue: 'Dialogue', transition: 'Transition', centered: 'Action' };
  const xesc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function toFdx(title, author, els, contact) {
    const p = (type, text, extra) => '<Paragraph Type="' + type + '"' + (extra || '') + '><Text>' + xesc(text) + '</Text></Paragraph>\n';
    let body = '';
    for (const e of els) {
      let t = e.text || '';
      if (UPPER.has(e.t)) t = t.toUpperCase();
      if (e.t === 'paren' && !/^\(.*\)$/.test(t)) t = '(' + t + ')';
      body += p(FDX_TYPE[e.t], t, e.t === 'centered' ? ' Alignment="Center"' : e.t === 'scene' && e.num ? ' Number="' + xesc(e.num) + '"' : '');
    }
    const tp = p('Action', title.toUpperCase(), ' Alignment="Center"') + p('Action', '', ' Alignment="Center"') + p('Action', 'Written by', ' Alignment="Center"') + p('Action', author || '', ' Alignment="Center"') +
      (contact ? contact.split('\n').map((l) => p('Action', l)).join('') : '');
    return '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<FinalDraft DocumentType="Script" Template="No" Version="5">\n<Content>\n' + body + '</Content>\n<TitlePage>\n<Content>\n' + tp + '</Content>\n</TitlePage>\n</FinalDraft>\n';
  }
  function fromFdx(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const content = doc.querySelector('FinalDraft > Content') || doc.querySelector('Content');
    if (!content) throw new Error('That Final Draft file could not be read.');
    const MAP = { 'scene heading': 'scene', action: 'action', character: 'character', parenthetical: 'paren', dialogue: 'dialogue', transition: 'transition', shot: 'shot', general: 'action' };
    const els = [];
    for (const p of content.querySelectorAll(':scope > Paragraph')) {
      const type = MAP[(p.getAttribute('Type') || '').toLowerCase()] || 'action';
      const text = [...p.querySelectorAll('Text')].map((t) => t.textContent).join('').trim();
      if (!text) continue;
      const el = { t: p.getAttribute('Alignment') === 'Center' && type === 'action' ? 'centered' : type, text };
      if (type === 'scene' && p.getAttribute('Number')) el.num = p.getAttribute('Number').trim().toUpperCase().slice(0, 10);
      els.push(el);
    }
    let title = '';
    const tp = doc.querySelector('TitlePage Content Paragraph Text');
    if (tp) title = tp.textContent.trim();
    return { title, els };
  }

  self.Script = { TYPES, LABEL, NEXT, CYCLE, UPPER, SCENE_RE, SHOTS, SHOT_RE, parse, serialize, characters, locations, estimatePages, toFdx, fromFdx };
})();
