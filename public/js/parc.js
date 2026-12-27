// Parc de la Tête d'Or à l'échelle 1:1, d'après OpenStreetMap (tracés) et le LiDAR de l'IGN (relief, arbres, toits).
import * as T from '../vendor/three.module.js';
import { NET } from './parc-routes.js';
import { forest, meadow, sol, waterMat, weather, photo } from './nature.js';

const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let cache = null;
/** Télécharge et décompresse les données du parc (une seule fois). */
export const loadParc = () => cache ??= fetch('data/parc.gz').then(async (r) => { if (!r.ok) throw new Error('data ' + r.status); const b = await r.arrayBuffer(), z = new Uint8Array(b); return z[0] === 0x1f && z[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).json() : JSON.parse(new TextDecoder().decode(b)); }).catch((e) => { cache = null; throw e; });

/** Contour compressé (écarts en décimètres) → [[x, z], …] en mètres. */
export const ring = (f, from = 0) => { const o = []; let x = 0, z = 0; for (let i = from; i < f.length; i += 2) { x += f[i]; z += f[i + 1]; o.push([x / 10, z / 10]); } return o; };
export const inRing = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const box = (R) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of R) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } return [a, b, c, d]; };
const open = (R) => { const a = R[0], b = R.at(-1); return Math.hypot(a[0] - b[0], a[1] - b[1]) < .06 ? R.slice(0, -1) : R; };
const area = (R) => R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** Découpe un contour par un carré. */
function clip(R, x0, z0, x1, z1) {
  for (const [ax, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) {
    const o = []; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], da = (a[ax] - v) * s, db = (b[ax] - v) * s; if (da >= 0) o.push(a); if (da >= 0 !== db >= 0) { const t = da / (da - db); o.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); } }
    R = o; if (R.length < 3) return R;
  } return R;
}
class Mesh3 { // accumulateur de triangles
  p = []; u = []; c = []; n = [];
  tri(a, b, c, ua, ub, uc, col, c2 = col, c3 = c2) { this.p.push(...a, ...b, ...c); this.u.push(...ua, ...ub, ...uc); this.c.push(...col, ...c2, ...c3); }
  quad(a, b, c, d, ua, ub, uc, ud, col) { this.tri(a, b, c, ua, ub, uc, col); this.tri(a, c, d, ua, uc, ud, col); }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); return g; }
}
const lin = (h) => new T.Color(h).toArray(), rgb = (r, g, b) => new T.Color().setRGB(clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255, T.SRGBColorSpace).toArray();
function parts(list) { // [géométrie, couleur | (y) => couleur]
  const p = [], n = [], c = []; for (const [g, col] of list) { const q = g.index ? g.toNonIndexed() : g; if (!q.userData.smooth) q.computeVertexNormals(); const a = q.attributes.position; for (let i = 0; i < a.count; i++) { p.push(a.getX(i), a.getY(i), a.getZ(i)); n.push(q.attributes.normal.getX(i), q.attributes.normal.getY(i), q.attributes.normal.getZ(i)); const k = typeof col === 'function' ? col(a.getY(i)) : null; c.push(...(k !== null ? [k, k, k] : Array.isArray(col) ? col : lin(col))); } }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); o.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return o;
}
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: false }), w, h); return c; };
const tex = (w, h, draw, rep = true) => { const t = new T.CanvasTexture(canvas(w, h, draw)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

/* ---------- Façades : un motif par type de bâtiment, [largeur, hauteur] du motif en mètres ---------- */
const win = (x, a, b, w, h, frame = '#e9e4d8', glass = '#4d6470') => { x.fillStyle = 'rgba(30,24,18,.28)'; x.fillRect(a - 6, b - 5, w + 14, h + 15); x.fillStyle = frame; x.fillRect(a - 5, b - 5, w + 10, h + 10); const g = x.createLinearGradient(a, b, a + w, b + h); g.addColorStop(0, '#2b3b44'); g.addColorStop(.45, glass); g.addColorStop(.55, '#9db6c0'); g.addColorStop(.66, glass); g.addColorStop(1, '#25323a'); x.fillStyle = g; x.fillRect(a, b, w, h); x.fillStyle = 'rgba(0,0,0,.38)'; x.fillRect(a, b, w, 5); x.fillRect(a, b, 3, h); x.fillStyle = 'rgba(240,235,222,.4)'; x.fillRect(a + 3, b + 5, w * .17, h - 5); x.fillRect(a + w * .83, b + 5, w * .17, h - 5); x.fillStyle = frame; x.fillRect(a + w / 2 - 2, b, 4, h); x.fillRect(a, b + h * .35, w, 3); x.fillRect(a - 8, b + h + 5, w + 16, 5); x.fillStyle = 'rgba(30,24,18,.3)'; x.fillRect(a - 8, b + h + 10, w + 16, 3); };
const FACADES = {
  serre: [2, 2, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#a9cbc6'); g.addColorStop(.5, '#7fa9a6'); g.addColorStop(1, '#93bcb4'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#eef4f1'; for (let i = 0; i < 4; i++) { x.fillRect(i * w / 4, 0, i ? 3 : 8, h); x.fillRect(0, i * h / 4, w, i ? 2 : 7); } }],
  orangerie: [4, 9, (x, w, h) => { x.fillStyle = '#d9cfb8'; x.fillRect(0, 0, w, h); x.fillStyle = '#c6baa0'; x.fillRect(0, 0, w, h * .07); x.fillRect(0, h * .2, w, h * .02); x.fillRect(0, h * .93, w, h * .07); const m = w / 2, r = w * .3, y = h * .5; x.fillStyle = '#b9ac90'; x.beginPath(); x.arc(m, y, r + 7, Math.PI, 0); x.lineTo(m + r + 7, h * .93); x.lineTo(m - r - 7, h * .93); x.fill(); x.fillStyle = '#41545a'; x.beginPath(); x.arc(m, y, r, Math.PI, 0); x.lineTo(m + r, h * .93); x.lineTo(m - r, h * .93); x.fill(); x.strokeStyle = '#e8e4d6'; x.lineWidth = 3; for (let i = -1; i < 2; i++) { x.beginPath(); x.moveTo(m + i * r / 2, y - r * .85); x.lineTo(m + i * r / 2, h * .93); x.stroke(); } for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(m - r, y + i * h * .11); x.lineTo(m + r, y + i * h * .11); x.stroke(); } }],
  chalet: [6, 9.6, (x, w, h) => { x.fillStyle = '#eceae3'; x.fillRect(0, 0, w, h); x.fillStyle = '#3f5560'; x.fillRect(0, h * .13, w, h * .3); x.fillRect(0, h * .6, w, h * .33); x.fillStyle = '#f5f4ef'; for (let i = 0; i < 4; i++) x.fillRect(i * w / 4, h * .1, 4, h * .85); x.fillStyle = '#c9c6bb'; x.fillRect(0, h * .55, w, 5); }],
  vacherie: [4, 7, (x, w, h) => { x.fillStyle = '#e6d2a8'; x.fillRect(0, 0, w, h); x.fillStyle = '#b9a47c'; x.fillRect(0, h * .84, w, h * .16); x.fillStyle = '#d2bc8f'; x.fillRect(0, h * .3, w, 5); win(x, w * .36, h * .45, w * .28, h * .2, '#7c5a3c'); }],
  ferme: [3.4, 5, (x, w, h) => { x.fillStyle = '#f0ece2'; x.fillRect(0, 0, w, h); win(x, w * .36, h * .28, w * .28, h * .45); x.fillStyle = '#a9a496'; x.fillRect(w * .16, h * .27, w * .16, h * .47); x.fillRect(w * .68, h * .27, w * .16, h * .47); x.fillStyle = '#d8d2c3'; x.fillRect(0, h * .95, w, h * .05); }],
  pierre: [3.4, 4, (x, w, h) => { x.fillStyle = '#cdc8bc'; x.fillRect(0, 0, w, h); x.fillStyle = '#bdb7a9'; for (let i = 0; i < 8; i++) x.fillRect(0, i * h / 8, w, 2); win(x, w * .33, h * .25, w * .34, h * .5, '#e6e1d4'); }],
  bois: [3, 3, (x, w, h) => { for (let i = 0; i < 12; i++) { x.fillStyle = ['#84694f', '#765d47', '#8d7459', '#7d634b'][(i * 7 + 2) % 4]; x.fillRect(i * w / 12, 0, w / 12, h); x.fillStyle = 'rgba(25,16,8,.5)'; x.fillRect(i * w / 12, 0, 1.5, h); x.fillStyle = 'rgba(255,235,205,.10)'; x.fillRect(i * w / 12 + 1.5, 0, 1.5, h); for (let j = 0; j < 7; j++) { x.fillStyle = j % 2 ? 'rgba(30,18,8,.13)' : 'rgba(255,230,195,.08)'; x.fillRect(i * w / 12 + 2 + (j * 37 % 12), (j * 53 + i * 29) % h, 1, h * .35); } } }],
  mur: [4, 3.4, (x, w, h) => { x.fillStyle = '#ddd3bf'; x.fillRect(0, 0, w, h); win(x, w * .3, h * .25, w * .4, h * .42); }],
  petit: [3, 3, (x, w, h) => { x.fillStyle = '#a58d70'; x.fillRect(0, 0, w, h); x.fillStyle = '#937b60'; x.fillRect(0, h * .8, w, h * .2); }],
  voliere: [3, 3, (x, w, h) => { x.fillStyle = '#8f9a86'; x.fillRect(0, 0, w, h); x.fillStyle = '#5c6a58'; for (let i = 0; i < 6; i++) { x.fillRect(i * w / 6, 0, 2, h); x.fillRect(0, i * h / 6, w, 2); } }],
  tribune: [3, 3, (x, w, h) => { x.fillStyle = '#d5d1c6'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0bbae'; for (let i = 0; i < 4; i++) x.fillRect(0, i * h / 4, w, 4); }],
  tuile: [2, 2, (x, w, h) => { x.fillStyle = '#b5684a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#a85c40' : '#c07656'; x.fillRect(0, i * h / 8, w, h / 8 - 2); } }],
  lisse: [4, 4, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#ececec'; x.fillRect(0, 0, w, 3); }],
  ville: [3.2, 3.2, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, 6); win(x, w * .34, h * .2, w * .32, h * .6, '#f4f4f4', '#5a6b75'); x.fillStyle = '#b9b6ae'; x.fillRect(w * .17, h * .19, w * .13, h * .62); x.fillRect(w * .7, h * .19, w * .13, h * .62); x.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < 14; i++) { x.fillRect(w * .18, h * (.205 + i * .043), w * .11, 2); x.fillRect(w * .71, h * (.205 + i * .043), w * .11, 2); } x.strokeStyle = '#33383a'; x.lineWidth = 2; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(w * (.3 + i * .05), h * .62); x.lineTo(w * (.3 + i * .05), h * .83); x.stroke(); } x.strokeRect(w * .3, h * .62, w * .4, h * .21); }],
};

