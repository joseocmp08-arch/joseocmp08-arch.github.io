// Servidor local para probar sin Vercel: npm start → http://localhost:3000
// Sirve public/, pasa /api/... a app.mjs y usa una base de datos Postgres local en data/pg.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
if (!process.env.ADMIN_PASSWORD) { console.error('Falta ADMIN_PASSWORD (mira .env.example)'); process.exit(1); }

if (!process.env.DATABASE_URL) {
  const { NetlifyDB } = await import('@netlify/database-dev');
  const db = new NetlifyDB({ directory: path.join(ROOT, 'data', 'pg'), logger: () => {} });
  process.env.DATABASE_URL = await db.start();
  await db.applyMigrations(path.join(ROOT, 'migraciones'));
  // Para probar la agenda: si no hay horas, pone de 9:00 a 19:00 (hora de Colombia) los próximos 60 días
  const { rows } = await db.query('SELECT count(*)::int n FROM slots');
  if (!rows[0].n) {
    const tz = process.env.TZ; process.env.TZ = 'America/Bogota';
    const t = [];
    for (let d = 0; d < 60; d++) for (let h = 9; h <= 19; h++) { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); if (x > Date.now()) t.push(x.getTime()); }
    process.env.TZ = tz;
    await db.query('INSERT INTO slots(at) SELECT unnest($1::double precision[]) ON CONFLICT DO NOTHING', [t]);
  }
}
const { handle } = await import('./app.mjs');

const PAGES = { '/': 'index.html', '/agendar': 'agendar.html', '/privacidad': 'privacidad.html', '/panel': 'panel.html' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8' };

async function estatico(req, res, p) {
  // Solo en local: /agendar?nuevo olvida la sesión de este navegador para probar el formulario desde cero
  if (p === '/agendar' && req.url.includes('nuevo')) { res.writeHead(302, { 'Set-Cookie': 'sid=; Path=/; Max-Age=0', Location: '/agendar' }); return res.end(); }
  const file = path.join(PUBLIC, PAGES[p] || path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(PUBLIC) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); return res.end('No encontrado'); }
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  if (type === 'video/mp4') {
    const { size } = statSync(file);
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let start = 0, end = size - 1;
    if (r && (r[1] || r[2])) { if (r[1]) { start = +r[1]; if (r[2]) end = Math.min(end, +r[2]); } else start = Math.max(0, size - +r[2]); res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 }); }
    else res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size });
    return createReadStream(file, { start, end }).pipe(res);
  }
  let buf = await readFile(file);
  if (file.endsWith('index.html')) buf = Buffer.from(buf.toString().replace('__ORIGEN__', `http://${req.headers.host}`));
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' });
  res.end(buf);
}

http.createServer(async (req, res) => {
  try {
    const p = new URL(req.url, 'http://x').pathname;
    if (!p.startsWith('/api/')) return await estatico(req, res, p);
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    const r = await handle(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { ip: req.socket.remoteAddress });
    const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
    const cookies = r.headers.getSetCookie(); if (cookies.length) h['set-cookie'] = cookies;
    res.writeHead(r.status, h);
    res.end(Buffer.from(await r.arrayBuffer()));
  } catch (e) { console.error(e); res.writeHead(500); res.end('Error'); }
}).listen(process.env.PORT || 3000, () => console.log(`Listo en http://localhost:${process.env.PORT || 3000}`));
