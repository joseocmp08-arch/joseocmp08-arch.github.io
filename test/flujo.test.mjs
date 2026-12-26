import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { NetlifyDB } from '@netlify/database-dev';
import { CASES, QUESTIONS } from '../config.mjs';

// Base de datos Postgres en memoria con las mismas migraciones que Netlify
const pg = new NetlifyDB({ logger: () => {} });
process.env.DATABASE_URL = await pg.start();
await pg.applyMigrations(fileURLToPath(new URL('../migraciones', import.meta.url)));
process.env.ADMIN_PASSWORD = 'clave-de-prueba';
const { handle } = await import('../app.mjs');
test.after(() => pg.stop().then(() => process.exit(0)));

function client() {
  const jar = {};
  return async (method, url, data, headers = {}) => {
    const r = await handle(new Request('http://localhost' + url, { method, headers: { cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers }, body: data && JSON.stringify(data) }), { ip: '1.2.3.4' });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
    const text = await r.text();
    let json; try { json = JSON.parse(text); } catch {}
    return { status: r.status, json, text, headers: r.headers };
  };
}
const good = (q) => (q.options ? q.options.find((o) => !o.low && !o.stop).v : '=Ana');
const stopOf = (id) => QUESTIONS.find((q) => q.id === id).options.find((o) => o.stop).v;
// Responde en orden hasta la pregunta `hasta`, y en esa da `valor`
async function filtro(c, email, hasta, valor) {
  await c('POST', '/api/state', {});
  await c('POST', '/api/contact', { phone: '+34 600 99 88 77', email });
  let r;
  for (const q of QUESTIONS) { r = await c('POST', '/api/answer', { id: q.id, value: q.id === hasta ? valor : good(q) }); if (q.id === hasta) break; }
  return r.json;
}

