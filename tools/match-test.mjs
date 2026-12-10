import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(new URL('../datos.json', import.meta.url), 'utf8'));
const OFFER_STOP = new Set(('procesador processador cpu amd intel ryzen core placa mae madre video memoria ram gabinete case fuente fonte psu cooler refrigeracion refrigerador disipador ssd hdd disco solido sata nvme pci express gddr gamer gaming blanco negro white black rojo red azul blue rosa pink verde green rgb argb led fan fans kit con sin de para e com sem y and the a o hasta up base turbo frecuencia nucleos cores nuevo new version edicion micro atx itx eatx full mid tower mesh panoramico airflow snow pitch hielo v1 v2 v3 gen ddr wifi bluetooth ghz mhz rpm mm nm bits watts caja box').split(' '));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
function key(it) {
  const s = norm(it.name_full).replace(/\b(lga|am)\s?\d+\b/g, ' ');
  const anchors = [], words = [];
  for (const t of s.split(' ')) {
    if (!t) continue;
    if (/\d/.test(t)) {
      if (/^\d{1,2}$/.test(t)) continue;
      if (/^\d+(\.\d+)?(ghz|mhz|rpm|mm|nm|bits?)$/.test(t)) continue;
      if (it.category === 'cpu' && /^\d+mb$/.test(t)) continue;
      anchors.push(t);
    } else if (t.length > 2 && !OFFER_STOP.has(t)) words.push(t);
  }
  if (!anchors.length) return '';
  return it.category + '#' + norm(it.brand) + '#' + [...new Set(anchors)].sort().join('|') + '#' + [...new Set(words)].sort().join('|');
}
const cpq = d.items.filter(i => i.source === 'comprasparaguai');
const cpqKeys = new Set(cpq.map(key).filter(Boolean));
const others = d.items.filter(i => i.source !== 'comprasparaguai');
const matched = others.filter(i => cpqKeys.has(key(i)));
console.log('cpq', cpq.length, 'cpq keys', cpqKeys.size, 'otros', others.length, 'con match CPQ', matched.length);
const bySrc = {};
for (const i of matched) bySrc[i.source] = (bySrc[i.source] || 0) + 1;
console.log(bySrc);
console.log('sample matches:');
matched.slice(0, 8).forEach(i => console.log(' ', i.source, '|', i.name_full.slice(0, 70), '|', i.price, i.currency));
