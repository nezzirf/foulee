import { fmtNum } from './session.js';
// Une étape : [secondes, % VMA, pente en niveaux, libellé]. Progressive, elle a en plus [vitesse, pente] à la fin.
const rep = (n, ...steps) => Array.from({ length: n }, () => steps).flat();
export const WORKOUTS = [
  { id: 'footing', name: 'Footing tranquille', text: 'Allure où tu peux parler.', steps: [[300, 50, 0, 'Échauffement'], [1200, 65, 1, 'Footing'], [300, 45, 0, 'Retour au calme']] },
  { id: '3030', name: '30/30', text: 'Court et intense, pour la VMA.', steps: [[600, 60, 0, 'Échauffement'], ...rep(10, [30, 100, 0, 'Vite'], [30, 50, 0, 'Récup']), [300, 45, 0, 'Retour au calme']] },
  { id: 'seuil', name: 'Seuil 3 × 8 min', text: 'Soutenu mais régulier.', steps: [[600, 60, 0, 'Échauffement'], ...rep(3, [480, 82, 1, 'Seuil'], [120, 50, 0, 'Récup']), [300, 45, 0, 'Retour au calme']] },
  { id: 'cotes', name: 'Côtes', text: 'De la force, sans aller vite.', steps: [[600, 60, 0, 'Échauffement'], ...rep(6, [60, 68, 7, 'Montée'], [90, 48, 0, 'Récup']), [300, 45, 0, 'Retour au calme']] },
  { id: 'pyramide', name: 'Pyramide', text: '1, 2, 3, 2, 1 min : ça monte, ça descend.', steps: [[600, 60, 0, 'Échauffement'], ...[1, 2, 3, 2, 1].flatMap((m) => [[m * 60, m === 3 ? 88 : 94, 0, `${m} min vite`], [m * 45, 50, 0, 'Récup']]), [300, 45, 0, 'Retour au calme']] },
  { id: 'marche', name: 'Marche en montée', text: 'Doux pour les genoux.', kmh: true, steps: [[240, 4, 1, 'Échauffement'], [480, 5, 6, 'Montée'], [120, 4.5, 2, 'Récup'], [480, 5, 8, 'Montée'], [240, 4, 0, 'Retour au calme']] },
];
/** Convertit en vitesses réelles, plafonnées par le réglage de vitesse max. */
export function build(w, { vma, maxSpeed }) {
  let t = 0;
  const steps = w.steps.map(([dur, x, incline, label, x2 = x, incline2 = incline]) => { const v = (y) => Math.min(maxSpeed, Math.max(1, Math.round((w.kmh ? y : vma * y / 100) * 10) / 10)), s = { start: t, dur, speed: v(x), incline, label, speed2: v(x2), incline2 }; s.ramp = s.speed !== s.speed2 || incline !== incline2; t += dur; return s; });
  return { id: w.id, name: w.name, steps, total: t };
}
/** Le bloc en cours, avec la vitesse et la pente à tenir à cet instant : elles glissent du début à la fin d'un bloc progressif. */
export const stepAt = (plan, t) => {
  const i = plan.steps.findIndex((s) => t < s.start + s.dur); if (i < 0) return null;
  const s = plan.steps[i], k = Math.max(0, (t - s.start) / s.dur);
  return { i, step: s, left: s.start + s.dur - t, speed: s.ramp ? Math.round((s.speed + (s.speed2 - s.speed) * k) * 10) / 10 : s.speed, incline: s.ramp ? Math.round(s.incline + (s.incline2 - s.incline) * k) : s.incline };
};
/** « 8,0 » ou « 8,0 → 12,0 ». */
export const span = (a, b, d = 1) => a === b ? fmtNum(a, d) : `${fmtNum(a, d)} → ${fmtNum(b, d)}`;
