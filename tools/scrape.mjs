#!/usr/bin/env node
/* ============================================================================
 * tools/scrape.mjs — ArmaTuPC · scraper RE-EJECUTABLE (sin dependencias)
 * ----------------------------------------------------------------------------
 * Fuentes REALES únicamente (no se inventan productos, precios, nombres,
 * vendedores, ofertas ni URLs). Si una fuente no se puede alcanzar/renderizar,
 * se reporta honestamente y se usa solo lo que sí se pudo obtener.
 *
 *   Fuente 1: https://www.comprasparaguai.com.br/            (comparador)
 *   Fuente 2: https://nissei.com/py/  (Componentes de PC, Magento GraphQL)
 *   Fuente 3: https://vinadercomputacion.com/  (Vinader; SPA + /productos.json)
 *   Fuente 4: https://vinader-computacion.onrender.com/#/ (Vinader SPA datos.js)
 *
 * Vendedor principal: Vinader Computación.
 *
 * Salida:
 *   datos.json          (dataset normalizado + meta + precios por nivel)
 *   datos.js            (fallback `window.DATOS`, funciona en file://)
 *   tools/raw/*         (snapshot crudo cacheado para re-ejecución offline)
 *   tools/scrape-report.json (reporte de acceso por fuente + conteos)
 *
 * Uso:  node tools/scrape.mjs            (re-scrape en vivo; cae a cache)
 *       node tools/scrape.mjs --offline  (usa solo cache local)
 *
 * Tipos de cambio: SOLO reales. Se intenta open.er-api.com (sin inventar);
 * si no hay red se usa el último snapshot real cacheado con su fecha; si no
 * hay nada, price_usd_approx = null. Nunca se inventa una tasa.
 * ==========================================================================*/

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const RAW = join(__dirname, 'raw');
const OFFLINE = process.argv.includes('--offline');
const RESUME_CP = process.argv.includes('--resume-cp');
const SNAPSHOT_DATE = new Date().toISOString().slice(0, 10); // fecha de snapshot
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 ArmaTuPC-scraper/1.0';
const TIMEOUT_MS = 45000;

mkdirSync(RAW, { recursive: true });

/* ----------------------------- categorías -------------------------------- */
const CATEGORIES = [
  // componentes de PC (grilla 3x3)
  'cpu', 'mother', 'gpu', 'ram', 'storage', 'case', 'cooler', 'psu', 'thermal_paste',
  // dispositivos y periféricos
  'monitor', 'peripheral', 'notebook', 'desktop', 'audio', 'printer', 'network',
  'tablet', 'tv', 'console', 'camera', 'projector', 'ups', 'phone', 'other',
];
const CATEGORY_ES = {
  cpu: 'Procesador (CPU)', mother: 'Placa madre', gpu: 'Tarjeta de video (GPU)',
  ram: 'Memoria RAM', storage: 'Almacenamiento', case: 'Gabinete',
  cooler: 'Cooler / Refrigeración', psu: 'Fuente de alimentación (PSU)',
  thermal_paste: 'Pasta térmica',
  monitor: 'Monitor', peripheral: 'Teclado / Mouse / Periférico', notebook: 'Notebook',
  desktop: 'PC de escritorio', audio: 'Audio / Auriculares', printer: 'Impresora',
  network: 'Redes / Wi-Fi', tablet: 'Tablet / e-Reader', tv: 'Televisor',
  console: 'Consola / Videojuegos', camera: 'Cámara / Webcam', projector: 'Proyector',
  ups: 'UPS / Regulador', phone: 'Celular', other: 'Otro',
};
// Categorías que participan del armado de PC (compatibilidad)
const PC_CATS = new Set(['cpu', 'mother', 'gpu', 'ram', 'storage', 'case', 'cooler', 'psu', 'thermal_paste']);
const DEVICE_CATS = new Set(['monitor', 'peripheral', 'notebook', 'desktop', 'audio', 'printer', 'network', 'tablet', 'tv', 'console', 'camera', 'projector', 'ups', 'phone', 'other']);

/* ------------------------------ helpers ---------------------------------- */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function stripAccents(s) { return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function normalizeName(s) {
  return stripAccents(String(s || ''))
    .replace(/[\u2122\u00ae\u00a9\u2120]/g, '')        // ™ ® © ℠
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
// Código de modelo real (ej. x1504va, bq4178w): excluye medidas, sockets y capacidades.
const GENERIC_CODE = /^(lga|am|ddr|lpddr|usb|pcie|gen|wifi|bt|hdmi|dp|atx|itx|matx|sata|nvme|m2|rgb|argb|ips|fhd|qhd|uhd|hz|v)\d/;
function isModelCode(tok) { return /^[a-z]/.test(tok) && /\d/.test(tok) && tok.length >= 5 && !GENERIC_CODE.test(tok); }

// Idioma del teclado, solo cuando la fuente lo dice en el nombre (nunca se adivina).
function keyboardLayout(name) {
  const t = normalizeName(name);
  if (/\babnt2?\b|teclado\s+(?:br|pt)\b|portugues|portuguese/.test(t)) return 'Portugués (ABNT)';
  if (/latinoamerica|latin american|teclado\s+latam/.test(t)) return 'Español (Latam)';
  if (/teclado\s+es\b|espanol|espanhol|spanish/.test(t)) return 'Español';
  if (/teclado\s+us\b|ingles|english|us internacional|us international/.test(t)) return 'Inglés (US)';
  return null;
}
function isKeyboardLike(it) { return it.category === 'notebook' || /teclado|keyboard/.test(normalizeName(it.name_full)); }
function slug(s) { return normalizeName(s).replace(/\s+/g, '-').replace(/^-+|-+$/g, ''); }

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&#0?39;/gi, "'").replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é')
    .replace(/&iacute;/gi, 'í').replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function stripTags(s) { return decodeEntities(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); }

/* pt-BR number "1.040,00" / "92,00" / "1,040.00" -> Number */
function parsePtNumber(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  // remove currency symbols/letters
  s = s.replace(/[^\d.,-]/g, '');
  if (!s) return null;
  const hasComma = s.includes(','), hasDot = s.includes('.');
  if (hasComma && hasDot) {
    // decide by last separator
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (hasComma) {
    // "92,00" decimal vs "1,040" thousands
    if (/,\d{3}\b/.test(s) && !/,\d{1,2}$/.test(s)) s = s.replace(/,/g, '');
    else s = s.replace(',', '.');
  } else if (hasDot) {
    if (/\.\d{3}\b/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/* ------------------------------ network ---------------------------------- */
async function httpText(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-PY,es;q=0.9,pt-BR;q=0.8,en;q=0.7', ...(opts.headers || {}) },
    redirect: 'follow', signal: AbortSignal.timeout(opts.timeout || TIMEOUT_MS), method: opts.method || 'GET', body: opts.body,
  });
  const text = await res.text();
  return { status: res.status, url: res.url, text, headers: res.headers };
}

function cacheRead(name) { const p = join(RAW, name); if (existsSync(p)) { try { return readFileSync(p, 'utf8'); } catch { return null; } } return null; }
function cacheWrite(name, data) { try { writeFileSync(join(RAW, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2)); } catch {} }

/* ------------------------------- FX -------------------------------------- */
async function loadFX(report) {
  const FX_URL = 'https://open.er-api.com/v6/latest/USD';
  const cacheName = 'fx-usd.json';
  let fx = null, source = null, fetchedAt = null, live = false;
  if (!OFFLINE) {
    try {
      const { status, text } = await httpText(FX_URL, { timeout: 20000 });
      if (status === 200) {
        const j = JSON.parse(text);
        if (j && j.result === 'success' && j.rates && typeof j.rates.USD === 'number') {
          fx = { base: 'USD', rates: j.rates, provider: j.provider || FX_URL, time_last_update_utc: j.time_last_update_utc || null };
          source = FX_URL; fetchedAt = new Date().toISOString(); live = true;
          cacheWrite(cacheName, { ...fx, fetchedAt });
        }
      }
    } catch (e) { /* fall through to cache */ }
  }
  if (!fx) {
    const cached = cacheRead(cacheName);
    if (cached) { try { fx = JSON.parse(cached); source = fx.provider || FX_URL; fetchedAt = fx.fetchedAt || null; } catch {} }
  }
  const note = fx
    ? `Tasa real de ${source || FX_URL}` + (fx.time_last_update_utc ? ` (actualizada ${fx.time_last_update_utc})` : '') +
      (fetchedAt ? `; snapshot ${fetchedAt.slice(0, 10)}` : '') +
      `; cache ${live ? 'recién descargada' : 'local'}. CONVERSIÓN APROXIMADA — NO se inventan tasas; el precio original + moneda es el dato oficial.`
    : `Sin tasa de cambio real disponible (sin red y sin cache). price_usd_approx = null. NO se inventan tasas.`;
  const out = { available: !!fx, base: 'USD', source: source || FX_URL, time_last_update_utc: fx?.time_last_update_utc || null, fetched_at: fetchedAt, snapshot_used_date: SNAPSHOT_DATE, rates: fx?.rates || null, note, approximate: true };
  report.fx = out;
  return out;
}
function toUSD(price, currency, fx) {
  if (price == null || !isFinite(price)) return null;
  if (!fx.available || !fx.rates) return null;
  const cur = (currency || 'USD').toUpperCase();
  const rate = cur === 'USD' ? 1 : fx.rates[cur];
  if (typeof rate !== 'number' || !isFinite(rate) || rate === 0) return null;
  return Math.round((price / rate) * 100) / 100;
}

/* --------------------------- compat parsing ------------------------------ */
const SOCKET_RE = /\b(AM4|AM5|AM3\+?|AM2\+?|FM2\+?|LGA\s?115[01]|LGA\s?1155|LGA\s?1156|LGA\s?1200|LGA\s?1700|LGA\s?1851|LGA\s?2011(?:-3)?|LGA\s?2066|LGA\s?3647|sTRX4|sWRX8|TR4|SP3|SP5|BGA\d*)\b/i;
const DDR_RE = /\b(LPDDR5X|LPDDR5|LPDDR4X|LPDDR4|DDR5|DDR4|DDR3L|DDR3|DDR2)\b/i;
const FORM_FACTORS = ['E-ATX', 'EATX', 'ATX', 'mATX', 'Micro-ATX', 'Micro ATX', 'Mini-ITX', 'Mini ITX', 'ITX', 'mITX', 'SFX-L', 'SFX', 'TFX', 'Flex-ATX', 'FlexATX', 'DTX'];
const SATA_NVME_RE = /\b(NVMe|M\.?2|PCIe\s?\d(\.\d)?|SATA(?:\s?(?:III|3|6Gb\/s))?|mSATA|U\.?2)\b/i;

function canonFormFactor(s) {
  const t = (s || '').trim();
  const map = { 'micro-atx': 'mATX', 'micro atx': 'mATX', 'matx': 'mATX', 'mini-itx': 'ITX', 'mini itx': 'ITX', 'itx': 'ITX', 'e-atx': 'E-ATX', 'eatx': 'E-ATX', 'sfx-l': 'SFX-L', 'flexatx': 'Flex-ATX', 'flex-atx': 'Flex-ATX' };
  const k = t.toLowerCase();
  if (map[k]) return map[k];
  if (/micro[- ]?atx/i.test(t)) return 'mATX';
  if (/mini[- ]?itx/i.test(t)) return 'ITX';
  if (/e[- ]?atx/i.test(t)) return 'E-ATX';
  if (/^itx$/i.test(t)) return 'ITX';
  if (/^atx$/i.test(t)) return 'ATX';
  if (/^sfx-l$/i.test(t)) return 'SFX-L';
  if (/^sfx$/i.test(t)) return 'SFX';
  return t;
}

function parseCompat(text) {
  const t = String(text || '');
  const socketM = t.match(SOCKET_RE);
  const ddrM = t.match(DDR_RE);
  // capacity: prefer RAM/storage patterns; collect all "NGB"/"N TB"
  const gbAll = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s?(GB|Gb|gb)\b/g)].map(m => parsePtNumber(m[1])).filter(n => n != null);
  const tbAll = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s?(TB|Tb|tb)\b/g)].map(m => parsePtNumber(m[1])).filter(n => n != null);
  const gb = gbAll.length ? gbAll[0] : null;
  const tb = tbAll.length ? tbAll[0] : null;
  // watts (PSU) vs tdp
  const wattsM = t.match(/\b(\d{3,4})\s?W(?:atts?|att)?\b(?!\s?[-/]?\s?(?:TDP|draw))/i) || t.match(/\b(\d{3,4})\s?W\b/i);
  const watts = wattsM ? parseInt(wattsM[1], 10) : null;
  const tdpM = t.match(/\bTDP\s?[:=]?\s?(\d{2,4})\s?W\b/i) || t.match(/\b(\d{2,4})\s?W\s?TDP\b/i);
  const tdp = tdpM ? parseInt(tdpM[1], 10) : null;
  const lengthM = t.match(/\b(?:length|largo|longitud|L)\s?[:=]?\s?(\d{2,4})\s?mm\b/i) || t.match(/\b(\d{2,4})\s?mm\b/i);
  const length_mm = lengthM ? parseInt(lengthM[1], 10) : null;
  let form_factor = null;
  for (const ff of FORM_FACTORS) { if (new RegExp('\\b' + ff.replace(/[-]/g, '[- ]') + '\\b', 'i').test(t)) { form_factor = canonFormFactor(ff); break; } }
  const sataNvmeM = t.match(SATA_NVME_RE);
  let storage_iface = null;
  if (/nvme|m\.?2|pcie/i.test(t)) storage_iface = 'nvme';
  else if (/\bsata\b/i.test(t)) storage_iface = 'sata';
  else if (/\bhdd\b|disco duro|hard disk/i.test(t)) storage_iface = 'hdd';
  const socket = socketM ? socketM[1].toUpperCase().replace(/\s+/g, '') : null;
  const ddr = ddrM ? ddrM[1].toUpperCase() : null;
  return {
    socket: socket || null,
    ram_type: ddr || null,
    ddr: ddr || null,
    gb: gb, tb: tb,
    watts, tdp, length_mm, form_factor,
    storage_iface, sata: storage_iface === 'sata' ? true : (storage_iface ? false : null),
    nvme: storage_iface === 'nvme' ? true : (storage_iface ? false : null),
    sata_nvme_raw: sataNvmeM ? sataNvmeM[1] : null,
  };
}

