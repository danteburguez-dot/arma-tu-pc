/* ============================================================================
 * Arma tu PC · Vinader Computación — app estática (sin build, sin CDN)
 * Datos: window.DATOS (datos.js) con fallback fetch datos.json en http(s).
 * Seguridad: sin JS inline, escape total de datos (anti-XSS), sanitización de
 * URLs (solo http/https), enlaces externos con noopener noreferrer, CSP.
 * Todo el dato proviene de 4 fuentes reales; nada inventado.
 * ==========================================================================*/
(function () {
  'use strict';

  var PRICE_MULTIPLIER = 1.46;

  var CAT_ES = {
    cpu: 'Procesador (CPU)', mother: 'Placa madre', gpu: 'Tarjeta de video (GPU)', ram: 'Memoria RAM',
    storage: 'Almacenamiento', case: 'Gabinete', cooler: 'Cooler / Refrigeración', psu: 'Fuente de alimentación (PSU)',
    thermal_paste: 'Pasta térmica',
    monitor: 'Monitor', peripheral: 'Teclado / Mouse / Periférico', notebook: 'Notebook',
    desktop: 'PC de escritorio', audio: 'Audio / Auriculares', printer: 'Impresora',
    network: 'Redes / Wi-Fi', tablet: 'Tablet / e-Reader', tv: 'Televisor',
    console: 'Consola / Videojuegos', camera: 'Cámara / Webcam', projector: 'Proyector',
    ups: 'UPS / Regulador', phone: 'Celular', other: 'Otro'
  };
  var CAT_ICON = {
    cpu: '🧠', mother: '🔌', gpu: '🎮', ram: '📦', storage: '💾', case: '🗄️', cooler: '❄️', psu: '🔋', thermal_paste: '🧴',
    monitor: '🖥️', peripheral: '⌨️', notebook: '💻', desktop: '🖳', audio: '🎧', printer: '🖨️',
    network: '📶', tablet: '📱', tv: '📺', console: '🕹️', camera: '📷', projector: '📽️',
    ups: '🔌', phone: '📞', other: '🔩'
  };
  var CAT_ORDER = [
    'cpu', 'mother', 'gpu', 'ram', 'storage', 'case', 'cooler', 'psu', 'thermal_paste',
    'monitor', 'peripheral', 'notebook', 'desktop', 'audio', 'printer', 'network',
    'tablet', 'tv', 'console', 'camera', 'projector', 'ups', 'phone', 'other'
  ];
  var PC_CATS = { cpu: 1, mother: 1, gpu: 1, ram: 1, storage: 1, case: 1, cooler: 1, psu: 1, thermal_paste: 1 };

  /* Portada del catálogo: 16 categorías en grilla 4×4 (como la referencia de Vinader). */
  var CAT_TILES = [
    { key: 'notebook', label: 'Notebooks', icon: '💻' },
    { key: 'desktop', label: 'Computadoras', icon: '🖥️' },
    { key: 'monitor', label: 'Monitores', icon: '🖥️' },
    { key: 'printer', label: 'Impresoras', icon: '🖨️' },
    { key: 'ups', label: 'UPS y Energía', icon: '🔋' },
    { key: 'peripheral', label: 'Periféricos', icon: '🖱️' },
    { key: 'components', label: 'Componentes', icon: '⚙️' },
    { key: 'network', label: 'Redes', icon: '📶' },
    { key: 'phone', label: 'Celulares', icon: '📱' },
    { key: 'tablet', label: 'Tablets', icon: '📲' },
    { key: 'tv', label: 'Televisores', icon: '📺' },
    { key: 'supplies', label: 'Insumos', icon: '🖊️' },
    { key: 'camera', label: 'Fotografía', icon: '📷' },
    { key: 'audio', label: 'Audio', icon: '🎧' },
    { key: 'accessories', label: 'Accesorios', icon: '🔌' },
    { key: 'gaming', label: 'Gaming', icon: '🎮' }
  ];
  var TILE_BY_KEY = {};
  CAT_TILES.forEach(function (t) { TILE_BY_KEY[t.key] = t; });

  /* Subcategorías por sección (según el árbol del catálogo Vinader). Solo se
   * muestran las que tienen productos; "Otros" recoge el resto. */
  var SUBCATS = {
    notebook: [['Gamer', /gamer|tuf|predator|helios|nitro|victus|katana|cyborg|rog|legion|loq|alienware|thin/i], ['Apple MacBook', /macbook|apple/i], ['Portátil y otros', /./]],
    desktop: [['Mini PC', /mini\s*pc|mini computadora/i], ['All-in-One / iMac', /all in one|imac/i], ['Mac mini / Studio', /mac mini|mac studio/i], ['PC Gamer / Workstation', /pc gamer|pc workstation|thinkstation|jetson/i], ['Computadora', /./]],
    monitor: [['Gamer', /gamer|curvo|curved|\d{3}hz|[≥>]?\s*1[4-9]\d\s*hz|2[4-9]\d\s*hz/i], ['Profesional', /ips|\dqhd|uhd|4k|pivot|profesional|monitor de estudio/i], ['Monitor', /./]],
    printer: [['Impresora', /^(3nstar|argox|zebra|epson|canon|hp|brother|lexmark|kiosk|pos|t[eé]rmica|matricial|etiqueta)/i], ['Tóner', /toner|tonner/i], ['Cartucho', /cartucho/i], ['Tinta', /tinta/i], ['Papel / etiquetas', /papel|resma|etiqueta|ribbon|cinta/i], ['Repuestos', /cabezal|drum|fusor|rodillo|repuesto/i], ['Otros', /./]],
    ups: [['UPS / No break', /ups|nobreak|no break/i], ['Estabilizador', /estabilizador/i], ['Batería', /bateria|batería/i], ['Cargador / Fuente', /cargador|fuente|transformador/i], ['Energía solar', /solar|panel/i], ['Pilas', /^pila|pilas|aaa|aa\b/i], ['Otros', /./]],
    peripheral: [['Teclado', /^teclado|kit teclado|combo teclado|teclado/i], ['Mouse', /mouse(?!\s*pad)/i], ['Mouse pad', /mouse\s*pad|mousepad|alfombrilla/i], ['Headset / Auricular', /headset|auricular/i], ['Webcam', /webcam|c[áa]mara web/i], ['Hub USB', /hub usb|usb-c/i], ['Joystick / Control', /joystick|controlador|control\b/i], ['Mesa / Caneta digital', /mesa.*digital|caneta|digitalizador|lapiz|lápiz/i], ['Micrófono', /microfono|micrófono/i], ['Otros', /./]],
    components: [['Procesador', /procesador|processador|cpu/i], ['Placa madre', /placa madre|placa mae|motherboard/i], ['Placa de video', /placa de video|tarjeta|gpu|geforce|radeon|\brtx\b|\bgtx\b|\brx\b/i], ['Memoria RAM', /memoria ram|\bram\b|ddr/i], ['Almacenamiento', /ssd|hdd|disco|almacenamiento|nvme|m\.2/i], ['Gabinete / Kit', /gabinete|gabinet|case|chassis|kit/i], ['Fuente (PSU)', /fuente|fonte|psu|powersupply/i], ['Cooler', /cooler|refriger|ventilador|fan/i], ['Pasta térmica', /pasta t[ée]rmica|thermal paste/i], ['Otros', /./]],
    network: [['Router / Access Point', /router|access point|roteador/i], ['Adaptador Wi-Fi', /adaptador|dongle|wifi|wi-fi/i], ['Antena', /antena|antenna/i], ['Switch / Hub', /switch|hub/i], ['Repetidor', /repetidor|extensor|extende/i], ['Cable de red', /cable|utp|patch/i], ['Otros', /./]],
    phone: [['Celular', /^celular|smartphone|iphone|galaxy|redmi|\bpoco\b|\bmoto\b/i], ['Accesorios', /capa|funda|pel[ií]cula|protector|soporte|cargador|flex|cable/i], ['Repuestos', /display|pantalla|bateria|batería|c[áa]mara|tapa|placa/i], ['Celular y otros', /./]],
    tablet: [['Tablet', /tablet|galaxy tab|ipad/i], ['E-Reader', /kindle|e-reader|ereader|lector/i], ['Accesorios', /capa|funda|teclado|soporte|cargador|lápiz|lapiz|película/i], ['Otros', /./]],
    tv: [['Televisor', /^tv|televisor|smart tv|led tv/i], ['Proyector', /proyector|projector/i], ['Antena', /antena|lnb/i], ['Soporte', /soporte|suporte/i], ['Control remoto', /control remoto|controle/i], ['Otros', /./]],
    supplies: [['Tóner', /toner|tonner/i], ['Tinta / Cartucho', /tinta|cartucho|botella/i], ['Papel / Etiquetas', /papel|resma|etiqueta|ribbon|cinta/i], ['3D', /filamento|resina/i], ['Pasta térmica / Otros', /./]],
    camera: [['Cámara', /c[aá]mara|gopro|filmadora/i], ['Lente', /lente|lens/i], ['Trípode', /tr[ií]pode|tripie|gimbal|estabilizador/i], ['Accesorios', /filtro|flash|bolsa|selfie|softbox/i], ['Otros', /./]],
    audio: [['Auricular / Headset', /auricular|headset|fone/i], ['Parlante / Soundbar', /parlante|speaker|soundbar|caixa de som/i], ['Micrófono', /microfono|micrófono/i], ['Home theater / Receiver', /home theater|receiver|amplificador/i], ['DJ / Profesional', /\bdj\b|mesa de som|toca disco|mixer/i], ['Otros', /./]],
    accessories: [['Maletín / Mochila', /maletin|maletín|mochila|bolso|funda|estuche/i], ['Hub / Adaptador', /hub|adaptador|dongle|conector|cable/i], ['Soporte / Base', /soporte|base/i], ['Cargador', /cargador/i], ['Otros', /./]],
    gaming: [['Consola', /consola|console|playstation|xbox|nintendo|switch/i], ['Juegos', /juego|game\b/i], ['Control', /control|joystick|mando/i], ['Realidad virtual', /vr|oculus|quest/i], ['Accesorios', /./]]
  };
  function itemSubcat(it, tileKey) {
    var rules = SUBCATS[tileKey]; if (!rules) return '';
    var name = it.name_full || '';
    for (var i = 0; i < rules.length; i++) if (rules[i][1].test(name)) return rules[i][0];
    return '';
  }
  var TILE_PC_CATS = { cpu: 1, mother: 1, gpu: 1, ram: 1, storage: 1, case: 1, cooler: 1, psu: 1 };
  var TILE_SUPPLIES_RE = /^(toner|tonner|tinta|cartucho|papel|resma|etiqueta|ribbon|cinta|botella de tinta|botellas de tinta)\b/;
  var TILE_ACCESSORY_RE = /^(silla|sillon|mesa|escritorio|alfombra|cabina|maletin|mochila|bolso|funda|estuche|hub|dongle|adaptador|cargador|soporte|base|organizador)\b/;

  function itemInTile(it, key) {
    if (!key || key === 'all') return true;
    var c = it.category;
    var t = norm(it.name_full);
    if (key === 'components') return !!TILE_PC_CATS[c];
    if (key === 'supplies') return c === 'thermal_paste' || (c === 'printer' && TILE_SUPPLIES_RE.test(t));
    if (key === 'printer') return c === 'printer' && !TILE_SUPPLIES_RE.test(t);
    if (key === 'tv') return c === 'tv' || c === 'projector';
    if (key === 'accessories') return c === 'other' || (c === 'peripheral' && TILE_ACCESSORY_RE.test(t));
    if (key === 'peripheral') return c === 'peripheral' && !TILE_ACCESSORY_RE.test(t);
    if (key === 'gaming') return c === 'console';
    return c === key;
  }
  function tileCount(key) {
    var n = 0;
    ITEMS.forEach(function (it) { if (itemInTile(it, key)) n++; });
    return n;
  }
  var SLOTS = ['cpu', 'mother', 'gpu', 'ram', 'storage', 'case', 'cooler', 'psu', 'thermal_paste'];
  var LEVEL_ES = { barato: 'Barato', intermedio: 'Intermedio', caro: 'Caro', sin_nivel: 'Sin nivel' };
  var LEVEL_ICON = { barato: '💚', intermedio: '💛', caro: '❤️', sin_nivel: '❔' };

  var PROFILES = [
    { key: 'gamer', label: '🎮 Gamer', desc: 'Máximo rendimiento en juegos.' },
    { key: 'diseno3d', label: '🎨 Diseño 3D', desc: 'Render, CAD, Blender.' },
    { key: 'video', label: '🎬 Edición de video', desc: 'Premiere, DaVinci.' },
    { key: 'streaming', label: '📺 Streaming', desc: 'Emitir en vivo.' },
    { key: 'oficina', label: '💼 Oficina', desc: 'Trabajo diario, económico.' },
    { key: 'ia', label: '🤖 IA local', desc: 'Modelos locales, mucha VRAM.' }
  ];

  /* ---------- aliases (búsqueda) ---------- */
  var ALIASES = {
    'r3': 'ryzen 3', 'r5': 'ryzen 5', 'r7': 'ryzen 7', 'r9': 'ryzen 9',
    'ryzen3': 'ryzen 3', 'ryzen5': 'ryzen 5', 'ryzen7': 'ryzen 7', 'ryzen9': 'ryzen 9',
    'i3': 'core i3', 'i5': 'core i5', 'i7': 'core i7', 'i9': 'core i9',
    'ultra5': 'core ultra 5', 'ultra7': 'core ultra 7', 'ultra9': 'core ultra 9',
    'ddr5': 'ddr5', 'ddr4': 'ddr4', 'ddr3': 'ddr3', 'lpddr5': 'lpddr5', 'lpddr4': 'lpddr4',
    'nvme': 'nvme', 'm.2': 'm2 nvme', 'm2': 'm2 nvme', 'ssd': 'ssd', 'hdd': 'hdd', 'sata': 'sata',
    'rtx': 'rtx nvidia', 'gtx': 'gtx nvidia', 'rx': 'rx radeon amd', 'radeon': 'radeon amd',
    'am4': 'am4', 'am5': 'am5', 'lga1700': 'lga1700', 'lga1851': 'lga1851', 'lga1200': 'lga1200', 'lga1151': 'lga1151',
    'psu': 'fuente psu', 'fuente': 'fuente psu', 'gabinete': 'gabinete case', 'cooler': 'cooler refrigeracion',
    'placa madre': 'mother placa madre', 'mother': 'mother placa madre', 'gpu': 'gpu tarjeta video', 'cpu': 'cpu procesador',
    'watts': 'w watts', 'w': 'w watts', 'mhz': 'mhz', 'gb': 'gb', 'tb': 'tb', 'atx': 'atx', 'matx': 'matx micro atx', 'itx': 'itx mini itx',
    'pasta termica': 'pasta termica', '80 plus': '80 plus', 'gold': 'gold', 'bronze': 'bronze', 'platinum': 'platinum'
  };

  /* ---------- text utils ---------- */
  function strip(s) { return (s || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function norm(s) { return strip(s).replace(/[\u2122\u00ae\u00a9\u2120]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }

  /* ---------- diálogos propios (evitan el "localhost dice" del navegador) ---------- */
  function closeMsg() { var m = document.getElementById('msg-modal'); if (m) m.remove(); }
  function msgBox(msg, withCancel) {
    closeMsg();
    var el = document.createElement('div');
    el.id = 'msg-modal'; el.className = 'msg-back';
    el.innerHTML = '<div class="msg-box" role="alertdialog" aria-modal="true">' +
      '<div class="msg-title">Presupuesto Vinader</div>' +
      '<p class="msg-text">' + esc(msg == null ? '' : msg) + '</p>' +
      '<div class="msg-actions">' + (withCancel ? '<button type="button" class="np-btn" data-msg-no>Cancelar</button>' : '') +
      '<button type="button" class="np-btn primary" data-msg-ok>Aceptar</button></div></div>';
    document.body.appendChild(el);
    return el;
  }
  function showMessage(msg) {
    var el = msgBox(msg, false);
    el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-msg-ok]')) closeMsg(); });
  }
  function showConfirm(msg, onYes) {
    var el = msgBox(msg, true);
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-msg-no]')) { closeMsg(); return; }
      if (e.target.closest('[data-msg-ok]')) { closeMsg(); onYes(); }
    });
  }
  function expandAliases(q) {
    var n = norm(q); if (!n) return n;
    var parts = n.split(' '); var out = parts.slice();
    if (ALIASES[n]) out.push(ALIASES[n]);
    for (var i = 0; i < parts.length; i++) if (ALIASES[parts[i]]) out.push(ALIASES[parts[i]]);
    for (var j = 0; j < parts.length - 1; j++) { var pair = parts[j] + ' ' + parts[j + 1]; if (ALIASES[pair]) out.push(ALIASES[pair]); }
    return out.join(' ');
  }

  function lev(a, b) {
    if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
    var prev = new Array(b.length + 1), cur = new Array(b.length + 1);
    for (var j = 0; j <= b.length; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      cur[0] = i;
      for (var k = 1; k <= b.length; k++) {
        var cost = a[i - 1] === b[k - 1] ? 0 : 1;
        cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + cost);
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[b.length];
  }
  function isSubsequence(needle, hay) {
    if (!needle) return true; var i = 0;
    for (var k = 0; k < hay.length && i < needle.length; k++) if (hay[k] === needle[i]) i++;
    return i === needle.length;
  }
  function tokenMatch(qtok, text) {
    if (text.indexOf(qtok) !== -1) return 1;            // substring
    if (qtok.length >= 4 && !/\d/.test(qtok) && isSubsequence(qtok, text)) return 0.7; // typo en palabras (no números)
    var words = text.split(' ');
    for (var i = 0; i < words.length; i++) {
      var w = words[i]; if (!w) continue;
      if (w.indexOf(qtok) === 0) return 0.85;           // prefijo
      if (qtok.length >= 5) {                           // tolerancia a typos solo en palabras largas
        var d = lev(qtok, w);
        var tol = qtok.length <= 7 ? 2 : 3;
        if (d <= tol) return 0.6;
        if (w.length >= qtok.length && lev(qtok, w.slice(0, qtok.length)) <= 1) return 0.55;
      }
    }
    return 0;
  }
  function fuzzyScore(query, text) {
    var t = norm(text); if (!t) return 0;
    var q = norm(query); if (!q) return 1;
    var expanded = expandAliases(q);
    var candidates = [q, expanded];
    var best = 0;
    for (var c = 0; c < candidates.length; c++) {
      var toks = candidates[c].split(' ').filter(Boolean); if (!toks.length) continue;
      var score = 0, matched = 0, hardFail = false;
      for (var i = 0; i < toks.length; i++) {
        var m = tokenMatch(toks[i], t);
        // tokens con números (32gb, 5070, 750w, am5…) son obligatorios: si no están, descartar
        if (m === 0 && /\d/.test(toks[i])) { hardFail = true; break; }
        score += m; if (m > 0) matched++;
      }
      if (hardFail) continue;
      var frac = matched / toks.length;
      var s = (score / toks.length) * (0.5 + 0.5 * frac);
      if (t.indexOf(candidates[c]) !== -1) s += 0.5;
      if (s > best) best = s;
    }
    return best;
  }

  /* ---------- compatibility ---------- */
  function socketNorm(s) { return s ? s.toUpperCase().replace(/\s+/g, '') : null; }
  function socketOf(it) { return it.compat && it.compat.socket ? socketNorm(it.compat.socket) : null; }
  function ddrOf(it) { return it.compat && (it.compat.ddr || it.compat.ram_type) ? (it.compat.ddr || it.compat.ram_type).toUpperCase() : null; }
  function ddrBase(it) { var d = ddrOf(it); return d ? d.replace(/^LP/, '') : null; }
  function ffOf(it) { return it.compat && it.compat.form_factor ? it.compat.form_factor : null; }
  function wattsOf(it) { return it.compat && typeof it.compat.watts === 'number' ? it.compat.watts : null; }
  function tdpOf(it) { return it.compat && typeof it.compat.tdp === 'number' ? it.compat.tdp : null; }
  function gpuLenOf(it) { return it.compat && typeof it.compat.length_mm === 'number' ? it.compat.length_mm : null; }

  function caseSupportsMother(caseFF, motherFF) {
    if (!caseFF || !motherFF) return null;
    var c = caseFF.toUpperCase(), m = motherFF.toUpperCase();
    var order = { 'ITX': 0, 'MITX': 0, 'MINI-ITX': 0, 'MATX': 1, 'MICRO-ATX': 1, 'DTX': 1, 'ATX': 2, 'E-ATX': 3, 'EATX': 3 };
    var rank = function (x) { x = x.replace(/\s+/g, ''); return order[x] != null ? order[x] : (x === 'MATX' ? 1 : x === 'ITX' ? 0 : 2); };
    var acceptedMax = c.indexOf('E-ATX') !== -1 || c.indexOf('EATX') !== -1 ? 3 : (c.indexOf('ATX') !== -1 ? 2 : (c.indexOf('MATX') !== -1 || c.indexOf('MICRO') !== -1 ? 1 : 0));
    return rank(m) <= acceptedMax;
  }

  function checkCompat(it, slot, selected) {
    var reasons = []; var hardBad = false; var unverified = false;
    var cpu = selected.cpu, mother = selected.mother, ram = selected.ram, kase = selected.case, cooler = selected.cooler, psu = selected.psu;

    if (it.category === 'mother' || slot === 'mother') {
      var mySocket = socketOf(it), cpuSocket = cpu ? socketOf(cpu) : null;
      if (cpuSocket && mySocket) { if (cpuSocket !== mySocket) { hardBad = true; reasons.push('Socket CPU ' + cpuSocket + ' ≠ placa ' + mySocket); } else reasons.push('Socket ' + mySocket + ' compatible'); }
      else if (cpu) unverified = true, reasons.push('Socket de placa no verificado');
    }
    if (it.category === 'cpu' || slot === 'cpu') {
      var myS = socketOf(it), mS = mother ? socketOf(mother) : null;
      if (mS && myS) { if (mS !== myS) { hardBad = true; reasons.push('Socket ' + myS + ' ≠ placa ' + mS); } else reasons.push('Socket ' + myS + ' compatible'); }
      else if (mother && !myS) unverified = true, reasons.push('Socket CPU no verificado');
    }
    if (it.category === 'ram' || slot === 'ram') {
      var myDdr = ddrOf(it), mDdr = mother ? ddrOf(mother) : null;
      if (mDdr && myDdr) { if (ddrBase(myDdr) !== ddrBase(mDdr)) { hardBad = true; reasons.push('RAM ' + myDdr + ' ≠ placa ' + mDdr); } else reasons.push('RAM ' + myDdr + ' compatible'); }
      else if (mother && !myDdr) unverified = true, reasons.push('Tipo RAM no verificado');
    }
    if (it.category === 'mother' || slot === 'mother') {
      var mDdr2 = ddrOf(it), rDdr = ram ? ddrOf(ram) : null;
      if (rDdr && mDdr2) { if (ddrBase(rDdr) !== ddrBase(mDdr2)) { hardBad = true; reasons.push('Placa ' + mDdr2 + ' ≠ RAM ' + rDdr); } else reasons.push('RAM ' + rDdr + ' compatible'); }
      else if (ram) unverified = true, reasons.push('RAM/placa no verificada');
    }
    if (it.category === 'case' || slot === 'case') {
      var myCaseFF = ffOf(it), mFF = mother ? ffOf(mother) : null;
      var sup = caseSupportsMother(myCaseFF, mFF);
      if (sup === false) { hardBad = true; reasons.push('Gabinete ' + myCaseFF + ' no soporta placa ' + mFF); }
      else if (sup === null && mother) unverified = true, reasons.push('Formato gabinete/placa no verificado');
      else if (sup === true) reasons.push('Formato ' + mFF + ' soportado');
    }
    if (it.category === 'mother' || slot === 'mother') {
      var myMFF = ffOf(it), cFF = kase ? ffOf(kase) : null;
      var sup2 = caseSupportsMother(cFF, myMFF);
      if (sup2 === false) { hardBad = true; reasons.push('Gabinete no soporta ' + myMFF); }
      else if (sup2 === null && kase) unverified = true, reasons.push('Formato placa no verificado');
    }
    if (it.category === 'gpu' || slot === 'gpu') {
      var myLen = gpuLenOf(it);
      if (kase && myLen == null) { unverified = true; reasons.push('Largo GPU no verificado'); }
    }
    if (it.category === 'cooler' || slot === 'cooler') {
      var myTdp = tdpOf(it), cTdp = cpu ? tdpOf(cpu) : null;
      if (cpu) { unverified = true; reasons.push('Socket cooler no verificado (ver specs)'); }
      if (myTdp != null && cTdp != null) { if (cTdp > myTdp) { hardBad = true; reasons.push('TDP CPU ' + cTdp + 'W > cooler ' + myTdp + 'W'); } else reasons.push('TDP ' + cTdp + 'W ≤ cooler ' + myTdp + 'W'); }
      else if (cpu) unverified = true, reasons.push('TDP no verificado');
    }
    if (it.category === 'cpu' || slot === 'cpu') {
      if (cooler) {
        var cTdp2 = tdpOf(it), myTdp2 = tdpOf(cooler);
        if (cTdp2 != null && myTdp2 != null && cTdp2 > myTdp2) { hardBad = true; reasons.push('TDP ' + cTdp2 + 'W > cooler ' + myTdp2 + 'W'); }
        else { unverified = true; reasons.push('Cooler socket/TDP no verificado'); }
      }
    }
    if (it.category === 'psu' || slot === 'psu') {
      var myW = wattsOf(it), rec = recommendedWatts(selected);
      if (myW != null && rec != null) { if (myW < rec) { hardBad = true; reasons.push('Fuente ' + myW + 'W < recomendado ~' + rec + 'W'); } else reasons.push(myW + 'W ≥ ~' + rec + 'W recomendado'); }
      else if (myW == null) { unverified = true; reasons.push('Watts fuente no verificados'); }
      else { unverified = true; reasons.push('Potencia total no verificada; recomendado ~' + rec + 'W'); }
    }
    if (it.category === 'storage' || slot === 'storage') {
      if (mother && !(it.compat && it.compat.storage_iface)) { unverified = true; reasons.push('Interfaz storage no verificada'); }
    }
    if (it.category === 'thermal_paste') reasons.push('Pasta térmica: sin requisitos de socket');

    var compat_status = hardBad ? 'incompatible' : (unverified ? 'no_verificada' : 'ok');
    return { ok: !hardBad, unverified: unverified, status: compat_status, reasons: reasons };
  }

  function recommendedWatts(selected) {
    var base = 100;
    var cpuT = selected.cpu ? (tdpOf(selected.cpu) || 65) : 65;
    var gpuT = selected.gpu ? (tdpOf(selected.gpu) || 150) : 0;
    if (selected.gpu && tdpOf(selected.gpu) == null) gpuT = 150;
    return Math.max(450, Math.ceil((base + cpuT + gpuT) * 1.2 / 50) * 50);
  }

  /* ---------- profile scoring (no atado a un modelo de CPU específico) ---------- */
  function profileScore(it, profile) {
    var s = 0; var name = norm(it.name_full); var cat = it.category;
    var gb = it.compat && it.compat.gb != null ? it.compat.gb : 0;
    var tb = it.compat && it.compat.tb != null ? it.compat.tb : 0;
    var cap = gb + tb * 1000;
    var tdp = tdpOf(it) || 0;
    var tier = it.gama && it.gama.tier === 'high' ? 2 : (it.gama && it.gama.tier === 'mid' ? 1 : 0);
    var priceUsd = typeof it.price_usd_approx === 'number' ? it.price_usd_approx : 1e9;
    function cheap() { return priceUsd < 150 ? 1 : 0; }
    switch (profile) {
      case 'gamer':
        if (cat === 'gpu') s += 3 + tier;
        if (cat === 'cpu') s += 1 + (tier >= 2 ? 1 : 0);
        if (cat === 'ram') { s += ddrBase(it) === 'DDR5' ? 1 : 0; s += cap >= 16 ? 1 : 0; }
        if (cat === 'mother') s += ddrBase(it) === 'DDR5' ? 1 : 0;
        if (/rtx|rx 7|rx 9|geforce|radeon/.test(name)) s += 1;
        if (cat === 'cooler') s += 1;
        break;
      case 'diseno3d':
        if (cat === 'gpu') { s += 3 + tier; s += (it.compat && it.compat.gb >= 12 ? 1 : 0); }
        if (cat === 'cpu') s += 1 + (tier >= 2 ? 1 : 0);
        if (cat === 'ram') s += cap >= 32 ? 2 : (cap >= 16 ? 1 : 0);
        if (/pro|studio|workstation|firepro|radeon pro/.test(name)) s += 1;
        break;
      case 'video':
        if (cat === 'cpu') s += 2 + (tier >= 2 ? 1 : 0);
        if (cat === 'ram') s += cap >= 32 ? 2 : (cap >= 16 ? 1 : 0);
        if (cat === 'storage') { s += cap >= 1000 ? 1 : 0; s += (it.compat && it.compat.storage_iface === 'nvme') ? 1 : 0; }
        if (cat === 'gpu') s += (it.compat && it.compat.gb >= 8 ? 1 : 0);
        break;
      case 'streaming':
        if (cat === 'cpu') { s += 2; s += (tier >= 2 ? 1 : 0); }
        if (/x3d|3d v-?cache/.test(name)) s += 1;
        if (cat === 'gpu') s += tier >= 1 ? 1 : 0;
        if (cat === 'ram') s += cap >= 16 ? 1 : 0;
        if (cat === 'cooler') s += 1;
        break;
      case 'oficina':
        s += cheap();
        if (cat === 'cpu') { s += (tier === 0 ? 1 : 0); s -= (tier === 2 ? 1 : 0); }
        if (tdp && tdp <= 65) s += 1;
        if (cat === 'ram') s += cap >= 8 ? 1 : 0;
        if (cat === 'storage') s += (it.compat && it.compat.storage_iface === 'nvme') ? 1 : 0;
        break;
      case 'ia':
        if (cat === 'gpu') { s += 3 + tier; s += (it.compat && it.compat.gb >= 16 ? 2 : (it.compat && it.compat.gb >= 8 ? 1 : 0)); }
        if (/rtx|radeon pro|arc/.test(name)) s += 1;
        if (cat === 'cpu') s += tier >= 2 ? 1 : 0;
        if (cat === 'ram') s += cap >= 32 ? 2 : (cap >= 16 ? 1 : 0);
        if (cat === 'storage') s += cap >= 1000 ? 1 : 0;
        break;
      default: s = 0;
    }
    return s;
  }

  /* ---------- state ---------- */
  var DATA = null, ITEMS = [], BYID = {};
  var state = { view: 'inicio', q: '', cat: '', tile: '', sub: '', tier: '', vendor: '', source: '', offers: '', offerOnly: false, verifiedOnly: false, selected: {}, profile: 'gamer', slotQ: {}, currency: 'usd', sort: 'relevancia', vista: 'tarjetas', img: null, budget: null, historyOpen: false, historyFolder: '', historyDraftId: null, historyDraftKey: '', needLogin: false, loginError: '', authUser: '', authRole: '', detail: null, users: null, userError: '', activity: null, clientes: null, historyQuery: '', historyDate: '', historyNum: '', historyClient: '', historyUser: '', userChosen: '', budgetSelRow: null };

  /* ---------- seguridad / sanitización ---------- */
  function esc(s) { return (s == null ? '' : String(s)).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function safeImg(u) { u = String(u || ''); return (/^https?:\/\//i.test(u) || /^data:image\//i.test(u)) ? u : ''; }
  function safeHref(u) { u = String(u || ''); return /^https?:\/\//i.test(u) ? u : '#'; }

  /* ---------- enlaces de ofertas: ComprasParaguai (varias tiendas) ---------- */
  var CPQ_SEARCH = 'https://www.comprasparaguai.com.br/busca/?q=';
  var OFFER_STOP = {};
  ('procesador processador cpu amd intel ryzen core placa mae madre video memoria ram gabinete case fuente fonte psu cooler refrigeracion refrigerador disipador ssd hdd disco solido sata nvme pci express gddr gamer gaming blanco negro white black rojo red azul blue rosa pink verde green rgb argb led fan fans kit con sin de para e com sem y and the a o hasta up base turbo frecuencia nucleos cores nuevo new version edicion micro atx itx eatx full mid tower mesh panoramico airflow snow pitch hielo v1 v2 v3 gen ddr wifi bluetooth ghz mhz rpm mm nm bits watts caja box').split(' ').forEach(function (w) { if (w) OFFER_STOP[w] = 1; });

  function normTxt(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }

  function devParts(it) {
    var s = normTxt(it.name_full).replace(/\b(lga|am)\s?\d+\b/g, ' ');
    var anchors = [], words = [];
    s.split(' ').forEach(function (t) {
      if (!t) return;
      if (/\d/.test(t)) {
        if (/^\d{1,2}$/.test(t)) return;
        if (/^\d+(\.\d+)?(ghz|mhz|rpm|mm|nm|bits?)$/.test(t)) return;
        if (it.category === 'cpu' && /^\d+mb$/.test(t)) return;
        anchors.push(t);
      } else if (t.length > 2 && !OFFER_STOP[t]) {
        words.push(t);
      }
    });
    anchors = anchors.filter(function (v, i) { return anchors.indexOf(v) === i; }).sort();
    words = words.filter(function (v, i) { return words.indexOf(v) === i; }).sort();
    return { anchors: anchors, words: words };
  }

  function deviceKey(it) {
    var p = devParts(it);
    if (!p.anchors.length) return '';
    return it.category + '#' + normTxt(it.brand) + '#' + p.anchors.join('|') + '#' + p.words.join('|');
  }

  function searchQuery(it) {
    var p = devParts(it);
    var q = [normTxt(it.brand)].concat(p.anchors.slice(0, 4), p.words.slice(0, 4)).join(' ').trim();
    return q || normTxt(it.name_full);
  }

  // Asigna a cada componente el enlace de ComprasParaguai con más ofertas:
  // - si es de ComprasParaguai: su propia ficha (ya compara varias tiendas)
  // - si es de otra fuente: la ficha de ComprasParaguai del mismo modelo si existe;
  //   si no existe, la búsqueda de ese modelo en ComprasParaguai.
  function markOffers() {
    var idx = {};
    ITEMS.forEach(function (it) {
      if (it.source !== 'comprasparaguai' || !it.product_url) return;
      var k = deviceKey(it); if (!k) return;
      var n = it.offers_count;
      if (!idx[k] || n > idx[k].count) idx[k] = { url: it.product_url, count: n };
    });
    ITEMS.forEach(function (it) {
      if (it.offers_url) return; // ya definido por el importador (ficha de ComprasParaguai)
      if (it.source === 'comprasparaguai' && it.product_url) {
        it.offers_url = it.product_url;
      } else {
        var hit = idx[deviceKey(it)];
        if (hit) { it.offers_url = hit.url; it.offers_count = hit.count; }
        else { it.offers_url = CPQ_SEARCH + encodeURIComponent(searchQuery(it)); it.offers_count = 0; }
      }
    });
  }

  function offersHref(it) { return safeHref(it.offers_url || it.product_url); }
  function offersLabel(it) {
    if (it.offers_count >= 2) return 'Ver ofertas (' + it.offers_count + ') ↗';
    if (it.offers_count === 0 && it.source !== 'comprasparaguai') return 'Buscar ofertas ↗';
    return 'Ver ficha ↗';
  }
  function offersTitle(it) {
    if (it.offers_count >= 2) return 'ComprasParaguai · ' + it.offers_count + ' ofertas de este componente';
    if (it.source !== 'comprasparaguai') return 'Buscar este componente en ComprasParaguai (compara varias tiendas)';
    return 'Ver ficha en ' + (it.source_name || 'la fuente');
  }
  function offerBtn(it) {
    return '<a class="btn-ficha" href="' + esc(offersHref(it)) + '" target="_blank" rel="noopener noreferrer" title="' + esc(offersTitle(it)) + '">' + esc(offersLabel(it)) + '</a>';
  }

  /* ---------- búsqueda por imagen (huellas visuales) ---------- */
  var IMAGE_HASH = (typeof window !== 'undefined' && window.IMAGE_HASH) ? window.IMAGE_HASH : {};

  // misma función que tools/imagehash.mjs: dHash 256-bit + color promedio
  function hashPixels(data, w, h) {
    var S = 16, gw = S + 1, gh = S;
    var gray = [];
    for (var by = 0; by < gh; by++) {
      for (var bx = 0; bx < gw; bx++) {
        var x0 = Math.floor(bx * w / gw), x1 = Math.max(x0 + 1, Math.floor((bx + 1) * w / gw));
        var y0 = Math.floor(by * h / gh), y1 = Math.max(y0 + 1, Math.floor((by + 1) * h / gh));
        var sum = 0, n = 0;
        for (var y = y0; y < y1; y++) {
          for (var x = x0; x < x1; x++) {
            var i = (y * w + x) * 4;
            sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            n++;
          }
        }
        gray.push(n ? sum / n : 0);
      }
    }
    var bits = 0n, idx = 0;
    for (var by2 = 0; by2 < gh; by2++) {
      for (var bx2 = 0; bx2 < gw - 1; bx2++) {
        if (gray[by2 * gw + bx2] > gray[by2 * gw + bx2 + 1]) bits |= (1n << BigInt(idx));
        idx++;
      }
    }
    var r = 0, g = 0, bl = 0, nn = 0;
    for (var yy = 0; yy < h; yy++) {
      for (var xx = 0; xx < w; xx++) {
        var ii = (yy * w + xx) * 4;
        r += data[ii]; g += data[ii + 1]; bl += data[ii + 2]; nn++;
      }
    }
    return { hash: bits.toString(16).padStart(64, '0'), r: Math.round(r / nn), g: Math.round(g / nn), b: Math.round(bl / nn) };
  }

  function hamming(a, b) {
    if (!a || !b || a.length !== b.length) return 256;
    var d = 0;
    for (var i = 0; i < a.length; i++) {
      var x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      while (x) { d += x & 1; x >>= 1; }
    }
    return d;
  }

  function colorDist(a, b) { return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b); }

  function imageMatches(sig) {
    var list = [];
    for (var id in IMAGE_HASH) {
      var parts = String(IMAGE_HASH[id]).split(',');
      var ih = { hash: parts[0], r: +parts[1] || 0, g: +parts[2] || 0, b: +parts[3] || 0 };
      var d = hamming(sig.hash, ih.hash);
      list.push({ id: id, dist: d, color: colorDist(sig, ih) });
    }
    list.sort(function (a, b) { return (a.dist - b.dist) || (a.color - b.color); });
    return list;
  }

  // Tasa comercial fijada por Vinader (el mercado puede diferir). Cambiar acá si varía.
  var FX_OVERRIDE = { PYG: 6500 };
  function fxRate(cur) { if (FX_OVERRIDE[cur]) return FX_OVERRIDE[cur]; var m = (DATA && DATA.meta && DATA.meta.fx && DATA.meta.fx.rates) || {}; return m[cur] != null ? m[cur] : null; }
  function usdOf(it) { return typeof it.price_usd_approx === 'number' ? it.price_usd_approx : null; }
  function fmtNum(n) { return Math.round(n).toLocaleString('es-PY'); }
  function fmtMarkedCurrency(value, currency) {
    if (typeof value !== 'number' || !isFinite(value) || value <= 0) return 's/ precio';
    var marked = value * PRICE_MULTIPLIER;
    if (currency === 'PYG') return 'Gs ' + fmtNum(marked);
    if (currency === 'USD') return 'US$ ' + marked.toFixed(2);
    if (currency === 'BRL') return 'R$ ' + marked.toFixed(2);
    return fmtNum(marked) + (currency ? ' ' + currency : '');
  }
  // Un solo valor final (precio de origen × margen) convertido a la moneda pedida:
  // el mismo cambio de precio se refleja igual en Gs, US$ y R$.
  function finalIn(it, cur) {
    var amount = typeof it.price === 'number' ? it.price : null;
    var from = it.currency || null;
    if (amount == null) { var u = usdOf(it); if (u == null) return null; amount = u; from = 'USD'; }
    if (!it.price_final) amount *= PRICE_MULTIPLIER; // precios ya finales no llevan margen
    var curU = String(cur || '').toUpperCase();
    var fromU = from ? String(from).toUpperCase() : null;
    if (cur === 'original' || curU === fromU) return { v: amount, c: fromU };
    // Misma conversión que la tienda de Vinader: Gs por moneda.
    var GS_PER = { PYG: 1, USD: 6270, BRL: 1092 };
    if (fromU === 'PYG' && GS_PER[curU]) return { v: amount / GS_PER[curU], c: curU };
    var fromRate = fromU === 'USD' ? 1 : fxRate(fromU);
    var toRate = curU === 'USD' ? 1 : fxRate(curU);
    if (!fromRate || !toRate) return null;
    return { v: amount / fromRate * toRate, c: curU };
  }
  function fmtPrice(it) {
    var f = finalIn(it, state.currency);
    if (!f) return 's/ precio';
    if (f.c === 'PYG') return 'Gs ' + fmtNum(f.v);
    if (f.c === 'USD') return 'US$ ' + f.v.toFixed(2);
    if (f.c === 'BRL') return 'R$ ' + f.v.toFixed(2);
    return fmtNum(f.v) + (f.c ? ' ' + f.c : '');
  }
  function fmtAmount(usd) {
    if (typeof usd !== 'number' || !isFinite(usd)) return '—';
    if (state.currency === 'pyg') { var p = fxRate('PYG'); return p ? 'Gs ' + fmtNum(usd * p) : 'US$ ' + usd.toFixed(2); }
    if (state.currency === 'brl') { var b = fxRate('BRL'); return b ? 'R$ ' + (usd * b).toFixed(2) : 'US$ ' + usd.toFixed(2); }
    return 'US$ ' + usd.toFixed(2);
  }
  function priceVal(it) { var u = usdOf(it); return (u != null && u > 0) ? u : 1e9; } // factor uniforme: orden asc/desc no cambia
  function money(it) {
    var main = fmtPrice(it);
    var source = it.price_final
      ? (it.price != null ? fmtNum(it.price) + (it.currency ? ' ' + it.currency : '') : 's/ precio')
      : fmtMarkedCurrency(it.price, it.currency || '');
    var sameCurrency = state.currency === 'original' ||
      (state.currency === 'usd' && it.currency === 'USD') ||
      (state.currency === 'pyg' && it.currency === 'PYG') ||
      (state.currency === 'brl' && it.currency === 'BRL');
    var sourceLine = source !== 's/ precio' && !sameCurrency ? '<br><span class="usd">Moneda fuente: ' + esc(source) + '</span>' : '';
    return '<div class="price"><span class="raw">' + esc(main) + '</span>' + sourceLine + '</div>';
  }
  function tierLabel(it, which) { var l = it.price_level || {}; var v = which === 'global' ? l.g : l.c; return v ? (LEVEL_ES[v] || v) : 'Sin nivel'; }
  function tierKey(it, which) { var l = it.price_level || {}; var v = which === 'global' ? l.g : l.c; return v || 'sin_nivel'; }

  function passesFilters(it) {
    if (!(usdOf(it) > 0)) return false;
    if (state.cat && it.category !== state.cat) return false;
    if (state.tile && !itemInTile(it, state.tile)) return false;
    if (state.sub && itemSubcat(it, state.tile) !== state.sub) return false;
    if (state.vendor && (it.vendor || '') !== state.vendor && !(it.sellers || []).some(function (s) { return s === state.vendor; })) return false;
    if (state.source && it.source !== state.source) return false;
    if (state.offers === '3plus' && !(it.offers_count >= 3)) return false;
    if (state.offerOnly && !(it.offer && it.offer.is_offer)) return false;
    if (state.verifiedOnly && it.compat_status === 'no_verificada') return false;
    if (state.tier) {
      var k = tierKey(it, 'category');
      if (state.tier === 'sin_nivel') { if (k !== 'sin_nivel') return false; }
      else if (k !== state.tier) return false;
    }
    return true;
  }

  function sortItems(items, relevanciaFallback) {
    var s = state.sort;
    if (s === 'relevancia' && relevanciaFallback) return relevanciaFallback(items);
    if (s === 'precio-asc') return items.slice().sort(function (a, b) { return priceVal(a) - priceVal(b); });
    if (s === 'precio-desc') return items.slice().sort(function (a, b) { return priceVal(b) - priceVal(a); });
    if (s === 'descuento') return items.slice().sort(function (a, b) { var da = (b.offer && b.offer.discount_pct) || 0, db = (a.offer && a.offer.discount_pct) || 0; return da - db || priceVal(a) - priceVal(b); });
    if (s === 'nombre') return items.slice().sort(function (a, b) { return (a.name_full || '').localeCompare(b.name_full || '', 'es'); });
    return items.slice().sort(function (a, b) { return priceVal(a) - priceVal(b); }); // relevancia sin búsqueda = precio asc
  }

  function thumb(it, cls) {
    var u = safeImg(it && it.image_url);
    return u ? '<img class="thumb ' + (cls || '') + '" loading="eager" decoding="async" referrerpolicy="no-referrer" src="' + esc(u) + '" alt="' + esc(it.name_full || '') + '" title="' + esc(it.name_full || '') + '">' : '<span class="thumb ph ' + (cls || '') + '" role="img" aria-label="Sin imagen disponible">🖥️</span>';
  }

  function vendorOf(it) { return it.vendor || (it.sellers && it.sellers[0]) || '—'; }

  function card(it, opts) {
    opts = opts || {};
    var tk = tierKey(it, 'category');
    var offer = it.offer && it.offer.is_offer;
    var verif = it.compat_status === 'no_verificada' ? 'noverif' : 'verif';
    var compatBadge = opts.compatStatus ? '<span class="badge ' + (opts.compatStatus === 'incompatible' ? 'noverif' : opts.compatStatus === 'ok' ? 'verif' : 'noverif') + '">' + esc(opts.compatStatus === 'incompatible' ? 'incompatible' : opts.compatStatus === 'ok' ? 'compatible' : 'compatibilidad no verificada') + '</span>' : '';
    var img = safeImg(it.image_url) ? '<img class="img" loading="lazy" src="' + esc(safeImg(it.image_url)) + '" alt="">' : '<div class="noimg">sin imagen</div>';
    var sellers = (it.sellers || []).filter(Boolean);
    var uniqSellers = sellers.filter(function (v, i) { return sellers.indexOf(v) === i; });
    var url = safeHref(it.product_url);
    return '<div class="card tier-' + tk + (opts.highlight ? ' hl' : '') + '" data-id="' + esc(it.id) + '">' +
      (offer ? '<span class="badge oferta">🏷️ ' + esc(it.offer.badge || 'Oferta') + (it.offer.discount_pct ? ' -' + it.offer.discount_pct + '%' : '') + '</span>' : '') +
      img +
      '<div class="name">' + esc(it.name_full) + '</div>' +
      '<div class="meta"><span class="badge">' + CAT_ICON[it.category] + ' ' + esc(CAT_ES[it.category]) + '</span>' +
      (isKbdLike(it) ? '<span class="badge">⌨ ' + esc(kbdLayoutLabel(it)) + '</span>' : '') +
      '<span class="badge src">' + esc(it.source_name) + '</span>' +
      (it.vendor ? '<span class="badge">' + esc(it.vendor) + '</span>' : '') +
      '<span class="badge ' + verif + '">' + (it.compat_status === 'no_verificada' ? 'compatibilidad no verificada' : it.compat_status) + '</span>' + compatBadge + '</div>' +
      money(it) +
      (offer && it.offer.old_price != null ? '<div class="old">antes ' + esc(fmtMarkedCurrency(it.offer.old_price, it.offer.old_currency || it.currency || '')) + '</div><div class="disc">ahorrás ' + esc(it.offer.savings != null ? fmtMarkedCurrency(it.offer.savings, it.offer.old_currency || it.currency || '') : '—') + '</div>' : '') +
      '<div class="meta"><span class="badge">' + esc(LEVEL_ICON[tk] || '') + ' ' + esc(tierLabel(it, 'category')) + '</span><span class="badge">Gama: ' + esc(it.gama ? it.gama.line : '') + ' · ' + esc(it.gama ? it.gama.tier : '') + '</span></div>' +
      (uniqSellers.length ? '<div class="src-link">Vendedores: ' + esc(uniqSellers.slice(0, 4).join(', ')) + (uniqSellers.length > 4 ? '…' : '') + '</div>' : '') +
      '<div class="src-link">🔗 <a href="' + esc(offersHref(it)) + '" target="_blank" rel="noopener noreferrer" title="' + esc(offersTitle(it)) + '">' + esc(it.offers_count >= 2 ? 'ver ofertas (' + it.offers_count + ') en ComprasParaguai ↗' : (it.source !== 'comprasparaguai' ? 'buscar ofertas en ComprasParaguai ↗' : 'ver en la fuente ↗')) + '</a>' + (it.source !== 'comprasparaguai' ? '<br><span class="muted">fuente: ' + esc(it.source_name) + '</span>' : '') + '</div>' +
      (it.compat && (it.compat.socket || it.compat.ddr) ? '<div class="src-link">' + esc([it.compat.socket, it.compat.ddr, it.compat.form_factor, it.compat.watts ? it.compat.watts + 'W' : null].filter(Boolean).join(' · ')) + '</div>' : '') +
      (it.specs && Object.keys(it.specs).length
        ? '<details class="specs"><summary>Especificaciones (' + Object.keys(it.specs).length + ')</summary><dl>' + Object.keys(it.specs).map(function (k) { return '<dt>' + esc(k) + '</dt><dd>' + esc(it.specs[k]) + '</dd>'; }).join('') + '</dl></details>'
        : '<div class="src-link muted">Sin especificaciones publicadas por la fuente.</div>') +
      '<div class="src-link">🔎 <a href="https://www.google.com/search?q=' + encodeURIComponent([it.brand, it.name_full, 'especificaciones'].filter(Boolean).join(' ')) + '" target="_blank" rel="noopener noreferrer">buscar especificaciones en internet ↗</a></div>' +
      '</div>';
  }

  /* ---------- ficha del producto (al tocar una tarjeta) ---------- */
  function closeDetail() { state.detail = null; var m = document.getElementById('detail-modal'); if (m) m.remove(); }
  function openDetail(it) {
    if (!it) return;
    state.detail = it;
    var old = document.getElementById('detail-modal'); if (old) old.remove();
    var rows = [];
    var c = it.compat || {};
    var compatEs = { socket: 'Socket', ddr: 'Memoria', ram_type: 'Tipo de RAM', form_factor: 'Formato', watts: 'Potencia', tdp: 'TDP', storage_iface: 'Interfaz', gb: 'Capacidad', tb: 'Capacidad', length_mm: 'Largo' };
    Object.keys(compatEs).forEach(function (k) { if (c[k] != null) rows.push([compatEs[k], String(c[k]) + (k === 'watts' || k === 'tdp' ? ' W' : (k === 'gb' ? ' GB' : (k === 'tb' ? ' TB' : (k === 'length_mm' ? ' mm' : ''))))]); });
    if (it.keyboard_layout !== undefined) rows.push(['Teclado', it.keyboard_layout || 'idioma no especificado']);
    if (it.gama && it.gama.line) rows.push(['Gama', it.gama.line + ' · ' + it.gama.tier]);
    rows.push(['Nivel de precio', tierLabel(it, 'category')]);
    if (it.specs) Object.keys(it.specs).forEach(function (k) { rows.push([k, it.specs[k]]); });
    rows.push(['Fuente', it.source_name]);
    if (it.vendor) rows.push(['Vendedor', it.vendor]);
    var sellers = (it.sellers || []).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    if (sellers.length) rows.push(['Tiendas', sellers.slice(0, 8).join(', ') + (sellers.length > 8 ? '…' : '')]);
    var img = safeImg(it.image_url);
    var el = document.createElement('div');
    el.id = 'detail-modal'; el.className = 'modal-back';
    el.innerHTML = '<div class="modal-card" role="dialog" aria-modal="true" aria-label="Detalles del producto">' +
      '<button type="button" class="modal-x" data-modal-close aria-label="Cerrar">✕</button>' +
      '<div class="modal-img">' + (img ? '<img src="' + esc(img) + '" alt="">' : '<div class="noimg">sin imagen</div>') + '</div>' +
      '<div class="modal-info"><h2>Detalles del producto</h2><h3>' + esc(it.name_full) + '</h3>' +
      rows.map(function (r) { return '<div class="spec-row"><b>' + esc(r[0]) + '</b>: ' + esc(r[1]) + '</div>'; }).join('') +
      '<div class="modal-price">' + money(it) + '</div>' +
      '<div class="modal-actions">' +
      '<a class="bbtn primary" href="' + esc(offersHref(it)) + '" target="_blank" rel="noopener noreferrer">Ver ofertas ↗</a>' +
      '<button type="button" class="bbtn" data-detail-budget="' + esc(it.id) + '">+ Presupuesto</button>' +
      '<button type="button" class="bbtn ghost" data-detail-share="' + esc(it.id) + '">Compartir ficha</button>' +
      '</div></div></div>';
    el.addEventListener('click', function (e) { if (e.target === el) closeDetail(); });
    document.body.appendChild(el);
  }
  function detailToBudget(it) {
    var f = finalIn(it, 'pyg');
    var usd = usdCostOf(it);
    if (usd) state.budget.costoUsd = String(usd);
    state.budget.rows.push({ desc: it.name_full, unit: f ? String(round5000(f.v)) : '', qty: '1', costUsd: usd || '' });
    state.budgetSelRow = state.budget.rows.length - 1;
    saveBudget(); closeDetail(); go('presupuesto');
  }

  /* ---------- helpers de agregación ---------- */
  function vendorsMap() {
    var map = {};
    ITEMS.forEach(function (it) {
      var names = [];
      if (it.vendor) names.push(it.vendor);
      (it.sellers || []).forEach(function (s) { if (s) names.push(s); });
      names.filter(function (v, i) { return names.indexOf(v) === i; }).forEach(function (n) {
        map[n] = map[n] || { name: n, count: 0, sources: {}, ofertas: 0 };
        map[n].count++; map[n].sources[it.source_name] = (map[n].sources[it.source_name] || 0) + 1;
        if (it.offer && it.offer.is_offer) map[n].ofertas++;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.count - a.count; });
  }

  /* ============================ PÁGINAS ============================ */

  function renderInicio(root) {
    var meta = DATA.meta || {}; var counts = meta.counts || {};
    var vendors = vendorsMap();
    var offers = ITEMS.filter(function (it) { return it.offer && it.offer.is_offer; }).sort(function (a, b) { return (b.offer.discount_pct || 0) - (a.offer.discount_pct || 0); }).slice(0, 8);
    var cats = CAT_ORDER.filter(function (c) { return (counts.per_category && counts.per_category[c]) > 0; });
    var pcCats = cats.filter(function (c) { return PC_CATS[c]; });
    var devCats = cats.filter(function (c) { return !PC_CATS[c] && c !== 'other'; });

    var html = '';
    html += '<section class="hero">';
    html += '<div class="hero-inner">';
    html += '<span class="hero-badge">Centrado en Vinader Computación · datos de 4 fuentes reales</span>';
    html += '<h1>Armá tu <span class="grad">PC</span> sin errores de compatibilidad</h1>';
    html += '<p class="hero-sub">Buscá cualquier componente o dispositivo —GPU, CPU, RAM, placa madre, monitor, notebook y más— con búsqueda inteligente, compará precios por nivel, mirá las ofertas y armá tu PC con piezas compatibles.</p>';
    html += '<div class="hero-search"><span class="search-ico">🔍</span><input id="hero-q" type="search" autocomplete="off" placeholder="Probá: Ryzen 7 · RTX 5070 · DDR5 32GB · AM5 · fuente 750W…" aria-label="Búsqueda principal"><button id="hero-go" type="button">Buscar</button></div>';
    html += '<div class="hero-examples">' + [['Ryzen 7', 'cpu'], ['RTX 5070', 'gpu'], ['DDR5 32GB', 'ram'], ['AM5', 'mother'], ['NVMe 1TB', 'storage'], ['fuente 750W', 'psu']].map(function (e) { return '<button class="chip" data-eg="' + esc(e[0]) + '" data-egcat="' + e[1] + '">' + esc(e[0]) + '</button>'; }).join('') + '</div>';
    html += '</div></section>';

    html += '<section class="stats">';
    html += '<div class="stat"><b>' + (counts.total || 0) + '</b><span>productos reales</span></div>';
    html += '<div class="stat"><b>' + (counts.offers || 0) + '</b><span>ofertas</span></div>';
    html += '<div class="stat"><b>' + vendors.length + '</b><span>vendedores</span></div>';
    html += '<div class="stat"><b>' + (meta.sources ? meta.sources.length : 4) + '</b><span>fuentes</span></div>';
    html += '<div class="stat"><b>' + cats.length + '</b><span>categorías</span></div>';
    html += '</section>';

    html += '<section class="block"><h2>Explorá por categoría</h2><p class="muted">Componentes de PC con su precio, nivel (Barato / Intermedio / Caro) y vendedor. La grilla principal mantiene 9 categorías de componentes (3×3).</p><div class="catgrid">';
    pcCats.forEach(function (c) {
      html += '<button class="catcard" data-cat="' + esc(c) + '"><span class="cat-ico">' + CAT_ICON[c] + '</span><span class="cat-name">' + esc(CAT_ES[c]) + '</span><span class="cat-count">' + (counts.per_category[c] || 0) + ' productos</span><span class="cat-go">Ver →</span></button>';
    });
    html += '</div>';
    if (devCats.length) {
      html += '<h2 style="margin-top:26px">Dispositivos y periféricos</h2><p class="muted">Monitores, notebooks, periféricos, redes, impresoras y más — también con datos reales de las 4 fuentes.</p><div class="catgrid">';
      devCats.forEach(function (c) {
        html += '<button class="catcard" data-cat="' + esc(c) + '"><span class="cat-ico">' + CAT_ICON[c] + '</span><span class="cat-name">' + esc(CAT_ES[c]) + '</span><span class="cat-count">' + (counts.per_category[c] || 0) + ' productos</span><span class="cat-go">Ver →</span></button>';
      });
      html += '</div>';
    }
    html += '</section>';

    html += '<section class="block"><div class="block-head"><h2>🏷️ Ofertas destacadas</h2><a class="link" href="#/ofertas">Ver todas →</a></div>';
    html += offers.length ? '<div class="grid">' + offers.map(function (it) { return card(it); }).join('') + '</div>' : '<div class="empty">Sin ofertas detectadas en el snapshot actual.</div>';
    html += '</section>';

    html += '<section class="block"><h2>¿Cómo funciona?</h2><div class="steps">' +
      '<div class="step"><span class="step-n">1</span><h3>Buscá</h3><p>Escribí con errores, mayúsculas o ™ como salga. La búsqueda entiende aliases (r7 = Ryzen 7, i5, RTX, DDR5…).</p></div>' +
      '<div class="step"><span class="step-n">2</span><h3>Compará</h3><p>Mirá precio original + moneda, nivel Barato/Intermedio/Caro, ofertas, gama y vendedor real.</p></div>' +
      '<div class="step"><span class="step-n">3</span><h3>Armá compatible</h3><p>Elegí piezas por slot y la web solo te muestra lo compatible (socket, DDR, watts, TDP, formato).</p></div>' +
      '<div class="step"><span class="step-n">4</span><h3>Comprá en la fuente</h3><p>Abri el enlace oficial del vendedor y verificá precio y stock antes de comprar.</p></div>' +
      '</div></section>';

    html += '<div class="note">⚠️ Herramienta <b>no oficial</b>. Datos reales (snapshot ' + esc(meta.snapshot_date || '') + '); precios y stock pueden cambiar. Compatibilidad inferida; verificá siempre con el vendedor.</div>';
    root.innerHTML = html;
  }

  function isKbdLike(it) { return it.category === 'notebook' || /teclado|keyboard/i.test(it.name_full || ''); }
  function kbdLayoutLabel(it) { return it.keyboard_layout || 'idioma no especificado'; }

  function specsStr(it) {
    var c = it.compat || {};
    var parts = [];
    if (isKbdLike(it)) parts.push('Teclado: ' + kbdLayoutLabel(it));
    if (c.socket) parts.push(c.socket);
    if (c.ddr || c.ram_type) parts.push((c.ddr || c.ram_type).toUpperCase());
    if (c.form_factor) parts.push(c.form_factor);
    if (c.watts) parts.push(c.watts + 'W');
    if (c.tdp) parts.push('TDP ' + c.tdp + 'W');
    if (c.storage_iface) parts.push(c.storage_iface.toUpperCase());
    if (c.gb) parts.push(c.gb + 'GB');
    if (c.tb) parts.push(c.tb + 'TB');
    if (c.length_mm) parts.push(c.length_mm + 'mm');
    return parts.join(' · ') || '—';
  }

  /* ---------- render progresivo (muchos productos) ---------- */
  var PAGE_CARDS = 60;
  var PAGE_ROWS = 120;
  var LAST_GROUPS = {};

  function groupBlock(c, arr) {
    LAST_GROUPS[c] = arr;
    var shown = arr.slice(0, PAGE_CARDS);
    var rest = arr.length - shown.length;
    return '<div class="group"><h3>' + CAT_ICON[c] + ' ' + esc(CAT_ES[c]) + ' <span class="muted">(' + arr.length + ')</span></h3>' +
      '<div class="grid">' + shown.map(function (it) { return card(it); }).join('') + '</div>' +
      (rest > 0 ? '<button class="more-btn" data-more="' + esc(c) + '" data-off="' + shown.length + '">Ver más (' + rest + ')</button>' : '') +
      '</div>';
  }

  function tableRow(it) {
    var vendor = vendorOf(it);
    var tk = tierKey(it, 'category');
    return '<tr class="tier-' + tk + '">' +
      '<td class="t-img">' + thumb(it) + '</td>' +
      '<td><span class="badge">' + CAT_ICON[it.category] + ' ' + esc(CAT_ES[it.category]) + '</span></td>' +
      '<td class="t-name">' + esc(it.name_full) + '</td>' +
      '<td class="t-specs muted">' + esc(specsStr(it)) + '</td>' +
      '<td class="t-price">' + esc(fmtPrice(it)) + (it.offer && it.offer.is_offer ? ' <span class="badge oferta">-' + esc(it.offer.discount_pct != null ? it.offer.discount_pct : '') + '%</span>' : '') + '</td>' +
      '<td class="t-vendor">' + esc(vendor) + '</td>' +
      '<td class="t-links">' + offerBtn(it) + (it.source !== 'comprasparaguai' ? '<a class="src-mini" href="' + esc(safeHref(it.product_url)) + '" target="_blank" rel="noopener noreferrer">fuente: ' + esc(it.source_name) + ' ↗</a>' : '') + '</td>' +
      '</tr>';
  }

  function renderTabla(items) {
    var byCat = {};
    items.forEach(function (it) { (byCat[it.category] = byCat[it.category] || []).push(it); });
    var cats = CAT_ORDER.filter(function (c) { return byCat[c] && byCat[c].length; });
    var html = '<div class="table-wrap"><table class="cat-table"><thead><tr><th></th><th>Categoría</th><th>Componente (nomenclatura)</th><th>Especificaciones</th><th>Precio</th><th>Proveedor</th><th></th></tr></thead><tbody>';
    cats.forEach(function (c) {
      LAST_GROUPS[c] = byCat[c];
      var shown = byCat[c].slice(0, PAGE_ROWS);
      var rest = byCat[c].length - shown.length;
      html += '<tr class="t-group"><td colspan="7">' + CAT_ICON[c] + ' ' + esc(CAT_ES[c]) + ' <span class="muted">(' + byCat[c].length + ')</span></td></tr>';
      html += shown.map(tableRow).join('');
      if (rest > 0) html += '<tr class="t-more"><td colspan="7"><button class="more-btn" data-more-rows="' + esc(c) + '" data-off="' + shown.length + '">Ver más (' + rest + ')</button></td></tr>';
    });
    return html + '</tbody></table></div>';
  }

  function renderCatLanding() {
    var html = '<section class="catalog-showcase">' +
      '<h1 class="catalog-title">Catálogo</h1>' +
      '<div class="cat-tiles">';
    CAT_TILES.forEach(function (t) {
      html += '<button type="button" class="cat-tile" data-tile="' + esc(t.key) + '" title="' + esc(tileCount(t.key) + ' productos') + '">' +
        '<span class="cat-tile-ico" aria-hidden="true">' + t.icon + '</span>' +
        '<span class="cat-tile-lbl">' + esc(t.label) + '</span>' +
        '</button>';
    });
    html += '</div>' +
      '<div class="cat-tiles-foot"><button type="button" class="link" data-all-products>Ver todos los productos (' + fmtNum(ITEMS.length) + ') →</button></div>' +
      '</section>';
    return html;
  }

  function renderCatalogo(root) {
    // búsqueda por imagen: prioritaria sobre el texto
    if (state.img && state.img.sig) {
      var rank = imageMatches(state.img.sig);
      var comment = (state.img.comment || '').trim();
      var seen = {};
      var visual = rank.filter(function (r) { return r.dist <= 24; }).map(function (r) { return BYID[r.id]; }).filter(Boolean);
      var visualTop = visual.slice(0, 40);
      var htmlImg = '<h1>📷 Búsqueda por imagen</h1>';
      htmlImg += '<div class="imgsearch-banner">' + (state.img.preview ? '<img class="thumb" src="' + esc(state.img.preview) + '" alt="imagen buscada">' : '') +
        '<div><b>' + visual.length + ' coincidencia' + (visual.length !== 1 ? 's' : '') + ' visual' + (visual.length !== 1 ? 'es' : '') + '</b>' +
        (comment ? ' con comentario “' + esc(comment) + '”' : '') +
        '<br><span class="muted">Las más parecidas a la imagen; ordenadas por similitud visual.</span></div>' +
        '<button class="link" data-clear-img>Quitar imagen</button></div>';
      var final = [];
      if (comment) {
        var withComment = visualTop.filter(function (it) { return fuzzyScore(comment, it.name_full + ' ' + it.brand + ' ' + (it.vendor || '')) > 0.18; });
        var textOnly = ITEMS.filter(function (it) { return fuzzyScore(comment, it.name_full + ' ' + it.brand) > 0.18; });
        withComment.forEach(function (it) { seen[it.id] = 1; final.push(it); });
        visualTop.forEach(function (it) { if (!seen[it.id]) { seen[it.id] = 1; final.push(it); } });
        textOnly.forEach(function (it) { if (!seen[it.id]) { seen[it.id] = 1; final.push(it); } });
      } else {
        final = visualTop;
      }
      if (!final.length) { root.innerHTML = htmlImg + '<div class="empty">No encontré componentes parecidos a esa imagen. Probá con otra foto o agregá un comentario (marca, modelo).</div>'; return; }
      if (state.vista === 'tabla') {
        root.innerHTML = htmlImg + renderTabla(final);
      } else {
        var byC = {}; final.forEach(function (it) { (byC[it.category] = byC[it.category] || []).push(it); });
        var body = '';
        CAT_ORDER.forEach(function (c) {
          var arr = byC[c]; if (!arr || !arr.length) return;
          body += groupBlock(c, arr);
        });
        root.innerHTML = htmlImg + body;
      }
      return;
    }

    var q = state.q.trim();
    var hasFilters = !!(q || state.cat || state.tile || state.tier || state.vendor || state.source || state.offers || state.offerOnly || state.verifiedOnly);
    if (!hasFilters) { root.innerHTML = renderCatLanding(); return; }

    var tile = state.tile && state.tile !== 'all' ? TILE_BY_KEY[state.tile] : null;
    var items = ITEMS.filter(passesFilters);
    if (q) {
      items = items.map(function (it) { return { it: it, score: fuzzyScore(q, it.name_full + ' ' + it.brand + ' ' + (it.vendor || '')) }; })
        .filter(function (x) { return x.score > 0.18; }).sort(function (a, b) { return b.score - a.score; }).map(function (x) { return x.it; });
    } else {
      items = sortItems(items);
    }
    var back = '<div class="cat-back-row"><button type="button" class="link cat-back" data-cats-back>← Volver a categorías</button></div>';
    var head = tile ? '<h1>' + tile.icon + ' ' + esc(tile.label) + '</h1>' : (state.cat ? '<h1>' + CAT_ICON[state.cat] + ' ' + esc(CAT_ES[state.cat]) + '</h1>' : '<h1>📦 Catálogo</h1>');
    var subHtml = '';
    if (tile && SUBCATS[tile.key]) {
      var subCounts = {};
      ITEMS.filter(function (it) { return itemInTile(it, tile.key); }).forEach(function (it) { var s = itemSubcat(it, tile.key); if (s) subCounts[s] = (subCounts[s] || 0) + 1; });
      var subLabels = SUBCATS[tile.key].map(function (r) { return r[0]; }).filter(function (l) { return subCounts[l]; });
      if (subLabels.length > 1) {
        subHtml = '<div class="subcats">' + subLabels.map(function (l) {
          return '<button type="button" class="subcat' + (state.sub === l ? ' active' : '') + '" data-sub="' + esc(l) + '">' + esc(l) + ' (' + subCounts[l] + ')</button>';
        }).join('') + '</div>';
      }
    }
    var html = back + head + subHtml + '<p class="muted">' + items.length + ' de ' + ITEMS.length + ' productos' +
      (q ? ' · búsqueda difusa con tolerancia a errores, ignora ™/®, alias' : (tile ? ' · categoría del catálogo Vinader' : '')) + '</p>';
    if (!items.length) { root.innerHTML = html + '<div class="empty">Sin resultados. Probá con otros términos o limpiá filtros.</div>'; return; }
    if (state.vista === 'tabla') {
      html += renderTabla(items);
    } else {
      var byCat = {}; CAT_ORDER.forEach(function (c) { byCat[c] = []; });
      items.forEach(function (it) { (byCat[it.category] = byCat[it.category] || []).push(it); });
      CAT_ORDER.forEach(function (c) {
        var arr = byCat[c]; if (!arr || !arr.length) return;
        html += groupBlock(c, arr);
      });
    }
    root.innerHTML = html;
  }

  function renderOfertas(root) {
    var items = ITEMS.filter(function (it) { return it.offer && it.offer.is_offer; }).filter(passesFilters);
    var q = state.q.trim(); if (q) items = items.filter(function (it) { return fuzzyScore(q, it.name_full) > 0.18; });
    items = sortItems(items, function (arr) { return arr.slice().sort(function (a, b) { return ((b.offer && b.offer.discount_pct) || 0) - ((a.offer && a.offer.discount_pct) || 0); }); });
    var html = '<h1>🏷️ Ofertas</h1><p class="muted">' + items.length + ' productos reales con descuento detectado (precio anterior &gt; precio actual en la fuente). Nada inventado.</p>';
    if (!items.length) { root.innerHTML = html + '<div class="empty">Sin ofertas con el filtro actual.</div>'; return; }
    html += state.vista === 'tabla' ? renderTabla(items) : '<div class="grid">' + items.map(function (it) { return card(it); }).join('') + '</div>';
    root.innerHTML = html;
  }

  function renderVendedores(root) {
    var arr = vendorsMap();
    var q = state.q.trim(); if (q) arr = arr.filter(function (v) { return fuzzyScore(q, v.name) > 0.18; });
    var html = '<h1>🏪 Vendedores</h1><p class="muted">' + arr.length + ' vendedores reales detectados. <b>Vinader Computación</b> es el vendedor principal; ComprasParaguai es un comparador que agrega vendedores de Ciudad del Este y alrededores.</p>';
    html += '<div class="vendors">' + arr.map(function (v) {
      var srcs = Object.keys(v.sources).map(function (s) { return s + ' (' + v.sources[s] + ')'; }).join(', ');
      var principal = v.name === 'Vinader Computación' ? ' <span class="badge verif">principal</span>' : '';
      return '<div class="v"><div class="v-head"><b>' + esc(v.name) + '</b>' + principal + '</div><span class="pill">' + v.count + ' productos</span>' + (v.ofertas ? '<span class="pill oferta">' + v.ofertas + ' ofertas</span>' : '') + '<div class="muted" style="font-size:12px">' + esc(srcs) + '</div></div>';
    }).join('') + '</div>';
    root.innerHTML = html;
  }

  function renderGamas(root) {
    var meta = DATA.meta || {}; var pl = meta.price_levels || {};
    var html = '<h1>🎚️ Gamas y niveles</h1>';

    html += '<h2>Niveles de precio</h2>';
    html += '<div class="note">Nivel por <b>tercios (tertiles)</b> sobre precio normalizado a <b>' + esc(pl.comparison_currency || 'USD') + ' aprox.</b> Barato / Intermedio / Caro es una referencia de rango, no una calificación de calidad. Categoría con &lt;3 items con precio → <b>sin nivel suficiente</b>.</div>';
    var cg = pl.counts_global || {}; var glob = pl.global || {};
    html += '<div class="stats"><div class="stat"><b>' + (cg.barato || 0) + '</b><span>Barato</span></div><div class="stat"><b>' + (cg.intermedio || 0) + '</b><span>Intermedio</span></div><div class="stat"><b>' + (cg.caro || 0) + '</b><span>Caro</span></div><div class="stat"><b>' + (glob.n || 0) + '</b><span>con precio</span></div></div>';
    var per = pl.per_category || {}; var counts = pl.counts_per_category || {};
    html += '<table><thead><tr><th>Categoría</th><th>n</th><th>Barato</th><th>Intermedio</th><th>Caro</th><th>cortes USD aprox.</th></tr></thead><tbody>';
    CAT_ORDER.forEach(function (c) {
      var p = per[c] || {}; var cnt = counts[c] || {};
      if (!(p.n > 0)) return;
      var markedCuts = p.cuts ? p.cuts.map(function (cut) { return Math.round(cut * PRICE_MULTIPLIER * 100) / 100; }) : null;
      html += '<tr><td>' + CAT_ICON[c] + ' ' + esc(CAT_ES[c]) + '</td><td>' + (p.n || 0) + '</td><td>' + (cnt.barato || 0) + '</td><td>' + (cnt.intermedio || 0) + '</td><td>' + (cnt.caro || 0) + '</td><td class="muted">' + esc(JSON.stringify(markedCuts)) + '</td></tr>';
    });
    html += '</tbody></table>';

    html += '<h2>Gamas (línea + tier)</h2><p class="muted">Gama = línea de producto + tier inferido (entry/mid/high). Distinto del nivel de precio. Inferido del nombre/specs; verificá.</p>';
    var map = {};
    ITEMS.forEach(function (it) {
      var line = it.gama && it.gama.line ? it.gama.line : 'Sin gama'; var tier = it.gama && it.gama.tier ? it.gama.tier : 'entry';
      var key = line + '||' + tier; map[key] = map[key] || { line: line, tier: tier, count: 0, items: [] }; map[key].count++; if (map[key].items.length < 2) map[key].items.push(it);
    });
    var arr = Object.keys(map).map(function (k) { return map[k]; });
    var tierOrder = { high: 0, mid: 1, entry: 2 };
    arr.sort(function (a, b) { return (tierOrder[a.tier] - tierOrder[b.tier]) || (b.count - a.count); });
    html += '<table><thead><tr><th>Gama</th><th>Tier</th><th>#</th><th>Ejemplo</th></tr></thead><tbody>' + arr.slice(0, 120).map(function (v) {
      return '<tr><td><b>' + esc(v.line) + '</b></td><td><span class="badge">' + esc(v.tier) + '</span></td><td>' + v.count + '</td><td class="muted" style="font-size:12px">' + v.items.map(function (it) { return esc(it.name_full.slice(0, 55)); }).join('<br>') + '</td></tr>';
    }).join('') + '</tbody></table>';
    root.innerHTML = html;
  }

  function renderGuia(root) {
    var html = '<h1>📖 Guía</h1>';
    html += '<div class="block"><h2>¿Qué se verifica para la compatibilidad?</h2><ul class="guide">' +
      '<li><b>Socket</b> — el CPU y la placa madre deben compartir socket (AM4, AM5, LGA1700, LGA1851…).</li>' +
      '<li><b>Memoria</b> — la RAM debe ser del tipo que acepta la placa (DDR4 vs DDR5).</li>' +
      '<li><b>Fuente (PSU)</b> — potencia suficiente: se recomienda ≈ (base + TDP CPU + TDP GPU) × 1.2, mínimo 450W.</li>' +
      '<li><b>Cooler</b> — debe soportar el socket del CPU y disipar su TDP (en watts).</li>' +
      '<li><b>Gabinete</b> — formato de placa (ATX / mATX / ITX) y largo de la placa de video.</li>' +
      '</ul>';
    html += '<div class="note warn-note">Si una pieza no trae datos suficientes en su nombre, se marca <b>“compatibilidad no verificada”</b> en lugar de ocultarla. Siempre confirmá con el vendedor.</div></div>';

    html += '<div class="block"><h2>Niveles Barato / Intermedio / Caro</h2><p>Se calculan por <b>tercios</b> dentro de cada categoría usando el precio normalizado a USD aprox. Es orientativo para ubicar cada componente en su rango de precio; no es una calificación de calidad.</p></div>';

    html += '<div class="block"><h2>Consejos para armar</h2><ul class="guide">' +
      '<li>Elegí primero <b>CPU + placa madre</b> (mismo socket) y <b>RAM</b> (tipo correcto).</li>' +
      '<li>Para <b>gaming</b> invertí más en GPU; para <b>3D/edición</b>, más en CPU y RAM (32GB+).</li>' +
      '<li>No escatimes en la <b>fuente</b>: una fuente de calidad evita daños.</li>' +
      '<li>Verificá que el <b>gabinete</b> tenga espacio para tu GPU y tu cooler.</li>' +
      '<li>Siempre revisá precio y stock en la fuente oficial antes de comprar.</li>' +
      '</ul></div>';

    html += '<div class="block"><h2>Preguntas frecuentes</h2><div class="faq">' +
      '<div class="faq-item"><h3>¿Los precios están actualizados?</h3><p>Son un <b>snapshot</b> (fecha indicada). Las conversiones entre monedas usan la tasa real del snapshot y son aproximadas.</p></div>' +
      '<div class="faq-item"><h3>¿Esta web es oficial de Vinader Computación?</h3><p>No. Es una herramienta <b>no oficial</b> que reúne datos públicos de 4 tiendas; los enlaces llevan a la fuente original.</p></div>' +
      '<div class="faq-item"><h3>¿Cómo funciona la búsqueda?</h3><p>Es difusa: tolera errores de tipeo, ignora ™/® y acentos, y entiende alias (r7 = Ryzen 7, i5, RTX, DDR5, NVMe, M.2…).</p></div>' +
      '</div></div>';
    root.innerHTML = html;
  }

  function renderFuentes(root) {
    var meta = DATA.meta || {};
    var html = '<h1>ℹ️ Fuentes de datos</h1>';
    html += '<p class="muted">Los componentes provienen <b>solo</b> de estas fuentes. Datos reales; nada inventado. Snapshot ' + esc(meta.snapshot_date || '') + '.</p>';
    html += '<div class="sources">';
    (meta.sources || []).forEach(function (s) {
      var st = s.status || {};
      if (s.key === 'comprasparaguai') {
        var models = ITEMS.filter(function (it) { return it.source === s.key; });
        st = Object.assign({}, st, {
          items_pc_parts: models.length,
          offers_seen: models.reduce(function (sum, it) { return sum + it.offers_count; }, 0),
          sellers_seen: new Set(models.flatMap(function (it) { return it.sellers; })).size
        });
      }
      html += '<div class="source-card"><div class="v-head"><b>' + esc(s.name) + '</b> <span class="badge ' + (st.reachable ? 'verif' : 'noverif') + '">' + (st.reachable ? 'accesible' : 'no accesible') + '</span></div>' +
        '<a class="muted" href="' + esc(safeHref(s.url)) + '" target="_blank" rel="noopener noreferrer" style="font-size:12px;word-break:break-all">' + esc(s.url) + ' ↗</a>' +
        '<div style="margin-top:8px">' +
        '<span class="pill">' + (st.items_pc_parts != null ? st.items_pc_parts : 0) + ' componentes</span>' +
        '<span class="pill">' + (st.total_seen != null ? st.total_seen : '?') + ' vistos</span>' +
        (st.offers_seen ? '<span class="pill oferta">' + st.offers_seen + ' ofertas</span>' : '') +
        (st.sellers_seen ? '<span class="pill">' + st.sellers_seen + ' vendedores</span>' : '') +
        '</div>' +
        '<div class="muted" style="font-size:12px;margin-top:6px">Método: ' + esc(st.method || '—') + '</div>' +
        (st.notes && st.notes.length ? '<ul class="compat-list">' + st.notes.map(function (n) { return '<li class="warn">' + esc(n) + '</li>'; }).join('') + '</ul>' : '') +
        '</div>';
    });
    html += '</div>';
    var fx = meta.fx || {};
    html += '<h2>Tipo de cambio</h2><div class="note">Tasa real (no inventada): ' + esc(fx.source || '—') + (fx.time_last_update_utc ? ' · actualizada ' + esc(fx.time_last_update_utc) : '') + '. Las conversiones entre monedas son <b>aproximadas</b>; se conserva la moneda de origen de cada producto.</div>';
    html += '<div class="note">🔗 Los botones <b>“Ver ofertas”</b> abren <b>ComprasParaguai</b>, que compara varias tiendas: muestran el número de ofertas de ese componente. Si el componente no tiene ficha en ComprasParaguai, el botón abre la búsqueda de ese modelo ahí. El precio de la fila sigue siendo el de la tienda indicada en <b>Proveedor</b>; el enlace “fuente: …” va directo a esa tienda.</div>';
    root.innerHTML = html;
  }

  function renderContacto(root) {
    var meta = DATA.meta || {};
    var html = '<h1>✉️ Contacto y fuentes</h1>';
    html += '<div class="note warn-note">Este sitio es una herramienta <b>no oficial</b> y no representa a Vinader Computación ni a las demás tiendas. Para comprar, precios y stock, contactá directamente a cada fuente.</div>';
    html += '<div class="block"><h2>Fuentes de datos</h2><div class="sources">';
    (meta.sources || []).forEach(function (s) {
      var url = safeHref(s.url);
      html += '<a class="source-card" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"><b>' + esc(s.name) + '</b><span class="muted">' + esc(url.replace(/^https?:\/\//, '')) + '</span></a>';
    });
    html += '</div></div>';
    html += '<div class="block"><h2>Sobre los datos</h2><ul class="guide">' +
      '<li>Snapshot: <b>' + esc(meta.snapshot_date || '') + '</b> · generado ' + esc(meta.generated_at || '') + '.</li>' +
      '<li>Se conserva la moneda de origen; las conversiones usan tasa real y son aproximadas.</li>' +
      '<li>Compatibilidad y gamas se <b>infieren</b> del nombre/specs; no reemplazan la verificación del vendedor.</li>' +
      '<li>Dataset re-ejecutable: <code>node tools/scrape.mjs</code>.</li>' +
      '</ul></div>';
    html += '<div class="block"><h2>¿Necesitás un presupuesto?</h2>' +
      '<p class="muted">Armá una hoja con tus datos, los ítems y el total, y descargala en PDF desde el navegador.</p>' +
      '<a class="btn-ficha" href="#/presupuesto">🧾 Ir a Presupuesto</a></div>';
    root.innerHTML = html;
  }

  /* ---------- Presupuesto (después de Contacto) ---------- */
  var BUDGET_KEY = 'vinader.presupuesto.v1';

  function budgetToday() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // Teléfono con espacios automáticos (0981 123 456), manteniendo la posición del cursor.
  function formatPhoneInput(el) {
    var caret = el.selectionStart == null ? el.value.length : el.selectionStart;
    var digitsBefore = el.value.slice(0, caret).replace(/\D/g, '').length;
    var d = el.value.replace(/\D/g, '').slice(0, 10);
    var out = d.length > 7 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : d.length > 4 ? d.slice(0, 4) + ' ' + d.slice(4) : d;
    el.value = out;
    var pos = 0, seen = 0;
    while (pos < out.length && seen < digitsBefore) { if (/\d/.test(out.charAt(pos))) seen++; pos++; }
    el.setSelectionRange(pos, pos);
  }
  // Número de presupuesto con 3 dígitos: 1 → 001, 12 → 012, 999 → 999.
  function pad3(n) {
    var s = String(n == null ? '' : n).trim();
    return /^\d+$/.test(s) ? s.padStart(3, '0') : s;
  }
  function emptyBudgetRow() { return { desc: '', unit: '', qty: '' }; }
  // Descarga de carpetas del historial como archivo JSON (el navegador la guarda en Descargas).
  function fileSafe(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, ''); }
  function downloadJson(filename, obj) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  // Separador de miles con punto: 1000 → 1.000, 10000 → 10.000, 100000 → 100.000.
  function groupThousands(v) {
    var digits = String(v == null ? '' : v).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  // Número correlativo único para todos los vendedores: 1, 2, 3…
  function nextSharedNumber() {
    var h = loadHistory(), max = 0;
    Object.keys(h).forEach(function (k) {
      (h[k].entries || []).forEach(function (e) {
        var raw = String(e.numero || '').trim();
        if (!/^\d+$/.test(raw)) return;
        var n = Number(raw); if (n > max) max = n;
      });
    });
    return pad3(max + 1);
  }
  function defaultBudget() {
    return {
      numero: '', vendedor: '', fecha: budgetToday(),
      ciudad: '', direccion: 'ENCARNACIÓN - PADRE KREUSSER 383', telVentas: '', telServicio: '',
      cliente: '', ruc: '', pago: 'Contado', observaciones: '', ivaOn: true, priceMarkupVersion: PRICE_MULTIPLIER,
      correo: '', telefono: '0985 722440', telefonoCliente: '', tipoDoc: 'Cédula', costoUsd: '', cotizacion: '6500', ganancia: '46', iva: 'SI', itau: 'SI', sudameris: 'SI',
      rows: [emptyBudgetRow()]
    };
  }
  function loadBudget() {
    var b = null;
    try { b = JSON.parse(localStorage.getItem(BUDGET_KEY) || 'null'); } catch (e) { b = null; }
    if (!b || typeof b !== 'object') b = defaultBudget();
    if (b.promo != null) delete b.promo;
    state.historyDraftId = b._histId || null; state.historyDraftKey = b._histKey || null;
    delete b._histId; delete b._histKey;
    if (!Array.isArray(b.rows) || !b.rows.length) b.rows = [emptyBudgetRow(), emptyBudgetRow(), emptyBudgetRow()];
    var markupVersion = Number(b.priceMarkupVersion);
    if (!isFinite(markupVersion)) {
      b.rows.forEach(function (r) {
        if (!r || !r.matchName || r.manualPrice) return;
        var previous = Number(r.matchPrice) || 0;
        if (previous <= 0) return;
        var unit = parseBudgetNum(r.unit);
        if (unit <= 0 || Math.abs(unit - previous) <= 1) {
          var marked = Math.round(previous * PRICE_MULTIPLIER);
          r.unit = String(marked); r.matchPrice = marked;
        }
      });
    }
    b.priceMarkupVersion = PRICE_MULTIPLIER;

    // Fecha automática del día. Se respeta solo si el presupuesto venía del historial
    // (con _histId), para no cambiarle la fecha a un presupuesto ya guardado.
    if (!b.fecha || !state.historyDraftId) b.fecha = budgetToday();
    if (!b.tipoDoc) b.tipoDoc = 'Cédula'; // cédula por defecto
    ['cliente', 'direccion', 'observaciones'].forEach(function (k) { if (b[k]) b[k] = String(b[k]).toUpperCase(); });
    if (!b.direccion) b.direccion = 'ENCARNACIÓN - PADRE KREUSSER 383';
    return b;
  }
  function saveBudget() {
    try {
      var copy = Object.assign({}, state.budget, { _histId: state.historyDraftId || '', _histKey: state.historyDraftKey || '' });
      localStorage.setItem(BUDGET_KEY, JSON.stringify(copy));
    } catch (e) {}
    scheduleHistoryAutosave();
  }

  /* ---------- historial: una carpeta por cliente ---------- */
  var HISTORY_KEY = 'vinader.historial.v1';
  function loadHistory() { try { var h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '{}'); return h && typeof h === 'object' ? h : {}; } catch (e) { return {}; } }
  function saveHistory(h) { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); } catch (e) { showMessage('No se pudo guardar el historial: almacenamiento lleno o bloqueado.'); } }

  /* ---------- historial compartido (cuando el sitio se sirve desde server.mjs) ---------- */
  var historyRemote = null;
  /* Cola de cambios sin enviar: si no hay internet se guardan y se mandan al reconectar. */
  var PENDING_KEY = 'vinader.pendientes.v1';
  function loadPending() { try { return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]') || []; } catch (e) { return []; } }
  function savePending(q) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(q)); } catch (e) {} }
  function pendingId(op) {
    if (op.method === 'PUT') return op.body && op.body.entry ? op.body.entry.id : null;
    var m = String(op.path || '').match(/[?&]id=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function enqueue(op) {
    var q = loadPending(), id = pendingId(op);
    if (id) q = q.filter(function (o) { return pendingId(o) !== id; }); // solo la última versión de cada presupuesto
    q.push(op); savePending(q);
  }
  function sendOp(op) {
    return fetch(historyRemote + op.path, {
      method: op.method,
      headers: op.body ? { 'Content-Type': 'application/json' } : {},
      body: op.body ? JSON.stringify(op.body) : undefined
    }).then(function (r) {
      if (r.status === 401) { state.needLogin = true; if (state.historyOpen || viewFromHash() === 'presupuesto') renderLoginView(); throw new Error('auth'); }
      if (!r.ok) throw new Error('http ' + r.status);
      return r;
    });
  }
  var flushing = false;
  function flushPending() {
    if (!historyRemote || flushing) return;
    var q = loadPending(); if (!q.length) return;
    flushing = true;
    return sendOp(q[0]).then(function (response) {
      var sent = JSON.stringify(q[0]);
      var rest = loadPending().filter(function (item) { return JSON.stringify(item) !== sent; });
      savePending(rest);
      flushing = false;
      if (rest.length) flushPending(); else refreshHistoryFromServer();
      return response;
    }).catch(function () { flushing = false; });
  }
  function remoteHistoryCall(method, path, body) {
    if (!historyRemote) return null;
    var op = { method: method, path: path, body: body || null, at: new Date().toISOString() };
    enqueue(op);
    var next = loadPending()[0];
    var response = flushPending();
    return JSON.stringify(next) === JSON.stringify(op) ? response : null;
  }
  // El servidor entrega números únicos aunque varias personas guarden a la vez.
  var reservingNumber = false;
  function reserveBudgetNumber() {
    if (reservingNumber || !historyRemote || !state.budget || state.budget.numero) return;
    reservingNumber = true;
    var who = (state.budget && state.budget.vendedor) || state.userChosen || '';
    fetch('/api/history/next-number?user=' + encodeURIComponent(who), { method: 'POST' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      reservingNumber = false;
      if (!j || !j.numero || !state.budget || state.budget.numero) return;
      state.budget.numero = pad3(j.numero);
      var inp = document.querySelector('.np-num input');
      if (inp) inp.value = state.budget.numero;
      saveBudget();
    }).catch(function () { reservingNumber = false; });
  }
  // Lo que falta enviar se aplica sobre la copia del servidor: nunca se pierde nada.
  function applyPendingTo(h) {
    loadPending().forEach(function (op) {
      var id = pendingId(op);
      if (op.method === 'PUT' && op.body && op.body.entry) {
        var key = op.body.key, name = op.body.name || key;
        var f = h[key] = h[key] || { name: name, entries: [] };
        f.name = name;
        var i = (f.entries || []).findIndex(function (e) { return e.id === id; });
        if (i >= 0) f.entries[i] = op.body.entry; else f.entries.unshift(op.body.entry);
      } else if (op.method === 'DELETE' && id) {
        Object.keys(h).forEach(function (k) {
          h[k].entries = (h[k].entries || []).filter(function (e) { return e.id !== id; });
          if (!h[k].entries.length) delete h[k];
        });
      }
    });
    return h;
  }
  function refreshHistoryFromServer() {
    if (!historyRemote) return;
    fetch(historyRemote).then(function (r) {
      if (r.status === 401) { state.needLogin = true; if (state.historyOpen || viewFromHash() === 'presupuesto') renderLoginView(); return null; }
      return r.ok ? r.json() : null;
    }).then(function (h) {
      if (!h || typeof h !== 'object') return;
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(applyPendingTo(h))); } catch (e) {}
      if (state.historyOpen) renderHistory(document.getElementById('view'));
    }).catch(function () {});
  }
  function initSharedHistory() {
    var initialized = false;
    if (APP_ONLY) historyRemote = '/api/history'; // localhost sigue disponible sin internet.
    fetch('/api/history').then(function (r) {
      initialized = r.headers.get('X-History-Initialized') === '1';
      if (r.status === 401) { historyRemote = '/api/history'; state.needLogin = true; if (state.historyOpen || viewFromHash() === 'presupuesto') renderLoginView(); return null; }
      return r.ok ? r.json() : null;
    }).then(function (h) {
      if (!h || typeof h !== 'object') return;
      historyRemote = '/api/history';
      flushPending();
      window.addEventListener('online', flushPending);
      // Al volver a la ventana se refresca lo que hayan cambiado otros usuarios.
      window.addEventListener('focus', function () { flushPending(); refreshHistoryFromServer(); });
      fetch('/api/me').then(function (r) { return r.ok ? r.json() : null; }).then(function (u) { if (u) { state.authUser = u.username; state.authRole = u.role; } }).catch(function () {});
      var local = loadHistory();
      if (!initialized && !Object.keys(h).length && Object.keys(local).length && !loadPending().length) {
        // Primera vez: subir lo que ya estaba guardado en esta PC.
        Object.keys(local).forEach(function (k) {
          (local[k].entries || []).forEach(function (e) { remoteHistoryCall('PUT', '/entry', { key: k, name: local[k].name, entry: e }); });
        });
        return;
      }
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(applyPendingTo(h))); } catch (e) {}
      if (state.historyOpen) renderHistory(document.getElementById('view'));
    }).catch(function () {});
    // Sincronización continua: cada 5 s se envían los cambios y se recibe lo nuevo.
    setInterval(function () { flushPending(); refreshHistoryFromServer(); }, 5000);
  }
  function budgetTotal(b) {
    return (b.rows || []).reduce(function (s, r) {
      var qty = String(r.qty == null ? '' : r.qty).trim() ? parseBudgetNum(r.qty) : 1;
      return s + parseBudgetNum(r.unit) * qty;
    }, 0);
  }
  function pctOf(v) { var n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; }
  // Ajuste global: % extra y % de descuento (solo afectan precios, no se muestran en el PDF).
  function budgetFactorOf(b) {
    b = b || {};
    // El IVA no modifica el precio: se cobra el valor ingresado (la leyenda "IVA incluido" se mantiene).
    // La ganancia solo afecta al TOTAL GENERAL (no a los unitarios de las filas).
    var gan = b.ganancia == null || b.ganancia === '' ? 46 : pctOf(b.ganancia);
    return Math.max(0, (1 + pctOf(b.addPct) / 100) * (1 - pctOf(b.discPct) / 100) * (1 + gan / 100));
  }
  function budgetFactor() { return budgetFactorOf(state.budget, state._printing); }
  // Total general: filas × ganancia, redondeado a múltiplos de 5.000 Gs.
  function budgetGrandTotal(b) {
    var sum = (b.rows || []).reduce(function (a, r) { return a + budgetRowTotal(r); }, 0);
    var total = sum * budgetFactorOf(b, false);
    if (b.iva !== 'NO') total = total * 1.10;
    return round5000(total);
  }
  function canSetIva() { return true; } // sin cuentas: cualquiera puede activar el IVA
  var historyTimer = null;
  function scheduleHistoryAutosave() {
    if (historyTimer) clearTimeout(historyTimer);
    historyTimer = setTimeout(function () { historyTimer = null; autosaveBudgetToHistory(); }, 400);
  }
  // Guarda o actualiza el presupuesto en edición dentro de Historial → Cliente → Presupuesto.
  // Se reutiliza la misma entrada mientras se edita (no se duplica en cada tecla).
  function autosaveBudgetToHistory() {
    var b = state.budget; if (!b) return;
    var name = String(b.cliente || '').trim();
    if (!name) return; // nombre del cliente obligatorio
    var hasPrice = (b.rows || []).some(function (r) { return parseBudgetNum(r.unit) > 0; });
    if (!hasPrice) return; // al menos un precio obligatorio
    if (!b.numero) b.numero = nextSharedNumber(b.vendedor);
    var key = name.toLowerCase();
    var h = loadHistory();
    // Si cambió el nombre del cliente, la entrada se mueve a la carpeta nueva.
    if (state.historyDraftId && state.historyDraftKey && state.historyDraftKey !== key && h[state.historyDraftKey]) {
      var old = h[state.historyDraftKey];
      old.entries = (old.entries || []).filter(function (x) { return x.id !== state.historyDraftId; });
      if (!old.entries.length) delete h[state.historyDraftKey];
    }
    var folder = h[key] = h[key] || { name: name, entries: [] };
    folder.name = name;
    var entry = state.historyDraftId ? (folder.entries || []).find(function (x) { return x.id === state.historyDraftId; }) : null;
    // Si se perdió el borrador (p. ej. tras generar un PDF), se reutiliza la entrada con el mismo Nº.
    if (!entry && b.numero) entry = (folder.entries || []).find(function (x) { return String(x.numero) === String(b.numero); }) || null;
    var snap = {
      id: entry ? entry.id : Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      date: new Date().toISOString(), numero: b.numero || '', total: budgetTotal(b), user: b.vendedor || state.authUser || '',
      budget: JSON.parse(JSON.stringify(b))
    };
    if (entry) Object.assign(entry, snap); else folder.entries.unshift(snap);
    state.historyDraftId = snap.id; state.historyDraftKey = key;
    saveHistory(h);
    var resp = remoteHistoryCall('PUT', '/entry', { key: key, name: name, entry: snap });
    if (resp) resp.then(function (r) { return r && r.json ? r.json() : null; }).then(function (j) {
      if (!j || !j.numero) return;
      var num = String(j.numero);
      if (state.historyDraftId === snap.id && state.budget && state.budget.numero !== num) {
        state.budget.numero = num;
        var inp = document.querySelector('.np-num input');
        if (inp) inp.value = num;
      }
      var h2 = loadHistory();
      for (var k2 in h2) {
        var x2 = (h2[k2].entries || []).find(function (y) { return y.id === snap.id; });
        if (x2) { x2.numero = num; if (x2.budget) x2.budget.numero = num; break; }
      }
      saveHistory(h2);
    }).catch(function () {});
  }
  // Al generar PDF o imprimir se confirma la entrada y el próximo presupuesto arranca una nueva.
  function saveHistoryEntry() {
    if (historyTimer) { clearTimeout(historyTimer); historyTimer = null; }
    if (!state.budget.numero) state.budget.numero = nextSharedNumber(state.budget.vendedor);
    autosaveBudgetToHistory();
    state.historyDraftId = null; state.historyDraftKey = '';
  }
  function historyDate(iso) { try { return new Date(iso).toLocaleString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return iso; } }
  function findHistoryEntry(id) {
    var h = loadHistory();
    for (var k in h) { var e = (h[k].entries || []).find(function (x) { return x.id === id; }); if (e) return { key: k, entry: e }; }
    return null;
  }
  function openHistoryEntry(id) {
    var found = findHistoryEntry(id); if (!found) return;
    state.budget = found.entry.budget;
    if (state.budget && !state.budget.telefono && state.budget.correo) state.budget.telefono = state.budget.correo;
    state.budget.priceMarkupVersion = PRICE_MULTIPLIER;
    state.historyDraftId = found.entry.id; state.historyDraftKey = found.key;
    saveBudget(); state.historyOpen = false; state.historyFolder = '';
    renderPresupuesto(document.getElementById('view'));

  }
  function deleteHistoryEntry(id) {
    showConfirm('¿Eliminar este presupuesto del historial?', function () {
      var h = loadHistory();
      for (var k in h) {
        h[k].entries = (h[k].entries || []).filter(function (x) { return x.id !== id; });
        if (!h[k].entries.length) delete h[k];
      }
      if (state.historyDraftId === id) { state.historyDraftId = null; state.historyDraftKey = ''; }
      saveHistory(h);
      remoteHistoryCall('DELETE', '/entry?id=' + encodeURIComponent(id));
      renderPresupuesto(document.getElementById('view'));
    });
  }
  function deleteHistoryFolder(key) {
    var h = loadHistory(); if (!h[key]) return;
    showConfirm('¿Eliminar la carpeta de "' + h[key].name + '" con todos sus presupuestos?', function () {
      delete h[key]; saveHistory(h);
      remoteHistoryCall('DELETE', '/folder?key=' + encodeURIComponent(key));
      state.historyFolder = ''; renderPresupuesto(document.getElementById('view'));
    });
  }
  function loadUsers(rerender) {
    if (!historyRemote || state.authRole !== 'admin') return;
    fetch('/api/users').then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      state.users = Array.isArray(list) ? list : [];
      if (rerender && state.historyOpen) renderHistory(document.getElementById('view'));
    }).catch(function () {});
  }
  function loadClientes(rerender) {
    if (!historyRemote || state.authRole !== 'admin') return;
    fetch('/api/clientes').then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      state.clientes = Array.isArray(list) ? list : [];
      if (rerender && state.historyOpen) renderHistory(document.getElementById('view'));
    }).catch(function () {});
  }
  function loginHtml(title) {
    return '<div class="budget-head"><div><h1>🔐 ' + esc(title) + '</h1>' +
      '<p class="muted">Ingresá con tu usuario para entrar al presupuesto y al historial compartido.</p></div></div>' +
      '<div class="login-box"><label>Usuario<input id="login-user" autocomplete="username"></label>' +
      '<label>Contraseña<input id="login-pass" type="password" autocomplete="current-password"></label>' +
      '<button type="button" class="bbtn primary" id="login-go">Ingresar</button>' +
      (state.loginError ? '<div class="warn">' + esc(state.loginError) + '</div>' : '') + '</div>';
  }
  function renderLoginView() {
    var el = document.getElementById('view');
    if (state.historyOpen) renderHistory(el); else renderPresupuesto(el);
  }
  // Historial en un panel sobre el presupuesto (con filtro).
  function historyModalHtml() {
    var h = loadHistory();
    var qn = norm(state.historyNum || '');
    var qc = norm(state.historyClient || '');
    var qu = norm(state.historyUser || '');
    var day = state.historyDate || '';
    var rows = [];
    Object.keys(h).forEach(function (k) {
      (h[k].entries || []).forEach(function (e) {
        var d = new Date(e.date);
        var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        var client = (e.budget && e.budget.cliente) || h[k].name || '';
        if (day && iso !== day) return;
        if (qn && norm(String(e.numero || '')).indexOf(qn) < 0) return;
        if (qc && norm(client).indexOf(qc) < 0) return;
        if (qu && norm(String(e.user || '')).indexOf(qu) < 0) return;
        rows.push({ e: e, client: client, iso: iso });
      });
    });
    rows.sort(function (a, b) { return String(b.e.date).localeCompare(String(a.e.date)); });
    // Carpetas por nombre de usuario.
    var folders = [];
    rows.forEach(function (r) {
      var name = (r.e.user && String(r.e.user).trim()) || 'Sin usuario';
      var g = null;
      for (var i = 0; i < folders.length; i++) if (folders[i].name === name) { g = folders[i]; break; }
      if (!g) { g = { name: name, items: [], last: '' }; folders.push(g); }
      g.items.push(r);
      if (!g.last || String(r.e.date) > g.last) g.last = String(r.e.date);
    });
    folders.sort(function (a, b) { return String(b.last).localeCompare(String(a.last)); });
    return '<div class="hist-modal-back"><div class="hist-modal" role="dialog" aria-modal="true" aria-label="Historial">' +
      '<button type="button" class="hist-modal-x" data-hist-close aria-label="Cerrar">✕</button>' +
      '<h2>Historial</h2>' +
      '<div class="hist-filter">' +
      '<input id="hist-num" type="search" placeholder="N°" value="' + esc(state.historyNum || '') + '">' +
      '<input id="hist-client" type="search" placeholder="Cliente" value="' + esc(state.historyClient || '') + '">' +
      '<input id="hist-user" type="search" placeholder="Usuario" value="' + esc(state.historyUser || '') + '">' +
      '<input id="hist-date" type="date" value="' + esc(state.historyDate || '') + '">' +
      ((state.historyNum || state.historyClient || state.historyUser || state.historyDate) ? '<button type="button" class="bbtn ghost" id="hist-clear">Limpiar</button>' : '') + '</div>' +
      '<div class="hist-modal-list">' + (folders.length ? folders.map(function (g) {
        return '<div class="hist-folder-head">📁 ' + esc(g.name) + ' <span class="muted">(' + g.items.length + ')</span></div>' +
          g.items.map(function (r) {
            var e = r.e;
            var total = e.budget && e.budget.pdf_final ? Number(e.total) || 0 : round5000((Number(e.total) || 0) * budgetFactorOf(e.budget, false));
            return '<div class="hist-line"><div class="hist-line-main"><b>Nº ' + esc(e.numero || 's/n') + '</b> · ' + esc(r.client || 'Sin cliente') + ' · ' + esc(r.iso.split('-').reverse().join('/')) + (e.user ? ' · 👤 ' + esc(e.user) : '') + '</div>' +
              '<div class="hist-line-amount">₲ ' + esc(fmtNum(total)) + '</div>' +
              '<button type="button" class="bbtn" data-hist-open="' + esc(e.id) + '">Abrir</button>' +
              '<button type="button" class="bbtn" data-hist-pdf="' + esc(e.id) + '">PDF</button>' +
              '<button type="button" class="bbtn ghost" data-hist-del="' + esc(e.id) + '">Eliminar</button></div>';
          }).join('');
      }).join('') : '<div class="empty">No hay presupuestos guardados todavía.</div>') + '</div>' +
      (historyRemote ? '<div class="hist-foot"><span class="muted">Historial compartido entre todos los usuarios.</span>' + (loadPending().length ? '<span class="pill">⏳ ' + loadPending().length + ' sin enviar</span>' : '') + '</div>' : '') +
      '</div></div>';
  }
  function renderHistory(root) { renderPresupuesto(root); }

  function renderHistoryLegacy(root) {
    var h = loadHistory();
    var keys = Object.keys(h).sort(function (a, b) { return String(h[b].entries[0] && h[b].entries[0].date).localeCompare(String(h[a].entries[0] && h[a].entries[0].date)); });
    var q = norm(state.historyQuery || '');
    var day = state.historyDate || '';
    function entryMatches(e) {
      if (day) {
        var d = new Date(e.date);
        var iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        if (iso !== day) return false; // fecha elegida en el calendario
      }
      if (!q) return true;
      return norm([e.date, historyDate(e.date), e.numero, e.user, e.total].join(' ')).indexOf(q) >= 0;
    }
    if (q || day) keys = keys.filter(function (k) {
      if ((h[k].entries || []).some(entryMatches)) return true;
      return !day && q && norm(h[k].name).indexOf(q) >= 0;
    });
    var html = '<div class="budget-head"><div><h1>🗂️ Historial</h1>' +
      '<p class="muted">Una carpeta por cliente. Cada presupuesto generado o impreso se guarda automáticamente con la fecha del día.</p></div>' +
      '<div class="budget-actions"><button type="button" class="bbtn" id="budget-hist-back">← Volver al presupuesto</button>' +
      '<button type="button" class="bbtn ghost" id="hist-export">💾 Copia en Descargas</button>' +
      (loadPending().length ? '<span class="pill" title="Se enviarán cuando vuelva internet">⏳ ' + loadPending().length + ' sin enviar</span>' : '') +
      '</div></div>' +
      '<div class="hist-search-wrap"><input id="hist-search" type="search" placeholder="Buscar por cliente, mes o número…" value="' + esc(state.historyQuery || '') + '">' +
      '<input id="hist-date" type="date" value="' + esc(state.historyDate || '') + '" title="Filtrar por la fecha del presupuesto">' +
      ((state.historyQuery || state.historyDate) ? '<button type="button" class="bbtn ghost" id="hist-clear">Limpiar</button>' : '') + '</div>' +
      (historyRemote
        ? '<div class="budget-note">🔒 Historial compartido en el servidor de Vinader: todos los usuarios con cuenta ven y pueden modificar estos presupuestos.</div>'
        : '<div class="budget-note">🔒 El historial se guarda <b>solo en este navegador</b> (localStorage). No se envía a ningún servidor.</div>');
    if (historyRemote && state.authRole === 'admin') {
      html += '<details class="users-panel" open><summary>👥 Cuentas de usuarios' + (state.users ? ' (' + state.users.length + ')' : '') + '</summary>' +
        '<div class="users-list">' + (state.users
          ? state.users.map(function (u) {
              return '<div class="user-row"><b>' + esc(u.username) + '</b> <span class="pill">' + esc(u.role) + '</span>' +
                (u.username !== state.authUser ? '<button type="button" class="bbtn ghost" data-del-user="' + esc(u.id) + '">Eliminar</button>' : '') + '</div>';
            }).join('') || '<div class="muted">Sin cuentas.</div>'
          : '<div class="muted">Cargando cuentas…</div>') + '</div>' +
        '<div class="user-form"><input id="new-user" placeholder="Usuario" autocomplete="off">' +
        '<input id="new-pass" type="password" placeholder="Contraseña (6+)" autocomplete="new-password">' +
        '<select id="new-role"><option value="user">Vendedor</option><option value="admin">Administrador</option></select>' +
        '<button type="button" class="bbtn primary" id="add-user">Agregar cuenta</button>' +
        '<select id="activity-user">' + (state.users || []).map(function (u) { return '<option value="' + esc(u.username) + '">' + esc(u.username) + '</option>'; }).join('') + '</select>' +
        '<button type="button" class="bbtn ghost" id="view-activity">Ver actividad del usuario</button></div>' +
        (state.userError ? '<div class="warn">' + esc(state.userError) + '</div>' : '') + '</details>';
      html += '<details class="users-panel"><summary>🖥️ PCs conectadas' + (state.clientes ? ' (' + state.clientes.length + ')' : '') + '</summary>' +
        '<div class="users-list">' + (state.clientes
          ? (state.clientes.length
              ? state.clientes.map(function (c) {
                  var t = c.at ? new Date(c.at) : null;
                  var hora = t ? t.toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' }) : '';
                  return '<div class="user-row"><b>' + esc(c.nombre || 'PC') + '</b> <span class="muted">' + esc(c.ip) + '</span>' +
                    (hora ? '<span class="pill">' + esc(hora) + '</span>' : '') + '</div>';
                }).join('')
              : '<div class="muted">Ningún cliente conectado.</div>')
          : '<div class="muted">Cargando…</div>') + '</div>' +
        '<button type="button" class="bbtn ghost" id="refresh-clientes">Actualizar</button></details>';
    }
    if (state.activity) {
      var acts = state.activity.items || [];
      html += '<section class="activity-panel"><div class="hist-head"><h2>👤 Actividad de ' + esc(state.activity.user) + '</h2>' +
        '<button type="button" class="bbtn ghost" data-close-activity>Cerrar</button></div>';
      if (!acts.length) html += '<div class="empty">Sin actividad registrada para este usuario.</div>';
      var actMonths = [];
      acts.forEach(function (a) {
        var d = new Date(a.at), key = d.getFullYear() + '-' + d.getMonth();
        var g = actMonths[actMonths.length - 1];
        if (!g || g.key !== key) { g = { key: key, label: d.toLocaleDateString('es-PY', { month: 'long', year: 'numeric' }), items: [] }; actMonths.push(g); }
        g.items.push(a);
      });
      html += actMonths.map(function (g) {
        var label = g.label.charAt(0).toUpperCase() + g.label.slice(1);
        return '<section class="hist-month"><h3>📅 ' + esc(label) + ' <span class="muted">(' + g.items.length + ')</span></h3>' +
          '<div class="hist-entries">' + g.items.map(function (a) {
            return '<div class="hist-entry"><div class="hist-entry-main"><b>' + esc(a.action) + '</b><small>🕒 ' + esc(historyDate(a.at)) + '</small></div>' +
              '<div class="muted">' + esc(a.detail) + '</div></div>';
          }).join('') + '</div></section>';
      }).join('') + '</section>';
    }
    if (!keys.length) {
      root.innerHTML = html + '<div class="empty">Todavía no hay presupuestos guardados. Generá un PDF o imprimí uno y aparecerá en la carpeta del cliente.</div>';
      return;
    }
    if (state.historyFolder && h[state.historyFolder]) {
      var folder = h[state.historyFolder];
      var folderEntries = q ? folder.entries.filter(entryMatches) : folder.entries;
      html += '<div class="hist-head"><button type="button" class="link" data-hist-back>← Todas las carpetas</button>' +
        '<h2>📁 ' + esc(folder.name) + ' <span class="muted">(' + folderEntries.length + ')</span></h2>' +
        '<button type="button" class="bbtn ghost" data-hist-delfolder="' + esc(state.historyFolder) + '">Eliminar carpeta</button>' +
        '<button type="button" class="bbtn ghost" data-hist-export-folder="' + esc(state.historyFolder) + '">💾 Descargar carpeta</button></div>';

      // Separar por meses (los presupuestos ya vienen del más nuevo al más viejo).
      var months = [];
      folderEntries.forEach(function (e) {
        var d = new Date(e.date); var key = d.getFullYear() + '-' + d.getMonth();
        var g = months[months.length - 1];
        if (!g || g.key !== key) {
          g = { key: key, label: d.toLocaleDateString('es-PY', { month: 'long', year: 'numeric' }), entries: [], total: 0 };
          months.push(g);
        }
        g.entries.push(e); g.total += Number(e.total) || 0;
      });
      html += months.map(function (g) {
        var label = g.label.charAt(0).toUpperCase() + g.label.slice(1);
        return '<section class="hist-month"><h3>📅 ' + esc(label) + ' <span class="muted">(' + g.entries.length + ' · ' + esc(fmtNum(g.total)) + ' Gs)</span></h3>' +
          '<div class="hist-entries">' + g.entries.map(function (e) {
            return '<div class="hist-entry"><div class="hist-entry-main"><b>' + esc(e.numero ? 'Presupuesto Nº ' + e.numero : 'Presupuesto sin número') + '</b>' +
              '<small>📅 ' + esc(historyDate(e.date)) + (e.user ? ' · 👤 ' + esc(e.user) : '') + '</small></div>' +
              '<div class="hist-entry-total">' + esc(fmtNum(e.total)) + ' Gs</div>' +
              '<div class="hist-actions"><button type="button" class="bbtn" data-hist-pdf="' + esc(e.id) + '">PDF</button>' +
              '<button type="button" class="bbtn" data-hist-open="' + esc(e.id) + '">Editar</button>' +
              '<button type="button" class="bbtn ghost" data-hist-del="' + esc(e.id) + '">Eliminar</button></div></div>';
          }).join('') + '</div></section>';
      }).join('');
    } else {
      html += '<div class="hist-folders">' + keys.map(function (k) {
        var f = h[k]; var last = f.entries[0];
        return '<button type="button" class="hist-folder" data-hist-folder="' + esc(k) + '">' +
          '<span class="hist-folder-ico">📁</span>' +
          '<span class="hist-folder-name">' + esc(f.name) + '</span>' +
          '<span class="hist-folder-meta">' + f.entries.length + ' presupuesto' + (f.entries.length !== 1 ? 's' : '') + ' · último ' + esc(last ? historyDate(last.date).slice(0, 10) : '') + '</span>' +
          '</button>';
      }).join('') + '</div>';
    }
    root.innerHTML = html;
  }

  function parseBudgetNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).trim().replace(/[^\d.,-]/g, '');
    if (!s) return 0;
    var lastCom = s.lastIndexOf(','), lastDot = s.lastIndexOf('.');
    if (lastCom >= 0 && lastDot >= 0) {
      s = lastCom > lastDot ? s.replace(/\./g, '').replace(/,/g, '.') : s.replace(/,/g, '');
    } else if (lastCom >= 0) {
      var decCom = s.length - lastCom - 1;
      s = (decCom > 0 && decCom <= 2) ? s.replace(/,/g, '.') : s.replace(/,/g, '');
    } else if (lastDot >= 0) {
      var decDot = s.length - lastDot - 1;
      if (!(decDot > 0 && decDot <= 2)) s = s.replace(/\./g, '');
    }
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  // Factor de la fila: cotización propia (base 6.500) y % individual.
  function rowFactor(r) {
    var rate = parseBudgetNum(r.rate) || 6500;
    return (rate / 6500) * (1 + pctOf(r.pct) / 100);
  }
  function budgetRowTotal(r) {
    var q = String(r.qty == null ? '' : r.qty).trim() ? parseBudgetNum(r.qty) : 1;
    return parseBudgetNum(r.unit) * q;
  }
  function budgetTotal() { return (state.budget.rows || []).reduce(function (a, r) { return a + budgetRowTotal(r); }, 0); }

  /* ---------- precio automático desde el catálogo ---------- */
  var budgetMatchTimer = null, budgetMatchQueue = [];

  // Precios redondeados a múltiplos de 5.000 Gs.
  function round5000(v) { v = Number(v) || 0; return Math.round(v / 5000) * 5000; }
  // Costo en US$ del producto elegido (lo que se muestra en "Costo (US$)").
  function usdCostOf(it) {
    if (!it) return 0;
    var u = usdOf(it);
    if (u != null && u > 0) return Math.round(u * 100) / 100;
    var pyg = fxRate('PYG');
    if (typeof it.price === 'number' && it.price > 0 && pyg) {
      if (it.currency === 'USD') return Math.round(it.price * 100) / 100;
      if (it.currency === 'PYG') return Math.round((it.price / pyg) * 100) / 100;
      if (it.currency === 'BRL') { var brl = fxRate('BRL'); if (brl) return Math.round((it.price / brl) * 100) / 100; }
    }
    return 0;
  }
  function setBudgetCost(usd) {
    if (!(usd > 0)) return;
    state.budget.costoUsd = String(usd);
    var nc = document.getElementById('np-cost');
    if (nc) nc.value = String(usd);
  }
  // Fila elegida: al hacer clic en un producto de la tabla, el Costo (US$)
  // muestra su precio en dólares; al editar ese Costo se recalcula su unitario.
  function validBudgetRow(i) {
    var rows = state.budget ? state.budget.rows : null;
    if (!rows || !rows.length) return -1;
    if (i == null || !(i >= 0) || i >= rows.length) return 0;
    return i;
  }
  function selectBudgetRow(i, silent) {
    i = validBudgetRow(i);
    if (i < 0) return;
    state.budgetSelRow = i;
    var r = state.budget.rows[i];
    var nc = document.getElementById('np-cost');
    if (nc) nc.value = r.costUsd != null ? String(r.costUsd) : '';
    state.budget.costoUsd = r.costUsd != null ? String(r.costUsd) : '';
    document.querySelectorAll('[data-brow]').forEach(function (tr) {
      tr.classList.toggle('sel', Number(tr.getAttribute('data-brow')) === i);
    });
    if (!silent) saveBudget();
  }
  function applyCostToRow(i, newCost) {
    i = validBudgetRow(i);
    if (i < 0) return;
    var r = state.budget.rows[i];
    newCost = parseBudgetNum(newCost);
    var oldCost = parseBudgetNum(r.costUsd);
    r.costUsd = newCost > 0 ? String(Math.round(newCost * 100) / 100) : '';
    state.budget.costoUsd = r.costUsd;
    // El unitario siempre se recalcula desde el costo (costo × cotización). Así escribir
    // 100 en Costo (US$) da 650.000, sin arrastrar redondeos de tecleo intermedio.
    if (newCost > 0) {
      var R = parseBudgetNum(r.rate) || parseBudgetNum(state.budget.cotizacion) || 6500;
      r.unit = String(round5000(newCost * R));
    } else {
      r.unit = '';
    }
    var uinp = document.querySelector('[data-rf="unit"][data-ri="' + i + '"]');
    if (uinp) uinp.value = groupThousands(r.unit);
    saveBudget(); recalcBudget();
  }
  // Recalcula el unitario de una fila como costo × cotización × (1 + %). Devuelve false si no hay costo.
  function recomputeRowFromCost(i) {
    i = validBudgetRow(i); if (i < 0) return false;
    var r = state.budget.rows[i];
    var cost = parseBudgetNum(r.costUsd);
    if (!(cost > 0)) return false;
    var R = parseBudgetNum(r.rate) || parseBudgetNum(state.budget.cotizacion) || 6500;
    r.unit = String(round5000(cost * R));
    var uinp = document.querySelector('[data-rf="unit"][data-ri="' + i + '"]');
    if (uinp) uinp.value = groupThousands(r.unit);
    return true;
  }
  function budgetUnitFor(it) {
    if (!it) return 0;
    // Precios ya finales (espejo de la tienda): no se les vuelve a aplicar el margen.
    if (it.price_final && typeof it.price === 'number' && it.price > 0) return Math.round(it.price);
    var pyg = fxRate('PYG');
    if (it.currency === 'PYG' && typeof it.price === 'number' && it.price > 0) return Math.round(it.price * PRICE_MULTIPLIER);
    if (typeof it.price_usd_approx === 'number' && it.price_usd_approx > 0 && pyg) return Math.round(it.price_usd_approx * PRICE_MULTIPLIER * pyg);
    if (typeof it.price === 'number' && it.price > 0 && pyg) {
      if (it.currency === 'USD') return Math.round(it.price * PRICE_MULTIPLIER * pyg);
      if (it.currency === 'BRL') { var brl = fxRate('BRL'); if (brl) return Math.round((it.price / brl) * PRICE_MULTIPLIER * pyg); }
    }
    return 0;
  }

  function budgetCandidates(desc, limit) {
    var q = String(desc == null ? '' : desc).trim();
    var nq = norm(q);
    if (nq.length < 4 || (nq.split(' ').length < 2 && !/\d/.test(nq))) return [];
    var found = [];
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i];
      if (!(it.price > 0) && !(it.price_usd_approx > 0)) continue;
      var price = budgetUnitFor(it);
      if (!price) continue;
      var name = String(it.name_full || '');
      var searchText = norm(name + ' ' + (it.brand || ''));
      var numericOk = nq.split(' ').every(function (token) {
        if (!/\d/.test(token) || token.length === 1) return true;
        var splitToken = token.replace(/^(\d+)([a-z]+)$/i, '$1 $2');
        return searchText.indexOf(token) !== -1 || (splitToken !== token && searchText.indexOf(splitToken) !== -1);
      });
      if (!numericOk) continue;
      var score = fuzzyScore(q, name + ' ' + (it.brand || ''));
      if (score < 0.42) continue;
      found.push({ item: it, score: score, price: price, exact: norm(name) === nq });
    }
    found.sort(function (a, b) {
      if (a.exact !== b.exact) return a.exact ? -1 : 1;
      if (Math.abs(a.score - b.score) > 0.001) return b.score - a.score;
      return a.price - b.price;
    });
    return found.slice(0, limit || 6);
  }

  function findBudgetMatch(desc) {
    var candidates = budgetCandidates(desc, 8);
    if (!candidates.length) return null;
    // Autocompletar solo con nombre exacto o coincidencia muy fuerte; los demás se ofrecen para elegir.
    var exact = candidates.filter(function (c) { return c.exact; });
    var query = norm(desc);
    var strongUnique = candidates.length === 1 && query.length >= 18 && candidates[0].score >= 0.9;
    var best = exact.length ? exact[0] : (strongUnique ? candidates[0] : (query.length >= 18 && query.split(' ').length >= 2 && candidates[0].score >= 1.2 ? candidates[0] : null));
    return best ? best.item : null;
  }

  function refreshBudgetSuggestions(i) {
    var r = state.budget.rows[i]; if (!r) return;
    var el = document.querySelector('[data-suggest="' + i + '"]'); if (!el) return;
    var input = document.querySelector('[data-rf="desc"][data-ri="' + i + '"]');
    function closeList() {
      el.hidden = true; el.innerHTML = '';
      if (input) input.setAttribute('aria-expanded', 'false');
    }
    var q = norm(r.desc || '');
    if (!q || (r.matchName && r.matchPrice)) { closeList(); return; }
    var candidates = budgetCandidates(r.desc, 5);
    if (!candidates.length) { closeList(); return; }
    el.innerHTML = candidates.map(function (c) {
      var it = c.item;
      var vendor = it.vendor || it.source_name || 'Vendedor del catálogo';
      var converted = it.currency !== 'PYG' ? ' · aprox.' : '';
      return '<button type="button" role="option" class="bs-suggest-item" data-budget-pick="' + esc(it.id) + '" data-budget-row="' + i + '">' +
        '<span class="bs-suggest-name">' + esc(it.name_full) + '</span>' +
        '<span class="bs-suggest-meta">Gs ' + fmtNum(c.price) + converted + ' · ' + esc(vendor) + '</span></button>';
    }).join('');
    el.hidden = false;
    if (input) input.setAttribute('aria-expanded', 'true');
  }

  function setBudgetProduct(i, it) {
    var r = state.budget.rows[i]; if (!r || !it) return;
    var price = budgetUnitFor(it);
    if (!price) return;
    price = round5000(price);
    r.desc = it.name_full;
    r.unit = String(price);
    r.costUsd = usdCostOf(it) || r.costUsd || '';
    selectBudgetRow(i, true);
    r.manualPrice = false;
    r.matchName = it.name_full;
    r.matchVendor = it.vendor || it.source_name || '';
    r.matchPrice = price;
    r.matchApprox = it.currency !== 'PYG';
    var desc = document.querySelector('[data-rf="desc"][data-ri="' + i + '"]');
    var unit = document.querySelector('[data-rf="unit"][data-ri="' + i + '"]');
    if (desc) desc.value = r.desc;
    if (unit) unit.value = fmtNum(price);
    saveBudget(); recalcBudget(); refreshBudgetSuggestions(i);
  }

  function applyBudgetMatch(i) {
    var r = state.budget.rows[i]; if (!r) return;
    var it = findBudgetMatch(r.desc);
    if (!it) {
      if (r.matchName || r.matchPrice) { r.matchName = ''; r.matchVendor = ''; r.matchPrice = 0; r.matchApprox = false; saveBudget(); }
      refreshBudgetSuggestions(i);
      return;
    }
    var unit = round5000(budgetUnitFor(it));
    r.matchName = it.name_full;
    r.matchVendor = it.vendor || it.source_name || '';
    r.matchPrice = unit;
    r.matchApprox = it.currency !== 'PYG';
    r.costUsd = usdCostOf(it) || r.costUsd || '';
    selectBudgetRow(i, true);
    if (!r.manualPrice) {
      r.unit = String(unit);
      var input = document.querySelector('[data-rf="unit"][data-ri="' + i + '"]');
      if (input) input.value = fmtNum(unit);
    }
    saveBudget();
    recalcBudget();
    refreshBudgetSuggestions(i);
  }

  function scheduleBudgetMatches(rows) {
    if (budgetMatchTimer) clearTimeout(budgetMatchTimer);
    budgetMatchQueue = rows.slice();
    if (!budgetMatchQueue.length) { budgetMatchTimer = null; return; }
    budgetMatchTimer = setTimeout(function () {
      budgetMatchTimer = null;
      var queue = budgetMatchQueue.slice(); budgetMatchQueue = [];
      queue.forEach(applyBudgetMatch);
    }, 320);
  }

  function scheduleBudgetMatch(i) { scheduleBudgetMatches([i]); }

  function flushBudgetMatch() {
    if (!budgetMatchTimer) return;
    clearTimeout(budgetMatchTimer);
    budgetMatchTimer = null;
    var queue = budgetMatchQueue.slice(); budgetMatchQueue = [];
    queue.forEach(applyBudgetMatch);
  }

  function bField(label, key, opts) {
    opts = opts || {};
    var val = state.budget[key] == null ? '' : state.budget[key];
    var attrs = 'data-bf="' + esc(key) + '"' + (opts.type ? ' type="' + esc(opts.type) + '"' : '') + (opts.inputmode ? ' inputmode="' + esc(opts.inputmode) + '"' : '') + ' placeholder="' + esc(opts.ph || '') + '"';
    var control;
    if (opts.options) {
      var list = opts.options.slice();
      if (val && list.indexOf(val) < 0) list.push(val);
      control = '<select data-bf="' + esc(key) + '">' + (opts.empty === false ? '' : '<option value="">Elegí…</option>') + list.map(function (o) {
        return '<option value="' + esc(o) + '"' + (String(val) === o ? ' selected' : '') + '>' + esc(o) + '</option>';
      }).join('') + '</select>';
    } else {
      control = opts.textarea
        ? '<textarea ' + attrs + ' rows="' + (opts.rows || 3) + '">' + esc(val) + '</textarea>'
        : '<input ' + attrs + ' value="' + esc(val) + '">';
    }
    return '<label class="bs-field' + (opts.cls ? ' ' + opts.cls : '') + '"><span>' + esc(label) + '</span>' + control + '</label>';
  }

  function budgetRowHtml(r, i) {
    var n = state.budget.rows.length;
    var unitValue = groupThousands(r.unit);
    if (unitValue) unitValue = fmtNum(parseBudgetNum(unitValue));
    return '<tr data-brow="' + i + '"' + (state.budgetSelRow === i ? ' class="sel"' : '') + '><td class="bs-desc">' +
      '<textarea data-rf="desc" data-ri="' + i + '" rows="1" placeholder="Descripción del producto" autocomplete="off" title="' + esc(r.desc) + '">' + esc(r.desc) + '</textarea>' +
      '<button type="button" class="bs-del" data-del-row="' + i + '" title="Quitar fila" aria-label="Quitar fila">✕</button>' +
      '</td><td class="bs-num"><input data-rf="unit" data-ri="' + i + '" inputmode="numeric" value="' + esc(unitValue) + '" placeholder="0" title="Precio en guaraníes; podés editarlo"></td>' +
      '<td class="bs-c"><input data-rf="qty" data-ri="' + i + '" inputmode="numeric" value="' + esc(r.qty) + '" placeholder="1"></td>' +
      '<td class="bs-tot" data-rt="' + i + '">' + fmtNum(budgetRowTotal(r)) + '</td></tr>';
  }

  var BUDGET_USERS = ['DANTE', 'DIEGO', 'LUCAS', 'NICOLAS', 'AMADEO'];
  function userPickerHtml() {
    return '<section class="user-pick"><h1>¿Qué usuario desea elegir?</h1>' +
      '<p class="muted">El presupuesto se guarda con el nombre del usuario que lo hace.</p>' +
      '<div class="user-pick-list">' + BUDGET_USERS.map(function (u) {
        return '<button type="button" class="user-pick-btn" data-choose-user="' + esc(u) + '">' + esc(u) + '</button>';
      }).join('') + '</div></section>';
  }
  function fitBudgetDesc(root) {
    (root || document).querySelectorAll('.bs-desc textarea').forEach(function (t) {
      t.style.height = 'auto';
      t.style.height = t.scrollHeight + 'px';
    });
  }

  function renderPresupuesto(root) {
    if (!state.userChosen) { root.innerHTML = userPickerHtml(); return; }
    var b = state.budget;
    var selected = SLOTS.map(function (s) { return state.selected[s]; }).filter(Boolean);
    var fechaTxt = b.fecha ? String(b.fecha).split('-').reverse().join('/') : budgetToday().split('-').reverse().join('/');
    var html = '<div class="np-app">' +
      '<header class="np-head">' +
      '<div class="np-brand"><img class="np-logo" src="logo-icono.png" alt="Vinader Computación" width="371" height="357">' +
      '<div class="np-brand-text"><div class="np-brand-name"><b>VINADER</b><span>COMPUTACIÓN</span></div>' +
      '<div class="np-tag">TECNOLOGÍA Y SERVICIOS</div></div></div>' +
      '<div class="np-head-right"><b>PRESUPUESTO</b>' +
      '<label class="np-num">Nº <input data-bf="numero" inputmode="numeric" value="' + esc(b.numero || '') + '" aria-label="Número de presupuesto"></label>' +
      '<span>Fecha: ' + esc(fechaTxt) + '</span></div>' +
      '</header>' +
      '<div class="np-toolbar">' +
      '<button type="button" class="np-btn primary" id="budget-save">Guardar presupuesto</button>' +
      '<button type="button" class="np-btn" id="budget-print">Imprimir</button>' +
      '<button type="button" class="np-btn" id="budget-history">Historial</button>' +
      '<button type="button" class="np-btn" id="budget-new">Nuevo</button>' +
      '<button type="button" class="np-btn" id="budget-close">Cerrar</button>' +
      '<span class="np-spacer"></span>' +
      '<label class="np-mini"><span>Costo (US$)</span><input id="np-cost" inputmode="decimal" value="' + esc(b.costoUsd || '') + '"></label>' +
      '<label class="np-mini"><span>Cotización</span><input id="np-rate" inputmode="decimal" value="' + esc(b.cotizacion || '6500') + '"></label>' +
      '<label class="np-mini np-user" title="Usuario actual"><span>👤 ' + esc(state.userChosen) + '</span></label>' +
      '<label class="np-mini"><span>Ganancia</span><input id="np-margin" inputmode="decimal" value="' + esc(b.ganancia == null || b.ganancia === '' ? '46' : b.ganancia) + '"><i>%</i></label>' +
      '<label class="np-mini"><span>IVA</span><select id="np-iva"><option value="SI"' + (b.iva !== 'NO' ? ' selected' : '') + '>SI</option><option value="NO"' + (b.iva === 'NO' ? ' selected' : '') + '>NO</option></select></label>' +
      '<label class="np-mini"><span>Itaú</span><select id="np-itau"><option value="SI"' + (b.itau !== 'NO' ? ' selected' : '') + '>SI</option><option value="NO"' + (b.itau === 'NO' ? ' selected' : '') + '>NO</option></select></label>' +
      '<label class="np-mini"><span>Sudameris</span><select id="np-sudameris"><option value="SI"' + (b.sudameris !== 'NO' ? ' selected' : '') + '>SI</option><option value="NO"' + (b.sudameris === 'NO' ? ' selected' : '') + '>NO</option></select></label>' +
      '</div>' +
      '<div class="budget-sheet np-sheet" id="budget-sheet">' +
      '<div class="np-fields">' +
      '<div class="np-col">' +
      bField('Fecha', 'fecha', { type: 'date' }) +
      bField('Teléfono', 'telefono', { type: 'tel', ph: '0981 123 456' }) +
      '</div><div class="np-col">' +
      bField('Tipo de documento', 'tipoDoc', { options: ['Cédula', 'RUC'], empty: false }) +
      bField('Cliente *', 'cliente', { ph: 'Nombre o razón social' }) +
      bField(b.tipoDoc === 'RUC' ? 'RUC *' : 'CI *', 'ruc', { ph: 'Número de documento' }) +
      bField('Teléfono del cliente', 'telefonoCliente', { type: 'tel', ph: '0981 123 456' }) +
      '</div></div>' +
      '<div class="np-fields np-fields-4">' +
      bField('Dirección', 'direccion', { ph: 'Calle y número' }) +
      bField('Forma de pago', 'pago', { options: ['Contado', 'Crédito'], empty: false }) +
      '</div>' +
      '<table class="bs-table np-table"><thead><tr>' +
      '<th>Descripción</th><th class="num">Unitario (Gs)</th><th class="c">Cant.</th><th class="num">Total (Gs)</th>' +
      '</tr></thead><tbody>' + b.rows.map(budgetRowHtml).join('') + '</tbody></table>' +
      '<div class="bs-table-tools">' +
      '<button type="button" id="budget-add">+ Agregar fila</button>' +
      (selected.length ? '<button type="button" id="budget-from-pc">🔧 Cargar ' + selected.length + ' pieza' + (selected.length !== 1 ? 's' : '') + ' de Armar PC</button>' : '') +
      '</div>' +
      '<div class="bs-foot np-foot">' +
      '<label class="bs-obs"><span>Observaciones</span><textarea data-bf="observaciones" rows="4" placeholder="Condiciones, plazo de entrega, garantía…">' + esc(b.observaciones) + '</textarea></label>' +
      '<div class="bs-total np-total"><div class="bs-total-h">TOTAL GENERAL</div><div class="bs-total-v" id="budget-total">Gs ' + fmtNum(budgetGrandTotal(state.budget)) + '</div><small id="budget-iva-label">IVA INCLUIDO</small></div>' +
      '</div>' +
      '</div></div>';
    if (state.historyOpen) html += historyModalHtml();

    root.innerHTML = html;
    fitBudgetDesc(root);
    reserveBudgetNumber();
  }

  function recalcBudget() {
    (state.budget.rows || []).forEach(function (r, i) {
      var cell = document.querySelector('[data-rt="' + i + '"]');
      if (cell) cell.textContent = fmtNum(budgetRowTotal(r));
    });
    var total = budgetGrandTotal(state.budget);
    var el = document.getElementById('budget-total');
    if (el) el.textContent = 'Gs ' + fmtNum(total);
    var ivaLbl = document.getElementById('budget-iva-label');
    if (ivaLbl) ivaLbl.textContent = 'IVA INCLUIDO';

  }

  function budgetFromPc() {
    var chosen = SLOTS.map(function (s) { return state.selected[s]; }).filter(Boolean);
    if (!chosen.length) return;
    var b = state.budget;
    var rows = chosen.map(function (it) {
      var unit = round5000(budgetUnitFor(it));
      return {
        desc: it.name_full, unit: unit ? String(unit) : '', qty: '1',
        costUsd: usdCostOf(it) || '',
        manualPrice: false, matchName: it.name_full,
        matchVendor: it.vendor || it.source_name || '', matchPrice: unit || 0,
        matchApprox: it.currency !== 'PYG'
      };
    });
    var lastUsd = rows.length ? rows[rows.length - 1].costUsd : 0;
    b.rows = b.rows.filter(function (r) { return r.desc || r.unit; }).concat(rows);
    if (lastUsd) b.costoUsd = String(lastUsd);
    saveBudget();
    renderPresupuesto(document.getElementById('view'));
    if (rows.length) selectBudgetRow(b.rows.length - 1, true);
  }

  // Arma el PDF de un presupuesto (sirve para el actual y para uno del historial).
  function budgetPdfFile(b) {
    if (!b || !window.VinaderPDF) return null;
    var rows = (b.rows || []).map(function (r) {
      var qty = String(r.qty == null ? '' : r.qty).trim() ? parseBudgetNum(r.qty) : 1;
      return { desc: String(r.desc || '').trim(), unit: Math.round(parseBudgetNum(r.unit)), qty: qty };
    }).filter(function (r) { return r.desc || r.unit; });
    if (!rows.length) return null;
    var blob = window.VinaderPDF.build({
      numero: b.numero, vendedor: b.vendedor || state.userChosen || '', fecha: b.fecha, ciudad: b.ciudad, direccion: b.direccion, telefono: b.telefono,
      telVentas: b.telVentas, telServicio: b.telServicio, cliente: b.cliente, ruc: b.ruc, pago: b.pago,
      observaciones: b.observaciones, tipoDoc: b.tipoDoc, rows: rows,
      total: b.pdf_final ? null : budgetGrandTotal(b),
      itau: b.itau !== 'NO', sudameris: b.sudameris !== 'NO'
    });
    var name = [b.cliente, 'Presupuesto', b.numero].filter(Boolean).join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'Presupuesto';
    return { blob: blob, name: name + '.pdf' };
  }
  function downloadPdf(file) {
    var url = URL.createObjectURL(file.blob);
    var a = document.createElement('a');
    a.href = url; a.download = file.name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  // Validaciones comunes antes de guardar o descargar el presupuesto.
  function checkBudgetReady(b) {
    if (!(b.rows || []).some(function (r) { return String(r.desc || '').trim() || parseBudgetNum(r.unit); })) {
      showMessage('Agregá al menos un ítem (descripción y precio) antes de continuar.');
      return false;
    }
    if (!String(b.cliente || '').trim() || !String(b.ruc || '').trim()) {
      showMessage('Completá el nombre del cliente y el RUC/CI antes de continuar.');
      var faltante = document.querySelector('[data-bf="' + (!String(b.cliente || '').trim() ? 'cliente' : 'ruc') + '"]');
      if (faltante) faltante.focus();
      return false;
    }
    if (!window.VinaderPDF) { showMessage('No se pudo cargar el generador de PDF. Recargá la página.'); return false; }
    return true;
  }
  // Guardar presupuesto: solo lo guarda en el historial, sin descargar nada.
  function saveBudgetOnly() {
    flushBudgetMatch();
    var b = state.budget;
    if (!checkBudgetReady(b)) return;
    saveHistoryEntry();
    clearBudgetForNext('✅ Presupuesto Nº ' + (b.numero || '') + ' guardado en el historial. Podés descargarlo desde Historial con su botón PDF.');
  }


  function clearBudgetForNext(message) {
    var previous = state.budget || defaultBudget();
    var kept = {
      ciudad: previous.ciudad == null ? 'Asunción' : previous.ciudad,
      direccion: previous.direccion || '',
      telVentas: previous.telVentas || '',
      telServicio: previous.telServicio || '',
      vendedor: previous.vendedor || ''
    };
    state.budget = defaultBudget();
    state.budgetSelRow = null;
    state.budget.fecha = budgetToday(); // el nuevo presupuesto arranca con la fecha del día
    state.budget.ciudad = kept.ciudad;
    state.budget.direccion = kept.direccion;
    state.budget.telVentas = kept.telVentas;
    state.budget.telServicio = kept.telServicio;
    state.budget.vendedor = kept.vendedor;
    saveBudget();
    renderPresupuesto(document.getElementById('view'));
    showMessage(message || 'Presupuesto vaciado. Se conservaron Ciudad, Dirección, teléfonos y Vendedor.');
  }

  function printBudget() {
    flushBudgetMatch();
    if (!String(state.budget.cliente || '').trim() || !String(state.budget.ruc || '').trim()) {
      showMessage('Completá el nombre del cliente y el RUC/CI antes de imprimir.');
      var faltante = document.querySelector('[data-bf="' + (!String(state.budget.cliente || '').trim() ? 'cliente' : 'ruc') + '"]');
      if (faltante) faltante.focus();
      return;
    }
    // Se imprime el PDF: una sola hoja A4, a todo color y con el mismo diseño.
    saveHistoryEntry(); // asigna el número y guarda antes de generar el PDF
    var file = budgetPdfFile(state.budget);
    if (!file) { showMessage('El presupuesto no tiene ítems para imprimir.'); return; }
    var url = URL.createObjectURL(file.blob);
    var win = window.open(url, '_blank');
    if (!win) downloadPdf(file);
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    clearBudgetForNext('🖨️ Presupuesto listo para imprimir: se abrió el PDF en una pestaña nueva.');
  }

  function resetBudget() {
    showConfirm('¿Borrar todos los datos del presupuesto?', function () {
      flushBudgetMatch();
      state.historyDraftId = null; state.historyDraftKey = '';
      state.budget = defaultBudget(); state.budgetSelRow = null; saveBudget();
      renderPresupuesto(document.getElementById('view'));
    });
  }

  /* ---------- builder (Armar PC) ---------- */
  function slotItems(slot, selQuery) {
    var selected = state.selected; var q = ((selQuery || '').trim() || state.q.trim());
    var list = ITEMS.filter(function (it) { return it.category === slot; }).filter(function (it) {
      for (var k in selected) if (selected[k] && selected[k].id === it.id) return false;
      if (slot === 'ram' && it.is_notebook_ram) return false;
      if (q && fuzzyScore(q, it.name_full + ' ' + it.brand) <= 0.18) return false;
      return true;
    });
    var enriched = list.map(function (it) { var c = checkCompat(it, slot, selected); return { it: it, compat: c }; });
    enriched.sort(function (a, b) {
      if (a.compat.ok !== b.compat.ok) return a.compat.ok ? -1 : 1;
      var ps = profileScore(b.it, state.profile) - profileScore(a.it, state.profile); if (ps) return ps;
      return (typeof a.it.price_usd_approx === 'number' ? a.it.price_usd_approx : 1e9) - (typeof b.it.price_usd_approx === 'number' ? b.it.price_usd_approx : 1e9);
    });
    return enriched;
  }

  function selectedPartsHtml(selected) {
    var chosen = SLOTS.map(function (slot) { return { slot: slot, item: selected[slot] }; }).filter(function (entry) { return entry.item; });
    var html = '<div class="chosen-head"><b>Piezas elegidas</b><span class="pill">' + chosen.length + ' / ' + SLOTS.length + '</span></div>';
    if (!chosen.length) return html + '<p class="muted chosen-empty">Todavía no elegiste componentes.</p>';
    html += '<div class="chosen-list">' + chosen.map(function (entry) {
      var it = entry.item;
      return '<div class="chosen-part"><span class="chosen-icon">' + (CAT_ICON[entry.slot] || '•') + '</span>' +
        '<span class="chosen-thumb-wrap">' + thumb(it, 'sm chosen-thumb') + '</span>' +
        '<span class="chosen-info"><small>' + esc(CAT_ES[entry.slot]) + (isKbdLike(it) ? ' · ⌨ ' + esc(kbdLayoutLabel(it)) : '') + '</small><b>' + esc(it.name_full) + '</b></span>' +
        '<span class="chosen-price"><b>' + esc(fmtPrice(it)) + '</b><small>' + esc(vendorOf(it)) + '</small></span>' +
        '<button type="button" class="chosen-remove" data-clear-slot="' + esc(entry.slot) + '" title="Quitar ' + esc(CAT_ES[entry.slot]) + '" aria-label="Quitar ' + esc(CAT_ES[entry.slot]) + '">✕</button></div>';
    }).join('') + '</div>';
    return html;
  }

  function renderArma(root) {
    var selected = state.selected; var profile = state.profile;
    var html = '<h1>🔧 Armar tu PC</h1>';
    html += '<p class="muted">Elegí piezas por slot. Los slots restantes muestran solo piezas <b>compatibles</b>; lo no verificado se marca, no se oculta. <b>No atado a un modelo de CPU específico.</b></p>';

    html += '<div class="panel cur-panel"><b>Moneda de los precios</b><div class="cur-switch">' +
      [['usd', 'US$'], ['pyg', 'Gs (PYG)'], ['brl', 'R$ (BRL)'], ['original', 'Original']].map(function (o) {
        return '<button class="cur-btn' + (state.currency === o[0] ? ' active' : '') + '" data-cur="' + o[0] + '">' + o[1] + '</button>';
      }).join('') + '</div><div class="muted" style="font-size:11.5px;margin-top:6px">Las conversiones entre monedas usan la tasa real del snapshot y son aproximadas.</div></div>';

    html += '<div class="panel"><b>Perfil de uso</b> <span class="muted">(resalta y ordena lo más adecuado)</span><div class="profiles">' +
      PROFILES.map(function (p) { return '<button class="prof' + (profile === p.key ? ' active' : '') + '" data-profile="' + p.key + '" title="' + esc(p.desc) + '">' + p.label + '</button>'; }).join('') + '</div>' +
      '<div class="muted" style="font-size:12px;margin-top:6px">' + esc((PROFILES.filter(function (p) { return p.key === profile; })[0] || {}).desc || '') + '</div></div>';

    var chosen = SLOTS.map(function (s) { return selected[s]; }).filter(Boolean);
    var totalUsd = 0, rawByCur = {}; var hasAll = true;
    chosen.forEach(function (it) { if (typeof it.price_usd_approx === 'number') totalUsd += it.price_usd_approx * PRICE_MULTIPLIER; else hasAll = false; var cur = it.currency || '?'; rawByCur[cur] = (rawByCur[cur] || 0) + (it.price || 0) * PRICE_MULTIPLIER; });
    var recW = recommendedWatts(selected);
    var compatNotes = [];
    if (selected.cpu && selected.mother) { var a = socketOf(selected.cpu), b = socketOf(selected.mother); if (a && b) compatNotes.push({ ok: a === b, txt: 'Socket CPU ' + a + ' = placa ' + b }); else compatNotes.push({ ok: null, txt: 'Socket CPU/placa no verificado' }); }
    if (selected.mother && selected.ram) { var d1 = ddrOf(selected.ram), d2 = ddrOf(selected.mother); if (d1 && d2) compatNotes.push({ ok: ddrBase(d1) === ddrBase(d2), txt: d1 + ' vs placa ' + d2 }); else compatNotes.push({ ok: null, txt: 'RAM/placa no verificada' }); }
    if (selected.mother && selected.case) { var sup = caseSupportsMother(ffOf(selected.case), ffOf(selected.mother)); compatNotes.push({ ok: sup, txt: sup === null ? 'Formato gabinete/placa no verificado' : (sup ? 'Gabinete soporta placa' : 'Gabinete NO soporta placa') }); }
    var psu = selected.psu, psuW = psu ? wattsOf(psu) : null;
    if (psuW != null) compatNotes.push({ ok: psuW >= recW, txt: 'Fuente ' + psuW + 'W vs recomendado ~' + recW + 'W' }); else if (psu) compatNotes.push({ ok: null, txt: 'Watts fuente no verificados; recomendado ~' + recW + 'W' });

    html += '<div class="panel budget"><b>Presupuesto</b><br><span class="total">≈ ' + esc(fmtAmount(totalUsd)) + '</span> <span class="muted">(aprox.)</span>' +
      (hasAll ? '' : ' <span class="badge noverif">algunos sin tasa real</span>') +
      '<br><span class="muted">Subtotal por moneda:</span> ' + (Object.keys(rawByCur).length ? Object.keys(rawByCur).map(function (c) { return esc(fmtNum(rawByCur[c])) + ' ' + esc(c === 'PYG' ? 'Gs' : c); }).join(' + ') : '—') +
      '<br><span class="muted">' + chosen.length + ' piezas · PSU recomendado ~' + recW + 'W</span>' +
      '<ul class="compat-list">' + compatNotes.map(function (n) { return '<li class="' + (n.ok === true ? 'ok' : n.ok === false ? 'bad' : 'warn') + '">' + esc(n.txt) + '</li>'; }).join('') + '</ul></div>';

    html += '<div class="builder"><div class="slots">' + SLOTS.map(function (slot) {
      var picked = selected[slot];
      var results = slotItems(slot, state.slotQ[slot] || '').slice(0, 60);
      return '<div class="slot" data-slot="' + slot + '"><h4>' + CAT_ICON[slot] + ' ' + esc(CAT_ES[slot]) + (picked ? '<button class="x" data-clear-slot="' + slot + '">quitar</button>' : '') + '</h4>' +
        (picked ? '<div class="picked">' + thumb(picked, 'sm') + '<span class="pk-txt"><b>' + esc(picked.name_full) + '</b><br><span class="muted">' + esc(fmtPrice(picked)) + ' · ' + esc(vendorOf(picked)) + '</span></span></div>' : '<span class="muted" style="font-size:11px">sin elegir</span>') +
        '<input type="search" placeholder="filtrar…" data-slotq="' + slot + '" value="' + esc(state.slotQ[slot] || '') + '" autocomplete="off">' +
        '<div class="results">' + (results.length ? results.map(function (e) {
          var cls = !e.compat.ok ? 'incompat' : (e.compat.unverified ? 'unverif' : '');
          var hl = profileScore(e.it, profile) >= 3 ? 'hl' : '';
          var st = e.compat.status === 'incompatible' ? '⛔' : (e.compat.unverified ? '❔' : '✅');
          return '<button class="pk ' + cls + ' ' + hl + '" data-pick="' + esc(e.it.id) + '" data-slot="' + slot + '" title="' + esc(e.compat.reasons.join('; ')) + '">' +
            '<span class="pk-st">' + st + '</span>' + thumb(e.it, 'sm') +
            '<span class="pk-name">' + esc(e.it.name_full) + '</span>' +
            '<span class="pk-right"><b>' + esc(fmtPrice(e.it)) + '</b><small>' + esc(vendorOf(e.it)) + '</small></span>' +
            '</button>';
        }).join('') : '<span class="muted" style="font-size:11px">—</span>') + '</div></div>';
    }).join('') + '</div>' +
    '<div><div class="panel chosen-panel">' + selectedPartsHtml(selected) + '</div>' +
    '<div class="panel"><b>Estado de compatibilidad</b>' + (compatNotes.length ? '<ul class="compat-list">' + compatNotes.map(function (n) { return '<li class="' + (n.ok === true ? 'ok' : n.ok === false ? 'bad' : 'warn') + '">' + esc(n.txt) + '</li>'; }).join('') + '</ul>' : '<p class="muted">Elegí piezas para ver el estado.</p>') + '<div class="note warn-note">Compatibilidad inferida del nombre/specs. “compatibilidad no verificada” = datos insuficientes; no se oculta. Verificá siempre con el vendedor. PSU recomendado ~' + recW + 'W.</div></div></div></div>';
    // Sugerencias automáticas: al elegir 3+ componentes, recomendar qué agregar
    var chosenCount = chosen.length;
    var sugHtml = '';
    if (chosenCount >= 3) {
      var remainingSlots = SLOTS.filter(function (s) { return !selected[s]; });
      var profLabel = (PROFILES.filter(function (p) { return p.key === profile; })[0] || {}).label || 'actual';
      sugHtml += '<div class="panel sug-panel"><b>💡 Sugerencias para tu PC</b><p class="muted" style="font-size:12px">Según el perfil ' + esc(profLabel) + ' y lo que ya elegiste, podés agregar (nomenclatura · precio · vendedor):</p>';
      remainingSlots.forEach(function (slot) {
        var recs = slotItems(slot, '').filter(function (e) { return e.compat.ok; });
        var top = recs.slice(0, 3);
        if (!top.length) return;
        sugHtml += '<div class="sug-group"><h4>' + CAT_ICON[slot] + ' ' + esc(CAT_ES[slot]) + '</h4>';
        top.forEach(function (e) {
          var it = e.it;
          var vendor = vendorOf(it);
          var priceTxt = fmtPrice(it);
          sugHtml += '<div class="sug-row">' +
            '<button class="sug-add" data-pick="' + esc(it.id) + '" data-slot="' + slot + '" title="Agregar a ' + esc(CAT_ES[slot]) + '">➕</button>' +
            thumb(it, 'sm') +
            '<span class="sug-name" title="' + esc(it.name_full) + '">' + esc(it.name_full) + '</span>' +
            '<span class="sug-price">' + esc(priceTxt) + '</span>' +
            '<span class="sug-vendor">' + esc(vendor || '—') + '</span>' +
            '</div>';
        });
        sugHtml += '</div>';
      });
      if (!remainingSlots.length) sugHtml += '<div class="muted" style="font-size:12px">🎉 Ya completaste todos los slots.</div>';
      sugHtml += '</div>';
    } else {
      var falta = 3 - chosenCount;
      sugHtml = '<div class="note">💡 Elegí <b>' + falta + ' componente' + (falta !== 1 ? 's' : '') + ' más</b> para recibir sugerencias automáticas de qué podés agregar a tu PC (mínimo 3).</div>';
    }

    root.innerHTML = html + sugHtml;
  }

  /* ============================ ROUTER ============================ */
  var ROUTES = { inicio: 1, armar: 1, catalogo: 1, ofertas: 1, vendedores: 1, gamas: 1, guia: 1, fuentes: 1, contacto: 1, presupuesto: 1 };
  // Modo app de escritorio (?app=1): solo se muestra Presupuesto.
  var APP_ONLY = /[?&]app=1(?:&|$)/.test(location.search);
  function viewFromHash() { if (APP_ONLY) return 'presupuesto'; var h = (location.hash || '').replace(/^#\/?/, ''); return ROUTES[h] ? h : 'inicio'; }
  function go(v) { if (!ROUTES[v]) v = 'inicio'; var target = '#/' + v; if (location.hash === target) { render(); } else { location.hash = target; } }

  function render() {
    state.view = viewFromHash();
    var root = document.getElementById('view');
    document.querySelectorAll('#navlinks a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === state.view); });
    var sb = document.getElementById('searchbar');
    var catViews = { catalogo: 1, ofertas: 1, vendedores: 1, gamas: 1 };
    sb.style.display = catViews[state.view] ? '' : 'none';
    var filtersEl = document.getElementById('filters');
    if (filtersEl) {
      var catalogLanding = state.view === 'catalogo' && !state.img && !state.q.trim() && !state.cat && !state.tile &&
        !state.tier && !state.vendor && !state.source && !state.offers && !state.offerOnly && !state.verifiedOnly;
      filtersEl.style.display = catalogLanding ? 'none' : '';
    }
    // sincronizar selectores con el estado (p. ej. moneda elegida en Armar PC)
    var elCur = document.getElementById('f-cur'); if (elCur && elCur.value !== state.currency) elCur.value = state.currency;
    var elSort = document.getElementById('f-sort'); if (elSort && elSort.value !== state.sort) elSort.value = state.sort;
    var elVista = document.getElementById('f-vista'); if (elVista && elVista.value !== state.vista) elVista.value = state.vista;
    // reflejar la búsqueda activa en la caja de búsqueda (p. ej. buscada desde Inicio)
    var elQ = document.getElementById('q'); if (elQ && elQ.value !== state.q) elQ.value = state.q;
    // reflejar filtros elegidos desde Inicio (chips) o desde el inicio
    var elCat = document.getElementById('f-cat'); if (elCat && elCat.value !== state.cat) elCat.value = state.cat;
    var elTier = document.getElementById('f-tier'); if (elTier && elTier.value !== state.tier) elTier.value = state.tier;
    var elVend = document.getElementById('f-vendor'); if (elVend && elVend.value !== state.vendor) elVend.value = state.vendor;
    var elSrc = document.getElementById('f-source'); if (elSrc && elSrc.value !== state.source) elSrc.value = state.source;
    var elOff = document.getElementById('f-offer'); if (elOff && elOff.checked !== state.offerOnly) elOff.checked = state.offerOnly;
    var elVer = document.getElementById('f-verified'); if (elVer && elVer.checked !== state.verifiedOnly) elVer.checked = state.verifiedOnly;
    window.scrollTo(0, 0);

    if (state.view === 'inicio') renderInicio(root);
    else if (state.view === 'armar') renderArma(root);
    else if (state.view === 'catalogo') renderCatalogo(root);
    else if (state.view === 'ofertas') renderOfertas(root);
    else if (state.view === 'vendedores') renderVendedores(root);
    else if (state.view === 'gamas') renderGamas(root);
    else if (state.view === 'guia') renderGuia(root);
    else if (state.view === 'fuentes') renderFuentes(root);
    else if (state.view === 'contacto') renderContacto(root);
    else if (state.view === 'presupuesto') renderPresupuesto(root);
    else renderInicio(root);
  }

  function populateFilters() {
    var cats = document.getElementById('f-cat');
    var gPc = document.createElement('optgroup'); gPc.label = 'Componentes de PC';
    var gDev = document.createElement('optgroup'); gDev.label = 'Dispositivos y periféricos';
    CAT_ORDER.forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = CAT_ICON[c] + ' ' + CAT_ES[c];
      (PC_CATS[c] ? gPc : gDev).appendChild(o);
    });
    cats.appendChild(gPc); cats.appendChild(gDev);
    var vendors = {}, sources = {};
    ITEMS.forEach(function (it) { if (it.vendor) vendors[it.vendor] = 1; (it.sellers || []).forEach(function (s) { if (s) vendors[s] = 1; }); sources[it.source_name] = it.source; });
    var vSel = document.getElementById('f-vendor');
    Object.keys(vendors).sort().forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; vSel.appendChild(o); });
    var sSel = document.getElementById('f-source');
    Object.keys(sources).sort().forEach(function (v) { var o = document.createElement('option'); o.value = sources[v]; o.textContent = v; sSel.appendChild(o); });
  }

  function clearFilters() {
    state.q = ''; state.cat = ''; state.tile = ''; state.sub = ''; state.tier = ''; state.vendor = ''; state.source = ''; state.offers = ''; state.offerOnly = false; state.verifiedOnly = false; state.currency = 'usd'; state.sort = 'relevancia';
    document.getElementById('q').value = '';
    document.getElementById('f-cat').value = ''; document.getElementById('f-tier').value = ''; document.getElementById('f-vendor').value = ''; document.getElementById('f-offers').value = ''; document.getElementById('f-source').value = '';
    document.getElementById('f-offer').checked = false; document.getElementById('f-verified').checked = false;
    document.getElementById('f-cur').value = 'usd'; document.getElementById('f-sort').value = 'relevancia';
    render();
  }

  function bind() {
    window.addEventListener('hashchange', render);
    // Ficha del producto: cerrar, compartir y pasar al presupuesto.
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-modal-close]')) { closeDetail(); return; }
      var sh = e.target.closest('[data-detail-share]');
      if (sh) {
        var it = BYID[sh.getAttribute('data-detail-share')] || state.detail;
        if (it) {
          var txt = it.name_full + ' · ' + fmtPrice(it) + ' · ' + (it.product_url || '');
          if (navigator.share) navigator.share({ title: it.name_full, text: txt }).catch(function () {});
          else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { sh.textContent = '✓ Copiado'; });
        }
        return;
      }
      var bt = e.target.closest('[data-detail-budget]');
      if (bt) { var it2 = BYID[bt.getAttribute('data-detail-budget')] || state.detail; if (it2) detailToBudget(it2); return; }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.detail) closeDetail(); });

    var q = document.getElementById('q');
    q.addEventListener('input', function () { state.q = q.value; render(); });
    document.getElementById('f-cat').addEventListener('change', function (e) { state.cat = e.target.value; state.tile = ''; state.sub = ''; render(); });
    document.getElementById('f-tier').addEventListener('change', function (e) { state.tier = e.target.value; render(); });
    document.getElementById('f-vendor').addEventListener('change', function (e) { state.vendor = e.target.value; render(); });
    document.getElementById('f-offers').addEventListener('change', function (e) { state.offers = e.target.value; render(); });
    document.getElementById('f-source').addEventListener('change', function (e) { state.source = e.target.value; render(); });
    document.getElementById('f-offer').addEventListener('change', function (e) { state.offerOnly = e.target.checked; render(); });
    document.getElementById('f-verified').addEventListener('change', function (e) { state.verifiedOnly = e.target.checked; render(); });
    document.getElementById('f-cur').addEventListener('change', function (e) { state.currency = e.target.value; render(); });
    document.getElementById('f-sort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });
    document.getElementById('f-vista').addEventListener('change', function (e) { state.vista = e.target.value; render(); });
    document.getElementById('f-clear').addEventListener('click', clearFilters);

    // ---- búsqueda por imagen ----
    function resetImgUI() {
      var box = document.getElementById('imgsearch-box'); if (box) box.hidden = true;
      var prev = document.getElementById('img-prev'); if (prev) { prev.hidden = true; prev.removeAttribute('src'); }
      var file = document.getElementById('img-file'); if (file) file.value = '';
    }
    function clearImg() { state.img = null; resetImgUI(); render(); }
    document.getElementById('img-btn').addEventListener('click', function () { document.getElementById('img-file').click(); });
    document.getElementById('img-file').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        var dataUrl = reader.result;
        var img = new Image();
        img.onload = function () {
          try {
            var w = img.naturalWidth, h = img.naturalHeight;
            var c = document.createElement('canvas'); c.width = w; c.height = h;
            var ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
            var d = ctx.getImageData(0, 0, w, h).data;
            var sig = hashPixels(d, w, h);
            state.img = { sig: sig, preview: dataUrl, comment: '' };
            var prev = document.getElementById('img-prev'); prev.src = dataUrl; prev.hidden = false;
            var box = document.getElementById('imgsearch-box'); box.hidden = false;
            document.getElementById('img-comment').value = '';
            go('catalogo');
          } catch (err) {
            clearImg();
            showMessage('No pude leer esa imagen. Probá con una foto JPG o PNG.');
          }
        };
        img.onerror = function () { clearImg(); showMessage('No pude cargar esa imagen.'); };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
    function runImgSearch() {
      if (!state.img) return;
      state.img.comment = document.getElementById('img-comment').value;
      go('catalogo');
    }
    document.getElementById('img-go').addEventListener('click', runImgSearch);
    document.getElementById('img-clear').addEventListener('click', clearImg);
    document.getElementById('img-comment').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); runImgSearch(); } });

    // tecla "/" foco en búsqueda
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/input|textarea/i.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); if (document.getElementById('searchbar').style.display === 'none') go('catalogo'); setTimeout(function () { q.focus(); }, 30); }
    });

    // eventos delegados dentro de #view
    document.getElementById('view').addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-budget-pick]'))) {
        var budgetRow = Number(t.getAttribute('data-budget-row'));
        var budgetItem = BYID[t.getAttribute('data-budget-pick')];
        if (budgetItem) setBudgetProduct(budgetRow, budgetItem);
        return;
      }
      if (!e.target.closest('.bs-desc')) {
        Array.prototype.forEach.call(document.querySelectorAll('.bs-suggestions'), function (el) { el.hidden = true; });
        Array.prototype.forEach.call(document.querySelectorAll('[data-rf="desc"]'), function (el) { el.setAttribute('aria-expanded', 'false'); });
      }
      if ((t = e.target.closest('#budget-save'))) { saveBudgetOnly(); return; }
      if ((t = e.target.closest('#budget-close'))) {
        // En la app instalada cierra el servidor; en la web solo vuelve al inicio.
        showConfirm('¿Cerrar la app y detener el servidor?', function () {
          fetch('/api/shutdown', { method: 'POST' }).then(function (r) {
            if (!r.ok) { go('inicio'); return; }
            document.body.innerHTML = '<div class="closed-note">Servidor detenido. Ya podés cerrar esta ventana.</div>';
            window.close();
          }).catch(function () { go('inicio'); });
        });
        return;
      }
      if ((t = e.target.closest('#budget-history'))) { flushBudgetMatch(); state.historyOpen = true; state.historyFolder = ''; refreshHistoryFromServer(); loadUsers(true); loadClientes(true); renderPresupuesto(document.getElementById('view')); return; }
      if ((t = e.target.closest('#refresh-clientes'))) { loadClientes(true); return; }
      if ((t = e.target.closest('#login-go'))) {
        var lu = document.getElementById('login-user').value, lp = document.getElementById('login-pass').value;
        fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: lu, password: lp }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (x) {
            if (!x.ok) { state.loginError = x.j.error || 'No se pudo iniciar sesión'; renderLoginView(); return; }
            state.needLogin = false; state.loginError = ''; state.authUser = x.j.username || ''; state.authRole = x.j.role || '';
            refreshHistoryFromServer(); loadUsers(true); loadClientes(true);
            if (!state.historyOpen && viewFromHash() === 'presupuesto') renderPresupuesto(document.getElementById('view'));
          })
          .catch(function () { state.loginError = 'Sin conexión con el servidor'; renderLoginView(); });
        return;
      }
      if ((t = e.target.closest('#add-user'))) {
        var un = (document.getElementById('new-user') || {}).value || '';
        var up = (document.getElementById('new-pass') || {}).value || '';
        var ur = (document.getElementById('new-role') || {}).value || 'user';
        fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: un.trim(), password: up, role: ur }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (x) { state.userError = x.ok ? '' : (x.j.error || 'No se pudo crear la cuenta'); loadUsers(true); })
          .catch(function () { state.userError = 'Sin conexión con el servidor'; renderHistory(document.getElementById('view')); });
        return;
      }
      if ((t = e.target.closest('#view-activity'))) {
        var who = (document.getElementById('activity-user') || {}).value || '';
        fetch('/api/activity?user=' + encodeURIComponent(who)).then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
          state.activity = { user: who, items: Array.isArray(list) ? list : [] };
          renderHistory(document.getElementById('view'));
        }).catch(function () {});
        return;
      }
      if ((t = e.target.closest('[data-close-activity]'))) { state.activity = null; renderHistory(document.getElementById('view')); return; }
      if ((t = e.target.closest('[data-del-user]'))) {
        var delId = t.getAttribute('data-del-user');
        showConfirm('¿Eliminar esta cuenta?', function () {
          fetch('/api/users?id=' + encodeURIComponent(delId), { method: 'DELETE' }).then(function () { loadUsers(true); }).catch(function () {});
        });
        return;
      }
      if ((t = e.target.closest('#logout'))) {
        fetch('/api/logout', { method: 'POST' }).then(function () { state.needLogin = true; state.authUser = ''; state.authRole = ''; renderHistory(document.getElementById('view')); }).catch(function () {});
        return;
      }
      if ((t = e.target.closest('[data-hist-close]'))) { state.historyOpen = false; state.historyFolder = ''; renderPresupuesto(document.getElementById('view')); return; }
      if ((t = e.target.closest('[data-hist-back]'))) { state.historyFolder = ''; renderPresupuesto(document.getElementById('view')); return; }
      if ((t = e.target.closest('[data-hist-folder]'))) { state.historyFolder = t.getAttribute('data-hist-folder'); renderPresupuesto(document.getElementById('view')); return; }
      if ((t = e.target.closest('[data-hist-pdf]'))) {
        var hp = findHistoryEntry(t.getAttribute('data-hist-pdf'));
        if (hp) { var hpFile = budgetPdfFile(hp.entry.budget); if (hpFile) downloadPdf(hpFile); else showMessage('Ese presupuesto no tiene ítems para el PDF.'); }
        return;
      }
      if ((t = e.target.closest('[data-hist-open]'))) { openHistoryEntry(t.getAttribute('data-hist-open')); return; }
      if ((t = e.target.closest('[data-hist-del]'))) { deleteHistoryEntry(t.getAttribute('data-hist-del')); return; }
      if ((t = e.target.closest('[data-hist-delfolder]'))) { deleteHistoryFolder(t.getAttribute('data-hist-delfolder')); return; }
      if ((t = e.target.closest('#hist-clear'))) { state.historyQuery = ''; state.historyDate = ''; state.historyNum = ''; state.historyClient = ''; state.historyUser = ''; renderHistory(document.getElementById('view')); return; }
      if ((t = e.target.closest('#hist-export'))) {
        downloadJson('historial-presupuestos-' + budgetToday() + '.json', loadHistory());
        return;
      }
      if ((t = e.target.closest('[data-hist-export-folder]'))) {
        var hAll = loadHistory();
        var hFolder = hAll[t.getAttribute('data-hist-export-folder')];
        if (hFolder) downloadJson('Historial-' + (fileSafe(hFolder.name) || 'cliente') + '-' + budgetToday() + '.json', hFolder);
        return;
      }
      if ((t = e.target.closest('#budget-print'))) { printBudget(); return; }
      if ((t = e.target.closest('[data-choose-user]'))) { state.userChosen = t.getAttribute('data-choose-user'); state.budget.vendedor = state.userChosen; saveBudget(); renderPresupuesto(document.getElementById('view')); return; }
      if ((t = e.target.closest('.card[data-id]')) && !e.target.closest('a,button,summary,details')) { openDetail(BYID[t.getAttribute('data-id')]); return; }
      if ((t = e.target.closest('[data-brow]')) && !e.target.closest('input,textarea,select,button,a,summary')) { selectBudgetRow(Number(t.getAttribute('data-brow'))); return; }
      if ((t = e.target.closest('#budget-new'))) { resetBudget(); return; }
      if ((t = e.target.closest('#budget-add'))) { flushBudgetMatch(); state.budget.rows.push(emptyBudgetRow()); saveBudget(); renderPresupuesto(document.getElementById('view')); return; }
      if ((t = e.target.closest('#budget-from-pc'))) { flushBudgetMatch(); budgetFromPc(); return; }
      if ((t = e.target.closest('[data-del-row]'))) {
        flushBudgetMatch();
        state.budget.rows.splice(Number(t.getAttribute('data-del-row')), 1);
        if (!state.budget.rows.length) state.budget.rows.push(emptyBudgetRow());
        saveBudget(); renderPresupuesto(document.getElementById('view')); return;
      }
      if ((t = e.target.closest('[data-profile]'))) { state.profile = t.getAttribute('data-profile'); render(); return; }
      if ((t = e.target.closest('[data-cur]'))) { state.currency = t.getAttribute('data-cur'); render(); return; }
      if ((t = e.target.closest('[data-pick]'))) { var slot = t.getAttribute('data-slot'); var id = t.getAttribute('data-pick'); state.selected[slot] = BYID[id]; render(); return; }
      if ((t = e.target.closest('[data-clear-slot]'))) { delete state.selected[t.getAttribute('data-clear-slot')]; render(); return; }
      if ((t = e.target.closest('[data-cat]'))) { state.q = ''; state.cat = t.getAttribute('data-cat'); clearOtherFiltersKeepCat(); return; }
      if ((t = e.target.closest('[data-tile]'))) { openCatalogTile(t.getAttribute('data-tile')); return; }
      if ((t = e.target.closest('[data-sub]'))) { var sub = t.getAttribute('data-sub'); state.sub = state.sub === sub ? '' : sub; render(); return; }
      if ((t = e.target.closest('[data-all-products]'))) { openCatalogTile('all'); return; }
      if ((t = e.target.closest('[data-cats-back]'))) { openCatalogTile(''); return; }
      if ((t = e.target.closest('[data-eg]'))) { state.q = t.getAttribute('data-eg'); state.cat = t.getAttribute('data-egcat') || ''; state.tile = ''; state.tier = ''; state.vendor = ''; state.source = ''; state.offerOnly = false; state.verifiedOnly = false; go('catalogo'); return; }
      if ((t = e.target.closest('#hero-go'))) { state.q = (document.getElementById('hero-q') || {}).value || ''; state.cat = ''; state.tile = ''; go('catalogo'); return; }
      if ((t = e.target.closest('[data-clear-img]'))) { state.img = null; document.getElementById('imgsearch-box').hidden = true; document.getElementById('img-prev').hidden = true; document.getElementById('img-prev').removeAttribute('src'); render(); return; }
      if ((t = e.target.closest('[data-more]'))) {
        var mc = t.getAttribute('data-more'); var marr = LAST_GROUPS[mc]; if (!marr) return;
        var moff = Number(t.getAttribute('data-off')) || 0;
        var mgrid = t.parentNode.querySelector('.grid'); if (!mgrid) return;
        var mnext = marr.slice(moff, moff + PAGE_CARDS);
        mgrid.insertAdjacentHTML('beforeend', mnext.map(function (it) { return card(it); }).join(''));
        moff += mnext.length;
        if (moff >= marr.length) t.remove(); else { t.setAttribute('data-off', moff); t.textContent = 'Ver más (' + (marr.length - moff) + ')'; }
        return;
      }
      if ((t = e.target.closest('[data-more-rows]'))) {
        var rc = t.getAttribute('data-more-rows'); var rarr = LAST_GROUPS[rc]; if (!rarr) return;
        var roff = Number(t.getAttribute('data-off')) || 0;
        var rnext = rarr.slice(roff, roff + PAGE_ROWS);
        var rtr = t.closest('tr'); if (!rtr) return;
        rtr.insertAdjacentHTML('beforebegin', rnext.map(tableRow).join(''));
        roff += rnext.length;
        if (roff >= rarr.length) rtr.remove(); else { t.setAttribute('data-off', roff); t.textContent = 'Ver más (' + (rarr.length - roff) + ')'; }
        return;
      }
    });
    document.getElementById('view').addEventListener('input', function (e) {
      if (e.target.matches && e.target.matches('.bs-desc textarea')) fitBudgetDesc(e.target.closest('.bs-desc'));
      var np = e.target.closest('#np-cost, #np-rate, #np-margin, #np-iva, #np-itau, #np-sudameris');
      if (np) {
        if (np.id === 'np-cost') {
          // El Costo edita el producto elegido: recalcula su unitario en Gs.
          state.budget.costoUsd = np.value;
          applyCostToRow(state.budgetSelRow, np.value);
        } else if (np.id === 'np-rate') {
          state.budget.cotizacion = np.value;
          recomputeRowFromCost(state.budgetSelRow);
          recalcBudget();
        } else if (np.id === 'np-margin') {
          state.budget.ganancia = np.value;
          recalcBudget();
        } else if (np.id === 'np-iva') {
          state.budget.iva = np.value;
          recalcBudget();
        } else if (np.id === 'np-itau') {
          state.budget.itau = np.value;
          saveBudget();
        } else if (np.id === 'np-sudameris') {
          state.budget.sudameris = np.value;
          saveBudget();
        }
        saveBudget();
        return;
      }
      var hf = e.target.closest('#hist-num, #hist-client, #hist-user');
      if (hf) {
        if (hf.id === 'hist-num') state.historyNum = hf.value;
        else if (hf.id === 'hist-client') state.historyClient = hf.value;
        else state.historyUser = hf.value;
        renderHistory(document.getElementById('view'));
        var again = document.getElementById(hf.id);
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
        return;
      }
      var hd = e.target.closest('#hist-date');
      if (hd) { state.historyDate = hd.value; renderHistory(document.getElementById('view')); return; }
      var bf = e.target.closest('[data-bf]');
      if (bf) {
        var bk = bf.getAttribute('data-bf');
        if (bk === 'cliente' || bk === 'direccion' || bk === 'observaciones') bf.value = bf.value.toUpperCase(); // todo en mayúsculas
        if (bk === 'telefono' || bk === 'telefonoCliente') formatPhoneInput(bf);
        state.budget[bk] = bf.value; saveBudget();
        if (bk === 'addPct' || bk === 'discPct') recalcBudget();
        if (bk === 'tipoDoc') renderPresupuesto(document.getElementById('view'));
        return;
      }
      var rf = e.target.closest('[data-rf]');
      if (rf) {
        var ri = Number(rf.getAttribute('data-ri')), rk = rf.getAttribute('data-rf');
        var row = state.budget.rows[ri];
        if (row) {
          if (rk === 'unit') rf.value = groupThousands(rf.value);
          if (rk === 'rate' || rk === 'pct') {
            // Si la fila tiene costo, unitario = costo × cotización × (1 + %); si no, se reajusta.
            var prevF = rowFactor(row);
            row[rk] = rf.value;
            if (!recomputeRowFromCost(ri)) {
              var newF = rowFactor(row);
              if (prevF > 0 && newF > 0 && newF !== prevF) {
                row.unit = String(round5000(parseBudgetNum(row.unit) / prevF * newF));
                var uinp = document.querySelector('[data-rf="unit"][data-ri="' + ri + '"]');
                if (uinp) uinp.value = groupThousands(row.unit);
              }
            }
            saveBudget(); recalcBudget(); return;
          }
          row[rk] = rf.value;
          if (rk === 'desc') {
            saveBudget(); recalcBudget();
          } else {
            if (rk === 'unit') row.manualPrice = !!String(rf.value).trim() && (!row.matchPrice || parseBudgetNum(rf.value) !== Number(row.matchPrice));
            saveBudget(); recalcBudget();
          }
        }
        return;
      }
      var inp = e.target.closest('[data-slotq]'); if (inp) { var slot = inp.getAttribute('data-slotq'); state.slotQ[slot] = inp.value; render(); var again = document.querySelector('[data-slotq="' + slot + '"]'); if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); } }
    });
    document.getElementById('view').addEventListener('keydown', function (e) {
      if (e.key === 'F6') {
        e.preventDefault();
        var ae = document.activeElement;
        var desc = ae && ae.closest && ae.closest('[data-rf="desc"]');
        var unit = ae && ae.closest && ae.closest('[data-rf="unit"]');
        var cost = document.getElementById('np-cost');
        if (desc) { if (cost) { cost.focus(); cost.select(); } }
        else if (ae === cost) {
          var ri = state.budgetSelRow != null ? state.budgetSelRow : 0;
          var uinp = document.querySelector('[data-rf="unit"][data-ri="' + ri + '"]');
          if (uinp) { uinp.focus(); uinp.select(); }
        } else if (unit) {
          var ri2 = Number(unit.getAttribute('data-ri'));
          var dinp = document.querySelector('[data-rf="desc"][data-ri="' + ri2 + '"]');
          if (dinp) { dinp.focus(); }
        } else {
          // default: focus first description
          var firstDesc = document.querySelector('[data-rf="desc"]');
          if (firstDesc) firstDesc.focus();
        }
        return;
      }
      var desc = e.target.closest('[data-rf="desc"]');
      if (desc && e.key === 'Enter') {
        var rowIndex = Number(desc.getAttribute('data-ri'));
        var options = document.querySelectorAll('[data-budget-pick][data-budget-row="' + rowIndex + '"]');
        if (options.length) {
          e.preventDefault();
          setBudgetProduct(rowIndex, BYID[options[0].getAttribute('data-budget-pick')]);
          desc.focus();
          desc.setSelectionRange(desc.value.length, desc.value.length);
        }
        return;
      }
      if (desc && e.key === 'Escape') {
        var list = document.querySelector('[data-suggest="' + desc.getAttribute('data-ri') + '"]');
        if (list) list.hidden = true;
        desc.setAttribute('aria-expanded', 'false');
        return;
      }
      if (e.key === 'Enter' && e.target.id === 'hero-q') { e.preventDefault(); state.q = e.target.value; state.cat = ''; go('catalogo'); }
    });
    document.getElementById('view').addEventListener('change', function (e) {
      var np = e.target.closest && e.target.closest('#np-iva, #np-itau, #np-sudameris');
      if (np) {
        if (np.id === 'np-iva') { state.budget.iva = np.value; recalcBudget(); }
        else state.budget[np.id === 'np-itau' ? 'itau' : 'sudameris'] = np.value;
        saveBudget();
      }
    });
    document.getElementById('view').addEventListener('focusout', function (e) {
      var desc = e.target.closest('[data-rf="desc"]');
      if (!desc) return;
      var rowIndex = desc.getAttribute('data-ri');
      setTimeout(function () {
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.bs-desc[data-brow="' + rowIndex + '"]')) return;
        var list = document.querySelector('[data-suggest="' + rowIndex + '"]');
        if (list) list.hidden = true;
        var current = document.querySelector('[data-rf="desc"][data-ri="' + rowIndex + '"]');
        if (current) current.setAttribute('aria-expanded', 'false');
      }, 120);
    });
    // Unitario escrito a mano: se mantiene tal cual y se calcula su equivalente en US$ (con la cotización).
    document.getElementById('view').addEventListener('change', function (e) {
      var uf = e.target.closest && e.target.closest('[data-rf="unit"]');
      if (!uf) return;
      var ui = Number(uf.getAttribute('data-ri'));
      var urow = state.budget.rows[ui];
      var costGs = parseBudgetNum(uf.value);
      if (!urow || !(costGs > 0)) return;
      var uR = parseBudgetNum(urow.rate) || parseBudgetNum(state.budget.cotizacion) || 6500;
      urow.costUsd = String(Math.round(costGs / uR * 100) / 100);
      urow.manualPrice = true;
      selectBudgetRow(ui, true);
      saveBudget(); recalcBudget();
    });
    // imágenes rotas -> ocultar sin JS inline
    document.addEventListener('error', function (e) { var el = e.target; if (el && el.tagName === 'IMG') el.style.display = 'none'; }, true);
  }

  function clearOtherFiltersKeepCat() {
    state.q = ''; state.tile = ''; state.sub = ''; state.tier = ''; state.vendor = ''; state.source = ''; state.offers = ''; state.offerOnly = false; state.verifiedOnly = false;
    document.getElementById('q').value = '';
    document.getElementById('f-tier').value = ''; document.getElementById('f-vendor').value = ''; document.getElementById('f-offers').value = ''; document.getElementById('f-source').value = '';
    document.getElementById('f-offer').checked = false; document.getElementById('f-verified').checked = false;
    go('catalogo');
  }

  function openCatalogTile(key) {
    state.tile = key || ''; state.sub = ''; state.cat = ''; state.q = '';
    state.tier = ''; state.vendor = ''; state.source = ''; state.offers = ''; state.offerOnly = false; state.verifiedOnly = false;
    var qq = document.getElementById('q'); if (qq) qq.value = '';
    ['f-cat', 'f-tier', 'f-vendor', 'f-offers', 'f-source'].forEach(function (id) { var el = document.getElementById(id); if (el) el.value = ''; });
    var fo = document.getElementById('f-offer'); if (fo) fo.checked = false;
    var fv = document.getElementById('f-verified'); if (fv) fv.checked = false;
    go('catalogo');
  }

  /* ---------- boot ---------- */
  function showRol() {
    var el = document.getElementById('rol-badge');
    var dd = document.getElementById('rol-dropdown');
    if (!el) return;
    fetch('/api/info').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j) { el.textContent = ''; el.style.display = 'none'; if (dd) dd.hidden = true; return; }
      el.style.display = '';
      el.className = 'rol-badge ' + j.rol;
      if (j.rol === 'servidor') {
        var n = Number(j.clientes) || 0;
        el.textContent = '🟢 Servidor' + (n ? ' · ' + n + ' PC' + (n !== 1 ? 's' : '') + ' conectada' + (n !== 1 ? 's' : '') : '');
        if (dd) {
          var lista = Array.isArray(j.clientesLista) ? j.clientesLista : [];
          var inner = '<div class="rd-title">🖥️ PCs conectadas</div>';
          if (!lista.length) inner += '<div class="rd-empty">Ningún cliente conectado.</div>';
          else lista.forEach(function (c) {
            var hora = c.at ? new Date(c.at).toLocaleTimeString('es-PY', { hour: '2-digit', minute: '2-digit' }) : '';
            inner += '<div class="rd-row"><span class="rd-name">' + esc(c.nombre || 'PC') + '</span><span class="rd-meta">' + esc(c.ip || '') + (hora ? ' · ' + esc(hora) : '') + '</span></div>';
          });
          dd.innerHTML = inner;
        }
      }
      else if (j.rol === 'cliente') { el.textContent = '🔵 Cliente → ' + (j.upstream || '').replace(/^https?:\/\//, ''); if (dd) dd.hidden = true; }
      else { el.textContent = '🌐 Nube (internet)'; if (dd) dd.hidden = true; }
    }).catch(function () { el.style.display = 'none'; });
  }

  function setCatalog(data) {
    data = data || {};
    DATA = data; ITEMS = data.items || []; BYID = {}; ITEMS.forEach(function (it) { BYID[it.id] = it; });
    if (!APP_ONLY) { markOffers(); populateFilters(); }
    var meta = data.meta || {};
    document.getElementById('snap2').textContent = meta.snapshot_date || '—';
  }
  function init() {
    state.budget = loadBudget();
    showRol();
    setInterval(showRol, 30000); // refresca el rol y el número de PCs conectadas
    var rolBadge = document.getElementById('rol-badge');
    var rolDrop = document.getElementById('rol-dropdown');
    if (rolBadge && rolDrop) {
      rolBadge.addEventListener('click', function (e) { e.stopPropagation(); rolDrop.hidden = !rolDrop.hidden; });
      document.addEventListener('click', function (e) { if (!rolDrop.hidden && !rolDrop.contains(e.target) && e.target !== rolBadge) rolDrop.hidden = true; });
    }
    bind();
    if (APP_ONLY) {
      var nav = document.getElementById('navlinks'); if (nav) nav.style.display = 'none';
      if (location.hash !== '#/presupuesto') location.hash = '#/presupuesto';
    }
    render();
    initSharedHistory();
  }

  function loadEmbedded(cb) {
    if (window.DATOS) return cb(window.DATOS);
    // datos.js solo se descarga cuando hace falta (file:// o si falla datos.json);
    // en GitHub Pages se usa datos.json (una sola descarga).
    var s = document.createElement('script');
    s.src = 'datos.js';
    s.onload = function () { cb(window.DATOS || null); };
    s.onerror = function () { cb(null); };
    document.head.appendChild(s);
  }

  function loadCatalog() {
    if (typeof fetch === 'function' && location.protocol !== 'file:') {
      return fetch('datos.json').then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; })
        .then(function (j) { return j && j.items ? j : new Promise(loadEmbedded); });
    }
    return new Promise(loadEmbedded);
  }
  function boot() {
    if (APP_ONLY) {
      init();
      // Completar el catálogo sin volver a dibujar el formulario que ya se está editando.
      loadCatalog().then(function (data) {
        setCatalog(data);
        var el = document.activeElement;
        if (el && el.matches('[data-rf="desc"]')) refreshBudgetSuggestions(Number(el.getAttribute('data-ri')));
      });
      return;
    }
    var imageIndex = new Promise(function (done) {
      var script = document.createElement('script');
      script.src = 'imagehash.js';
      script.onload = script.onerror = function () { IMAGE_HASH = window.IMAGE_HASH || {}; done(); };
      document.head.appendChild(script);
    });
    Promise.all([loadCatalog(), imageIndex]).then(function (loaded) { setCatalog(loaded[0]); init(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