export function buildParc(world, D, { quality = 'haute', dens = 1 } = {}) {
  const S = world.scene, R = world.route, hi = quality === 'haute', rand = rng(1857), { W, H, nx, nz } = D, X0 = -770, Z0 = -880, up = [], group = new T.Group(); S.add(group);
  const add = (geo, mat, { shadow = true, cast = shadow, cull = true } = {}) => { const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = cull; group.add(m); return m; };
  const std = ({ roughness = 1, metalness = 0, ...o }) => hi || metalness || o.transparent ? new T.MeshStandardMaterial({ roughness, metalness, ...o }) : new T.MeshLambertMaterial(o), vcol = () => std({ vertexColors: true, flatShading: true });

  /* ---------- Relief ---------- */
  const g = new Float32Array(nx * nz); for (let i = 0, v = 0; i < g.length; i++) { v += D.g[i]; g[i] = v / 100; }
  const raw = (x, z) => { const u = clamp((x - X0) / 4, 0, nx - 1.001), v = clamp((z - Z0) / 4, 0, nz - 1.001), i = u | 0, j = v | 0, f = u - i, k = v - j, o = j * nx + i; return mix(mix(g[o], g[o + 1], f), mix(g[o + nx], g[o + nx + 1], f), k); };
  // Toutes les allées du parc : points tous les 2 m, rangés par cases de 16 m
  const net = NET.map((f) => { let x = 0, z = 0, y = 0; const q = []; for (let i = 2; i < f.length; i += 3) q.push([(x += f[i]) / 10, (y += f[i + 2]) / 100, (z += f[i + 1]) / 10]); const l = [q[0]]; for (let i = 1; i < q.length; i++) { const a = q[i - 1], b = q[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2)); for (let j = 1; j <= n; j++) l.push(a.map((v, k) => mix(v, b[k], j / n))); } return { w: f[0] / 20, k: f[1], l }; }), N = net.flatMap((e) => e.l.map((p) => [...p, e.w]));
  const CELL = 16, near = new Map(); N.forEach((p, i) => { const a = Math.floor(p[0] / CELL), b = Math.floor(p[2] / CELL); for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const key = (a + j) * 4096 + b + k; (near.get(key) ?? near.set(key, []).get(key)).push(i); } });
  const cell = (x, z) => near.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? [];
  // Distance à l'allée la plus proche, comptée comme si toutes faisaient 7,2 m de large (3,6 = le bord)
  const road = (x, z) => { let d = 1e9, y = 0, n = 0; for (const i of cell(x, z)) { const p = N[i], v = Math.hypot(p[0] - x, p[2] - z) - p[3]; if (v < d) { d = v; y = p[1]; n = i; } } return [d + 3.6, y, n]; };
  // Pousse un point hors de toutes les allées ; null s'il n'y a pas la place
  const clear = (x, z, need) => { for (let t = 0; t < 4; t++) { const [d, , n] = road(x, z); if (d >= need - .02) return [x, z]; const p = N[n], l = Math.hypot(x - p[0], z - p[2]); if (l < .3) return null; const k = (need - 3.6 + p[3]) / l; x = p[0] + (x - p[0]) * k; z = p[2] + (z - p[2]) * k; } return road(x, z)[0] >= need - .5 ? [x, z] : null; };
  const waters = D.waters.map((w) => ({ y: w.y / 100, o: w.o.map((r) => ring(r)), i: w.i.map((r) => ring(r)) })); const tiny = (w) => w.o.reduce((s, o) => s + Math.abs(area(open(o))), 0) < 1500;
  const wet = new Int8Array(nx * nz).fill(-1); waters.forEach((w, k) => !tiny(w) && w.o.forEach((o) => { const b = box(o); for (let j = Math.max(0, Math.floor((b[1] - Z0) / 4)); j <= Math.min(nz - 1, (b[3] - Z0) / 4); j++) for (let i = Math.max(0, Math.floor((b[0] - X0) / 4)); i <= Math.min(nx - 1, (b[2] - X0) / 4); i++) { const x = X0 + i * 4, z = Z0 + j * 4; if (inRing(o, x, z) && !w.i.some((r) => inRing(r, x, z))) wet[j * nx + i] = k; } }));
  let n1 = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i, x = X0 + i * 4, z = Z0 + j * 4; if (wet[o] >= 0) { g[o] = waters[wet[o]].y - 1.3; continue; } const m = hi ? 4.9 : 9.2; let low = 1e9, s = 0, t = 0; for (const k of cell(x, z)) { const p = N[k], d = Math.hypot(p[0] - x, p[2] - z) - p[3]; if (d < m) low = Math.min(low, p[1]); if (d < m + 5.5) { const w = clamp((m + 5.5 - d) / 5.5, 0, 1); s += w * w * p[1]; t += w * w; if (w > n1) n1 = w; } } if (t) g[o] = Math.min(mix(g[o], s / t - .16, n1), low - .1); n1 = 0; } // sous toutes les allées proches
  const height = world.height = raw;

  /* ---------- Sol peint : pelouses, bois, allées, rues ---------- */
  const px = hi ? 4096 : 2048, k = px / W, line = (c, r) => { r.forEach(([x, z], i) => i ? c.lineTo((x - X0) * k, (z - Z0) * k) : c.moveTo((x - X0) * k, (z - Z0) * k)); };
  const paint = canvas(px, Math.round(px * H / W), (c, w, h) => {
    c.fillStyle = '#a19b8f'; c.fillRect(0, 0, w, h);
    const poly = (o, holes, col) => { c.beginPath(); for (const r of [...o, ...holes]) { line(c, r); c.closePath(); } c.fillStyle = col; c.fill('evenodd'); };
    poly([ring(D.park)], [], '#6b7a41');
    const C = { forest: '#5c6336', grass: '#6d7d42', meadow: '#7a8246', savane: '#ab9d6a', pitch: '#6c8045', play: '#bfae8c', bed: '#7a5f47', plaza: '#a19c93' };
    for (const [n, o, i] of [...D.A].sort((a, b) => Object.keys(C).indexOf(a[0]) - Object.keys(C).indexOf(b[0]))) poly(o.map((r) => ring(r)), i.map((r) => ring(r)), C[n]);
    for (let i = 0; i < 2600; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,160,.05)' : 'rgba(0,50,0,.06)'; c.beginPath(); c.ellipse(rand() * w, rand() * h, (3 + rand() * 14) * k, (3 + rand() * 9) * k, rand() * 3, 0, 7); c.fill(); }
    for (const q of waters) poly(q.o, q.i, '#75714f');
    c.lineJoin = c.lineCap = 'round'; const col = { a: '#827f79', g: '#b5a182', r: '#7d746a', n: '#94866f' }, edge = { a: '#a0977f', g: '#8d8759', r: '#877f71', n: '#8d8759' };
    for (const pass of [0, 1]) for (const p of D.P) { c.beginPath(); line(c, ring(p, 2)); c.strokeStyle = pass ? col[p[0]] : edge[p[0]]; c.lineWidth = (p[1] / 10 + (pass ? 0 : .7)) * k; c.stroke(); }
    c.strokeStyle = '#54504a'; for (const p of D.P) if (p[0] === 'r' || p[0] === 'n') { const o = p[0] === 'r' ? .75 : .3; c.lineWidth = .16 * k; const r = ring(p, 2); for (const s of [-o, o]) { c.beginPath(); line(c, r.map(([x, z], i) => { const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x - (b[1] - a[1]) / l * s, z + (b[0] - a[0]) / l * s]; })); c.stroke(); } }
  });
  // Relecture à 1 px/m : où peut pousser l'herbe ?
  const small = document.createElement('canvas'); small.width = W; small.height = H; const sc = small.getContext('2d', { willReadFrequently: true }); sc.drawImage(paint, 0, 0, W, H); const bits = sc.getImageData(0, 0, W, H).data;
  const green = (x, z) => { const o = (Math.floor(z - Z0) * W + Math.floor(x - X0)) * 4; return bits[o + 1] > bits[o] * 1.02 && bits[o + 1] > bits[o + 2] * 1.35; }, dry = (x, z) => { const o = (Math.floor(z - Z0) * W + Math.floor(x - X0)) * 4; return bits[o] > bits[o + 1] * 1.03 && bits[o + 1] > bits[o + 2] * 1.4; }, wood = (x, z) => { const o = (Math.floor(z - Z0) * W + Math.floor(x - X0)) * 4; return bits[o + 1] < bits[o] * 1.1 && bits[o + 1] < 112; };
  const map = new T.CanvasTexture(paint); map.colorSpace = T.SRGBColorSpace; map.anisotropy = hi ? 16 : 4; map.flipY = false;
  const gm = sol({ map }, hi, { a: 'herbe', b: 'gravier', vert: [.96, 1.08] });
  const q = hi ? 1 : 2, CH = 32; for (let b = 0; b < nz - 1; b += CH) for (let a = 0; a < nx - 1; a += CH) {
    const nu = Math.min(CH, nx - 1 - a) / q | 0, nv = Math.min(CH, nz - 1 - b) / q | 0; if (nu < 1 || nv < 1) continue; const p = [], u = [], ix = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const I = a + i * q, J = b + j * q; p.push(X0 + I * 4, g[J * nx + I], Z0 + J * 4); u.push(I * 4 / W, J * 4 / H); if (i < nu && j < nv) { const o = j * (nu + 1) + i; ix.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2); } }
    const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(p, 3)); e.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); e.setIndex(ix); e.computeVertexNormals(); add(e, gm, { cast: false });
  }

  /* ---------- Eau : un carreau partout où le plan d'eau est proche, la rive naît du relief ---------- */
  const wm = waterMat(hi, { deep: '#2d3a27', trees: '#2b3820', shore: .16, vague: .5 }), time = { value: 0 };
  const wp = [], lake = new Int8Array(nx * nz).fill(-1), slab = (i, j, l, n) => { const x = X0 + i * 4, z = Z0 + j * 4, y = waters[n].y - .12; l *= 4; wp.push(x, y, z, x, y, z + l, x + l, y, z, x + l, y, z, x, y, z + l, x + l, y, z + l); };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { let n = -1; for (let b = -1; b < 3 && n < 0; b++) for (let a = -1; a < 3; a++) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < nx && J < nz && wet[J * nx + I] >= 0) { n = wet[J * nx + I]; break; } } lake[j * nx + i] = n; }
  for (let j = 0; j < nz; j += 8) for (let i = 0; i < nx; i += 8) { const n = lake[j * nx + i], c = []; let same = i + 8 < nx && j + 8 < nz; for (let b = j; b < Math.min(nz, j + 8); b++) for (let a = i; a < Math.min(nx, i + 8); a++) { const k = lake[b * nx + a]; if (k !== n) same = false; if (k >= 0) c.push([a, b, 1, k]); } if (same && n >= 0) slab(i, j, 8, n); else for (const q of c) slab(...q); }
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wp, 3)); wg.computeVertexNormals(); add(wg, wm, { cast: false });

  for (const w of waters) if (tiny(w)) for (const o of w.o) { // petits bassins : contour exact
    const q = open(o), hs = q.map((p) => height(...p)).sort((a, b) => a - b), sh = new T.Shape(q.map((p) => new T.Vector2(p[0], -p[1]))); for (const i of w.i) if (inRing(o, ...i[0])) sh.holes.push(new T.Path(open(i).map((p) => new T.Vector2(p[0], -p[1])))); add(new T.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, hs[hs.length >> 1] + .1, 0), wm, { cast: false });
  }

  /* ---------- Allées : chacune à sa largeur, par carrés de 260 m ---------- */
  // D'abord tous les bords, puis tous les revêtements par-dessus : aux carrefours, aucune bordure ne coupe l'allée.
  { const lay = (m) => { m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 3; return m; };
    const skin = [sol({ color: '#b5a182', side: T.DoubleSide }, hi, { a: 'gravier' }), sol({ color: '#827f79', side: T.DoubleSide }, hi, { a: 'route', force: .8 }), std({ map: tex(128, 256, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = ['#84694f', '#765d47', '#8d7459', '#7d634b'][(i * 7 + 2) % 4]; x.fillRect(0, i * h / 16, w, h / 16 - 1.5); x.fillStyle = 'rgba(25,16,8,.7)'; x.fillRect(0, (i + 1) * h / 16 - 1.5, w, 1.5); } }), side: T.DoubleSide }), lay(sol({ color: '#9a8c6c', side: T.DoubleSide }, hi, { a: 'gravier' }))], bags = new Map();
    for (const top of [0, 1]) net.forEach((e, n) => { const { l } = e, k = top ? e.k : 3, w = top ? e.w - .22 : e.w, up1 = top ? .022 + k * .008 + n % 7 * .001 : n % 7 * .001, m = l[l.length >> 1], key = k + '|' + Math.floor(m[0] / 260) + '|' + Math.floor(m[2] / 260), q = bags.get(key) ?? bags.set(key, { k, p: [], u: [], i: [] }).get(key); let s = 0;
      l.forEach((p, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, tx = (b[0] - a[0]) / L, tz = (b[2] - a[2]) / L, o = q.p.length / 3; if (i) s += Math.hypot(p[0] - a[0], p[2] - a[2]); for (const [c, h, v] of [[-w - (top ? .03 : .45), top ? -.03 : -.42, 0], [-w, up1, .012], [w, up1, .988], [w + (top ? .03 : .45), top ? -.03 : -.42, 1]]) { q.p.push(p[0] + tz * c, p[1] + h, p[2] - tx * c); q.u.push(v, s / 4); } if (i < l.length - 1) for (let j = 0; j < 3; j++) q.i.push(o + j, o + j + 4, o + j + 1, o + j + 1, o + j + 4, o + j + 5); });
      for (const p of [l[0], l.at(-1)]) { const o = q.p.length / 3, r = w + (top ? .02 : .06); q.p.push(p[0], p[1] + up1 - .003, p[2]); q.u.push(.5, 0); for (let i = 0; i <= 24; i++) { const a = i / 24 * 6.28319; q.p.push(p[0] + Math.cos(a) * r, p[1] + up1 - .003, p[2] + Math.sin(a) * r); q.u.push(.5 + Math.cos(a) * .4, Math.sin(a) * r / 4); if (i) q.i.push(o, o + i + 1, o + i); } } }); // carrefours arrondis
    for (const q of bags.values()) { const e = new T.BufferGeometry(); e.setAttribute('position', new T.Float32BufferAttribute(q.p, 3)); e.setAttribute('uv', new T.Float32BufferAttribute(q.u, 2)); e.setIndex(q.i); e.computeVertexNormals(); add(e, skin[q.k], { cast: false }); } }

  /* ---------- Bâtiments : murs sur le contour réel, toits mesurés par le LiDAR ---------- */
  const FS = hi ? 512 : 256, fac = {}, mats = {}; const mat = (n) => mats[n] ??= n === 'tuile' ? sol({ color: new T.Color(.2769, .0949, .0403), side: T.DoubleSide }, hi, { a: 'tuiles', axe: 'toit' }) : n === 'lisse' ? sol({ vertexColors: true, side: T.DoubleSide }, hi, { a: 'beton', axe: 'toit' }) : std({ map: tex(FS, Math.round(FS * FACADES[n][1] / FACADES[n][0]), (x, w, h) => { x.save(); x.scale(FS / 192, FS / 192); FACADES[n][2](x, 192, h * 192 / FS); x.restore(); const im = /serre|bois|voliere/.test(n) ? null : photo(n === 'ville' || n === 'tribune' || n === 'pierre' ? 'beton' : 'crepi', hi).image; if (im?.close) { x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = .7; x.filter = `brightness(${n === 'ville' || n === 'tribune' || n === 'pierre' ? 1.72 : 1.8}) saturate(.4)`; x.drawImage(im, 0, 0, w, h); x.restore(); } weather(x, w, h, n.length, n === 'serre' ? .5 : 1); }), vertexColors: true, side: T.DoubleSide, ...(n === 'serre' ? { roughness: .06, metalness: .15, transparent: true, opacity: .62, envMapIntensity: 1.6, color: '#dff0ea' } : {}) }), acc = (n, p) => fac[`${n}|${Math.floor(p[0] / 260)}|${Math.floor(p[1] / 260)}`] ??= new Mesh3(); // par zones de 260 m
  const wall = (m, r, base, topAt, fw, fh, col, cut = 2.5) => { let u = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .02) continue; const n = Math.max(1, Math.round(l / cut)); for (let j = 0; j < n; j++) { const s = j / n, t = (j + 1) / n, p = [mix(a[0], b[0], s), mix(a[1], b[1], s)], v = [mix(a[0], b[0], t), mix(a[1], b[1], t)], h1 = topAt(...p), h2 = topAt(...v), u1 = (u + s * l) / fw, u2 = (u + t * l) / fw; m.quad([p[0], base - 1.5, p[1]], [v[0], base - 1.5, v[1]], [v[0], h2, v[1]], [p[0], h1, p[1]], [u1, -1.5 / fh], [u2, -1.5 / fh], [u2, (h2 - base) / fh], [u1, (h1 - base) / fh], col); } u += l; } };
  const white = [1, 1, 1];
  for (const b of D.LB) {
    const r = open(ring(b.p)), [gx, gz, gw, gd] = b.g, base = b.b / 100, hg = b.h; if (area(r) < 0) r.reverse();
    const at = (x, z) => { const u = clamp(x - gx - .5, 0, gw - 1.001), v = clamp(z - gz - .5, 0, gd - 1.001), i = u | 0, j = v | 0, f = u - i, e = v - j, o = j * gw + i, z4 = (a) => hg[a] ?? 0; return base + mix(mix(z4(o), z4(o + 1), f), mix(z4(o + gw), z4(o + gw + 1), f), e) / 10; };
    const n = b.k === 'serres' ? 'serre' : FACADES[b.k] ? b.k : 'mur', F = FACADES[n]; wall(acc(n, r[0]), r, base, at, F[0], F[1], white, hi || n === 'serre' ? 2.5 : 4);
    const tile = ['vacherie', 'ferme'].includes(n) || (['mur', 'bois', 'pierre'].includes(n) && b.c[0] > b.c[2] * 1.22), rn = n === 'serre' || n === 'voliere' ? n : tile ? 'tuile' : 'lisse', m = acc(rn, r[0]), rc = rn === 'lisse' ? rgb(b.c[0] * 1.25 + 12, b.c[1] * 1.25 + 12, b.c[2] * 1.2 + 10) : white, f = FACADES[rn][0], st = n === 'serre' ? (hi ? 1 : 2) : hi ? 2 : 3, [x0, z0, x1, z1] = box(r);
    for (let z = Math.floor(z0); z < z1; z += st) for (let x = Math.floor(x0); x < x1; x += st) { const c = clip(r, x, z, x + st, z + st); if (c.length < 3) continue; const v = c.map((p) => [p[0], at(p[0], p[1]) + .02, p[1]]), uv = c.map((p) => [p[0] / f, p[1] / f]); for (const [i, j, l] of T.ShapeUtils.triangulateShape(c.map((p) => new T.Vector2(p[0], p[1])), [])) m.tri(v[i], v[l], v[j], uv[i], uv[l], uv[j], rc); }
  }
  // La ville autour, à sa vraie hauteur
  const tones = ['#e6d9c0', '#d9c6a6', '#e9e2d4', '#cfc2ae', '#dcc0a0', '#e2d3c4'].map(lin);
  D.CB.forEach((b, i) => {
    let r = open(ring(b, 5)); if (r.length < 3) return; if (area(r) < 0) r.reverse(); const base = b[0] / 100, top = base + b[1] / 10; wall(acc('ville', r[0]), r, base, () => top, 3.2, 3.2, tones[i % 6], 1e9);
    const red = b[2] > b[4] * 1.18, c = red ? rgb(b[2] * 1.35 + 20, b[3] * 1.12 + 8, b[4] * .95) : rgb(b[2] * 1.2 + 15, b[3] * 1.2 + 15, b[4] * 1.2 + 15), m = acc('lisse', r[0]), s = red ? Math.min(3, b[1] / 60) : 0, cx = r.reduce((q, p) => q + p[0], 0) / r.length, cz = r.reduce((q, p) => q + p[1], 0) / r.length;
    if (red && r.length < 7) r.forEach((p, j) => { const n = r[(j + 1) % r.length]; m.tri([p[0], top, p[1]], [cx, top + s, cz], [n[0], top, n[1]], [0, 0], [1, 1], [1, 0], c); });
    else for (const [i1, j1, l1] of T.ShapeUtils.triangulateShape(r.map((p) => new T.Vector2(p[0], p[1])), [])) m.tri([r[i1][0], top, r[i1][1]], [r[l1][0], top, r[l1][1]], [r[j1][0], top, r[j1][1]], [0, 0], [1, 0], [1, 1], c);
  });
  for (const n in fac) add(fac[n].geo(), mat(n.split('|')[0]));

  world.parcCtx = { D, add, std, vcol, height, green, wood, dry, road, clear, N, rand, group, up, time, hi, waters, mat };
  landmarks(world.parcCtx); trees(world, world.parcCtx); furniture(world, world.parcCtx); horizon(world, world.parcCtx);
  return { update(dt, p, t) { time.value = t; for (const f of up) f(dt, p, t); } };
}

