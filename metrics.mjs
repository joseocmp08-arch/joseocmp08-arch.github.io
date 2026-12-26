import { QUESTIONS } from './config.mjs';

const N = QUESTIONS.length;
const rate = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** sessions.step: 0 visita, 1 abre el filtro, 2 deja sus datos, 2+n respuestas. */
export function computeMetrics(sessions, days, now = Date.now()) {
  const count = (f) => sessions.filter(f).length;
  const visits = sessions.length;
  const opened = count((s) => s.step >= 1);
  const leads = new Set(sessions.filter((s) => s.lead_id).map((s) => s.lead_id)).size;
  const contacts = count((s) => s.step >= 2);
  const completed = count((s) => s.completed);
  const viewers = sessions.filter((s) => s.vsl_play);
  const reached = (p) => viewers.filter((s) => s.vsl_max >= p).length;

  const funnel = [
    { label: 'Visitan la web', n: visits },
    { label: 'Abren el filtro', n: opened },
    { label: 'Dejan teléfono y correo', n: contacts },
    ...QUESTIONS.slice(0, -1).map((q, i) => ({ label: `Responden: ${q.short}`, n: count((s) => s.completed || s.step >= 3 + i) })),
    { label: 'Terminan el filtro', n: completed },
    { label: 'Dan al play', n: viewers.length },
    { label: 'Ven la mitad de la VSL', n: reached(50) },
    { label: 'Ven la VSL casi entera (90 %)', n: reached(90) },
  ].map((f) => ({ ...f, pct: rate(f.n, visits) }));

  const retention = Array.from({ length: 21 }, (_, i) => ({ at: i * 5, n: reached(i * 5), pct: rate(reached(i * 5), viewers.length) }));

  const span = days || Math.min(90, Math.max(7, Math.ceil((now - Math.min(now, ...sessions.map((s) => s.created))) / 864e5) + 1));
  const byDay = new Map();
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  cursor.setDate(cursor.getDate() - span + 1);
  for (let i = 0; i < span; i++) {
    byDay.set(dayKey(cursor), { visits: 0, leads: 0 });
    cursor.setDate(cursor.getDate() + 1);
  }
  const sources = new Map();
  for (const s of sessions) {
    const d = byDay.get(dayKey(s.created));
    if (d) { d.visits++; if (s.step >= 2) d.leads++; }
    const src = sources.get(s.source) || { source: s.source, visits: 0, leads: 0, completed: 0 };
    src.visits++; if (s.step >= 2) src.leads++; if (s.completed) src.completed++;
    sources.set(s.source, src);
  }

  return {
    kpis: {
      visits, leads, completed, plays: viewers.length,
      leadRate: rate(contacts, visits),
      completionRate: rate(completed, contacts),
      playRate: rate(viewers.length, completed),
      avgWatched: viewers.length ? Math.round(viewers.reduce((a, s) => a + s.vsl_max, 0) / viewers.length) : 0,
      finishedVsl: rate(reached(90), viewers.length),
    },
    funnel, retention,
    daily: [...byDay].map(([day, v]) => ({ day, ...v })),
    sources: [...sources.values()].sort((a, b) => b.visits - a.visits).slice(0, 8),
    questions: N,
  };
}
