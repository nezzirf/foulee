// Plusieurs personnes sur le même appareil : chacune a ses réglages, sa tenue, ses courses et ses séances.
export const COLORS = ['#0f7a5f', '#c9401a', '#4b3a9a', '#1f5fb8', '#a8641a', '#a83a6c', '#3d5a66'];
export const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function fill(p, { settings, look, routes }) {
  p.id ??= uid(); p.color ??= COLORS[0];
  p.settings = { ...settings, ...p.settings }; p.look = { ...look, ...p.look };
  p.history ??= []; p.custom ??= []; if (!routes.includes(p.route)) p.route = routes[0];
  return p;
}
/** Lit la sauvegarde. L'ancien format (une seule personne) devient le premier profil. */
export function open(raw, defaults) {
  let d; try { d = JSON.parse(raw ?? 'null'); } catch { d = null; }
  if (d && Array.isArray(d.profiles)) { d.profiles.forEach((p) => fill(p, defaults)); return d; }
  const used = d && (d.settings || d.history?.length || d.custom?.length || d.look);
  return { version: 2, last: null, profiles: used ? [fill({ settings: d.settings, look: d.look, history: d.history, custom: d.custom, route: d.route }, defaults)] : [] };
}
export function add(store, { name, weight, vma }, defaults) {
  const taken = store.profiles.map((p) => p.color);
  const p = fill({ color: COLORS.find((c) => !taken.includes(c)) ?? COLORS[store.profiles.length % COLORS.length], settings: { name, weight, vma } }, defaults);
  store.profiles.push(p); return p;
}
