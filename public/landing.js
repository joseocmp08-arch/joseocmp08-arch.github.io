import { $, el, icono, rico, post, tactil, calma } from '/comun.js';
const marco = $('#marco'), monitor = $('#monitor');
let state;
let iniciar; // arranca la VSL con sonido, cuando ya hay acceso

/* ---------- VSL ---------- */
const hms = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const PLAY = '<path d="M7 4.5l12 7.5-12 7.5z" fill="#fff" stroke="none"/>';
const PAUSA = '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="#fff" stroke="none"/>';
const SONIDO = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11"/>';
const MUDO = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>';
const COMPLETA = '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>';

function showPlayer(ahora) {
  if (ahora) { document.documentElement.style.scrollBehavior = 'auto'; marco.scrollIntoView({ block: 'center' }); document.documentElement.style.scrollBehavior = ''; marco.classList.add('destello'); }
  if (!state.vsl) {
    iniciar = () => {};
    return monitor.replaceChildren(el('div', { className: 'aviso' }, el('b', { textContent: 'Ya tienes acceso' }), el('span', { textContent: 'El video se publica muy pronto. Vuelve a esta página para verlo.' })));
  }

  const v = el('video', { src: `${state.vsl.src}#t=0.1`, playsInline: true, preload: 'metadata', disablePictureInPicture: true });
  v.setAttribute('controlslist', 'nodownload noplaybackrate');
  v.oncontextmenu = (e) => e.preventDefault();
  const tap = el('button', { type: 'button', className: 'toque' }, el('i', { className: 'play' }));
  tap.setAttribute('aria-label', 'Reproducir o pausar el video');
  const mute = el('button', { type: 'button' });
  const pintaMute = () => { mute.replaceChildren(icono(v.muted ? MUDO : SONIDO)); mute.setAttribute('aria-label', v.muted ? 'Activar sonido' : 'Quitar sonido'); };
  mute.onclick = () => { v.muted = !v.muted; pintaMute(); };
  pintaMute();
  // Barra de mandos: pausa, tiempo, barra para avanzar o retroceder, sonido y pantalla completa
  const pp = el('button', { type: 'button', onclick: () => (v.paused ? iniciar().catch(() => {}) : v.pause()) });
  const pintaPP = () => { pp.replaceChildren(icono(v.paused ? PLAY : PAUSA)); pp.setAttribute('aria-label', v.paused ? 'Reproducir' : 'Pausa'); };
  const tAct = el('span', { className: 'tiempo', textContent: '0:00' }), tDur = el('span', { className: 'tiempo', textContent: '0:00' });
  const pista = el('input', { type: 'range', className: 'pista', min: 0, max: 1000, step: 1, value: 0 });
  pista.setAttribute('aria-label', 'Avanzar o retroceder el video');
  let arrastrando = false;
  pista.oninput = () => { arrastrando = true; if (v.duration) { v.currentTime = (pista.value / 1000) * v.duration; tAct.textContent = hms(v.currentTime); pinta(); } };
  pista.onchange = () => { arrastrando = false; };
  // Velocidad: cada toque pasa a la siguiente (1x → 1.5x → 2x → 1x)
  const vel = el('button', { type: 'button', className: 'vel', textContent: '1x' });
  const pintaVel = () => { vel.textContent = `${v.playbackRate}x`; vel.setAttribute('aria-label', `Velocidad ${v.playbackRate}x. Toca para cambiarla`); };
  vel.onclick = () => { const r = [1, 1.5, 2]; v.playbackRate = r[(r.indexOf(v.playbackRate) + 1) % r.length]; pintaVel(); };
  v.onratechange = pintaVel; pintaVel();
  const mandos = el('div', { className: 'mandos' }, pp, tAct, pista, tDur, vel, mute);
  const box = el('div', { className: 'video' }, v, tap, mandos);
  if (box.requestFullscreen) {
    const full = el('button', { type: 'button', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen()) }, icono(COMPLETA));
    full.setAttribute('aria-label', 'Pantalla completa');
    mandos.append(full);
  }
  const pinta = () => { const p = v.duration ? (v.currentTime / v.duration) * 100 : 0; pista.style.setProperty('--p', `${p}%`); if (!arrastrando) pista.value = Math.round(p * 10); };
  pintaPP();

  // Los mandos se esconden solos mientras se ve el video
  let quietoT;
  const despierta = () => { box.classList.remove('quieto'); clearTimeout(quietoT); if (!v.paused) quietoT = setTimeout(() => box.classList.add('quieto'), 2200); };
  box.onpointermove = box.onpointerdown = despierta;

  // Quien vuelve ve el video en marcha y sin sonido, con un cartel para activarlo. Eso no cuenta como visto.
  let previo = false, ojo;
  const cartel = el('span', { className: 'cartel vivo' }, icono(SONIDO), el('span', {}, 'El video ya está en marcha', el('br'), 'Toca para escucharlo'));
  const inicio = () => (state.vsl.resume > 5 && state.vsl.resume < v.duration - 5 ? state.vsl.resume : 0);
  const mudoEnMarcha = () => {
    if (calma) return;
    previo = true; v.muted = v.loop = true; tap.append(cartel); box.classList.add('previo');
    ojo = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => { cartel.lastChild.firstChild.textContent = 'Tu video está listo'; cartel.lastChild.lastChild.textContent = 'Toca para verlo'; }); else v.pause(); }, { threshold: 0.3 });
    ojo.observe(v);
  };
  iniciar = () => {
    if (previo) { previo = false; ojo.disconnect(); cartel.remove(); box.classList.remove('previo'); v.loop = false; v.currentTime = far = inicio(); }
    v.muted = false; pintaMute();
    return v.play();
  };

  let far = 0, sent = -1;
  const report = (beacon) => {
    if (previo || !v.duration || !v.played.length) return;
    const pct = v.ended ? 100 : (far / v.duration) * 100;
    if (pct === sent) return;
    sent = pct;
    const data = JSON.stringify({ pct, sec: far });
    if (beacon) navigator.sendBeacon('/api/vsl', new Blob([data], { type: 'application/json' }));
    else fetch('/api/vsl', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: data, keepalive: true }).catch(() => { sent = -1; });
  };
  const paint = () => {
    pinta(); tAct.textContent = hms(v.currentTime);
    if (!v.paused) requestAnimationFrame(paint);
  };
  v.onloadedmetadata = () => {
    if (v.videoWidth) marco.style.setProperty('--ar', (v.videoWidth / v.videoHeight).toFixed(4));
    tDur.textContent = hms(v.duration);
    if (!previo && inicio()) v.currentTime = far = inicio();
    paint();
  };
  v.onseeked = () => paint();
  let ultimo = 0; // lo visto solo avanza mientras se ve, no al saltar con la barra
  v.ontimeupdate = () => { const t = v.currentTime; if (!previo && t > far && t - ultimo < 2) far = t; ultimo = t; };
  v.onseeking = () => { ultimo = v.currentTime; };
  v.onplay = () => { pintaPP(); if (previo) return paint(); box.classList.add('sonando'); stopOthers(v); despierta(); paint(); };
  v.onpause = () => { pintaPP(); if (previo) return; box.classList.remove('sonando'); despierta(); report(); };
  v.onended = () => report();
  v.onplaying = () => setTimeout(report, 400);
  v.onerror = () => monitor.replaceChildren(el('div', { className: 'aviso' }, el('b', { textContent: 'El video no se pudo cargar' }), el('span', { textContent: 'Recarga la página. Si sigue igual, prueba con otro navegador.' })));
  setInterval(() => { if (!v.paused) report(); }, 5000);
  addEventListener('pagehide', () => report(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) report(true); });
  tap.onclick = () => (previo || v.paused ? iniciar().catch(() => {}) : v.pause());
  monitor.replaceChildren(box);
  if (ahora) iniciar().catch(mudoEnMarcha); else mudoEnMarcha();
}

