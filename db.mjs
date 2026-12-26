// Conexión a Postgres. En Vercel la da la base de datos conectada (DATABASE_URL); en local, dev.mjs.
import pg from 'pg';

let conn;
const pool = () => (conn ||= new pg.Pool({
  connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL,
  max: 3,
  ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL || process.env.POSTGRES_URL || '') ? false : { rejectUnauthorized: false },
}));
export const all = async (text, ...params) => (await pool().query(text, params)).rows;
export const get = async (text, ...params) => (await all(text, ...params))[0];
export const run = (text, ...params) => pool().query(text, params);
