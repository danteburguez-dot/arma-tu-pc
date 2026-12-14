#!/usr/bin/env node
/* Servidor HTTP para ArmaTuPC (sin dependencias).
 * Uso:  node server.mjs            (PORT=3000 por defecto)
 *       PORT=8080 node server.mjs
 * Sirve solo los archivos públicos del sitio; bloquea dotfiles, tools/ y node_modules/.
 * Soporta ETag/304, gzip, HEAD y /healthz. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { extname, resolve, sep, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

/* ---------- base de datos compartida (en esta PC) ---------- */
// DATA_DIR permite guardar la base en un disco en la nube montado (Render, Railway, VPS…).
const DATA_DIR = process.env.DATA_DIR || resolve(ROOT, 'data');
mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(resolve(DATA_DIR, 'history.db'));
db.exec(`CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY, client_key TEXT NOT NULL, client_name TEXT NOT NULL,
  date TEXT, numero TEXT, total REAL, budget TEXT, updated_at TEXT
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_history_client ON history(client_key)');
db.exec(`CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, pass TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user', created_at TEXT
)`);
db.exec(`CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL
)`);

function hashPass(pw) { const salt = randomBytes(16).toString('hex'); return salt + ':' + scryptSync(pw, salt, 64).toString('hex'); }
function checkPass(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'), b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}
if (!db.prepare('SELECT COUNT(*) AS n FROM users').get().n) {
  const u = process.env.ADMIN_USER || 'admin';
  const p = process.env.ADMIN_PASSWORD || randomBytes(6).toString('hex');
  db.prepare('INSERT INTO users (id, username, pass, role, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomBytes(8).toString('hex'), u, hashPass(p), 'admin', new Date().toISOString());
  console.log(`\n>>> Usuario administrador creado: ${u} · contraseña: ${p}\n>>> Guardala y cambiala con ADMIN_USER / ADMIN_PASSWORD.\n`);
}
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function currentUser(req) {
  const token = parseCookies(req).vinader_session;
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires_at < new Date().toISOString()) return null;
  return db.prepare('SELECT id, username, role FROM users WHERE id = ?').get(s.user_id) || null;
}
function secureCookie(req) { return /^https/.test(String(req.headers['x-forwarded-proto'] || '')) || process.env.SECURE_COOKIES === '1'; }

async function handleAuth(req, res, pathname, send) {
  const url = new URL(req.url || '/', 'http://localhost');
  const user = currentUser(req);
  if (pathname === '/api/me' && req.method === 'GET') return user ? json(send, 200, user) : json(send, 401, { error: 'no autenticado' });
  if (pathname === '/api/login' && req.method === 'POST') {
    const body = (await readJson(req)) || {};
    const row = db.prepare('SELECT * FROM users WHERE lower(username) = lower(?)').get(String(body.username || '').trim());
    if (!row || !checkPass(String(body.password || ''), row.pass)) return json(send, 401, { error: 'Usuario o contraseña incorrectos' });
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, row.id, new Date(Date.now() + 30 * 864e5).toISOString());
    return send(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
      'Set-Cookie': `vinader_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000${secureCookie(req) ? '; Secure' : ''}` },
      JSON.stringify({ id: row.id, username: row.username, role: row.role }));
  }
  if (pathname === '/api/logout' && req.method === 'POST') {
    const token = parseCookies(req).vinader_session;
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return send(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'vinader_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' }, '{"ok":true}');
  }
  if (pathname === '/api/users') {
    if (!user || user.role !== 'admin') return json(send, 403, { error: 'solo el administrador' });
    if (req.method === 'GET') return json(send, 200, db.prepare('SELECT id, username, role, created_at FROM users ORDER BY username').all());
    if (req.method === 'POST') {
      const body = (await readJson(req)) || {};
      const name = String(body.username || '').trim(), pw = String(body.password || '');
      if (name.length < 3 || pw.length < 6) return json(send, 400, { error: 'Usuario de 3+ y contraseña de 6+ caracteres' });
      try {
        db.prepare('INSERT INTO users (id, username, pass, role, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(randomBytes(8).toString('hex'), name, hashPass(pw), body.role === 'admin' ? 'admin' : 'user', new Date().toISOString());
      } catch { return json(send, 409, { error: 'Ese usuario ya existe' }); }
      return json(send, 200, { ok: true });
    }
    if (req.method === 'DELETE') {
      const id = url.searchParams.get('id') || '';
      if (id === user.id) return json(send, 400, { error: 'No podés borrar tu propio usuario' });
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      return json(send, 200, { ok: true });
    }
  }
  return json(send, 404, { error: 'ruta desconocida' });
}

function readJson(req) {
  return new Promise(resolve => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 4e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}
const json = (send, status, obj) => send(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, JSON.stringify(obj));

async function handleHistory(req, res, pathname, send) {
  const url = new URL(req.url || '/', 'http://localhost');
  if (!currentUser(req)) return json(send, 401, { error: 'Iniciá sesión para ver el historial compartido' });
  try {
    if (pathname === '/api/history' && req.method === 'GET') {
      const folders = {};
      for (const r of db.prepare('SELECT * FROM history ORDER BY date DESC').all()) {
        const f = folders[r.client_key] = folders[r.client_key] || { name: r.client_name, entries: [] };
        f.name = r.client_name;
        f.entries.push({ id: r.id, date: r.date, numero: r.numero, total: r.total, budget: JSON.parse(r.budget || '{}') });
      }
      return json(send, 200, folders);
    }
    if (pathname === '/api/history/entry' && req.method === 'PUT') {
      const body = await readJson(req);
      const e = body && body.entry;
      if (!e || !e.id || !body.key) return json(send, 400, { error: 'entry y key son obligatorios' });
      db.prepare(`INSERT INTO history (id, client_key, client_name, date, numero, total, budget, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET client_key = excluded.client_key, client_name = excluded.client_name,
          date = excluded.date, numero = excluded.numero, total = excluded.total, budget = excluded.budget, updated_at = excluded.updated_at`)
        .run(e.id, body.key, body.name || '', e.date || '', e.numero || '', Number(e.total) || 0, JSON.stringify(e.budget || {}), new Date().toISOString());
      return json(send, 200, { ok: true });
    }
    if (pathname === '/api/history/entry' && req.method === 'DELETE') {
      db.prepare('DELETE FROM history WHERE id = ?').run(url.searchParams.get('id') || '');
      return json(send, 200, { ok: true });
    }
    if (pathname === '/api/history/folder' && req.method === 'DELETE') {
      db.prepare('DELETE FROM history WHERE client_key = ?').run(url.searchParams.get('key') || '');
      return json(send, 200, { ok: true });
    }
    return json(send, 404, { error: 'ruta desconocida' });
  } catch (e) {
    return json(send, 500, { error: String((e && e.message) || e) });
  }
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.pdf': 'application/pdf', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2'
};
const BLOCKED_FIRST = new Set(['tools', 'node_modules', 'git']);
const BLOCKED_FILES = new Set(['package.json', 'package-lock.json', 'server.mjs']);
const gzCache = new Map(); // compresión en memoria: clave = ruta|mtime|tamaño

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
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) return send(405, { Allow: 'GET, POST, PUT, DELETE', 'Content-Type': 'text/plain' }, 'method not allowed');
    if (pathname.startsWith('/api/history')) return handleHistory(req, res, pathname, send);
    if (pathname === '/api/me' || pathname === '/api/login' || pathname === '/api/logout' || pathname.startsWith('/api/users')) return handleAuth(req, res, pathname, send);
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

server.listen(PORT, HOST, () => console.log(`ArmaTuPC en http://localhost:${PORT} (raíz: ${ROOT})`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log('\nCerrando servidor…'); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
