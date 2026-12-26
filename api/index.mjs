// Toda la API (/api/...) llega aquí por la regla de vercel.json. La lógica está en app.mjs.
import { handle } from '../app.mjs';

export default {
  fetch(req) {
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'desconocida';
    return handle(req, { ip });
  },
};