/* ----------------------------- brands/gama ------------------------------- */
const BRANDS = ['AMD', 'Intel', 'NVIDIA', 'ASUS', 'ASRock', 'MSI', 'Gigabyte', 'Biostar', 'Kingston', 'Corsair', 'G.Skill', 'GSkill', 'Crucial', 'ADATA', 'XPG', 'TeamGroup', 'Samsung', 'Western Digital', 'WD', 'Seagate', 'Toshiba', 'Kioxia', 'Micron', 'Lexar', 'Silicon Power', 'Patriot', 'SK Hynix', 'Hynix', 'Thermalright', 'DeepCool', 'Cooler Master', 'Noctua', 'NZXT', 'Lian Li', 'Montech', 'Cougar', 'Thermaltake', 'be quiet!', 'Seasonic', 'EVGA', 'Super Flower', 'Zalman', 'ID-Cooling', 'Vetroo', 'Fractal Design', 'Phanteks', 'Jonsbo', 'Raidmax', 'CoolerMaster', 'AIO', 'PCCooler', 'Xigmatek', 'Enermax', 'Antec', 'Chieftec', 'FSP', 'In Win', 'InWin', 'Sentey', 'Gamdias', 'Mars Gaming', 'Redragon', 'Fury', 'KLEVV', 'A-DATA', 'GeIL', 'Ramsta', 'V-Color', 'Apacer', 'Transcend', 'Kingmax', 'PNY', 'Zotac', 'PowerColor', 'Sapphire', 'ASRock', 'Palit', 'Gainward', 'Inno3D', 'XFX', 'Yeston', 'Colorful', 'Sapphire', 'Galax', 'Manli'];
function parseBrand(name) {
  const n = name || '';
  for (const b of BRANDS.slice().sort((a, b) => b.length - a.length)) {
    if (new RegExp('\\b' + b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '\\b', 'i').test(n)) {
      return b === 'GSkill' ? 'G.Skill' : b === 'CoolerMaster' ? 'Cooler Master' : b === 'A-DATA' ? 'ADATA' : b;
    }
  }
  // fall back: first alphabetic token, removing leading category words
  const STOP = new Set(['gabinete', 'gabinet', 'memoria', 'procesador', 'processador', 'placa', 'madre', 'mae', 'fuente', 'fonte', 'cooler', 'ssd', 'hdd', 'disco', 'duro', 'tarjeta', 'video', 'grafica', 'ram', 'nvme', 'm2', 'kit', 'caja', 'case', 'gpu', 'cpu', 'mother', 'motherboard', 'power', 'supply', 'psu', 'refrigeracion', 'ventilador', 'fan', 'pasta', 'termica', 'almacenamiento', 'storage', 'notebook', 'para', 'pc', 'de', 'la', 'el', 'modulo', 'memory', 'graphics', 'card', 'serie', 'series', 'gamer', 'gaming']);
  const tokens = stripAccents(n).replace(/[^\w\s]/g, ' ').trim().split(/\s+/).filter(w => w && !STOP.has(w.toLowerCase()));
  const first = tokens[0];
  return first && first.length > 1 ? first : 'Desconocida';
}

function inferTier(cat, name, compat) {
  const t = normalizeName(name);
  let score = 0; // 0 entry,1 mid,2 high
  if (cat === 'cpu') {
    const m = t.match(/(ryzen|core)\s*(?:i|ultra)?\s*([3579])/) || t.match(/core\s*ultra\s*([579])/) || t.match(/core\s*([3579])\b/) || t.match(/i([3579])[- ]/);
    if (m) { const n = Number(m[2] || m[1]); score = n >= 9 ? 2 : n >= 7 ? 2 : n >= 5 ? 1 : 0; }
    if (/x3d|3d v-?cache/i.test(t)) score = Math.max(score, 2);
    if (/threadripper|epyc|xeon/.test(t)) score = 2;
  } else if (cat === 'gpu') {
    const m = t.match(/(?:rtx|gtx|rx|arc|radeon|geforce)\s*\D*?(\d{3,4})/);
    if (m) { const num = Number(m[1]); const hundreds = num % 1000; score = hundreds >= 800 ? 2 : hundreds >= 600 ? 1 : 0; }
    if (/(5090|5080|4090|4080|7900|9070 xt|9070xt|9080)/.test(t)) score = 2;
    const vram = compat.gb; if (vram && vram >= 16) score = Math.max(score, 2); else if (vram && vram >= 12) score = Math.max(score, 1);
  } else if (cat === 'ram') {
    const spd = Number((t.match(/(\d{3,5})\s?mhz/) || [])[1] || 0);
    const cap = compat.gb || 0;
    score = (cap >= 32 ? 1 : 0) + (spd >= 5600 ? 1 : 0) + (cap >= 64 ? 1 : 0);
    score = score >= 2 ? 2 : score >= 1 ? 1 : 0;
  } else if (cat === 'storage') {
    const capGB = (compat.gb || 0) + (compat.tb || 0) * 1000;
    score = capGB >= 2000 ? 2 : capGB >= 500 ? 1 : 0;
    if (/nvme|pcie\s?4|gen4|990|sn850|p3 plus/.test(t)) score = Math.max(score, 1);
  } else if (cat === 'psu') {
    const w = compat.watts || 0; score = w >= 850 ? 2 : w >= 650 ? 1 : 0;
    if (/gold|platinum|titanium/.test(t)) score = Math.max(score, 1);
  } else if (cat === 'cooler') {
    if (/aio|liquid|water|líquido|liquido/.test(t)) score = 2; else if (/dual|tower|dual tower/.test(t)) score = 1;
    const rad = Number((t.match(/(120|240|280|360|420)\s?mm/) || [])[1] || 0); if (rad >= 240) score = Math.max(score, 2);
  } else if (cat === 'mother') {
    if (/z[4589]\d0|x[468]\d0|x870|x890|wrx|trx|pro/.test(t)) score = 1;
    if (/z890|x870|x890|wrx80|trx40|w790/.test(t)) score = 2;
  } else if (cat === 'case') {
    if (/mesh|airflow|full tower|ventil/.test(t)) score = 1;
  }
  return score >= 2 ? 'high' : score >= 1 ? 'mid' : 'entry';
}
function parseGama(cat, name, brand, compat) {
  const t = name || '';
  let line = null;
  const rules = [
    [/Ryzen\s+(?:Threadripper\s+)?[3579]\s*\d{3,4}[A-Z0-9]*/i, m => m[0]],
    [/Ryzen\s+[3579]\b/i, m => m[0]],
    [/Core\s+Ultra\s+[579]\s*\d{3}[A-Z]*/i, m => m[0]],
    [/Core\s+Ultra\s+[579]\b/i, m => m[0]],
    [/Core\s+i[3579][- ]?\d{3,5}[A-Z]*/i, m => m[0]],
    [/Core\s+i[3579]\b/i, m => m[0]],
    [/Core\s+[3579]\s*\d{3}[A-Z]*/i, m => m[0]],
    [/\b(Celeron|Pentium|Athlon|Xeon|EPYC|Threadripper)\b[^,]*/i, m => m[0].trim()],
    [/(GeForce\s+)?(RTX|GTX)\s*\d{3,4}(?:\s?(Ti|SUPER|XT))?/i, m => m[0].trim()],
    [/Radeon\s+(RX\s*)?\d{3,4}(?:\s?(XT|XTX|GRE))?/i, m => m[0].trim()],
    [/\bRX\s*\d{3,4}(?:\s?(XT|XTX|GRE))?/i, m => m[0].trim()],
    [/Arc\s+[AB]\d{3}/i, m => m[0].trim()],
  ];
  for (const [re, fn] of rules) { const m = t.match(re); if (m) { line = fn(m); break; } }
  if (!line) {
    // chipset for motherboards, wattage for PSU, brand series fallback
    if (cat === 'mother') { const c = t.match(/\b(A320|A520|A620|B350|B450|B550|B650|B650E|B760|B850|B860|X370|X470|X570|X670|X670E|X870|X870E|X890|Z690|Z790|Z890|H610|H670|H770|B660|B760|H110|H310|H410|H510|H610)\b/i); if (c) line = c[1].toUpperCase(); }
    if (cat === 'psu' && compat.watts) line = compat.watts + 'W';
  }
  const series = line || brand || 'Sin gama';
  return { line: series.trim(), tier: inferTier(cat, name, compat), tier_inferred: true, note: 'gama inferida del nombre/specs; verificar con el vendedor' };
}

