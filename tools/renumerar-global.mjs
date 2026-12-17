// Renumera todos los presupuesto en una sola secuencia (1, 2, 3…) en orden de fecha.
// Uso: node tools/renumerar-global.mjs          (solo muestra lo que haría)
//      node tools/renumerar-global.mjs --aplicar (lo guarda en la base de datos)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync(resolve(root, '.env.local'))) {
  for (const l of readFileSync(resolve(root, '.env.local'), 'utf8').split(/\r?\n/)) {
    const m = /^(\w+)=(.*)$/.exec(l); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const url = process.env.TURSO_DATABASE_URL, token = process.env.TURSO_AUTH_TOKEN;
if (!url) { console.error('Falta TURSO_DATABASE_URL (.env.local)'); process.exit(1); }
const { createClient } = await import('@libsql/client');
const db = createClient({ url, authToken: token });
const aplicar = process.argv.includes('--aplicar');

const rows = (await db.execute('SELECT id, numero, date, user_name, budget FROM history ORDER BY date ASC, CAST(numero AS INTEGER) ASC')).rows;
let n = 0;
const cambios = [];
for (const r of rows) {
  n++;
  const nuevo = String(n);
  let budget = {};
  try { budget = JSON.parse(r.budget || '{}'); } catch {}
  budget.numero = nuevo;
  cambios.push({ id: r.id, de: r.numero, a: nuevo, usuario: r.user_name, fecha: r.date, budget: JSON.stringify(budget) });
}
for (const c of cambios.slice(0, 200)) console.log(`${String(c.de).padStart(4)} -> ${String(c.a).padStart(4)}  ${c.usuario || ''}  ${c.fecha || ''}`);
console.log(`Total: ${cambios.length} presupuestos`);

if (!aplicar) { console.log('Prueba: no se guardó nada. Para aplicar usar --aplicar'); process.exit(0); }
const stmts = cambios.map(c => ({ sql: 'UPDATE history SET numero = ?, budget = ? WHERE id = ?', args: [c.a, c.budget, c.id] }));
stmts.push({ sql: "INSERT INTO counters (name, value) VALUES ('presupuesto', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", args: [n] });
await db.batch(stmts, 'write');
console.log('Aplicado. Próximo número:', n + 1);
