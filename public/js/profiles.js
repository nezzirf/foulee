// Plusieurs personnes sur le même appareil : chacune a ses réglages, sa tenue, ses courses et ses séances.
export const COLORS = ['#0f7a5f', '#c9401a', '#4b3a9a', '#1f5fb8', '#a8641a', '#a83a6c', '#3d5a66'];
export const uid = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function fill(p, { settings, look, routes }) {
  p.id ??= uid(); p.color ??= COLORS[0];
  p.settings = { ...settings, ...p.settings }; p.look = { ...look, ...p.look };
  p.history ??= []; p.custom ??= []; if (!routes.includes(p.route)) p.route = /^parc_/.test(p.route) ? routes.find((r) => /^parc_/.test(r)) ?? routes[0] : routes[0]; // les anciens parcours du parc n'en font plus qu'un
  if (!p.resume || typeof p.resume !== 'object') p.resume = {};
  return p;
}
/** Où reprendre un long parcours : { at: mètres depuis le départ, laps: boucles finies }. */
export const resumeAt = (p, route, length) => { const r = p.resume?.[route] ?? {}; return { at: Number.isFinite(r.at) && r.at > 0 && r.at < length ? r.at : 0, laps: Number.isInteger(r.laps) && r.laps > 0 ? r.laps : 0 }; };
/** Retient la place atteinte : départ de la sortie + distance courue. Une boucle finie recommence à zéro. */
export function keepPlace(p, route, start, dist, length) { const s = start.at + Math.max(0, dist); p.resume[route] = { at: Math.round(s % length * 10) / 10, laps: start.laps + Math.floor(s / length) }; }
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

/* ---------- Sauvegarde et transfert vers un autre appareil ---------- */
const nb = (v, min, max, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const txt = (v, max, def = '') => (typeof v === 'string' ? v.slice(0, max) : def);
/** Le contenu vient de l'extérieur : on ne garde que les champs connus, du bon type. */
function clean(p, base) {
  if (!p || typeof p !== 'object' || !/^[\w-]{1,40}$/.test(p.id)) return null;
  const d = base.settings, s = p.settings ?? {}, settings = {}, look = {};
  const lim = { weight: [30, 200], vma: [6, 24], maxSpeed: [4, 16], difficulty: [10, 100], bandOpacity: [10, 100], bandSize: [44, 110] };
  for (const k in d) settings[k] = typeof d[k] === 'boolean' ? (typeof s[k] === 'boolean' ? s[k] : d[k]) : lim[k] ? nb(s[k], ...lim[k], d[k]) : d[k];
  settings.name = txt(s.name, 24).trim() || d.name; if (['haute', 'legere'].includes(s.quality)) settings.quality = s.quality;
  settings.autoSpeed = settings.autoIncline = false; // la commande du tapis se réactive à la main sur chaque appareil
  for (const [k, v] of Object.entries(p.look ?? {})) if (/^\w{1,20}$/.test(k) && typeof v === 'string' && /^#?\w{1,20}$/.test(v)) look[k] = v;
  const history = (Array.isArray(p.history) ? p.history : []).slice(0, 500).filter((h) => h && Number.isFinite(h.start) && h.start > 0 && h.start < 8e15).map((h) => ({ title: txt(h.title, 60, 'Course'), start: h.start, ...Object.fromEntries(['time', 'dist', 'climb', 'kcal', 'avgHr', 'maxHr'].map((k) => [k, nb(h[k], 0, 1e6, 0)])) }));
  const pas = (a) => (Array.isArray(a) ? [nb(a[0], 0, 7200, 60), nb(a[1], 0, 25, 5), nb(a[2], 0, 15, 0)] : null);
  const fin = (a, i) => (a?.length > i ? [nb(a[i], 0, 25, 5), nb(a[i + 1], 0, 15, 0)] : []); // bloc progressif : vitesse et pente à la fin
  const bloc = (a) => (Array.isArray(a) ? [...pas(a), ...fin(a, 3)] : null);
  const custom = (Array.isArray(p.custom) ? p.custom : []).slice(0, 200).filter((w) => w && /^[\w-]{1,40}$/.test(w.id) && Array.isArray(w.steps) && w.steps.length && w.steps.every(Array.isArray)).map((w) => ({ id: w.id, name: txt(w.name, 40, 'Séance'), text: txt(w.text, 80), kmh: true, steps: w.steps.slice(0, 500).map((a) => [Math.max(1, pas(a)[0]), pas(a)[1], pas(a)[2], txt(a[3], 40), ...fin(a, 4)]),
    ...(Array.isArray(w.blocks) && w.blocks.every((b) => b && Array.isArray(b.a)) ? { blocks: w.blocks.slice(0, 100).map((b) => ({ n: Math.round(nb(b.n, 1, 30, 1)), a: bloc(b.a), b: bloc(b.b) })) } : {}) }));
  const resume = Object.fromEntries(Object.entries(p.resume && typeof p.resume === 'object' ? p.resume : {}).slice(0, 20).filter(([k, v]) => /^\w{1,30}$/.test(k) && v && typeof v === 'object').map(([k, v]) => [k, { at: nb(v.at, 0, 1e6, 0), laps: Math.round(nb(v.laps, 0, 1e5, 0)) }]));
  return fill({ id: p.id, color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : COLORS[0], settings, look, history, custom, resume, route: txt(p.route, 30) }, base);
}
export const exportAll = (store) => JSON.stringify({ app: 'foulee-profils', version: 1, profiles: store.profiles });
export function importAll(text, base) {
  let d; try { d = JSON.parse(text); } catch { d = null; }
  const l = d?.app === 'foulee-profils' && Array.isArray(d.profiles) ? d.profiles.slice(0, 50).map((p) => clean(p, base)).filter(Boolean) : [];
  if (!l.length) throw new Error('aucun profil Foulée dans ces données.');
  return l;
}
/** Ajoute les profils. Si l'un existe déjà ici, ses réglages restent et seules les courses et séances manquantes s'ajoutent. */
export function merge(store, list) {
  const out = { profiles: 0, runs: 0 };
  for (const p of list) {
    const q = store.profiles.find((x) => x.id === p.id);
    if (!q) { store.profiles.push(p); out.profiles++; out.runs += p.history.length; continue; }
    const deja = new Set(q.history.map((h) => h.start)), neuf = p.history.filter((h) => !deja.has(h.start));
    q.history = [...q.history, ...neuf].sort((a, b) => b.start - a.start).slice(0, 500); out.runs += neuf.length;
    q.custom.push(...p.custom.filter((w) => !q.custom.some((x) => x.id === w.id)));
  }
  return out;
}
const flux = async (octets, t) => new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(t)).arrayBuffer());
/** Texte compressé, utilisable dans une adresse. */
export async function pack(text) { const b = await flux(new TextEncoder().encode(text), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
export async function unpack(code) { return new TextDecoder().decode(await flux(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), new DecompressionStream('gzip'))); }
