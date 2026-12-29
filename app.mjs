// API de la landing y del panel. Se ejecuta como función de Vercel (api/index.mjs) y en local con dev.mjs.
// handle(request, { ip }) recibe una petición web estándar y devuelve una Response.
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { CANAL, CASES, CLAVE_PANEL, QUESTIONS as DEFAULT_QUESTIONS, TAGS, VSL } from './config.mjs';
import { computeMetrics } from './metrics.mjs';
import { all, get, run } from './db.mjs';

process.env.TZ ||= 'America/Bogota'; // hora de Joe, para agrupar las métricas por día
const HORA = 36e5;

// Preguntas de cualificación: las de config.mjs hasta que se editan desde el panel
let QUESTIONS = DEFAULT_QUESTIONS, qLeidas = 0;
async function cargarPreguntas() {
  if (Date.now() - qLeidas < 30e3) return; // cada instancia relee cada 30 s por si se editaron en otra
  const row = await get("SELECT value FROM settings WHERE key='questions'");
  QUESTIONS = row ? JSON.parse(row.value) : DEFAULT_QUESTIONS;
  qLeidas = Date.now();
}
const log = (lead, text) => run('INSERT INTO activity(lead_id,at,text) VALUES($1,$2,$3)', lead, Date.now(), text);

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const sha = (s) => createHash('sha256').update(s).digest('hex');
// ADMIN_PASSWORD de Vercel si existe; si no, la huella de config.mjs
function claveCorrecta(password) {
  const env = process.env.ADMIN_PASSWORD;
  if (env) return timingSafeEqual(Buffer.from(sha(password)), Buffer.from(sha(env)));
  const [sal, huella] = CLAVE_PANEL.split(':');
  return timingSafeEqual(scryptSync(password, sal, 32), Buffer.from(huella, 'hex'));
}

// Contador en la base de datos: funciona aunque Vercel reparta las peticiones entre varias instancias
async function limit(key, max, ms) {
  const now = Date.now();
  const { n } = await get(`INSERT INTO hits(key,n,until) VALUES($1,1,$2)
    ON CONFLICT(key) DO UPDATE SET n = CASE WHEN hits.until < $3 THEN 1 ELSE hits.n + 1 END, until = CASE WHEN hits.until < $3 THEN $2 ELSE hits.until END
    RETURNING n`, key, now + ms, now);
  if (n > max) throw new Fail(429, 'Demasiados intentos. Espera un poco y vuelve a probar.');
}

