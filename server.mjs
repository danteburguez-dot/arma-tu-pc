#!/usr/bin/env node
/* Servidor HTTP para ArmaTuPC (sin dependencias propias).
 * Uso:  node server.mjs            (PORT=3000 por defecto)
 *       PORT=8080 node server.mjs
 * Base de datos: SQLite local (data/history.db) o Turso en la nube con
 * TURSO_DATABASE_URL y TURSO_AUTH_TOKEN.
 * Sirve solo los archivos públicos del sitio; bloquea dotfiles, tools/ y node_modules/.
 * Soporta ETag/304, gzip, HEAD y /healthz. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { extname, resolve, sep, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { hostname as osHostname } from 'node:os';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

// Carga .env.local (credenciales Turso + LOCAL_PRIMARY) si las variables no vienen del entorno.
try {
  const envPath = resolve(ROOT, '.env.local');
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].trim();
    }
  }
} catch {}
// Un archivo "servidor.txt" con la dirección del servidor central convierte esta PC en
// cliente (ej. contenido: "192.168.1.57:3000"). Es la forma simple de configurar cada PC.
try {
  if (!process.env.API_UPSTREAM) {
    const srvPath = resolve(ROOT, 'servidor.txt');
    if (existsSync(srvPath)) {
      const addr = readFileSync(srvPath, 'utf8').split(/\r?\n/).map(s => s.trim()).find(Boolean);
      if (addr) process.env.API_UPSTREAM = addr.includes('://') ? addr.replace(/\/+$/, '') : 'http://' + addr.replace(/\/+$/, '');
    }
  }
} catch {}

/* ---------- descubrimiento automático en la red local ---------- */
// El servidor se anuncia por broadcast UDP; los clientes lo encuentran solos, sin configurar nada.
const DISCOVER_PORT = Number(process.env.DISCOVER_PORT) || 3001;
const DISCOVER_ASK = 'VINADER_DISCOVER';
const DISCOVER_ANS = 'VINADER_SERVER';

let electionId = '';
function discoverServer(timeoutMs = 1000, ask = DISCOVER_ASK) {
  return new Promise(resolve => {
    let done = false;
    const sock = createSocket('udp4');
    const finish = v => { if (done) return; done = true; try { sock.close(); } catch {} resolve(v); };
    sock.on('message', (msg, rinfo) => {
      const m = String(msg).match(/^VINADER_SERVER:(\d+)$/);
      if (m) finish('http://' + rinfo.address + ':' + m[1]);
    });
    sock.on('error', () => finish(''));
    try {
      sock.bind(() => { sock.setBroadcast(true); sock.send(ask, DISCOVER_PORT, '255.255.255.255', () => {}); });
    } catch { finish(''); }
    setTimeout(() => finish(''), timeoutMs);
  });
}
let announceSock = null;
function announceServer() {
  if (announceSock) return;
  electionId = Date.now() + '-' + randomBytes(8).toString('hex');
  try {
    announceSock = createSocket('udp4');
    announceSock.on('message', (msg, rinfo) => {
      const ask = String(msg);
      if (ask === DISCOVER_ASK || (ask.startsWith('VINADER_ELECT:') && electionId < ask.slice(14))) {
        announceSock.send(DISCOVER_ANS + ':' + PORT, rinfo.port, rinfo.address);
      }
    });
    announceSock.on('error', () => {});
    announceSock.bind(DISCOVER_PORT, () => { try { announceSock.setBroadcast(true); } catch {} });
  } catch {}
}

/* ---------- base de datos: Turso (nube) o SQLite local ---------- */
const DATA_DIR = process.env.DATA_DIR || resolve(ROOT, 'data');
mkdirSync(DATA_DIR, { recursive: true });
const localDb = new DatabaseSync(resolve(DATA_DIR, 'history.db'));
const TURSO_URL = process.env.TURSO_DATABASE_URL || '';
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN || '';

// En el escritorio siempre hay un almacén por red; los almacenes intercambian datos vía Turso.
const WEB_MODE = process.env.WEB_MODE === '1';
const fixedUpstream = process.env.API_UPSTREAM || '';
let API_UPSTREAM = WEB_MODE ? '' : fixedUpstream || await discoverServer(1200);
let IS_CLIENT = !!API_UPSTREAM;
let LOCAL_PRIMARY = !WEB_MODE && !IS_CLIENT;
let cloud = null;        // cliente libsql hacia Turso (null si no hay conexión)
let cloudClient = null;  // cliente libsql persistente para sincronizar (LOCAL_PRIMARY)

