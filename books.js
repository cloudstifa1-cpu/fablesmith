// Ebooks and documents in and out of Writer, all on the device.
//   Books.epub(book, chapters, author) -> Uint8Array   (ePub 3, readable by ePub 2 readers too)
//   Books.read(name, bytes) -> Promise<{ title, chapters: [{ title, body }] }>
//       opens .docx, .epub, .txt and .md files and turns them into Writer chapters.
// Exposes a global `Books`.
(function () {
  'use strict';

  const xesc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

  // ---------- ePub out ----------
  function inline(text) {
    return Fmt.runs(text).map((r) => {
      let t = xesc(r.t);
      if (/\[DESCRIBE/.test(r.t)) t = '<span class="todo">' + t + '</span>';
      return r.b ? '<b>' + t + '</b>' : r.i ? '<i>' + t + '</i>' : t;
    }).join('');
  }

  function chapterXhtml(title, body, lang) {
    let html = '', first = true;
    for (const b of Fmt.parse(body)) {
      if (b.kind === 'h1') html += '<h2>' + inline(b.text) + '</h2>\n';
      else if (b.kind === 'h2') html += '<h3>' + inline(b.text) + '</h3>\n';
      else if (b.kind === 'quote') html += '<blockquote><p>' + inline(b.text) + '</p></blockquote>\n';
      else if (b.kind === 'break') html += '<p class="break">* * *</p>\n';
      else if (b.kind === 'item') html += '<p class="li lv' + b.level + '"><span class="mk">' + xesc(b.mark) + '</span> ' + inline(b.text) + '</p>\n';
      else html += '<p' + (first ? ' class="first"' : '') + '>' + inline(b.text) + '</p>\n';
      first = b.kind !== 'p' && b.kind !== 'item' && b.kind !== 'quote';
    }
    return '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' + lang + '" lang="' + lang + '">\n' +
      '<head><meta charset="utf-8"/><title>' + xesc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n' +
      '<body><section epub:type="chapter"><h1>' + xesc(title) + '</h1>\n' + html + '</section></body></html>\n';
  }

  const CSS = 'body { font-family: serif; line-height: 1.5; margin: 0 5%; }\n' +
    'h1 { text-align: center; font-size: 1.4em; margin: 3em 0 1.5em; page-break-before: always; }\n' +
    'h2 { font-size: 1.15em; margin: 1.5em 0 .5em; } h3 { font-size: 1em; font-style: italic; margin: 1.2em 0 .4em; }\n' +
    'p { margin: 0; text-indent: 1.5em; text-align: justify; } p.first, p.li, p.break { text-indent: 0; }\n' +
    'p.break { text-align: center; margin: 1em 0; } p.li { margin-left: 1.5em; } p.lv1 { margin-left: 3em; } p.lv2 { margin-left: 4.5em; }\n' +
    'blockquote { margin: 1em 2em; font-style: italic; } blockquote p { text-indent: 0; }\n' +
    '.todo { color: #8a6514; } .title { text-align: center; margin-top: 30%; } .title h1 { page-break-before: auto; font-size: 2em; } .title p { text-align: center; text-indent: 0; }\n';

  function epub(book, chapters, author) {
    const lang = 'en', id = 'urn:uuid:' + String(book.id).replace(/[^a-z0-9-]/gi, '');
    const title = book.title || 'Untitled book';
    const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const files = [];
    files.push(['mimetype', 'application/epub+zip']);
    files.push(['META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n']);
    files.push(['OEBPS/style.css', CSS]);
    files.push(['OEBPS/title.xhtml', '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>' + xesc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body><div class="title"><h1>' + xesc(title) + '</h1>' + (author ? '<p>' + xesc(author) + '</p>' : '') + '</div></body></html>\n']);
    const names = chapters.map((c, i) => c.title || 'Chapter ' + (i + 1));
    chapters.forEach((c, i) => files.push(['OEBPS/ch' + (i + 1) + '.xhtml', chapterXhtml(names[i], c.body, lang)]));
    const navLis = names.map((n, i) => '<li><a href="ch' + (i + 1) + '.xhtml">' + xesc(n) + '</a></li>').join('');
    files.push(['OEBPS/nav.xhtml', '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + navLis + '</ol></nav></body></html>\n']);
    const navPoints = names.map((n, i) => '<navPoint id="np' + (i + 1) + '" playOrder="' + (i + 1) + '"><navLabel><text>' + xesc(n) + '</text></navLabel><content src="ch' + (i + 1) + '.xhtml"/></navPoint>').join('');
    files.push(['OEBPS/toc.ncx', '<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="' + id + '"/></head><docTitle><text>' + xesc(title) + '</text></docTitle><navMap>' + navPoints + '</navMap></ncx>\n']);
    const items = chapters.map((c, i) => '<item id="ch' + (i + 1) + '" href="ch' + (i + 1) + '.xhtml" media-type="application/xhtml+xml"/>').join('');
    const spine = chapters.map((c, i) => '<itemref idref="ch' + (i + 1) + '"/>').join('');
    files.push(['OEBPS/content.opf', '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">' + id + '</dc:identifier><dc:title>' + xesc(title) + '</dc:title><dc:language>' + lang + '</dc:language>' +
      (author ? '<dc:creator>' + xesc(author) + '</dc:creator>' : '') + '<meta property="dcterms:modified">' + modified + '</meta></metadata>' +
      '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/><item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>' + items + '</manifest>' +
      '<spine toc="ncx"><itemref idref="title"/>' + spine + '</spine></package>\n']);
    return Docx.zip(files);
  }

  // ---------- Reading zip files (docx and epub are zip files) ----------
  async function unzip(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This file is damaged or is not a ' + 'document Writer can open.');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const entries = new Map();
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nlen));
      entries.set(name, { method, csize, local });
      p += 46 + nlen + xlen + clen;
    }
    async function read(name) {
      const e = entries.get(name);
      if (!e) return null;
      const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
      const data = bytes.subarray(start, start + e.csize);
      if (e.method === 0) return new TextDecoder().decode(data);
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }
    return { names: [...entries.keys()], read };
  }

  // ---------- Documents in ----------
  const CH_LINE = /^\s*(chapter|part|prologue|epilogue)\b[\w\s.:'’-]{0,60}$/i;

  // Plain text and Markdown: "# Title" or lines like "Chapter 3" start new chapters.
  function fromText(text, markdown) {
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    const chapters = [];
    let cur = null;
    for (let line of lines) {
      let title = null;
      if (markdown && /^#\s+/.test(line)) title = line.replace(/^#\s+/, '').trim();
      else if (!markdown && CH_LINE.test(line) && line.trim().length < 60) title = line.trim();
      if (title != null) { cur = { title, lines: [] }; chapters.push(cur); continue; }
      if (markdown) {
        line = line.replace(/^##\s+/, '# ').replace(/^###+\s+/, '## ').replace(/(^|[^*])\*(?!\*)([^*\n]+)\*(?!\*)/g, '$1_$2_');
      }
      if (!cur) { cur = { title: '', lines: [] }; chapters.push(cur); }
      cur.lines.push(line);
    }
    return chapters.map((c, i) => ({ title: c.title || (chapters.length > 1 ? '' : 'Chapter 1'), body: c.lines.join('\n').replace(/^\n+|\n+$/g, '') }))
      .filter((c) => c.title || c.body);
  }

  // Word: Heading 1 starts a chapter; Heading 2/3 become headings; lists, bold and italic are kept.
  async function fromDocx(bytes) {
    const z = await unzip(bytes);
    const xml = await z.read('word/document.xml');
    if (!xml) throw new Error('This Word file has no text Writer can read.');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const attr = (el, name) => el ? el.getAttributeNS(W, name) || el.getAttribute('w:' + name) : null;
    let titleOf = '';
    const chapters = [];
    let cur = null;
    const paras = doc.getElementsByTagNameNS(W, 'p');
    for (const p of paras) {
      const pPr = p.getElementsByTagNameNS(W, 'pPr')[0];
      const style = (attr(pPr && pPr.getElementsByTagNameNS(W, 'pStyle')[0], 'val') || '').toLowerCase();
      const isList = (pPr && pPr.getElementsByTagNameNS(W, 'numPr').length > 0) || /^list/.test(style);
      let text = '';
      for (const r of p.getElementsByTagNameNS(W, 'r')) {
        const rPr = r.getElementsByTagNameNS(W, 'rPr')[0];
        const on = (tag) => { const e = rPr && rPr.getElementsByTagNameNS(W, tag)[0]; return !!e && attr(e, 'val') !== '0' && attr(e, 'val') !== 'false'; };
        let t = '';
        for (const k of r.childNodes) {
          if (k.localName === 't') t += k.textContent;
          else if (k.localName === 'tab') t += '\t';
          else if (k.localName === 'br' || k.localName === 'cr') t += ' ';
        }
        if (!t) continue;
        if (t.trim() && on('b')) t = t.replace(/^(\s*)(.*?)(\s*)$/, '$1**$2**$3');
        else if (t.trim() && on('i')) t = t.replace(/^(\s*)(.*?)(\s*)$/, '$1_$2_$3');
        text += t;
      }
      text = text.replace(/\*\*\*\*/g, '');
      if (style === 'title' && !titleOf) { titleOf = text.replace(/\*\*|_/g, '').trim(); continue; }
      if (/^heading1$|^heading 1$|^h1$/.test(style)) { cur = { title: text.replace(/\*\*|_/g, '').trim(), lines: [] }; chapters.push(cur); continue; }
      if (!cur) { cur = { title: '', lines: [] }; chapters.push(cur); }
      if (/^heading2$/.test(style)) text = '# ' + text.trim();
      else if (/^heading[3-6]$/.test(style)) text = '## ' + text.trim();
      else if (isList && text.trim()) text = '• ' + text.trim().replace(/^[•\-–]\s*/, '');
      cur.lines.push(text.replace(/^\t+/, ''));
    }
    return { title: titleOf, chapters: chapters.map((c, i) => ({ title: c.title, body: c.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() })).filter((c) => c.title || c.body) };
  }

  // ePub: chapters in reading order; headings, lists, quotes, bold and italic are kept.
  async function fromEpub(bytes) {
    const z = await unzip(bytes);
    const container = await z.read('META-INF/container.xml');
    const opfPath = container && (/full-path="([^"]+)"/.exec(container) || [])[1];
    const opf = opfPath && await z.read(opfPath);
    if (!opf) throw new Error('This ebook is damaged or protected.');
    const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const od = new DOMParser().parseFromString(opf, 'application/xml');
    const title = (od.getElementsByTagName('dc:title')[0] || od.getElementsByTagNameNS('*', 'title')[0] || {}).textContent || '';
    const manifest = new Map();
    for (const it of od.getElementsByTagNameNS('*', 'item')) manifest.set(it.getAttribute('id'), it);
    const chapters = [];
    for (const ref of od.getElementsByTagNameNS('*', 'itemref')) {
      const it = manifest.get(ref.getAttribute('idref'));
      if (!it || !/x?html/.test(it.getAttribute('media-type') || '')) continue;
      if ((it.getAttribute('properties') || '').includes('nav')) continue;
      const href = decodeURIComponent(base + it.getAttribute('href'));
      const xhtml = await z.read(href);
      if (!xhtml) continue;
      const d = new DOMParser().parseFromString(xhtml, /<\?xml|xmlns=/.test(xhtml) ? 'application/xhtml+xml' : 'text/html');
      const body = d.body || d.getElementsByTagName('body')[0];
      if (!body) continue;
      const mark = (el) => {
        let s = '';
        for (const k of el.childNodes) {
          if (k.nodeType === 3) s += k.textContent;
          else if (k.nodeType === 1) {
            const t = mark(k), n = k.localName;
            s += (n === 'b' || n === 'strong') && t.trim() ? '**' + t + '**' : (n === 'i' || n === 'em') && t.trim() ? '_' + t + '_' : n === 'br' ? ' ' : t;
          }
        }
        return s.replace(/\s+/g, ' ');
      };
      let chTitle = '';
      const lines = [];
      const walk = (el) => {
        for (const k of el.children) {
          const n = k.localName;
          if (/^h[1-6]$/.test(n)) {
            const t = mark(k).trim();
            if (!chTitle && !lines.length) chTitle = t.replace(/\*\*|_/g, '');
            else lines.push((n <= 'h2' ? '# ' : '## ') + t);
          } else if (n === 'p' || n === 'div' && !k.children.length) {
            const t = mark(k).trim();
            if (t) lines.push(/^(\*\s*){3}$|^#$/.test(t) || k.className === 'break' ? '* * *' : t);
          } else if (n === 'li') {
            lines.push('• ' + mark(k).trim());
          } else if (n === 'blockquote') {
            for (const t of mark(k).split(/\n/)) if (t.trim()) lines.push('> ' + t.trim());
          } else if (n === 'hr') lines.push('* * *');
          else walk(k);
        }
      };
      walk(body);
      if (!chTitle && !lines.length) continue;
      if (chapters.length === 0 && title && chTitle === title.trim() && lines.length <= 2) continue; // title page
      chapters.push({ title: chTitle, body: lines.join('\n') });
    }
    return { title, chapters };
  }

  const EXTS = ['docx', 'epub', 'txt', 'md', 'markdown', 'text'];

  async function read(name, bytes) {
    const ext = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1];
    const kind = (ext || '').toLowerCase();
    const base = String(name || 'Untitled').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
    const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    let out;
    if (kind === 'docx' || (isZip && !kind)) out = await fromDocx(bytes);
    else if (kind === 'epub') out = await fromEpub(bytes);
    else if (kind === 'md' || kind === 'markdown') out = { title: '', chapters: fromText(new TextDecoder().decode(bytes), true) };
    else if (kind === 'txt' || kind === 'text' || !isZip) out = { title: '', chapters: fromText(new TextDecoder().decode(bytes), false) };
    else throw new Error('Writer can open Word (.docx), ePub, text and Markdown files.');
    out.title = (out.title || '').trim() || base;
    if (!out.chapters.length) out.chapters = [{ title: 'Chapter 1', body: '' }];
    return out;
  }

  self.Books = { epub, read, EXTS };
})();
