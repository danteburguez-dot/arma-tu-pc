#!/usr/bin/env node
/* tools/renumerar.mjs
 * Deja un único número de presupuesto por entrada en todo el historial.
 * Conserva el número de la entrada más antigua de cada grupo repetido y
 * renumera las demás en orden de fecha con la secuencia siguiente.
 * Uso:  node tools/renumerar.mjs         (muestra lo que haría, sin cambios)
 *       node tools/renumerar.mjs --aplicar
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const APPLY = process.argv.includes('--aplicar');

// Conexión: Turso desde .env.local, o SQLite local.
let env = {};
try {
  const raw = readFileSync(resolve(ROOT, '.env.local'), 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const i = line.indexOf('=');
    if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
} catch {}
let db = null, cloud = null;
if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) {
  const { createClient } = await import('@libsql/client');
  cloud = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
  console.log('Base: Turso (nube)');
} else {
  mkdirSync(resolve(ROOT, 'data'), { recursive: true });
  db = new DatabaseSync(resolve(ROOT, 'data', 'history.db'));
  console.log('Base: SQLite local');
}
const all = async (sql, ...args) => cloud ? (await cloud.execute({ sql, args })).rows : db.prepare(sql).all(...args);
const run = async (sql, ...args) => { if (cloud) await cloud.execute({ sql, args }); else db.prepare(sql).run(...args); };

const rows = await all('SELECT id, numero, date, client_name FROM history ORDER BY date ASC');
const norm = n => String(n == null ? '' : n).trim();
const seen = new Map(); // numero -> id que lo conserva
const cambios = [];
let max = 0;
for (const r of rows) {
  const n = norm(r.numero);
  if (/^\d+$/.test(n)) max = Math.max(max, Number(n));
  if (!n || seen.has(n)) cambios.push(r);
  else seen.set(n, r.id);
}
let siguiente = max + 1;
console.log(`Entradas: ${rows.length} · repetidas o sin número: ${cambios.length} · próximo número: ${siguiente}`);
let preview = siguiente;
for (const r of cambios.slice(0, 40)) console.log(`  ${r.id.slice(0, 14)}…  Nº ${norm(r.numero) || '(vacío)'}  ${r.client_name || ''}  →  Nº ${preview++}`);
if (cambios.length > 40) console.log(`  … y ${cambios.length - 40} más`);

if (!APPLY) {
  console.log('\nSin cambios. Ejecutá con --aplicar para renumerar.');
} else {
  for (const r of cambios) await run('UPDATE history SET numero = ? WHERE id = ?', String(siguiente++), r.id);
  await run(`INSERT INTO counters (name, value) VALUES ('presupuesto', ?)
    ON CONFLICT(name) DO UPDATE SET value = MAX(value, excluded.value)`, siguiente - 1);
  console.log(`\nRenumerados ${cambios.length}. Último número: ${siguiente - 1}.`);
}