// Todo el esquema va en una sola ida y vuelta a la nube (cada consulta suelta tarda bastante).
// history/entries llevan updated_at (para último-que-escribe-gana) y deleted_at (borrado lógico
// que se propaga en la sincronización en vez de borrar filas).
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY, client_key TEXT NOT NULL, client_name TEXT NOT NULL,
  date TEXT, numero TEXT, total REAL, budget TEXT, updated_at TEXT, deleted_at TEXT
)`,
  'CREATE INDEX IF NOT EXISTS idx_history_client ON history(client_key)',
  `CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, pass TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user', created_at TEXT, updated_at TEXT, deleted_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL
)`,
  { sql: 'DELETE FROM sessions WHERE expires_at < ?', args: [new Date().toISOString()] },
  `CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY, user_name TEXT NOT NULL, action TEXT NOT NULL, detail TEXT, at TEXT NOT NULL
)`,
  // Contador de números de presupuesto: se reserva de forma atómica para que
  // dos personas guardando a la vez nunca reciban el mismo número.
  `CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL)`,
  // Presencia de las PCs clientes conectadas al servidor (solo se usa en el servidor).
  `CREATE TABLE IF NOT EXISTS presencia (
  ip TEXT PRIMARY KEY, nombre TEXT, at TEXT
)`,
];

// Asegura columnas agregadas con el tiempo (para bases que ya existían).
const ENSURE = [
  ['history', 'user_name', 'TEXT'],
  ['history', 'updated_at', 'TEXT'],
  ['history', 'deleted_at', 'TEXT'],
  ['users', 'updated_at', 'TEXT'],
  ['users', 'deleted_at', 'TEXT'],
];
async function ensureCols(db, isCloud) {
  for (const [table, col, type] of ENSURE) {
    try {
      const has = isCloud
        ? (await db.execute(`SELECT * FROM ${table} LIMIT 1`)).columns.some(c => c === col)
        : db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col);
      if (!has) {
        const sql = `ALTER TABLE ${table} ADD COLUMN ${col} ${type}`;
        if (isCloud) await db.execute(sql); else db.exec(sql);
      }
    } catch { /* tabla inexistente todavía; se crea en SCHEMA */ }
  }
}

async function ensureSchemaOn(db, isCloud) {
  for (const s of SCHEMA) {
    if (typeof s === 'string') { if (isCloud) await db.execute(s); else localDb.exec(s); }
    else if (isCloud) await db.execute({ sql: s.sql, args: s.args });
    else localDb.prepare(s.sql).run(...s.args);
  }
  await ensureCols(db, isCloud);
}

// Instala el esquema local siempre (la app debe funcionar sin nube).
await ensureSchemaOn(localDb, false);

async function tryCloud() {
  if (cloudClient) return cloudClient;
  try {
    // Las conexiones a Turso no requieren el complemento nativo de SQLite del paquete.
    const { createClient } = /^(libsql|https?|wss?):/i.test(TURSO_URL) ? await import('@libsql/client/web') : await import('@libsql/client');
    const c = createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });
    await ensureSchemaOn(c, true); // comprueba la conexión y aplica el esquema
    cloudClient = c;
    cloud = c;
    return c;
  } catch (e) {
    return null;
  }
}
if (TURSO_URL && WEB_MODE) {
  await tryCloud();
  if (cloud) console.log(`Base de datos en la nube: ${TURSO_URL}`);
  else console.log('Sin conexión a la nube: la app abre igual. Los cambios se enviarán cuando vuelva internet.');
}

// Con LOCAL_PRIMARY la base local es la fuente de verdad: siempre se lee y escribe local,
// y la nube se sincroniza en segundo plano (offline primero). Sin ella (web), la nube manda.
async function all(sql, ...args) { return (!WEB_MODE || !cloud) ? localDb.prepare(sql).all(...args) : (await cloud.execute({ sql, args })).rows; }
async function get(sql, ...args) { const rows = await all(sql, ...args); return rows[0] || null; }
async function run(sql, ...args) { if (!WEB_MODE || !cloud) localDb.prepare(sql).run(...args); else await cloud.execute({ sql, args }); }

// Mismas columnas y misma regla de versión para SQLite, la LAN y Turso.
const historyFields = ['id', 'client_key', 'client_name', 'date', 'numero', 'total', 'budget', 'updated_at', 'user_name', 'deleted_at'];
const historyUpsert = `INSERT INTO history (${historyFields.join(',')}) VALUES (${historyFields.map(() => '?').join(',')})
  ON CONFLICT(id) DO UPDATE SET ${historyFields.slice(1).map(k => `${k}=excluded.${k}`).join(',')}
  WHERE COALESCE(excluded.updated_at, excluded.date, '') > COALESCE(history.updated_at, history.date, '')
    OR (COALESCE(excluded.updated_at, excluded.date, '') = COALESCE(history.updated_at, history.date, '')
        AND excluded.deleted_at IS NOT NULL AND history.deleted_at IS NULL)`;
const writeReplica = localDb.prepare(historyUpsert);
const readReplica = localDb.prepare('SELECT * FROM history WHERE id=?');
const mergeCounter = localDb.prepare(`INSERT INTO counters(name,value) VALUES ('presupuesto',?)
  ON CONFLICT(name) DO UPDATE SET value=MAX(value,excluded.value)`);
function historyValues(row) { return historyFields.map(k => row[k] ?? null); }
function version(row) { return (row.updated_at || row.date || '') + (row.deleted_at ? ':1' : ':0'); }
// Una sola secuencia (1, 2, 3...) para todos los vendedores. Al eliminar no se reacomoda.
async function nextBudgetNumber() {
  const name = 'presupuesto';
  if (!(await get('SELECT value FROM counters WHERE name = ?', name))) {
    const maxRow = await get(`SELECT COALESCE(MAX(CAST(numero AS INTEGER)), 0) AS m FROM history
      WHERE numero GLOB '[0-9]*'`);
    await run('INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT(name) DO NOTHING', name, Number(maxRow.m) || 0);
  }
  const row = await get(`INSERT INTO counters (name, value) VALUES (?, 1)
    ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value`, name);
  return String(row.value).padStart(3, '0'); // 3 dígitos: 1 → 001
}

/* ---------- sincronización local <-> nube (solo con LOCAL_PRIMARY) ---------- */
// Aplica una fila de la nube a la base local (último que escribe gana, por updated_at).
function mergeRowLocal(table, id, cloudRow, localRow) {
  const cu = String(cloudRow.updated_at || cloudRow.created_at || '');
  const lu = String(localRow ? (localRow.updated_at || localRow.created_at || '') : '');
  if (!localRow || !cu || cu > lu) {
    if (cloudRow.deleted_at) {
      localDb.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
    } else {
      const row = { ...cloudRow, updated_at: String(cloudRow.updated_at || cloudRow.created_at || '') };
      const cols = Object.keys(row).filter(c => c !== 'deleted_at');
      const sets = cols.map(c => `${c} = ?`).join(', ');
      const vals = cols.map(c => row[c]);
      localDb.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
        ON CONFLICT(id) DO UPDATE SET ${sets}`).run(...vals, ...vals);
    }
  }
}