async function body(req) {
  const s = await req.text();
  if (s.length > 60_000) throw new Fail(413, 'Demasiado grande');
  try { const o = JSON.parse(s || '{}'); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch {}
  throw new Fail(400, 'Datos no válidos');
}

// Lo propio de cada petición: cookies que llegan y cabeceras que salen
function contexto(req, ip) {
  const url = new URL(req.url);
  const cookies = Object.fromEntries((req.headers.get('cookie') || '').split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));
  const out = new Headers({ 'Cache-Control': 'no-store' });
  const secure = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const setCookie = (name, value, maxAge, same = 'Lax') => out.append('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=${same}; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
  return { req, url, ip: ip || 'local', cookies, out, setCookie };
}
const send = (c, data, status = 200) => { c.out.set('Content-Type', 'application/json; charset=utf-8'); return new Response(JSON.stringify(data), { status, headers: c.out }); };

const isAdmin = async (c) => { const t = c.cookies.adm; return !!t && !!(await get('SELECT 1 FROM admin_sessions WHERE hash=$1 AND expires>$2', sha(t), Date.now())); };
const sessionOf = async (c) => { const id = c.cookies.sid; return id ? get('SELECT * FROM sessions WHERE id=$1', id) : null; };
const leadOf = async (s) => (s?.lead_id ? get('SELECT * FROM leads WHERE id=$1', s.lead_id) : null);
async function needSession(c) { const s = await sessionOf(c); if (!s) throw new Fail(409, 'Recarga la página para continuar.'); return s; }
// Los videos son archivos de la web (public/): para cambiarlos se sustituyen y se vuelve a publicar
const cases = () => CASES.map((x) => ({ id: x.file, src: `/casos/${x.file}.mp4`, poster: `/casos/${x.file}.jpg`, title: x.title, quote: x.quote }));
const callOf = async (leadId) => (await get('SELECT at FROM slots WHERE lead_id=$1', leadId))?.at ?? null;
const cuando = (ms) => new Date(ms).toLocaleString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function sourceFrom(b) {
  const utm = String(b.utm || '').trim().slice(0, 60);
  if (utm) return utm.toLowerCase();
  try { const h = new URL(String(b.ref)).hostname.replace(/^www\./, ''); if (h && h !== String(b.host)) return h.slice(0, 60); } catch {}
  return 'directo';
}
async function publicState(s) {
  const lead = await leadOf(s);
  return {
    questions: QUESTIONS.map(({ id, label, type, options }) => ({ id, label, type, options: options?.map(({ v, t, stop }) => ({ v, t, ...(stop && { stop: true }) })) })),
    step: lead ? lead.step : null, unlocked: true, // la VSL ya no pide el filtro
    vsl: VSL ? { src: VSL, resume: lead && lead.vsl_max < 95 ? lead.vsl_sec : 0 } : null,
    cases: cases(), booked: lead ? await callOf(lead.id) : null, canal: CANAL,
    blocked: s?.blocked || (lead?.blocked ? 'dinero' : null), // 'edad' o 'dinero': no puede agendar
  };
}

// Limpia las preguntas que llegan del panel. Las opciones que no cambian de texto conservan su valor, así no se pierden las respuestas guardadas.
function cleanQuestions(list) {
  if (!Array.isArray(list) || !list.length || list.length > 15) throw new Fail(400, 'Pon entre 1 y 15 preguntas.');
  const ids = new Set();
  return list.map((x, i) => {
    const label = String(x?.label || '').trim().slice(0, 200);
    if (!label) throw new Fail(400, `La pregunta ${i + 1} está vacía.`);
    const id = /^[a-z0-9_-]{1,40}$/.test(x.id) && !ids.has(x.id) ? x.id : `p${randomBytes(4).toString('hex')}`;
    ids.add(id);
    const short = String(x.short || '').trim().slice(0, 30) || label.replace(/[*¿?¡!]/g, '').trim().slice(0, 30);
    if (x.type === 'text') return { id, label, short, type: 'text' };
    const old = QUESTIONS.find((o) => o.id === id);
    const opts = (Array.isArray(x.options) ? x.options : []).map((o) => ({ t: String(o?.t || '').trim().slice(0, 120), low: !!o?.low, stop: !!o?.stop })).filter((o) => o.t);
    if (opts.length < 2 || opts.length > 8) throw new Fail(400, `La pregunta «${short}» necesita entre 2 y 8 opciones.`);
    const vs = new Set();
    return { id, label, short, options: opts.map((o) => {
      let v = old?.options?.find((p) => p.t === o.t)?.v;
      if (!v || vs.has(v)) v = `o${randomBytes(4).toString('hex')}`;
      vs.add(v);
      return { v, t: o.t, ...(o.low && { low: true }), ...(o.stop && { stop: true }) };
    }) };
  });
}

const isLow = (answers) => QUESTIONS.some((x) => x.options?.find((o) => o.v === answers[x.id])?.low);
function leadView(l, call) {
  const answers = JSON.parse(l.answers);
  let reach;
  if (l.blocked) reach = `No puede agendar: ${l.blocked}`;
  else if (!l.completed) reach = `Filtro: se quedó en «${QUESTIONS[l.step]?.short ?? 'final'}»`;
  else if (!l.vsl_play) reach = 'Terminó el filtro, no le dio al play';
  else reach = `Vio la VSL al ${Math.round(l.vsl_max)} %`;
  return {
    id: l.id, created: l.created, updated: l.updated, email: l.email, phone: l.phone, name: l.name, tag: l.tag, notes: l.notes, followup: l.followup,
    source: l.source, completed: !!l.completed, call: call ?? null, vslPlay: !!l.vsl_play, vslMax: Math.round(l.vsl_max), reach,
    fit: l.blocked ? 'No agenda' : !l.completed ? 'Pendiente' : isLow(answers) ? 'Bajo' : 'Alto',
    answers: QUESTIONS.filter((x) => x.options).map((x) => ({ q: x.short, a: x.options.find((o) => o.v === answers[x.id])?.t || '' })),
    // Todas las preguntas, con su texto completo, para el briefing del panel
    respuestas: QUESTIONS.map((x) => ({ q: x.label.replaceAll('*', ''), a: x.options ? x.options.find((o) => o.v === answers[x.id])?.t || '' : answers[x.id] || '' })),
  };
}
const leadsView = async () => (await all('SELECT l.*, s.at AS call_at FROM leads l LEFT JOIN slots s ON s.lead_id=l.id ORDER BY l.created DESC')).map((l) => leadView(l, l.call_at));
const periodOf = (url) => { const d = Number(url.searchParams.get('days')); return [7, 30, 90].includes(d) ? d : 0; };
async function metrics(days) {
  let since = 0;
  if (days) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days + 1); since = d.getTime(); }
  return computeMetrics(await all('SELECT * FROM sessions WHERE created>=$1', since), days);
}