/* --------------------------- category mapping ---------------------------- */
function mapCategory(text) {
  const t = normalizeName(text);
  // order matters
  if (/pasta termica|pasta.*termica|thermal paste|pasta silic|termal/.test(t) && !/pad|almohadilla/.test(t)) return 'thermal_paste';
  if (/pasta t|almohadilla termica/.test(t)) return 'thermal_paste';
  if (/\bcpu\b|procesador|processador|microprocesador|processor/.test(t)) return 'cpu';
  if (/placa madre|placa mae|motherboard|mainboard|placa base/.test(t)) return 'mother';
  if ((/placa de video|placa video|tarjeta grafica|tarjeta de video|\bvideo card\b|graphics card|geforce|radeon|\brtx\b|\bgtx\b|\bgpu\b|arc\s?[ab]\d{3}/.test(t)) && !/\bcable\b|extensi[oó]n|soporte|bracket|adaptador/.test(t)) return 'gpu';
  // RAM: requiere señal explícita de memoria (no basta "RAM" suelto en un celular/notebook)
  if ((/memoria\s+ram|memoria ram|\bddr[345]\b|\blpddr|modulo de memoria|memory module|\bso-?dimm\b|\bdimm\b/.test(t) || /\bmemoria\b(?!\s*(interna|interno|flash|fisica|virtual))/.test(t)) && !/video|grafica|celular|notebook|smartphone/.test(t)) return 'ram';
  if (/ssd|nvme|m\.?2|hdd|disco duro|almacenamiento|storage|hard drive|solid state/.test(t)) return 'storage';
  if (/gabinete|gabinet|case|chassis|tower|caja/.test(t)) return 'case';
  if (/cooler|refrigeracion|ventilador|fan\b|disipador|aio|water cooling|liquido|liquid/.test(t)) return 'cooler';
  if (/fuente|psu|power supply|alimentacion|fonte/.test(t)) return 'psu';
  return 'other';
}

// Refina una categoría de dispositivo a partir del nombre real (nunca toca componentes de PC).
function refineDeviceCat(name, base) {
  const t = normalizeName(name);
  // Nissei agrupa notebooks y PCs de escritorio en una sola categoría: separar excepciones por tipo.
  if (base === 'notebook') {
    if (/\bmini\s*pc\b|mini computadora|mac mini|mac studio|\bimac\b|all in one|pc gamer|pc workstation|pc de escritorio|computadora de escritorio|thinkstation|kit de desarrollo nvidia jetson/.test(t)) return 'desktop';
    if (/^(gabinete|gabinet|case|chassis)\b/.test(t)) return 'case';
    if (/^(cooler|base refrigerante|cooling pad|ventilador para (notebook|laptop))\b/.test(t)) return 'cooler';
    if (/^(maletin|mochila|bolso|funda|estuche|laptop bag|notebook bag|sleeve|teclado|mouse|cargador|adaptador de corriente|docking station|dock|soporte para notebook|base para notebook|ssd|disco duro|memoria ram|adaptador|hub usb)\b/.test(t)) return 'peripheral';
    return 'notebook';
  }
  if (PC_CATS.has(base)) return base;
  // Si la fuente ya dio otra categoría de dispositivo específica (TV, monitor, audio…),
  // se respeta: solo se especializa desde categorías genéricas.
  if (base !== 'peripheral' && base !== 'other') return base;
  if (/^(gabinete|gabinet|case|chassis)\b/.test(t)) return 'case';
  if (/^(cooler|base refrigerante|cooling pad|ventilador para (notebook|laptop))\b/.test(t)) return 'cooler';
  if (/^(maletin|mochila|bolso|funda|estuche|laptop bag|notebook bag|sleeve|teclado|mouse|cargador|adaptador de corriente|docking station|dock|soporte para notebook|base para notebook|ssd|disco duro|memoria ram|adaptador|hub usb)\b/.test(t)) return 'peripheral';
  if (/\bmonitor\b|pantalla gamer|display\b/.test(t)) return 'monitor';
  if (/notebook|portatil|laptop/.test(t)) return 'notebook';
  if (/tablet|e reader|ereader|kindle/.test(t)) return 'tablet';
  if (/televisor|smart tv|\btv\b|pantalla led|pantalla oled/.test(t)) return 'tv';
  if (/impresora|multifuncional|plotter|etiquetas|tickets/.test(t)) return 'printer';
  if (/proyector/.test(t)) return 'projector';
  if (/consola de juegos|playstation|xbox|nintendo|joystick|gamepad/.test(t)) return 'console';
  if (/\bups\b|nobreak|regulador de tension|estabilizador/.test(t)) return 'ups';
  if (/router|repetidor|access point|punto de acceso|\bswitch\b|mesh|wi fi|wifi|adaptador de red|tarjeta de red/.test(t)) return 'network';
  if (/auricular|audifono|headset|parlante|speaker|barra de sonido|soundbar/.test(t)) return 'audio';
  if (/webcam|camara/.test(t)) return 'camera';
  if (/teclado|mouse|mousepad|\bcombo\b|kit gamer/.test(t)) return 'peripheral';
  if (/celular|smartphone|telefono/.test(t)) return 'phone';
  if (/computadora|computador|pc de escritorio|desktop|all in one/.test(t)) return 'desktop';
  return base;
}

/* ------------------------------- sources --------------------------------- */
const SOURCES = {
  comprasparaguai: { name: 'ComprasParaguai', url: 'https://www.comprasparaguai.com.br/', vendor_hint: null, note: 'Comparador de preços; US$ + R$; lista vendedores quando há ofertas.' },
  nissei: { name: 'Nissei', url: 'https://nissei.com/py/', vendor: 'Nissei', note: 'Magento 2; Componentes de PC; PYG (+USD toggle no site); Promociones.' },
  vinader_www: { name: 'Vinader Computación (sitio)', url: 'https://vinadercomputacion.com/', vendor: 'Vinader Computación', note: 'SPA (React/Vite); JSON público /productos.json; sin WP/WooCommerce.' },
  vinader_spa: { name: 'Vinader Computación (SPA Render)', url: 'https://vinader-computacion.onrender.com/#/', vendor: 'Vinader Computación', note: 'SPA con hash router; catálogo local datos.js; moneda Gs (PYG).' },
};

/* ---- Source 1: ComprasParaguai (listing-level + offers if present) ---- */
const CP_BASE = 'https://www.comprasparaguai.com.br';
const CP_CATEGORIES = [
  { path: '/memoria-ram/', cat: 'ram' },
  { path: '/placa-mae/', cat: 'mother' },
  { path: '/processador/', cat: 'cpu' },
  { path: '/placa-de-video/', cat: 'gpu' },
  { path: '/hd-ssd/', cat: 'storage' },
  { path: '/gabinete-kit/', cat: 'case' },
  { path: '/cooler/', cat: 'cooler' },
  { path: '/fonte/', cat: 'psu' },
  { path: '/pasta-termica/', cat: 'thermal_paste' },
  { path: '/placa-pci/', cat: 'other' },
  // Dispositivos y periféricos (mismo catálogo de ComprasParaguai).
  { path: '/notebook/', cat: 'notebook' },
  { path: '/monitor/', cat: 'monitor' },
  { path: '/impressora/', cat: 'printer' },
  { path: '/tablet/', cat: 'tablet' },
  { path: '/celular/', cat: 'phone' },
  { path: '/tv/', cat: 'tv' },
  { path: '/videogame/', cat: 'console' },
  { path: '/nobreak/', cat: 'ups' },
  { path: '/teclado/', cat: 'peripheral' },
  { path: '/mouse/', cat: 'peripheral' },
  { path: '/cadeira-gamer/', cat: 'peripheral' },
];
const CP_MIN_OFFERS = 3;
// Por defecto NO se cachean las fichas de producto (son miles y pesan ~300 KB c/u);
// solo se cachean las páginas de listado. Activar con CP_CACHE_PRODUCTS=1 si se necesita.
const CP_CACHE_PRODUCTS = process.env.CP_CACHE_PRODUCTS === '1';

function parseCpCards(html, cat, pageUrl) {
  const items = [];
  const blocks = html.split('class="promocao-produtos-item col-sm-12"').slice(1);
  for (const b of blocks) {
    const block = b.split('</button>', 1)[0];
    const count = Number(block.match(/\b(\d+)\s+OFERTAS?\b/i)?.[1] || 0);
    const hrefM = block.match(/class="promocao-item-nome"\s*>\s*<a[^>]*href="([^"]+)"/i) || block.match(/href="([^"]+_\d+\/)"/i);
    const nameM = block.match(/class="promocao-item-nome"\s*>\s*<a[^>]*>([\s\S]*?)<\/a>/i);
    const imgM = block.match(/data-src="([^"]+)"/i) || block.match(/<img[^>]+src="([^"]+)"/i);
    const usdM = block.match(/US\$\s*(?:&nbsp;|\s)*([\d.,]+)/i);
    const brlM = block.match(/R\$\s*(?:&nbsp;|\s)*([\d.,]+)/i);
    const name = nameM ? stripTags(nameM[1]) : null;
    if (!name) continue;
    const productPath = hrefM ? hrefM[1] : null;
    const product_url = productPath ? new URL(productPath, CP_BASE).href : pageUrl;
    const usd = usdM ? parsePtNumber(usdM[1]) : null;
    const brl = brlM ? parsePtNumber(brlM[1]) : null;
    const price_raw = [usd != null ? `US$ ${usdM[1]}` : null, brl != null ? `R$ ${brlM[1]}` : null].filter(Boolean).join(' / ') || null;
    items.push({
      _src: 'comprasparaguai', _cat: cat, name_full: name, offers_count: count,
      product_url, image_url: imgM ? new URL(imgM[1], CP_BASE).href : null,
      price_raw, price: usd != null ? usd : (brl != null ? brl : null),
      currency: usd != null ? 'USD' : (brl != null ? 'BRL' : null),
      price_alt: brl != null ? { amount: brl, currency: 'BRL' } : null,
      sellers: [], // comparador: ofertas/vendedores solo si hay ofertas activas (ver product page)
    });
  }
  return items;
}