/* ---------- Monuments et scènes ---------- */
function landmarks({ D, add, std, vcol, height, rand, up, hi }) {
  const place = (n) => D.places.find((p) => n.test(p.n)), B = (w, h, d, x = 0, y = 0, z = 0, r = 0) => new T.BoxGeometry(w, h, d).rotateY(r).translate(x, y, z), Cy = (a, b, h, x, y, z, n = 8) => new T.CylinderGeometry(a, b, h, n).translate(x, y, z), Sp = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new T.IcosahedronGeometry(r, 1).scale(sx, sy, sz).translate(x, y, z);
  const put = (geo, x, z, ry = 0, y = height(x, z), m = vcol()) => { const o = add(geo, m); o.position.set(x, y, z); o.rotation.y = ry; return o; };

  // Porte des Enfants du Rhône : grille en fer forgé, dorures, 32 m de large, 11 m de haut
  const iron = tex(1024, 352, (x, w, h) => { x.clearRect(0, 0, w, h); const s = w / 32, y = (m) => h - m * s; x.strokeStyle = '#1f3a30'; x.fillStyle = '#1f3a30'; x.lineWidth = 4; for (let m = .2; m < 32; m += .24) { const c = Math.abs(m - 16), t = c < 3.6 ? 6.3 + Math.sqrt(Math.max(0, 12.9 - c * c)) * .75 : c < 9 ? 5.2 : 4.4; x.fillRect(m * s, y(t), 2.4, t * s); x.fillStyle = '#d8ab3c'; x.beginPath(); x.moveTo(m * s - 2, y(t)); x.lineTo(m * s + 1, y(t + .34)); x.lineTo(m * s + 4, y(t)); x.fill(); x.fillStyle = '#1f3a30'; } for (const a of [.35, 1.5, 4]) x.fillRect(0, y(a), w, 5); x.strokeStyle = '#d8ab3c'; x.lineWidth = 3; for (let m = 1; m < 32; m += 2) { x.beginPath(); x.arc(m * s, y(2.7), .55 * s, 0, 7); x.stroke(); x.beginPath(); x.arc(m * s, y(4.9), .35 * s, 0, 7); x.stroke(); } x.lineWidth = 5; x.beginPath(); x.arc(16 * s, y(6.4), 3.5 * s, Math.PI, 0); x.stroke(); x.beginPath(); x.arc(16 * s, y(8.2), 1 * s, 0, 7); x.fillStyle = '#d8ab3c'; x.fill(); }, false);
  const gate = place(/Enfants du Rhône/); if (gate) {
    const ry = Math.PI / 2 + .55, m = std({ map: iron, alphaTest: .35, side: T.DoubleSide, metalness: .3, roughness: .5 }), o = put(new T.PlaneGeometry(32, 11).translate(0, 5.5, 0), gate.x, gate.z, ry, undefined, m); o.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: iron, alphaTest: .35 });
    const c = []; for (const [x, h] of [[-16, 5.5], [-9, 7.4], [-3.8, 8.6], [3.8, 8.6], [9, 7.4], [16, 5.5]]) c.push([B(.8, h, .8, x, h / 2, 0), '#274338'], [B(1.2, .5, 1.2, x, .25, 0), '#cfc8b8'], [B(1.1, .3, 1.1, x, h, 0), '#d8ab3c'], [Cy(.08, .42, .9, x, h + .6, 0), '#d8ab3c'], [Sp(.26, x, h + 1.2, 0), '#e3bb52']); put(parts(c), gate.x, gate.z, ry);
  }
  // Autres entrées : piliers de pierre et grille
  for (const p of D.places) if (/^Porte/.test(p.n) && p.x !== undefined && p !== gate) put(parts([[B(.9, 3.6, .9, -3.2, 1.8, 0), '#cfc8b8'], [B(.9, 3.6, .9, 3.2, 1.8, 0), '#cfc8b8'], [B(1.15, .25, 1.15, -3.2, 3.7, 0), '#b9b1a0'], [B(1.15, .25, 1.15, 3.2, 3.7, 0), '#b9b1a0']]), p.x, p.z, p.z > 300 ? .55 : 0);

  // Île du Souvenir : esplanade, escaliers et monument aux morts de Tony Garnier (pierre blanche)
  { const st = '#e9e4d6', sh = '#d5cebc', x = 757 - 770, z = 655 - 880, ry = Math.atan2(-42, 58), y = height(x, z), c = [[B(17, 1.2, 17, 0, .6, 0), sh], [B(14, 1, 14, 0, 1.7, 0), st], [B(9, 7, 9, 0, 5.7, 0), st], [B(9.8, .6, 9.8, 0, 9.4, 0), sh], [B(6.4, 1.2, 3.4, 0, 10.2, 0), st]];
    for (let i = 0; i < 9; i++) c.push([B(8, .28, .5, 0, .14 + i * .24, 10.6 - i * .42), i % 2 ? st : sh]);
    for (const s of [-1, 1]) for (let i = -1; i < 2; i++) c.push([B(.7, 2.5, .6, i * 2.1, 12, s * 1.1), st], [Sp(.34, i * 2.1, 13.5, s * 1.1), st], [B(.9, .6, .7, i * 2.1, 12.9, s * 1.1), st]); // porteurs
    c.push([B(6.2, .35, 1.5, 0, 13.35, 0), sh], [Sp(.5, 0, 13.7, 0, 4.2, .7, 1), st]); // gisant
    for (const s of [-1, 1]) c.push([B(.35, 4.6, 5.4, s * 4.6, 5.4, 0), sh], [B(5.4, 4.6, .35, 0, 5.4, s * 4.6), sh]); put(parts(c), x, z, ry, y).scale.setScalar(.72);
    const cc = []; for (const [a, b] of [[745, 682], [719, 710], [702, 694], [729, 667]]) { const X = a - 770, Z = b - 880; cc.push([B(1, 3.4, 9, X, height(X, Z) + 1.5, Z, ry), st], [B(1.3, .3, 9.4, X, height(X, Z) + 3.3, Z, ry), sh]); } put(parts(cc), 0, 0, 0, 0);
    const s2 = []; for (let i = 0; i < 10; i++) s2.push([B(20, .5, .9, 0, 2.6 - i * .3, 1 + i * .8), i % 2 ? st : sh]); put(parts(s2), 684 - 770, 722 - 880, ry, 0); }

  // Vélodrome : anneau relevé en béton
  const v = place(/Piste Vélo/); if (v?.i?.length) { const o = open(ring(v.p)), n = open(ring(v.i[0])), N = 120, cx = (box(o)[0] + box(o)[2]) / 2, cz = (box(o)[1] + box(o)[3]) / 2, ray = (r, a) => { let b = 0; const dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = ((p[0] - cx) * ez - (p[1] - cz) * ex) / den, u = ((p[0] - cx) * dz - (p[1] - cz) * dx) / den; if (t > b && u >= 0 && u <= 1) b = t; } return b; }, m = new Mesh3(), y = height(cx, cz) + .1, c = lin('#dcd6c8'), d = lin('#bcb5a6'), P = [], K = 4; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, ri = ray(n, a), ro = ray(o, a), bank = 1.1 + 2.6 * Math.abs(Math.sin(a)) ** 2, C = Math.cos(a), Z = Math.sin(a), row = []; for (let j = 0; j <= K; j++) { const q = mix(ri, ro, j / K), X = cx + C * q, W = cz + Z * q; row.push([X, Math.max(height(X, W) + .22, y + bank * (j / K) ** 1.5), W]); } row.push([cx + C * (ro + .5), row[K][1] - 4, cz + Z * (ro + .5)]); P.push(row); if (i) for (let j = 0; j <= K; j++) { const p = P[i - 1], q = P[i], z = [0, 0]; m.quad(p[j], q[j], q[j + 1], p[j + 1], z, z, z, z, j < K ? c : d); } } add(m.geo(), std({ vertexColors: true, side: T.DoubleSide })); }

  // Embarcadère : pédalos, et cygnes sur le lac
  const boat = parts([[B(1.5, .4, 2.6, 0, .2, 0), '#f2f2ee'], [B(1.1, .5, .3, 0, .6, -.4), '#2f6fd6'], [B(.35, .5, 2.7, -.75, .15, 0), '#e0452f'], [B(.35, .5, 2.7, .75, .15, 0), '#e0452f']]), bm = vcol(), wy = -.12; const boats = [];
  for (let i = 0; i < 14; i++) { const dock = i < 9, o = put(boat, dock ? 372 - 770 + i * 9 : 440 - 770 + rand() * 230, dock ? 984 - 880 + (i % 2) : 760 - 880 + rand() * 130, dock ? 0 : rand() * 6, wy, bm); boats.push([o, rand() * 6, dock]); }
  const swan = parts([[Sp(.32, 0, .16, 0, 1, .7, 1.6), '#fbfbf8'], [Cy(.05, .07, .6, 0, .5, .42, 5), '#fbfbf8'], [Sp(.09, 0, .82, .47), '#fbfbf8'], [B(.05, .05, .14, 0, .8, .59), '#e07a2a']]); const lake = D.waters.reduce((a, w) => w.o[0].length > a.o[0].length && w.y === 0 ? w : a, { o: [[]] });
  for (let i = 0; i < 10; i++) boats.push([put(swan, [-440, -330, -110, 20, 130][i % 5] + rand() * 22 + 40, [40, -40, -290, -380, -260][i % 5] + rand() * 22, rand() * 6, wy, bm), rand() * 6, false]); void lake;
  up.push((dt, p, t) => { for (const [o, f, dock] of boats) { o.position.y = wy + Math.sin(t * 1.3 + f) * .03; if (!dock) { o.rotation.y += dt * .05 * Math.sin(t * .1 + f); } } });

  // Plaine africaine : girafes ; parc aux Daims : daims
  const beasts = (n, geo, N, s) => { const q = place(n); if (!q?.p) return; const r = ring(q.p), b = box(r), m = std({ vertexColors: true }); let k = 0; for (let g = 0; g < 400 && k < N; g++) { const x = mix(b[0], b[2], rand()), z = mix(b[1], b[3], rand()); if (!inRing(r, x, z)) continue; const o = put(geo, x, z, rand() * 6.3, undefined, m); o.scale.setScalar(s * mix(.85, 1.1, rand())); k++; } };
  const leg = (h, w, l, y, c) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [Cy(.07, .09, h, a * w, y, b * l, 6), c]);
  const spots = []; for (let i = 0; i < 16; i++) spots.push([B(.16, .26, .26, (i % 2 ? -1 : 1) * .39, 2.35 + (i * .37 % .7), -.75 + (i * .53 % 1.5)), '#9a5a2a']);
  beasts(/Plaine Africaine/, parts([...leg(1.9, .28, .7, .95, '#d9ae66'), [Sp(.55, 0, 2.5, 0, .75, .8, 1.9), '#d9ae66'], [Cy(.13, .27, 2.6, 0, 0, 0, 7).rotateX(.35).translate(0, 3.9, 1.25), '#d9ae66'], [B(.24, .28, .62, 0, 5.15, 1.9), '#d9ae66'], [Cy(.03, .03, .25, -.08, 5.4, 1.75, 4), '#6a4426'], [Cy(.03, .03, .25, .08, 5.4, 1.75, 4), '#6a4426'], ...spots]), 5, 1);
  beasts(/Parc aux Daims/, parts([...leg(.6, .13, .32, .3, '#8a5f3a'), [Sp(.27, 0, .75, 0, .8, .85, 1.8), '#a9713f'], [Cy(.07, .11, .4, 0, 0, 0, 6).rotateX(.5).translate(0, 1.02, .5), '#a9713f'], [B(.13, .15, .28, 0, 1.24, .68), '#a9713f'], [Cy(.012, .02, .35, -.08, 1.45, .58, 4), '#6a5138'], [Cy(.012, .02, .35, .08, 1.45, .58, 4), '#6a5138']]), hi ? 14 : 8, 1.1);
}

