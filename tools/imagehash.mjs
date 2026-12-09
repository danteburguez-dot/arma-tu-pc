// Genera un índice de huellas visuales (aHash 64-bit + color promedio) de todas
// las imágenes de los productos, para la búsqueda por imagen en el navegador.
// Salida: imagehash.js con window.IMAGE_HASH = { "<id>": "<hash16>,<r>,<g>,<b>", ... }
import { readFileSync, writeFileSync } from 'node:fs';
import { Jimp } from 'jimp';

const DATA = JSON.parse(readFileSync(new URL('../datos.json', import.meta.url), 'utf8'));
const allItems = (DATA.items || []).filter(function (it) { return it && it.image_url; });

// Reutilizar huellas ya calculadas (mismo id) para no re-descargar todo.
const results = {};
try {
  const prev = readFileSync(new URL('../imagehash.js', import.meta.url), 'utf8');
  const m = prev.match(/window\.IMAGE_HASH=(\{.*\});/s);
  if (m) Object.assign(results, JSON.parse(m[1]));
} catch (e) { /* sin índice previo */ }
const items = allItems.filter(function (it) { return !results[it.id]; });
console.log('imágenes con huella previa:', Object.keys(results).length, '· a procesar ahora:', items.length, 'de', allItems.length);

function hashPixels(data, w, h) {
  // dHash 256-bit (gradiente) + color promedio
  const S = 16, gw = S + 1, gh = S;
  const gray = [];
  for (let by = 0; by < gh; by++) {
    for (let bx = 0; bx < gw; bx++) {
      const x0 = Math.floor(bx * w / gw), x1 = Math.max(x0 + 1, Math.floor((bx + 1) * w / gw));
      const y0 = Math.floor(by * h / gh), y1 = Math.max(y0 + 1, Math.floor((by + 1) * h / gh));
      let sum = 0, n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * w + x) * 4;
          sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          n++;
        }
      }
      gray.push(n ? sum / n : 0);
    }
  }
  let bits = 0n, idx = 0;
  for (let by = 0; by < gh; by++) {
    for (let bx = 0; bx < gw - 1; bx++) {
      if (gray[by * gw + bx] > gray[by * gw + bx + 1]) bits |= (1n << BigInt(idx));
      idx++;
    }
  }
  // color promedio
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
  }
  return {
    hash: bits.toString(16).padStart(64, '0'),
    r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n)
  };
}

async function fetchImage(url) {
  const ctrl = new AbortController();
  const t = setTimeout(function () { ctrl.abort(); }, 15000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const img = await Jimp.fromBuffer(buf);
    return img;
  } catch (e) {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function processOne(it) {
  const img = await fetchImage(it.image_url);
  if (!img || !img.bitmap) return null;
  const { width, height, data } = img.bitmap;
  if (!width || !height) return null;
  return { id: it.id, sig: hashPixels(data, width, height) };
}

let done = 0, failed = 0, idx = 0;
const CONCURRENCY = 8;

async function worker() {
  while (idx < items.length) {
    const it = items[idx++];
    const r = await processOne(it);
    if (r) { results[r.id] = r.sig.hash + ',' + r.sig.r + ',' + r.sig.g + ',' + r.sig.b; }
    else failed++;
    done++;
    if (done % 100 === 0) console.log('procesadas', done, '/', items.length, '· fallidas', failed);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

const out = 'window.IMAGE_HASH=' + JSON.stringify(results) + ';\n';
writeFileSync(new URL('../imagehash.js', import.meta.url), out);
console.log('LISTO. huellas:', Object.keys(results).length, '· fallidas:', failed);