async function scrapeComprasParaguai(report) {
  const src = 'comprasparaguai';
  const status = { source: SOURCES[src].name, url: SOURCES[src].url, reachable: false, rendered: false, method: 'HTML listing scrape (server-rendered)', items_pc_parts: 0, total_seen: 0, offers_seen: 0, sellers_seen: 0, notes: [], error: null, categories: [] };
  const out = [];
  // reachability check
  try {
    const home = await httpText(SOURCES[src].url, { timeout: 20000 });
    status.reachable = home.status === 200;
    if (!status.reachable) status.notes.push(`Home HTTP ${home.status}`);
  } catch (e) { status.error = `Home inaccesible: ${e.message}`; status.notes.push(status.error); }
  if (!status.reachable && !OFFLINE) { report.sources[src] = status; return out; }

  // En categorías de dispositivos solo se importan los modelos que ya están en el
  // catálogo: evita descargar miles de fichas ajenas y sus páginas de ofertas.
  const DEVICE_CATS = new Set(['notebook', 'monitor', 'printer', 'tablet', 'phone', 'tv', 'console', 'ups', 'peripheral']);
  const haveCodes = new Set();
  try {
    const prev = JSON.parse(readFileSync(join(ROOT, 'datos.json'), 'utf8')).items || [];
    for (const it of prev) {
      if (it.source === 'comprasparaguai') continue;
      for (const tok of normalizeName(it.name_full).split(' ')) if (isModelCode(tok)) haveCodes.add(tok);
    }
  } catch {}
  const seenUrls = new Set();
  async function scanCategory({ path, cat }) {
    const catStatus = { path, mapped_category: cat, pages_scraped: 0, total_pages: null, items: 0 };
    let page = 1, totalPages = 1;
    while (page <= totalPages) {
      const url = CP_BASE + path + (page > 1 ? `?page=${page}` : '');
      const cacheName = `cp-${slug(path)}-p${page}.html`;
      // CP_CACHE_FIRST: reutiliza las páginas ya descargadas y solo pide las que faltan.
      let html = OFFLINE || RESUME_CP || process.env.CP_CACHE_FIRST === '1' ? cacheRead(cacheName) : null;
      if (!html && !OFFLINE && !RESUME_CP) {
        // Reintentos con espera: ComprasParaguai corta con 429 si se pide muy rápido.
        for (let attempt = 1; attempt <= 4 && !html; attempt++) {
          try {
            const r = await httpText(url, { timeout: 30000 });
            if (r.status === 200) { html = r.text; cacheWrite(cacheName, html); }
            else if (r.status === 429 || r.status === 403) {
              const wait = (Number(r.headers.get('retry-after')) || 30 * attempt) * 1000;
              status.notes.push(`${path} p${page} HTTP ${r.status}; espera ${Math.round(wait / 1000)}s`);
              await sleep(wait);
            } else status.notes.push(`${path} p${page} HTTP ${r.status}`);
          } catch (e) { status.notes.push(`${path} p${page} error: ${e.message}`); }
          if (!html) await sleep(1000 * attempt);
        }
        if (!html) html = cacheRead(cacheName);
      }
      if (!html) { status.incomplete = true; page++; continue; }
      // pagination total
      if (page === 1) {
        const pages = [...html.matchAll(/<a href="\?page=(\d+)" class="page"/g)].map(m => Number(m[1]));
        totalPages = pages.length ? Math.max(...pages) : 1;
        catStatus.total_pages = totalPages;
      }
      const items = parseCpCards(html, cat, url);
      for (const it of items) {
        if (it.offers_count < CP_MIN_OFFERS || seenUrls.has(it.product_url)) continue;
        if (DEVICE_CATS.has(cat) && !normalizeName(it.name_full).split(' ').some(t => haveCodes.has(t))) continue;
        seenUrls.add(it.product_url);
        out.push(it);
      }
      catStatus.items += items.length; catStatus.pages_scraped++;
      status.total_seen += items.length;
      page++;
      if (!OFFLINE && !RESUME_CP) await sleep(700);
    }
    console.log(path, catStatus.pages_scraped, '/', totalPages, 'páginas, modelos:', catStatus.items);
    status.categories.push(catStatus);
  }
  // De a una categoría por vez para no disparar el límite de consultas.
  for (const spec of CP_CATEGORIES) await scanCategory(spec);
  // seller/offer extraction on product pages (bounded concurrency + cache)
  status.rendered = true; // server-rendered HTML (no SPA)
  const toEnrich = out;
  console.log('Modelos con 3 o más ofertas:', out.length);
  let sellersTotal = 0, offersTotal = 0, enriched = 0, failedFetch = 0;
  let cooldown = 0;
  const details = JSON.parse(cacheRead('cp-offers.json') || '{}');
  async function fetchProduct(it) {
    const cacheName = `cp-prod-${slug(it.product_url).slice(-50)}.html`;
    if (OFFLINE) return cacheRead(cacheName);
    if (process.env.CP_NO_FETCH === '1') return null; // solo aplicar fichas ya cacheadas
    let html = null;
    for (let attempt = 0; attempt < 3 && !html; attempt++) {
      while (cooldown > Date.now()) await sleep(cooldown - Date.now());
      try {
        const r = await httpText(it.product_url, { timeout: 30000 });
        if (r.status === 200) { html = r.text; if (CP_CACHE_PRODUCTS) cacheWrite(cacheName, html); }
        else if (r.status === 429) {
          const retry = Number(r.headers.get('retry-after')) || 60;
          cooldown = Math.max(cooldown, Date.now() + retry * 1000);
        } else if (attempt === 2 && status.notes.length < 150) status.notes.push(`ficha HTTP ${r.status}: ${it.product_url}`);
      } catch (e) { if (attempt === 1 && status.notes.length < 150) status.notes.push(`ficha error ${it.product_url}: ${e.message}`); }
      if (!html && attempt === 0) await sleep(350);
    }
    return html;
  }
  async function enrichOne(it) {
    const cached = details[it.product_url];
    let info = cached?.date === SNAPSHOT_DATE && cached.price === it.price && cached.meta.ofertas === it.offers_count && cached.specs ? cached : null;
    if (!info) {
      const html = await fetchProduct(it);
      if (!html) { failedFetch++; return; }
      info = parseCpOffers(html, it.product_url);
      info.specs = parseCpSpecs(html);
      if (info.sellers.length) details[it.product_url] = { ...info, date: SNAPSHOT_DATE };
      if (!OFFLINE) await sleep(550);
    }
    if (info.specs) it.specs = info.specs;
    it.offers_count = info.meta.ofertas ?? info.sellers.length;
    if (info.sellers.length) { it.sellers = info.sellers; it.vendor = null; sellersTotal += info.sellers.length; }
    if (info.price != null) { it.price = info.price; it.currency = 'USD'; it.price_raw = info.price_raw || it.price_raw; it.price_alt = info.price_alt || it.price_alt; }
    if (info.offer.is_offer) { it.offer = info.offer; offersTotal++; }
    // meta counts (ofertas/lojas) real
    it._cp_meta = info.meta; enriched++;
    if (enriched % 50 === 0) cacheWrite('cp-offers.json', details);
  }
  // simple concurrency pool
  const LIMIT = Number(process.env.CP_CONCURRENCY || 2); let idx = 0;
  async function worker() { while (idx < toEnrich.length) { const my = idx++; await enrichOne(toEnrich[my]); } }
  await Promise.all(Array.from({ length: Math.min(LIMIT, toEnrich.length || 1) }, worker));
  if (!OFFLINE) cacheWrite('cp-offers.json', details);
  status.offers_seen = offersTotal; status.sellers_seen = sellersTotal; status.items_pc_parts = out.length;
  status.notes.push(`Fichas consultadas: ${enriched} OK / ${failedFetch} fallidas de ${toEnrich.length}; vendedores reales extraídos (advertiser): ${sellersTotal}; ofertas con descuento explícito: ${offersTotal}.`);
  status.notes.push('Seller/ofertas: el comparador lista vendedores cuando hay ofertas activas; se parsea #container-ofertas / #compare. Productos sin oferta => sellers=[] y se reporta honestamente.');
  report.sources[src] = status;
  return out;
}

/* Especificaciones técnicas: tabla de #detalhes de la ficha de ComprasParaguai. */
function parseCpSpecs(html) {
  const i = html.indexOf('id="detalhes"');
  if (i < 0) return null;
  const seg = html.slice(i, i + 60000).split('id="similares"')[0];
  const specs = {};
  for (const m of seg.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g)) {
    const k = decodeEntities(stripTags(m[1])).replace(/\s+/g, ' ').trim();
    const v = decodeEntities(stripTags(m[2])).replace(/\s+/g, ' ').trim();
    if (k && v && k.length < 60) specs[k] = v.slice(0, 300);
  }
  return Object.keys(specs).length ? specs : null;
}

