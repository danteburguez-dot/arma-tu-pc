// Guardia de publicación: evita subir un catálogo incompleto o degradado.
// Falla (exit 1) si el total o una fuente importante cayeron demasiado.
import { readFileSync } from 'node:fs';

const path = new URL('../datos.json', import.meta.url);
const d = JSON.parse(readFileSync(path, 'utf8'));
const items = d.items || [];
const perSource = {};
for (const it of items) perSource[it.source] = (perSource[it.source] || 0) + 1;

const total = items.length;
const cpq = perSource.comprasparaguai || 0;
const nissei = perSource.nissei || 0;
const vinader = perSource.vinader_www || 0;
const unified = items.filter(i => i.price_original).length;

console.log(`total=${total} comprasparaguai=${cpq} nissei=${nissei} vinader=${vinader} unificados=${unified}`);

const problems = [];
// Catálogo espejo de la tienda oficial de Vinader.
if (total < 3000) problems.push(`total ${total} < 3000`);
if (vinader < 3000) problems.push(`Vinader ${vinader} < 3000`);
if (cpq) {
  if (cpq < 300) problems.push(`ComprasParaguai ${cpq} < 300`);
  const cpItems = items.filter(i => i.source === 'comprasparaguai');
  const invalid = cpItems.filter(i => !Number.isSafeInteger(i.offers_count) || i.offers_count < 3);
  if (invalid.length) problems.push(`${invalid.length} productos de ComprasParaguai sin 3 ofertas confirmadas`);
  if (new Set(cpItems.map(i => i.product_url)).size !== cpq) problems.push('Fichas duplicadas de ComprasParaguai');
  if (new Set(cpItems.map(i => i.id)).size !== cpq) problems.push('Identificadores duplicados de ComprasParaguai');
}
if (nissei && nissei < 20) problems.push(`Nissei ${nissei} < 20`);
if (items.filter(i => !i.name_full || !i.product_url).length) problems.push('hay productos sin nombre o URL');
const badNames = items.filter(i => /&(?:quot|amp|lt|gt|apos|#\d+|#x[0-9a-f]+);| {2,}|\uFFFD/i.test(i.name_full || ''));
if (badNames.length) problems.push(`${badNames.length} nomenclaturas contienen entidades HTML, espacios duplicados o caracteres inválidos`);
const notebookMixups = items.filter(i => i.category === 'notebook' && /mini\s*pc|mini computadora|mac mini|mac studio|\bimac\b|all[- ]in[- ]one|pc gamer|pc workstation|pc de escritorio|computadora de escritorio|thinkstation|kit de desarrollo nvidia jetson|^(malet[ií]n|mochila|bolso|funda|estuche|cooler|gabinete|case)\b/i.test(i.name_full || ''));
if (notebookMixups.length) problems.push(`${notebookMixups.length} mini-PC, PCs de escritorio o accesorios mal clasificados como notebook`);

if (problems.length) {
  console.error('NO PUBLICAR: ' + problems.join('; '));
  process.exit(1);
}
console.log('OK para publicar.');