async function syncCloudOnce() {
  if (!LOCAL_PRIMARY || !TURSO_URL) return;
  let c = cloudClient;
  if (!c) { c = await tryCloud(); }
  if (!c) return; // sin conexión: reintenta en la próxima pasada
  try {
    // 1) bajar cambios de la nube a local (history y users)
    const hist = (await c.execute('SELECT * FROM history')).rows;
    const remoteHistory = new Map(hist.map(r => [r.id, r]));
    for (const r of hist) writeReplica.run(...historyValues(r));

    // 2) subir cambios locales a la nube (filas con updated_at más nuevo que el remoto)
    for (const lr of localDb.prepare('SELECT * FROM history').all()) {
      const rr = remoteHistory.get(lr.id);
      if (!rr || version(lr) > version(rr)) await c.execute({sql: historyUpsert, args: historyValues(lr)});
    }
    const users = (await c.execute('SELECT * FROM users')).rows;
    for (const r of users) mergeRowLocal('users', r.id, r, localDb.prepare('SELECT * FROM users WHERE id = ?').get(r.id));
    for (const lr of localDb.prepare('SELECT * FROM users').all()) {
      const rr = users.find(x => x.id === lr.id);
      const lu = String(lr.updated_at || lr.created_at || '');
      const ru = String(rr ? (rr.updated_at || rr.created_at || '') : '');
      if (lr.deleted_at) { await c.execute({ sql: 'DELETE FROM users WHERE id = ?', args: [lr.id] }); localDb.prepare('DELETE FROM users WHERE id = ?').run(lr.id); }
      else if (!rr || !ru || lu > ru) {
        const cols = Object.keys(lr).filter(k => k !== 'deleted_at');
        await c.execute({
          sql: `INSERT INTO users (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
            ON CONFLICT(id) DO UPDATE SET ${cols.map(k => `${k} = excluded.${k}`).join(', ')}`,
          args: cols.map(k => lr[k]),
        });
      }
    }

    // 3) contador: conservar el mayor para no reutilizar números
    const lc = localDb.prepare('SELECT * FROM counters').all();
    const cc = (await c.execute('SELECT * FROM counters')).rows;
    for (const l of lc) {
      const r = cc.find(x => x.name === l.name);
      if (!r || Number(l.value) > Number(r.value)) {
        await c.execute({ sql: 'INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = MAX(value, excluded.value)', args: [l.name, l.value] });
      }
    }
    for (const r of cc) {
      const l = lc.find(x => x.name === r.name);
      if (!l || Number(r.value) > Number(l.value)) {
        localDb.prepare('INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET value = MAX(value, excluded.value)').run(r.name, r.value);
      }
    }
  } catch (e) {
    // Si la nube se cae a mitad de camino, se reintenta en la próxima pasada.
    if (cloudClient) { try { cloudClient.close(); } catch {} cloudClient = null; cloud = null; }
  }
}

const lastLog = new Map(); // evita registrar cada autoguardado del mismo presupuesto
async function logActivity(user, action, detail) {
  try { await run('INSERT INTO activity (id, user_name, action, detail, at) VALUES (?, ?, ?, ?, ?)', randomBytes(8).toString('hex'), user || '', action, detail || '', new Date().toISOString()); } catch {}
}

