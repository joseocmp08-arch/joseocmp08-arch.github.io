// Aplica las migraciones de migraciones/ que falten, en orden. Se ejecuta en cada despliegue (vercel.json).
// Nunca edites ni borres una migración ya aplicada: añade otra con fecha posterior.
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) { console.error('Falta DATABASE_URL: conecta la base de datos en Vercel (Storage).'); process.exit(1); }
const db = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
await db.connect();
await db.query('CREATE TABLE IF NOT EXISTS _migraciones (nombre TEXT PRIMARY KEY, aplicada TIMESTAMPTZ DEFAULT now())');
const hechas = new Set((await db.query('SELECT nombre FROM _migraciones')).rows.map((r) => r.nombre));
for (const f of readdirSync('migraciones').filter((f) => f.endsWith('.sql')).sort()) {
  if (hechas.has(f)) continue;
  await db.query('BEGIN');
  try { await db.query(readFileSync(`migraciones/${f}`, 'utf8')); await db.query('INSERT INTO _migraciones(nombre) VALUES($1)', [f]); await db.query('COMMIT'); console.log('Migración aplicada:', f); }
  catch (e) { await db.query('ROLLBACK'); console.error('Falló', f, e.message); process.exit(1); }
}
await db.end();
