#!/usr/bin/env node
/* Servidor HTTP para ArmaTuPC (sin dependencias).
 * Uso:  node server.mjs            (PORT=3000 por defecto)
 *       PORT=8080 node server.mjs
 * Sirve solo los archivos públicos del sitio; bloquea dotfiles, tools/ y node_modules/.
 * Soporta ETag/304, gzip, HEAD y /healthz. */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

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
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain' }, 'method not allowed');
  const { pathname } = new URL(req.url || '/', 'http://localhost');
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
