/* Shared helpers for the automatic checks.
   - serve(): serves the site's files on a free local port, like the real host does.
   - openSite(): a test browser page where /api/ answers "not available" and outside
     addresses (fonts) are skipped, so checks run the same with or without internet.
   - watch(page): collects page errors and missing site files while a check runs. */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');  // the app's own files
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary'
};

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, () => resolve({ srv, base: 'http://localhost:' + srv.address().port + '/', close: () => new Promise((r) => srv.close(r)) }));
  });
}

let chromium;
function browser() {
  // BROWSER=webkit runs the checks in the iPhone's engine (npx playwright install webkit).
  if (!chromium) chromium = require('playwright')[process.env.BROWSER || 'chromium'];
  return chromium.launch();
}

// A fresh browser window (its own saved data) for the site at `base`
async function openSite(b, base, opts = {}) {
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1280, height: 800 }, acceptDownloads: true });
  await ctx.route((url) => !url.href.startsWith(base), (r) => r.abort());
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"error":"not available in tests"}' }));
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  page.on('dialog', (d) => (opts.onDialog ? opts.onDialog(d) : d.accept()));
  return { ctx, page };
}

// Collects problems on a page: uncaught errors and site files that failed to load
function watch(page, base) {
  const problems = [];
  page.on('pageerror', (e) => problems.push('error: ' + e.message));
  page.on('response', (r) => {
    const u = r.url();
    if (u.startsWith(base) && !u.includes('/api/') && r.status() >= 400) problems.push('missing file: ' + u.slice(base.length) + ' (' + r.status() + ')');
  });
  return problems;
}


// Wait until an async check in the page comes back true (page.waitForFunction doesn't wait for promises).
async function until(page, fn, arg, ms = 8000) {
  const end = Date.now() + ms;
  while (!(await page.evaluate(fn, arg))) { if (Date.now() > end) throw new Error('never came true: ' + fn); await page.waitForTimeout(80); }
}

module.exports = { until, ROOT, serve, browser, openSite, watch };