const csvCell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^\+\d+$/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };

const api = {
  'POST /api/state': async (c) => {
    const b = await body(c.req);
    let s = await sessionOf(c);
    if (!s) {
      const id = randomBytes(18).toString('base64url');
      await run('INSERT INTO sessions(id,created,source) VALUES($1,$2,$3)', id, Date.now(), sourceFrom(b));
      c.setCookie('sid', id, 180 * 86400);
      s = await get('SELECT * FROM sessions WHERE id=$1', id);
    }
    return send(c, await publicState(s));
  },
  'POST /api/open': async (c) => {
    const s = await needSession(c);
    await run('UPDATE sessions SET step=GREATEST(step,1) WHERE id=$1', s.id);
    return send(c, { ok: true });
  },
  'POST /api/contact': async (c) => {
    await limit(`c:${c.ip}`, 20, 6e5);
    const s = await needSession(c);
    if (s.blocked) return send(c, await publicState(s));
    const b = await body(c.req);
    const email = String(b.email || '').trim().toLowerCase();
    const phone = String(b.phone || '').replace(/[\s().-]/g, '').replace(/^00/, '+');
    if (!/^\+[1-9]\d{7,14}$/.test(phone) || (phone.startsWith('+57') && !/^\+57[36]\d{9}$/.test(phone)) || (phone.startsWith('+34') && !/^\+34[6-9]\d{8}$/.test(phone))) throw new Fail(400, 'Revisa el teléfono: parece que falta o sobra algún número.');
    if (email.length > 200 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(email)) throw new Fail(400, 'Revisa el correo: no parece completo.');
    const now = Date.now();
    let l = await get('SELECT * FROM leads WHERE email=$1', email);
    if (l) {
      if (l.phone !== phone) { await run('UPDATE leads SET phone=$1 WHERE id=$2', phone, l.id); await log(l.id, `Cambió el teléfono (antes ${l.phone})`); }
      else await log(l.id, 'Volvió a entrar en la landing');
      await run('UPDATE leads SET updated=$1 WHERE id=$2', now, l.id);
    } else {
      l = await get('INSERT INTO leads(created,updated,email,phone,source,consent_at) VALUES($1,$1,$2,$3,$4,$1) ON CONFLICT(email) DO UPDATE SET updated=$1 RETURNING *', now, email, phone, s.source);
      await log(l.id, 'Dejó teléfono y correo');
    }
    await run('UPDATE sessions SET lead_id=$1, step=GREATEST(step,$2), completed=GREATEST(completed,$3) WHERE id=$4', l.id, 2 + l.step, l.completed ? 1 : 0, s.id);
    return send(c, await publicState(await sessionOf(c)));
  },
  'POST /api/answer': async (c) => {
    const s = await needSession(c);
    const l = await leadOf(s);
    if (s.blocked || l?.blocked) return send(c, await publicState(s));
    if (!l) throw new Fail(409, 'Primero necesitamos tu teléfono y tu correo.');
    const b = await body(c.req);
    const i = QUESTIONS.findIndex((x) => x.id === b.id);
    if (i < 0 || i > l.step) throw new Fail(400, 'Pregunta no válida');
    const x = QUESTIONS[i];
    const value = String(b.value ?? '').trim().slice(0, 80);
    if (!value || (x.options && !x.options.some((o) => o.v === value))) throw new Fail(400, x.options ? 'Elige una opción.' : 'Escribe tu nombre para seguir.');
    // Respuesta que no deja agendar. Menor de edad: se borran sus datos y solo se recuerda en esta sesión.
    const opt = x.options?.find((o) => o.v === value);
    if (opt?.stop && x.id === 'edad') {
      await run('DELETE FROM leads WHERE id=$1', l.id);
      await run("UPDATE sessions SET blocked='edad' WHERE id=$1", s.id);
      return send(c, await publicState(await sessionOf(c)));
    }
    const answers = { ...JSON.parse(l.answers), [x.id]: value };
    const step = Math.max(l.step, i + 1); // avanza también al descartar: si Joe le quita el descarte, sigue desde la siguiente
    const done = step >= QUESTIONS.length;
    const now = Date.now();
    if (opt?.stop) {
      const motivo = `${x.short}: ${opt.t}`;
      await run("UPDATE leads SET answers=$1, step=$2, completed=coalesce(completed,$3), blocked=$4, tag='Descartado', updated=$5 WHERE id=$6", JSON.stringify(answers), step, done ? now : null, motivo, now, l.id);
      await run('UPDATE slots SET lead_id=NULL WHERE lead_id=$1', l.id);
      await log(l.id, `Descartado por el filtro (${motivo})`);
      return send(c, await publicState(await sessionOf(c)));
    }
    await run('UPDATE leads SET answers=$1, step=$2, completed=coalesce(completed,$3), name=$4, updated=$5 WHERE id=$6', JSON.stringify(answers), step, done ? now : null, x.id === 'nombre' ? value : l.name, now, l.id);
    await run('UPDATE sessions SET step=GREATEST(step,$1), completed=GREATEST(completed,$2) WHERE id=$3', 2 + step, done ? 1 : 0, s.id);
    if (done && !l.completed) await log(l.id, 'Terminó el filtro');
    return send(c, await publicState(await sessionOf(c)));
  },
  'GET /api/slots': async (c) => send(c, { slots: await all('SELECT id,at FROM slots WHERE lead_id IS NULL AND at>$1 ORDER BY at', Date.now() + 2 * HORA) }),
  'POST /api/book': async (c) => {
    await limit(`b:${c.ip}`, 20, 6e5);
    const s = await needSession(c);
    const l = await leadOf(s);
    if (s.blocked || l?.blocked) throw new Fail(403, 'Con tus respuestas no podemos agendar la llamada.');
    if (!l?.completed) throw new Fail(409, 'Antes de agendar, responde las preguntas.');
    const { id } = await body(c.req);
    const slot = await get('SELECT * FROM slots WHERE id=$1', Number(id) || 0);
    if (!slot || slot.at < Date.now() + 2 * HORA) throw new Fail(410, 'Esa hora ya no está disponible. Elige otra.');
    if (slot.lead_id === l.id) return send(c, { at: slot.at });
    const prev = await callOf(l.id);
    // Reserva solo si sigue libre: si dos personas la eligen a la vez, gana la primera
    const ok = await get('UPDATE slots SET lead_id=$1 WHERE id=$2 AND lead_id IS NULL RETURNING at', l.id, slot.id);
    if (!ok) throw new Fail(410, 'Alguien acaba de reservar esa hora. Elige otra.');
    await run('UPDATE slots SET lead_id=NULL WHERE lead_id=$1 AND id<>$2', l.id, slot.id);
    await run("UPDATE leads SET tag='Agendado', updated=$1 WHERE id=$2", Date.now(), l.id);
    await log(l.id, prev ? `Cambió la llamada al ${cuando(slot.at)} (antes ${cuando(prev)})` : `Agendó llamada: ${cuando(slot.at)}`);
    return send(c, { at: slot.at });
  },
  'POST /api/vsl': async (c) => {
    const s = await needSession(c);
    const l = await leadOf(s);
    const b = await body(c.req);
    const pct = Math.min(100, Math.max(0, Number(b.pct) || 0));
    const sec = Math.min(86400, Math.max(0, Number(b.sec) || 0));
    await run('UPDATE sessions SET vsl_play=1, vsl_max=GREATEST(vsl_max,$1) WHERE id=$2', pct, s.id);
    if (!l) return send(c, { ok: true });
    await run('UPDATE leads SET vsl_play=1, vsl_sec=CASE WHEN $1>=vsl_max THEN $2 ELSE vsl_sec END, vsl_max=GREATEST(vsl_max,$1), updated=$3 WHERE id=$4', pct, sec, Date.now(), l.id);
    if (!l.vsl_play) await log(l.id, 'Empezó a ver la VSL');
    for (const m of [50, 90]) if (l.vsl_max < m && pct >= m) await log(l.id, `Llegó al ${m} % de la VSL`);
    return send(c, { ok: true });
  },
  'POST /api/admin/login': async (c) => {
    await limit(`l:${c.ip}`, 8, 9e5); await limit('l:all', 60, 9e5);
    const { password } = await body(c.req);
    if (!claveCorrecta(String(password ?? '').trim().slice(0, 200))) throw new Fail(401, 'Contraseña incorrecta.');
    const t = randomBytes(32).toString('base64url');
    await run('DELETE FROM admin_sessions WHERE expires<$1', Date.now());
    await run('INSERT INTO admin_sessions VALUES($1,$2)', sha(t), Date.now() + 7 * 864e5);
    c.setCookie('adm', t, 7 * 86400, 'Strict');
    await run('DELETE FROM hits WHERE key=$1', `l:${c.ip}`);
    return send(c, { ok: true });
  },
};