/* ---------- Arbres : un par arbre réel (position, hauteur, largeur et teinte mesurées) ---------- */
function trees(world, { D, vcol, height, road, clear, up, hi, green, wood, dry, rand }) {
  const N = D.T.length / 9, list = [], tint = [[.345, .435, .190], [.232, .305, .150], [.262, .330, .185], [.375, .445, .210]];
  const mean = [0, 0, 0]; for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) mean[c] += D.T[i * 9 + 5 + c] / N;
  const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), V = new T.Vector3(), Z = new T.Vector3(), C = new T.Color();
  for (let i = 0; i < N; i++) { const o = i * 9; let x = D.T[o] / 10, z = D.T[o + 1] / 10; const h = D.T[o + 2] / 10, k = D.T[o + 4], [d] = road(x, z), low = h * [.25, 0, 0, 0][k] < 4.4; let r = D.T[o + 3] / 10; const need = 4.3 + (low ? Math.min(r, 2.6) : 0); if (low) r = Math.min(r, Math.max(1, (Math.max(d, need) - 3.8) / (k ? 1.36 : 1.2))); // branches basses : jamais au-dessus de l'allée
    // on dégage juste l'allée
    if (d < need) { const q = clear(x, z, need) ?? clear(x, z, 4.2); if (!q) continue; [x, z] = q; }
    const b = tint[k], f = [0, 1, 2].map((c) => clamp((D.T[o + 5 + c] / mean[c]) ** .6, .76, 1.26)); C.setRGB(b[0] * f[0], b[1] * f[1], b[2] * f[2], T.SRGBColorSpace); list.push({ x, z, y: height(x, z) - .12, h, r: r * 1.12, k, c: C.toArray() }); }

  // Herbe et pâquerettes autour du coureur, jamais sur une allée
  const herb = meadow(world.scene, { hi, colors: ['#78873f', '#66763a', '#a8955a'], bands: [.74, .15, .01, .10], style: (x, z, k) => wood(x, z) ? [k < .8 ? 1 : 0, .10 + k * .12, .35 + k * .6] : dry(x, z) ? [1, .22 + k * .25, 1.5 + k * .5] : null, flower: [['#fbfaf0', .014, .10], ['#f0cf3a', .016, .13]], height, ok: (x, z) => { const s = dry(x, z); if (!s && !green(x, z)) return 0; const e = (road(x, z)[0] - 3.62 - .2 * Math.sin(x * 1.7) * Math.sin(z * 1.3)) / 1.1; return s ? Math.min(e, .2) : wood(x, z) ? Math.min(e, .62) : e; } }); up.push((dt, p) => herb(p));

  // Roseraies et École de botanique : massifs dans les vrais jardins
  const heads = (col, fine = true) => { const m = new Mesh3(), c = lin(col), d = c.map((v) => v * .45), R = rng(9); for (let i = 0; i < 15; i++) { const a = i * 2.4, y = .30 + R() * .62, q = Math.sqrt(Math.max(.05, 1 - y * y * .85)) * .98, n = [Math.cos(a) * q, y * .9, Math.sin(a) * q], s = .055 + R() * .03, t = new T.Vector3(...n).normalize(), u = new T.Vector3(-t.z, 0, t.x).normalize(), v = new T.Vector3().crossVectors(t, u), P = (k, r, e) => [n[0] * .9 + (u.x * Math.cos(k) + v.x * Math.sin(k)) * r + t.x * e, n[1] + (v.y * Math.sin(k)) * r + t.y * e, n[2] * .9 + (u.z * Math.cos(k) + v.z * Math.sin(k)) * r + t.z * e]; if (!fine) { const c1 = c.map((v) => v * .8); m.tri(P(.8, s * 1.1, .02), P(2.37, s * 1.1, .02), P(3.94, s * 1.1, .02), [0, 0], [0, 0], [0, 0], c1); m.tri(P(.8, s * 1.1, .02), P(3.94, s * 1.1, .02), P(5.51, s * 1.1, .02), [0, 0], [0, 0], [0, 0], c1); continue; } for (let j = 0; j < 6; j++) { const k = j / 6 * 6.283, l = k + 1.047; m.tri(P(0, 0, .035), P(k, s, .02), P(l, s, .02), [0, 0], [0, 0], [0, 0], d, c); m.tri(P(k, s, .02), P(k + .5, s * .75, -.03), P(l, s, .02), [0, 0], [0, 0], [0, 0], c); } } return m.geo(); };
  const roses = ['#b3243a', '#dc95a6', '#ece3d2', '#d99a34', '#c9552f'], beds = roses.map(() => []), rm = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), leafy = new T.Color();
  for (const p of D.places) { if (!p.p || p.t !== 'garden') continue; const rose = /Roseraie/.test(p.n), bot = /École|mexicain|Alpin/.test(p.n); if (!rose && !bot) continue; const r = ring(p.p), b = box(r), area = (b[2] - b[0]) * (b[3] - b[1]), n = Math.min(hi ? 1500 : 600, area * (rose ? .055 : .08));
    for (let i = 0, g = 0; i < n && g < n * 12; g++) { const cx = mix(b[0], b[2], rand()), cz = mix(b[1], b[3], rand()), kind = Math.floor(rand() * 5); if (!inRing(r, cx, cz)) continue; for (let j = 0; j < 7 && i < n; j++) { const x = cx + (j % 4 - 1.5) * .95, z = cz + (j > 3 ? .95 : 0); if (!inRing(r, x, z) || !green(x, z) || road(x, z)[0] < 5) continue; const s = mix(.8, 1.3, rand()), w = s * .56, t = s * mix(.75, .95, rand()); { const y = height(x, z); M.compose(V.set(x, y - .02, z), Q.setFromAxisAngle(Y, rand() * 6), Z.set(w, t, w)); beds[kind].push(...M.elements); leafy.set(['#4c6230', '#58703a', '#435a2f'][i % 3]); list.push({ x, z, y: y - .03, h: t, r: w, k: 3, c: leafy.toArray() }); } i++; } }
  }
  roses.forEach((c, i) => duo(world.scene, up, heads(c), heads(c, false), rm, beds[i], hi ? 34 : 18, hi ? 200 : 110));
  world.wood = list; const F = forest(world.scene, world.gl, list, { hi, sun: world.sunDir }); world.kits.push(F); up.push((dt, p, t) => F.update(p, t));
}

