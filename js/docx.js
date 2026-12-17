/* Generator DOCX Berita Acara (modul v1.0.1, polesan footer v1.2.3) — tanpa pustaka.
 * ZIP metode store + CRC32 sendiri; OOXML disusun sebagai teks XML.
 * Profil draf SK 238/2022: A4, Arial 12, spasi 1,5, margin atas 3 cm,
 * bawah 3 cm, kiri 5 cm, kanan 1,5 cm, header/footer 1,27 cm, alinea
 * menjorok 1,5 cm, dua lajur tanya-jawab sama lebar tanpa garis, footer
 * miring Arial 10 di kanan dengan field Word PAGE/NUMPAGES.
 *
 * Browser: window.BA_DOCX. Node: module.exports.
 * API: { createBytes(blocks, meta), createBlob(blocks, meta), fileName(doc) }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.BA_DOCX = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  /* 1 cm = 566,929 twip; 1,27 cm = 720 twip persis (0,5 inci). */
  function cm(v) { return Math.round(v * 566.929); }
  var HALAMAN = { lebar: 11906, tinggi: 16838 };          /* A4 210 x 297 mm */
  var MARGIN = { atas: cm(3), bawah: cm(3), kiri: cm(5), kanan: cm(1.5), header: 720, footer: 720 };
  var LEBAR_TEKS = HALAMAN.lebar - MARGIN.kiri - MARGIN.kanan; /* 14,5 cm */
  var INDENT = cm(1.5);

  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function escapeXml(v) {
    return str(v)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }

  /* ============================ OOXML ============================ */

  var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

  function runXml(run, bawaan) {
    bawaan = bawaan || {};
    var bold = run.bold !== undefined ? run.bold : bawaan.bold;
    var italic = run.italic !== undefined ? run.italic : bawaan.italic;
    var underline = run.underline !== undefined ? run.underline : bawaan.underline;
    var ukuran = (run.size || bawaan.size || 12) * 2; /* setengah poin */
    var rPr = '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' +
      (bold ? '<w:b/><w:bCs/>' : '') + (italic ? '<w:i/><w:iCs/>' : '') +
      (underline ? '<w:u w:val="single"/>' : '') +
      '<w:sz w:val="' + ukuran + '"/><w:szCs w:val="' + ukuran + '"/></w:rPr>';
    var isi = str(run.text).split('\n').map(function (baris, i) {
      var potong = baris.split('\t').map(function (p, j) {
        return (j ? '<w:tab/>' : '') + (p ? '<w:t xml:space="preserve">' + escapeXml(p) + '</w:t>' : '');
      }).join('');
      return (i ? '<w:br/>' : '') + potong;
    }).join('');
    return '<w:r>' + rPr + isi + '</w:r>';
  }
  function runsXml(block, bawaan) {
    bawaan = Object.assign({}, bawaan || {});
    ['bold', 'italic', 'underline'].forEach(function (k) {
      if (block[k] !== undefined) bawaan[k] = block[k];
    });
    if (Array.isArray(block.runs) && block.runs.length) {
      return block.runs.map(function (r) { return runXml(r, bawaan); }).join('');
    }
    return runXml({ text: str(block.text) }, bawaan);
  }
  /* Spasi 1,5 = line 360 (satuan 1/240 baris), sebelum/sesudah 0. */
  function pPrXml(opt) {
    opt = opt || {};
    var xml = '<w:pPr>';
    if (opt.keepNext) xml += '<w:keepNext/>';
    if (opt.keepLines) xml += '<w:keepLines/>';
    if (Array.isArray(opt.tabs) && opt.tabs.length) {
      xml += '<w:tabs>' + opt.tabs.map(function (pos) {
        return '<w:tab w:val="left" w:pos="' + pos + '"/>';
      }).join('') + '</w:tabs>';
    }
    xml += '<w:spacing w:before="' + (opt.before || 0) + '" w:after="' + (opt.after || 0) +
      '" w:line="360" w:lineRule="auto"/>';
    if (opt.firstLine || opt.left || opt.hanging) {
      xml += '<w:ind' + (opt.left ? ' w:left="' + opt.left + '"' : '') +
        (opt.firstLine ? ' w:firstLine="' + opt.firstLine + '"' : '') +
        (opt.hanging ? ' w:hanging="' + opt.hanging + '"' : '') + '/>';
    }
    if (opt.align) xml += '<w:jc w:val="' + opt.align + '"/>';
    return xml + '</w:pPr>';
  }
  function paragrafXml(block, opt) {
    return '<w:p>' + pPrXml(opt) + runsXml(block, opt && opt.run) + '</w:p>';
  }
  function perataan(block, bawaan) {
    var peta = { center: 'center', right: 'right', left: 'left', justify: 'both', both: 'both' };
    return peta[block.align] || bawaan;
  }

  var TANPA_GARIS = '<w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (s) {
      return '<w:' + s + ' w:val="nil" w:sz="0" w:space="0" w:color="auto"/>';
    }).join('') + '</w:tblBorders>';

  function tabelXml(lebarKolom, baris) {
    var total = lebarKolom.reduce(function (a, b) { return a + b; }, 0);
    var xml = '<w:tbl><w:tblPr><w:tblW w:w="' + total + '" w:type="dxa"/>' + TANPA_GARIS +
      '<w:tblLayout w:type="fixed"/><w:tblCellMar>' +
      '<w:top w:w="0" w:type="dxa"/><w:left w:w="80" w:type="dxa"/>' +
      '<w:bottom w:w="0" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      lebarKolom.map(function (l) { return '<w:gridCol w:w="' + l + '"/>'; }).join('') + '</w:tblGrid>';
    baris.forEach(function (b) {
      xml += '<w:tr>' + ((b.header || b.cantSplit)
        ? '<w:trPr>' + (b.header ? '<w:tblHeader w:val="true"/>' : '') + '<w:cantSplit/></w:trPr>' : '') +
        b.cells.map(function (sel, i) {
          return '<w:tc><w:tcPr><w:tcW w:w="' + lebarKolom[i] + '" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>' +
            (sel || '<w:p>' + pPrXml({}) + '</w:p>') + '</w:tc>';
        }).join('') + '</w:tr>';
    });
    return xml + '</w:tbl>';
  }

  function blockXml(block) {
    if (!block || typeof block !== 'object') return '';
    switch (block.type) {
      case 'status':
        return paragrafXml(block, { align: 'center', keepNext: true, run: { bold: true, underline: true } });
      case 'details': {
        /* Label dan titik dua memakai tab stop tetap, bukan spasi. */
        var butir = Array.isArray(block.items) ? block.items : [];
        return butir.map(function (item, i) {
          item = item || {};
          var awalan = block.ordered ? (i + 1) + '.\t' : '';
          return paragrafXml({ text: awalan + str(item.label) + '\t: ' + str(item.value) }, {
            align: 'left', left: INDENT,
            hanging: block.ordered ? cm(0.75) : 0,
            tabs: block.ordered ? [INDENT, cm(6.5)] : [cm(6.5)]
          });
        }).join('');
      }
      case 'title':
        return paragrafXml(block, { align: 'center', keepNext: true, run: { bold: true } });
      case 'center':
        return paragrafXml(block, { align: 'center', keepNext: true });
      case 'heading':
        return paragrafXml(block, { align: perataan(block, 'left'), keepNext: true });
      case 'spacer':
        return '<w:p>' + pPrXml({}) + runXml({ text: '' }, {}) + '</w:p>';
      case 'list': {
        var items = Array.isArray(block.items) ? block.items : [];
        return items.map(function (item, i) {
          var b = typeof item === 'string' ? { text: item } : (item || {});
          var awalan = block.ordered ? (i + 1) + '.\t' : '';
          var salinan = Array.isArray(b.runs) && b.runs.length
            ? Object.assign({}, b, { runs: [{ text: awalan }].concat(b.runs) })
            : Object.assign({}, b, { text: awalan + str(b.text) });
          return paragrafXml(salinan, block.ordered
            ? { align: 'both', left: INDENT, hanging: Math.round(INDENT / 2) }
            : { align: 'both', left: INDENT });
        }).join('');
      }
      case 'qa': {
        /* Dua lajur sama lebar (7,25 cm + 7,25 cm) tanpa garis; kepala
         * lajur diulang bila sesi melewati halaman. */
        var kiri = Math.floor(LEBAR_TEKS / 2), kanan = LEBAR_TEKS - kiri;
        var baris = [{ header: true, cells: [
          paragrafXml({ text: str(block.questioner) }, { align: 'left', keepNext: true, run: { bold: true, underline: true } }),
          paragrafXml({ text: str(block.personName) }, { align: 'left', keepNext: true, run: { bold: true, underline: true } })
        ] }];
        (Array.isArray(block.pairs) ? block.pairs : []).forEach(function (p) {
          p = p || {};
          baris.push({ cells: [
            paragrafXml({ text: str(p.q) ? '- ' + str(p.q) : '' }, { align: 'both' }),
            paragrafXml({ text: str(p.a) ? '- ' + str(p.a) : '' }, { align: 'both' })
          ] });
        });
        return tabelXml([kiri, kanan], baris);
      }
      case 'signature': {
        var k = Math.floor(LEBAR_TEKS / 2), r = LEBAR_TEKS - k;
        function sel(sisi) {
          sisi = sisi || {};
          return paragrafXml({ text: str(sisi.label) }, { align: 'left', keepNext: true }) +
            '<w:p>' + pPrXml({}) + '</w:p><w:p>' + pPrXml({}) + '</w:p><w:p>' + pPrXml({}) + '</w:p>' +
            paragrafXml({ text: str(sisi.name) }, { align: 'left', run: { bold: true, underline: true } });
        }
        return tabelXml([k, r], [{ cantSplit: true, cells: [sel(block.left), sel(block.right)] }]);
      }
      case 'paragraph':
      default:
        return paragrafXml(block, { align: perataan(block, 'both'), firstLine: block.indent ? INDENT : 0 });
    }
  }

  function documentXml(blocks) {
    var isi = (Array.isArray(blocks) ? blocks : []).map(blockXml).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<w:document ' + NS + '><w:body>' + isi +
      '<w:sectPr><w:footerReference w:type="default" r:id="rId2"/>' +
      '<w:pgSz w:w="' + HALAMAN.lebar + '" w:h="' + HALAMAN.tinggi + '"/>' +
      '<w:pgMar w:top="' + MARGIN.atas + '" w:right="' + MARGIN.kanan + '" w:bottom="' + MARGIN.bawah +
      '" w:left="' + MARGIN.kiri + '" w:header="' + MARGIN.header + '" w:footer="' + MARGIN.footer + '" w:gutter="0"/>' +
      '<w:cols w:space="708"/><w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>';
  }

  function fieldXml(nama, ukuran) {
    var sz = Math.round((ukuran || 10) * 2);
    var rPr = '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:i/><w:iCs/>' +
      '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/></w:rPr>';
    return '<w:r>' + rPr + '<w:fldChar w:fldCharType="begin"/></w:r>' +
      '<w:r>' + rPr + '<w:instrText xml:space="preserve"> ' + nama + ' </w:instrText></w:r>' +
      '<w:r>' + rPr + '<w:fldChar w:fldCharType="separate"/></w:r>' +
      '<w:r>' + rPr + '<w:t>1</w:t></w:r>' +
      '<w:r>' + rPr + '<w:fldChar w:fldCharType="end"/></w:r>';
  }
  /* Lebar perkiraan Arial (satuan 1/1000 em) untuk memilih ukuran footer.
     Footer panjang (nomor perkara + label status) pada 10 pt melebihi lebar
     teks 14,5 cm dan kata terakhirnya membungkus sendirian ke baris kedua.
     Ukuran hanya mengecil sejauh perlu agar footer tetap satu baris;
     isi dan field PAGE/NUMPAGES tidak berubah. */
  var LEBAR_ARIAL = { ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889,
    '&': 667, "'": 222, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278,
    '-': 333, '.': 278, '/': 278, ':': 278, ';': 278, '<': 584, '=': 584,
    '>': 584, '?': 556, '@': 1015, '[': 278, '\\': 278, ']': 278, '^': 469,
    '_': 556, '`': 333, '{': 334, '|': 260, '}': 334, '~': 584,
    '\u2014': 1000, '\u2013': 556, '\u2018': 222, '\u2019': 222,
    '\u201C': 333, '\u201D': 333, '\u2022': 350, '\u00A0': 278, '\u2011': 333 };
  var LEBAR_BESAR = { A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778,
    H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667,
    Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611 };
  var LEBAR_KECIL = { a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556,
    h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556,
    q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500 };
  function lebarPerkiraan(s) {
    var total = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (LEBAR_ARIAL[c] !== undefined) total += LEBAR_ARIAL[c];
      else if (c >= '0' && c <= '9') total += 556;
      else if (LEBAR_BESAR[c] !== undefined) total += LEBAR_BESAR[c];
      else if (LEBAR_KECIL[c] !== undefined) total += LEBAR_KECIL[c];
      else total += 556;
    }
    return total;
  }
  function ukuranFooter(teks) {
    /* Awalan dihitung dengan nomor halaman dua digit agar aman. */
    var lebar = lebarPerkiraan('Hal. 00 dari 00 | ' + teks);
    var tersediaPt = LEBAR_TEKS / 20; /* twip ke pt */
    var pilihan = [10, 9.5, 9, 8.5, 8, 7.5, 7];
    for (var i = 0; i < pilihan.length; i++) {
      if (lebar * pilihan[i] / 1000 * 1.04 <= tersediaPt) return pilihan[i];
    }
    return 7;
  }
  /* Frasa status tidak boleh pecah antarbaris (spasi tak terputus), dan
     Ke-<n> memakai tanda hubung tak terputus. Tampilan sama, isi sama. */
  function frasaTakPutus(teks) {
    return teks
      .replace(/DRAF \u2014 BELUM FINAL/g, 'DRAF\u00A0\u2014\u00A0BELUM\u00A0FINAL')
      .replace(/DIBATALKAN \u2014 BUKAN DOKUMEN FINAL/g,
        'DIBATALKAN\u00A0\u2014\u00A0BUKAN\u00A0DOKUMEN\u00A0FINAL')
      .replace(/\bKe-(\d)/g, 'Ke\u2011$1');
  }
  function footerXml(meta) {
    var teks = frasaTakPutus(str(meta && meta.footerText).trim());
    var ukuran = ukuranFooter(teks);
    var miring = { italic: true, size: ukuran };
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<w:ftr ' + NS + '><w:p>' + pPrXml({ align: 'right' }) +
      runXml({ text: 'Hal.\u00A0' }, miring) + fieldXml('PAGE', ukuran) +
      runXml({ text: '\u00A0dari\u00A0' }, miring) + fieldXml('NUMPAGES', ukuran) +
      (teks ? runXml({ text: ' | ' + teks }, miring) : '') +
      '</w:p></w:ftr>';
  }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:styles ' + NS + '>' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' +
    '<w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>' +
    '<w:pPr><w:spacing w:before="0" w:after="0" w:line="360" w:lineRule="auto"/></w:pPr>' +
    '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>' +
    '</w:styles>';

  var SETTINGS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:settings ' + NS + '><w:updateFields w:val="true"/></w:settings>';

  var CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' +
    '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '</Types>';

  var RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '</Relationships>';

  var DOCUMENT_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
    '</Relationships>';

  function coreXml(meta) {
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:title>' + escapeXml((meta && meta.title) || 'Berita Acara') + '</dc:title>' +
      '<dc:creator>BA Sidang</dc:creator></cp:coreProperties>';
  }

  /* ====================== ZIP store + CRC32 ====================== */

  var TABEL_CRC = null;
  function crc32(bytes) {
    if (!TABEL_CRC) {
      TABEL_CRC = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        TABEL_CRC[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) crc = TABEL_CRC[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function utf8(teks) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(teks);
    var s = unescape(encodeURIComponent(teks)), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function zipStore(berkas) {
    var potongan = [], pusat = [], offset = 0;
    /* Tanggal DOS tetap (1980-01-01) agar keluaran deterministik. */
    var waktu = 0, tanggal = 0x21;
    berkas.forEach(function (b) {
      var nama = utf8(b.name), data = utf8(b.content), crc = crc32(data);
      var lokal = new DataView(new ArrayBuffer(30));
      lokal.setUint32(0, 0x04034b50, true);
      lokal.setUint16(4, 20, true);            /* versi minimum */
      lokal.setUint16(6, 0x0800, true);        /* nama UTF-8 */
      lokal.setUint16(8, 0, true);             /* store */
      lokal.setUint16(10, waktu, true);
      lokal.setUint16(12, tanggal, true);
      lokal.setUint32(14, crc, true);
      lokal.setUint32(18, data.length, true);
      lokal.setUint32(22, data.length, true);
      lokal.setUint16(26, nama.length, true);
      lokal.setUint16(28, 0, true);
      potongan.push(new Uint8Array(lokal.buffer), nama, data);

      var tengah = new DataView(new ArrayBuffer(46));
      tengah.setUint32(0, 0x02014b50, true);
      tengah.setUint16(4, 20, true);
      tengah.setUint16(6, 20, true);
      tengah.setUint16(8, 0x0800, true);
      tengah.setUint16(10, 0, true);
      tengah.setUint16(12, waktu, true);
      tengah.setUint16(14, tanggal, true);
      tengah.setUint32(16, crc, true);
      tengah.setUint32(20, data.length, true);
      tengah.setUint32(24, data.length, true);
      tengah.setUint16(28, nama.length, true);
      tengah.setUint32(42, offset, true);
      pusat.push(new Uint8Array(tengah.buffer), nama);
      offset += 30 + nama.length + data.length;
    });
    var ukuranPusat = pusat.reduce(function (a, p) { return a + p.length; }, 0);
    var akhir = new DataView(new ArrayBuffer(22));
    akhir.setUint32(0, 0x06054b50, true);
    akhir.setUint16(8, berkas.length, true);
    akhir.setUint16(10, berkas.length, true);
    akhir.setUint32(12, ukuranPusat, true);
    akhir.setUint32(16, offset, true);
    var semua = potongan.concat(pusat, [new Uint8Array(akhir.buffer)]);
    var out = new Uint8Array(semua.reduce(function (a, p) { return a + p.length; }, 0));
    var pos = 0;
    semua.forEach(function (p) { out.set(p, pos); pos += p.length; });
    return out;
  }

  /* ============================ API ============================ */

  function createBytes(blocks, meta) {
    meta = meta || {};
    return zipStore([
      { name: '[Content_Types].xml', content: CONTENT_TYPES },
      { name: '_rels/.rels', content: RELS },
      { name: 'docProps/core.xml', content: coreXml(meta) },
      { name: 'word/document.xml', content: documentXml(blocks) },
      { name: 'word/_rels/document.xml.rels', content: DOCUMENT_RELS },
      { name: 'word/styles.xml', content: STYLES },
      { name: 'word/footer1.xml', content: footerXml(meta) },
      { name: 'word/settings.xml', content: SETTINGS }
    ]);
  }
  function createBlob(blocks, meta) {
    if (typeof Blob === 'undefined') throw new Error('Blob tidak tersedia di lingkungan ini.');
    return new Blob([createBytes(blocks, meta)],
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  /* BA-<preset>-Ke-<n>-<nomor perkara aman>-v<versi>.docx
   * Tanpa nama saksi/ahli atau pihak. */
  function fileName(doc) {
    doc = doc || {};
    var snap = doc.snapshot || {};
    var perkara = snap.perkara || {};
    var agenda = snap.agenda || {};
    var nomor = str(perkara.nomorLengkap || doc.nomorLengkap).trim();
    var urut = agenda.nomorUrut !== undefined && agenda.nomorUrut !== '' ? agenda.nomorUrut : doc.nomorUrut;
    var aman = function (s) {
      return str(s).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    };
    var bagian = ['BA', aman(doc.preset || 'SIDANG')];
    if (urut !== undefined && urut !== null && urut !== '') bagian.push('Ke-' + aman(urut));
    if (nomor) bagian.push(aman(nomor));
    bagian.push('v' + (doc.versi !== undefined && doc.versi !== '' ? aman(doc.versi) : '1'));
    return bagian.join('-') + '.docx';
  }

  return { createBytes: createBytes, createBlob: createBlob, fileName: fileName };
});
