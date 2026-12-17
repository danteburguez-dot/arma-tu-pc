#!/usr/bin/env node
/* tools/import-vinader.mjs
 * Espeja el catálogo público de la tienda de Vinader Computación en datos.json/datos.js.
 * Fuentes: catalog.json, precios-cp.json y datos.js (CONFIG) de
 * https://vinader-computacion.onrender.com
 * Precio: el mismo que calcula la tienda:
 *   bruto = US$ × tasa comercial × margen (o precio propio)
 *   publicado = bruto sin IVA (CONFIG.quitarIVA)
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const SITE = process.env.VINADER_SITE || 'https://vinader-computacion.onrender.com';
const OUT = new URL('..', import.meta.url);
const SNAPSHOT = new Date().toISOString().slice(0, 10);

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Vinader-catalogo' } });
  if (!r.ok) throw new Error(`${url} HTTP ${r.status}`);
  return r.text();
}
function extractConfig(js) {
  const start = js.indexOf('const CONFIG = ');
  if (start < 0) return {};
  const i = js.indexOf('{', start);
  let depth = 0, end = -1;
  for (let j = i; j < js.length; j++) {
    if (js[j] === '{') depth++;
    else if (js[j] === '}') { depth--; if (!depth) { end = j; break; } }
  }
  try { return new Function('return (' + js.slice(i, end + 1) + ')')(); } catch { return {}; }
}
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const SUBCAT_MAP = {
  celular: 'phone', 'accesorios-celular': 'peripheral',
  notebook: 'notebook', 'piezas-notebook': 'notebook',
  monitor: 'monitor', impresora: 'printer',
  computadora: 'desktop', tablet: 'tablet', televisor: 'tv', ups: 'ups',
  router: 'network', 'adaptador-wireless': 'network', 'hub-switch': 'network', 'otros-red': 'network',
  mouse: 'peripheral', teclado: 'peripheral', cables: 'peripheral', 'cargador-toma': 'peripheral',
  'memoria-ram': 'ram', cooler: 'cooler', fuente: 'psu', disco: 'storage',
  pendrive: 'storage', 'tarjeta-memoria': 'storage',
  toner: 'printer', 'cartucho-tinta': 'printer',
  auriculares: 'audio', parlante: 'audio', amplificador: 'audio',
  'camara-digital': 'camera', filmadora: 'camera', dron: 'camera', lente: 'camera', flash: 'camera',
  juegos: 'console', 'control-videogame': 'console',
  intercomunicacion: 'peripheral'
};
const CAT_MAP = {
  celulares: 'phone', computadoras: 'desktop', impresoras: 'printer', monitores: 'monitor',
  notebooks: 'notebook', perifericos: 'peripheral', redes: 'network', tablets: 'tablet',
  televisores: 'tv', insumos: 'printer', ups: 'ups', componentes: 'other'
};
function inferCat(name, subcat) {
  const t = norm(name + ' ' + (subcat || ''));
  if (/pasta termica|thermal paste/.test(t)) return 'thermal_paste';
  if (/procesador|processador|\bcpu\b/.test(t)) return 'cpu';
  if (/placa madre|placa mae|motherboard/.test(t)) return 'mother';
  if (/placa de video|tarjeta de video|tarjeta grafica|geforce|radeon|\brtx\b|\bgtx\b|\brx\b/.test(t)) return 'gpu';
  if (/memoria ram|\bram\b|ddr[345]/.test(t)) return 'ram';
  if (/\bssd\b|\bhdd\b|disco|nvme/.test(t)) return 'storage';
  if (/gabinete|gabinet|chassis/.test(t)) return 'case';
  if (/cooler|refriger|ventilador/.test(t)) return 'cooler';
  if (/fuente|fonte|\bpsu\b/.test(t)) return 'psu';
  if (/monitor/.test(t)) return 'monitor';
  if (/notebook|portatil|laptop/.test(t)) return 'notebook';
  if (/impresora|printer/.test(t)) return 'printer';
  if (/teclado|mouse|mousepad|webcam|hub usb/.test(t)) return 'peripheral';
  if (/auricular|parlante|speaker|microfono/.test(t)) return 'audio';
  if (/router|wifi|switch/.test(t)) return 'network';
  if (/tablet/.test(t)) return 'tablet';
  if (/celular|smartphone/.test(t)) return 'phone';
  if (/\btv\b|televisor/.test(t)) return 'tv';
  if (/ups|nobreak/.test(t)) return 'ups';
  if (/camara|camera|filmadora|dron|lente/.test(t)) return 'camera';
  return 'other';
}
function categoryOf(p) {
  const c = p.subcat && SUBCAT_MAP[p.subcat] ? SUBCAT_MAP[p.subcat]
    : p.categoria && CAT_MAP[p.categoria] ? CAT_MAP[p.categoria]
    : inferCat(p.nombre, p.subcat);
  // Power banks y cargadores portátiles de la tienda venían en notebook.
  if (c === 'notebook' && /power\s*bank|carregador.*mah/i.test(p.nombre || '')) return 'peripheral';
  return c;
}
function keyboardLayout(name) {
  const t = norm(name);
  if (/\babnt2?\b|portugues|portuguese/.test(t)) return 'Portugués (ABNT)';
  if (/espanol|espanhol|spanish/.test(t)) return 'Español';
  if (/ingles|english/.test(t)) return 'Inglés (US)';
  return null;
}

// Igual que la tienda: usa la API de precios en vivo y, si no responde, el respaldo estático.
const [catalogText, preciosCachedText, datosText, preciosApiText, tasasApiText] = await Promise.all([
  fetchText(SITE + '/catalog.json'), fetchText(SITE + '/precios-cp.json'), fetchText(SITE + '/datos.js'),
  fetchText(SITE + '/api/precios').catch(() => null), fetchText(SITE + '/api/tasas').catch(() => null)
]);
const preciosText = preciosApiText || preciosCachedText;
// precios-urls.json no siempre está publicado: se usa la copia local si existe.
let urlsText = await fetchText(SITE + '/precios-urls.json').catch(() => null);
if (!urlsText) {
  const local = new URL('precios-urls.json', import.meta.url);
  urlsText = existsSync(local) ? readFileSync(local, 'utf8') : '[]';
}
const catalog = JSON.parse(catalogText);
const precios = JSON.parse(preciosText);
const CONFIG = extractConfig(datosText);
let tasasResp = null;
try { tasasResp = tasasApiText ? JSON.parse(tasasApiText) : null; } catch {}
const tasasApi = tasasResp && tasasResp.tasas;
const tasas = (tasasApi && tasasApi.comercial ? tasasApi : null) || CONFIG.tasas || { comercial: 6500, usd: 6270, brl: 1092 };
const ocultarSinCP = tasasResp ? !!tasasResp.ocultarSinCP : !!CONFIG.ocultarSinCP;
const margen = Number(CONFIG.margen) || 1.46;
const iva = CONFIG.iva == null ? 0.1 : Number(CONFIG.iva);
const quitarIVA = CONFIG.quitarIVA !== false;
const cpUrls = new Map();
for (const x of JSON.parse(urlsText)) if (x && x.id) cpUrls.set(String(x.id), x.url);

const items = [];
// Idioma publicado por la base de precios de la tienda (en portugués).
function layoutFromSource(txt) {
  if (!txt) return null;
  const t = norm(txt), num = /numeric|num[ée]rico/.test(t) ? ' (numérico)' : '';
  if (/espanhol|espanol|spanish/.test(t)) return 'Español' + num;
  if (/abnt|portugues|portuguese/.test(t)) return 'Portugués (ABNT)' + num;
  if (/ingles|inglês|english/.test(t)) return 'Inglés (US)' + num;
  return null;
}
for (const p of catalog) {
  const prRaw = precios.precios ? precios.precios[String(p.id)] : null;
  // Misma regla que la tienda: no se usa un precio no fresco o anterior a la verificación del producto.
  let pr = null;
  if (prRaw) {
    const fechaPrecio = Date.parse(prRaw.verificado || precios.actualizado || 0);
    const okFresh = !(p.ofertasVerificadas && (prRaw.fresco === false || !(fechaPrecio >= Date.parse(p.ofertasVerificadas))));
    if (okFresh) pr = prRaw;
  }
  const usd = pr && Number(pr.usd) > 0 ? Number(pr.usd) : 0;
  if (ocultarSinCP && !usd) continue;
  const bruto = (usd > 0 ? Math.round(usd * tasas.comercial * margen) : 0) || Number(p.precio) || 0;
  const precio = quitarIVA ? Math.round(bruto / (1 + iva)) : bruto;
  const cat = categoryOf(p);
  const fotos = Array.isArray(p.fotos) ? p.fotos : [];
  const image = fotos[0] ? (fotos[0].med || fotos[0].big) : null;
  const url = `${SITE}/#/producto/${encodeURIComponent(p.id)}`;
  const offers = pr && Number(pr.ofertas) > 0 ? Number(pr.ofertas) : null;
  const offerUrl = cpUrls.get(String(p.id)) || null;
  items.push({
    id: 'vinader-' + p.id,
    name_full: String(p.nombre || '').replace(/\s+/g, ' ').trim(),
    category: cat,
    brand: p.marca || null,
    gama: { line: p.marca || 'Vinader', tier: 'entry' },
    vendor: 'Vinader Computación', sellers: ['Vinader Computación'], best_offer: null,
    source: 'vinader_www', source_name: 'Vinader Computación (tienda)',
    product_url: url, image_url: image,
    price_raw: null, price: precio, currency: 'PYG', price_usd_approx: tasas.usd ? Math.round(precio / tasas.usd * 100) / 100 : null,
    price_final: true,
    offer: null, compat: {}, compat_status: 'no_verificada', is_notebook_ram: /notebook|sodimm/i.test(p.nombre + ' ' + p.subcat),
    specs: p.specs && Object.keys(p.specs).length ? p.specs : undefined,
    offers_count: offers, offers_url: offerUrl || undefined,
    keyboard_layout: layoutFromSource(prRaw && prRaw.teclado) ||
      (p.subcat === 'notebook' || /teclado|keyboard/.test(norm(p.nombre)) ? keyboardLayout(p.nombre + ' ' + JSON.stringify(p.specs || {})) : undefined)
  });
}

// Niveles de precio por tercios (por categoría y global).
function cuts(values) {
  const v = values.filter(n => n > 0).sort((a, b) => a - b);
  if (v.length < 3) return null;
  return [v[Math.floor(v.length / 3)], v[Math.floor(2 * v.length / 3)]];
}
const perCategory = {};
for (const it of items) (perCategory[it.category] = perCategory[it.category] || []).push(it);
const per_category_levels = {};
for (const [c, arr] of Object.entries(perCategory)) {
  const k = cuts(arr.map(i => i.price));
  per_category_levels[c] = k ? { cuts: k, n: arr.length } : { cuts: null, n: arr.length, insufficient: true };
  for (const it of arr) it.price_level = { c: k ? (it.price <= k[0] ? 'barato' : it.price <= k[1] ? 'intermedio' : 'caro') : 'sin_nivel', g: 'sin_nivel' };
}
const gk = cuts(items.map(i => i.price));
for (const it of items) if (gk) it.price_level.g = it.price <= gk[0] ? 'barato' : it.price <= gk[1] ? 'intermedio' : 'caro';

const counts = { per_category: {}, per_source: {}, per_vendor: {} };
for (const it of items) {
  counts.per_category[it.category] = (counts.per_category[it.category] || 0) + 1;
  counts.per_source[it.source] = (counts.per_source[it.source] || 0) + 1;
  counts.per_vendor[it.vendor] = (counts.per_vendor[it.vendor] || 0) + 1;
}
const dataset = {
  meta: {
    app: 'CatalogoVinader', title_es: 'Catálogo · Vinader Computación', vendor_primary: 'Vinader Computación',
    snapshot_date: SNAPSHOT, generated_at: new Date().toISOString(), language: 'es', currency_comparison: 'PYG',
    fx: { source: 'Tienda Vinader (tasas comerciales)', available: true, rates: { USD: 1, PYG: tasas.comercial, BRL: tasas.comercial / tasas.brl } },
    sources: [{ key: 'vinader_www', name: 'Vinader Computación (tienda)', url: SITE, vendor_hint: 'Vinader Computación',
      status: { reachable: true, items_pc_parts: items.length, total_seen: catalog.length, offers_seen: items.filter(i => i.offers_count).length,
        notes: [`Espejo de la tienda oficial · precio sin IVA · tasas ${tasas.comercial}/${tasas.usd}/${tasas.brl} · margen ${margen}`] } }],
    categories: [...new Set(items.map(i => i.category))].map(c => ({ key: c, label_es: c })),
    counts: { total: items.length, with_price: items.filter(i => i.price > 0).length, offers: 0, ...counts },
    price_levels: { comparison_currency: 'PYG', method: 'tertiles', per_category: per_category_levels, global: { cuts: gk } },
    honesty: [
      'Productos, nombres, fotos y especificaciones de la tienda oficial de Vinader Computación.',
      'El precio publicado es el de la tienda: referencia de ComprasParaguai × tasa comercial × margen, sin IVA.',
      'Los productos sin precio de ComprasParaguai usan su último precio propio.'
    ],
    notes: [`Importado de ${SITE} · ${items.length} de ${catalog.length} productos · ocultarSinCP=${!!CONFIG.ocultarSinCP}`]
  },
  items
};
writeFileSync(new URL('datos.json', OUT), JSON.stringify(dataset));
writeFileSync(new URL('datos.js', OUT), `/* Generado por tools/import-vinader.mjs — ${SNAPSHOT}. NO editar a mano. */\nwindow.DATOS = ${JSON.stringify(dataset)};\n`);
console.log(JSON.stringify({ total: items.length, catalogo: catalog.length, categorias: counts.per_category, con_ofertas: items.filter(i => i.offers_count).length, con_specs: items.filter(i => i.specs).length, con_url_cp: items.filter(i => i.offers_url).length, quitarIVA, margen, tasas }, null, 2));