/** Statue drapée sur son socle : robe plissée, buste, tête coiffée, bras replié. */
function statue(fine = true) {
  const st = '#d6d0c2', pl = '#bdb5a4', out = [], B = (w, h, d, y) => new T.BoxGeometry(w, h, d).translate(0, y, 0), soft = (g) => { g = g.index ? g.toNonIndexed() : g; g.userData.smooth = true; return g; };
  out.push([B(1.25, .18, 1.25, .09), pl], [B(1.0, 1.05, 1.0, .70), st], [B(1.12, .10, 1.12, 1.27), pl], [B(.86, .10, .86, 1.36), st]);
  const prof = [[.30, 0], [.315, .12], [.27, .45], [.235, .80], [.215, 1.0], [.165, 1.14], [.175, 1.26], [.205, 1.40], [.175, 1.52], [.085, 1.60], [.062, 1.68]], nu = fine ? 40 : 11, nv = fine ? 44 : 10, p = [], ix = [], at = (t) => { const k = Math.min(prof.length - 1.001, t * (prof.length - 1)), i = k | 0, f = k - i, s = f * f * (3 - 2 * f); return [mix(prof[i][0], prof[i + 1][0], s), mix(prof[i][1], prof[i + 1][1], f)]; };
  for (let j = 0; j <= nv; j++) { const [r, y] = at(j / nv), low = clamp(1 - y / 1.05, 0, 1); for (let i = 0; i <= nu; i++) { const a = i / nu * 6.28319, k = 1 + (.045 + .055 * low) * Math.sin(a * 11 + Math.sin(y * 3) * 1.1) * (y < 1.45 ? 1 : 0) + .05 * low * Math.sin(a * 4 + 1), w = y > 1.05 ? 1.16 : 1.04, dp = y > 1.05 ? .74 : .86; p.push(Math.cos(a) * r * k * w + .035 * Math.sin(y * 2.4), y + 1.41, Math.sin(a) * r * k * dp + (y > .3 && y < .75 ? .035 * Math.max(0, Math.sin(a) * Math.cos(a - 1)) : 0)); if (i < nu && j < nv) { const o = j * (nu + 1) + i; ix.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2); } } }
  const robe = new T.BufferGeometry(); robe.setAttribute('position', new T.Float32BufferAttribute(p, 3)); robe.setIndex(ix); robe.computeVertexNormals(); out.push([soft(robe), st]);
  const ball = (r, x, y, z, a = 1, b = 1, c = 1) => soft(new T.SphereGeometry(r, fine ? 18 : 6, fine ? 14 : 5).scale(a, b, c).translate(x, y, z)), limb = (a, b, r1, r2) => { const A = new T.Vector3(...a), D = new T.Vector3(...b).sub(A), g = new T.CylinderGeometry(r2, r1, D.length(), fine ? 10 : 4, 1).translate(0, D.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), D.clone().normalize())); return soft(g.translate(...a)); };
  const x = .045, y = 1.41; out.push([ball(.095, x, y + 1.80, .01, .82, 1.12, .95), st], [ball(.104, x, y + 1.835, -.018, .92, .95, 1), st], [ball(.05, x, y + 1.86, -.12), st], [ball(.018, x, y + 1.785, .102), st]);
  for (const s of [-1, 1]) out.push([ball(.072, x + s * .19, y + 1.47, 0), st]);
  out.push([limb([x + .20, y + 1.46, 0], [x + .27, y + 1.16, .03], .058, .045), st], [ball(.046, x + .27, y + 1.16, .03), st], [limb([x + .27, y + 1.16, .03], [x + .07, y + 1.21, .21], .043, .032), st], [ball(.036, x + .05, y + 1.22, .22), st], [limb([x - .20, y + 1.46, 0], [x - .27, y + 1.15, -.02], .058, .045), st], [ball(.046, x - .27, y + 1.15, -.02), st], [limb([x - .27, y + 1.15, -.02], [x - .25, y + .90, .08], .043, .032), st], [ball(.038, x - .25, y + .87, .09), st]);
  return parts(out);
}