function hashPass(pw) { const salt = randomBytes(16).toString('hex'); return salt + ':' + scryptSync(pw, salt, 64).toString('hex'); }
function checkPass(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'), b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}
// En LOCAL_PRIMARY, antes de crear un admin local, trae los usuarios de la nube para
// no pisar la cuenta existente. Un cliente (IS_CLIENT) no crea usuarios: usa los del servidor.
async function ensureAdmin() {
  if ((await get('SELECT COUNT(*) AS n FROM users WHERE deleted_at IS NULL')).n) return;
  const u = process.env.ADMIN_USER || 'admin';
  const p = process.env.ADMIN_PASSWORD || randomBytes(6).toString('hex');
  const now = new Date().toISOString();
  await run('INSERT INTO users (id, username, pass, role, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
    randomBytes(8).toString('hex'), u, hashPass(p), 'admin', now, now);
  console.log(`\n>>> Usuario administrador creado: ${u} · contraseña: ${p}\n>>> Guardala y cambiala con ADMIN_USER / ADMIN_PASSWORD.\n`);
}
if (WEB_MODE) await ensureAdmin();
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
async function currentUser(req) {
  const token = parseCookies(req).vinader_session;
  if (!token) return null;
  const s = await get('SELECT * FROM sessions WHERE token = ?', token);
  if (!s || s.expires_at < new Date().toISOString()) return null;
  return (await get('SELECT id, username, role FROM users WHERE id = ? AND deleted_at IS NULL', s.user_id)) || null;
}
function secureCookie(req) { return /^https/.test(String(req.headers['x-forwarded-proto'] || '')) || process.env.SECURE_COOKIES === '1'; }

function readJson(req) {
  return new Promise(resolve => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 4e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}
const json = (send, status, obj) => send(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, JSON.stringify(obj));

// Se intercambia primero el índice; cada presupuesto distinto viaja por separado.
// Un corte a mitad de la copia deja filas completas y la próxima pasada continúa.
const replicaPath = '/api/replica/history';
const historyIndex = localDb.prepare('SELECT id,date,updated_at,deleted_at FROM history');
const counterValue = () => localDb.prepare("SELECT value FROM counters WHERE name='presupuesto'").get()?.value || 0;
function nextStamp(previous) {
  const at = new Date(Math.max(Date.now(), (Date.parse(previous) || 0) + 1)).toISOString();
  // Distingue ediciones del mismo milisegundo hechas en PCs diferentes.
  return at.slice(0, -1) + String(randomBytes(4).readUInt32BE()).padStart(10, '0') + 'Z';
}
function mergeAtHub(row) {
  const current = readReplica.get(row.id);
  if (current && version(row) <= version(current)) return current;
  if (!row.deleted_at && localDb.prepare('SELECT id FROM history WHERE numero=? AND id<>?').get(row.numero, row.id)) {
    const max = localDb.prepare('SELECT MAX(CAST(numero AS INTEGER)) AS n FROM history').get().n;
    row.numero = String(Math.max(max || 0, counterValue()) + 1).padStart(3, '0');
    row.budget = JSON.stringify({...JSON.parse(row.budget), numero: row.numero});
    row.updated_at = nextStamp(row.updated_at);
  }
  writeReplica.run(...historyValues(row));
  if (/^\d+$/.test(row.numero)) mergeCounter.run(Number(row.numero));
  return readReplica.get(row.id);
}
async function handleReplica(req, url, send) {
  if (!LOCAL_PRIMARY) return json(send, 404, {error: 'solo en el servidor local'});
  try {
    if (req.method === 'GET') {
      if (url.searchParams.has('id')) {
        const row = readReplica.get(url.searchParams.get('id'));
        return json(send, row ? 200 : 404, row || {});
      }
      return json(send, 200, {index: historyIndex.all().map(r => [r.id, version(r)]), counter: counterValue()});
    }
    if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) return json(send, 400, {error: 'se requiere JSON'});
    const {row, counter} = await readJson(req) || {};
    if (Number.isSafeInteger(counter) && counter >= 0) mergeCounter.run(counter);
    if (!row) return json(send, 200, {counter: counterValue()});
    if (typeof row.id !== 'string' || !row.id || typeof row.client_key !== 'string' ||
        typeof row.client_name !== 'string' || (!row.deleted_at && !JSON.parse(row.budget || '{}'))) {
      return json(send, 400, {error: 'presupuesto inválido'});
    }
    return json(send, 200, mergeAtHub(row));
  } catch { return json(send, 400, {error: 'no se pudo incorporar el presupuesto'}); }
}

let replicaReady = false;
let copying = null;
async function exchangeHistory(upstream) {
  async function request(path, body) {
    const response = await fetch(upstream + replicaPath + path, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(5000),
      headers: body ? {'Content-Type': 'application/json'} : {}, body: body && JSON.stringify(body)
    });
    if (!response.ok) throw new Error('réplica: HTTP ' + response.status);
    return response.json();
  }
  const snapshot = await request('');
  const remote = new Map(snapshot.index);
  if (counterValue() > snapshot.counter) await request('', {counter: counterValue()});
  mergeCounter.run(snapshot.counter);
  const ids = new Set([...remote.keys(), ...historyIndex.all().map(r => r.id)]);
  for (const id of ids) {
    const row = readReplica.get(id);
    const peer = remote.get(id);
    if (row && version(row) === peer) continue;
    const latest = !peer || (row && version(row) > peer)
      ? await request('', {row})
      : await request('?id=' + encodeURIComponent(id));
    writeReplica.run(...historyValues(latest));
  }
  replicaReady = true;
}
function copyHistory() {
  if (!IS_CLIENT) return Promise.resolve();
  if (!copying) copying = exchangeHistory(API_UPSTREAM).finally(() => { copying = null; });
  return copying;
}

