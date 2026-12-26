const $ = (s) => document.querySelector(s);
function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; }
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs = {}, ...kids) { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...kids); return n; }
const num = (n) => n.toLocaleString('es-CO');
const pc = (n) => `${num(n)} %`;
const fecha = (ms) => new Date(ms).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hoy = () => new Date().toLocaleDateString('sv-SE');
let noteT;
function nota(t) { $('#nota').textContent = t; clearTimeout(noteT); noteT = setTimeout(() => ($('#nota').textContent = ''), 3500); }
async function api(url, method = 'GET', data) {
  const r = await fetch(`/api/admin/${url}`, { method, headers: data ? { 'Content-Type': 'application/json' } : {}, body: data && JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) location.href = '/#ajustes';
  if (!r.ok) throw new Error(j.error || 'Algo falló. Vuelve a intentarlo.');
  return j;
}
const guard = (fn) => (...a) => Promise.resolve(fn(...a)).catch((e) => nota(e.message));

/* ---------- Métricas ---------- */
const days = () => Number($('#dias').value);
function tabla(heads, rows) {
  return el('table', {}, el('thead', {}, el('tr', {}, ...heads.map((h, i) => el('th', { textContent: h, className: i ? 'num' : '' })))),
    el('tbody', {}, ...rows.map((r) => el('tr', {}, ...r.map((c, i) => el('td', { textContent: c, className: i ? 'num' : '' }))))));
}
const verTabla = (...a) => el('details', {}, el('summary', { textContent: 'Ver como tabla' }), tabla(...a));

const loadMetrics = guard(async () => {
  const m = await api(`metrics?days=${days()}`);
  const k = m.kpis;
  $('#kpis').replaceChildren(...[
    ['Visitas', num(k.visits), 'Navegadores distintos'],
    ['Contactos', num(k.leads), `${pc(k.leadRate)} de las visitas dejan sus datos`],
    ['Terminan el filtro', num(k.completed), `${pc(k.completionRate)} de quienes dejan sus datos`],
    ['Le dan al play', num(k.plays), `${pc(k.playRate)} de quienes terminan el filtro`],
    ['Media vista de la VSL', pc(k.avgWatched), 'Punto medio hasta el que llegan'],
    ['Ven casi toda la VSL', pc(k.finishedVsl), 'De quienes le dan al play, llegan al 90\u00a0%'],
    ['Abandonan el filtro', num(Math.max(0, m.funnel[2].n - k.completed)), 'Dejaron sus datos y no terminaron'],
    ['Visita a play', pc(k.visits ? Math.round((k.plays / k.visits) * 1000) / 10 : 0), 'De cada 100 visitas, cuántas ven el video'],
  ].map(([t, v, s]) => el('div', { className: 'kpi' }, el('span', { textContent: t }), el('b', { textContent: v }), el('small', { textContent: s }))));

  $('#embudo').replaceChildren(...m.funnel.map((f, i) => {
    const lost = i ? m.funnel[i - 1].n - f.n : 0;
    const bar = el('i'); bar.style.width = `${f.pct}%`;
    return el('div', { className: 'tramo', title: i ? `Se pierden ${num(Math.max(0, lost))} respecto al paso anterior` : '' }, el('span', { textContent: f.label }), el('div', {}, bar), el('b', {}, num(f.n), el('small', { textContent: `  ${pc(f.pct)}` })));
  }));
  retencion(m);
  diario(m.daily);
  $('#origen').replaceChildren(m.sources.length ? tabla(['Origen', 'Visitas', 'Contactos', 'Terminan'], m.sources.map((s) => [s.source, num(s.visits), num(s.leads), num(s.completed)])) : el('p', { className: 'vacio', textContent: 'Aún no hay visitas en este periodo.' }));
});

function hover(box, root, W, points, text) {
  const tip = el('div', { className: 'punta', hidden: true });
  const line = svg('line', { class: 'cruz', y1: 10, y2: 200, visibility: 'hidden' });
  root.append(line); box.append(tip);
  root.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W;
    const p = points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    line.setAttribute('x1', p.x); line.setAttribute('x2', p.x); line.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = text(p.d);
    tip.style.left = `${Math.min(r.width - 80, Math.max(80, (p.x / W) * r.width))}px`; tip.style.top = `${(p.y / 230) * r.height}px`;
  });
  root.addEventListener('pointerleave', () => { tip.hidden = true; line.setAttribute('visibility', 'hidden'); });
}
function retencion(m) {
  const box = $('#retencion');
  if (!m.kpis.plays) return box.replaceChildren(el('p', { className: 'vacio', textContent: 'Nadie le ha dado al play en este periodo.' }));
  const W = Math.max(320, box.clientWidth), L = 46, R = 14, X = (a) => L + (a / 100) * (W - L - R), Y = (p) => 200 - p * 1.8;
  const root = svg('svg', { viewBox: `0 0 ${W} 230`, role: 'img', 'aria-label': 'Curva de retención de la VSL' });
  for (const t of [0, 50, 100]) root.append(svg('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), class: t ? 'guia' : 'base' }), svg('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end' }, `${t} %`));
  for (const t of [0, 25, 50, 75, 100]) root.append(svg('text', { x: X(t), y: 222, 'text-anchor': t === 100 ? 'end' : t ? 'middle' : 'start' }, t === 0 ? 'Inicio' : t === 100 ? 'Final' : `${t} % del video`.replace(' del video', W < 520 ? '' : ' del video')));
  const pts = m.retention.map((d) => ({ x: X(d.at), y: Y(d.pct), d }));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('');
  root.append(svg('path', { d: `${path}L${X(100)} 200L${X(0)} 200Z`, class: 'relleno' }), svg('path', { d: path, class: 'serie' }), svg('rect', { width: W, height: 230, fill: 'transparent' }));
  const g = el('div', { className: 'graf' }, root);
  hover(g, root, W, pts, (d) => `Al ${d.at} % del video siguen ${num(d.n)} (${pc(d.pct)})`);
  box.replaceChildren(g, verTabla(['Punto del video', 'Personas', '% que sigue'], m.retention.filter((d) => d.at % 10 === 0).map((d) => [`${d.at} %`, num(d.n), pc(d.pct)])));
}
function diario(D) {
  const box = $('#diario');
  if (!D.some((d) => d.leads)) return box.replaceChildren(el('p', { className: 'vacio', textContent: 'Aún no hay contactos en este periodo.' }));
  const W = Math.max(300, box.clientWidth), L = 34, max = Math.max(2, ...D.map((d) => d.leads)), slot = (W - L) / D.length, bw = Math.min(24, Math.max(1.5, slot - 2));
  const root = svg('svg', { viewBox: `0 0 ${W} 230`, role: 'img', 'aria-label': 'Contactos por día' });
  for (const t of [0, max]) { const y = 200 - (t / max) * 180; root.append(svg('line', { x1: L, x2: W, y1: y, y2: y, class: t ? 'guia' : 'base' }), svg('text', { x: L - 8, y: y + 4, 'text-anchor': 'end' }, num(t))); }
  const dia = (s) => new Date(`${s}T12:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  const pts = D.map((d, i) => {
    const x = L + slot * (i + 0.5), h = (d.leads / max) * 180, r = Math.min(4, h, bw / 2);
    if (h) root.append(svg('path', { d: `M${x - bw / 2} 200v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`, class: 'columna' }));
    return { x, y: 200 - h, d };
  });
  root.append(svg('text', { x: L, y: 222 }, dia(D[0].day)), svg('text', { x: W, y: 222, 'text-anchor': 'end' }, dia(D.at(-1).day)), svg('rect', { width: W, height: 230, fill: 'transparent' }));
  const g = el('div', { className: 'graf' }, root);
  hover(g, root, W, pts, (d) => `${dia(d.day)}: ${num(d.leads)} contactos, ${num(d.visits)} visitas`);
  box.replaceChildren(g, verTabla(['Día', 'Contactos', 'Visitas'], D.filter((d) => d.visits).map((d) => [dia(d.day), num(d.leads), num(d.visits)])));
}
$('#dias').onchange = loadMetrics;

/* ---------- Contactos ---------- */
let leads = [], tags = [], filtro = 'Todos';
const pendiente = (l) => l.followup && l.followup <= hoy();
const loadLeads = guard(async () => { ({ leads, tags } = await api('leads')); drawLeads(); });
function tagSelect(l, after) {
  const s = el('select', {}, ...tags.map((t) => el('option', { value: t, textContent: t, selected: t === l.tag })));
  s.setAttribute('aria-label', `Etiqueta de ${l.name || l.email}`);
  s.onchange = guard(async () => { try { await patch(l.id, { tag: s.value }); nota(`Etiqueta cambiada a ${s.value}`); after?.(); } catch (e) { s.value = l.tag; throw e; } });
  return s;
}
async function patch(id, data) {
  const { lead } = await api(`leads/${id}`, 'PATCH', data);
  leads = leads.map((l) => (l.id === id ? lead : l));
  drawLeads();
}
function drawLeads() {
  const opts = [['Todos', () => true], ['Follow-up para hoy', pendiente], ['Filtro sin terminar', (l) => !l.completed], ['No han visto la VSL', (l) => l.completed && !l.vslPlay], ...tags.map((t) => [t, (l) => l.tag === t])];
  $('#chips').replaceChildren(...opts.map(([t, f]) => { const b = el('button', { textContent: `${t} (${leads.filter(f).length})`, onclick: () => { filtro = t; drawLeads(); } }); b.setAttribute('aria-pressed', t === filtro); return b; }));
  const s = $('#buscar').value.trim().toLowerCase();
  const rows = leads.filter(opts.find(([t]) => t === filtro)[1]).filter((l) => !s || `${l.name} ${l.email} ${l.phone}`.toLowerCase().includes(s));
  if (!rows.length) return $('#lista').replaceChildren(el('p', { className: 'vacio', textContent: leads.length ? 'Ningún contacto coincide con este filtro.' : 'Aún no hay contactos. Aparecerán aquí en cuanto alguien deje su teléfono y correo.' }));
  $('#lista').replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ...['Contacto', 'Teléfono', 'Etiqueta', 'Llamada', 'Encaje', 'Follow-up', 'Entró'].map((h) => el('th', { textContent: h })))),
    el('tbody', {}, ...rows.map((l) => el('tr', {},
      el('td', {}, el('button', { className: 'abre', textContent: l.name || 'Sin nombre', onclick: guard(() => ficha(l.id)) }), el('small', { textContent: l.email })),
      el('td', { textContent: l.phone }), el('td', {}, tagSelect(l)), el('td', { textContent: l.call ? fecha(l.call) : l.reach }), el('td', { textContent: l.fit }),
      el('td', { className: pendiente(l) ? 'hoy' : '', textContent: l.followup ? l.followup.split('-').reverse().join('/') : 'Sin fecha' }), el('td', { textContent: fecha(l.created) }))))));
}
$('#buscar').oninput = drawLeads;

function mensaje(l) {
  const n = l.name ? ` ${l.name.split(' ')[0]}` : '';
  if (l.call) return `Hola${n}, soy Joe, de Vive de la edición. Te escribo para confirmar nuestra llamada del ${new Date(l.call).toLocaleString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })} (hora de Colombia). ¿Te sigue viniendo bien?`;
  if (!l.completed) return `Hola${n}, soy Joe, de Vive de la edición. Vi que empezaste a responder las preguntas para ver el video y te quedaste a la mitad. ¿Te dio algún problema la página? Si quieres, te ayudo a entrar.`;
  if (!l.vslPlay) return `Hola${n}, soy Joe, de Vive de la edición. Ya tienes el video desbloqueado, por si no te diste cuenta. Cuando tengas un rato, míralo y me cuentas qué te parece.`;
  if (l.vslMax < 90) return `Hola${n}, soy Joe, de Vive de la edición. Vi que empezaste el video. Si vuelves a entrar, sigue donde lo dejaste. ¿Te surgió alguna duda con lo que llevas visto?`;
  return `Hola${n}, soy Joe, de Vive de la edición. Gracias por ver el video entero. ¿Qué fue lo que más te llamó la atención? Me interesa saber en qué punto estás tú con la edición.`;
}
function briefing(l) {
  const r = l.respuestas || [];
  return [
    `Contacto: ${l.name || 'Sin nombre'}`,
    `Teléfono: ${l.phone} · Correo: ${l.email}`,
    `Llamada: ${l.call ? fecha(l.call) : 'Sin agendar'}`,
    `Encaje: ${l.fit} · Etiqueta: ${l.tag} · Origen: ${l.source}`,
    `Estado: ${l.reach}`,
    '',
    'Respuestas del filtro:',
    ...r.map((x, i) => `${i + 1}. ${x.q}\n   → ${x.a || 'Sin responder'}`),
    ...(l.notes ? ['', `Notas: ${l.notes}`] : []),
  ].join('\n');
}
async function ficha(id) {
  const { lead: l, activity } = await api(`leads/${id}`);
  const d = $('#ficha');
  const msg = el('textarea', { rows: 5, value: mensaje(l) });
  const notes = el('textarea', { rows: 4, value: l.notes, placeholder: 'Lo que hablaron, objeciones, próximos pasos' });
  notes.onchange = guard(async () => { await patch(id, { notes: notes.value }); nota('Notas guardadas'); });
  const fu = el('input', { type: 'date', value: l.followup });
  fu.onchange = guard(async () => { await patch(id, { followup: fu.value }); nota('Follow-up guardado'); });
  const campo = (t, n) => el('label', { className: 'cpo' }, el('span', { textContent: t }), n);
  // Briefing: todo lo que respondió, listo para copiar y pegar
  const brief = el('textarea', { rows: 12, readOnly: true, value: briefing(l) });
  const copiar = el('button', { className: 'boton', textContent: 'Copiar briefing', onclick: guard(async () => { await navigator.clipboard.writeText(brief.value); nota('Briefing copiado'); }) });
  const dl = el('dl', { className: 'datos' });
  for (const [k, v] of [['Llamada', l.call ? fecha(l.call) : 'Sin agendar'], ['Teléfono', l.phone], ['Correo', l.email], ['Llegó hasta', l.reach], ['Encaje', l.fit], ['Origen', l.source], ['Entró', fecha(l.created)], ...l.answers.filter((a) => a.a).map((a) => [a.q, a.a])]) dl.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
  d.replaceChildren(
    el('div', { className: 'ficha-cab' }, el('h2', { textContent: l.name || l.email }), el('button', { className: 'boton', textContent: 'Cerrar', onclick: () => d.close() })),
    campo('Etiqueta', tagSelect(l, () => ficha(id))), campo('Próximo follow-up', fu), dl,
    campo('Briefing del contacto', brief), el('div', { className: 'fila-b' }, copiar),
    campo('Mensaje sugerido (puedes cambiarlo)', msg),
    el('div', { className: 'fila-b' },
      el('button', { className: 'boton principal', textContent: 'Abrir en WhatsApp', onclick: () => open(`https://wa.me/${l.phone.slice(1)}?text=${encodeURIComponent(msg.value)}`, '_blank', 'noopener') }),
      el('button', { className: 'boton', textContent: 'Abrir correo', onclick: () => { location.href = `mailto:${encodeURIComponent(l.email)}?subject=${encodeURIComponent('Vive de la edición')}&body=${encodeURIComponent(msg.value)}`; } })),
    campo('Notas', notes),
    el('h2', { textContent: 'Historial' }), el('ul', { className: 'hist' }, ...activity.map((a) => el('li', {}, el('time', { textContent: fecha(a.at) }), a.text))),
    el('button', { className: 'enlace peligro', textContent: 'Borrar contacto', onclick: guard(async () => {
      if (!confirm(`¿Borrar a ${l.name || l.email} y todos sus datos? No se puede deshacer.`)) return;
      await api(`leads/${id}`, 'DELETE'); d.close(); nota('Contacto borrado'); loadLeads();
    }) }));
  if (!d.open) d.showModal();
}