/* Parse comprasparaguai product page #container-ofertas / #compare for real sellers + prices. */
function parseCpOffers(html, pageUrl) {
  const out = { sellers: [], price: null, price_raw: null, price_alt: null, offer: { is_offer: false, old_price: null, old_currency: null, discount_pct: null, savings: null, badge: null }, meta: {} };
  // meta "Compare N ofertas a partir de US$ X em N lojas"
  const metaM = html.match(/Compare\s+(\d+)\s+ofertas?\s+a partir de\s+US\$\s*(?:&nbsp;|\s)*([\d.,]*)\s+em\s+(\d+)\s+lojas?/i);
  if (metaM) { out.meta = { ofertas: Number(metaM[1]), from_usd: parsePtNumber(metaM[2]) || null, lojas: Number(metaM[3]) }; }
  const noOffer = /Nenhuma oferta dispon[ií]vel/i.test(html);
  if (noOffer && !metaM) return out;
  // offers container
  const start = html.indexOf('id="compare"');
  const seg = start >= 0 ? html.slice(start) : html;
  // split offer cards
  const blocks = seg.split(/class="promocao-produtos-item tem-linha-de-acoes"/i).slice(1);
  const seen = new Set();
  for (const raw of blocks) {
    const b = raw;
    // seller name from gtag advertiser
    const adv = b.match(/advertiser'\s*:\s*'([^']+)'/i) || b.match(/"advertiser"\s*:\s*"([^"]+)"/i);
    const seller = adv ? decodeEntities(adv[1]).trim() : null;
    // price US$ / R$ within block
    const usdM = b.match(/US\$\s*(?:&nbsp;|\s)*([\d.,]+)/i);
    const brlM = b.match(/R\$\s*(?:&nbsp;|\s)*([\d.,]+)/i);
    const usd = usdM ? parsePtNumber(usdM[1]) : null;
    const brl = brlM ? parsePtNumber(brlM[1]) : null;
    // offer link (offer page url)
    const linkM = b.match(/href="([^"]*__\d+\/?)"/i);
    const offer_url = linkM ? new URL(linkM[1], CP_BASE).href : pageUrl;
    // discount markers
    const oldM = b.match(/old-price[^>]*>\s*(?:US\$|R\$)?\s*(?:&nbsp;|\s)*([\d.,]+)/i) || b.match(/(?:de|antes)\s+US\$\s*(?:&nbsp;|\s)*([\d.,]+)/i);
    const badgeM = b.match(/(Oferta|Desconto|Promo[çc][aã]o|Sale)[^<]*/i);
    const key = `${seller || ''}|${usd}|${brl}`;
    if (!seller || (usd == null && brl == null)) continue;
    if (seen.has(key)) continue; seen.add(key);
    out.sellers.push({ seller: seller || '(vendedor no indicado)', seller_url: null, price: usd != null ? usd : brl, currency: usd != null ? 'USD' : (brl != null ? 'BRL' : null), price_alt: brl != null ? { amount: brl, currency: 'BRL' } : null, offer_url });
  }
  // cheapest USD offer
  const usdOffers = out.sellers.filter(s => s.currency === 'USD' && typeof s.price === 'number').map(s => s.price);
  if (usdOffers.length) { out.price = Math.min(...usdOffers); out.price_raw = `US$ ${out.price} (menor oferta)`; }
  // explicit discount?
  if (out.meta.ofertas && out.price != null) { /* offers != discount; keep is_offer=false unless old price */ }
  return out;
}

/* ---- Source 2: Nissei Magento GraphQL ---- */
const NISSEI_GQL = 'https://nissei.com/py/graphql';
const NISSEI_BASE = 'https://nissei.com/py/';
const NISSEI_CATEGORIES = [
  { id: '180', cat: 'cpu', name: 'Procesadores (CPU)' },
  { id: '179', cat: 'mother', name: 'Placas Madre' },
  { id: '183', cat: 'gpu', name: 'Tarjetas Gráficas' },
  { id: '175', cat: 'ram', name: 'Memorias RAM' },
  { id: '192', cat: 'storage', name: 'Almacenamiento' },
  { id: '2269', cat: 'storage', name: 'Almacenamiento Interno' },
  { id: '174', cat: 'case', name: 'Gabinetes y Soportes' },
  { id: '1012', cat: 'cooler', name: 'Coolers y Ventilación' },
  { id: '173', cat: 'psu', name: 'Fuentes de Alimentación (PSU)' },
  { id: '2302', cat: 'thermal_paste', name: 'Pastas y Almohadillas Térmicas' },
  // Dispositivos y periféricos reales (subcategorías de Nissei)
  { id: '177', cat: 'peripheral', name: 'Monitores, Periféricos y Accesorios' },
  { id: '187', cat: 'printer', name: 'Impresoras y Fabricación Digital' },
  { id: '146', cat: 'audio', name: 'Auriculares' },
  { id: '194', cat: 'notebook', name: 'Notebooks y PCs de Escritorio' },
  { id: '195', cat: 'network', name: 'Redes e Internet' },
  { id: '202', cat: 'tablet', name: 'Tablets y E-Readers' },
  { id: '1560', cat: 'console', name: 'Videojuegos, Consolas y Accesorios' },
  { id: '258', cat: 'tv', name: 'Televisores' },
  { id: '242', cat: 'ups', name: 'Protección de Energía (UPS y Reguladores)' },
  { id: '185', cat: 'camera', name: 'Cámaras, Webcams y Capturadoras' },
  { id: '1503', cat: 'projector', name: 'Proyectores y Soluciones Visuales' },
];
const NISSEI_PAGE_SIZE = 100;

async function nisseiGql(query) {
  const r = await httpText(NISSEI_GQL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }), timeout: 30000 });
  return JSON.parse(r.text);
}

async function scrapeNissei(report) {
  const src = 'nissei';
  const status = { source: SOURCES[src].name, url: SOURCES[src].url, reachable: false, rendered: true, method: 'Magento 2 GraphQL (/py/graphql); categoría Componentes de PC (id=316)', items_pc_parts: 0, total_seen: 0, offers_seen: 0, sellers_seen: 0, notes: [], error: null, categories: [], vendor: 'Nissei', currency_seen: ['PYG'], promotions_note: 'Promociones = descuento real regular_price>final_price; ver offer.is_offer.' };
  const out = [];
  // reachability
  try {
    const ping = await nisseiGql('{ products(search: "", pageSize: 1) { total_count } }');
    status.reachable = !!(ping && ping.data && ping.data.products);
    if (!status.reachable) status.error = 'GraphQL sin data.products';
  } catch (e) { status.error = `GraphQL inaccesible: ${e.message}`; status.notes.push(status.error); }
  if (!status.reachable && !OFFLINE) { report.sources[src] = status; return out; }

  for (const { id, cat, name } of NISSEI_CATEGORIES) {
    const catStatus = { category_id: id, name, mapped_category: cat, pages_scraped: 0, total_count: null, items: 0 };
    let currentPage = 1, totalPages = 1;
    const cacheName = `nissei-${id}.json`;
    const collected = [];
    do {
      const query = `{ products(filter: { category_id: { eq: "${id}" } }, pageSize: ${NISSEI_PAGE_SIZE}, currentPage: ${currentPage}) { total_count page_info { total_pages current_page } items { name sku url_key stock_status image { url } price_range { minimum_price { final_price { value currency } regular_price { value currency } discount { amount_off percent_off } } } } } }`;
      let data = null;
      try {
        if (OFFLINE) { /* rely on collected cache below */ }
        else { const res = await nisseiGql(query); data = res.data?.products || null; }
      } catch (e) { status.notes.push(`cat ${id} p${currentPage}: ${e.message}`); }
      if (!data) break;
      if (currentPage === 1) { catStatus.total_count = data.total_count ?? null; totalPages = data.page_info?.total_pages ?? 1; }
      const items = data.items || [];
      collected.push(...items);
      catStatus.pages_scraped++;
      currentPage++;
      if (!OFFLINE) await sleep(150);
    } while (currentPage <= totalPages);

    // cache + offline fallback
    if (!OFFLINE && collected.length) cacheWrite(cacheName, { total_count: catStatus.total_count, items: collected });
    let items = collected;
    if (OFFLINE || items.length === 0) {
      const cached = cacheRead(cacheName);
      if (cached) { try { items = JSON.parse(cached).items || []; catStatus.total_count = JSON.parse(cached).total_count ?? catStatus.total_count; } catch {} }
    }

    for (const p of items) {
      const mp = p.price_range?.minimum_price || {};
      const finalP = mp.final_price?.value ?? null;
      const regP = mp.regular_price?.value ?? null;
      const currency = mp.final_price?.currency || mp.regular_price?.currency || 'PYG';
      const disc = mp.discount || {};
      const isOffer = (typeof disc.percent_off === 'number' && disc.percent_off > 0) || (regP != null && finalP != null && regP > finalP);
      const savings = isOffer && regP != null && finalP != null ? Math.round((regP - finalP) * 100) / 100 : (disc.amount_off ?? null);
      const discountPct = isOffer ? (typeof disc.percent_off === 'number' && disc.percent_off > 0 ? Math.round(disc.percent_off * 100) / 100 : (regP && finalP ? Math.round(((regP - finalP) / regP) * 10000) / 100 : null)) : null;
      const url_key = p.url_key || '';
      out.push({
        _src: 'nissei', _cat: cat, name_full: p.name || '',
        product_url: url_key ? NISSEI_BASE + url_key : NISSEI_BASE, image_url: p.image?.url || null,
        price_raw: finalP != null ? `${finalP} ${currency}` : null, price: finalP, currency,
        price_alt: null, sellers: [{ seller: 'Nissei', seller_url: NISSEI_BASE, price: finalP, currency, offer: isOffer }],
        vendor: 'Nissei', sku: p.sku || null,
        availability: p.stock_status === 'IN_STOCK' ? 'disponible' : (p.stock_status ? 'sin stock' : 'desconocida'),
        offer: { is_offer: isOffer, old_price: isOffer ? regP : null, old_currency: isOffer ? currency : null, discount_pct: discountPct, savings: savings, badge: isOffer ? 'Promoción' : null },
      });
    }
    catStatus.items = items.length; status.total_seen += items.length;
    status.categories.push(catStatus);
  }
  status.items_pc_parts = out.length;
  status.offers_seen = out.filter(o => o.offer?.is_offer).length;
  status.sellers_seen = out.length; // Nissei es el vendedor
  report.sources[src] = status;
  return out;
}

