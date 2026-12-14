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

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

/* ---------- base de datos compartida (en esta PC) ---------- */
mkdirSync(resolve(ROOT, 'data'), { recursive: true });
const db = new DatabaseSync(resolve(ROOT, 'data', 'history.db'));
db.exec(`CREATE TABLE IF NOT EXISTS history (
  id TEXT PRIMARY KEY, client_key TEXT NOT NULL, client_name TEXT NOT NULL,
  date TEXT, numero TEXT, total REAL, budget TEXT, updated_at TEXT
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_history_client ON history(client_key)');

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
    if (req.method !== 'GET' && req.method !== 'PUT' && req.method !== 'DELETE') return send(405, { Allow: 'GET, PUT, DELETE', 'Content-Type': 'text/plain' }, 'method not allowed');
    if (pathname.startsWith('/api/history')) return handleHistory(req, res, pathname, send);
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
