// Prueba de dos procesos de escritorio, sin Turso y con bases y puertos independientes.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const temp = await mkdtemp(join(tmpdir(), 'vinader-replicas-'));
const port = 20000 + Math.floor(Math.random() * 20000);
const processes = new Map();
const path = fileURLToPath(new URL('../server.mjs', import.meta.url));
async function api(pc, route, method = 'GET', body) {
  const response = await fetch(`http://127.0.0.1:${port + pc}/api/${route}`, {
    method, headers: {'Content-Type': 'application/json'}, body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(3000)
  });
  assert.equal(response.status, 200, route);
  return response.json();
}
async function until(label, check) {
  const until = Date.now() + 45000;
  while (Date.now() < until) {
    try { if (await check()) return; } catch {}
    await delay(250);
  }
  throw new Error(label);
}
async function open(pc, role) {
  const child = spawn(process.execPath, [path], {stdio: 'ignore', env: {
    ...process.env, WEB_MODE: '0', API_UPSTREAM: '', TURSO_DATABASE_URL: '', TURSO_AUTH_TOKEN: '',
    CATALOG_SYNC: '0', DATA_DIR: join(temp, String(pc)), PORT: String(port + pc),
    DISCOVER_PORT: String(port + 2), HOST: '0.0.0.0'
  }});
  processes.set(pc, child);
  await until(`PC ${pc}: falta rol ${role}`, async () => (await api(pc, 'info')).rol === role);
}
async function close(pc) {
  const child = processes.get(pc);
  const done = once(child, 'exit');
  await api(pc, 'shutdown', 'POST');
  await done;
  processes.delete(pc);
}
const save = (pc, id, numero, total) => api(pc, 'history/entry', 'PUT', {
  key: 'prueba', name: 'Prueba', entry: {id, numero, total, budget: {numero}, date: new Date().toISOString()}
});
const entries = async pc => (await api(pc, 'history')).prueba?.entries || [];
try {
  await open(0, 'servidor');
  await save(0, 'a', '001', 60000);
  await open(1, 'cliente');
  assert.equal((await entries(1))[0].total, 60000);
  await save(1, 'b', '002', 90000);
  await until('falta presupuesto del cliente', async () => (await entries(0)).length === 2);
  await save(0, 'a', '001', 65000);
  await until('falta edición del servidor', async () => (await entries(1)).find(e => e.id === 'a')?.total === 65000);
  await close(0);
  await save(1, 'b', '002', 92000); // el cliente puede guardar durante el relevo
  await until('falta relevo automático', async () => (await api(1, 'info')).rol === 'servidor');
  assert.equal((await entries(1)).length, 2);
  await api(1, 'history/entry?id=a', 'DELETE');
  await save(1, 'b', '002', 95000);
  await open(0, 'cliente');
  assert.deepEqual((await entries(0)).map(e => [e.id, e.total]), [['b', 95000]]);
  assert.equal((await api(0, 'history/next-number', 'POST')).numero, '003');
  await api(0, 'history/folder?key=prueba', 'DELETE');
  await until('carpeta eliminada en ambas PCs', async () => !(await entries(1)).length);
  console.log('OK: alta, copia en disco, relevo sin internet, edición, retorno, numeración y bajas.');
} finally {
  await Promise.all([...processes.values()].map(async child => {
    if (child.exitCode !== null || child.signalCode) return;
    const done = once(child, 'exit');
    child.kill();
    await done;
  }));
  await rm(temp, {recursive: true, force: true});
}
