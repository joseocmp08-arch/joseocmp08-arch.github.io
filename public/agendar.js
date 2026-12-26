import { $, el, rico, plano, post, tactil } from '/comun.js';

// Orden: teléfono y correo (idx -1), preguntas (0..n-1), día y hora (CAL), llamada agendada (FIN). SALIDA: no puede agendar.
let state, idx = -1;
const CAL = 500, FIN = 1e3, SALIDA = 2e3;
let slots = null, elegido = null, mes = null, dia = null;
const chosen = {};

/* ---------- Filtro ---------- */
// [prefijo, país, zonas horarias]: el prefijo se elige solo según dónde esté la persona
const PREFIJOS = [
  ['+57', 'Colombia', 'America/Bogota'],
  ['+52', 'México', 'America/(Mexico_City|Monterrey|Merida|Cancun|Tijuana|Chihuahua|Ciudad_Juarez|Ojinaga|Hermosillo|Mazatlan|Matamoros|Bahia_Banderas)'],
  ['+54', 'Argentina', 'America/(Argentina/.+|Buenos_Aires|Cordoba|Mendoza)'],
  ['+51', 'Perú', 'America/Lima'], ['+56', 'Chile', 'America/(Santiago|Punta_Arenas|Coyhaique)'], ['+593', 'Ecuador', 'America/Guayaquil'],
  ['+58', 'Venezuela', 'America/Caracas'], ['+34', 'España', 'Europe/Madrid|Atlantic/Canary|Africa/Ceuta'],
  ['+1', 'EE. UU., Puerto Rico y R. Dominicana', 'America/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Puerto_Rico|Santo_Domingo)'],
  ['+591', 'Bolivia', 'America/La_Paz'], ['+595', 'Paraguay', 'America/Asuncion'], ['+598', 'Uruguay', 'America/Montevideo'],
  ['+506', 'Costa Rica', 'America/Costa_Rica'], ['+507', 'Panamá', 'America/Panama'], ['+502', 'Guatemala', 'America/Guatemala'],
  ['+503', 'El Salvador', 'America/El_Salvador'], ['+504', 'Honduras', 'America/Tegucigalpa'], ['+505', 'Nicaragua', 'America/Managua'],
  ['+376', 'Andorra', 'Europe/Andorra'], ['+351', 'Portugal', 'Europe/Lisbon'], ['+33', 'Francia', 'Europe/Paris'],
  ['+39', 'Italia', 'Europe/Rome'], ['+49', 'Alemania', 'Europe/Berlin'], ['+44', 'Reino Unido', 'Europe/London'],
];
function selectorPrefijo() {
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const sel = el('select', { id: 'prefijo' }, ...PREFIJOS.map(([c, p]) => el('option', { value: c, textContent: `${p} (${c})` })));
  sel.setAttribute('aria-label', 'País del teléfono');
  sel.value = (PREFIJOS.find(([, , z]) => new RegExp(`^(${z})$`).test(zona)) || PREFIJOS[0])[0];
  const visto = el('span', { textContent: sel.value });
  sel.onchange = () => { visto.textContent = sel.value; };
  return el('div', { className: 'prefijo' }, visto, sel);
}

function avanzar(i) {
  const fase = i < 0 ? 0 : i < CAL ? 1 : i < FIN ? 2 : 3;
  [...$('#fases').children].forEach((n, k) => { n.classList.toggle('activa', k === fase); n.classList.toggle('hecha', k < fase); });
}
function prepararFiltro() {
  idx = siguiente(state.step ?? -1);
  abierto();
  showStep(false);
}
let contado = false;
function abierto() { if (!contado) { contado = true; post('/api/open').catch(() => {}); } }

