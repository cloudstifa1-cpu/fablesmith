// Ebooks and documents in and out of Fablesmith, all on the device.
//   Books.epub(book, chapters, author) -> Uint8Array   (ePub 3, readable by ePub 2 readers too)
//   Books.read(name, bytes) -> Promise<{ title, chapters: [{ title, body }] }>
//       opens .docx, .pdf, .epub, .txt and .md files and turns them into Fablesmith chapters.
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
      if (r.i) t = '<i>' + t + '</i>';
      if (r.u) t = '<u>' + t + '</u>';
      if (r.s) t = '<s>' + t + '</s>';
      return r.b ? '<b>' + t + '</b>' : t;
    }).join('');
  }

  // d: book design for this chapter { theme, label, ornament, dropCap, smallCaps, part }.
  let picRef = () => null; // set by epub() for the book being made
  function chapterXhtml(title, body, lang, d) {
    d = d || { theme: 'classic', label: '', ornament: '* * *' };
    const wrap = (inner) => '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' + lang + '" lang="' + lang + '">\n' +
      '<head><meta charset="utf-8"/><title>' + xesc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body>' + inner + '</body></html>\n';
    if (d.part) return wrap('<section epub:type="part" class="part t-' + d.theme + '"><h1>' + xesc(title) + '</h1></section>');
    // Footnotes: [^text] becomes a numbered link to a note at the end of the chapter (pop-up notes in most readers).
    const fx = [];
    body = String(body || '').replace(Fmt.FN_RE, (m, t) => { fx.push(t.trim()); return '\uE000' + fx.length + '\uE001'; });
    let html = '', first = true, opening = true, rows = null;
    const endTable = () => { if (rows) html += '</table>\n'; rows = null; };
    for (const b of Fmt.parse(body)) {
      if (b.kind !== 'row' || b.first) endTable();
      if (b.kind === 'row') {
        if (!rows) { rows = true; html += '<table class="tb">\n'; }
        const cell = b.head ? 'th' : 'td';
        html += '<tr>' + Array.from({ length: b.group.cols }, (_, i) => '<' + cell + '>' + inline(b.cells[i] || '') + '</' + cell + '>').join('') + '</tr>\n';
        first = true; opening = false; continue;
      }
      if (b.kind === 'h1') html += '<h2>' + inline(b.text) + '</h2>\n';
      else if (b.kind === 'h2') html += '<h3>' + inline(b.text) + '</h3>\n';
      else if (b.kind === 'center') html += '<p class="ctr">' + inline(b.text) + '</p>\n';
      else if (b.kind === 'quote') html += '<blockquote><p>' + inline(b.text) + '</p></blockquote>\n';
      else if (b.kind === 'pic') {
        const href = picRef(b);
        const ov = b.caption && (b.over || (b.size === 'edge' || b.size === 'spread' ? 'bottom' : '')) || '';   // words over the picture
        html += href ? '<figure class="pic pic-' + (b.size || 'large') + (ov ? ' pic-over pic-over-' + ov + (b.look ? ' look-' + b.look : '') : '') + (b.side ? ' beside-' + b.side : '') + '"><img src="' + href + '" alt="' + xesc(b.caption || b.name) + '"/>' + (b.caption ? '<figcaption' + (ov && b.spot ? ' style="left: ' + b.spot.x + '%; right: auto; top: ' + b.spot.y + '%; bottom: auto; -webkit-transform: translate(-50%, -50%); transform: translate(-50%, -50%);"' : '') + '>' + inline(b.caption) + '</figcaption>' : '') + '</figure>\n'
          : '<p class="break">[Picture: ' + xesc(b.name) + ']</p>\n';
      } else if (b.kind === 'break') html += '<p class="break">' + xesc(d.ornament.replace(/ {3}/g, ' ')) + '</p>\n';
      else if (b.kind === 'item') html += '<p class="li lv' + b.level + '"><span class="mk">' + xesc(b.mark) + '</span> ' + inline(b.text) + '</p>\n';
      else {
        let inner = inline(b.text);
        // Drop cap / small capitals on the chapter's first paragraph (only when it starts with plain text).
        const o = opening && (d.dropCap || d.smallCaps) && !/^[*_]/.test(b.text) ? Fmt.opening(b.text) : null;
        if (o && b.text.slice(0, o.len).indexOf('[') < 0) {
          inner = xesc(o.lead) + (d.dropCap ? '<span class="drop">' + xesc(o.letter) + '</span>' : xesc(o.letter)) +
            (d.smallCaps && o.rest ? '<span class="sc">' + xesc(o.rest) + '</span>' : xesc(o.rest)) + inline(b.text.slice(o.len));
        }
        html += '<p' + (first ? ' class="first"' : '') + '>' + inner + '</p>\n';
      }
      first = b.kind !== 'p' && b.kind !== 'item' && b.kind !== 'quote';
      opening = false;
    }
    endTable();
    html = html.replace(/\uE000(\d+)\uE001/g, (m, n) => '<a epub:type="noteref" class="noteref" href="#fn-' + n + '" id="fnref-' + n + '"><sup>' + n + '</sup></a>');
    if (fx.length) html += '<section class="notes" epub:type="footnotes"><h2>Notes</h2>\n' + fx.map((t, i) => '<aside epub:type="footnote" id="fn-' + (i + 1) + '"><p><a href="#fnref-' + (i + 1) + '">' + (i + 1) + '.</a> ' + inline(t) + '</p></aside>').join('\n') + '</section>\n';
    return wrap('<section epub:type="chapter" class="t-' + d.theme + '"><h1>' + (d.label ? '<span class="chlabel">' + xesc(d.label) + '</span>' : '') + xesc(title) + '</h1>\n' + html + '</section>');
  }

  const CSS = 'body { font-family: serif; line-height: 1.5; margin: 0 5%; }\n' +
    'h1 { text-align: center; font-size: 1.4em; margin: 3em 0 1.5em; page-break-before: always; }\n' +
    'h2 { font-size: 1.15em; margin: 1.5em 0 .5em; } h3 { font-size: 1em; font-style: italic; margin: 1.2em 0 .4em; }\n' +
    'p { margin: 0; text-indent: 1.5em; text-align: justify; } p.first, p.li, p.break { text-indent: 0; }\n' +
    'p.break { text-align: center; margin: 1em 0; } p.li { margin-left: 1.5em; } p.lv1 { margin-left: 3em; } p.lv2 { margin-left: 4.5em; }\n' +
    'p.ctr { text-align: center; text-indent: 0; } table.tb { border-collapse: collapse; width: 100%; margin: 1em 0; } table.tb td, table.tb th { border: 1px solid; padding: .3em .5em; text-align: left; vertical-align: top; }\n' +
    'blockquote { margin: 1em 2em; font-style: italic; } blockquote p { text-indent: 0; }\n' +
    '.todo { color: #8a6514; } .title { text-align: center; margin-top: 30%; } .title h1 { page-break-before: auto; font-size: 2em; } .title p { text-align: center; text-indent: 0; }\n' +
    '.subtitle { font-style: italic; } .author { margin-top: 2em; } .front p { text-indent: 0; text-align: center; }\n' +
    '.copyright { margin-top: 60%; font-size: .85em; } .copyright p { text-indent: 0; text-align: left; margin: 0 0 .5em; }\n' +
    '.dedication { margin-top: 30%; font-style: italic; } .cover { margin: 0; padding: 0; text-align: center; } .cover img { max-width: 100%; max-height: 100%; }\n' +
    // Book design (chapter openings, parts, drop caps)
    'h1 .chlabel { display: block; font-size: .6em; font-weight: normal; letter-spacing: .18em; text-transform: uppercase; margin-bottom: .6em; }\n' +
    '.t-elegant h1 { font-weight: normal; font-style: italic; } .t-elegant h1 .chlabel { font-style: normal; } .t-elegant h1:after { content: ""; display: block; width: 30%; margin: .6em auto 0; border-top: 1px solid; }\n' +
    '.t-fantasy h1 { font-size: 1.6em; } .t-fantasy h1:before { content: "\\2766"; display: block; font-weight: normal; margin-bottom: .3em; }\n' +
    '.t-modern h1 { text-align: left; text-transform: uppercase; letter-spacing: .06em; font-size: 1.1em; } .t-modern h1 .chlabel { font-size: 2.6em; letter-spacing: 0; text-transform: none; }\n' +
    '.t-minimal h1 { font-weight: normal; font-size: 1.15em; margin-top: 5em; }\n' +
    '.part { text-align: center; } .part h1 { margin-top: 40%; font-size: 1.8em; page-break-before: auto; }\n' +
    '.pic { margin: 1em 0; text-align: center; page-break-inside: avoid; } .pic img { max-width: 100%; max-height: 80vh; } .pic-small img { max-width: 40%; max-height: 30vh; } .pic-medium img { max-width: 70%; max-height: 45vh; } .pic-page { page-break-before: always; page-break-after: always; margin: 0; } .pic-page img { max-height: 95vh; } .pic-edge, .pic-spread { page-break-before: always; page-break-after: always; margin: 0; } .pic-edge img, .pic-spread img { width: 100%; max-height: 100vh; object-fit: cover; } .pic-over { position: relative; } .pic-over figcaption { position: absolute; left: 6%; right: 6%; margin: 0; background: rgba(255,255,255,.86); color: #111; padding: .4em .6em; border-radius: .4em; font-style: normal; font-size: 1.15em; } .pic-over-top figcaption { top: 4%; } .pic-over-bottom figcaption { bottom: 4%; } .pic figcaption { font-style: italic; font-size: .9em; margin-top: .4em; text-indent: 0; }\n' +
    '.pic-half { page-break-before: always; } .pic-half img { max-height: 50vh; } .beside-left { float: left; margin: .2em 1em .4em 0; width: 45%; } .beside-right { float: right; margin: .2em 0 .4em 1em; width: 45%; } .beside-left img, .beside-right img { max-width: 100%; max-height: none; }\n' +
    '.pic-over.look-dark figcaption { background: rgba(15,15,20,.78); color: #fff; } .pic-over.look-none figcaption { background: none; } .pic-over.look-shadow figcaption { background: none; color: #fff; text-shadow: 0 0 .25em #000, 0 0 .5em #000; }\n' +
    '.noteref { text-decoration: none; } .notes { margin-top: 2em; border-top: 1px solid; font-size: .85em; } .notes h2 { font-size: 1em; text-align: left; } .notes p { text-indent: 0; }\n' +
    '.drop { float: left; font-size: 3.2em; line-height: .9; margin: .05em .08em 0 0; } .sc { font-variant: small-caps; letter-spacing: .04em; }\n';

  const page = (title, cls, inner, type) => '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>' + xesc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body' + (type ? ' epub:type="' + type + '"' : '') + '><div class="' + cls + '">' + inner + '</div></body></html>\n';
  function dataUrlBytes(u) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(u || '');
    if (!m) return null;
    const bin = atob(m[2]), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return { type: m[1], bytes: out };
  }

  // pics: Map(lower-case name -> { src (data URL), w, h }) for [PICTURE: …] lines.
  // paper: [page color, words color] from Options → Paper color (reading apps may let the reader override it).
  function epub(book, chapters, author, pics, paper) {
    const d = Fmt.details(book);
    author = d.author || author;
    chapters = chapters.concat(Fmt.backMatter(book));
    const lang = 'en', id = 'urn:uuid:' + String(book.id).replace(/[^a-z0-9-]/gi, '');
    const title = book.title || 'Untitled book';
    const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const files = [];
    files.push(['mimetype', 'application/epub+zip']);
    files.push(['META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n']);
    files.push(['OEBPS/style.css', CSS + (paper && paper.length === 2 ? 'html, body { background-color: ' + paper[0] + '; color: ' + paper[1] + '; }\n' : '')]);
    files.push(['OEBPS/title.xhtml', page(title, 'title front', '<h1>' + xesc(title) + '</h1>' + (d.subtitle ? '<p class="subtitle">' + xesc(d.subtitle) + '</p>' : '') + (author ? '<p class="author">' + xesc(author) + '</p>' : ''), 'titlepage')]);
    // Front matter: cover, copyright page, dedication.
    const front = [], extra = [];
    const cov = dataUrlBytes(d.cover);
    if (cov) {
      const ext = cov.type === 'image/png' ? 'png' : 'jpg';
      files.push(['OEBPS/cover.' + ext, cov.bytes]);
      files.push(['OEBPS/cover.xhtml', page('Cover', 'cover', '<img src="cover.' + ext + '" alt="' + xesc(title) + '"/>', 'cover')]);
      extra.push('<item id="cover-img" href="cover.' + ext + '" media-type="' + cov.type + '" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>');
    }
    const cr = Fmt.copyrightLines(book);
    if (cr.length) { files.push(['OEBPS/copyright.xhtml', page('Copyright', 'copyright', cr.map((l) => '<p>' + xesc(l) + '</p>').join(''), 'copyright-page')]); front.push('copyright'); }
    if (d.dedication.trim()) { files.push(['OEBPS/dedication.xhtml', page('Dedication', 'dedication front', d.dedication.split('\n').map((l) => '<p>' + xesc(l) + '</p>').join(''), 'dedication')]); front.push('dedication'); }
    for (const f of front) extra.push('<item id="' + f + '" href="' + f + '.xhtml" media-type="application/xhtml+xml"/>');
    const names = chapters.map((c, i) => c.title || 'Chapter ' + (i + 1));
    const fs = Fmt.settings(book), nums = Fmt.chapterNumbers(chapters);
    // Pictures: one file per picture used, shared by every chapter that shows it.
    const picFiles = new Map();
    picRef = (b) => {
      const k = Fmt.picKey(b);
      if (picFiles.has(k)) return picFiles.get(k);
      const p = pics && pics.get(k), f = p && dataUrlBytes(p.src);
      if (!f) return null;
      const href = 'images/pic' + (picFiles.size + 1) + (f.type === 'image/png' ? '.png' : '.jpg');
      files.push(['OEBPS/' + href, f.bytes]);
      extra.push('<item id="pic' + (picFiles.size + 1) + '" href="' + href + '" media-type="' + f.type + '"/>');
      picFiles.set(k, href);
      return href;
    };
    chapters.forEach((c, i) => files.push(['OEBPS/ch' + (i + 1) + '.xhtml', chapterXhtml(names[i], c.body, lang, {
      theme: fs.theme || 'classic', label: c.back ? '' : Fmt.chapterLabel(fs, nums.get(c.id)), ornament: Fmt.ornament(fs).trim() || '\u00a0',
      dropCap: fs.dropCap, smallCaps: fs.smallCaps, part: !!c.part })]));
    const navLis = names.map((n, i) => '<li><a href="ch' + (i + 1) + '.xhtml">' + xesc(n) + '</a></li>').join('');
    files.push(['OEBPS/nav.xhtml', '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + navLis + '</ol></nav></body></html>\n']);
    const navPoints = names.map((n, i) => '<navPoint id="np' + (i + 1) + '" playOrder="' + (i + 1) + '"><navLabel><text>' + xesc(n) + '</text></navLabel><content src="ch' + (i + 1) + '.xhtml"/></navPoint>').join('');
    files.push(['OEBPS/toc.ncx', '<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="' + id + '"/></head><docTitle><text>' + xesc(title) + '</text></docTitle><navMap>' + navPoints + '</navMap></ncx>\n']);
    const items = chapters.map((c, i) => '<item id="ch' + (i + 1) + '" href="ch' + (i + 1) + '.xhtml" media-type="application/xhtml+xml"/>').join('');
    const spine = chapters.map((c, i) => '<itemref idref="ch' + (i + 1) + '"/>').join('');
    files.push(['OEBPS/content.opf', '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">' + id + '</dc:identifier><dc:title>' + xesc(title) + '</dc:title><dc:language>' + lang + '</dc:language>' +
      (author ? '<dc:creator>' + xesc(author) + '</dc:creator>' : '') + (d.isbn ? '<dc:source>urn:isbn:' + xesc(d.isbn.replace(/[^0-9Xx]/g, '')) + '</dc:source>' : '') +
      (cov ? '<meta name="cover" content="cover-img"/>' : '') + '<meta property="dcterms:modified">' + modified + '</meta></metadata>' +
      '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/><item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>' + extra.join('') + items + '</manifest>' +
      '<spine toc="ncx">' + (cov ? '<itemref idref="cover"/>' : '') + '<itemref idref="title"/>' + front.map((f) => '<itemref idref="' + f + '"/>').join('') + spine + '</spine></package>\n']);
    return Docx.zip(files);
  }

  // A fixed-layout ebook: every page looks exactly like Page view (for picture books). The app hands over the
  // finished pages. pages: [{ html (XHTML inside the body), title? }], w/h in px, css, fonts: [[name, bytes]],
  // images: [[name, type, bytes]], cover: data URL. Odd pages are right-hand pages.
  function fixed({ book, author, w, h, pages, css, fonts, images }) {
    const d = Fmt.details(book), title = book.title || 'Untitled book', id = 'urn:uuid:' + String(book.id).replace(/[^a-z0-9-]/gi, '').replace(/^[0-9a-f]/, (c) => (parseInt(c, 16) ^ 1).toString(16)); // its own book, not the flowing one
    author = d.author || author;
    const files = [['mimetype', 'application/epub+zip'], ['META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>']];
    const items = [], spine = [], head = (t) => '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>' + xesc(t) + '</title><meta name="viewport" content="width=' + w + ', height=' + h + '"/><link rel="stylesheet" type="text/css" href="page.css"/></head>';
    const cov = dataUrlBytes(d.cover);
    if (cov) {
      const ext = cov.type === 'image/png' ? 'png' : 'jpg';
      files.push(['OEBPS/cover.' + ext, cov.bytes], ['OEBPS/cover.xhtml', head('Cover') + '<body epub:type="cover"><img src="cover.' + ext + '" alt="' + xesc(title) + '" style="width: ' + w + 'px; height: ' + h + 'px; object-fit: contain;"/></body></html>\n']);
      items.push('<item id="cover-img" href="cover.' + ext + '" media-type="' + cov.type + '" properties="cover-image"/><item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>');
      spine.push('<itemref idref="cover" properties="rendition:page-spread-center"/>');
    }
    files.push(['OEBPS/page.css', css]);
    items.push('<item id="css" href="page.css" media-type="text/css"/>');
    fonts.forEach(([n, b], i) => { files.push(['OEBPS/fonts/' + n, b]); items.push('<item id="font' + (i + 1) + '" href="fonts/' + n + '" media-type="font/woff2"/>'); });
    images.forEach(([n, t, b], i) => { files.push(['OEBPS/images/' + n, b]); items.push('<item id="img' + (i + 1) + '" href="images/' + n + '" media-type="' + t + '"/>'); });
    const toc = [];
    pages.forEach((p, i) => {
      const n = 'page' + (i + 1);
      files.push(['OEBPS/' + n + '.xhtml', head(p.title || title) + '<body>' + p.html + '</body></html>\n']);
      items.push('<item id="' + n + '" href="' + n + '.xhtml" media-type="application/xhtml+xml"/>');
      spine.push('<itemref idref="' + n + '" properties="page-spread-' + (i % 2 ? 'left' : 'right') + '"/>');
      if (p.title) toc.push('<li><a href="' + n + '.xhtml">' + xesc(p.title) + '</a></li>');
    });
    if (!toc.length) toc.push('<li><a href="page1.xhtml">' + xesc(title) + '</a></li>');
    files.push(['OEBPS/nav.xhtml', '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en"><head><meta charset="utf-8"/><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + toc.join('') + '</ol></nav></body></html>\n']);
    files.push(['OEBPS/content.opf', '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en" prefix="rendition: http://www.idpf.org/vocab/rendition/#">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">' + id + '</dc:identifier><dc:title>' + xesc(title) + '</dc:title><dc:language>en</dc:language>' + (author ? '<dc:creator>' + xesc(author) + '</dc:creator>' : '') +
      '<meta property="dcterms:modified">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:orientation">auto</meta><meta property="rendition:spread">landscape</meta>' +
      '<meta name="fixed-layout" content="true"/><meta name="original-resolution" content="' + w + 'x' + h + '"/>' + (cov ? '<meta name="cover" content="cover-img"/>' : '') + '</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' + items.join('') + '</manifest><spine>' + spine.join('') + '</spine></package>\n']);
    return Docx.zip(files);
  }

  // ---------- Reading zip files (docx and epub are zip files) ----------
  async function unzip(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This file is damaged or is not a ' + 'document Fablesmith can open.');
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
    async function raw(name) {
      const e = entries.get(name);
      if (!e) return null;
      const start = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
      const data = bytes.subarray(start, start + e.csize);
      if (e.method === 0) return data;
      return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    const read = async (name) => { const d = await raw(name); return d && new TextDecoder().decode(d); };
    return { names: [...entries.keys()], read, bytes: raw };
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
        line = line.replace(/^##\s+/, '# ').replace(/^###+\s+/, '## ').replace(/(^|[^\w])__(?=\S)(.+?)__(?=[^\w]|$)/g, '$1**$2**').replace(/(^|[^*])\*(?!\*)([^*\n]+)\*(?!\*)/g, '$1_$2_');
      }
      if (!cur) { cur = { title: '', lines: [] }; chapters.push(cur); }
      cur.lines.push(line);
    }
    return chapters.map((c, i) => ({ title: c.title || (chapters.length > 1 ? '' : 'Chapter 1'), body: c.lines.join('\n').replace(/^\n+|\n+$/g, '') }))
      .filter((c) => c.title || c.body);
  }

  // Word: Heading 1 starts a chapter; Heading 2/3 become headings; lists, tables, pictures, footnotes,
  // centering, bold, italic, underline and strikethrough are kept. `missed` names what couldn't come along.
  // Pictures: { key, caption, bytes, type } with a [PICTURE: key] line in the text; the app names and stores them.
  async function fromDocx(bytes) {
    const z = await unzip(bytes);
    const xml = await z.read('word/document.xml');
    if (!xml) throw new Error('This Word file has no text Fablesmith can read.');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const attr = (el, name) => el ? el.getAttributeNS(W, name) || el.getAttribute('w:' + name) : null;
    let titleOf = '';
    const chapters = [];
    let cur = null;
    // Comments (an editor's notes in the margin) and tracked changes (their suggested edits).
    const comments = new Map();
    const cx = await z.read('word/comments.xml');
    if (cx) {
      const cd = new DOMParser().parseFromString(cx, 'application/xml');
      for (const c of cd.getElementsByTagNameNS(W, 'comment')) {
        const text = Array.from(c.getElementsByTagNameNS(W, 'p')).map((p) => Array.from(p.getElementsByTagNameNS(W, 't')).map((t) => t.textContent).join('')).join('\n').trim();
        const when = Date.parse(attr(c, 'date') || '');
        if (text) comments.set(attr(c, 'id'), { author: attr(c, 'author') || 'Editor', note: text, at: isNaN(when) ? Date.now() : when });
      }
    }
    const missed = new Set(), pictures = [];
    const parseXml = async (name) => { const t = await z.read(name); return t ? new DOMParser().parseFromString(t, 'application/xml') : null; };
    const rels = new Map();
    const rd = await parseXml('word/_rels/document.xml.rels');
    if (rd) for (const x of rd.getElementsByTagName('Relationship')) rels.set(x.getAttribute('Id'), x.getAttribute('Target'));
    // Footnotes and endnotes: id -> words.
    const noteTexts = { footnote: new Map(), endnote: new Map() };
    for (const kind of ['footnote', 'endnote']) {
      const nd = await parseXml('word/' + kind + 's.xml');
      if (nd) for (const f of nd.getElementsByTagNameNS(W, kind)) {
        if (/separator/i.test(attr(f, 'type') || '')) continue;
        const t = Array.from(f.getElementsByTagNameNS(W, 't')).map((x) => x.textContent).join('').replace(/\s+/g, ' ').trim();
        if (t) noteTexts[kind].set(attr(f, 'id'), t.replace(/\]/g, ')'));
      }
    }
    // Lists: which ones are numbered, and with what (1. a. A. i.).
    const listFmt = new Map(), counts = new Map();
    const nx = await parseXml('word/numbering.xml');
    if (nx) {
      const abs = new Map();
      for (const a of nx.getElementsByTagNameNS(W, 'abstractNum')) {
        const lv = new Map();
        for (const l of a.getElementsByTagNameNS(W, 'lvl')) lv.set(attr(l, 'ilvl') || '0', [attr(l.getElementsByTagNameNS(W, 'numFmt')[0], 'val') || 'bullet', parseInt(attr(l.getElementsByTagNameNS(W, 'start')[0], 'val') || '1', 10)]);
        abs.set(attr(a, 'abstractNumId'), lv);
      }
      for (const x of nx.getElementsByTagNameNS(W, 'num')) listFmt.set(attr(x, 'numId'), abs.get(attr(x.getElementsByTagNameNS(W, 'abstractNumId')[0], 'val')) || new Map());
    }
    function listMark(numPr) {
      const id = attr(numPr && numPr.getElementsByTagNameNS(W, 'numId')[0], 'val'), lv = attr(numPr && numPr.getElementsByTagNameNS(W, 'ilvl')[0], 'val') || '0';
      const [fmt, start] = (listFmt.get(id) && listFmt.get(id).get(lv)) || ['bullet', 1];
      const pad = '  '.repeat(Math.min(4, +lv || 0));
      for (const k of counts.keys()) { const [a, b] = k.split(':'); if (a === id && +b > +lv) counts.delete(k); } // a deeper list starts over
      if (fmt === 'bullet' || fmt === 'none') return pad + '• ';
      const key = id + ':' + lv, n = counts.has(key) ? counts.get(key) + 1 : start;
      counts.set(key, n);
      return pad + (/Letter$/.test(fmt) && n <= 26 ? String.fromCharCode((/^upper/.test(fmt) ? 64 : 96) + n) : n) + '. ';
    }
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    // The box Fablesmith puts words over a picture in: those words are in the picture's own line already.
    const ownBox = (x) => { for (let n = x; n && n.nodeType === 1; n = n.parentNode) if (n.localName === 'anchor') return localAll(n, 'docPr').some((d) => /^Fablesmith words/.test(d.getAttribute('name') || '')); return false; };
    const localAll = (el, name) => Array.from(el.getElementsByTagName('*')).filter((x) => x.localName === name);
    // A picture in a paragraph -> its [PICTURE: ] line. Ones Fablesmith wrote carry their own line.
    const picLines = [];
    function picture(el) {
      const pr = localAll(el, 'docPr')[0], own = pr && pr.getAttribute('title');
      if (own && Fmt.PIC_RE.test(own)) { if (picLines[picLines.length - 1] !== own) picLines.push(own); return; }
      const blip = localAll(el, 'blip')[0] || localAll(el, 'imagedata')[0];
      if (!blip) { missed.add(localAll(el, 'chart').length ? 'charts' : 'drawings and shapes'); return; }
      const target = rels.get(blip.getAttributeNS(REL, 'embed') || blip.getAttributeNS(REL, 'id'));
      const ext = (/\.(png|jpe?g|gif|webp|bmp)$/i.exec(target || '') || [])[1];
      if (!ext) { missed.add('pictures in a format browsers can\'t show'); return; }
      const key = '@@pic' + (pictures.length + 1) + '@';
      pictures.push({ key, path: target.startsWith('/') ? target.slice(1) : 'word/' + target.replace(/^\.\//, ''), type: 'image/' + ext.toLowerCase().replace('jpg', 'jpeg') });
      picLines.push('[PICTURE: ' + key + ']');
    }
    const open = new Map(); // comment id -> { text, para } while its range is open
    const done = [];        // { id, text, chapter }
    let changes = 0, paraNo = 0;
    const runSeg = (r, mode) => {
      const rPr = Array.from(r.childNodes).find((x) => x.localName === 'rPr');
      const on = (tag) => { const e = rPr && rPr.getElementsByTagNameNS(W, tag)[0]; const v = e && attr(e, 'val'); return !!e && v !== '0' && v !== 'false' && v !== 'none'; };
      let t = '';
      for (const k of r.childNodes) {
        const n = k.localName;
        if (n === 't' || (n === 'delText' && mode === 'del')) t += k.textContent;
        else if (n === 'tab') t += '\t';
        else if (n === 'noBreakHyphen') t += '-';
        else if (n === 'br' || n === 'cr') t += ' ';
        else if (n === 'footnoteReference' || n === 'endnoteReference') { const f = noteTexts[n.replace('Reference', '')].get(attr(k, 'id')); if (f) t += '[^' + f + ']'; }
        else if (n === 'drawing' || n === 'pict' || n === 'object') { const t = localAll(k, 'txbxContent'); if (!t.length) picture(k); else if (!t.every(ownBox)) missed.add('text boxes'); }
        else if (n === 'AlternateContent') { const t = localAll(k, 'txbxContent'); if (!t.length) picture(k); else if (!t.every(ownBox)) missed.add('text boxes'); }
      }
      return t ? { t, b: on('b'), i: on('i'), u: on('u'), s: on('strike') || on('dstrike'), ins: mode === 'ins', del: mode === 'del' } : null;
    };
    const walk = (node, mode, add) => {
      for (const k of node.childNodes) {
        if (k.nodeType !== 1) continue;
        const n = k.localName;
        if (n === 'pPr' || n === 'rPr') continue;
        if (n === 'r') { const g = runSeg(k, mode); if (g) add(g); }
        else if (n === 'hyperlink') walk(k, mode, (g) => add(Object.assign(g, { u: false }))); // a link's own underline isn't the writer's
        else if (n === 'oMath' || n === 'oMathPara') missed.add('equations');
        else if (n === 'ins' || n === 'moveTo') walk(k, 'ins', add);
        else if (n === 'del' || n === 'moveFrom') walk(k, 'del', add);
        else if (n === 'commentRangeStart') open.set(attr(k, 'id'), { segs: [], para: paraNo });
        else if (n === 'commentRangeEnd') { const o = open.get(attr(k, 'id')); if (o) { done.push({ id: attr(k, 'id'), text: Fmt.marked(o.segs), chapter: cur }); open.delete(attr(k, 'id')); } }
        else walk(k, mode, add);
      }
    };
    const plainTitle = (t) => Fmt.runs(Fmt.accept(t)).map((x) => x.t).join('').replace(/\[\^[^\]]*\]/g, '').trim();
    const words = (p) => {
      const segs = [];
      // A comment's words: kept from the paragraph it starts in.
      walk(p, null, (g) => { segs.push(g); for (const o of open.values()) if (o.para === paraNo) o.segs.push(Object.assign({}, g)); });
      return Fmt.marked(segs);
    };
    const within = (el, name) => { for (let n = el.parentNode; n && n.nodeType === 1; n = n.parentNode) if (n.localName === name) return n; return null; };
    const chapter = () => { if (!cur) { cur = { title: '', lines: [] }; chapters.push(cur); } for (const d of done) if (d.chapter == null) d.chapter = cur; return cur; };
    const takePics = () => { for (const l of picLines.splice(0)) { const L = chapter().lines; if (L[L.length - 1] !== l) L.push(l); } };
    const kidsOf = (el, name) => Array.from(el.childNodes).flatMap((x) => (x.localName === name ? [x] : /^(sdt|sdtContent|customXml)$/.test(x.localName) ? kidsOf(x, name) : []));
    function table(tbl) {
      const rows = kidsOf(tbl, 'tr').map((tr) => {
        const cells = [];
        for (const tc of kidsOf(tr, 'tc')) {
          const pr = kidsOf(tc, 'tcPr')[0], vm = pr && pr.getElementsByTagNameNS(W, 'vMerge')[0];
          const text = Array.from(tc.getElementsByTagNameNS(W, 'p')).map((p) => { paraNo++; const t = words(p); changes += (t.match(/\{\+\+|\{--/g) || []).length; return t.trim(); }).filter(Boolean).join(' ');
          cells.push(vm && attr(vm, 'val') !== 'restart' ? '' : text);
          for (let k = parseInt(attr(pr && pr.getElementsByTagNameNS(W, 'gridSpan')[0], 'val') || '1', 10); k > 1; k--) cells.push('');
        }
        return cells;
      }).filter((c) => c.length);
      if (!rows.length) return;
      const L = chapter().lines;
      if (Math.max(...rows.map((c) => c.length)) < 2) L.push(...rows.map((c) => c[0]).filter(Boolean));
      else {
        const first = kidsOf(tbl, 'tr')[0], head = !!first.getElementsByTagNameNS(W, 'tblHeader').length;
        if (head) rows[0] = rows[0].map((c) => c.replace(/^\*\*(.*)\*\*$/, '$1')); // a heading row is bold already
        if (Fmt.isRow(L[L.length - 1] || '')) L.push('');
        L.push(...Fmt.tableLines(rows, head).split('\n'), '');
      }
      takePics();
    }
    const items = Array.from(doc.getElementsByTagName('*')).filter((x) => x.namespaceURI === W && (x.localName === 'p' || x.localName === 'tbl') && !within(x, 'tbl') && !within(x, 'txbxContent'));
    for (const p of items) {
      if (p.localName === 'tbl') { table(p); continue; }
      paraNo++;
      const pPr = kidsOf(p, 'pPr')[0];
      const style = (attr(pPr && pPr.getElementsByTagNameNS(W, 'pStyle')[0], 'val') || '').toLowerCase();
      const numPr = pPr && pPr.getElementsByTagNameNS(W, 'numPr')[0];
      const isList = !!numPr || /^list/.test(style);
      const centered = attr(pPr && pPr.getElementsByTagNameNS(W, 'jc')[0], 'val') === 'center';
      let text = words(p);
      changes += (text.match(/\{\+\+|\{--/g) || []).length;
      if (style === 'title' && !titleOf) { titleOf = plainTitle(text); continue; }
      if (/^heading1$|^heading 1$|^h1$/.test(style)) { cur = { title: plainTitle(text), lines: [] }; chapters.push(cur); for (const d of done) if (d.chapter == null) d.chapter = cur; takePics(); continue; }
      chapter();
      const hadPic = picLines.length;
      takePics();
      if (hadPic && !text.trim()) continue;
      const last = cur.lines[cur.lines.length - 1] || '';
      if (style === 'caption' && Fmt.PIC_RE.test(last)) { // the words under a picture
        const b = Fmt.parse(last)[0];
        if (!b.caption && text.trim()) cur.lines[cur.lines.length - 1] = Fmt.picLine(b.name, plainTitle(text), b.size, b.over);
        continue;
      }
      const own = isList && !numPr && /^\s*([•◦▪–➤✓☐☑]|\w{1,3}[.)])\t(.*)$/.exec(text); // a list item Fablesmith wrote: its mark, a tab, the words
      if (/^heading2$/.test(style)) text = '# ' + text.trim();
      else if (/^heading[3-6]$/.test(style)) text = '## ' + text.trim();
      else if (own) text = '  '.repeat(Math.max(0, Math.min(4, Math.round((parseInt(attr(pPr.getElementsByTagNameNS(W, 'ind')[0], 'left') || '720', 10) - 720) / 360)))) + own[1] + ' ' + own[2].trim();
      else if (isList && text.trim()) text = listMark(numPr) + text.trim().replace(/^[•\-–]\s*/, '');
      else if (style === 'quote' && text.trim()) text = '> ' + text.trim();
      else if (centered && text.trim() && !/^\s*(\*\s*\*\s*\*|#|-{3,})\s*$/.test(text)) text = '>< ' + text.trim();
      cur.lines.push(text.replace(/^\t+/, ''));
      // A comment on just a point (no words) goes on that whole paragraph.
      for (const d of done) if (!d.para && d.chapter === cur) { d.para = text; }
    }
    if (Array.from(doc.getElementsByTagNameNS(W, 'txbxContent')).some((x) => !ownBox(x))) missed.add('text boxes');
    for (const x of pictures) { x.bytes = await z.bytes(x.path); if (!x.bytes) missed.add('some pictures'); }
    const out = chapters.map((c) => {
      const body = c.lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      const notes = [];
      for (const d of done) {
        const cm = comments.get(d.id);
        if (!cm || d.chapter !== c) continue;
        let anchor = d.text.trim();
        if (!anchor || body.indexOf(anchor) < 0) anchor = String(d.para || '').replace(/^(#{1,2}\s+|•\s+|>[<]?\s+)/, '').trim();
        notes.push({ id: Math.random().toString(36).slice(2) + Date.now().toString(36), text: anchor, note: cm.note, author: cm.author, at: cm.at });
      }
      return { title: c.title, body, notes };
    }).filter((c) => c.title || c.body);
    return { title: titleOf, chapters: out, review: { changes, comments: done.filter((d) => comments.has(d.id)).length }, pictures: pictures.filter((x) => x.bytes), missed: Array.from(missed) };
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

  // PDF: pull the text out (PDF.js, loaded only when needed) and rebuild paragraphs,
  // headings and chapters from the positions and sizes of the lines.
  let pdfjsReady = null;
  function loadPdfjs() {
    if (self.pdfjsLib) return Promise.resolve(self.pdfjsLib);
    if (!pdfjsReady) {
      pdfjsReady = new Promise((resolve, reject) => {
        const sc = document.createElement('script');
        sc.src = 'lib/pdf.min.js';
        sc.onload = () => {
          if (!self.pdfjsLib) { reject(new Error('The PDF reader did not load.')); return; }
          self.pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
          resolve(self.pdfjsLib);
        };
        sc.onerror = () => { pdfjsReady = null; reject(new Error('The PDF reader did not load.')); };
        document.head.appendChild(sc);
      });
    }
    return pdfjsReady;
  }

  const median = (a) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };

  const fontCache = new WeakMap();
  function fontStyle(page, it, styles) {
    let cache = fontCache.get(page);
    if (!cache) { cache = new Map(); fontCache.set(page, cache); }
    const skew = Math.abs(it.transform[2]) > Math.abs(it.transform[3]) * 0.1; // slanted on purpose
    let st = cache.get(it.fontName);
    if (!st) {
      let f = null;
      try { f = page.commonObjs.has(it.fontName) ? page.commonObjs.get(it.fontName) : null; } catch (e) { /* not loaded */ }
      const name = ((f && f.name) || '') + ' ' + ((styles && styles[it.fontName] && styles[it.fontName].fontFamily) || '');
      st = {
        b: !!(f && f.bold) || /bold|black|heavy|semibold|demibold|[-,]bd\b|[-,]sb\b/i.test(name),
        i: !!(f && f.italic) || /italic|oblique|[-,]it\b|[-,]bdit\b|[-,]sbit\b/i.test(name),
      };
      cache.set(it.fontName, st);
    }
    return { b: st.b, i: st.i || skew };
  }

  // Turn a line's pieces into text with **bold** and _italic_ marks around the styled words.
  function styled(segs, useB, useI) {
    const runs = [];
    for (const s of segs) {
      const b = useB && !!s.b && /\S/.test(s.t), i = useI && !!s.i && /\S/.test(s.t);
      const last = runs[runs.length - 1];
      if (last && ((last.b === b && last.i === i) || !/\S/.test(s.t))) last.t += s.t;
      else runs.push({ t: s.t, b, i });
    }
    const text = runs.map((r) => {
      if (!r.b && !r.i) return r.t;
      const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.t);
      let core = m[2];
      if (r.i) core = '_' + core + '_';
      if (r.b) core = '**' + core + '**';
      return m[1] + core + m[3];
    }).join('');
    return text.replace(/^[-·]\s*/, '• ').replace(/\s+/g, ' ').trim();
  }

  async function fromPdf(bytes) {
    const pdfjs = await loadPdfjs();
    const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true }).promise;
    let title = '';
    try { const meta = await doc.getMetadata(); title = (meta && meta.info && meta.info.Title) || ''; } catch (e) { /* no title */ }

    // 1. Lines, page by page: { text, x, y, size, right, page }.
    const pages = [];
    let chars = 0, boldChars = 0, italicChars = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      // Loading the drawing instructions makes the fonts' real names available (e.g. "Calibri-BoldItalic").
      try { await page.getOperatorList(); } catch (e) { /* styles just won't be known */ }
      const lines = [];
      let cur = null;
      for (const it of tc.items) {
        if (typeof it.str !== 'string') continue;
        const x = it.transform[4], y = vp.height - it.transform[5], size = Math.abs(it.transform[3]) || it.height || 10;
        if (cur && (Math.abs(y - cur.y) > size * 0.45 || (it.str && cur.text && x < cur.right - size))) { lines.push(cur); cur = null; }
        if (!cur) cur = { text: '', segs: [], x, y, size, right: x, page: n, w: vp.width, h: vp.height };
        if (it.str) {
          const gap = x - cur.right;
          if (cur.text && gap > size * 0.2 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) { cur.text += ' '; cur.segs.push({ t: ' ' }); }
          cur.text += it.str;
          const st = fontStyle(page, it, tc.styles);
          cur.segs.push({ t: it.str, b: st.b, i: st.i });
          if (st.b) boldChars += it.str.length;
          if (st.i) italicChars += it.str.length;
          cur.right = Math.max(cur.right, x + (it.width || 0));
          cur.size = Math.max(cur.size, size);
          cur.x = Math.min(cur.x, x);
        }
        if (it.hasEOL) { lines.push(cur); cur = null; }
      }
      if (cur) lines.push(cur);
      // Text isn't always stored top to bottom: sort by position and join pieces that sit on the same line.
      lines.sort((a, b) => (Math.abs(a.y - b.y) <= Math.min(a.size, b.size) * 0.45 ? a.x - b.x : a.y - b.y));
      for (let i = 1; i < lines.length; i++) {
        const a = lines[i - 1], c = lines[i];
        if (Math.abs(a.y - c.y) <= Math.min(a.size, c.size) * 0.45) {
          const sp = c.x - a.right > a.size * 0.2 && !/\s$/.test(a.text) ? ' ' : '';
          a.text += sp + c.text;
          a.segs = a.segs.concat(sp ? [{ t: sp }] : [], c.segs);
          a.right = Math.max(a.right, c.right); a.size = Math.max(a.size, c.size); a.x = Math.min(a.x, c.x);
          lines.splice(i, 1); i--;
        }
      }
      // Bullets drawn with symbol fonts come through as private-use characters.
      const clean = lines.map((l) => Object.assign(l, { text: l.text.replace(/^[\uf000-\uf8ff·]\s*/, '• ').replace(/\s+/g, ' ').trim() })).filter((l) => l.text && l.text !== '•');
      chars += clean.reduce((k, l) => k + l.text.length, 0);
      pages.push(clean);
    }
    if (chars < 20) throw new Error('This PDF has no text to type into. It is probably a scan (pictures of pages).');
    // Bold and italic, written the way Fablesmith marks them: **bold**, _italic_, **_both_**.
    // If nearly everything is in one style, that's just the book's normal font, so it isn't marked.
    const useB = boldChars < chars * 0.6, useI = italicChars < chars * 0.6;
    for (const lines of pages) for (const l of lines) l.fmt = styled(l.segs, useB, useI);

    // 2. Drop page numbers and repeated headers/footers.
    const edgeCount = new Map();
    for (const lines of pages) for (const l of lines) if (l.y < l.h * 0.1 || l.y > l.h * 0.9) edgeCount.set(l.text, (edgeCount.get(l.text) || 0) + 1);
    const repeated = (t) => pages.length > 3 && (edgeCount.get(t) || 0) > pages.length / 2;
    for (let i = 0; i < pages.length; i++) {
      pages[i] = pages[i].filter((l) => !((l.y < l.h * 0.12 || l.y > l.h * 0.88) && (/^(page\s*)?\d{1,4}$/i.test(l.text) || repeated(l.text))));
    }

    // 3. Measure the normal text: size, left edge, right edge, line spacing.
    const all = [].concat(...pages);
    const body = median(all.map((l) => l.size));
    const bodyLines = all.filter((l) => Math.abs(l.size - body) < body * 0.15);
    const left = median(bodyLines.map((l) => l.x));
    const right = median(bodyLines.map((l) => l.right));
    const gaps = [];
    for (const lines of pages) for (let i = 1; i < lines.length; i++) { const g = lines[i].y - lines[i - 1].y; if (g > 0 && g < body * 4) gaps.push(g); }
    const step = median(gaps) || body * 1.3;

    // 4. Rebuild: chapters (big text or "Chapter …" lines), headings, paragraphs.
    const chapters = [];
    let ch = null, para = null, titleLine = null;
    const biggest = Math.max(...all.map((l) => l.size));
    title = String(title).replace(/\s*·\s*(Fablesmith|Writer)$/, '').trim();
    if (/^\(?(anonymous|untitled)\)?$/i.test(title)) title = '';
    const flush = () => { if (para && ch) ch.lines.push(para.replace(/\*\* \*\*/g, ' ').replace(/_ _/g, ' ')); para = null; };
    const startChapter = (t) => { flush(); ch = { title: t, lines: [] }; chapters.push(ch); };
    for (let p = 0; p < pages.length; p++) {
      const lines = pages[p];
      // A first page with only a few large lines is a title page.
      if (p === 0 && lines.length && lines.length <= 4 && lines.every((l) => l.size > body * 1.2 || lines.length <= 2)) {
        if (!title) title = lines[0].text;
        continue;
      }
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i], prev = lines[i - 1];
        // The largest words at the top of the first page are the book's title.
        if (p === 0 && !chapters.length && !para && l.size >= biggest - 0.5 && l.size > body * 1.4) {
          if (!title) title = l.text; else if (title !== l.text && i > 0 && lines[i - 1].size >= biggest - 0.5) title += ' ' + l.text;
          continue;
        }
        const big = l.size > body * 1.25;
        const centered = Math.abs((l.x + l.right) / 2 - (left + right) / 2) < body * 1.5 && (l.right - l.x) < (right - left) * 0.6;
        if ((big && (centered || l.size > body * 1.45)) || (CH_LINE.test(l.text) && (big || centered))) {
          if (ch && titleLine && prev === titleLine && Math.abs(l.size - titleLine.size) < l.size * 0.1 && !ch.lines.length && !para) ch.title += ' ' + l.text; // two-line titles
          else startChapter(l.text);
          titleLine = l;
          continue;
        }
        if (!ch) { ch = { title: '', lines: [] }; chapters.push(ch); }
        if (/^(\*\s*){3}$|^#$|^\*\s+\*\s+\*$/.test(l.text)) { flush(); ch.lines.push('* * *'); continue; }
        if (l.size > body * 1.1 && l.text.length < 90 && !/[.,;]$/.test(l.text)) { flush(); ch.lines.push('# ' + l.text); continue; }
        const bullet = /^[•◦▪–\-*]\s+/.test(l.text) || /^\d{1,3}[.)]\s+/.test(l.text);
        const indented = l.x > left + body * 0.8;
        const bigGap = prev ? l.y - prev.y > step * 1.45 : (p > 0 ? false : true);
        const prevShort = prev ? prev.right < right - body * 3 : false;
        const continuesFromLastPage = !prev && para && !/[.!?"”’)]$/.test(para.replace(/[*_]+$/, ""));
        if (!para || bullet || bigGap || ((indented || prevShort) && !continuesFromLastPage)) {
          flush();
          para = l.fmt;
        } else {
          para = /[A-Za-z]-$/.test(para) ? para.slice(0, -1) + l.fmt : para + ' ' + l.fmt;
        }
      }
    }
    flush();
    return {
      title,
      chapters: chapters.map((c, i) => ({ title: c.title || (chapters.length === 1 ? 'Chapter 1' : ''), body: c.lines.join('\n') })).filter((c) => c.title || c.body),
    };
  }

  const EXTS = ['docx', 'epub', 'txt', 'md', 'markdown', 'text', 'pdf', 'zip', 'scriv', 'fountain', 'spmd', 'fdx'];

  // ---------- Scrivener projects ----------
  // RTF to Fablesmith's plain text: paragraphs, **bold** and _italic_ kept; everything else dropped.
  const CP1252 = { 128: 8364, 130: 8218, 131: 402, 132: 8222, 133: 8230, 134: 8224, 135: 8225, 136: 710, 137: 8240, 138: 352, 139: 8249, 140: 338, 142: 381, 145: 8216, 146: 8217, 147: 8220, 148: 8221, 149: 8226, 150: 8211, 151: 8212, 152: 732, 153: 8482, 154: 353, 155: 8250, 156: 339, 158: 382, 159: 376 };
  const SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'header', 'footer', 'footnote', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'xmlnstbl', 'themedata', 'datastore', 'latentstyles', 'pgdsctbl', 'filetbl', 'revtbl', 'object', 'field', 'fldinst', 'shp', 'nonshppict', 'expandedcolortbl']);
  function rtfToText(rtf) {
    let out = '', i = 0;
    const stack = [];
    let st = { skip: false, b: false, i: false, uc: 1 };
    let open = { b: false, i: false };
    const setStyle = (b, it) => {
      // Close/open marks only around actual text.
      if (open.i && !it) { out += '_'; open.i = false; }
      if (open.b && !b) { out += '**'; open.b = false; }
      if (b && !open.b) { out += '**'; open.b = true; }
      if (it && !open.i) { out += '_'; open.i = true; }
    };
    const emit = (t) => { if (st.skip) return; setStyle(st.b, st.i); out += t; };
    const endPar = () => { if (st.skip) return; setStyle(false, false); out += '\n'; };
    let skipChars = 0;
    while (i < rtf.length) {
      const c = rtf[i];
      if (c === '{') { stack.push(st); st = Object.assign({}, st); i++; if (rtf.startsWith('\\*', i)) st.skip = true; continue; }
      if (c === '}') { st = stack.pop() || st; i++; continue; }
      if (c === '\\') {
        const n = rtf[i + 1];
        if (n === "'") { const code = parseInt(rtf.substr(i + 2, 2), 16); i += 4; if (skipChars) { skipChars--; continue; } emit(String.fromCharCode(CP1252[code] || code)); continue; }
        if (n === '\\' || n === '{' || n === '}') { emit(n); i += 2; continue; }
        if (n === '~') { emit(' '); i += 2; continue; }
        if (n === '\n' || n === '\r') { endPar(); i += 2; continue; }
        const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i, i + 40));
        if (!m) { i += 2; continue; }
        i += m[0].length;
        const w = m[1], arg = m[2] == null ? null : +m[2];
        if (SKIP.has(w)) st.skip = true;
        else if (w === 'par' || w === 'line') endPar();
        else if (w === 'tab') emit(' ');
        else if (w === 'b') st.b = arg !== 0;
        else if (w === 'i') st.i = arg !== 0;
        else if (w === 'plain') { st.b = false; st.i = false; }
        else if (w === 'uc') st.uc = arg || 0;
        else if (w === 'u') { emit(String.fromCharCode(arg < 0 ? arg + 65536 : arg)); skipChars = st.uc; }
        else if (w === 'emdash') emit('—'); else if (w === 'endash') emit('–'); else if (w === 'bullet') emit('•');
        else if (w === 'lquote') emit('‘'); else if (w === 'rquote') emit('’'); else if (w === 'ldblquote') emit('“'); else if (w === 'rdblquote') emit('”');
        continue;
      }
      if (c === '\r' || c === '\n') { i++; continue; }
      if (skipChars) { skipChars--; i++; continue; }
      emit(c); i++;
    }
    setStyle(false, false);
    return out.replace(/\*\*\*\*|__/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // files: Map of path inside the project → () => Promise<string>. Works for a zipped .scriv folder
  // or a .scriv folder picked on a computer. Draft folders become chapters; "Characters" and
  // "Places" folders become vault entries.
  async function fromScrivener(paths, readText) {
    const scrivx = paths.find((p) => /\.scrivx$/i.test(p));
    if (!scrivx) throw new Error('That isn\'t a Scrivener project (no .scrivx file inside).');
    const root = scrivx.slice(0, scrivx.lastIndexOf('/') + 1);
    const xml = new DOMParser().parseFromString(await readText(scrivx), 'application/xml');
    const title = scrivx.split('/').pop().replace(/\.scrivx$/i, '');
    async function textOf(item) {
      const uuid = item.getAttribute('UUID') || item.getAttribute('ID');
      const cands = [root + 'Files/Data/' + uuid + '/content.rtf', root + 'Files/Docs/' + uuid + '.rtf', root + 'Files/Data/' + uuid + '/content.txt'];
      for (const c of cands) if (paths.includes(c)) { const t = await readText(c); return c.endsWith('.txt') ? t : rtfToText(t); }
      return '';
    }
    const kids = (el) => { const c = [...el.children].find((x) => x.tagName === 'Children'); return c ? [...c.children].filter((x) => x.tagName === 'BinderItem') : []; };
    const titleOf = (el) => { const t = [...el.children].find((x) => x.tagName === 'Title'); return t ? t.textContent.trim() : ''; };
    async function flatten(el) { // all text inside a folder, scenes separated by scene breaks
      const parts = [];
      const own = await textOf(el); if (own.trim()) parts.push(own);
      for (const k of kids(el)) { const t = await flatten(k); if (t.trim()) parts.push(t); }
      return parts.join('\n* * *\n');
    }
    const binder = xml.getElementsByTagName('Binder')[0];
    if (!binder) throw new Error('This Scrivener project could not be read.');
    const top = [...binder.children].filter((x) => x.tagName === 'BinderItem');
    const draft = top.find((x) => x.getAttribute('Type') === 'DraftFolder') || top[0];
    const chapters = [];
    for (const k of kids(draft)) {
      if (k.getAttribute('Type') === 'Folder' && kids(k).length) chapters.push({ title: titleOf(k), body: await flatten(k) });
      else chapters.push({ title: titleOf(k), body: await flatten(k) });
    }
    const entries = [];
    for (const f of top) {
      const name = titleOf(f).toLowerCase();
      const type = /character|people|cast/.test(name) ? 'character' : /place|location|setting|world/.test(name) ? 'place' : null;
      if (!type) continue;
      for (const k of kids(f)) entries.push({ title: titleOf(k), type, body: await flatten(k) });
    }
    return { title, chapters, entries };
  }
  async function readScrivenerZip(bytes) {
    const z = await unzip(bytes);
    const names = z.names.filter((n) => !n.startsWith('__MACOSX/'));
    return fromScrivener(names, (n) => z.read(n));
  }

  async function read(name, bytes) {
    const ext = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1];
    const kind = (ext || '').toLowerCase();
    const base = String(name || 'Untitled').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
    const isZip = bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    let out;
    if (kind === 'fountain' || kind === 'spmd') {
      const text = new TextDecoder().decode(bytes);
      const m = /^title\s*:\s*(.+)$/im.exec(text.split(/\n\s*\n/)[0] || '');
      out = { title: m ? m[1].trim() : '', chapters: [{ title: 'Script', body: Script.serialize(Script.parse(text)) }], kind: 'screenplay' };
    } else if (kind === 'fdx') {
      const f = Script.fromFdx(new TextDecoder().decode(bytes));
      out = { title: f.title === f.title.toUpperCase() ? f.title.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()) : f.title, chapters: [{ title: 'Script', body: Script.serialize(f.els) }], kind: 'screenplay' };
    } else if (kind === 'zip' || kind === 'scriv') out = await readScrivenerZip(bytes);
    else if (kind === 'docx' || (isZip && !kind)) out = await fromDocx(bytes);
    else if (kind === 'epub') out = await fromEpub(bytes);
    else if (kind === 'pdf' || (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)) out = await fromPdf(bytes);
    else if (kind === 'md' || kind === 'markdown') out = { title: '', chapters: fromText(new TextDecoder().decode(bytes), true) };
    else if (kind === 'txt' || kind === 'text' || !isZip) out = { title: '', chapters: fromText(new TextDecoder().decode(bytes), false) };
    else throw new Error('Fablesmith can open Word (.docx), PDF, ePub, text and Markdown files.');
    out.title = (out.title || '').trim() || base;
    if (!out.chapters.length) out.chapters = [{ title: 'Chapter 1', body: '' }];
    return out;
  }

  self.Books = { fixed, epub, read, EXTS, fromScrivener, rtfToText };
})();