async function handleAuth(req, res, pathname, send) {
  const url = new URL(req.url || '/', 'http://localhost');
  const user = await currentUser(req);
  if (pathname === '/api/me' && req.method === 'GET') return user ? json(send, 200, user) : json(send, 401, { error: 'no autenticado' });
  if (pathname === '/api/login' && req.method === 'POST') {
    const body = (await readJson(req)) || {};
    const row = await get('SELECT * FROM users WHERE lower(username) = lower(?) AND deleted_at IS NULL', String(body.username || '').trim());
    if (!row || !checkPass(String(body.password || ''), row.pass)) return json(send, 401, { error: 'Usuario o contraseña incorrectos' });
    const token = randomBytes(32).toString('hex');
    // Admin: 7 días. Vendedores: 24 horas.
    const days = row.role === 'admin' ? 7 : 1;
    await run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', token, row.id, new Date(Date.now() + days * 864e5).toISOString());
    await logActivity(row.username, 'Ingreso', 'Inició sesión');
    return send(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'Set-Cookie': `vinader_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${days * 86400}${secureCookie(req) ? '; Secure' : ''}` },
      JSON.stringify({ id: row.id, username: row.username, role: row.role }));
  }
  if (pathname === '/api/logout' && req.method === 'POST') {
    const token = parseCookies(req).vinader_session;
    if (token) await run('DELETE FROM sessions WHERE token = ?', token);
    return send(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'vinader_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' }, '{"ok":true}');
  }
  if (pathname === '/api/activity' && req.method === 'GET') {
    if (!user || user.role !== 'admin') return json(send, 403, { error: 'solo el administrador' });
    const who = url.searchParams.get('user') || '';
    // La actividad se conserva completa: no se borra ni se recorta.
    const rows = who
      ? await all('SELECT * FROM activity WHERE user_name = ? ORDER BY at DESC', who)
      : await all('SELECT * FROM activity ORDER BY at DESC');
    return json(send, 200, rows);
  }
  if (pathname === '/api/users') {
    if (!user || user.role !== 'admin') return json(send, 403, { error: 'solo el administrador' });
    if (req.method === 'GET') return json(send, 200, await all('SELECT id, username, role, created_at FROM users WHERE deleted_at IS NULL ORDER BY username'));
    if (req.method === 'POST') {
      const body = (await readJson(req)) || {};
      const name = String(body.username || '').trim(), pw = String(body.password || '');
      if (name.length < 3 || pw.length < 6) return json(send, 400, { error: 'Usuario de 3+ y contraseña de 6+ caracteres' });
      const now = new Date().toISOString();
      try {
        await run('INSERT INTO users (id, username, pass, role, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, NULL)',
          randomBytes(8).toString('hex'), name, hashPass(pw), body.role === 'admin' ? 'admin' : 'user', now, now);
      } catch { return json(send, 409, { error: 'Ese usuario ya existe' }); }
      await logActivity(user.username, 'Cuenta', `Creó la cuenta ${name} (${body.role === 'admin' ? 'administrador' : 'vendedor'})`);
      return json(send, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      if (id === user.id) return json(send, 400, { error: 'No podés borrar tu propio usuario' });
      await run('UPDATE users SET deleted_at = ?, updated_at = ? WHERE id = ?', new Date().toISOString(), new Date().toISOString(), id);
      await run('DELETE FROM sessions WHERE user_id = ?', id);
      await logActivity(user.username, 'Cuenta', 'Eliminó una cuenta de usuario');
      return json(send, 200, { ok: true });
    }
  }
  return json(send, 404, { error: 'ruta desconocida' });
}