/* ---------- Casos de éxito y trabajos ---------- */
// Vista previa sin sonido al pasar el cursor. Un toque lo reproduce con sonido desde el principio.
function stopOthers(me) {
  document.querySelectorAll('video').forEach((o) => { if (o !== me) { delete o.dataset.voz; o.pause(); } });
}
function previa(v, on) {
  if (v.dataset.voz) { if (!on && tactil) v.pause(); return; }
  if (on) { v.muted = v.loop = true; v.play().catch(() => {}); } else if (!v.paused) { v.pause(); if (v.poster) v.load(); }
}
function clip(box, v, nombre) {
  const tap = el('button', { type: 'button', className: 'toque' }, el('i', { className: 'play' }));
  tap.setAttribute('aria-label', `Reproducir o pausar: ${nombre}`);
  box.append(tap);
  const pinta = () => box.classList.toggle('sonando', !v.paused && !!v.dataset.voz);
  v.onplay = v.onpause = pinta;
  v.onended = () => { delete v.dataset.voz; pinta(); if (v.poster) v.load(); };
  tap.onclick = () => {
    if (v.dataset.voz) return v.paused ? v.play() : v.pause();
    stopOthers(v);
    v.dataset.voz = 1; v.muted = v.loop = false; v.currentTime = 0;
    v.play().then(pinta, () => {});
  };
  if (!tactil && !calma) { box.onpointerenter = () => previa(v, true); box.onpointerleave = () => previa(v, false); }
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function showCases() {
  // En el celular, el caso que está a la vista se mueve solo y sin sonido
  const mira = tactil && !calma && !navigator.connection?.saveData && 'IntersectionObserver' in window
    ? new IntersectionObserver((es) => es.forEach((e) => previa(e.target, e.isIntersecting)), { threshold: 0.75 }) : null;
  $('#fila').replaceChildren(...state.cases.map((c) => {
    const v = el('video', { src: c.poster ? c.src : `${c.src}#t=0.1`, poster: c.poster, playsInline: true, muted: true, preload: 'metadata' });
    const dur = el('span', { className: 'dato', hidden: true });
    v.onloadedmetadata = () => { if (Number.isFinite(v.duration)) { dur.textContent = mmss(v.duration); dur.hidden = false; } };
    const box = el('div', { className: 'video' }, v, dur);
    clip(box, v, c.title || 'caso de éxito');
    mira?.observe(v);
    // «Ana, 3 meses en la comunidad»: lo que va antes de la coma es el nombre
    const [nombre, ...dato] = c.title.split(', ');
    return el('figure', { className: 'caso' }, box, el('figcaption', {},
      nombre ? el('strong', { textContent: nombre }) : null, dato.length ? el('small', { textContent: dato.join(', ') }) : null,
      c.quote ? el('blockquote', {}, ...rico(c.quote)) : null));
  }));
  $('#casos').hidden = !state.cases.length;
}
document.querySelectorAll('.pieza').forEach((f) => clip(f, f.querySelector('video'), f.querySelector('.pie').firstChild.textContent));

// Cintas que se mueven solas: se repite la lista para que no se vea el corte
document.querySelectorAll('.cinta').forEach((c) => {
  const u = c.firstElementChild;
  for (let k = 0; k < Math.ceil(1500 / Math.max(300, u.scrollWidth)) + 1; k++) { const n = u.cloneNode(true); n.setAttribute('aria-hidden', 'true'); c.append(n); }
});

/* ---------- Acceso al panel ---------- */
const dlg = $('#acceso');
$('#ajustes').onclick = () => dlg.showModal();
$('#cerrar').onclick = () => dlg.close();
if (location.hash === '#ajustes') { history.replaceState(null, '', '/'); dlg.showModal(); }
$('#login').onsubmit = async (e) => {
  e.preventDefault();
  const err = dlg.querySelector('.error');
  err.textContent = '';
  try { await post('/api/admin/login', { password: $('#clave').value }); location.href = '/panel'; }
  catch (x) { err.textContent = x.message; $('#clave').select(); }
};

/* ---------- Arranque ---------- */
post('/api/state', { ref: document.referrer, host: location.hostname.replace(/^www\./, ''), utm: new URLSearchParams(location.search).get('utm_source') || '' })
  .then((s) => { state = s; showCases(); showPlayer(false); })
  .catch(() => {});
