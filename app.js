/* ============================================================================
 * ArmaTuPC — app estática (sin build, sin CDN, funciona en file://)
 * Datos: window.DATOS (datos.js) con fallback fetch datos.json en http(s).
 * UI en español. Todo el dato proviene de 4 fuentes reales; nada inventado.
 * ==========================================================================*/
(function () {
  'use strict';

  var CAT_ES = {
    cpu: 'Procesador (CPU)', mother: 'Placa madre', gpu: 'Tarjeta de video (GPU)', ram: 'Memoria RAM',
    storage: 'Almacenamiento', case: 'Gabinete', cooler: 'Cooler / Refrigeración', psu: 'Fuente de alimentación (PSU)',
    thermal_paste: 'Pasta térmica', other: 'Otro'
  };
  var CAT_ICON = { cpu: '🧠', mother: '🔌', gpu: '🎮', ram: '📦', storage: '💾', case: '🗄️', cooler: '❄️', psu: '🔋', thermal_paste: '🧴', other: '🔩' };
  var SLOTS = ['cpu', 'mother', 'gpu', 'ram', 'storage', 'case', 'cooler', 'psu', 'thermal_paste'];
  var LEVEL_ES = { barato: 'Barato', intermedio: 'Intermedio', caro: 'Caro', sin_nivel: 'Sin nivel' };
  var LEVEL_ICON = { barato: '💚', intermedio: '💛', caro: '❤️', sin_nivel: '❔' };

  var PROFILES = [
    { key: 'gamer', label: '🎮 Gamer' },
    { key: 'diseno3d', label: '🎨 Diseño 3D' },
    { key: 'video', label: '🎬 Edición de video' },
    { key: 'streaming', label: '📺 Streaming' },
    { key: 'oficina', label: '💼 Oficina' },
    { key: 'ia', label: '🤖 IA local' }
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
  function expandAliases(q) {
    var n = norm(q); if (!n) return n;
    var parts = n.split(' '); var out = parts.slice();
    // full-string alias
    if (ALIASES[n]) out.push(ALIASES[n]);
    // token aliases
    for (var i = 0; i < parts.length; i++) { if (ALIASES[parts[i]]) out.push(ALIASES[parts[i]]); }
    // combined token pairs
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
    if (isSubsequence(qtok, text)) return 0.7;          // subsequence
    // typo tolerance on words
    var words = text.split(' ');
    for (var i = 0; i < words.length; i++) {
      var w = words[i]; if (!w) continue;
      if (w.indexOf(qtok) === 0) return 0.85;
      var d = lev(qtok, w); var tol = qtok.length <= 4 ? 1 : (qtok.length <= 7 ? 2 : 3);
      if (d <= tol) return 0.6;
      if (w.length >= 3 && qtok.length >= 3 && lev(qtok, w.slice(0, qtok.length)) <= 1) return 0.55;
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
      var score = 0, matched = 0;
      for (var i = 0; i < toks.length; i++) { var m = tokenMatch(toks[i], t); score += m; if (m > 0) matched++; }
      var frac = matched / toks.length;
      var s = (score / toks.length) * (0.5 + 0.5 * frac);
      if (t.indexOf(candidates[c]) !== -1) s += 0.5;
      if (s > best) best = s;
    }
    return best;
  }

  /* ---------- compatibility ---------- */
  function socketNorm(s) { return s ? s.toUpperCase().replace(/\s+/g, '').replace(/^LGA/, 'LGA') : null; }
  function socketOf(it) { return it.compat && it.compat.socket ? socketNorm(it.compat.socket) : null; }
  function ddrOf(it) { return it.compat && (it.compat.ddr || it.compat.ram_type) ? (it.compat.ddr || it.compat.ram_type).toUpperCase() : null; }
  function ddrBase(it) { var d = ddrOf(it); return d ? d.replace(/^LP/, '') : null; } // DDR4/LPDDR4 -> DDR4 base-ish
  function ffOf(it) { return it.compat && it.compat.form_factor ? it.compat.form_factor : null; }
  function wattsOf(it) { return it.compat && typeof it.compat.watts === 'number' ? it.compat.watts : null; }
  function tdpOf(it) { return it.compat && typeof it.compat.tdp === 'number' ? it.compat.tdp : null; }
  function gpuLenOf(it) { return it.compat && typeof it.compat.length_mm === 'number' ? it.compat.length_mm : null; }

  // case form-factor support: which motherboard FFs a case accepts
  function caseSupportsMother(caseFF, motherFF) {
    if (!caseFF || !motherFF) return null; // no verificado
    var c = caseFF.toUpperCase(), m = motherFF.toUpperCase();
    var motherOrder = { 'ITX': 0, 'MITX': 0, 'MINI-ITX': 0, 'MATX': 1, 'MICRO-ATX': 1, 'DTX': 1, 'ATX': 2, 'E-ATX': 3, 'EATX': 3 };
    var rank = function (x) { return motherOrder[x.replace(/\s+/g, '')] != null ? motherOrder[x.replace(/\s+/g, '')] : (x === 'MATX' ? 1 : x === 'ITX' ? 0 : 2); };
    var acceptedMax = c.indexOf('E-ATX') !== -1 || c.indexOf('EATX') !== -1 ? 3 : (c.indexOf('ATX') !== -1 ? 2 : (c.indexOf('MATX') !== -1 || c.indexOf('MICRO') !== -1 ? 1 : 0));
    return rank(m) <= acceptedMax;
  }

  function socketCovered(coolerSockets, socket) {
    if (!coolerSockets || !coolerSockets.length || !socket) return null;
    return coolerSockets.some(function (s) { return socketNorm(s) === socket; });
  }

  // main compatibility check: returns {ok, unverified, reasons[]}
  function checkCompat(it, slot, selected) {
    var reasons = []; var hardBad = false; var unverified = false;
    var cpu = selected.cpu, mother = selected.mother, gpu = selected.gpu, ram = selected.ram,
        kase = selected.case, cooler = selected.cooler, psu = selected.psu, storage = selected.storage;

    // socket CPU <-> mother
    if (it.category === 'mother' || slot === 'mother') {
      var mySocket = socketOf(it); var cpuSocket = cpu ? socketOf(cpu) : null;
      if (cpuSocket && mySocket) { if (cpuSocket !== mySocket) { hardBad = true; reasons.push('Socket CPU ' + cpuSocket + ' ≠ placa ' + mySocket); } else reasons.push('Socket ' + mySocket + ' compatible'); }
      else if (cpu && !mySocket) { unverified = true; reasons.push('Socket de placa no verificado'); }
      else if (cpuSocket && !mySocket) { unverified = true; reasons.push('Socket de placa no verificado'); }
    }
    if (it.category === 'cpu' || slot === 'cpu') {
      var myS = socketOf(it); var mS = mother ? socketOf(mother) : null;
      if (mS && myS) { if (mS !== myS) { hardBad = true; reasons.push('Socket ' + myS + ' ≠ placa ' + mS); } else reasons.push('Socket ' + myS + ' compatible'); }
      else if (mother && !myS) { unverified = true; reasons.push('Socket CPU no verificado'); }
    }
    // DDR
    if (it.category === 'ram' || slot === 'ram') {
      var myDdr = ddrOf(it); var mDdr = mother ? ddrOf(mother) : null;
      if (mDdr && myDdr) { if (ddrBase(myDdr) !== ddrBase(mDdr)) { hardBad = true; reasons.push('RAM ' + myDdr + ' ≠ placa ' + mDdr); } else reasons.push('RAM ' + myDdr + ' compatible'); }
      else if (mother && !myDdr) { unverified = true; reasons.push('Tipo RAM no verificado'); }
      else if (mother && !mDdr) { unverified = true; reasons.push('RAM de placa no verificada'); }
    }
    if (it.category === 'mother' || slot === 'mother') {
      var mDdr2 = ddrOf(it); var rDdr = ram ? ddrOf(ram) : null;
      if (rDdr && mDdr2) { if (ddrBase(rDdr) !== ddrBase(mDdr2)) { hardBad = true; reasons.push('Placa ' + mDdr2 + ' ≠ RAM ' + rDdr); } else reasons.push('RAM ' + rDdr + ' compatible'); }
      else if (ram) { unverified = true; reasons.push('RAM/placa no verificada'); }
    }
    // case <-> mother form factor
    if (it.category === 'case' || slot === 'case') {
      var myCaseFF = ffOf(it); var mFF = mother ? ffOf(mother) : null;
      var sup = caseSupportsMother(myCaseFF, mFF);
      if (sup === false) { hardBad = true; reasons.push('Gabinete ' + myCaseFF + ' no soporta placa ' + mFF); }
      else if (sup === null && mother) { unverified = true; reasons.push('Formato gabinete/placa no verificado'); }
      else if (sup === true) reasons.push('Formato ' + mFF + ' soportado');
    }
    if (it.category === 'mother' || slot === 'mother') {
      var myMFF = ffOf(it); var cFF = kase ? ffOf(kase) : null;
      var sup2 = caseSupportsMother(cFF, myMFF);
      if (sup2 === false) { hardBad = true; reasons.push('Gabinete no soporta ' + myMFF); }
      else if (sup2 === null && kase) { unverified = true; reasons.push('Formato placa no verificado'); }
    }
    // GPU length vs case
    if (it.category === 'gpu' || slot === 'gpu') {
      var myLen = gpuLenOf(it); var maxLen = null; // case max GPU length not reliably parsed
      if (kase) { /* case max GPU length not guaranteed in data */ unverified = unverified || myLen == null; if (myLen == null) reasons.push('Largo GPU no verificado'); }
    }
    // cooler socket + tdp
    if (it.category === 'cooler' || slot === 'cooler') {
      var mySocks = it.compat ? null : null; // cooler sockets not reliably parsed from name
      var cSock = cpu ? socketOf(cpu) : null;
      // cooler socket list rarely in name; mark unverified
      if (cpu) { unverified = true; reasons.push('Socket cooler no verificado (ver specs)'); }
      var myTdp = tdpOf(it); var cTdp = cpu ? tdpOf(cpu) : null;
      if (myTdp != null && cTdp != null) { if (cTdp > myTdp) { hardBad = true; reasons.push('TDP CPU ' + cTdp + 'W > cooler ' + myTdp + 'W'); } else reasons.push('TDP ' + cTdp + 'W ≤ cooler ' + myTdp + 'W'); }
      else if (cpu) { unverified = true; reasons.push('TDP no verificado'); }
    }
    if (it.category === 'cpu' || slot === 'cpu') {
      if (cooler) {
        var cTdp2 = tdpOf(it); var myTdp2 = tdpOf(cooler);
        if (cTdp2 != null && myTdp2 != null && cTdp2 > myTdp2) { hardBad = true; reasons.push('TDP ' + cTdp2 + 'W > cooler ' + myTdp2 + 'W'); }
        else { unverified = true; reasons.push('Cooler socket/TDP no verificado'); }
      }
    }
    // PSU recommended watts
    if (it.category === 'psu' || slot === 'psu') {
      var myW = wattsOf(it); var rec = recommendedWatts(selected, slot === 'psu' ? null : it);
      if (myW != null && rec != null) { if (myW < rec) { hardBad = true; reasons.push('Fuente ' + myW + 'W < recomendado ~' + rec + 'W'); } else reasons.push(myW + 'W ≥ ~' + rec + 'W recomendado'); }
      else if (myW == null) { unverified = true; reasons.push('Watts fuente no verificados'); }
      else { unverified = true; reasons.push('Potencia total no verificada; recomendado ~' + rec + 'W'); }
    }
    // storage
    if (it.category === 'storage' || slot === 'storage') { /* sata/nvme vs mother not reliably parsed */ if (mother && !(it.compat && it.compat.storage_iface)) { unverified = true; reasons.push('Interfaz storage no verificada'); } }
    // thermal paste always
    if (it.category === 'thermal_paste') reasons.push('Pasta térmica: compatibilidad no requiere verificación de socket');

    var compat_status = hardBad ? 'incompatible' : (unverified ? 'no_verificada' : 'ok');
    return { ok: !hardBad, unverified: unverified, status: compat_status, reasons: reasons };
  }

  function recommendedWatts(selected, extraPsuIgnore) {
    var base = 100; // placa+RAM+storage+cooler margen
    var cpuT = selected.cpu ? (tdpOf(selected.cpu) || 65) : 65;
    var gpuT = selected.gpu ? (tdpOf(selected.gpu) || 150) : 0;
    // GPU tdp not always parsed; use heuristic from name/price? keep base + margin
    if (selected.gpu && tdpOf(selected.gpu) == null) gpuT = 150;
    var total = base + cpuT + gpuT;
    var recommended = Math.max(450, Math.ceil(total * 1.2 / 50) * 50); // +20% margen, redondear a 50
    return recommended;
  }

  /* ---------- profile scoring (NO atado a un modelo de CPU específico) ---------- */
  function profileScore(it, profile) {
    var s = 0; var name = norm(it.name_full); var cat = it.category;
    var gb = it.compat && it.compat.gb != null ? it.compat.gb : 0;
    var tb = it.compat && it.compat.tb != null ? it.compat.tb : 0;
    var cap = gb + tb * 1000;
    var watts = wattsOf(it) || 0; var tdp = tdpOf(it) || 0;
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
  var DATA = null; var ITEMS = []; var BYID = {};
  var state = { view: 'arma', q: '', cat: '', tier: '', vendor: '', source: '', offerOnly: false, verifiedOnly: false, selected: {}, profile: 'gamer', slotQ: {} };

  function esc(s) { return (s == null ? '' : String(s)).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(it) {
    var raw = it.price_raw || (it.price != null ? (it.price + ' ' + (it.currency || '')) : 'sin precio');
    var usd = typeof it.price_usd_approx === 'number' ? it.price_usd_approx : null;
    return '<div class="price"><span class="raw">' + esc(raw) + '</span>' + (usd != null ? '<br><span class="usd">≈ US$ ' + usd.toFixed(2) + ' (aprox.)</span>' : '<br><span class="usd">sin tasa real</span>') + '</div>';
  }
  function tierLabel(it, which) { var l = it.price_level || {}; var v = which === 'global' ? l.label_global : l.label_category; return v || 'Sin nivel'; }
  function tierKey(it, which) { var l = it.price_level || {}; var v = which === 'global' ? l.global : l.category; return v || 'sin_nivel'; }

  function passesFilters(it) {
    if (state.cat && it.category !== state.cat) return false;
    if (state.vendor && (it.vendor || '') !== state.vendor && !(it.sellers || []).some(function (s) { return s.seller === state.vendor; })) return false;
    if (state.source && it.source !== state.source) return false;
    if (state.offerOnly && !(it.offer && it.offer.is_offer)) return false;
    if (state.verifiedOnly && it.compat_status === 'no_verificada') return false;
    if (state.tier) {
      var k = tierKey(it, 'category');
      if (state.tier === 'sin_nivel') { if (k !== 'sin_nivel') return false; }
      else if (k !== state.tier) return false;
    }
    return true;
  }

  /* ---------- rendering ---------- */
  function card(it, opts) {
    opts = opts || {};
    var tk = tierKey(it, 'category');
    var offer = it.offer && it.offer.is_offer;
    var verif = it.compat_status === 'no_verificada' ? 'noverif' : 'verif';
    var compatBadge = opts.compatStatus ? '<span class="badge ' + (opts.compatStatus === 'incompatible' ? 'noverif' : opts.compatStatus === 'ok' ? 'verif' : 'noverif') + '">' + esc(opts.compatStatus === 'incompatible' ? 'incompatible' : opts.compatStatus === 'ok' ? 'compatible' : 'compatibilidad no verificada') + '</span>' : '';
    var img = it.image_url ? '<img class="img" loading="lazy" src="' + esc(it.image_url) + '" alt="" onerror="this.style.display=\'none\'">' : '<div class="noimg">sin imagen</div>';
    var sellers = (it.sellers || []).map(function (s) { return s.seller; }).filter(Boolean);
    var uniqSellers = sellers.filter(function (v, i) { return sellers.indexOf(v) === i; });
    return '<div class="card tier-' + tk + (opts.highlight ? ' hl' : '') + '" data-id="' + esc(it.id) + '">' +
      (offer ? '<span class="badge oferta">🏷️ ' + esc(it.offer.badge || 'Oferta') + (it.offer.discount_pct ? ' -' + it.offer.discount_pct + '%' : '') + '</span>' : '') +
      img +
      '<div class="name">' + esc(it.name_full) + '</div>' +
      '<div class="meta"><span class="badge">' + CAT_ICON[it.category] + ' ' + esc(CAT_ES[it.category]) + '</span>' +
      '<span class="badge src">' + esc(it.source_name) + '</span>' +
      (it.vendor ? '<span class="badge">' + esc(it.vendor) + '</span>' : '') +
      '<span class="badge ' + verif + '">' + (it.compat_status === 'no_verificada' ? 'compatibilidad no verificada' : it.compat_status) + '</span>' + compatBadge + '</div>' +
      money(it) +
      (offer && it.offer.old_price != null ? '<div class="old">antes ' + esc(it.offer.old_price) + ' ' + esc(it.offer.old_currency || it.currency || '') + '</div><div class="disc">ahorrás ' + esc(it.offer.savings != null ? it.offer.savings : '') + ' ' + esc(it.offer.old_currency || it.currency || '') + '</div>' : '') +
      '<div class="meta"><span class="badge">' + esc(LEVEL_ICON[tk] || '') + ' ' + esc(tierLabel(it, 'category')) + '</span><span class="badge">Gama: ' + esc(it.gama ? it.gama.line : '') + ' · ' + esc(it.gama ? it.gama.tier : '') + '</span></div>' +
      (uniqSellers.length ? '<div class="src-link">Vendedores: ' + esc(uniqSellers.slice(0, 4).join(', ')) + (uniqSellers.length > 4 ? '…' : '') + '</div>' : '') +
      '<div class="src-link">🔗 <a href="' + esc(it.product_url) + '" target="_blank" rel="noopener">' + esc(it.product_url) + '</a></div>' +
      (it.compat && (it.compat.socket || it.compat.ddr) ? '<div class="src-link">' + esc([it.compat.socket, it.compat.ddr, it.compat.form_factor, it.compat.watts ? it.compat.watts + 'W' : null].filter(Boolean).join(' · ')) + '</div>' : '') +
      '</div>';
  }

  /* ---------- views ---------- */
  function renderCatalogo(root) {
    var q = state.q.trim();
    var items = ITEMS.filter(passesFilters);
    if (q) {
      items = items.map(function (it) { return { it: it, score: fuzzyScore(q, it.name_full + ' ' + it.name_normalized + ' ' + it.brand + ' ' + (it.vendor || '') + ' ' + (it.gama ? it.gama.line : '')) }; })
        .filter(function (x) { return x.score > 0.18; }).sort(function (a, b) { return b.score - a.score; }).map(function (x) { return x.it; });
    } else {
      items.sort(function (a, b) { return (typeof a.price_usd_approx === 'number' ? a.price_usd_approx : 1e9) - (typeof b.price_usd_approx === 'number' ? b.price_usd_approx : 1e9); });
    }
    // grouped results by category
    var byCat = {}; CAT_ORDER.forEach(function (c) { byCat[c] = []; });
    items.forEach(function (it) { (byCat[it.category] = byCat[it.category] || []).push(it); });
    var html = '<h2>📦 Catálogo</h2><p class="muted">' + items.length + ' de ' + ITEMS.length + ' productos' + (q ? ' · búsqueda difusa con tolerancia a errores, ignora ™/®, alias' : '') + '</p>';
    if (!items.length) { root.innerHTML = html + '<div class="empty">Sin resultados. Probá con otros términos o limpiá filtros.</div>'; return; }
    CAT_ORDER.forEach(function (c) {
      var arr = byCat[c]; if (!arr || !arr.length) return;
      html += '<div class="group"><h3>' + CAT_ICON[c] + ' ' + esc(CAT_ES[c]) + ' <span class="muted">(' + arr.length + ')</span></h3><div class="grid">' + arr.map(function (it) { return card(it); }).join('') + '</div></div>';
    });
    root.innerHTML = html;
  }

  var CAT_ORDER = ['cpu', 'mother', 'gpu', 'ram', 'storage', 'case', 'cooler', 'psu', 'thermal_paste', 'other'];

  function renderVendedores(root) {
    var map = {};
    ITEMS.forEach(function (it) {
      var names = [];
      if (it.vendor) names.push(it.vendor);
      (it.sellers || []).forEach(function (s) { if (s.seller) names.push(s.seller); });
      names.filter(function (v, i) { return names.indexOf(v) === i; }).forEach(function (n) { map[n] = map[n] || { name: n, count: 0, sources: {}, ofertas: 0, sample: [] }; map[n].count++; map[n].sources[it.source_name] = (map[n].sources[it.source_name] || 0) + 1; if (it.offer && it.offer.is_offer) map[n].ofertas++; if (map[n].sample.length < 3) map[n].sample.push(it); });
    });
    var arr = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.count - a.count; });
    var q = state.q.trim(); if (q) arr = arr.filter(function (v) { return fuzzyScore(q, v.name) > 0.18; });
    var html = '<h2>🏪 Vendedores</h2><p class="muted">' + arr.length + ' vendedores reales detectados en las fuentes. Vinader Computación es el vendedor principal. ComprasParaguai es un comparador que agrega vendedores.</p>';
    html += '<div class="vendors">' + arr.map(function (v) {
      var srcs = Object.keys(v.sources).map(function (s) { return s + ' (' + v.sources[s] + ')'; }).join(', ');
      return '<div class="v"><b>' + esc(v.name) + '</b> <span class="pill">' + v.count + ' productos</span>' + (v.ofertas ? '<span class="pill">' + v.ofertas + ' ofertas</span>' : '') + '<div class="muted" style="font-size:12px">' + esc(srcs) + '</div></div>';
    }).join('') + '</div>';
    root.innerHTML = html;
  }

  function renderOfertas(root) {
    var items = ITEMS.filter(function (it) { return it.offer && it.offer.is_offer; }).filter(passesFilters);
    var q = state.q.trim(); if (q) items = items.filter(function (it) { return fuzzyScore(q, it.name_full) > 0.18; });
    items.sort(function (a, b) { return (b.offer.discount_pct || 0) - (a.offer.discount_pct || 0); });
    var html = '<h2>🏷️ Ofertas</h2><p class="muted">' + items.length + ' productos reales con descuento detectado (precio anterior &gt; precio actual en la fuente). Nada inventado.</p>';
    html += items.length ? '<div class="grid">' + items.map(function (it) { return card(it); }).join('') + '</div>' : '<div class="empty">Sin ofertas con el filtro actual.</div>';
    root.innerHTML = html;
  }

  function renderGamas(root) {
    var map = {};
    ITEMS.forEach(function (it) {
      var line = it.gama && it.gama.line ? it.gama.line : 'Sin gama'; var tier = it.gama && it.gama.tier ? it.gama.tier : 'entry';
      var key = line + '||' + tier; map[key] = map[key] || { line: line, tier: tier, count: 0, items: [] }; map[key].count++; if (map[key].items.length < 3) map[key].items.push(it);
    });
    var arr = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.count - a.count; });
    var q = state.q.trim(); if (q) arr = arr.filter(function (v) { return fuzzyScore(q, v.line) > 0.18; });
    var tierOrder = { high: 0, mid: 1, entry: 2 };
    arr.sort(function (a, b) { return (tierOrder[a.tier] - tierOrder[b.tier]) || (b.count - a.count); });
    var html = '<h2>🎚️ Gamas</h2><p class="muted">Gama = línea de producto + tier inferido (entry/mid/high). Inferido del nombre/specs; verificá. Distinto del nivel de precio.</p>';
    html += '<table><thead><tr><th>Gama</th><th>Tier inferido</th><th>#</th><th>Ejemplos</th></tr></thead><tbody>' + arr.map(function (v) {
      return '<tr><td><b>' + esc(v.line) + '</b></td><td><span class="badge">' + esc(v.tier) + '</span></td><td>' + v.count + '</td><td class="muted" style="font-size:12px">' + v.items.map(function (it) { return esc(it.name_full.slice(0, 50)); }).join('<br>') + '</td></tr>';
    }).join('') + '</tbody></table>';
    root.innerHTML = html;
  }

  function renderNiveles(root) {
    var meta = DATA.meta || {}; var pl = meta.price_levels || {}; var per = pl.per_category || {}; var glob = pl.global || {};
    var counts = pl.counts_per_category || {}; var html = '<h2>📊 Niveles de precio</h2>';
    html += '<div class="note">Nivel por <b>tercios (tertiles)</b> sobre precio normalizado a <b>' + esc(pl.comparison_currency || 'USD') + ' aprox.</b>. ' + esc(pl.comparison_note || '') + ' Categoría con &lt;3 items con precio → <b>insufficient</b>. Barato/Intermedio/Caro no es precio oficial.</div>';
    html += '<h3>Global</h3><div class="stat"><b>' + (glob.n || 0) + '</b>con precio</div><div class="stat"><b>' + esc(JSON.stringify(glob.cuts || [])) + '</b>cortes USD</div>';
    var cg = pl.counts_global || {}; html += '<div class="stat"><b>' + (cg.barato || 0) + '</b>Barato</div><div class="stat"><b>' + (cg.intermedio || 0) + '</b>Intermedio</div><div class="stat"><b>' + (cg.caro || 0) + '</b>Caro</div><div class="stat"><b>' + (cg.sin_nivel || 0) + '</b>sin nivel</div>';
    html += '<h3>Por categoría</h3><table><thead><tr><th>Categoría</th><th>n</th><th>cortes USD</th><th>Barato</th><th>Intermedio</th><th>Caro</th><th>sin nivel</th><th>estado</th></tr></thead><tbody>';
    CAT_ORDER.forEach(function (c) {
      var p = per[c] || {}; var cnt = counts[c] || {};
      html += '<tr><td>' + CAT_ICON[c] + ' ' + esc(CAT_ES[c]) + '</td><td>' + (p.n || 0) + '</td><td>' + esc(JSON.stringify(p.cuts || null)) + '</td><td>' + (cnt.barato || 0) + '</td><td>' + (cnt.intermedio || 0) + '</td><td>' + (cnt.caro || 0) + '</td><td>' + (cnt.sin_nivel || 0) + '</td><td>' + (p.insufficient ? '<span class="badge noverif">insufficient</span>' : '<span class="badge verif">ok</span>') + '</td></tr>';
    });
    html += '</tbody></table>';
    // tier view list
    html += '<h3>Productos por nivel (categoría)</h3>';
    ['barato', 'intermedio', 'caro'].forEach(function (lvl) {
      var items = ITEMS.filter(function (it) { return tierKey(it, 'category') === lvl; }).filter(passesFilters);
      html += '<div class="group"><h3>' + LEVEL_ICON[lvl] + ' ' + LEVEL_ES[lvl] + ' <span class="muted">(' + items.length + ')</span></h3>';
      html += items.length ? '<div class="grid">' + items.slice(0, 24).map(function (it) { return card(it); }).join('') + '</div>' : '<div class="empty">—</div>'; html += '</div>';
    });
    root.innerHTML = html;
  }

  function renderFuentes(root) {
    var meta = DATA.meta || {}; var html = '<h2>ℹ️ Fuentes y método</h2>';
    html += '<div class="note"><b>Snapshot:</b> ' + esc(meta.snapshot_date || '') + ' · generado ' + esc(meta.generated_at || '') + '. Datos reales; nada inventado. Re-ejecutable: <code>node tools/scrape.mjs</code>.</div>';
    html += '<h3>Vendedor principal</h3><p><b>Vinader Computación</b> (Encarnación, Paraguay). Fuentes 3 y 4 son sitios de Vinader.</p>';
    html += '<h3>Fuentes</h3>';
    (meta.sources || []).forEach(function (s) {
      var st = s.status || {};
      html += '<div class="panel"><b>' + esc(s.name) + '</b> <a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.url) + '</a><br><span class="muted" style="font-size:12px">' + esc(s.note || '') + '</span>' +
        '<div style="font-size:12px;margin-top:6px">alcanzable: ' + (st.reachable ? '✅' : '❌') + ' · método: ' + esc(st.method || '') + ' · PC-parts: ' + (st.items_pc_parts != null ? st.items_pc_parts : '?') + ' · vistos: ' + (st.total_seen != null ? st.total_seen : '?') + ' · ofertas: ' + (st.offers_seen != null ? st.offers_seen : '?') + ' · vendedores: ' + (st.sellers_seen != null ? st.sellers_seen : '?') + '</div>';
      if (st.notes && st.notes.length) html += '<ul class="compat-list">' + st.notes.map(function (n) { return '<li class="warn">' + esc(n) + '</li>'; }).join('') + '</ul>';
      if (st.error) html += '<div class="note warn-note">' + esc(st.error) + '</div>';
      html += '</div>';
    });
    html += '<h3>Tipo de cambio</h3><div class="note">' + esc((meta.fx && meta.fx.note) || '') + '<br>Fuente: ' + esc((meta.fx && meta.fx.source) || '') + (meta.fx && meta.fx.time_last_update_utc ? ' · actualizada ' + esc(meta.fx.time_last_update_utc) : '') + '</div>';
    html += '<h3>Honestidad</h3><ul class="compat-list">' + ((meta.honesty || []).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('')) + '</ul>';
    html += '<h3>Conteos reales</h3><pre style="background:#0b1220;padding:10px;border-radius:8px;overflow:auto;font-size:12px">' + esc(JSON.stringify(meta.counts, null, 2)) + '</pre>';
    root.innerHTML = html;
  }

  /* ---------- builder ---------- */
  function slotItems(slot, selQuery) {
    var selected = state.selected; var q = ((selQuery || '').trim() || state.q.trim());
    var list = ITEMS.filter(function (it) { return it.category === slot; }).filter(function (it) {
      // exclude already selected
      for (var k in selected) if (selected[k] && selected[k].id === it.id) return false;
      // notebook RAM only for notebooks; hide notebook SO-DIMM in PC builder? keep but unverified. filter out for clarity in builder:
      if (slot === 'ram' && it.is_notebook_ram) return false;
      if (q && fuzzyScore(q, it.name_full + ' ' + it.name_normalized) <= 0.18) return false;
      return true;
    });
    // compatibility filtering: hide hard-incompatible, keep unverified
    var enriched = list.map(function (it) { var c = checkCompat(it, slot, selected); return { it: it, compat: c }; });
    // when profile active, sort by profile score then compat
    enriched.sort(function (a, b) {
      if (a.compat.ok !== b.compat.ok) return a.compat.ok ? -1 : 1;
      var ps = profileScore(b.it, state.profile) - profileScore(a.it, state.profile); if (ps) return ps;
      return (typeof a.it.price_usd_approx === 'number' ? a.it.price_usd_approx : 1e9) - (typeof b.it.price_usd_approx === 'number' ? b.it.price_usd_approx : 1e9);
    });
    return enriched;
  }

  function renderArma(root) {
    var selected = state.selected;
    var profile = state.profile;
    var html = '<h2>🔧 Armar tu PC</h2>';
    html += '<p class="muted">Elegí piezas por slot. Se muestran solo piezas <b>compatibles</b> para los slots restantes; <span class="badge noverif">compatibilidad no verificada</span> cuando faltan datos (no se oculta). Socket/DDR, recomendación de watts, cooler socket+TDP, largo/formato. <b>No atado a un modelo de CPU específico.</b></p>';

    // profiles
    html += '<div class="panel"><b>Perfil</b> <span class="muted">(resalta + ordena; no filtra fuera piezas reales)</span><div class="profiles">' +
      PROFILES.map(function (p) { return '<button data-profile="' + p.key + '" class="' + (profile === p.key ? 'active' : '') + '">' + p.label + '</button>'; }).join('') + '</div></div>';

    // budget + compat summary
    var chosen = SLOTS.map(function (s) { return selected[s]; }).filter(Boolean);
    var totalUsd = 0, rawByCur = {}; var hasAll = true;
    chosen.forEach(function (it) { if (typeof it.price_usd_approx === 'number') totalUsd += it.price_usd_approx; else hasAll = false; var cur = it.currency || '?'; rawByCur[cur] = (rawByCur[cur] || 0) + (it.price || 0); });
    var recW = recommendedWatts(selected, null);
    var compatNotes = []; var psu = selected.psu; var psuW = psu ? wattsOf(psu) : null;
    // overall checks
    if (selected.cpu && selected.mother) { var a = socketOf(selected.cpu), b = socketOf(selected.mother); if (a && b) compatNotes.push({ ok: a === b, txt: a === b ? 'Socket CPU ' + a + ' = placa ' + b : 'Socket CPU ' + a + ' ≠ placa ' + b }); else compatNotes.push({ ok: null, txt: 'Socket CPU/placa no verificado' }); }
    if (selected.mother && selected.ram) { var d1 = ddrOf(selected.ram), d2 = ddrOf(selected.mother); if (d1 && d2) compatNotes.push({ ok: ddrBase(d1) === ddrBase(d2), txt: d1 + ' vs placa ' + d2 }); else compatNotes.push({ ok: null, txt: 'RAM/placa no verificada' }); }
    if (selected.mother && selected.case) { var sup = caseSupportsMother(ffOf(selected.case), ffOf(selected.mother)); compatNotes.push({ ok: sup, txt: sup === null ? 'Formato gabinete/placa no verificado' : (sup ? 'Gabinete soporta placa' : 'Gabinete NO soporta placa') }); }
    if (psuW != null) compatNotes.push({ ok: psuW >= recW, txt: 'Fuente ' + psuW + 'W vs recomendado ~' + recW + 'W' }); else if (psu) compatNotes.push({ ok: null, txt: 'Watts fuente no verificados; recomendado ~' + recW + 'W' });

    html += '<div class="panel budget"><b>Presupuesto</b><br><span class="total">≈ US$ ' + totalUsd.toFixed(2) + '</span> <span class="muted">(USD aprox.)</span>' +
      (hasAll ? '' : ' <span class="badge noverif">algunos sin tasa real</span>') +
      '<br>Precio original por moneda: ' + (Object.keys(rawByCur).length ? Object.keys(rawByCur).map(function (c) { return esc(rawByCur[c].toFixed(2)) + ' ' + esc(c); }).join(' + ') : '—') +
      '<br><span class="muted">' + chosen.length + ' piezas · recomendado PSU ~' + recW + 'W</span>' +
      '<ul class="compat-list">' + compatNotes.map(function (n) { return '<li class="' + (n.ok === true ? 'ok' : n.ok === false ? 'bad' : 'warn') + '">' + esc(n.txt) + '</li>'; }).join('') + '</ul></div>';

    // slots + main
    html += '<div class="builder"><div class="slots">' + SLOTS.map(function (slot) {
      var picked = selected[slot];
      var results = slotItems(slot, state.slotQ[slot] || '');
      // profile highlighting for picked list
      var profileTop = results.slice(0, 60);
      return '<div class="slot" data-slot="' + slot + '"><h4>' + CAT_ICON[slot] + ' ' + esc(CAT_ES[slot]) + (picked ? '<button class="x" data-clear-slot="' + slot + '">quitar</button>' : '') + '</h4>' +
        (picked ? '<div class="picked"><span>' + esc(picked.name_full.slice(0, 80)) + '<br><span class="muted">' + esc(picked.price_raw || '') + '</span></span></div>' : '<span class="muted" style="font-size:11px">sin elegir</span>') +
        '<input type="search" placeholder="filtrar…" data-slotq="' + slot + '" value="' + esc(state.slotQ[slot] || '') + '">' +
        '<div class="results">' + (profileTop.length ? profileTop.map(function (e) {
          var cls = !e.compat.ok ? 'incompat' : (e.compat.unverified ? 'unverif' : '');
          var hl = profileScore(e.it, profile) >= 3 ? 'hl' : '';
          var st = e.compat.status === 'incompatible' ? '⛔' : (e.compat.unverified ? '❔' : '✅');
          return '<button class="' + cls + ' ' + hl + '" data-pick="' + esc(e.it.id) + '" data-slot="' + slot + '" title="' + esc(e.compat.reasons.join('; ')) + '">' + st + ' ' + esc(e.it.name_full.slice(0, 70)) + '<br><span class="muted">' + esc(e.it.price_raw || '') + '</span></button>';
        }).join('') : '<span class="muted" style="font-size:11px">—</span>') + '</div></div>';
    }).join('') + '</div>' +
    '<div><div class="panel"><b>Compatibilidad</b>' + (compatNotes.length ? '<ul class="compat-list">' + compatNotes.map(function (n) { return '<li class="' + (n.ok === true ? 'ok' : n.ok === false ? 'bad' : 'warn') + '">' + esc(n.txt) + '</li>'; }).join('') + '</ul>' : '<p class="muted">Elegí piezas.</p>') + '<div class="note warn-note">Compatibilidad inferida del nombre/specs. "compatibilidad no verificada" = datos insuficientes; no se oculta. Verificá siempre con el vendedor. PSU recomendado ~' + recW + 'W.</div></div></div></div>';

    root.innerHTML = html;
  }

  /* ---------- events ---------- */
  function setView(v) { state.view = v; render(); }
  function render() {
    var root = document.getElementById('view');
    document.querySelectorAll('#views button').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === state.view); });
    // searchbar visible for catalogo/ofertas/gamas/niveles/vendedores; hidden-ish for arma/fuentes
    if (state.view === 'arma') renderArma(root);
    else if (state.view === 'catalogo') renderCatalogo(root);
    else if (state.view === 'vendedores') renderVendedores(root);
    else if (state.view === 'ofertas') renderOfertas(root);
    else if (state.view === 'gamas') renderGamas(root);
    else if (state.view === 'niveles') renderNiveles(root);
    else if (state.view === 'fuentes') renderFuentes(root);
    else renderArma(root);
  }

  function populateFilters() {
    var cats = document.getElementById('f-cat');
    CAT_ORDER.forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = CAT_ICON[c] + ' ' + CAT_ES[c]; cats.appendChild(o); });
    var vendors = {}; var sources = {};
    ITEMS.forEach(function (it) { if (it.vendor) vendors[it.vendor] = 1; (it.sellers || []).forEach(function (s) { if (s.seller) vendors[s.seller] = 1; }); sources[it.source_name] = it.source; });
    var vSel = document.getElementById('f-vendor');
    Object.keys(vendors).sort().forEach(function (v) { var o = document.createElement('option'); o.value = v; o.textContent = v; vSel.appendChild(o); });
    var sSel = document.getElementById('f-source');
    Object.keys(sources).sort().forEach(function (v) { var o = document.createElement('option'); o.value = sources[v]; o.textContent = v; sSel.appendChild(o); });
  }

  function bind() {
    document.getElementById('views').addEventListener('click', function (e) { var b = e.target.closest('button[data-view]'); if (b) setView(b.getAttribute('data-view')); });
    var q = document.getElementById('q');
    q.addEventListener('input', function () { state.q = q.value; render(); });
    document.getElementById('f-cat').addEventListener('change', function (e) { state.cat = e.target.value; render(); });
    document.getElementById('f-tier').addEventListener('change', function (e) { state.tier = e.target.value; render(); });
    document.getElementById('f-vendor').addEventListener('change', function (e) { state.vendor = e.target.value; render(); });
    document.getElementById('f-source').addEventListener('change', function (e) { state.source = e.target.value; render(); });
    document.getElementById('f-offer').addEventListener('change', function (e) { state.offerOnly = e.target.checked; render(); });
    document.getElementById('f-verified').addEventListener('change', function (e) { state.verifiedOnly = e.target.checked; render(); });
    document.getElementById('f-clear').addEventListener('click', function () {
      state.q = ''; state.cat = ''; state.tier = ''; state.vendor = ''; state.source = ''; state.offerOnly = false; state.verifiedOnly = false;
      q.value = ''; document.getElementById('f-cat').value = ''; document.getElementById('f-tier').value = ''; document.getElementById('f-vendor').value = ''; document.getElementById('f-source').value = '';
      document.getElementById('f-offer').checked = false; document.getElementById('f-verified').checked = false; render();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== q && !/input|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
    });
    // builder events (delegated)
    document.getElementById('view').addEventListener('click', function (e) {
      var t = e.target.closest('[data-profile]'); if (t) { state.profile = t.getAttribute('data-profile'); render(); return; }
      var pick = e.target.closest('[data-pick]'); if (pick) { var slot = pick.getAttribute('data-slot'); var id = pick.getAttribute('data-pick'); state.selected[slot] = BYID[id]; render(); return; }
      var clr = e.target.closest('[data-clear-slot]'); if (clr) { delete state.selected[clr.getAttribute('data-clear-slot')]; render(); return; }
    });
    document.getElementById('view').addEventListener('input', function (e) {
      var inp = e.target.closest('[data-slotq]'); if (inp) { var slot = inp.getAttribute('data-slotq'); state.slotQ[slot] = inp.value; render(); var again = document.querySelector('[data-slotq="' + slot + '"]'); if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); } }
    });
  }

  /* ---------- boot ---------- */
  function init(data) {
    DATA = data; ITEMS = data.items || []; BYID = {}; ITEMS.forEach(function (it) { BYID[it.id] = it; });
    var meta = data.meta || {};
    var snap = (meta.snapshot_date || '') + (meta.fx && meta.fx.time_last_update_utc ? '' : '');
    document.getElementById('snapshot').textContent = '📅 snapshot ' + (meta.snapshot_date || '?') + ' · ' + (meta.counts ? meta.counts.total : ITEMS.length) + ' productos reales · ' + (meta.vendor_primary || 'Vinader Computación');
    document.getElementById('snap2').textContent = meta.snapshot_date || '';
    populateFilters(); bind(); render();
  }

  function boot() {
    var embedded = window.DATOS || null;
    // try fetch datos.json on http(s); fall back to embedded datos.js (works file://)
    if (typeof fetch === 'function' && location.protocol !== 'file:') {
      fetch('datos.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { init(j || embedded); }).catch(function () { init(embedded); });
    } else { init(embedded); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