async function handleHistory(req, res, pathname, send) {
  const url = new URL(req.url || '/', 'http://localhost');
  // Sin nube, la app sigue andando en local y sincroniza al volver internet.
  const user = await currentUser(req);
  const who = (user && user.username) || 'Sin sesión';
  try {
    if (pathname === '/api/history' && req.method === 'GET') {
      const folders = Object.create(null);
      for (const r of await all('SELECT * FROM history WHERE deleted_at IS NULL ORDER BY date DESC')) {
        const f = folders[r.client_key] = folders[r.client_key] || { name: r.client_name, entries: [] };
        f.name = r.client_name;
        f.entries.push({ id: r.id, date: r.date, numero: r.numero, total: r.total, user: r.user_name || '', budget: JSON.parse(r.budget || '{}') });
      }
      const hasRows = Object.keys(folders).length || await get('SELECT id FROM history LIMIT 1');
      return send(200, {'Content-Type':'application/json', 'Cache-Control':'no-store',
        'X-History-Initialized': hasRows ? '1' : '0'}, JSON.stringify(folders));
    }
    if (pathname === '/api/history/next-number' && req.method === 'POST') {
      return json(send, 200, { numero: await nextBudgetNumber() });
    }
    if (pathname === '/api/history/entry' && req.method === 'PUT') {
      const body = await readJson(req);
      const e = body && body.entry;
      if (!e || !e.id || !body.key) return json(send, 400, { error: 'entry y key son obligatorios' });
      const prevEntry = await get('SELECT id,updated_at FROM history WHERE id = ?', e.id);
      const author = (e.user && String(e.user).trim()) || who;
      // Número único dentro de la carpeta del usuario: si viene vacío o repetido, se reserva el siguiente.
      let numero = String(e.numero || '').trim();
      const used = async (n) => get(`SELECT id FROM history WHERE numero = ? AND id <> ?`, n, e.id);
      if (!numero || await used(numero)) {
        do { numero = await nextBudgetNumber(); } while (await used(numero));
      }
      await run(`INSERT INTO history (id, client_key, client_name, date, numero, total, budget, updated_at, user_name, deleted_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
        ON CONFLICT(id) DO UPDATE SET client_key = excluded.client_key, client_name = excluded.client_name,
          date = excluded.date, numero = excluded.numero, total = excluded.total, budget = excluded.budget,
          updated_at = excluded.updated_at, deleted_at = NULL`, // el autor se conserva: es quien creó el presupuesto
        e.id, body.key, body.name || '', e.date || '', numero, Number(e.total) || 0, JSON.stringify({...e.budget, numero}), nextStamp(prevEntry?.updated_at), author);
      if (!WEB_MODE && /^\d+$/.test(numero)) mergeCounter.run(Number(numero));
      if (IS_CLIENT) await copyHistory().catch(() => {});
      if (!lastLog.has(e.id) || Date.now() - lastLog.get(e.id) > 10 * 60 * 1000) {
        lastLog.set(e.id, Date.now());
        await logActivity(who, 'Presupuesto', `${prevEntry ? 'Actualizó' : 'Creó'} el presupuesto de ${body.name || 'sin cliente'} Nº ${numero} (${Math.round(Number(e.total) || 0).toLocaleString('es-PY')} Gs)`);
      }
      return json(send, 200, { ok: true, numero: IS_CLIENT ? readReplica.get(e.id).numero : numero });
    }
    if (pathname === '/api/history/entry' && req.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      const at = nextStamp((await get('SELECT updated_at FROM history WHERE id=?', id))?.updated_at);
      await run(`INSERT INTO history(id,client_key,client_name,updated_at,deleted_at) VALUES (?,'','',?,?)
        ON CONFLICT(id) DO UPDATE SET deleted_at=excluded.deleted_at,updated_at=excluded.updated_at`, id, at, at);
      if (IS_CLIENT) await copyHistory().catch(() => {});
      await logActivity(who, 'Presupuesto', 'Eliminó un presupuesto del historial');
      return json(send, 200, { ok: true });
    }
    if (pathname === '/api/history/folder' && req.method === 'DELETE') {
      const key = url.searchParams.get('key') || '';
      const at = nextStamp((await get('SELECT MAX(updated_at) AS stamp FROM history WHERE client_key=?', key)).stamp);
      await run('UPDATE history SET deleted_at=?, updated_at=? WHERE client_key=? AND deleted_at IS NULL', at, at, key);
      if (IS_CLIENT) await copyHistory().catch(() => {});
      await logActivity(who, 'Presupuesto', `Eliminó la carpeta de ${url.searchParams.get('key') || ''}`);
      return json(send, 200, { ok: true });
    }
    return json(send, 404, { error: 'ruta desconocida' });
  } catch (e) {
    return json(send, 500, { error: String((e && e.message) || e) });
  }
}

/* ---------- archivos estáticos ---------- */
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};
const BLOCKED_FIRST = new Set(['tools', 'node_modules', 'git', 'data']);
const BLOCKED_FILES = new Set(['package.json', 'package-lock.json', 'server.mjs']);
const gzCache = new Map();

