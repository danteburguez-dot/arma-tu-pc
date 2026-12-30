/* ============================================================================
 * Generador de PDF mínimo para presupuestos — sin dependencias ni servidor.
 * Produce un PDF A4 real (descarga directa) con encabezado de marca, datos del
 * cliente, tabla de ítems, observaciones y total general.
 * Seguridad: todo el texto se escapa; no se ejecuta nada del contenido.
 * ==========================================================================*/
(function () {
  'use strict';

  var PW = 595.28, PH = 841.89;
  var M = 36;

  var NAVY = '0.216 0.235 0.616';   // #373C9D (azul Vinader)
  var CYAN = '0 0.663 0.941';       // #00A9F0
  var YELLOW = '1 0.937 0';         // #FFEF00
  var INK = '0.10 0.12 0.17';
  var MUTED = '0.42 0.47 0.56';
  var LINE = '0.79 0.83 0.89';
  var ROW_RULE = '0.42 0.47 0.62';
  var SOFT = '0.965 0.975 0.99';
  var WHITE = '1 1 1';
  var LIGHT = '0.80 0.86 0.95';

  /* ---------- medidas Helvetica ---------- */
  var HW = { ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667, "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278, ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015, '[': 278, '\\': 278, ']': 278, '^': 469, '_': 556, '`': 333, '{': 334, '|': 260, '}': 334, '~': 584 };
  var BW = { ' ': 278, '!': 333, '"': 474, '#': 556, '$': 556, '%': 889, '&': 722, "'": 238, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278, ':': 333, ';': 333, '<': 584, '=': 584, '>': 584, '?': 611, '@': 975, '[': 333, '\\': 278, ']': 333, '^': 584, '_': 556, '`': 333, '{': 389, '|': 280, '}': 389, '~': 584 };
  function baseChar(ch) {
    var n = ch.normalize ? ch.normalize('NFD') : ch;
    var b = n.charAt(0);
    return b;
  }
  function charW(ch, bold) {
    if (/[0-9]/.test(ch)) return 556;
    var b = baseChar(ch);
    var map = bold ? BW : HW;
    if (map[b] != null) return map[b];
    if (/[A-Z]/.test(b)) return bold ? 722 : 667;
    if (/[a-z]/.test(b)) return bold ? 611 : 556;
    return bold ? 611 : 556;
  }
  function measure(s, size, bold) {
    var t = String(s == null ? '' : s), total = 0;
    for (var i = 0; i < t.length; i++) total += charW(t.charAt(i), bold);
    return total * size / 1000;
  }

  function num(n) { var r = Math.round(n * 100) / 100; return String(r); }
  function fmtGs(n) {
    var v = Math.round(Number(n) || 0);
    var s = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (v < 0 ? '-' : '') + s;
  }
  function pdfSafe(s) {
    // WinAnsiEncoding: Latin-1 directo; normaliza signos tipográficos.
    var t = String(s == null ? '' : s), out = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      if (c === 0x20AC) c = 0x80;
      else if (c === 0x2018 || c === 0x2019) c = 0x92;
      else if (c === 0x201C || c === 0x201D) c = 0x22;
      else if (c === 0x2013 || c === 0x2014) c = 0x2D;
      else if (c === 0x2026) c = 0x2E;
      else if (c === 0x00A0) c = 0x20;
      else if (c > 0xFF) c = 0x3F;
      out += String.fromCharCode(c);
    }
    return out;
  }
  function lit(s) {
    return '(' + pdfSafe(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[\r\n]+/g, ' ') + ')';
  }
  function text(s, x, y, size, bold, color) {
    return 'BT /' + (bold ? 'F2' : 'F1') + ' ' + num(size) + ' Tf ' + color + ' rg ' + num(x) + ' ' + num(y) + ' Td ' + lit(s) + ' Tj ET\n';
  }
  function textRight(s, right, y, size, bold, color) {
    return text(s, right - measure(s, size, bold), y, size, bold, color);
  }
  function textCenter(s, center, y, size, bold, color) {
    return text(s, center - measure(s, size, bold) / 2, y, size, bold, color);
  }
  function rect(x, y, w, h, color) {
    return 'q ' + color + ' rg ' + num(x) + ' ' + num(y) + ' ' + num(w) + ' ' + num(h) + ' re f Q\n';
  }
  function line(x1, y1, x2, y2, color, width) {
    return 'q ' + (color || LINE) + ' RG ' + num(width || 0.6) + ' w ' + num(x1) + ' ' + num(y1) + ' m ' + num(x2) + ' ' + num(y2) + ' l S Q\n';
  }
  function placeImage(name, x, y, w, h) {
    return 'q ' + num(w) + ' 0 0 ' + num(h) + ' ' + num(x) + ' ' + num(y) + ' cm /' + name + ' Do Q\n';
  }
  var LOGO_B64 = (typeof window !== 'undefined' && window.VINADER_LOGO_JPEG) || '';
  var BEN_IMGS = {};
  if (typeof window !== 'undefined') {
    if (window.VINADER_BEN_SUDAMERIS) BEN_IMGS.sudameris = window.VINADER_BEN_SUDAMERIS;
    if (window.VINADER_BEN_ITAU) BEN_IMGS.itau = window.VINADER_BEN_ITAU;
  }
  function wrap(s, maxW, size, bold) {
    var words = String(s == null ? '' : s).replace(/\s+/g, ' ').trim().split(' ');
    if (!words[0]) return [''];
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var test = cur ? cur + ' ' + w : w;
      if (measure(test, size, bold) <= maxW) { cur = test; continue; }
      if (cur) { lines.push(cur); cur = ''; }
      while (measure(w, size, bold) > maxW && w.length > 1) {
        var cut = w.length - 1;
        while (cut > 1 && measure(w.slice(0, cut), size, bold) > maxW) cut--;
        lines.push(w.slice(0, cut)); w = w.slice(cut);
      }
      cur = w;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  function fitLines(s, maxW, size, maxLines) {
    var sz = size, ls = wrap(s, maxW, sz, false);
    while (ls.length > maxLines && sz > 6.5) { sz -= 0.5; ls = wrap(s, maxW, sz, false); }
    if (ls.length > maxLines) { ls = ls.slice(0, maxLines); ls[maxLines - 1] = ls[maxLines - 1].slice(0, -1) + '…'; }
    return { size: sz, lines: ls };
  }

  function dateEs(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    var d = new Date();
    var dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '/' + mm + '/' + d.getFullYear();
  }

  /* ---------- construcción ---------- */
  function build(data) {
    var d = data || {};
    var rows = (Array.isArray(d.rows) ? d.rows : []).map(function (r) {
      return { desc: String(r.desc || ''), unit: Number(r.unit) || 0, qty: Number(r.qty) || 0 };
    }).filter(function (r) { return r.desc || r.unit; });
    if (!rows.length) rows = [{ desc: '', unit: 0, qty: 0 }];

    var pages = [], c = '';
    var first = true;
    var y = 0;

    var BAND = 100;
    function header() {
      c += rect(0, PH - BAND, PW, BAND, NAVY);
      c += rect(0, PH - BAND - 2.5, PW, 2.5, CYAN);
      c += rect(0, PH - BAND - 4, PW, 1.5, YELLOW);
      if (LOGO_B64) {
        c += placeImage('Logo', M, PH - 76, 145, 58);
      } else {
        c += text('VINADER COMPUTACIÓN', M, PH - 40, 24, true, WHITE);
      }
      c += text('Componentes · Tecnología · Servicio técnico', M, PH - 86, 7.6, false, '0.78 0.83 0.97');
      if (d.direccion) c += text(fitLines('Dirección: ' + d.direccion, 390, 7.6, 1).lines[0], M, PH - 94.5, 7.6, false, '0.78 0.83 0.97');
      c += textRight('PRESUPUESTO', PW - M, PH - 32, 20, true, WHITE);
      c += textRight('Presupuesto NO. ' + (d.numero || '—'), PW - M, PH - 48, 9.5, false, WHITE);
      c += textRight('Vendedor: ' + (d.vendedor || '—'), PW - M, PH - 62, 9.5, false, WHITE);
      c += textRight('Fecha: ' + dateEs(d.fecha), PW - M, PH - 76, 9.5, false, '0.78 0.83 0.97');
    }

    function infoBox(x, w, top, pairs) {
      var rh = 26, h = pairs.length * rh;
      c += rect(x, top - h, w, h, '1 1 1');
      c += line(x, top, x + w, top, LINE, 0.8);
      for (var i = 1; i < pairs.length; i++) c += line(x, top - rh * i, x + w, top - rh * i, LINE, 0.5);
      c += line(x, top - h, x + w, top - h, LINE, 0.8);
      c += line(x, top, x, top - h, LINE, 0.8);
      c += line(x + w, top, x + w, top - h, LINE, 0.8);
      for (var j = 0; j < pairs.length; j++) {
        var rt = top - rh * j;
        c += text(pairs[j][0], x + 8, rt - 10, 7.2, true, MUTED);
        var fl = fitLines(pairs[j][1] || '—', w - 106, 8.4, 2);
        for (var k = 0; k < fl.lines.length; k++) c += text(fl.lines[k], x + 96, rt - 10 - k * 9.2, fl.size, false, INK);
      }
    }

    function pageOne() {
      c = '';
      header();
      var top = PH - (BAND + 24);
      infoBox(M, 250, top, [['Forma de pago', d.pago], ['Teléfono', d.telefono]]);
      infoBox(M + 270, PW - (M + 270) - M, top, [['Cliente', d.cliente], [d.tipoDoc === 'RUC' ? 'RUC' : 'CI', d.ruc]]);
      return top - 80;
    }

    function contPage(withTableHead) {
      c = '';
      header();
      c += text('PRESUPUESTO · continuación', M, PH - (BAND + 28), 10.5, true, INK);
      if (!withTableHead) return PH - (BAND + 58);
      return tableHead(PH - (BAND + 48));
    }

    var X0 = M, DESC_W = 268, UNIT_W = 95, QTY_W = 45, TOTAL_W = (PW - M) - M - DESC_W - UNIT_W - QTY_W;
    var X_UNIT = X0 + DESC_W, X_QTY = X_UNIT + UNIT_W, X_TOTAL = X_QTY + QTY_W;
    var R_TOTAL = X0 + DESC_W + UNIT_W + QTY_W + TOTAL_W - 8;

    function tableHead(top) {
      c += rect(X0, top - 22, PW - M * 2, 22, NAVY);
      c += text('DESCRIPCIÓN', X0 + 7, top - 14.5, 8.2, true, WHITE);
      c += textRight('PRECIO UNITARIO', X_UNIT + UNIT_W - 7, top - 14.5, 8.2, true, WHITE);
      c += textCenter('CANT.', X_QTY + QTY_W / 2, top - 14.5, 8.2, true, WHITE);
      c += textRight('TOTAL', R_TOTAL, top - 14.5, 8.2, true, WHITE);
      return top - 22;
    }

    function drawRow(r, top) {
      var fl = fitLines(r.desc, DESC_W - 14, 8.4, 3);
      var h = Math.max(23, fl.lines.length * 10.5 + 8);
      c += rect(X0, top - h, PW - M * 2, h, '1 1 1');
      c += line(X0, top - h, PW - M, top - h, ROW_RULE, 1.2);
      for (var k = 0; k < fl.lines.length; k++) c += text(fl.lines[k], X0 + 7, top - 13 - k * 10.5, fl.size, false, INK);
      if (r.unit) c += textRight(fmtGs(r.unit), X_UNIT + UNIT_W - 7, top - 14, 8.6, false, INK);
      if (r.unit || r.desc) c += textCenter(String(r.qty), X_QTY + QTY_W / 2, top - 14, 8.6, false, INK);
      if (r.unit && r.qty) c += textRight(fmtGs(r.unit * r.qty), R_TOTAL, top - 14, 8.6, true, INK);
      return top - h;
    }

    // ---- página 1 ----
    y = pageOne();
    y = tableHead(y);
    for (var i = 0; i < rows.length; i++) {
      var need = Math.max(23, fitLines(rows[i].desc, DESC_W - 14, 8.4, 3).lines.length * 10.5 + 8);
      if (y - need < 100) { pages.push(c); y = contPage(true); }
      y = drawRow(rows[i], y);
    }

    // ---- bloque final (observaciones + total) ----
    if (y < 290) { pages.push(c); y = contPage(false); }
    var total = d.total != null ? Number(d.total) : rows.reduce(function (a, r) { return a + (Number(r.unit) || 0) * (Number(r.qty) || 0); }, 0);
    var boxTop = y - 10, boxH = 66;
    var obsW = 330, totW = (PW - M) - M - obsW - 16;
    var totX = M + obsW + 16;

    c += rect(M, boxTop - boxH, obsW, boxH, '1 1 1');
    c += line(M, boxTop, M + obsW, boxTop, LINE, 0.8);
    c += line(M, boxTop - boxH, M + obsW, boxTop - boxH, LINE, 0.8);
    c += line(M, boxTop, M, boxTop - boxH, LINE, 0.8);
    c += line(M + obsW, boxTop, M + obsW, boxTop - boxH, LINE, 0.8);
    c += text('OBSERVACIONES', M + 8, boxTop - 12, 7.2, true, MUTED);
    var obs = fitLines(d.observaciones || '', obsW - 16, 8.3, 4);
    for (var oi = 0; oi < obs.lines.length; oi++) c += text(obs.lines[oi], M + 8, boxTop - 26 - oi * 10, obs.size, false, INK);

    c += rect(totX, boxTop - boxH, totW, boxH, SOFT);
    c += rect(totX, boxTop - 21, totW, 21, NAVY);
    c += text('TOTAL GENERAL', totX + 8, boxTop - 14, 8.2, true, WHITE);
    c += textRight('Gs ' + fmtGs(total), totX + totW - 8, boxTop - 42, 14.5, true, INK);
    c += textRight('IVA INCLUIDO', totX + totW - 8, boxTop - 56, 7.2, false, MUTED);
    c += line(totX, boxTop - boxH, totX + totW, boxTop - boxH, LINE, 0.8);
    c += line(totX, boxTop, totX, boxTop - boxH, LINE, 0.8);
    c += line(totX + totW, boxTop, totX + totW, boxTop - boxH, LINE, 0.8);

    // Beneficios con tarjetas: dos bloques de color como la referencia.
    var benTitleY = boxTop - boxH - 14;
    var showBen = (d.beneficios !== 'NO' && d.itau !== 'NO' && d.sudameris !== 'NO');
    var showSud = showBen;
    var showItau = showBen;
    if (showSud || showItau) c += text('BENEFICIOS CON TARJETAS', M, benTitleY, 7.2, true, MUTED);
    var benTop = benTitleY - 6, benGap = 12, benW = (PW - M * 2 - benGap) / 2;
    var benImgs = BEN_IMGS.sudameris && BEN_IMGS.itau;
    var benH = benImgs ? benW * BEN_IMGS.sudameris.h / 1000 : 52;
    // Recrea los flyers: nombre del banco, número grande y etiquetas chicas.
    var cardBenefit = function (x, color, bank, n1, n2, itau) {
      var out = '';
      out += rect(x, benTop - benH, benW, benH, color);
      var bx = x + 8;
      if (itau) {
        out += rect(x + 8, benTop - benH + 12, 26, 26, '1 1 1');
        out += textCenter('itaú', x + 21, benTop - benH + 21.5, 10, true, color);
        bx = x + 42;
      } else {
        out += textCenter(bank, x + 33, benTop - 31, 9, true, WHITE);
        out += line(x + 66, benTop - 8, x + 66, benTop - benH + 8, '1 1 1', 0.9);
        bx = x + 74;
      }
      out += text(n1, bx, benTop - 26, 24, true, WHITE);
      out += text('DE DESCUENTO', bx, benTop - 35, 6, true, WHITE);
      var mx = bx + 52;
      out += text('+', mx, benTop - 26, 15, true, WHITE);
      out += line(mx + 12, benTop - 8, mx + 12, benTop - benH + 8, '1 1 1', 0.9);
      out += text(n2, mx + 20, benTop - 26, 24, true, WHITE);
      out += text('CUOTAS', mx + 20, benTop - 35, 6, true, WHITE);
      out += text('SIN INTERESES', mx + 20, benTop - 42, 6, true, WHITE);
      return out;
    };
    if (showSud && showItau) {
      if (benImgs) {
        c += placeImage('Sudameris', M, benTop - benH, benW, benH);
        c += placeImage('Itau', M + benW + benGap, benTop - benH, benW, benH);
      } else {
        c += cardBenefit(M, '0.89 0.02 0.07', 'SUDAMERIS', '20%', '12', false);
        c += cardBenefit(M + benW + benGap, '0.93 0.44 0', 'ITAÚ', '10%', '10', true);
      }
    } else if (showSud) {
      if (BEN_IMGS.sudameris) c += placeImage('Sudameris', M, benTop - benH, PW - M * 2, benH);
      else c += cardBenefit(M, '0.89 0.02 0.07', 'SUDAMERIS', '20%', '12', false);
    } else if (showItau) {
      if (BEN_IMGS.itau) c += placeImage('Itau', M, benTop - benH, PW - M * 2, benH);
      else c += cardBenefit(M, '0.93 0.44 0', 'ITAÚ', '10%', '10', true);
    }

    pages.push(c);

    // ---- pie de página + numeración ----
    var totalPages = pages.length;
    for (var p = 0; p < totalPages; p++) {
      var f = line(M, 48, PW - M, 48, LINE, 0.6);
      f += textRight('Página ' + (p + 1) + ' de ' + totalPages, PW - M, 36, 7.2, false, MUTED);
      pages[p] += f;
    }

    return blobFromPages(pages);
  }

  /* ---------- ensamblado PDF ---------- */
  function jpegObj(img) {
    var bin = atob(img.b64);
    return '<< /Type /XObject /Subtype /Image /Width 1000 /Height ' + img.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bin.length + ' >>\nstream\n' + bin + '\nendstream';
  }
  function blobFromPages(pages) {
    var objects = [];
    var n = pages.length;
    var pageIds = [], contentIds = [];
    var id = 3;
    for (var i = 0; i < n; i++) { pageIds.push(id); contentIds.push(id + 1); id += 2; }
    var font1 = id++, font2 = id++;
    var logoId = LOGO_B64 ? id++ : 0;
    var sudId = BEN_IMGS.sudameris && BEN_IMGS.itau ? id++ : 0;
    var itauId = sudId ? id++ : 0;

    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[2] = '<< /Type /Pages /Kids [' + pageIds.map(function (p) { return p + ' 0 R'; }).join(' ') + '] /Count ' + n + ' >>';
    var xobj = (logoId ? '/Logo ' + logoId + ' 0 R ' : '') + (sudId ? '/Sudameris ' + sudId + ' 0 R /Itau ' + itauId + ' 0 R ' : '');
    var resources = '/Font << /F1 ' + font1 + ' 0 R /F2 ' + font2 + ' 0 R >>' + (xobj ? ' /XObject << ' + xobj + '>>' : '');
    for (var j = 0; j < n; j++) {
      var content = pdfSafe(pages[j]);
      objects[pageIds[j]] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << ' + resources + ' >> /Contents ' + contentIds[j] + ' 0 R >>';
      objects[contentIds[j]] = '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream';
    }
    objects[font1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[font2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    if (logoId) {
      var bin = atob(LOGO_B64);
      objects[logoId] = '<< /Type /XObject /Subtype /Image /Width 500 /Height 200 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bin.length + ' >>\nstream\n' + bin + '\nendstream';
    }

    if (sudId) {
      objects[sudId] = jpegObj(BEN_IMGS.sudameris);
      objects[itauId] = jpegObj(BEN_IMGS.itau);
    }

    var out = '%PDF-1.4\n%\u00E2\u00E3\u00CF\u00D3\n';
    var offsets = [];
    for (var k = 1; k < objects.length; k++) {
      offsets[k] = out.length;
      out += k + ' 0 obj\n' + objects[k] + '\nendobj\n';
    }
    var xref = out.length;
    out += 'xref\n0 ' + objects.length + '\n0000000000 65535 f \n';
    for (var m = 1; m < objects.length; m++) {
      var off = String(offsets[m]);
      while (off.length < 10) off = '0' + off;
      out += off + ' 00000 n \n';
    }
    out += 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';

    var bytes = new Uint8Array(out.length);
    for (var b = 0; b < out.length; b++) bytes[b] = out.charCodeAt(b) & 0xFF;
    return new Blob([bytes], { type: 'application/pdf' });
  }

  window.VinaderPDF = { build: build, fmtGs: fmtGs };
})();