/* ---------- Videos ---------- */
// Los videos son archivos de la web: para cambiarlos se sustituyen en el proyecto y se vuelve a publicar
const loadMedia = guard(async () => {
  const m = await api('media');
  $('#v-vsl').replaceChildren(m.vsl ? el('video', { src: m.vsl, controls: true, preload: 'metadata' }) : el('p', { className: 'vacio', textContent: 'Aún no hay VSL. En la landing sale «El video se publica muy pronto».' }));
  $('#v-casos').replaceChildren(el('div', { className: 'vids' }, ...m.cases.map((c) => el('div', {}, el('video', { src: c.src, poster: c.poster, controls: true, preload: 'metadata' }), el('b', { textContent: c.title }), el('p', { className: 'sub', textContent: c.quote })))));
});

/* ---------- Agenda ---------- */
const SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
$('#zona').textContent = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ');
$('#h-desde').value = hoy();
$('#h-dias').replaceChildren(...SEMANA.map((d, i) => el('label', {}, el('input', { type: 'checkbox', value: (i + 1) % 7, checked: i < 5 }), d)));
$('#h-add').onclick = guard(async () => {
  const desde = $('#h-desde').value, hasta = $('#h-hasta').value || desde;
  if (!desde) return nota('Elige el día de inicio.');
  const horas = $('#h-horas').value.split(/[,;\s]+/).filter(Boolean).map((h) => /^(\d{1,2})(?::(\d{2}))?$/.exec(h));
  if (!horas.length || horas.some((h) => !h || +h[1] > 23 || +(h[2] || 0) > 59)) return nota('Escribe las horas así: 10:00, 16:30');
  const dias = new Set([...document.querySelectorAll('#h-dias input:checked')].map((c) => +c.value));
  const times = [];
  for (let d = new Date(`${desde}T00:00`); d <= new Date(`${hasta}T00:00`); d.setDate(d.getDate() + 1)) {
    if (!dias.has(d.getDay())) continue;
    for (const h of horas) times.push(new Date(d.getFullYear(), d.getMonth(), d.getDate(), +h[1], +(h[2] || 0)).getTime());
  }
  const futuras = times.filter((t) => t > Date.now());
  if (!futuras.length) return nota('Con esos días no sale ninguna hora futura.');
  const { added } = await api('slots', 'POST', { times: futuras });
  nota(added ? `${added} horas añadidas` : 'Esas horas ya estaban puestas');
  loadSlots();
});
const loadSlots = guard(async () => {
  const { slots } = await api('slots');
  if (!slots.length) return $('#h-lista').replaceChildren(el('p', { className: 'vacio', textContent: 'No hay horas puestas. En la landing saldrá «no quedan horas libres» hasta que añadas alguna.' }));
  const grupos = new Map();
  for (const x of slots) { const k = new Date(x.at).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }); grupos.set(k, [...(grupos.get(k) || []), x]); }
  $('#h-lista').replaceChildren(...[...grupos].map(([dia, xs]) => el('div', { className: 'dia-h' }, el('h3', { textContent: dia }), el('ul', { className: 'horas-p' }, ...xs.map((x) => el('li', { className: x.lead ? 'reservada' : '' },
    el('b', { textContent: new Date(x.at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) }),
    x.lead ? el('button', { className: 'abre', textContent: x.name || x.email, onclick: guard(() => ficha(x.lead)) }) : el('span', { textContent: 'Libre' }),
    el('button', { className: 'enlace peligro', textContent: 'Quitar', onclick: guard(async () => {
      if (x.lead && !confirm(`Esta hora la reservó ${x.name || x.email}. ¿Quitarla igualmente? Su llamada se pierde.`)) return;
      await api(`slots/${x.id}`, 'DELETE'); loadSlots();
    }) })))))));
});