function resolvePublic(urlPath) {
  let rel;
  try { rel = decodeURIComponent(urlPath); } catch { return null; }
  if (rel.includes('\0')) return null;
  rel = normalize(rel).replace(/^[/\\]+/, '');
  if (!rel) rel = 'index.html';
  const segs = rel.split(/[\\/]+/);
  if (segs.some(s => s.startsWith('.'))) return null;
  if (BLOCKED_FIRST.has(segs[0].toLowerCase())) return null;
  if (BLOCKED_FILES.has(segs[segs.length - 1].toLowerCase())) return null;
  const full = resolve(ROOT, rel);
  return full === ROOT || full.startsWith(ROOT + sep) ? full : null;
}

/* ---------- cliente: reenvía /api al servidor central ---------- */
function readRawBody(req) {
  return new Promise(resolve => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.alloc(0)));
  });
}
async function proxyToUpstream(req, res, send) {
  try {
    const target = API_UPSTREAM.replace(/\/+$/, '') + req.url;
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await readRawBody(req);
    const headers = {};
    for (const k of Object.keys(req.headers)) {
      if (k === 'host' || k === 'connection' || k === 'content-length') continue;
      headers[k] = req.headers[k];
    }
    const up = await fetch(target, { method: req.method, headers, body: body && body.length ? body : undefined, signal: AbortSignal.timeout(8000) });
    const outHeaders = { 'Content-Type': up.headers.get('content-type') || 'application/json' };
    const setCookie = up.headers.get('set-cookie');
    if (setCookie) outHeaders['Set-Cookie'] = setCookie;
    const buf = Buffer.from(await up.arrayBuffer());
    if (up.ok && req.url.split('?')[0] === '/api/history/next-number') {
      const n = Number(JSON.parse(buf).numero);
      if (Number.isSafeInteger(n)) mergeCounter.run(n);
    }
    res.writeHead(up.status, outHeaders);
    res.end(buf);
  } catch (e) {
    json(send, 502, { error: 'No se pudo contactar el servidor central (' + API_UPSTREAM + ')' });
  }
}

const server = createServer(async (req, res) => {
  const started = process.hrtime.bigint();
  const send = (status, headers, body) => {
    res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', ...headers });
    res.end(req.method === 'HEAD' ? undefined : body);
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    if (process.env.LOG !== '0') console.log(`${req.method} ${req.url} ${status} ${ms.toFixed(1)}ms`);
  };
  const { pathname } = new URL(req.url || '/', 'http://localhost');
  if (pathname.startsWith('/api/')) {
    // En modo cliente, todo /api va al servidor central (menos apagar la app local y el rol propio).
    if (pathname === replicaPath) return handleReplica(req, new URL(req.url, 'http://localhost'), send);
    const localHistory = replicaReady && pathname.startsWith('/api/history') && pathname !== '/api/history/next-number';
    if (IS_CLIENT && !localHistory && pathname !== '/api/shutdown' && pathname !== '/api/info') return proxyToUpstream(req, res, send);
    // El rol de ESTA instalación (cada PC responde el suyo, no el del servidor remoto).
    if (pathname === '/api/info' && req.method === 'GET') {
      let clientes = 0, clientesLista = [];
      if (LOCAL_PRIMARY && !IS_CLIENT) {
        try {
          clientesLista = await all('SELECT ip, nombre, at FROM presencia WHERE at > ? ORDER BY at DESC', new Date(Date.now() - 2 * 60 * 1000).toISOString());
          clientes = clientesLista.length;
        } catch {}
      }
      return json(send, 200, { rol: IS_CLIENT ? 'cliente' : (LOCAL_PRIMARY ? 'servidor' : 'web'), upstream: API_UPSTREAM || '', nube: !!cloud, clientes, clientesLista });
    }
    // Presencia: un cliente avisa que está conectado.
    if (pathname === '/api/heartbeat') {
      const url = new URL(req.url || '/', 'http://localhost');
      const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
      const nombre = url.searchParams.get('nombre') || '';
      await run('INSERT INTO presencia (ip, nombre, at) VALUES (?, ?, ?) ON CONFLICT(ip) DO UPDATE SET nombre = excluded.nombre, at = excluded.at', ip, nombre, new Date().toISOString());
      return json(send, 200, { ok: true });
    }
    // Lista de PCs clientes conectadas (solo administrador).
    if (pathname === '/api/clientes' && req.method === 'GET') {
      const user = await currentUser(req);
      if (!user || user.role !== 'admin') return json(send, 403, { error: 'solo el administrador' });
      const rows = await all('SELECT ip, nombre, at FROM presencia WHERE at > ? ORDER BY at DESC', new Date(Date.now() - 2 * 60 * 1000).toISOString());
      return json(send, 200, rows);
    }
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) return send(405, { Allow: 'GET, POST, PUT, DELETE', 'Content-Type': 'text/plain' }, 'method not allowed');
    if (pathname.startsWith('/api/history')) return handleHistory(req, res, pathname, send);
    if (pathname === '/api/me' || pathname === '/api/login' || pathname === '/api/logout' || pathname.startsWith('/api/users') || pathname.startsWith('/api/activity')) return handleAuth(req, res, pathname, send);
    // Cerrar la app: solo se acepta desde esta misma PC (nunca desde la web remota).
    if (pathname === '/api/shutdown' && req.method === 'POST') {
      const ip = String(req.socket.remoteAddress || '');
      if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip)) return json(send, 403, { error: 'solo desde esta PC' });
      json(send, 200, { ok: true });
      setTimeout(() => { console.log('Cerrando servidor por pedido de la app…'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); }, 250);
      return;
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain' }, 'method not allowed');
  if (pathname === '/healthz') return send(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, '{"ok":true}');
  const file = resolvePublic(pathname);
  if (!file) return send(404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'not found');
  try {
    let target = file;
    let info = await stat(file);
    if (info.isDirectory()) { target = resolve(file, 'index.html'); info = await stat(target); }
    const ext = extname(target).toLowerCase();
    const etag = `"${info.mtimeMs.toString(16)}-${info.size.toString(16)}"`;
    const cache = ext === '.html' ? 'no-cache' : (ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp' || ext === '.svg' || ext === '.woff2') ? 'public, max-age=86400' : 'public, max-age=300, must-revalidate';
    const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', ETag: etag, 'Cache-Control': cache, 'Last-Modified': new Date(info.mtimeMs).toUTCString() };
    if (req.headers['if-none-match'] === etag) return send(304, headers, '');
    let body = await readFile(target);
    if (/^(text\/|application\/(json|javascript))/.test(headers['Content-Type']) && body.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      const key = `${target}|${info.mtimeMs}|${info.size}`;
      let gz = gzCache.get(key);
      if (!gz) { gz = gzipSync(body, { level: 6 }); gzCache.set(key, gz); if (gzCache.size > 30) gzCache.delete(gzCache.keys().next().value); }
      headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding'; body = gz;
    }
    headers['Content-Length'] = body.length;
    send(200, headers, body);
  } catch {
    send(404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'not found');
  }
});