/** Objets répétés : modèle détaillé autour du coureur, silhouette simple au loin. mats : matrices bout à bout. */
function duo(scene, up, fine, coarse, mat, mats, near, far = 1e9, cast = false) {
  const N = mats.length / 16; if (!N) return; const all = Float32Array.from(mats), A = new T.InstancedMesh(fine, mat, N), B = new T.InstancedMesh(coarse, mat, N); let lx = 1e9, lz = 1e9;
  A.castShadow = cast; for (const m of [A, B]) { m.receiveShadow = true; m.frustumCulled = false; m.count = 0; scene.add(m); }
  up.push((dt, p) => {
    if (Math.hypot(p.x - lx, p.z - lz) < 3) return; lx = p.x; lz = p.z; const n = [0, 0];
    for (let o = 0; o < all.length; o += 16) { const d = Math.hypot(all[o + 12] - lx, all[o + 14] - lz), k = d < near ? 0 : d < far ? 1 : 2; if (k < 2) [A, B][k].instanceMatrix.array.set(all.subarray(o, o + 16), 16 * n[k]++); }
    [A, B].forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n[k] * 16); m.instanceMatrix.needsUpdate = true; });
  });
}

/* ---------- Mobilier réel : lampadaires, bancs, corbeilles, statues, haies, grille ---------- */
function furniture(world, { D, add, std, vcol, height, road, clear, N, up, hi }) {
  const Cy = (a, b, h, y, n = 6) => new T.CylinderGeometry(a, b, h, n).translate(0, y, 0), B = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z), gn = '#24463a', tube = (a, b, h, y, n) => new T.CylinderGeometry(a, b, h, n, 1, true).translate(0, y, 0);
  const plain = { lamp: parts([[tube(.05, .09, 3.9, 1.95, 4), gn], [tube(.18, .11, .40, 4.13, 5), '#e9e4cf'], [tube(.02, .21, .24, 4.44, 5), gn]]), bench: parts([[B(1.9, .05, .42, 0, .45, 0), '#3b5a41'], [B(1.9, .33, .04, 0, .72, -.245), '#3b5a41'], [B(1.7, .42, .3, 0, .2, 0), '#2a3230']]), bin: parts([[Cy(.235, .22, .80, .42, 7), '#38503d']]), statue: statue(false) };
  const kinds = { lamp: [parts([[Cy(.042, .075, 3.5, 2.1, 12), gn], [Cy(.10, .15, .55, .30, 10), gn], [Cy(.17, .19, .10, .05, 10), gn], [Cy(.085, .085, .05, .60, 12), gn], [Cy(.075, .06, .06, 1.25, 12), gn], [Cy(.10, .05, .12, 3.86, 10), gn], [Cy(.175, .105, .40, 4.13, 6), '#e9e4cf'], ...[0, 1, 2, 3, 4, 5].map((i) => [new T.CylinderGeometry(.009, .009, .42, 4).rotateX(-.17).translate(0, 4.13, .142).rotateY(i * 1.0472 + .5236), gn]), [Cy(.19, .21, .035, 4.34, 6), gn], [Cy(.06, .20, .13, 4.42, 6), gn], [Cy(.012, .035, .14, 4.55, 8), gn]]), .4], bench: [parts([...[-.17, -.06, .05, .16].map((z) => [B(1.9, .035, .085, 0, .45, z), '#3b5a41']), ...[.60, .72, .84].map((y, i) => [B(1.9, .085, .03, 0, y, -.225 - i * .022), '#3b5a41']), ...[-.78, 0, .78].flatMap((x) => [[B(.05, .43, .05, x, .215, .17), '#23292a'], [B(.05, .43, .05, x, .215, -.17), '#23292a'], [B(.05, .05, .44, x, .415, 0), '#23292a'], [B(.05, .48, .035, x, .67, -.265), '#23292a']]), ...[-.93, .93].flatMap((x) => [[B(.045, .04, .42, x, .64, 0), '#23292a'], [B(.045, .22, .04, x, .54, .18), '#23292a']])]), .6], bin: [parts([...Array.from({ length: 14 }, (_, i) => [new T.BoxGeometry(.07, .72, .02).translate(0, .43, .22).rotateY(i * .4488), '#3f5a45']), [Cy(.19, .19, .68, .42, 12), '#1f2623'], [Cy(.245, .245, .04, .80, 16), '#2d3a30'], [Cy(.235, .235, .03, .10, 16), '#2d3a30']]), .3], statue: [statue(), .9] };
  const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), V = new T.Vector3(), O = new T.Vector3(1, 1, 1);
  for (const n in kinds) { const mats = []; for (const [a, b, dir] of D.furn[n]) { let x = a / 10, z = b / 10; const [d, , i] = road(x, z); let ry = dir >= 0 ? -dir * Math.PI / 180 + Math.PI : 0; if (d < 60) { const p = N[i]; if (dir < 0) ry = Math.atan2(p[0] - x, p[2] - z); if (d < 4.2) { const q = clear(x, z, 4.4); if (!q) continue; [x, z] = q; } } M.compose(V.set(x, height(x, z) - .03, z), Q.setFromAxisAngle(Y, ry), O); mats.push(...M.elements); } duo(world.scene, up, kinds[n][0], plain[n], n === 'statue' ? sol({ vertexColors: true }, hi, { a: 'crepi', axe: 'roche', force: .8 }) : std({ vertexColors: true, flatShading: n !== 'lamp' }), mats, hi ? 60 : 34, 1e9, true); }
  const hedge = new Mesh3(), hc = lin('#4b7a38'), hd = lin('#5f9145'), z2 = [0, 0]; for (const f of D.hedges) { const r = ring(f); for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .2 || road(...a)[0] < 4.6) continue; const nx = -(b[1] - a[1]) / l * .45, nz = (b[0] - a[0]) / l * .45, y1 = height(...a), y2 = height(...b), P = (p, s, y) => [p[0] + nx * s, y, p[1] + nz * s]; hedge.quad(P(a, 1, y1 - .2), P(b, 1, y2 - .2), P(b, 1, y2 + 1.2), P(a, 1, y1 + 1.2), z2, z2, z2, z2, hc); hedge.quad(P(b, -1, y2 - .2), P(a, -1, y1 - .2), P(a, -1, y1 + 1.2), P(b, -1, y2 + 1.2), z2, z2, z2, z2, hc); hedge.quad(P(a, 1, y1 + 1.2), P(b, 1, y2 + 1.2), P(b, -1, y2 + 1.2), P(a, -1, y1 + 1.2), z2, z2, z2, z2, hd); } }
  if (hedge.p.length) add(hedge.geo(), sol({ vertexColors: true, side: T.DoubleSide }, hi, { a: 'haie', axe: 'haie' }));
  // Grille d'enceinte
  const bars = tex(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.fillStyle = '#24463a'; for (let i = 0; i < 8; i++) x.fillRect(i * 8, 4, 2, 60); x.fillRect(0, 12, 64, 3); x.fillRect(0, 54, 64, 3); }); const fence = new Mesh3(), pk = open(ring(D.park)); let u = 0;
  pk.forEach((a, i) => { const b = pk[(i + 1) % pk.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 8)); for (let j = 0; j < n; j++) { const p = [mix(a[0], b[0], j / n), mix(a[1], b[1], j / n)], q = [mix(a[0], b[0], (j + 1) / n), mix(a[1], b[1], (j + 1) / n)], w = l / n; if (road(...p)[0] < 6 || road(...q)[0] < 6) { u += w; continue; } const y1 = height(...p), y2 = height(...q); fence.quad([p[0], y1, p[1]], [q[0], y2, q[1]], [q[0], y2 + 2.2, q[1]], [p[0], y1 + 2.2, p[1]], [u, 0], [u + w, 0], [u + w, .999], [u, .999], [1, 1, 1]); u += w; } });
  add(fence.geo(), std({ map: bars, alphaTest: .4, side: T.DoubleSide }), { cast: false });
}

