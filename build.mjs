// Prepara dist/ para Vercel: copia public/ y pone la dirección completa de la web en la imagen de vista previa (WhatsApp, Instagram).
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const origen = (process.env.ORIGEN || (host ? `https://${host}` : '')).replace(/\/$/, '');
rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/index.html', readFileSync('dist/index.html', 'utf8').replaceAll('__ORIGEN__', origen));
console.log(`dist listo${origen ? ` (${origen})` : ''}`);