test('recorrido completo', async () => {
  const adm = client(), ana = client(), luis = client();
  assert.equal((await adm('GET', '/api/admin/leads')).status, 401);
  assert.equal((await adm('POST', '/api/admin/login', { password: 'mal' })).status, 401);
  assert.equal((await adm('POST', '/api/admin/login', { password: 'clave-de-prueba' })).status, 200);

  await ana('POST', '/api/state', { utm: 'instagram' });
  await ana('POST', '/api/open');
  assert.equal((await ana('POST', '/api/contact', { phone: '+34123', email: 'ana@x.es' })).status, 400);
  assert.equal((await ana('POST', '/api/answer', { id: 'nombre', value: 'Ana' })).status, 409);
  assert.equal((await ana('POST', '/api/contact', { phone: '+34 600 11 22 33', email: 'Ana@X.es' })).status, 200);
  assert.equal((await ana('POST', '/api/answer', { id: QUESTIONS.at(-1).id, value: 'si' })).status, 400, 'no se puede saltar al final');
  let s;
  for (const q of QUESTIONS) s = await ana('POST', '/api/answer', { id: q.id, value: good(q) });
  assert.ok(s.json.unlocked);
  await ana('POST', '/api/vsl', { pct: 60, sec: 6 });
  await ana('POST', '/api/vsl', { pct: 20, sec: 2 });

  // Casos de éxito: salen de config.mjs y sus archivos existen en public/
  const inicio = (await adm('GET', '/api/admin/media')).json.cases;
  assert.equal(inicio.length, CASES.length); assert.equal(inicio[0].quote, CASES[0].quote);
  const { existsSync } = await import('node:fs');
  for (const c of inicio) for (const f of [c.src, c.poster]) assert.ok(existsSync(fileURLToPath(new URL(`../public${f}`, import.meta.url))), f);

  // Luis abandona tras dejar sus datos: tiene que estar guardado
  await luis('POST', '/api/state', {});
  await luis('POST', '/api/contact', { phone: '+34611223344', email: 'luis@x.es' });

  const { leads } = (await adm('GET', '/api/admin/leads')).json;
  const L = leads.find((l) => l.email === 'luis@x.es'), A = leads.find((l) => l.email === 'ana@x.es');
  assert.equal(A.respuestas.length, QUESTIONS.length, 'el briefing trae todas las preguntas'); assert.deepEqual(A.respuestas[0], { q: '¿Cómo te llamas?', a: 'Ana' });
  assert.equal(L.completed, false); assert.match(L.reach, /Nombre/); assert.equal(L.tag, 'Nuevo');
  assert.equal(A.vslMax, 60); assert.equal(A.fit, 'Alto'); assert.equal(A.source, 'instagram');
  const m = (await adm('GET', '/api/admin/metrics?days=7')).json;
  assert.deepEqual([m.kpis.visits, m.kpis.leads, m.kpis.completed, m.kpis.plays, m.kpis.avgWatched], [2, 2, 1, 1, 60]);
  assert.equal(m.retention.find((r) => r.at === 60).n, 1); assert.equal(m.retention.find((r) => r.at === 65).n, 0);
  assert.equal(m.daily.at(-1).leads, 2);

  assert.equal((await adm('PATCH', `/api/admin/leads/${L.id}`, { tag: 'Follow-up', followup: '2027-01-02', notes: 'ok' })).json.lead.tag, 'Follow-up');
  assert.equal((await adm('PATCH', `/api/admin/leads/${L.id}`, { tag: 'inventada' })).status, 400);
  assert.match((await adm('GET', '/api/admin/leads.csv')).text, /"'=Ana"/);
  assert.equal((await adm('POST', '/api/admin/chat', { messages: [] })).status, 404, 'ya no hay asistente');

  // Agenda: Joe pone horas, Ana (filtro terminado) reserva, Luis no puede sin terminar
  const t = Date.now() + 3 * 864e5;
  assert.equal((await adm('POST', '/api/admin/slots', { times: [t, t + 36e5, Date.now() - 1] })).json.added, 2);
  const libres = (await ana('GET', '/api/slots')).json.slots;
  assert.equal(libres.length, 2);
  assert.equal((await luis('POST', '/api/book', { id: libres[0].id })).status, 409);
  assert.equal((await ana('POST', '/api/book', { id: libres[0].id })).json.at, t);
  assert.equal((await ana('GET', '/api/slots')).json.slots.length, 1);
  assert.equal((await ana('POST', '/api/state', {})).json.booked, t);
  const A2 = (await adm('GET', '/api/admin/leads')).json.leads.find((l) => l.email === 'ana@x.es');
  assert.deepEqual([A2.call, A2.tag], [t, 'Agendado']);
  assert.equal((await ana('POST', '/api/book', { id: libres[1].id })).json.at, t + 36e5, 'puede cambiar de hora');
  assert.equal((await ana('GET', '/api/slots')).json.slots[0].id, libres[0].id, 'la hora anterior queda libre');

  // Sin dinero: queda como Descartado con el motivo; también al volver con el mismo correo desde otro navegador
  const pobre = client();
  assert.equal((await filtro(pobre, 'pobre@x.es', 'inversion', stopOf('inversion'))).blocked, 'dinero');
  for (const q of QUESTIONS.slice(QUESTIONS.findIndex((q) => q.id === 'inversion') + 1)) await pobre('POST', '/api/answer', { id: q.id, value: good(q) });
  assert.equal((await pobre('POST', '/api/book', { id: libres[0].id })).status, 403);
  const otra = client();
  await otra('POST', '/api/state', {});
  assert.equal((await otra('POST', '/api/contact', { phone: '+34 600 99 88 77', email: 'pobre@x.es' })).json.blocked, 'dinero');
  const P = (await adm('GET', '/api/admin/leads')).json.leads.find((l) => l.email === 'pobre@x.es');
  assert.deepEqual([P.tag, P.fit], ['Descartado', 'No agenda']); assert.match(P.reach, /Inversión/);
  // Joe le cambia la etiqueta: termina las preguntas y ya puede agendar
  await adm('PATCH', `/api/admin/leads/${P.id}`, { tag: 'Follow-up' });
  let ps;
  for (const q of QUESTIONS.slice(QUESTIONS.findIndex((q) => q.id === 'inversion') + 1)) ps = await pobre('POST', '/api/answer', { id: q.id, value: good(q) });
  assert.equal(ps.json.blocked, null);
  assert.equal((await pobre('POST', '/api/book', { id: libres[0].id })).status, 200);

  // Preguntas editables desde el panel: las opciones que no cambian conservan su valor
  const qs = (await adm('GET', '/api/admin/questions')).json.questions;
  qs.at(-1).label = 'Nueva *pregunta*'; qs.push({ label: '¿Algo más?', type: 'text' });
  const nuevas = (await adm('PUT', '/api/admin/questions', { questions: qs })).json.questions;
  assert.ok(nuevas.find((q) => q.id === 'inversion').options.find((o) => o.v === stopOf('inversion')).stop, 'el panel conserva «No agenda»');
  assert.equal(nuevas.at(-1).short, 'Algo más'); assert.equal(nuevas.at(-2).options[0].v, QUESTIONS.at(-1).options[0].v);
  assert.equal((await luis('POST', '/api/state', {})).json.questions.length, QUESTIONS.length + 1);
  assert.equal((await adm('PUT', '/api/admin/questions', { questions: [{ label: 'x', options: [{ t: 'solo una' }] }] })).status, 400);

  assert.equal((await adm('DELETE', `/api/admin/leads/${L.id}`)).status, 200);
  assert.equal((await luis('POST', '/api/state', {})).json.step, null);
});