/* ---------- Horizon : vraies collines sur 9 km, tours de la Part-Dieu, Fourvière ---------- */
function horizon(world, { D, add, std, vcol, hi }) {
  const { n, s, h } = D.far, e = hi ? 1 : 2, st = 2 * s / n, m = new Mesh3(), P = (i, j) => { const x = -s + (i + .5) * st, z = -s + (j + .5) * st; return [x, h[j * n + i] - (Math.abs(x) < 715 && Math.abs(z) < 825 ? 30 : 1.5), z]; }, a1 = lin('#7d9a63'), a2 = lin('#5d8150'), a3 = lin('#a9a48c'), zz = [0, 0];
  for (let j = 0; j < n - e; j += e) for (let i = 0; i < n - e; i += e) { const a = P(i, j), b = P(i, j + e), c = P(i + e, j + e), d = P(i + e, j), sl = Math.max(a[1], b[1], c[1], d[1]) - Math.min(a[1], b[1], c[1], d[1]), w = clamp((sl / e - 5) / 14, 0, 1), town = clamp(1.5 - Math.hypot(a[0], a[2]) / 4500, 0, 1) * (1 - w), k = .94 + .06 * Math.sin(i * 1.7 + j * 2.3); m.quad(a, b, c, d, zz, zz, zz, zz, a1.map((v, q) => mix(mix(v, a2[q], w), a3[q], town * .8) * k)); }
  add(m.geo(), std({ vertexColors: true, flatShading: true }), { cast: false, cull: false }).receiveShadow = false;
  // Arrière-plan : la ville continue au-delà des bâtiments relevés (îlots génériques)
  { const N = hi ? 1500 : 700, bm = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1).translate(0, .5, 0), std({}), N), M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), C = new T.Color(), R = rng(69), col = ['#d8cab0', '#cbbba2', '#e0d6c4', '#c9a58a', '#bfb8ab']; let k = 0; for (let g = 0; g < N * 6 && k < N; g++) { const x = (R() - .5) * 6400, z = (R() - .35) * 6400; if (Math.abs(x) < 800 && Math.abs(z) < 910) continue; const i = Math.round((x + s) / st - .5), j = Math.round((z + s) / st - .5), y = h[j * n + i]; if (y < 1.2 || Math.abs(h[j * n + i + 1] - y) > 9 || Math.abs(h[j * n + n + i] - y) > 9) continue; M.compose(new T.Vector3(x, y - 6, z), Q.setFromAxisAngle(Y, x > 700 ? .08 : -.1), new T.Vector3(18 + R() * 40, 16 + R() * 16, 14 + R() * 26)); bm.setMatrixAt(k, M); bm.setColorAt(k++, C.set(col[g % 5])); } bm.count = k; bm.frustumCulled = false; world.scene.add(bm); }
  // Positions réelles converties en mètres depuis le centre de la carte
  const at = (lat, lon) => [(lon - 4.85181) * 77640 + 18, -(lat - 45.7785) * 111150], W = (g, x, y, z) => g.translate(x, y, z), list = [];
  const tower = (lat, lon, hh, w, d, c, top) => { const [x, z] = at(lat, lon), y = 5; list.push([W(new T.BoxGeometry(w, hh, d), x, y + hh / 2, z), c]); if (top) list.push(...top(x, y + hh, z)); };
  tower(45.76333, 4.8510, 170, 38, 30, '#a9bfca', (x, y, z) => [[W(new T.CylinderGeometry(.6, 1.2, 32, 6), x, y + 16, z), '#dfe6ea']]);
  tower(45.75908, 4.85894, 170, 40, 40, '#c5cdd2'); tower(45.76226, 4.85706, 115, 34, 30, '#8fa9b8'); tower(45.76298, 4.85839, 82, 30, 24, '#b7b9b4'); tower(45.75884, 4.85559, 129, 32, 28, '#93a7b3');
  { const [x, z] = at(45.76106, 4.85375); list.push([W(new T.CylinderGeometry(20, 20, 142, 20), x, 76, z), '#a5674a'], [W(new T.ConeGeometry(17, 23, 4), x, 158, z), '#c98d62']); } // le « Crayon »
  { const [x, z] = at(45.76228, 4.82263), y = 125; list.push([W(new T.BoxGeometry(86, 34, 36), x, y + 17, z), '#eee8dc']); for (const [a, b] of [[-43, -18], [43, -18], [-43, 18], [43, 18]]) list.push([W(new T.CylinderGeometry(6, 7, 48, 8), x + a, y + 24, z + b), '#f3eee3']); const [q, w] = at(45.76388, 4.82246); list.push([W(new T.CylinderGeometry(1.5, 9, 86, 4), q, y + 43, w), '#8a8f94']); } // Fourvière et sa tour métallique
  add(parts(list), vcol(), { shadow: false, cull: false });
}
