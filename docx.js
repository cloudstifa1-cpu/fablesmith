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
      const nameB = enc.encode(name), data = enc.encode(text), crc = crc32(data);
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
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

  function runsXml(text) {
    return Fmt.runs(text).map((r) => '<w:r>' + (r.b || r.i ? '<w:rPr>' + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + '</w:rPr>' : '') +
      '<w:t xml:space="preserve">' + esc(r.t) + '</w:t></w:r>').join('');
  }
  function para(style, inner, extra) {
    return '<w:p><w:pPr><w:pStyle w:val="' + style + '"/>' + (extra || '') + '</w:pPr>' + inner + '</w:p>';
  }

  function blockXml(b) {
    switch (b.kind) {
      case 'h1': return para('Heading2', runsXml(b.text));
      case 'h2': return para('Heading3', runsXml(b.text));
      case 'quote': return para('Quote', runsXml(b.text));
      case 'break': return para('SceneBreak', '<w:r><w:t>*   *   *</w:t></w:r>');
      case 'item': {
        const left = 360 + b.level * 360 + 360;
        return para('ListPara', '<w:r><w:t xml:space="preserve">' + esc(b.mark) + '</w:t></w:r><w:r><w:tab/></w:r>' + runsXml(b.text),
          '<w:tabs><w:tab w:val="left" w:pos="' + left + '"/></w:tabs><w:ind w:left="' + left + '" w:hanging="360"/>');
      }
      default: return para('Normal', runsXml(b.text));
    }
  }

  function documentXml(book, chapters, s) {
    const p = Fmt.PAGES[s.page] || Fmt.PAGES.letter;
    let body = para('Title', runsXml(book.title || 'Untitled book'));
    chapters.forEach((c, i) => {
      body += para('Heading1', runsXml(c.title || 'Chapter ' + (i + 1)), s.chapterNewPage || i === 0 ? '<w:pageBreakBefore/>' : '');
      let afterBreak = true;
      for (const b of Fmt.parse(c.body)) {
        // First paragraph after a heading or scene break is not indented (book convention).
        body += b.kind === 'p' && afterBreak ? para('NoIndent', runsXml(b.text)) : blockXml(b);
        afterBreak = b.kind !== 'p' && b.kind !== 'item' && b.kind !== 'quote';
      }
    });
    const border = s.border ? '<w:pgBorders w:offsetFrom="text"><w:top w:val="single" w:sz="6" w:space="24" w:color="000000"/><w:left w:val="single" w:sz="6" w:space="24" w:color="000000"/><w:bottom w:val="single" w:sz="6" w:space="24" w:color="000000"/><w:right w:val="single" w:sz="6" w:space="24" w:color="000000"/></w:pgBorders>' : '';
    const m = tw(s.margin);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W + '><w:body>' + body +
      '<w:sectPr>' + (s.pageNumbers ? '<w:footerReference w:type="default" r:id="rId2"/>' : '') +
      '<w:pgSz w:w="' + tw(p.w) + '" w:h="' + tw(p.h) + '"/>' +
      '<w:pgMar w:top="' + m + '" w:right="' + m + '" w:bottom="' + m + '" w:left="' + m + '" w:header="' + Math.round(m / 2) + '" w:footer="' + Math.round(m / 2) + '" w:gutter="0"/>' +
      border + '<w:titlePg/></w:sectPr></w:body></w:document>';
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
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="NoIndent"/><w:pPr><w:keepNext/><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:before="1440" w:after="480"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="' + Math.round(sz * 1.3) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="NoIndent"/><w:pPr><w:keepNext/><w:ind w:firstLine="0"/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="' + Math.round(sz * 1.15) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="NoIndent"/><w:pPr><w:keepNext/><w:ind w:firstLine="0"/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:i/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:firstLine="0"/><w:spacing w:line="240" w:lineRule="auto"/></w:pPr></w:style>' +
      '</w:styles>';
  }

  const FOOTER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>' +
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';

  function build(book, chapters) {
    const s = Fmt.settings(book);
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>';
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
      ['word/_rels/document.xml.rels', rels],
      ['word/document.xml', documentXml(book, chapters, s)],
      ['word/styles.xml', stylesXml(s)],
      ['word/footer1.xml', FOOTER],
    ]);
  }

  self.Docx = { build, zip };
})();
