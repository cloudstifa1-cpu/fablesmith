// Makes a Word file (.docx) from a book, entirely on the phone.
// Uses the book's page setup (font, size, spacing, margins, page size, border,
// page numbers) and turns list/heading/quote markings into real Word formatting.
// Exposes a global `Docx` with build(book, chapters) -> Uint8Array.
(function () {
  'use strict';

  // ---- Minimal ZIP writer (stored, no compression) ----
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

  function zip(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    for (const [name, text] of files) {
      const nameB = enc.encode(name), data = typeof text === 'string' ? enc.encode(text) : text, crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
      head.setUint16(8, 0, true); head.setUint16(10, 0, true); head.setUint16(12, 0x21, true);
      head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
      head.setUint16(26, nameB.length, true); head.setUint16(28, 0, true);
      parts.push(new Uint8Array(head.buffer), nameB, data);
      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true);
      cd.setUint16(10, 0, true); cd.setUint16(12, 0, true); cd.setUint16(14, 0x21, true);
      cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true);
      cd.setUint16(28, nameB.length, true); cd.setUint32(42, offset, true);
      central.push(new Uint8Array(cd.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    }
    const cdSize = central.reduce((n, p) => n + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
    let pos = 0;
    for (const p of all) { out.set(p, pos); pos += p.length; }
    return out;
  }

  // ---- Word document ----
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const tw = (inches) => Math.round(inches * 1440); // Word measures in twentieths of a point
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';

  // While making a review copy: suggested changes stay as Word tracked changes, and notes become
  // Word comments. Comment start/end points ride inside the text as private characters.
  let review = null;
  const C_START = '\uE000', C_END = '\uE001', C_ID = 0xE100;
  const SENT_RE = /([\uE000\uE001])([\uE100-\uEFFF])/;
  function runsXml(text) {
    return Fmt.runs(text, { track: !!review }).map((r) => {
      const fmt = r.b || r.i || r.u || r.s ? '<w:rPr>' + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + (r.s ? '<w:strike/>' : '') + (r.u ? '<w:u w:val="single"/>' : '') + '</w:rPr>' : '';
      const one = (t) => {
        if (!t) return '';
        // Footnote marks (made by fnTokens) become real Word footnotes.
        if (!r.del && /\u0001\d+\u0002/.test(t)) return t.split(/(\u0001\d+\u0002)/).map((part) => { const m = /^\u0001(\d+)\u0002$/.exec(part); return m ? '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="' + m[1] + '"/></w:r>' : one(part); }).join('');
        if (r.del) return '<w:del w:id="' + (review.rev++) + '" w:author="' + esc(review.author) + '" w:date="' + review.date + '"><w:r>' + fmt + '<w:delText xml:space="preserve">' + esc(t) + '</w:delText></w:r></w:del>';
        const run = '<w:r>' + fmt + '<w:t xml:space="preserve">' + esc(t) + '</w:t></w:r>';
        return r.ins ? '<w:ins w:id="' + (review.rev++) + '" w:author="' + esc(review.author) + '" w:date="' + review.date + '">' + run + '</w:ins>' : run;
      };
      if (!review) return one(r.t);
      // split() with groups gives: text, mark, id, text, mark, id, …
      const parts = r.t.split(SENT_RE);
      let out = '';
      for (let k = 0; k < parts.length; k++) {
        if (k % 3 === 0) out += one(parts[k]);
        else if (k % 3 === 1) {
          const cid = parts[k + 1].charCodeAt(0) - C_ID;
          out += parts[k] === C_START ? '<w:commentRangeStart w:id="' + cid + '"/>'
            : '<w:commentRangeEnd w:id="' + cid + '"/><w:r><w:commentReference w:id="' + cid + '"/></w:r>';
          k++;
        }
      }
      return out;
    }).join('');
  }
  // Put comment markers around each note's words in a chapter (the first place they appear).
  function markNotes(body, notes) {
    if (!review || !notes || !notes.length) return body;
    const spots = [];
    for (const n of notes) {
      if (!n || !n.note) continue;
      let s = n.text ? body.indexOf(n.text) : -1;
      if (s < 0) continue;
      let e = s + n.text.length;
      // Keep the start after a line's own marking (# , > , bullets) so the line keeps its kind.
      if (s === 0 || body[s - 1] === '\n') { const pre = /^(#{1,2}\s+|><\s?|>\s?|\s*[\u2022\u25e6\u25aa\u2013\u27a4\u2713\u2610\u2611*-]\s+|\s*\w{1,3}[.)]\s+)/.exec(body.slice(s, e)); if (pre) s += pre[0].length; }
      if (e <= s) continue;
      const cid = review.comments.length;
      review.comments.push({ id: cid, author: n.author || review.author, text: n.note, at: n.at });
      spots.push({ at: s, mark: C_START + String.fromCharCode(C_ID + cid) }, { at: e, mark: C_END + String.fromCharCode(C_ID + cid) });
    }
    spots.sort((a, b) => b.at - a.at || (a.mark[0] === C_END ? 1 : -1));
    for (const p of spots) body = body.slice(0, p.at) + p.mark + body.slice(p.at);
    return body;
  }
  function commentsXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      review.comments.map((c) => '<w:comment w:id="' + c.id + '" w:author="' + esc(c.author || 'Author') + '" w:date="' + (c.at ? new Date(c.at).toISOString().replace(/\.\d+Z$/, 'Z') : review.date) + '" w:initials="' + esc((c.author || 'A').split(/\s+/).map((w) => w[0] || '').join('').slice(0, 3)) + '">' +
        String(c.text).split('\n').map((l) => '<w:p>' + plainRun(l) + '</w:p>').join('') + '</w:comment>').join('') + '</w:comments>';
  }
  function para(style, inner, extra) {
    return '<w:p><w:pPr><w:pStyle w:val="' + style + '"/>' + (extra || '') + '</w:pPr>' + inner + '</w:p>';
  }

  function blockXml(b) {
    switch (b.kind) {
      case 'h1': return para('Heading2', runsXml(b.text));
      case 'h2': return para('Heading3', runsXml(b.text));
      case 'center': return para('NoIndent', runsXml(b.text), '<w:jc w:val="center"/>');
      case 'quote': return para('Quote', runsXml(b.text));
      case 'pic': return pictureXml(b);
      case 'break': return para('SceneBreak', '<w:r><w:t xml:space="preserve">' + esc(ornamentText) + '</w:t></w:r>');
      case 'item': {
        const left = 360 + b.level * 360 + 360;
        return para('ListPara', '<w:r><w:t xml:space="preserve">' + esc(b.mark) + '</w:t></w:r><w:r><w:tab/></w:r>' + runsXml(b.text),
          '<w:tabs><w:tab w:val="left" w:pos="' + left + '"/></w:tabs><w:ind w:left="' + left + '" w:hanging="360"/>');
      }
      default: return para('Normal', runsXml(b.text));
    }
  }

  // The rows of one table (Fmt.parse gives a table as rows one after another).
  function tableXml(rows, style, width) {
    const cols = rows[0].group.cols, w = Math.floor(width * 1440 / cols);
    const side = (k) => '<w:' + k + ' w:val="single" w:sz="4" w:space="0" w:color="auto"/>';
    return '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(side).join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' +
      ('<w:gridCol w:w="' + w + '"/>').repeat(cols) + '</w:tblGrid>' +
      rows.map((r) => '<w:tr>' + (r.head ? '<w:trPr><w:tblHeader/></w:trPr>' : '') + Array.from({ length: cols }, (_, i) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/></w:tcPr>' +
        para(style, runsXml((r.head && r.cells[i] ? '**' + r.cells[i].replace(/\*\*/g, '') + '**' : r.cells[i]) || ''), '<w:spacing w:line="240" w:lineRule="auto"/>') + '</w:tc>').join('') + '</w:tr>').join('') +
      '</w:tbl>' + para(style, '', '<w:spacing w:line="240" w:lineRule="auto"/>');
  }
  // Blocks with each table's rows gathered: { kind: 'table', rows }.
  function withTables(blocks) {
    const out = [];
    for (const b of blocks) {
      if (b.kind !== 'row') out.push(b);
      else if (b.first) out.push({ kind: 'table', rows: [b], text: '' });
      else out[out.length - 1].rows.push(b);
    }
    return out;
  }

  const plainRun = (t) => '<w:r><w:t xml:space="preserve">' + esc(t) + '</w:t></w:r>';
  // Footnotes for the document being made: [^text] -> a token in the text, the text kept here.
  let fnNotes = [];
  const fnTokens = (body) => String(body || '').replace(Fmt.FN_RE, (m, t) => { fnNotes.push(t.trim()); return '\u0001' + fnNotes.length + '\u0002'; });
  function footnotesXml() {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ' + W + '>' +
      '<w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote>' +
      '<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>' +
      fnNotes.map((t, i) => '<w:footnote w:id="' + (i + 1) + '"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r>' +
        plainRun(' ') + runsXml(t) + '</w:p></w:footnote>').join('') + '</w:footnotes>';
  }
  let ornamentText = '*   *   *'; // the scene break mark from the book design (set per document)
  // Pictures: opts.pics is a Map(lower-case name -> { src (data URL), w, h }); media collects the files.
  let pics = null, media = [], pageWidthIn = 5, textHeightIn = 7, paperW = 8.5, paperH = 11;
  // Words on top of a picture: a Word text box. x, y, w, h in EMU; `from` is what x and y are measured from.
  const LOOK_BOX = { '': ['FFFFFF', 86000, '111111'], dark: ['0F0F14', 78000, 'FFFFFF'], none: ['', 0, '111111'], shadow: ['', 0, 'FFFFFF'] };
  function wordsBox(b, id, x, y, w, h, from) {
    const [bg, alpha, ink] = LOOK_BOX[b.look || ''] || LOOK_BOX[''];
    const glow = b.look === 'shadow' ? '<w14:shadow w14:blurRad="50800" w14:dist="19050" w14:dir="2700000" w14:sx="100000" w14:sy="100000" w14:kx="0" w14:ky="0" w14:algn="tl"><w14:srgbClr w14:val="000000"/></w14:shadow>' : '';
    const runs = runsXml(b.caption).replace(/<w:r>(?!<w:rPr>)/g, '<w:r><w:rPr></w:rPr>').replace(/(<w:u [^>]*\/>)?<\/w:rPr>/g, (x, u) => '<w:color w:val="' + ink + '"/><w:sz w:val="28"/>' + (u || '') + glow + '</w:rPr>');
    return '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" Requires="wps"><w:drawing>' +
      '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="' + (2000 + id) + '" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>' +
      '<wp:positionH relativeFrom="' + from[0] + '"><wp:posOffset>' + Math.round(x) + '</wp:posOffset></wp:positionH><wp:positionV relativeFrom="' + from[1] + '"><wp:posOffset>' + Math.round(y) + '</wp:posOffset></wp:positionV>' +
      '<wp:extent cx="' + Math.round(w) + '" cy="' + Math.round(h) + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="' + (9000 + id) + '" name="Fablesmith words ' + id + '"/><wp:cNvGraphicFramePr/>' +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + Math.round(w) + '" cy="' + Math.round(h) + '"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>' +
      (bg ? '<a:solidFill><a:srgbClr val="' + bg + '"><a:alpha val="' + alpha + '"/></a:srgbClr></a:solidFill>' : '<a:noFill/>') + '<a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent><w:p><w:pPr><w:pStyle w:val="NoIndent"/><w:spacing w:line="260" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs + '</w:p></w:txbxContent></wps:txbx>' +
      '<wps:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720" anchor="ctr"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent>';
  }
  // How big the box should be for its words, in EMU: at most `max` wide, about 7 characters an inch at 14 pt.
  function boxSize(text, max) {
    const chars = String(text).length, wIn = Math.min(max / 914400, Math.max(1.2, chars / 9 + 0.4)), lines = Math.ceil(chars / Math.max(8, (wIn - 0.25) * 9.5));
    return [wIn * 914400, (lines * 0.27 + 0.18) * 914400];
  }
  function boxSpot(b, W, H, bw, bh) {
    const cx = (b.spot ? b.spot.x : 50) / 100 * W, cy = b.spot ? b.spot.y / 100 * H : b.over === 'top' ? H * 0.05 + bh / 2 : H * 0.95 - bh / 2;
    return [Math.max(0, Math.min(W - bw, cx - bw / 2)), Math.max(0, Math.min(H - bh, cy - bh / 2))];
  }
  const boxed = (x) => '<w:r>' + x + '</w:r>';
  function pictureXml(b) {
    const p = pics && pics.get(Fmt.picKey(b));
    const m = p && /^data:(image\/(png|jpe?g));base64,(.*)$/.exec(p.src);
    if (!m) return para('Caption', plainRun('[Picture: ' + b.name + ']'));
    const n = media.length + 1, ext = m[2] === 'png' ? 'png' : 'jpeg';
    const bin = atob(m[3]), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    media.push({ name: 'image' + n + '.' + ext, bytes, rid: 'rIdImg' + n });
    // fit the text width, at most 4.5 inches tall (Large, as before); other picture-book sizes scale that box,
    // and a whole-page picture fills the text area on a page of its own
    const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
    if (b.size === 'edge' || b.size === 'spread') {
      // The whole sheet: a picture behind the text, pinned to the page's corner and cropped to fill it;
      // the caption's words sit on top (at the top, or pushed to the bottom), then a new page.
      // Two facing pages: the picture is cropped for two pages side by side, then its left half goes on
      // one page and its right half on the next. The two pages are a section of their own that starts on an
      // even (left-hand) page: documentXml turns \uE100 … \uE101 into that section.
      const W = Math.round(paperW * 914400), H = Math.round(paperH * 914400), two = b.size === 'spread';
      const ar = p.w / p.h, pr = paperW * (two ? 2 : 1) / paperH;
      const cut = { l: 0, r: 0, t: 0, b: 0 };
      if (ar > pr) cut.l = cut.r = Math.round((1 - pr / ar) / 2 * 100000); else cut.t = cut.b = Math.round((1 - ar / pr) / 2 * 100000);
      const rect = (c) => (c.l || c.r || c.t || c.b) ? '<a:srcRect' + ['l', 't', 'r', 'b'].filter((k) => c[k]).map((k) => ' ' + k + '="' + c[k] + '"').join('') + '/>' : '';
      const mid = Math.round((100000 - cut.l - cut.r) / 2);
      const over = b.over || 'bottom';
      const before = over === 'bottom' ? Math.max(0, Math.round((textHeightIn - 1.2) * 1440)) : 0;
      const put = b.caption && (b.spot || b.look || two), onR = two && b.spot && b.spot.x >= 50; // a text box when it was dragged, styled, or on two pages
      let box = '';
      if (put) {
        const q = two && b.spot ? Object.assign({}, b, { spot: { x: (b.spot.x - (onR ? 50 : 0)) * 2, y: b.spot.y } }) : b, [bw, bh] = boxSize(b.caption, W * 0.64), [x, y] = boxSpot(q, W, H, bw, bh);
        box = boxed(wordsBox(b, n, x, y, bw, bh, ['page', 'page']));
      }
      const anchor = (id, c, extra) => '<w:p><w:pPr><w:pStyle w:val="Picture"/><w:pageBreakBefore/></w:pPr><w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="0" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1">' +
        '<wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV>' +
        '<wp:extent cx="' + W + '" cy="' + H + '"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/>' +
        '<wp:docPr id="' + id + '" name="Picture ' + id + '" descr="' + esc(b.caption || b.name) + '" title="' + esc(Fmt.picLineOf(b)) + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="' + A + '" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
        '<a:graphic xmlns:a="' + A + '"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
        '<pic:nvPicPr><pic:cNvPr id="' + id + '" name="image' + n + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg' + n + '"/>' + rect(c) + '<a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + W + '" cy="' + H + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>' + (extra || '') + '</w:p>';
      const words = b.caption && !put ? '<w:p><w:pPr><w:pStyle w:val="Caption"/><w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/><w:spacing w:before="' + before + '"/><w:jc w:val="center"/></w:pPr>' + runsXml(b.caption) + '</w:p>' : '';
      if (!two) return anchor(n, cut, box) + words + '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      return '\uE100' + anchor(n, Object.assign({}, cut, { r: cut.r + mid }), onR ? '' : box) + anchor(n + 5000, Object.assign({}, cut, { l: cut.l + mid }), onR ? box : '') + '\uE101';
    }
    const S = Fmt.PIC_SIZES[b.size] || Fmt.PIC_SIZES.large, whole = b.size === 'page', fresh = whole || b.size === 'half';
    const boxH = whole ? Math.max(1, textHeightIn - (b.caption ? 0.5 : 0.1)) : 4.5 * S.h / 0.62;
    const k = Math.min(pageWidthIn * S.w * 914400 / p.w, boxH * 914400 / p.h);
    const cx = Math.round(p.w * k), cy = Math.round(p.h * k);
    const dims = '<wp:extent cx="' + cx + '" cy="' + cy + '"/>', name = '<wp:docPr id="' + n + '" name="Picture ' + n + '" descr="' + esc(b.caption || b.name) + '" title="' + esc(Fmt.picLineOf(b)) + '"/>';
    const inner = '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="' + A + '" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic xmlns:a="' + A + '"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:nvPicPr><pic:cNvPr id="' + n + '" name="image' + n + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg' + n + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>';
    if (b.side && /^(small|medium)$/.test(b.size)) { // the text runs around it
      return '<w:p><w:pPr><w:pStyle w:val="NoIndent"/><w:spacing w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:drawing><wp:anchor distT="45720" distB="91440" distL="' + (b.side === 'right' ? 152400 : 0) + '" distR="' + (b.side === 'left' ? 152400 : 0) + '" simplePos="0" relativeHeight="' + n + '" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/>' +
        '<wp:positionH relativeFrom="margin"><wp:align>' + b.side + '</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV>' + dims + '<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapSquare wrapText="bothSides"/>' + name + inner + '</wp:anchor></w:drawing></w:r></w:p>';
    }
    const on = b.caption && b.over; // the words go on the picture, in a text box
    let box = '';
    if (on) { const [bw, bh] = boxSize(b.caption, cx * 0.88), [x, y] = boxSpot(b, cx, cy, bw, bh); box = boxed(wordsBox(b, n, (pageWidthIn * 914400 - cx) / 2 + x, y + 76200, bw, bh, ['column', 'paragraph'])); }
    return '<w:p><w:pPr><w:pStyle w:val="Picture"/>' + (fresh ? '<w:pageBreakBefore/>' : '') + '</w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' + dims + name + inner + '</wp:inline></w:drawing></w:r>' + box + '</w:p>' +
      (b.caption && !on ? para('Caption', runsXml(b.caption)) : '') +
      (whole ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : '');   // what follows starts on a new page
  }
  // Book design: the chapter's first paragraph with a drop cap and/or small capitals.
  function openingXml(b, s) {
    const o = (s.dropCap || s.smallCaps) && !/^[*_{]/.test(b.text) ? Fmt.opening(b.text) : null;
    if (!o || b.text.slice(0, o.len).indexOf('[') >= 0) return null;
    const sz = Math.round(s.size * 2), line = Math.round(240 * s.spacing), lines = s.spacing >= 1.5 ? 2 : 3;
    let out = '';
    let lead = o.lead + o.letter;
    if (s.dropCap) {
      out += '<w:p><w:pPr><w:pStyle w:val="NoIndent"/><w:framePr w:dropCap="drop" w:lines="' + lines + '" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/>' +
        '<w:spacing w:after="0" w:line="' + line * lines + '" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:position w:val="-4"/><w:sz w:val="' + Math.round(sz * lines * 1.6) + '"/></w:rPr><w:t>' + esc(lead) + '</w:t></w:r></w:p>';
      lead = '';
    }
    const rest = s.smallCaps && o.rest ? '<w:r><w:rPr><w:smallCaps/></w:rPr><w:t xml:space="preserve">' + esc(o.rest) + '</w:t></w:r>' : (o.rest ? plainRun(o.rest) : '');
    return out + para('NoIndent', (lead ? plainRun(lead) : '') + rest + runsXml(b.text.slice(o.len)));
  }
  const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';

  function documentXml(book, chapters, s) {
    const p = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    const d = Fmt.details(book);
    const article = book.kind === 'article';
    let body = para('Title', runsXml(book.title || 'Untitled book'));
    if (d.subtitle) body += para('Subtitle', plainRun(d.subtitle));
    if (d.author) body += para('Byline', plainRun(article ? 'By ' + d.author : d.author));
    const cr = Fmt.copyrightLines(book);
    if (cr.length) { body += pageBreak + para('Spacer', '') + cr.map((l) => para('Small', plainRun(l))).join(''); }
    if (d.dedication.trim()) body += pageBreak + d.dedication.split('\n').map((l, i) => para('Dedication', plainRun(l), i === 0 ? '<w:spacing w:before="2880"/>' : '')).join('');
    chapters = chapters.concat(Fmt.backMatter(book));
    ornamentText = Fmt.ornament(s);
    const nums = Fmt.chapterNumbers(chapters);
    chapters.forEach((c, i) => {
      // A part: its own title page.
      if (c.part) { body += para('PartTitle', runsXml(c.title || 'Part'), '<w:pageBreakBefore/>'); return; }
      const newPage = s.chapterNewPage || i === 0 || (chapters[i - 1] && chapters[i - 1].part) ? '<w:pageBreakBefore/>' : '';
      const label = article || c.back ? '' : Fmt.chapterLabel(s, nums.get(c.id));
      if (!article && label) body += para('ChapterLabel', plainRun(label), newPage);
      if (!article && s.theme === 'fantasy') body += para('ChapterOrnament', plainRun('❦'), label ? '' : newPage);
      if (!article) body += para('Heading1', runsXml(c.title || 'Chapter ' + (i + 1)), label || s.theme === 'fantasy' ? '' : newPage);
      let afterBreak = true, opening = !article;
      for (const b of withTables(Fmt.parse(fnTokens(markNotes(c.body, review && review.notes && review.notes.get(c.id))), { track: !!review }))) {
        if (b.kind === 'table') { body += tableXml(b.rows, 'NoIndent', p.w - 2 * s.margin); afterBreak = true; opening = false; continue; }
        // First paragraph after a heading or scene break is not indented (book convention).
        const fancy = opening && b.kind === 'p' && !review ? openingXml(b, s) : null;
        body += fancy || (b.kind === 'p' && afterBreak ? para('NoIndent', runsXml(b.text)) : blockXml(b));
        afterBreak = b.kind !== 'p' && b.kind !== 'item' && b.kind !== 'quote';
        opening = false;
      }
    });
    const border = s.border ? '<w:pgBorders w:offsetFrom="text"><w:top w:val="single" w:sz="6" w:space="24" w:color="000000"/><w:left w:val="single" w:sz="6" w:space="24" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:space="24" w:color="000000"/><w:right w:val="single" w:sz="6" w:space="24" w:color="000000"/></w:pgBorders>' : '';
    const m = tw(s.margin);
    // Printed books: Word's "mirror margins" plus a gutter on the inside edge, sized by page count.
    const g = s.print ? tw(Fmt.gutterFor(Fmt.estimatePages(s, chapters.reduce((n, c) => n + c.body.split(/\s+/).length, 0)))) : 0;
    // Each section ends with its settings; `type` says how that section starts.
    const sect = (type, first) => '<w:sectPr>' + (s.pageNumbers ? '<w:footerReference w:type="default" r:id="rId2"/>' : '') + (type ? '<w:type w:val="' + type + '"/>' : '') +
      '<w:pgSz w:w="' + tw(p.w) + '" w:h="' + tw(p.h) + '"/>' +
      '<w:pgMar w:top="' + m + '" w:right="' + m + '" w:bottom="' + m + '" w:left="' + m + '" w:header="' + Math.round(m / 2) + '" w:footer="' + Math.round(m / 2) + '" w:gutter="' + g + '"/>' +
      border + (first ? '<w:titlePg/>' : '') + '</w:sectPr>';
    const end = (x) => '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>' + x + '</w:pPr></w:p>';
    let first = true;
    body = body.replace(/\uE100([\s\S]*?)\uE101/g, (x, two) => { const was = first; first = false; return end(sect('nextPage', was)) + two + end(sect('evenPage', false)); });
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + body + sect(first ? '' : 'nextPage', first) + '</w:body></w:document>';
  }

  // Chapter titles in the chosen book design.
  function heading1(s, sz) {
    const t = s.theme || 'classic';
    const before = s.chapterLabel && s.chapterLabel !== 'none' || t === 'fantasy' ? 0 : t === 'minimal' ? 2880 : 1440;
    const rpr = t === 'elegant' ? '<w:i/><w:sz w:val="' + Math.round(sz * 1.5) + '"/>' : t === 'minimal' ? '<w:sz w:val="' + Math.round(sz * 1.15) + '"/>'
      : t === 'modern' ? '<w:b/><w:caps/><w:spacing w:val="20"/><w:sz w:val="' + Math.round(sz * 1.15) + '"/>' : t === 'fantasy' ? '<w:b/><w:sz w:val="' + Math.round(sz * 1.6) + '"/>' : '<w:b/><w:sz w:val="' + Math.round(sz * 1.3) + '"/>';
    const rule = t === 'elegant' ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="6" w:color="auto"/></w:pBdr>' : '';
    return '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="NoIndent"/><w:pPr><w:keepNext/>' + rule + '<w:spacing w:before="' + before + '" w:after="480"/><w:ind w:firstLine="0"/>' +
      '<w:jc w:val="' + (t === 'modern' ? 'left' : 'center') + '"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>' + rpr + '</w:rPr></w:style>';
  }
  function stylesXml(s) {
    const f = (Fmt.FONTS[s.font] || Fmt.FONTS.times).word;
    const sz = Math.round(s.size * 2);
    const line = Math.round(240 * 1.15 * s.spacing / 1.15); // Word: 240 = single, 360 = 1.5, 480 = double
    const ind = s.indent ? '<w:ind w:firstLine="720"/>' : '<w:spacing w:after="' + Math.round(s.size * 10) + '"/>';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + f + '" w:hAnsi="' + f + '" w:cs="' + f + '" w:eastAsia="' + f + '"/><w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="' + line + '" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr>' + ind + '</w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="NoIndent"><w:name w:val="No Indent"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="ListPara"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720" w:right="720" w:firstLine="0"/><w:spacing w:before="120" w:after="120"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="SceneBreak"><w:name w:val="Scene Break"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="3600"/></w:pPr><w:rPr><w:sz w:val="' + Math.round(sz * 1.75) + '"/></w:rPr></w:style>' +
      heading1(s, sz) +
      '<w:style w:type="paragraph" w:styleId="ChapterLabel"><w:name w:val="Chapter Label"/><w:basedOn w:val="Normal"/><w:next w:val="Heading1"/><w:pPr><w:keepNext/><w:jc w:val="' + (s.theme === 'modern' ? 'left' : 'center') + '"/><w:ind w:firstLine="0"/><w:spacing w:before="1440" w:after="240"/></w:pPr><w:rPr>' + (s.theme === 'modern' ? '<w:sz w:val="' + Math.round(sz * 3) + '"/>' : '<w:caps/><w:spacing w:val="40"/><w:sz w:val="' + Math.round(sz * 0.85) + '"/>') + '</w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="ChapterOrnament"><w:name w:val="Chapter Ornament"/><w:basedOn w:val="Normal"/><w:next w:val="Heading1"/><w:pPr><w:keepNext/><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="1200" w:after="120"/></w:pPr><w:rPr><w:sz w:val="' + Math.round(sz * 1.5) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Picture"><w:name w:val="Picture"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="240"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr><w:rPr><w:i/><w:sz w:val="' + Math.round(sz * 0.85) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60" w:line="240" w:lineRule="auto"/><w:ind w:firstLine="0"/></w:pPr><w:rPr><w:sz w:val="' + Math.round(sz * 0.8) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="PartTitle"><w:name w:val="Part Title"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="4320"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr>' + (s.theme === 'elegant' ? '<w:i/>' : s.theme === 'minimal' ? '' : '<w:b/>') + (s.theme === 'modern' ? '<w:caps/>' : '') + '<w:sz w:val="' + Math.round(sz * 1.8) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="NoIndent"/><w:pPr><w:keepNext/><w:ind w:firstLine="0"/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="' + Math.round(sz * 1.15) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="NoIndent"/><w:pPr><w:keepNext/><w:ind w:firstLine="0"/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:i/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="240"/></w:pPr><w:rPr><w:i/><w:sz w:val="' + Math.round(sz * 1.2) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Byline"><w:name w:val="Byline"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="1440"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Spacer"><w:name w:val="Spacer"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/><w:spacing w:before="7200"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Small"><w:name w:val="Small"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="0"/><w:spacing w:line="276" w:lineRule="auto" w:after="120"/></w:pPr><w:rPr><w:sz w:val="' + Math.round(sz * 0.8) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Dedication"><w:name w:val="Dedication"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr></w:style>' +
      '</w:styles>';
  }

  const FOOTER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>' +
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';

  // Put a Word file together. parts: document, styles, settings, and a footer or header.
  // Word wants the settings inside a paragraph's <w:pPr> in a fixed order; put them in that order.
  const PPR_ORDER = ['pStyle', 'keepNext', 'keepLines', 'pageBreakBefore', 'framePr', 'widowControl', 'numPr', 'suppressLineNumbers', 'pBdr', 'shd', 'tabs',
    'suppressAutoHyphens', 'kinsoku', 'wordWrap', 'overflowPunct', 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'bidi', 'adjustRightInd', 'snapToGrid',
    'spacing', 'ind', 'contextualSpacing', 'mirrorIndents', 'suppressOverlap', 'jc', 'textDirection', 'textAlignment', 'textboxTightWrap', 'outlineLvl', 'divId', 'cnfStyle', 'rPr', 'sectPr', 'pPrChange'];
  function orderPPr(xml) {
    return xml.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/g, (all, inner) => {
      const parts = [];
      const re = /<w:(\w+)\b[^>]*?(?:\/>|>[\s\S]*?<\/w:\1>)/g;
      let m, used = 0;
      while ((m = re.exec(inner))) { parts.push({ name: m[1], xml: m[0], i: parts.length }); used += m[0].length; }
      if (used !== inner.length) return all; // something unexpected: leave it as it was
      const rank = (n) => { const k = PPR_ORDER.indexOf(n); return k < 0 ? 99 : k; };
      parts.sort((x, y) => rank(x.name) - rank(y.name) || x.i - y.i);
      return '<w:pPr>' + parts.map((x) => x.xml).join('') + '</w:pPr>';
    });
  }
  function pack(doc, styles, settings, hf, comments) {
    doc = orderPPr(doc); styles = orderPPr(styles);
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      (fnNotes.length ? '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/>' : '') +
      media.map((f) => '<Relationship Id="' + f.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + f.name + '"/>').join('') +
      (comments ? '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>' : '') +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/' + hf.kind + '" Target="' + hf.kind + '1.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/' + hf.kind + '1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' + hf.kind + '+xml"/>' +
        (fnNotes.length ? '<Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/>' : '') +
        (comments ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' : '') + '</Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/_rels/document.xml.rels', rels],
      ['word/document.xml', doc],
      ['word/styles.xml', styles],
      ['word/settings.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' + settings +
        (fnNotes.length ? '<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr>' : '') + '</w:settings>'],
      ['word/' + hf.kind + '1.xml', hf.xml],
    ].concat(comments ? [['word/comments.xml', comments]] : []).concat(fnNotes.length ? [['word/footnotes.xml', orderPPr(footnotesXml())]] : []).concat(media.map((f) => ['word/media/' + f.name, f.bytes])));
  }

  // A plain letter or a synopsis: one block of text, Times 12, 1-inch margins, with a heading line.
  function letter(text, opts) {
    opts = opts || {};
    fnNotes = [];
    const s = Object.assign({}, Fmt.DEFAULTS, { font: 'times', size: 12, spacing: opts.double ? 2 : 1, indent: false, margin: 1, page: 'letter', pageNumbers: false, border: false, print: false });
    let body = '';
    if (opts.header) body += para('NoIndent', plainRun(opts.header), '<w:jc w:val="right"/><w:spacing w:after="240"/>');
    if (opts.title) body += para('NoIndent', '<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">' + esc(opts.title) + '</w:t></w:r>', '<w:jc w:val="center"/><w:spacing w:after="240"/>');
    for (const l of String(text || '').replace(/\r/g, '').split('\n')) body += para('Normal', l.trim() ? runsXml(l) : '', opts.double ? '' : '<w:spacing w:after="0"/>');
    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
    return pack(doc, stylesXml(s), '', { kind: 'footer', xml: FOOTER });
  }

  // opts.review = { author, notes: Map(chapter id -> notes) }: a copy for an editor or beta reader,
  // with your notes as comments, suggested changes still tracked, and Track Changes switched on.
  function build(book, chapters, opts) {
    const s = Fmt.settings(book);
    const r = opts && opts.review;
    review = r ? { author: r.author || 'Author', notes: r.notes || new Map(), rev: 1, comments: [], date: new Date().toISOString().replace(/\.\d+Z$/, 'Z') } : null;
    pics = (opts && opts.pics) || null; media = []; fnNotes = [];
    const P = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    pageWidthIn = Math.max(2, P.w - 2 * s.margin - (s.print ? 0.5 : 0));
    textHeightIn = Math.max(2, P.h - 2 * s.margin - 0.6);   // room left for the page number
    paperW = P.w; paperH = P.h;
    try {
      const doc = documentXml(book, chapters, s);
      const comments = review && review.comments.length ? commentsXml() : null;
      return pack(doc, stylesXml(s), (s.print ? '<w:mirrorMargins/>' : '') + (review ? '<w:trackRevisions/>' : ''), { kind: 'footer', xml: FOOTER }, comments);
    } finally { review = null; pics = null; media = []; }
  }

  // ---- Standard manuscript format (what literary agents and publishers ask for) ----
  // Times New Roman 12, double spaced, 1-inch margins, a header "Surname / TITLE / page" on every
  // page but the first, a title page with contact details and word count, chapters starting a
  // third of the way down a new page, and "#" for scene breaks.
  function manuscript(book, chapters, opts) {
    fnNotes = [];
    const d = Fmt.details(book);
    const author = (opts && opts.author) || d.author || '';
    const surname = author.trim().split(/\s+/).pop() || 'Author';
    const keyword = (book.title || 'Untitled').toUpperCase().split(/\s+/).filter((w) => !/^(THE|A|AN|OF)$/.test(w)).slice(0, 3).join(' ') || 'UNTITLED';
    chapters = chapters.map((c) => (Fmt.hasChanges(c.body) ? Object.assign({}, c, { body: Fmt.accept(c.body) }) : c));
    const words = chapters.reduce((n, c) => n + (c.body.replace(/\[DESCRIBE[^\]]*\]/g, ' ').trim() ? c.body.replace(/\[DESCRIBE[^\]]*\]/g, ' ').trim().split(/\s+/).length : 0), 0);
    const article = !!(opts && opts.article);
    // Books round to the nearest thousand; editors want an article's count closer (nearest hundred, or ten when short).
    const rounded = article ? (words < 1000 ? Math.max(10, Math.round(words / 10) * 10) : Math.round(words / 100) * 100)
      : words < 1000 ? Math.max(100, Math.round(words / 100) * 100) : Math.round(words / 1000) * 1000;
    const contact = (d.contact || author).split('\n').filter((l) => l.trim());
    const font = opts && opts.courier ? 'Courier New' : 'Times New Roman';
    const single = '<w:spacing w:line="240" w:lineRule="auto"/>';
    let body = '';
    // Title page: contact top left, word count top right, title and byline halfway down.
    body += '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="4680"/><w:gridCol w:w="4680"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="4680" w:type="dxa"/></w:tcPr>' +
      (contact.length ? contact.map((l) => para('Plain', plainRun(l), single)).join('') : para('Plain', '', single)) +
      '</w:tc><w:tc><w:tcPr><w:tcW w:w="4680" w:type="dxa"/></w:tcPr>' + para('Plain', plainRun('About ' + rounded.toLocaleString('en-US') + ' words'), single + '<w:jc w:val="right"/>') +
      (article && d.rights ? para('Plain', plainRun(d.rights), single + '<w:jc w:val="right"/>') : '') + '</w:tc></w:tr></w:tbl>';
    // An article starts on the first page, a third of the way down; a book's title sits halfway down its own page.
    body += para(article ? 'MsHead' : 'MsTitle', plainRun(book.title || 'Untitled'));
    if (d.subtitle) body += para('MsCenter', plainRun(d.subtitle));
    body += para('MsCenter', plainRun((article ? 'By ' : 'by ') + (author || 'Your Name')), article ? '<w:spacing w:after="480"/>' : '');
    chapters.forEach((c, i) => {
      if (article) { if (i > 0 && c.title) body += para('MsCenter', runsXml(c.title), '<w:keepNext/>'); }
      else body += para('MsChapter', runsXml(c.title || 'Chapter ' + (i + 1)), '<w:pageBreakBefore/>');
      let afterBreak = true;
      for (const b of withTables(Fmt.parse(fnTokens(c.body)))) {
        if (b.kind === 'table') { body += tableXml(b.rows, 'Plain', 6.5); afterBreak = true; continue; }
        if (b.kind === 'center') { body += para('MsCenter', runsXml(b.text)); continue; }
        if (b.kind === 'break') { body += para('MsCenter', plainRun('#')); afterBreak = true; continue; }
        if (b.kind === 'pic') { body += para('MsCenter', plainRun('[Picture: ' + b.name + (b.caption ? ' — ' + b.caption : '') + ']')); continue; }
        const text = b.kind === 'item' ? b.mark + ' ' + b.text : b.text.replace(/\[DESCRIBE[^\]]*\]/g, '').trim();
        if (!text) continue;
        body += para(afterBreak || b.kind === 'h1' || b.kind === 'h2' ? 'MsFirst' : 'MsBody', runsXml(text));
        afterBreak = b.kind === 'h1' || b.kind === 'h2';
      }
    });
    body += para('MsCenter', plainRun(article ? '###' : 'END'), '<w:spacing w:before="480"/>');
    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + body +
      '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:pgSz w:w="12240" w:h="15840"/>' +
      '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + font + '" w:hAnsi="' + font + '" w:cs="' + font + '" w:eastAsia="' + font + '"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="480" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Plain"><w:name w:val="Plain"/><w:basedOn w:val="Normal"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MsBody"><w:name w:val="Manuscript Body"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:firstLine="720"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MsFirst"><w:name w:val="Manuscript First"/><w:basedOn w:val="MsBody"/></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MsCenter"><w:name w:val="Manuscript Center"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MsTitle"><w:name w:val="Title"/><w:basedOn w:val="MsCenter"/><w:pPr><w:spacing w:before="4320"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MsHead"><w:name w:val="Title"/><w:basedOn w:val="MsCenter"/><w:pPr><w:keepNext/><w:spacing w:before="2880"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="MsChapter"><w:name w:val="heading 1"/><w:basedOn w:val="MsCenter"/><w:next w:val="MsFirst"/><w:pPr><w:keepNext/><w:spacing w:before="3600" w:after="480"/><w:outlineLvl w:val="0"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="right"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr></w:style>' +
      '</w:styles>';
    const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pStyle w:val="Header"/></w:pPr>' +
      '<w:r><w:t xml:space="preserve">' + esc(surname + ' / ' + keyword + ' / ') + '</w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>2</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:hdr>';
    return pack(doc, styles, '', { kind: 'header', xml: header });
  }

  self.Docx = { build, zip, manuscript, letter };
})();