/* ---- Source 3: Vinader Computación (sitio; React SPA + /productos.json) ---- */
async function scrapeVinaderWww(report) {
  const src = 'vinader_www';
  const status = { source: SOURCES[src].name, url: SOURCES[src].url, reachable: false, rendered: true, method: 'SPA React/Vite detectado; JSON público /productos.json', items_pc_parts: 0, total_seen: 0, offers_seen: 0, sellers_seen: 0, notes: [], error: null, vendor: 'Vinader Computación', currency_seen: ['PYG'], platform: null, wp_json_checked: true };
  const out = [];
  const cacheName = 'vinader-www-productos.json';
  let arr = null;
  // platform detection
  try {
    const home = await httpText(SOURCES[src].url, { timeout: 30000 });
    status.reachable = home.status === 200;
    const html = home.text || '';
    status.platform = /wp-content|wp-json/i.test(html) ? 'wordpress' : (/id="root"/i.test(html) ? 'spa-react-vite' : (/id="app"/i.test(html) ? 'spa' : 'unknown'));
    // confirm no WordPress REST
    try { const wp = await httpText(SOURCES[src].url + 'wp-json/', { timeout: 15000 }); status.notes.push(`GET /wp-json/ -> HTTP ${wp.status}, content-type ${wp.headers?.get?.('content-type') || '?'} (no es WP REST si devuelve la SPA).`); } catch { status.notes.push('GET /wp-json/ falló.'); }
    // try WooCommerce public APIs (report honestly)
    for (const p of ['wp-json/wc/store/v1/products?per_page=1', 'wp-json/wc/v3/products?per_page=1']) {
      try { const w = await httpText(SOURCES[src].url + p, { timeout: 15000 }); status.notes.push(`GET /${p} -> HTTP ${w.status} ${w.text.slice(0, 60).replace(/\s+/g, ' ')}…`); } catch (e) { status.notes.push(`GET /${p} falló: ${e.message}`); }
    }
  } catch (e) { status.error = `Home inaccesible: ${e.message}`; status.notes.push(status.error); }

  try {
    if (OFFLINE) { const c = cacheRead(cacheName); if (c) arr = JSON.parse(c); }
    else {
      const r = await httpText(SOURCES[src].url + 'productos.json', { timeout: 45000 });
      if (r.status === 200) { arr = JSON.parse(r.text); cacheWrite(cacheName, arr); }
      else status.notes.push(`GET /productos.json -> HTTP ${r.status}`);
    }
  } catch (e) { status.notes.push(`GET /productos.json falló: ${e.message}`); }
  if (!arr) { const c = cacheRead(cacheName); if (c) { try { arr = JSON.parse(c); status.notes.push('usando cache local de productos.json'); } catch {} } }

  if (Array.isArray(arr)) {
    status.reachable = true;
    status.total_seen = arr.length;
    // category histogram (real)
    const hist = {}; for (const p of arr) hist[p.categoria] = (hist[p.categoria] || 0) + 1;
    status.categories = Object.entries(hist).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    status.offers_seen = arr.filter(p => p.oferta).length;
    // Categorías PC + dispositivos/periféricos reales del catálogo de Vinader.
    const PC_SOURCE_CATS = new Set(['componentes', 'procesador', 'placa madre', 'placa de video', 'memoria ram', 'ssd', 'gabinete', 'cooler', 'fuente', 'pasta termica', 'almacenamiento']);
    const WW_DEVICE_CATS = { 'notebook': 'notebook', 'computadora': 'desktop', 'monitor': 'monitor', 'perifericos': 'peripheral', 'redes': 'network', 'impresora': 'printer', 'ups': 'ups', 'televisores': 'tv', 'tablets': 'tablet', 'celulares': 'phone' };
    for (const p of arr) {
      const srcCat = normalizeName(p.categoria || '');
      const name = typeof p.nombre === 'string' ? p.nombre : (p.nombre?.es || p.nombre?.pt || '');
      let mappedCat;
      if (PC_SOURCE_CATS.has(srcCat)) mappedCat = mapCategory(`${p.categoria || ''} ${name}`);
      else if (WW_DEVICE_CATS[srcCat]) mappedCat = refineDeviceCat(name, WW_DEVICE_CATS[srcCat]);
      else continue; // excluir consumibles (tóners, tintas) y categorías no tecnológicas
      if (!CATEGORIES.includes(mappedCat)) mappedCat = 'other';
      const price = typeof p.precio === 'number' ? p.precio : null;
      out.push({
        _src: 'vinader_www', _cat: mappedCat, name_full: name,
        product_url: `https://vinadercomputacion.com/#/producto/${p.id}`, image_url: p.imagen || null,
        price_raw: price != null ? `${price} PYG` : null, price, currency: 'PYG',
        sellers: [{ seller: 'Vinader Computación', seller_url: SOURCES[src].url, price, currency: 'PYG' }],
        vendor: 'Vinader Computación', sku: p.id || null, availability: 'desconocida',
        offer: { is_offer: !!p.oferta, old_price: p.precioAnterior ?? null, old_currency: p.oferta ? 'PYG' : null, discount_pct: null, savings: (p.oferta && p.precioAnterior != null && price != null) ? Math.round((p.precioAnterior - price) * 100) / 100 : null, badge: p.oferta ? 'Oferta' : null, until: p.ofertaHasta || null },
        extra_text: typeof p.descripcion === 'string' ? p.descripcion : '',
      });
    }
    status.items_pc_parts = out.length;
    if (out.length === 0) status.notes.push(`Fuente alcanzada y JSON público obtenido (${arr.length} productos reales), pero NINGÚN producto cae en categorías de componentes PC (${CATEGORIES.join(', ')}). Categorías reales: ${Object.keys(hist).join(', ')}. Sin ofertas activas (oferta=false).`);
  } else { status.notes.push('No se pudo obtener /productos.json.'); }
  report.sources[src] = status;
  return out;
}

/* ---- Source 4: Vinader Computación SPA Render (hash router, datos.js) ---- */
const VSPA_BASE = 'https://vinader-computacion.onrender.com';
const VSPA_SUBCAT_MAP = {
  'memoria ram': 'ram', 'ssd': 'storage', 'procesador': 'cpu', 'placa de video': 'gpu',
  'placa madre': 'mother', 'fuente': 'psu', 'gabinete': 'case', 'cooler': 'cooler',
};
async function scrapeVinaderSpa(report) {
  const src = 'vinader_spa';
  const status = { source: SOURCES[src].name, url: SOURCES[src].url, reachable: false, rendered: true, method: 'SPA hash router; catálogo local datos.js (PRODUCTOS)', items_pc_parts: 0, total_seen: 0, offers_seen: 0, sellers_seen: 0, notes: [], error: null, vendor: 'Vinader Computación', currency_seen: ['PYG'], router: 'hash (#/catalogo, #/producto/:id)', rendered_with_browser_if_needed: true };
  const out = [];
  const cacheName = 'vinader-spa-datos.js';
  let datosText = null;
  try {
    if (OFFLINE) datosText = cacheRead(cacheName);
    else {
      // Render (cold start) can be slow; retry once
      let r;
      try { r = await httpText(VSPA_BASE + '/datos.js', { timeout: 60000 }); }
      catch { await sleep(3000); r = await httpText(VSPA_BASE + '/datos.js', { timeout: 60000 }); }
      if (r.status === 200) { datosText = r.text; cacheWrite(cacheName, datosText); }
      else status.notes.push(`GET /datos.js -> HTTP ${r.status}`);
      // also confirm SPA index reachable
      try { const idx = await httpText(VSPA_BASE + '/', { timeout: 30000 }); status.notes.push(`GET / -> HTTP ${idx.status}; hash router; carga datos.js + app.js.`); } catch {}
    }
  } catch (e) { status.error = `datos.js inaccesible: ${e.message}`; status.notes.push(status.error); }
  if (!datosText) { const c = cacheRead(cacheName); if (c) datosText = c; }

  if (datosText) {
    status.reachable = true;
    // extract PRODUCTOS array robustly and import as ESM
    try {
      const m = datosText.match(/const\s+PRODUCTOS\s*=\s*(\[[\s\S]*?\])\s*;?\s*(?:$|\n)/);
      let arr = null;
      if (m) {
        const tmp = join(RAW, '_vspa-productos.mjs');
        writeFileSync(tmp, 'const PRODUCTOS = ' + m[1].replace(/;\s*$/, '') + ';\nexport { PRODUCTOS };\n');
        const mod = await import(pathToFileURL(tmp).href + '?t=' + Date.now());
        arr = mod.PRODUCTOS;
      }
      if (Array.isArray(arr)) {
        status.total_seen = arr.length;
        const hist = {}; for (const p of arr) hist[p.categoria] = (hist[p.categoria] || 0) + 1;
        status.categories = Object.entries(hist).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
        for (const p of arr) {
          if ((p.categoria || '') !== 'componentes') continue; // PC-parts only
          const sub = normalizeName(p.subcat || '');
          let cat = VSPA_SUBCAT_MAP[sub] || mapCategory(`${p.subcat || ''} ${p.nombre?.es || p.nombre?.pt || ''}`);
          if (!CATEGORIES.includes(cat)) cat = 'other';
          const name = typeof p.nombre === 'string' ? p.nombre : (p.nombre?.es || p.nombre?.pt || '');
          const price = typeof p.precio === 'number' ? p.precio : null;
          const specsText = p.specs ? Object.entries(p.specs).map(([k, v]) => `${k}: ${v}`).join(' · ') : '';
          out.push({
            _src: 'vinader_spa', _cat: cat, name_full: name,
            product_url: `${VSPA_BASE}/#/producto/${p.id}`, image_url: p.imagen || null,
            price_raw: price != null ? `${price} Gs` : null, price, currency: 'PYG',
            sellers: [{ seller: 'Vinader Computación', seller_url: SOURCES[src].url, price, currency: 'PYG' }],
            vendor: 'Vinader Computación', sku: p.id || null,
            availability: typeof p.stock === 'number' ? (p.stock > 0 ? `disponible (stock ${p.stock})` : 'sin stock') : 'desconocida',
            stock: typeof p.stock === 'number' ? p.stock : null,
            offer: { is_offer: false, old_price: null, old_currency: null, discount_pct: null, savings: null, badge: p.destacado ? 'Destacado' : null },
            extra_text: specsText, specs: p.specs || {}, subcat: p.subcat || null,
          });
        }
        status.items_pc_parts = out.length;
        if (out.length === 0) status.notes.push('Catálogo real obtenido pero sin productos en categoría componentes.');
      } else { status.notes.push('No se pudo extraer PRODUCTOS de datos.js.'); }
    } catch (e) { status.error = `Parseo datos.js falló: ${e.message}`; status.notes.push(status.error); }
  } else { status.notes.push('No se pudo obtener datos.js.'); }
  report.sources[src] = status;
  return out;
}