const admin = {
  'POST /api/admin/logout': async (c) => { await run('DELETE FROM admin_sessions WHERE hash=$1', sha(c.cookies.adm || '')); c.setCookie('adm', '', 0, 'Strict'); return send(c, { ok: true }); },
  'GET /api/admin/metrics': async (c) => send(c, await metrics(periodOf(c.url))),
  'GET /api/admin/leads': async (c) => send(c, { leads: await leadsView(), tags: TAGS }),
  'GET /api/admin/media': async (c) => send(c, { vsl: VSL || null, cases: cases() }),
  'GET /api/admin/leads.csv': async (c) => {
    const L = await leadsView();
    const head = ['Fecha', 'Nombre', 'Teléfono', 'Correo', 'Etiqueta', 'Encaje', 'Llamada', 'Hasta dónde llegó', 'VSL %', 'Follow-up', 'Origen', ...QUESTIONS.filter((x) => x.options).map((x) => x.short), 'Notas'];
    const rows = L.map((l) => [new Date(l.created).toLocaleString('es-CO'), l.name, l.phone, l.email, l.tag, l.fit, l.call ? cuando(l.call) : '', l.reach, l.vslMax, l.followup, l.source, ...l.answers.map((a) => a.a), l.notes]);
    return new Response('\ufeff' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="contactos.csv"', 'Cache-Control': 'no-store' } });
  },
  'GET /api/admin/slots': async (c) => send(c, { slots: await all('SELECT s.id, s.at, l.id AS "lead", l.name, l.phone, l.email FROM slots s LEFT JOIN leads l ON l.id=s.lead_id WHERE s.at>$1 ORDER BY s.at', Date.now() - 12 * HORA) }),
  'POST /api/admin/slots': async (c) => {
    const { times } = await body(c.req);
    const ok = [...new Set((Array.isArray(times) ? times : []).map(Number))].filter((t) => Number.isInteger(t) && t > Date.now() && t < Date.now() + 400 * 24 * HORA);
    if (!ok.length) throw new Fail(400, 'No hay horas válidas para añadir. Revisa que sean futuras.');
    if (ok.length > 500) throw new Fail(400, 'Son demasiadas horas de golpe. Añádelas por partes.');
    const r = await run('INSERT INTO slots(at) SELECT unnest($1::double precision[]) ON CONFLICT(at) DO NOTHING', ok);
    return send(c, { added: r.rowCount });
  },
  'GET /api/admin/questions': async (c) => send(c, { questions: QUESTIONS }),
  'PUT /api/admin/questions': async (c) => {
    const clean = cleanQuestions((await body(c.req)).questions);
    await run("INSERT INTO settings(key,value) VALUES('questions',$1) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify(clean));
    QUESTIONS = clean; qLeidas = Date.now();
    return send(c, { questions: QUESTIONS });
  },
};

async function adminLead(c, id) {
  const l = await get('SELECT * FROM leads WHERE id=$1', id);
  if (!l) throw new Fail(404, 'Ese contacto ya no existe.');
  const method = c.req.method;
  if (method === 'GET') return send(c, { lead: leadView(l, await callOf(id)), activity: await all('SELECT at,text FROM activity WHERE lead_id=$1 ORDER BY at DESC, id DESC LIMIT 100', id) });
  if (method === 'DELETE') { await run('DELETE FROM leads WHERE id=$1', id); return send(c, { ok: true }); }
  if (method !== 'PATCH') throw new Fail(405, 'Método no permitido');
  const b = await body(c.req);
  if ('tag' in b) {
    if (!TAGS.includes(b.tag)) throw new Fail(400, 'Etiqueta no válida');
    if (b.tag !== l.tag) { await run('UPDATE leads SET tag=$1 WHERE id=$2', b.tag, id); await log(id, `Etiqueta: ${l.tag} → ${b.tag}`); }
    if (l.blocked && b.tag !== 'Descartado') { await run("UPDATE leads SET blocked='' WHERE id=$1", id); await log(id, 'Joe le quitó el descarte: ya puede agendar'); }
  }
  if ('notes' in b) await run('UPDATE leads SET notes=$1 WHERE id=$2', String(b.notes).slice(0, 5000), id);
  if ('followup' in b) {
    const f = String(b.followup);
    if (f && !/^\d{4}-\d{2}-\d{2}$/.test(f)) throw new Fail(400, 'Fecha no válida');
    await run('UPDATE leads SET followup=$1 WHERE id=$2', f, id);
  }
  return send(c, { lead: leadView(await get('SELECT * FROM leads WHERE id=$1', id), await callOf(id)) });
}

export async function handle(req, { ip } = {}) {
  const c = contexto(req, ip);
  try {
    const p = c.url.pathname;
    const key = `${req.method} ${p}`;
    const site = req.headers.get('sec-fetch-site');
    if (req.method !== 'GET' && site && !['same-origin', 'none'].includes(site)) throw new Fail(403, 'Origen no permitido');
    await cargarPreguntas();
    if (api[key]) return await api[key](c);
    if (!(await isAdmin(c))) throw new Fail(401, 'Sesión caducada. Vuelve a entrar.');
    if (admin[key]) return await admin[key](c);
    const lead = /^\/api\/admin\/leads\/(\d+)$/.exec(p);
    if (lead) return await adminLead(c, Number(lead[1]));
    const slot = /^\/api\/admin\/slots\/(\d+)$/.exec(p);
    if (slot && req.method === 'DELETE') {
      const x = await get('SELECT * FROM slots WHERE id=$1', Number(slot[1]));
      if (x) { await run('DELETE FROM slots WHERE id=$1', x.id); if (x.lead_id) await log(x.lead_id, `Joe quitó la hora de su llamada (${cuando(x.at)})`); }
      return send(c, { ok: true });
    }
    throw new Fail(404, 'No encontrado');
  } catch (e) {
    if (!(e instanceof Fail)) console.error(e);
    return send(c, { error: e instanceof Fail ? e.message : 'Algo falló. Vuelve a intentarlo.' }, e instanceof Fail ? e.status : 500);
  }
}