// Al incorporarse, recuperar primero la copia del almacén. Un servidor de una versión
// anterior sigue atendiendo por proxy hasta que también se actualice.
if (IS_CLIENT) await copyHistory().catch(() => {});
server.listen(PORT, HOST, () => {
  if (LOCAL_PRIMARY) announceServer();
  console.log(`ArmaTuPC en http://localhost:${PORT} (raíz: ${ROOT})`);
});

let missedBeats = 0;
async function maintainLan() {
  if (LOCAL_PRIMARY) {
    // Dos aperturas simultáneas (o dos redes que se vuelven a unir): permanece el
    // almacén más antiguo. El otro entrega su copia antes de seguir como cliente.
    const older = await discoverServer(700, 'VINADER_ELECT:' + electionId);
    if (!older) return;
    announceSock?.close();
    announceSock = null;
    LOCAL_PRIMARY = false;
    IS_CLIENT = true;
    API_UPSTREAM = older;
  }
  try {
    const beat = await fetch(API_UPSTREAM + '/api/heartbeat?nombre=' + encodeURIComponent(osHostname()), {signal: AbortSignal.timeout(2500)});
    if (!beat.ok) throw new Error('servidor no disponible');
    missedBeats = 0;
  } catch {
    if (fixedUpstream || ++missedBeats < 2) return;
    API_UPSTREAM = await discoverServer(900 + Math.random() * 500);
    missedBeats = 0;
    if (!API_UPSTREAM) {
      IS_CLIENT = false;
      LOCAL_PRIMARY = true;
      announceServer();
      return;
    }
  }
  await copyHistory();
}
function repeatAfter(task, delay, firstDelay = delay) {
  const tick = async () => {
    try { await task(); } catch (e) { console.warn(e.message); }
    setTimeout(tick, delay).unref();
  };
  setTimeout(tick, firstDelay).unref();
}
if (!WEB_MODE) {
  repeatAfter(maintainLan, 5000);
  repeatAfter(async () => {
    if (!LOCAL_PRIMARY) return;
    await syncCloudOnce();
    if (LOCAL_PRIMARY) await ensureAdmin();
  }, 30000, 0);
}

// Actualiza el catalogo desde la tienda en segundo plano (no frena el arranque).
// Como maximo cada 6 horas; se desactiva con CATALOG_SYNC=0.
const syncScript = resolve(ROOT, 'tools', 'import-vinader.mjs');
const syncMark = resolve(DATA_DIR, 'catalogo-sync.txt');
if (process.env.CATALOG_SYNC !== '0' && existsSync(syncScript)) {
  let lastSync = 0;
  try { lastSync = Number(readFileSync(syncMark, 'utf8')) || 0; } catch {}
  if (Date.now() - lastSync > 6 * 60 * 60 * 1000) {
    try { writeFileSync(syncMark, String(Date.now())); } catch {}
    const child = spawn(process.execPath, [syncScript], { cwd: ROOT, stdio: 'ignore', windowsHide: true, detached: true });
    child.unref();
    console.log('Actualizando el catalogo desde la tienda en segundo plano…');
  }
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log('\nCerrando servidor…'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