/* ----------------------------- assemble ---------------------------------- */
function assembleItem(raw, idx, fx) {
  const rawName = String(raw.name_full || '').trim();
  const name_full = decodeEntities(rawName).replace(/\s+/g, ' ').trim();
  const source = SOURCES[raw._src];
  const extra = `${raw.extra_text || ''} ${raw.specs ? Object.values(raw.specs).join(' ') : ''}`;
  const compat = parseCompat(`${name_full} ${extra}`);
  // refine category (dispositivos se especializan por nombre)
  let category = raw._cat || mapCategory(name_full);
  if (!CATEGORIES.includes(category)) category = 'other';
  category = refineDeviceCat(name_full, category);
  // ram slot hint
  const isNotebookRam = /notebook|so-?dimm|sodimm/i.test(`${name_full} ${extra}`);
  const brand = raw.vendor_brand || parseBrand(name_full);
  const vendor = raw.vendor || source.vendor || source.vendor_hint || (raw.sellers && raw.sellers[0]?.seller) || null;
  const bestVendor = (Array.isArray(raw.sellers) ? raw.sellers : []).filter(s => s && s.currency === 'USD' && typeof s.price === 'number' && s.seller).reduce((a, b) => (!a || b.price < a.price ? b : a), null);
  const vendorFinal = bestVendor ? bestVendor.seller : vendor;
  let price = typeof raw.price === 'number' && isFinite(raw.price) ? raw.price : null;
  let currency = raw.currency || null;
  // ComprasParaguai: precio de referencia = mediana de TODAS las ofertas de la ficha
  // (si son pares, el menor de los dos centrales). Solo si la lista de ofertas está completa.
  const usdPrices = (Array.isArray(raw.sellers) ? raw.sellers : [])
    .filter(s => s && s.currency === 'USD' && typeof s.price === 'number')
    .map(s => s.price).sort((a, b) => a - b);
  const metaOffers = raw._cp_meta && raw._cp_meta.ofertas;
  const medianPrice = usdPrices.length && (metaOffers == null || metaOffers === usdPrices.length)
    ? usdPrices[Math.floor((usdPrices.length - 1) / 2)] : null;
  if (raw._src === 'comprasparaguai' && medianPrice != null) { price = medianPrice; currency = 'USD'; }
  const price_usd_approx = toUSD(price, currency, fx);
  const offer = raw.offer || { is_offer: false, old_price: null, old_currency: null, discount_pct: null, savings: null, badge: null };
  // normalize discount_pct if missing
  if (offer.is_offer && offer.discount_pct == null && offer.old_price != null && price != null && offer.old_price > price) {
    offer.discount_pct = Math.round(((offer.old_price - price) / offer.old_price) * 10000) / 100;
    offer.savings = Math.round((offer.old_price - price) * 100) / 100;
  }
  const gama = parseGama(category, name_full, brand, compat);
  const id = `${raw._src}-${slug(rawName).slice(0, 60)}-${slug(raw.sku || raw.product_url || String(idx)).slice(0, 24)}` || `${raw._src}-${idx}`;
  // compat status
  const known = [compat.socket, compat.ddr, compat.gb, compat.tb, compat.watts, compat.tdp, compat.length_mm, compat.form_factor, compat.storage_iface].filter(v => v != null && v !== false).length;
  const compat_status = known >= 2 ? 'inferida' : (known >= 1 ? 'parcial' : 'no_verificada');
  // Vendedores: solo nombres únicos (lo que usa la web), sin precios/URLs por oferta.
  const rawSellers = Array.isArray(raw.sellers) ? raw.sellers.map(s => s && (s.seller || s)).filter(Boolean) : [];
  const sellers = rawSellers.filter((v, i) => rawSellers.indexOf(v) === i);
  // Oferta más barata real (ComprasParaguai): vendedor + precio USD tal como lo muestra la fuente.
  const best_offer = bestVendor ? { seller: bestVendor.seller, price: bestVendor.price, currency: 'USD' } : null;
  const slimCompat = {};
  for (const k of ['socket', 'ram_type', 'ddr', 'gb', 'tb', 'watts', 'tdp', 'length_mm', 'form_factor', 'storage_iface', 'sata', 'nvme', 'sata_nvme_raw']) {
    if (compat[k] != null) slimCompat[k] = compat[k];
  }
  return {
    id, name_full,
    category, brand,
    specs: raw.specs && Object.keys(raw.specs).length ? raw.specs : undefined,
    gama: { line: gama.line, tier: gama.tier },
    vendor: vendorFinal, sellers, best_offer,
    ...(raw._src === 'comprasparaguai' ? { offers_count: raw.offers_count } : {}),
    source: raw._src, source_name: source.name,
    product_url: raw.product_url || source.url, image_url: raw.image_url || null,
    price_raw: raw.price_raw || (price != null ? `${price} ${currency || ''}`.trim() : null),
    price, currency,
    price_usd_approx,
    offer: offer.is_offer ? { is_offer: true, old_price: offer.old_price ?? null, old_currency: offer.old_currency ?? currency, discount_pct: offer.discount_pct ?? null, savings: offer.savings ?? null, badge: offer.badge ?? null, until: offer.until ?? null } : null,
    compat: slimCompat, compat_status, is_notebook_ram: isNotebookRam,
  };
}

/* ------------------------- price tertiles -------------------------------- */
function assignPriceLevels(items) {
  // comparison currency = USD approx. items without price_usd_approx excluded from tiering.
  const CMP = 'USD'; // normalized
  const withPrice = items.filter(i => typeof i.price_usd_approx === 'number' && isFinite(i.price_usd_approx) && i.price_usd_approx >= 0);
  function tertiles(list) {
    const sorted = list.map(i => i.price_usd_approx).sort((a, b) => a - b);
    if (sorted.length < 3) return { insufficient: true, n: sorted.length, cuts: null };
    // tertile boundaries (1/3, 2/3 quantiles)
    const q = (p) => { const idx = (sorted.length - 1) * p; const lo = Math.floor(idx), hi = Math.ceil(idx); return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo); };
    return { insufficient: false, n: sorted.length, cuts: [Math.round(q(1 / 3) * 100) / 100, Math.round(q(2 / 3) * 100) / 100], min: sorted[0], max: sorted[sorted.length - 1] };
  }
  const perCategory = {};
  for (const cat of CATEGORIES) perCategory[cat] = tertiles(withPrice.filter(i => i.category === cat));
  const global = tertiles(withPrice);
  const LEVELS = ['barato', 'intermedio', 'caro'];
  function levelFor(price, cuts) { if (!cuts) return null; if (price <= cuts[0]) return 'barato'; if (price <= cuts[1]) return 'intermedio'; return 'caro'; }
  // assign per-category level + global level
  const countsPerCategory = {}; const countsGlobal = { barato: 0, intermedio: 0, caro: 0, sin_nivel: 0 };
  for (const cat of CATEGORIES) countsPerCategory[cat] = { barato: 0, intermedio: 0, caro: 0, sin_nivel: 0, insufficient: perCategory[cat].insufficient, n: perCategory[cat].n, cuts: perCategory[cat].cuts };
  for (const it of items) {
    const pc = perCategory[it.category];
    const lvlCat = (typeof it.price_usd_approx === 'number' && !pc.insufficient) ? levelFor(it.price_usd_approx, pc.cuts) : null;
    const lvlGlob = (typeof it.price_usd_approx === 'number' && !global.insufficient) ? levelFor(it.price_usd_approx, global.cuts) : null;
    // formato compacto: c = nivel por categoría, g = nivel global
    it.price_level = { c: lvlCat, g: lvlGlob };
    if (countsPerCategory[it.category]) { if (lvlCat) countsPerCategory[it.category][lvlCat]++; else countsPerCategory[it.category].sin_nivel++; }
    if (lvlGlob) countsGlobal[lvlGlob]++; else countsGlobal.sin_nivel++;
  }
  return { comparison_currency: CMP, comparison_note: 'Nivel por tercios (tertiles) sobre precio normalizado a USD aprox.; NO es precio oficial. Categorías con <3 items con precio -> insufficient.', per_category: perCategory, global, counts_per_category: countsPerCategory, counts_global: countsGlobal, levels: { barato: 'Barato', intermedio: 'Intermedio', caro: 'Caro', sin_nivel: 'Sin nivel' } };
}