/* ---------- Preguntas ---------- */
let preguntas = [];
const loadQuestions = guard(async () => { ({ questions: preguntas } = await api('questions')); drawQuestions(); });
function drawQuestions() {
  $('#q-lista').replaceChildren(...preguntas.map((x, i) => {
    const mover = (d) => { [preguntas[i], preguntas[i + d]] = [preguntas[i + d], preguntas[i]]; drawQuestions(); };
    const texto = (v, ph, set, max) => { const n = el('input', { value: v || '', placeholder: ph, maxLength: max }); n.oninput = () => set(n.value); return n; };
    const tipo = el('select', {}, el('option', { value: 'opciones', textContent: 'Elegir una opción' }), el('option', { value: 'text', textContent: 'Respuesta escrita' }));
    tipo.value = x.type === 'text' ? 'text' : 'opciones';
    tipo.onchange = () => { if (tipo.value === 'text') { x.type = 'text'; delete x.options; } else { delete x.type; x.options ||= [{ t: '' }, { t: '' }]; } drawQuestions(); };
    const opciones = x.type === 'text' ? null : el('div', { className: 'q-ops' }, ...x.options.map((o, k) => el('div', { className: 'q-op' },
      texto(o.t, `Opción ${k + 1}`, (v) => (o.t = v), 120),
      el('label', { className: 'q-low' }, Object.assign(el('input', { type: 'checkbox', checked: !!o.low }), { onchange: (e) => (o.low = e.target.checked) }), 'Encaje bajo'),
      el('label', { className: 'q-low' }, Object.assign(el('input', { type: 'checkbox', checked: !!o.stop }), { onchange: (e) => (o.stop = e.target.checked) }), 'No agenda'),
      el('button', { className: 'enlace peligro', textContent: 'Quitar', onclick: () => { x.options.splice(k, 1); drawQuestions(); } }))),
      el('button', { className: 'enlace', textContent: '+ Añadir opción', onclick: () => { x.options.push({ t: '' }); drawQuestions(); } }));
    return el('div', { className: 'tarjeta q' },
      el('div', { className: 'q-cab' }, el('b', { textContent: `Pregunta ${i + 1}` }),
        el('span', {}, el('button', { className: 'enlace', textContent: 'Subir', disabled: !i, onclick: () => mover(-1) }), el('button', { className: 'enlace', textContent: 'Bajar', disabled: i === preguntas.length - 1, onclick: () => mover(1) }),
          el('button', { className: 'enlace peligro', textContent: 'Quitar', onclick: () => { if (confirm('¿Quitar esta pregunta?')) { preguntas.splice(i, 1); drawQuestions(); } } }))),
      el('label', { className: 'cpo' }, el('span', { textContent: 'Pregunta' }), texto(x.label, '¿Cuánto puedes invertir?', (v) => (x.label = v), 200)),
      el('div', { className: 'q-fila' }, el('label', { className: 'cpo' }, el('span', { textContent: 'Nombre corto (para Contactos)' }), texto(x.short, 'Inversión', (v) => (x.short = v), 30)),
        el('label', { className: 'cpo' }, el('span', { textContent: 'Tipo' }), tipo)),
      opciones);
  }));
}
$('#q-nueva').onclick = () => { preguntas.push({ label: '', short: '', options: [{ t: '' }, { t: '' }] }); drawQuestions(); };
$('#q-guardar').onclick = guard(async () => { ({ questions: preguntas } = await api('questions', 'PUT', { questions: preguntas })); drawQuestions(); nota('Preguntas guardadas'); });

/* ---------- Navegación ---------- */
const loaders = { metricas: loadMetrics, contactos: loadLeads, agenda: loadSlots, preguntas: loadQuestions, videos: loadMedia };
function tab(t) {
  document.querySelectorAll('main>section').forEach((s) => (s.hidden = s.id !== t));
  document.querySelectorAll('nav button').forEach((b) => (b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  history.replaceState(null, '', `#ver-${t}`); loaders[t]();
}
document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
$('#salir').onclick = guard(async () => { await api('logout', 'POST'); location.href = '/'; });
const inicial = location.hash.replace("#ver-", "");
tab(loaders[inicial] ? inicial : "metricas");
