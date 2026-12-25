// Talk to type: dictation for the writing page.
// Listens with the browser's speech recognition (Chrome, Edge) or, in the Android app, Android's own
// recognizer (AndroidApp.startDictation; results come back through window.__fsDictation).
// Also turns spoken punctuation into marks, recognises a few spoken commands, and fixes the spelling
// of vault names ("terra maxia" -> "Terra Max'ia").
// Exposes a global `FableVoice`.
(function () {
  'use strict';
  const Rec = self.SpeechRecognition || self.webkitSpeechRecognition;
  const android = () => !!(self.AndroidApp && AndroidApp.startDictation);
  const supported = () => android() || (!!Rec && !self.WriterDesktop); // the desktop app has no speech service

  // ---- Listening ----
  // handlers: { partial(text), final(text), state('on'|'off'), error(message) }
  let rec = null, on = false, h = null;
  function start(lang, handlers) {
    stop(true);
    h = handlers || {};
    on = true;
    if (android()) {
      self.__fsDictation = (type, text) => {
        if (!h) return;
        if (type === 'partial') h.partial && h.partial(text);
        else if (type === 'final') h.final && h.final(text);
        else if (type === 'start') h.state && h.state('on');
        else if (type === 'end') { on = false; h.state && h.state('off'); }
        else if (type === 'error') { on = false; h.error && h.error(text === 'permission' ? 'The microphone isn\'t allowed. Allow it for Fablesmith in your phone\'s settings.' : text === 'unavailable' ? 'This phone has no speech recognition set up.' : 'Listening stopped (' + text + ').'); h.state && h.state('off'); }
      };
      AndroidApp.startDictation(lang || '');
      return;
    }
    if (!Rec) { on = false; h.error && h.error('Talk to type needs Chrome or Edge on a computer.'); return; }
    const begin = () => {
      rec = new Rec();
      rec.lang = lang || navigator.language || 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onstart = () => h && h.state && h.state('on');
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) h && h.final && h.final(r[0].transcript);
          else interim += r[0].transcript;
        }
        h && h.partial && h.partial(interim);
      };
      rec.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        on = false;
        const msg = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'The microphone isn\'t allowed. Click the lock or camera sign in the address bar and allow it.'
          : e.error === 'network' ? 'Talk to type needs the internet (the browser sends your voice to its speech service).'
            : e.error === 'audio-capture' ? 'No microphone was found.' : 'Listening stopped (' + e.error + ').';
        h && h.error && h.error(msg);
      };
      // The browser stops by itself after a pause; keep going until the writer says stop.
      rec.onend = () => { if (on) { try { begin(); } catch (x) { on = false; h && h.state && h.state('off'); } } else h && h.state && h.state('off'); };
      rec.start();
    };
    try { begin(); } catch (e) { on = false; h.error && h.error('Couldn\'t start listening.'); }
  }
  function stop(quiet) {
    const was = on;
    on = false;
    if (android()) { if (was) AndroidApp.stopDictation(); }
    else if (rec) { try { rec.onend = null; rec.abort(); } catch (e) { /* already stopped */ } rec = null; }
    if (was && !quiet && h && h.state) h.state('off');
  }
  const listening = () => on;

  // ---- Words to text ----
  const PUNCT = [
    [/\s*\b(?:new paragraph|next paragraph)\b[\s,.]*/gi, '\n'],
    [/\s*\bnew line\b[\s,.]*/gi, '\n'],
    [/\s*\b(?:full stop|period)\b/gi, '.'],
    [/\s*\bcomma\b/gi, ','],
    [/\s*\bquestion mark\b/gi, '?'],
    [/\s*\bexclamation (?:point|mark)\b/gi, '!'],
    [/\s*\bsemicolon\b/gi, ';'],
    [/\s*\bcolon\b/gi, ':'],
    [/\s*\b(?:ellipsis|dot dot dot)\b/gi, '…'],
    [/\s*\b(?:em dash|dash)\b\s*/gi, ' — '],
    [/\s*\b(?:close quote|end quote|unquote)\b/gi, '”'],
    [/\b(?:open quote|begin quote|quote)\s*/gi, '“'],
  ];
  // Spoken commands (the whole phrase): returns the command name or ''.
  const COMMANDS = [
    ['stop', /^(?:stop (?:listening|dictation|dictating)|stop talk to type)$/],
    ['undo', /^(?:scratch that|undo that|delete that)$/],
    ['scene', /^(?:new scene|next scene)$/],
    ['chapter', /^(?:new chapter|next chapter)$/],
    ['read', /^(?:read (?:it|that) back|read back)$/],
  ];
  function command(text) {
    const t = String(text || '').toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();
    for (const [name, re] of COMMANDS) if (re.test(t)) return name;
    return '';
  }

  // Vault names: [{ title, aliases }] -> a fixer that puts the writer's spelling back.
  const key = (s) => String(s).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  function nameFixer(entries) {
    const map = new Map();
    let longest = 1;
    for (const e of entries || []) for (const n of [e.title].concat(e.aliases || [])) {
      const k = key(n || '');
      if (k.length < 3) continue;
      if (!map.has(k)) map.set(k, n);
      longest = Math.max(longest, String(n).split(/\s+/).length + 1);
    }
    return (text) => {
      if (!map.size) return text;
      const words = String(text).split(/(\s+)/); // keep the spaces
      const toks = []; // indexes of word tokens
      for (let i = 0; i < words.length; i++) if (words[i] && !/^\s+$/.test(words[i])) toks.push(i);
      for (let a = 0; a < toks.length; a++) {
        for (let n = Math.min(longest, toks.length - a); n >= 1; n--) {
          const span = toks.slice(a, a + n).map((i) => words[i]).join(' ');
          const m = /^(.*?)([.,!?;:…”"]*)$/.exec(span);
          let core = m[1], tail = m[2], poss = '';
          if (/['’]s$/i.test(core)) { poss = '’s'; core = core.slice(0, -2); }
          const k = key(core);
          if (!k) continue;
          let hit = map.get(k);
          if (!hit && /s$/i.test(core) && map.has(k.slice(0, -1))) { hit = map.get(k.slice(0, -1)); poss = '’s'; core = core.slice(0, -1); } // "maxias" -> "Max'ia's"
          // One word is only changed when its spelling differs ("maxia" -> "Max'ia"), not just its capitals,
          // so a name like "Gate" doesn't capitalise every gate.
          if (hit && (n > 1 || hit.toLowerCase() !== core.toLowerCase())) {
            words[toks[a]] = hit + poss + tail;
            for (let j = 1; j < n; j++) { words[toks[a + j]] = ''; words[toks[a + j] - 1] = ''; }
            a += n - 1;
            break;
          }
        }
      }
      return words.join('');
    };
  }

  // Spoken words -> text ready to insert after `before` (the text in front of the cursor).
  function shape(text, before, fix) {
    let t = String(text || '').trim();
    if (!t) return '';
    for (const [re, mark] of PUNCT) t = t.replace(re, mark);
    if (fix) t = fix(t);
    t = t.replace(/ *\n */g, '\n')
      .replace(/([.,!?;:…])(?=[^\s.,!?;:…”"’)\n])/g, '$1 ')     // a space after punctuation
      .replace(/“\s+/g, '“').replace(/\s+”/g, '”')
      .replace(/([.!?…]["”]?\s+|\n)([“"]?)([a-z])/g, (m, a, q, c) => a + q + c.toUpperCase()); // capital after a sentence ends
    const prev = String(before || '');
    const startsSentence = !prev.trim() || /[.!?…]["”’]?\s*$/.test(prev) || /\n\s*$/.test(prev);
    if (startsSentence) t = t.replace(/^([“"]?)([a-z])/, (m, q, c) => q + c.toUpperCase());
    const needsSpace = prev && !/[\s“"(—-]$/.test(prev) && !/^[.,!?;:…”\n]/.test(t);
    return (needsSpace ? ' ' : '') + t;
  }

  self.FableVoice = { supported, start, stop, listening, shape, command, nameFixer };
})();