/* ------------------------------- main ------------------------------------ */
async function main() {
  const report = { generated_at: new Date().toISOString(), snapshot_date: SNAPSHOT_DATE, offline: OFFLINE, sources: {}, notes: [] };
  const fx = await loadFX(report);
  // Dataset anterior: sirve de red de seguridad si una fuente falla o devuelve menos
  // datos que antes (p. ej. ComprasParaguai responde 403/429). Nunca se publica un
  // catálogo incompleto borrando productos reales de la ejecución anterior.
  let prevItems = [];
  try { prevItems = JSON.parse(readFileSync(join(ROOT, 'datos.json'), 'utf8')).items || []; } catch {}

  const savedCp = prevItems.filter(it => it.source === 'comprasparaguai' && it.offers_count >= CP_MIN_OFFERS);
  const reuseCp = OFFLINE && savedCp.length > 0;
  if (reuseCp) {
    report.sources.comprasparaguai = { source: SOURCES.comprasparaguai.name, items_pc_parts: savedCp.length,
      notes: ['Modo offline: se conserva la última selección verificada de ComprasParaguai.'] };
  }
  const results = await Promise.allSettled([
    reuseCp ? [] : scrapeComprasParaguai(report),
    scrapeNissei(report),
    scrapeVinaderWww(report),
    scrapeVinaderSpa(report),
  ]);
  const rawItems = [];
  const srcOrder = ['comprasparaguai', 'nissei', 'vinader_www', 'vinader_spa'];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) rawItems.push(...r.value);
    else { const key = srcOrder[i]; report.sources[key] = report.sources[key] || { source: SOURCES[key].name, reachable: false, error: r.reason ? String(r.reason.message || r.reason) : 'unknown', notes: ['scraper falló'] }; report.notes.push(`${key}: ${r.reason?.message || r.reason}`); }
  });

  // assemble + dedupe
  const seen = new Set(); let items = reuseCp ? savedCp : [];
  rawItems.forEach((raw, idx) => {
    if (!raw.name_full || !raw.name_full.trim()) return;
    // excluir accesorios que no son la pieza en sí (cables, extensiones, soportes, brackets, adaptadores...)
    const ACC = /\bcable\b|extensi[oó]n\b|\bsoporte\b|\bbracket\b|\badaptador\b|\btornillo|\bclip\b|\bfunda\b|\bcarcasa\b.*\b(solo|only)\b/i;
    if (ACC.test(raw.name_full) && mapCategory(raw.name_full) !== 'psu') { /* drop accessory */ return; }
    const it = assembleItem(raw, idx, fx);
    // Accesorios obvios de dispositivos (fundas, cables, soportes, figuras…) no son el dispositivo.
    const DEV_ACC = /^(estuche|funda|protector|mochila|cable|adaptador|soporte|tr[ií]pod[eé]|accesorio|repuesto|coleccionable|caja coleccionable|figura|juguete|l[aá]mpara|base para)\b/i;
    if (!PC_CATS.has(it.category) && DEV_ACC.test(it.name_full) && !/\bcontrol\b|\bteclado\b|\bmouse\b/i.test(it.name_full)) return;
    const key = `${it.source}|${normalizeName(it.name_full)}|${it.price}|${it.currency}|${it.product_url}`;
    if (seen.has(key)) return; seen.add(key);
    items.push(it);
  });

  // Contar ofertas publicadas, no tiendas únicas. Una ficha puede cambiar desde el listado.
  items = items.filter(it => it.source !== 'comprasparaguai' ||
    (it.offers_count >= CP_MIN_OFFERS && it.price > 0));
  const cpStatus = report.sources.comprasparaguai;
  if (!OFFLINE && (!cpStatus?.reachable || cpStatus.incomplete || !items.some(it => it.source === 'comprasparaguai'))) {
    throw new Error('Lectura incompleta de ComprasParaguai; se conserva el catálogo anterior.');
  }

  // Red de seguridad: unir con la ejecución anterior los productos que esta vez no
  // aparecieron en una fuente (fallo, HTTP 403/429, paginación incompleta). Se
  // conservan las filas nuevas y se agregan solo las que faltan, sin duplicar.
  if (prevItems.length) {
    const itemKey = it => `${it.source}|${normalizeName(it.name_full)}|${it.product_url}`;
    const have = new Set(items.map(itemKey));
    const countsNow = {}, countsPrev = {};
    items.forEach(it => { countsNow[it.source] = (countsNow[it.source] || 0) + 1; });
    prevItems.forEach(it => { countsPrev[it.source] = (countsPrev[it.source] || 0) + 1; });
    for (const src of srcOrder) {
      if (src === 'comprasparaguai') continue; // no reintroducir ofertas caducadas
      const prevCount = countsPrev[src] || 0, nowCount = countsNow[src] || 0;
      if (!prevCount || nowCount >= prevCount) continue;
      let added = 0;
      for (const old of prevItems) {
        if (old.source !== src) continue;
        const k = itemKey(old);
        if (have.has(k)) continue;
        have.add(k); items.push(old); added++;
      }
      if (added) report.notes.push(`${src}: esta ejecución devolvió ${nowCount} productos (antes ${prevCount}); se conservaron ${added} de la ejecución anterior para no perder catálogo.`);
    }
  }

  // Precio único por modelo: si el mismo modelo exacto existe en ComprasParaguai,
  // el precio mostrado es el de ComprasParaguai (oferta más barata). El precio original
  // de la tienda se conserva en price_original. Se comparan modelo y palabras del
  // nombre ignorando variantes de forma/estilo; colores distintos = modelos distintos.
  // Idioma del teclado en notebooks y teclados: solo si la fuente lo indica.
  for (const it of items) if (it.keyboard_layout === undefined && isKeyboardLike(it)) it.keyboard_layout = keyboardLayout(it.name_full);

  const XSTOP = new Set(['de', 'para', 'con', 'sin', 'el', 'la', 'y', 'e', 'a', 'o', 'en', 'the', 'and', 'of', 'com', 'sem', 'do', 'da', 'gamer', 'pc']);
  const COLORS = new Set(['negro', 'black', 'blanco', 'white', 'branco', 'preto', 'rojo', 'red', 'azul', 'blue', 'rosa', 'pink', 'verde', 'green', 'gris', 'grey', 'gray', 'plata', 'silver', 'snow', 'pitch', 'amarillo', 'yellow', 'naranja', 'orange', 'morado', 'purple', 'beige']);
  // Variantes de forma/estilo que no cambian el modelo (misma regla de equivalencia que la app).
  const VARIANT = new Set('mid tower full mesh panoramico airflow snow pitch hielo rgb argb led fan fans kit con sin base atx micro itx eatx mini tower gen ddr wifi bluetooth edicion version nuevo new'.split(' '));
  const parts = it => {
    const t = normalizeName(it.name_full).split(' ').filter(x => x && !XSTOP.has(x));
    return {
      models: new Set(t.filter(x => /\d/.test(x))),
      words: new Set(t.filter(x => !/\d/.test(x) && !COLORS.has(x) && !VARIANT.has(x) && x.length > 2)),
      colors: new Set(t.filter(x => COLORS.has(x))),
    };
  };
  const sameSet = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
  const modelCodes = p => [...p.models].filter(isModelCode);
  const crossMatch = (a, b) => {
    const pa = parts(a), pb = parts(b);
    if (a.category !== b.category) return false;
    // Mismo código de modelo real (2 en común o uno muy largo).
    const cb = new Set(modelCodes(pb));
    const shared = modelCodes(pa).filter(x => cb.has(x));
    if (shared.length >= 2 || shared.some(x => x.length >= 7)) return true;
    if (!pa.models.size || !sameSet(pa.models, pb.models) || !sameSet(pa.words, pb.words)) return false;
    if (pa.colors.size && pb.colors.size && !sameSet(pa.colors, pb.colors)) return false; // colores distintos => otro modelo
    return true;
  };

  // Copias del mismo modelo en ComprasParaguai: se conserva la ficha con MÁS ofertas
  // (desempate: menor precio) para que el enlace de cada producto abra la mejor ficha.
  const cpGroups = [];
  for (const it of items.filter(x => x.source === 'comprasparaguai')) {
    let g = cpGroups.find(g => g[0].category === it.category &&
      (normalizeName(g[0].name_full) === normalizeName(it.name_full) || crossMatch(g[0], it)));
    if (!g) { g = []; cpGroups.push(g); }
    g.push(it);
  }
  const cpKeep = new Set();
  let cpCopies = 0;
  for (const g of cpGroups) {
    const best = g.slice().sort((a, b) => b.offers_count - a.offers_count || a.price - b.price)[0];
    cpKeep.add(best.id); cpCopies += g.length - 1;
  }
  if (cpCopies) {
    items = items.filter(it => it.source !== 'comprasparaguai' || cpKeep.has(it.id));
    report.notes.push(`ComprasParaguai: ${cpCopies} copias del mismo modelo agrupadas; cada producto enlaza a la ficha con más ofertas.`);
  }

  const cpqCands = new Map(); // categoría -> candidatos ComprasParaguai
  for (const it of items) if (it.source === 'comprasparaguai' && it.best_offer) {
    const k = it.category; if (!cpqCands.has(k)) cpqCands.set(k, []); cpqCands.get(k).push(it);
  }
  let crossed = 0;
  for (const it of items) {
    if (it.source === 'comprasparaguai') continue;
    const ref = (cpqCands.get(it.category) || []).find(c => crossMatch(it, c));
    if (!ref) continue;
    it.price_original = { price: it.price, currency: it.currency, price_raw: it.price_raw, source: it.source_name, vendor: it.vendor };
    it.price = ref.price; it.currency = ref.currency || 'USD'; it.price_usd_approx = ref.price_usd_approx;
    it.price_raw = `US$ ${ref.best_offer.price} (menor oferta)`;
    it.vendor = ref.best_offer.seller; it.sellers = ref.sellers;
    it.price_ref = { source: 'comprasparaguai', product_url: ref.product_url };
    crossed++;
  }
  if (crossed) report.notes.push(`Precio unificado con ComprasParaguai: ${crossed} productos de Nissei/Vinader con el mismo modelo exacto en ComprasParaguai usan la oferta más barata de esa fuente (precio original en price_original).`);

  // Regla: todo producto debe existir en ComprasParaguai; los que no se encontraron se eliminan.
  const beforeDelete = items.length;
  items = items.filter(it => it.source === 'comprasparaguai' || it.price_ref);
  report.notes.push(`Regla ComprasParaguai: ${beforeDelete - items.length} productos sin coincidencia en ComprasParaguai fueron eliminados.`);

  // stable ids
  items.sort((a, b) => a.category.localeCompare(b.category) || normalizeName(a.name_full).localeCompare(normalizeName(b.name_full)));
  const idSeen = new Set();
  for (const it of items) { let id = it.id, n = 1; while (idSeen.has(id)) id = `${it.id}-${n++}`; idSeen.add(id); it.id = id; }

  const priceLevels = assignPriceLevels(items);

  // counts
  const perCategory = {}; for (const c of CATEGORIES) perCategory[c] = 0;
  const perSource = {}; const perVendor = {}; const currencies = {}; let offers = 0; let withPrice = 0;
  for (const it of items) {
    perCategory[it.category] = (perCategory[it.category] || 0) + 1;
    perSource[it.source] = (perSource[it.source] || 0) + 1;
    perVendor[it.vendor || '(sin vendedor)'] = (perVendor[it.vendor || '(sin vendedor)'] || 0) + 1;
    if (it.currency) currencies[it.currency] = (currencies[it.currency] || 0) + 1;
    if (it.offer?.is_offer) offers++;
    if (typeof it.price === 'number') withPrice++;
  }

  const dataset = {
    meta: {
      app: 'ArmaTuPC', title_es: 'Arma tu PC · Catálogo de componentes', vendor_primary: 'Vinader Computación',
      snapshot_date: SNAPSHOT_DATE, generated_at: new Date().toISOString(),
      language: 'es', currency_comparison: 'USD', fx,
      sources: Object.entries(SOURCES).map(([key, s]) => ({ key, ...s, status: report.sources[key] || null })),
      categories: CATEGORIES.map(c => ({ key: c, label_es: CATEGORY_ES[c] })),
      counts: { total: items.length, with_price: withPrice, offers, per_category: perCategory, per_source: perSource, per_vendor: perVendor, currencies },
      price_levels: priceLevels,
      honesty: [
        'Solo productos REALES de las 4 fuentes; no se inventan partes, precios, nombres, vendedores, ofertas ni URLs.',
        'Precio original + moneda siempre conservados; price_usd_approx es conversión APROXIMADA con tasa real no inventada (ver meta.fx); sin tasa => null.',
        'Fecha de snapshot disclosed; datos pueden haber cambiado en la fuente.',
        'gama.tier y compat_status son INFERIDOS del nombre/specs; "compatibilidad no verificada" cuando faltan datos; no reemplaza verificación del vendedor.',
        'Nivel de precio = tercios sobre USD aprox; categoría con <3 items con precio => insufficient.',
      ],
      notes: report.notes,
    },
    items,
  };

  writeFileSync(join(ROOT, 'datos.json'), JSON.stringify(dataset));
  writeFileSync(join(ROOT, 'datos.js'), `/* Generado por tools/scrape.mjs — snapshot ${SNAPSHOT_DATE}. Fallback file://. NO editar a mano. */\nwindow.DATOS = ${JSON.stringify(dataset)};\n`);
  writeFileSync(join(__dirname, 'scrape-report.json'), JSON.stringify(report, null, 2));

  console.log(JSON.stringify({ snapshot_date: SNAPSHOT_DATE, total: items.length, perCategory, perSource, perVendor, currencies, offers, withPrice, fx_available: fx.available, fx_source: fx.source, sources: Object.fromEntries(Object.entries(report.sources).map(([k, v]) => [k, { reachable: v.reachable, items_pc_parts: v.items_pc_parts, total_seen: v.total_seen, offers_seen: v.offers_seen, notes: v.notes?.length }])) }, null, 2));
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
