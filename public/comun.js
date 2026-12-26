// Utilidades compartidas por la landing y la página de agenda
export const $ = (s) => document.querySelector(s);
export const tactil = matchMedia('(hover: none)').matches;
export const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k != null));
  return n;
}
export const icono = (d) => { const s = el('span'); s.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`; return s.firstChild; };
// En los textos, *palabra* sale en la itálica de la marca
export const rico = (s) => s.split('*').map((t, i) => (i % 2 ? el('em', { textContent: t }) : t));
export const plano = (s) => s.replaceAll('*', '');
export const espera = (ms) => new Promise((r) => setTimeout(r, calma ? 0 : ms));

export async function post(url, data = {}) {
  let r;
  try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); }
  catch { throw new Error('No hay conexión. Revisa tu internet y vuelve a intentarlo.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Algo falló. Vuelve a intentarlo.');
  return j;
}

