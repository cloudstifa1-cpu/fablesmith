// AI help with the writer's own AI account (Anthropic or OpenRouter). The key is kept only in
// this browser (localStorage), never synced, never in backups, never sent anywhere but the AI
// company. Nothing here is required: the app is complete without it.
// On the website, members without a key get the site's free AI (window.FABLE_FREE_AI, set by site.js).
// Exposes a global `FableAI`.
(function () {
  'use strict';
  const KEY = 'fablesmith-ai';
  const MODELS = {
    anthropic: { fast: 'claude-haiku-5-5', best: 'claude-sonnet-5-5', top: 'claude-opus-5-5' },
    openrouter: { fast: 'anthropic/claude-haiku-5.5', best: 'anthropic/claude-sonnet-5.5', top: 'anthropic/claude-opus-5.5' },
  };
  const LEVELS = { fast: 'Fast and cheap', best: 'Best writing (recommended)', top: 'Top quality, costs most' };

  const cfg = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = (c) => { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* private window */ } };
  const ownKey = () => { const c = cfg(); return !!(c.key && MODELS[c.provider]); };
  const free = () => !ownKey() && typeof self.FABLE_FREE_AI === 'function';
  const connected = () => ownKey() || free();
  function setKey(provider, key) { const c = cfg(); c.provider = provider; c.key = String(key || '').trim(); save(c); }
  function setLevel(level) { const c = cfg(); if (LEVELS[level]) c.level = level; save(c); }
  const level = () => (LEVELS[cfg().level] ? cfg().level : 'best');
  function forget() { const c = cfg(); delete c.key; delete c.provider; save(c); }
  const providerName = () => (free() ? 'the website\'s free AI' : cfg().provider === 'openrouter' ? 'OpenRouter' : 'Anthropic (Claude)');

  // Send one request. messages: [{ role: 'user'|'assistant', content }]. Returns the reply text.
  async function ask({ system, prompt, messages, max = 1500, lvl }) {
    const c = cfg();
    if (free()) {
      const text = String(await self.FABLE_FREE_AI({ system: system || '', messages: messages || [{ role: 'user', content: prompt }], max }) || '').trim();
      if (!text) throw new Error('The AI sent back an empty answer. Try again.');
      return text;
    }
    if (!c.key || !MODELS[c.provider]) throw new Error('AI help isn\'t connected yet. Open AI settings to connect your own AI account.');
    const model = MODELS[c.provider][lvl || level()];
    const msgs = messages || [{ role: 'user', content: prompt }];
    let r;
    try {
      if (c.provider === 'openrouter') {
        r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key, 'X-Title': 'FableSmith' },
          body: JSON.stringify({ model, max_tokens: max, messages: [{ role: 'system', content: system || '' }].concat(msgs) }),
        });
      } else {
        r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model, max_tokens: max, system: system || '', messages: msgs }),
        });
      }
    } catch (e) {
      throw new Error('Couldn\'t reach the AI. Check the internet connection and try again.');
    }
    let j = null;
    try { j = await r.json(); } catch (e) { /* not JSON */ }
    if (!r.ok) {
      const why = (j && j.error && (j.error.message || j.error)) || '';
      if (r.status === 401 || r.status === 403) throw new Error('Your AI key was refused. Open AI settings and connect again.');
      if (r.status === 402 || /credit|balance|billing/i.test(why)) throw new Error('Your AI account is out of credit. Add credit on its website, then try again.');
      if (r.status === 429 || r.status === 529) throw new Error('The AI is busy right now. Wait a minute and try again.');
      throw new Error('The AI said no: ' + String(why || r.status).slice(0, 200));
    }
    const text = c.provider === 'openrouter'
      ? (j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || ''
      : ((j && j.content) || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!text.trim()) throw new Error('The AI sent back an empty answer. Try again.');
    return text.trim();
  }

  // The first JSON value in a reply (the AI is asked for JSON; this forgives extra words around it).
  function json(text) {
    const s = String(text || '').replace(/```(?:json)?/g, '');
    const at = s.search(/[[{]/);
    if (at < 0) return null;
    const end = s.lastIndexOf(s[at] === '[' ? ']' : '}');
    try { return JSON.parse(s.slice(at, end + 1)); } catch (e) { return null; }
  }

  // OpenRouter sign-in: no key to copy. The page goes to OpenRouter and comes back with a code.
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  async function connectOpenRouter() {
    const v = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const hsh = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
    sessionStorage.setItem('fs-or-verifier', v);
    sessionStorage.setItem('fs-or-return', location.hash || '#/');
    const back = location.origin + location.pathname + '?openrouter=1';
    location.href = 'https://openrouter.ai/auth?callback_url=' + encodeURIComponent(back) + '&code_challenge=' + b64url(hsh) + '&code_challenge_method=S256';
  }
  // Called once when the app starts. Returns true if a sign-in just finished.
  async function finishOpenRouter() {
    const q = new URLSearchParams(location.search);
    const code = q.get('code');
    if (!q.has('openrouter') || !code) return false;
    const v = sessionStorage.getItem('fs-or-verifier');
    const ret = sessionStorage.getItem('fs-or-return') || '#/';
    history.replaceState(null, '', location.pathname + ret);
    if (!v) return false;
    sessionStorage.removeItem('fs-or-verifier');
    const r = await fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, code_verifier: v, code_challenge_method: 'S256' }) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !j.key) throw new Error('OpenRouter sign-in didn\'t finish. Try again from AI settings.');
    setKey('openrouter', j.key);
    return true;
  }

  self.FableAI = { connected, ownKey, free, ask, json, setKey, setLevel, level, forget, providerName, connectOpenRouter, finishOpenRouter, LEVELS, cfg };
})();