function showStep(foco = true) {
  if (idx === SALIDA) return salida(foco);
  if (idx === CAL) return calendario(foco);
  if (idx === FIN) return agendada(foco);
  const q = state.questions[idx];
  const title = el('h2', { tabIndex: -1, id: 'pregunta' }, ...rico(idx < 0 ? '¿Dónde te *contacto?*' : q.label));
  const error = el('p', { className: 'error' });
  error.setAttribute('role', 'alert');
  const form = el('form', { className: 'paso', noValidate: true }, idx >= 0 ? el('p', { className: 'contador', textContent: `Pregunta ${idx + 1} de ${state.questions.length}` }) : null, title);
  form.setAttribute('aria-labelledby', 'pregunta');

  const submit = async (fn) => {
    error.textContent = '';
    form.querySelectorAll('button').forEach((b) => (b.disabled = true));
    try {
      state = await fn();
      idx = siguiente(idx < 0 ? state.step : idx + 1);
      showStep();
    } catch (e) {
      error.textContent = e.message;
      form.querySelectorAll('button').forEach((b) => (b.disabled = false));
    }
  };

  if (idx < 0) {
    const pre = selectorPrefijo();
    const tel = el('input', { id: 'tel', type: 'tel', autocomplete: 'tel-national', inputMode: 'tel' });
    const mail = el('input', { id: 'mail', type: 'email', autocomplete: 'email', inputMode: 'email' });
    form.append(
      el('div', { className: 'campos' },
        el('div', {}, el('label', { htmlFor: 'tel', textContent: 'Teléfono (WhatsApp)' }), el('div', { className: 'tel' }, pre, tel)),
        el('div', {}, el('label', { htmlFor: 'mail', textContent: 'Correo' }), mail)),
      el('p', { className: 'legal' }, 'Al continuar aceptas que Joe guarde tus datos y te escriba por WhatsApp, teléfono o correo sobre su formación. Puedes darte de baja cuando quieras. ', el('a', { href: '/privacidad', target: '_blank', textContent: 'Privacidad' })),
      error, el('div', { className: 'botones' }, el('button', { className: 'boton', textContent: 'Continuar' })));
    form.onsubmit = (e) => {
      e.preventDefault();
      const raw = tel.value.trim();
      submit(() => post('/api/contact', { phone: /^(\+|00)/.test(raw) ? raw : $('#prefijo').value + raw, email: mail.value }));
    };
  } else if (q.type === 'text') {
    const input = el('input', { id: 'resp', autocomplete: 'given-name', maxLength: 80, value: chosen[q.id] || '' });
    input.setAttribute('aria-label', plano(q.label));
    form.append(el('div', { className: 'campos' }, input), error, el('div', { className: 'botones' }, el('button', { className: 'boton', textContent: 'Continuar' })));
    form.onsubmit = (e) => { e.preventDefault(); chosen[q.id] = input.value; submit(() => post('/api/answer', { id: q.id, value: input.value })); };
  } else {
    form.append(el('div', { className: 'opciones' }, ...q.options.map((o) => {
      const b = el('button', { type: 'button', className: `opcion${chosen[q.id] === o.v ? ' elegida' : ''}`, textContent: o.t });
      b.onclick = () => {
        chosen[q.id] = o.v;
        form.querySelectorAll('.opcion').forEach((x) => x.classList.toggle('elegida', x === b));
        form.querySelector('.confirma')?.remove();
        if (!o.stop) return submit(() => post('/api/answer', { id: q.id, value: o.v }));
        // Respuesta que corta el formulario: se confirma antes, por si fue un toque sin querer
        const si = el('button', { type: 'button', className: 'boton', textContent: 'Sí, continuar' });
        si.onclick = () => submit(() => post('/api/answer', { id: q.id, value: o.v }));
        const no = el('button', { type: 'button', className: 'texto', textContent: 'Cambiar respuesta', onclick: () => { delete chosen[q.id]; b.classList.remove('elegida'); caja.remove(); } });
        const caja = el('div', { className: 'confirma' }, el('p', {}, 'Has elegido «', el('b', { textContent: o.t }), '». ¿Es correcto?'), el('div', { className: 'botones' }, si, no));
        error.before(caja);
        si.focus();
      };
      return b;
    })), error);
    form.onsubmit = (e) => e.preventDefault();
  }
  if (idx > 0) form.append(el('button', { type: 'button', className: 'texto volver', textContent: 'Volver a la anterior', onclick: () => { idx--; showStep(); } }));
  $('#paso').replaceChildren(form);
  avanzar(idx);
  if (foco) enfocar();
}
function enfocar() {
  const caja = $('.ficha');
  ((!tactil && caja.querySelector('.paso input')) || caja.querySelector('.paso h2'))?.focus({ preventScroll: true });
}
/* ---------- Agenda ---------- */
const diaDe = (ms) => new Date(ms).toLocaleDateString('sv-SE'); // AAAA-MM-DD en la hora de quien mira
const horaDe = (ms) => new Date(ms).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
const largo = (ms) => new Date(ms).toLocaleString('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
async function calendario(foco) {
  avanzar(CAL);
  const caja = $('#paso');
  if (!slots) {
    caja.replaceChildren(el('p', { className: 'cargando', textContent: 'Cargando los días disponibles' }));
    try { slots = (await fetch('/api/slots').then((r) => r.json())).slots || []; }
    catch { return caja.replaceChildren(el('p', { className: 'error', textContent: 'No se pudo cargar la agenda. Recarga la página.' })); }
  }
  const porDia = new Map();
  for (const x of slots) { const d = diaDe(x.at); porDia.set(d, [...(porDia.get(d) || []), x]); }
  const title = el('h2', { tabIndex: -1, id: 'pregunta' }, 'Elige día y hora');
  // Siempre se ve el mes completo: desde este mes hasta el último con horas (mínimo 3 meses)
  const meses = [], hoyD = new Date(), ultimo = slots.length ? diaDe(slots.at(-1).at).slice(0, 7) : '';
  for (let i = 0; i < 12; i++) { const k = diaDe(new Date(hoyD.getFullYear(), hoyD.getMonth() + i, 1)).slice(0, 7); if (i > 2 && k > ultimo) break; meses.push(k); }
  if (!meses.includes(mes)) mes = meses[0];
  if (!dia?.startsWith(mes)) { dia = [...porDia.keys()].find((d) => d.startsWith(mes)); elegido = null; }
  const [y, m] = mes.split('-').map(Number);
  const primero = new Date(y, m - 1, 1), dias = new Date(y, m, 0).getDate(), hueco = (primero.getDay() + 6) % 7;
  const k = meses.indexOf(mes);
  const flecha = (t, d, label) => { const b = el('button', { type: 'button', className: 'flecha', textContent: t, disabled: !meses[k + d], onclick: () => { mes = meses[k + d]; dia = null; calendario(false); } }); b.setAttribute('aria-label', label); return b; };
  const grid = el('div', { className: 'dias' }, ...['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => el('span', { className: 'dsem', textContent: d })), ...Array.from({ length: hueco }, () => el('span')));
  for (let d = 1; d <= dias; d++) {
    const key = `${mes}-${String(d).padStart(2, '0')}`;
    const b = el('button', { type: 'button', textContent: d, disabled: !porDia.has(key), className: `${key === dia ? 'elegido' : ''}${key < diaDe(Date.now()) ? ' pasado' : ''}` });
    b.onclick = () => { dia = key; elegido = null; calendario(false); };
    grid.append(b);
  }
  const fdia = dia && new Date(`${dia}T12:00`);
  const horas = !porDia.has(dia) ? el('p', { className: 'nota-cal', textContent: slots.length ? 'Elige un día marcado.' : 'Aún no hay horas libres. Vuelve en unos días.' }) : el('div', { className: 'horas' }, ...porDia.get(dia).map((x) => {
    const b = el('button', { type: 'button', textContent: horaDe(x.at), className: elegido?.id === x.id ? 'elegido' : '' });
    b.onclick = () => { elegido = x; calendario(false); };
    return b;
  }));
  const seguir = el('button', { type: 'button', className: 'boton', textContent: 'Siguiente', disabled: !elegido });
  seguir.onclick = () => reservar(seguir);
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  caja.replaceChildren(el('div', { className: 'paso' }, title,
    el('div', { className: 'cal' },
      el('div', { className: 'cal-izq' },
        el('div', { className: 'mes' }, el('b', { textContent: primero.toLocaleDateString('es', { month: 'long', year: 'numeric' }).replace(' de ', ' ') }), el('span', {}, flecha('‹', -1, 'Mes anterior'), flecha('›', 1, 'Mes siguiente'))),
        grid, el('p', { className: 'nota-cal', textContent: `Horas en tu hora local${zona ? ` (${zona.replace(/_/g, ' ')})` : ''}` })),
      el('div', { className: 'cal-der' },
        el('b', { className: 'dia-sel', textContent: fdia ? fdia.toLocaleDateString('es', { weekday: 'short', day: 'numeric' }).replace('.', '') : 'Elige un día' }), horas)),
    el('div', { className: 'botones' }, seguir)));
  if (foco) enfocar();
}
// Qué toca después: si no puede agendar, la salida; con las preguntas hechas, el calendario o la llamada ya agendada
function siguiente(i) {
  if (state.blocked) return SALIDA;
  if (i >= state.questions.length) return state.booked ? FIN : CAL;
  return i;
}
async function reservar(boton) {
  const fallo = (msg) => { slots = null; elegido = null; idx = siguiente(CAL); showStep(); setTimeout(() => { const p = $('#paso .paso'); p?.append(el('p', { className: 'error', role: 'alert', textContent: msg })); }, 0); };
  if (!elegido) return fallo('Elige el día y la hora de tu llamada.');
  boton.disabled = true;
  try {
    const { at } = await post('/api/book', { id: elegido.id });
    state.booked = at; idx = FIN; slots = null; showStep();
  } catch (e) {
    if (/no podemos agendar/.test(e.message)) state = await post('/api/state', {}).catch(() => state);
    fallo(e.message);
  }
}
function agendada(foco) {
  avanzar(FIN);
  $('#paso').replaceChildren(el('div', { className: 'paso' },
    el('h2', { tabIndex: -1, id: 'pregunta' }, 'Llamada agendada'),
    el('p', { className: 'confirmada', textContent: `Hablamos el ${largo(state.booked)} (tu hora). Joe te contactará en el teléfono que dejaste.` }),
    el('button', { type: 'button', className: 'texto volver', textContent: 'Cambiar día y hora', onclick: () => { idx = CAL; elegido = null; showStep(); } })));
  if (foco) enfocar();
}
// Pantalla final sin calendario ni vuelta atrás
const SALIDAS = {
  edad: ['El programa es para mayores de 18', 'Gracias por responder. Hasta entonces, sigue aprendiendo con los videos de mi canal de YouTube.'],
  dinero: ['Todavía no es el momento', 'El programa 1 a 1 pide una inversión que ahora mismo no te encaja, y prefiero decírtelo antes de la llamada. Sigue aprendiendo con los videos de mi canal de YouTube y escríbeme cuando puedas dar el paso.'],
};
function salida(foco) {
  document.querySelector('.fases').hidden = true;
  const [t, p] = SALIDAS[state.blocked] || SALIDAS.dinero;
  $('#paso').replaceChildren(el('div', { className: 'paso salida' },
    el('h2', { tabIndex: -1, id: 'pregunta' }, t), el('p', { className: 'confirmada', textContent: p }),
    state.canal ? el('a', { className: 'boton', href: state.canal, target: '_blank', rel: 'noopener', textContent: 'Ver mi canal de YouTube' }) : null));
  if (foco) enfocar();
}

/* ---------- Arranque ---------- */
post('/api/state', { ref: document.referrer, host: location.hostname.replace(/^www\./, ''), utm: new URLSearchParams(location.search).get('utm_source') || '' })
  .then((s) => { state = s; prepararFiltro(); })
  .catch(() => { $('#paso').replaceChildren(el('p', { className: 'error', textContent: 'No se pudo conectar. Recarga la página.' })); });
