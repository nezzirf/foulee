import * as T from '../vendor/three.module.js';
import { Runner } from './runner.js';
import { Crowd } from './crowd.js';
import { PARC } from './parc-routes.js';
import { buildParc } from './parc.js';
import { forest, meadow, sol, waterMat, skyDome, skyLight, rock, weather } from './nature.js';

/** Lieux proposés dans Free run. */
export const PLACES = [['parc', 'Parc'], ['foret', 'Forêt'], ['lac', 'Lac'], ['campagne', 'Campagne'], ['ville', 'Ville'], ['mer', 'Mer']];
const PARK = { place: 'parc', parc: true, seed: 57, ciel: 'beau', sunDir: [-.5, .72, .48] };
/** Ciels photographiés : couleur et force du soleil, sa hauteur (°), brume d'horizon, lumière du ciel et du sol. */
const CIELS = {
  beau: { sun: '#fff0da', force: 4.6, el: 47, amb: 1.32, fog: '#b7c0cf', haut: '#dbe6f6', bas: '#96926c', sol: '#7a784e' },
  lac: { sun: '#ffe6c4', force: 4.1, el: 29, fog: '#dbe6ec', haut: '#d5e3f5', bas: '#8c8b68', sol: '#666a45' },
  col: { sun: '#ffd6a6', force: 4.1, el: 24, fog: '#c8c6b5', haut: '#d3e0e8', bas: '#957f58', sol: '#6d5633' },
  neige: { sun: '#ffdcbc', force: 3.3, el: 20, fog: '#b9b4b4', haut: '#c4d1e8', bas: '#c3c7d4', sol: '#c9ced8' },
};

export const ROUTES = {
  parc_tout: { ...PARK, name: 'Tout le parc', text: 'Une seule grande boucle par toutes les allées. Tu reprends là où tu t’es arrêté.', points: 'grand', resume: true, km: 1000 },
  plaine: { place: 'campagne', name: 'Les 10 bornes', text: 'Tout plat, pile 10 km entre les champs.', radius: 1180, length: 10000, size: 4700, flat: 34, mount: .3, density: 2.6, wobble: [[2, .06, .6], [3, .12, 2], [7, .13, .4]], hills: [], maxGrade: 0, seed: 63,
    ciel: 'beau', sunDir: [.45, .7, -.4], grass: ['#a88f4c', '#8f8347'], rock: '#8b857a', top: '#d9d2c0', leaves: ['#5b7434', '#6e853f', '#4e6b33'], pine: ['#3b5631', '#466138'], pines: .12 },
  lac: { place: 'lac', name: 'Lac de montagne', text: 'Plat et roulant, au bord de l’eau.', radius: 370, wobble: [[2, .13, 1.1], [3, .07, 2.4], [5, .02, 0]], hills: [[2, 1, 0], [5, .3, 1]], maxGrade: 1.5, seed: 7, lake: true,
    ciel: 'lac', sunDir: [.55, .75, .35], grass: ['#6c7a3f', '#586a34'], rock: '#85837b', top: '#e8eef2', leaves: ['#567031', '#6c8239', '#486430'], pine: ['#374f2e', '#435c36'], pines: .45 },
  col: { place: 'foret', name: 'Col des Érables', text: 'Vallonné, longues montées en automne.', radius: 470, wobble: [[2, .16, .4], [3, .1, 1.7], [4, .05, 3]], hills: [[1, 1, 2.6], [3, .24, .7], [6, .07, 2]], maxGrade: 8, seed: 21,
    ciel: 'col', sunDir: [-.6, .42, .5], grass: ['#8d7142', '#776738'], rock: '#83786c', top: '#b9ab94', leaves: ['#96552f', '#a98242', '#a08c42', '#774230', '#8d6c3c', '#74763a', '#6c7238'], pine: ['#3f532d', '#4b5f35'], pines: .25 },
  neige: { place: 'foret', name: 'Forêt blanche', text: 'Faux plats au milieu des sapins.', radius: 420, wobble: [[2, .1, 2], [3, .12, .3], [5, .03, 1]], hills: [[2, 1, 1], [4, .35, 2], [7, .08, 0]], maxGrade: 4.5, seed: 44,
    ciel: 'neige', sunDir: [.5, .5, -.55], grass: ['#dfe4ec', '#d2dae6'], rock: '#6d727c', top: '#eef1f6', leaves: ['#6a584a', '#5c4c41'], pine: ['#33492f', '#3d5437'], pines: .82 },
};
const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

/** Parcours en boucle : géométrie seule, sans rendu. */
export class Route {
  constructor(id) {
    const d = this.def = ROUTES[id]; this.id = id; this.d = d; if (d.points) return this.#real(PARC[d.points]);
    let k = 1; this.R = (t) => k * d.radius * (1 + d.wobble.reduce((s, [k, a, f]) => s + a * Math.sin(k * t + f), 0));
    const M = 6000, raw = []; let len = 0;
    const trace = () => { raw.length = 0; len = 0; for (let i = 0; i <= M; i++) { const t = i / M * Math.PI * 2, r = this.R(t), x = Math.cos(t) * r, z = Math.sin(t) * r; if (i) len += Math.hypot(x - raw[i - 1][0], z - raw[i - 1][1]); raw.push([x, z, len]); } };
    trace(); if (d.length) { k = d.length / len; trace(); } // distance exacte
    this.length = len; const n = this.n = Math.round(len / 2); this.step = len / n;
    const e = (u) => d.hills.reduce((s, [k, a, f]) => s + a * Math.sin(2 * Math.PI * k * u + f), 0);
    let mg = 0; for (let i = 0; i < 2000; i++) mg = Math.max(mg, Math.abs(e((i + 1) / 2000) - e(i / 2000)) / (len / 2000));
    const scale = mg ? d.maxGrade / 100 / mg : 0; this.p = []; let j = 0;
    for (let i = 0; i < n; i++) { const s = i * this.step; while (raw[j + 1][2] < s) j++; const f = (s - raw[j][2]) / (raw[j + 1][2] - raw[j][2]); this.p.push([mix(raw[j][0], raw[j + 1][0], f), e(i / n) * scale, mix(raw[j][1], raw[j + 1][1], f)]); }
    const min = Math.min(...this.p.map((p) => p[1])); this.p.forEach((p) => p[1] -= min); this.max = Math.max(...this.p.map((p) => p[1]));
    this.climb = this.p.reduce((s, p, i) => s + Math.max(0, this.p[(i + 1) % n][1] - p[1]), 0);
  }
  /** Tracé réel : x, z en décimètres et altitude en centimètres, à pas constant. */
  #real({ p: a, w }) {
    const q = []; let x = 0, z = 0, y = 0; for (let i = 0; i < a.length; i += 3) q.push([(x += a[i]) / 10, (y += a[i + 2]) / 100, (z += a[i + 1]) / 10]); const N = q.length, c = (p, r, s, t) => .0625 * (9 * (r + s) - p - t); this.p = [];
    for (let i = 0; i < N; i++) { const z = q[(i - 1 + N) % N], b = q[i], e = q[(i + 1) % N], f = q[(i + 2) % N]; this.p.push(b, [0, 1, 2].map((k) => c(z[k], b[k], e[k], f[k]))); }
    const n = this.n = this.p.length; this.length = this.p.reduce((s, p, i) => { const e = this.p[(i + 1) % n]; return s + Math.hypot(e[0] - p[0], e[2] - p[2]); }, 0); this.step = this.length / n;
    this.max = Math.max(...this.p.map((p) => p[1])); this.climb = this.p.reduce((s, p, i) => s + Math.max(0, this.p[(i + 1) % n][1] - p[1]), 0);
    this.w = []; for (let i = 0; i < w.length; i += 2) for (let j = 0; j < w[i] * 2; j++) this.w.push(w[i + 1] / 10);
  }
  /** Place pour courir de front : 1 sur une grande allée, moins sur un sentier. */
  room(s) { if (!this.w) return 1; const n = this.n, i = Math.floor((((s % this.length) + this.length) % this.length) / this.step), a = Math.min(this.w[(i + 4) % n], this.w[i % n], this.w[(i - 4 + n) % n]); return Math.min(1, Math.max(.6, (a / 2 - .4) / 2.6)); }
  at(s) {
    const u = ((s % this.length) + this.length) % this.length / this.step, i = Math.floor(u) % this.n, f = u - Math.floor(u), P = this.p, n = this.n;
    const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n], z = P[(i - 1 + n) % n];
    const tx = mix(b[0] - z[0], c[0] - a[0], f), tz = mix(b[2] - z[2], c[2] - a[2], f), l = Math.hypot(tx, tz);
    return { x: mix(a[0], b[0], f), y: mix(a[1], b[1], f), z: mix(a[2], b[2], f), tx: tx / l, tz: tz / l, heading: Math.atan2(tx, tz), grade: mix(b[1] - z[1], c[1] - a[1], f) / (2 * this.step) * 100 };
  }
}

function merged(parts) { // fusionne des géométries avec une couleur par morceau
  const pos = [], nor = [], col = [];
  for (const [g, color] of parts) { const q = g.index ? g.toNonIndexed() : g; q.computeVertexNormals(); pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); const c = new T.Color(color); for (let i = 0; i < q.attributes.position.count; i++) col.push(c.r, c.g, c.b); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return o;
}
const labelTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

export class World {
  scene = new T.Scene(); camera = new T.PerspectiveCamera(58, 1, 0.1, 3500); eco = 0; bots = []; crowd = null; chunks = []; kits = []; view = 0; #cam = null;
  constructor(id, look, { quality = 'haute', bots = true, parc = null, gl } = {}) {
    this.gl = gl; const hi = this.hi = quality === 'haute', ups = this.ups = [];
    this.route = new Route(id); const d = this.route.d, R = this.route, rand = rng(d.seed), S = this.scene, dens = quality === 'haute' ? 1 : 0.45;
    const K = this.K = CIELS[d.ciel]; S.background = new T.Color(K.fog); S.fog = new T.Fog(K.fog, d.parc ? 320 : 150, d.parc ? 9000 : 1700); if (d.parc) { this.camera.near = .25; this.camera.far = 14000; }
    // En qualité légère, les grandes surfaces n'ont que cette lumière d'ambiance ; en haute, la photo du ciel fait le reste.
    S.add(new T.HemisphereLight(K.haut, K.bas, (hi ? .5 : 1.3) * (K.amb ?? 1)));
    const sun = this.sun = new T.DirectionalLight(K.sun, K.force), el = K.el * Math.PI / 180, sl = Math.hypot(d.sunDir[0], d.sunDir[2]); this.sunDir = new T.Vector3(d.sunDir[0] / sl * Math.cos(el), Math.sin(el), d.sunDir[2] / sl * Math.cos(el));
    sun.castShadow = true; const q = quality === 'haute' ? 2048 : 1024; sun.shadow.mapSize.set(q, q); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 220 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; S.add(sun, sun.target);

    // Ciel et reflets
    const sky = this.sky = skyDome(d.ciel, this.sunDir, K.fog, hi); S.add(sky);
    this.env = skyLight(gl, d.ciel, this.sunDir, K.sol, hi); S.environment = this.env.texture; S.environmentIntensity = (hi ? .3 : .1) * (K.amb ?? 1);

    if (d.parc) this.parc = buildParc(this, parc, { quality, dens }); else {
    // Relief : la route impose sa hauteur à proximité, le bruit prend le relais plus loin.
    const wave = (x, z) => Math.sin(x * .011 + d.seed) * Math.cos(z * .013 - d.seed) + .5 * Math.sin(x * .027 + z * .021) + .25 * Math.cos(x * .05 - z * .043);
    const ridge = (x, z) => 1 - Math.abs(Math.sin(x * .0052 + Math.sin(z * .004) * 1.4 + d.seed)) * .55 - Math.abs(Math.cos(z * .0061 + x * .0023)) * .35;
    const mean = R.max / 2, coarse = new Float64Array(Math.ceil(R.n / 5) * 2), flatW = d.flat ?? 11, water = this.water = -1.6;
    for (let i = 0; i < coarse.length / 2; i++) { coarse[2 * i] = R.p[i * 5][0]; coarse[2 * i + 1] = R.p[i * 5][2]; }
    const near = (x, z) => { let b = 1e18, k = 0; for (let i = 0; i < coarse.length; i += 2) { const p = coarse[i] - x, q = coarse[i + 1] - z, v = p * p + q * q; if (v < b) { b = v; k = i / 2; } }
      let s = k * 5, bb = 1e18, y = 0; for (let j = s - 6; j <= s + 6; j++) { const p = R.p[(j + R.n) % R.n], v = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (v < bb) { bb = v; y = p[1]; } } return [Math.sqrt(bb), y]; };
    const height = this.height = (x, z) => {
      const [dist, ry] = near(x, z), r = Math.hypot(x, z), inside = r < R.R(Math.atan2(z, x));
      let n = mix(ry, mean, smooth(20, 240, dist)) + wave(x, z) * (d.mount ? 1.6 : 5) + 1;
      if (d.lake && inside) n = mix(n, -9, smooth(18, 95, dist));
      if (!inside) n += smooth(110, 700, dist) * 210 * (d.mount ?? 1) * ridge(x, z) + smooth(30, 200, dist) * (d.mount ? 1 : 7);
      return { y: mix(ry - .55, n, smooth(flatW, flatW + 49, dist)), dist, inside };
    };
    const N = quality === 'haute' ? 210 : 140, size = d.size ?? 2700, g = new T.PlaneGeometry(size, size, N, N).rotateX(-Math.PI / 2), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) P.setY(i, height(P.getX(i), P.getZ(i)).y);
    g.computeVertexNormals(); const G = N + 1, cell = size / N, ground0 = (x, z) => { const u = Math.min(N - .001, Math.max(0, (x + size / 2) / cell)), v = Math.min(N - .001, Math.max(0, (z + size / 2) / cell)), i = u | 0, j = v | 0, a = u - i, b = v - j, y = (p, q) => P.getY(q * G + p), A = y(i, j), B = y(i, j + 1), C = y(i + 1, j + 1), D = y(i + 1, j); return a + b < 1 ? A + (D - A) * a + (B - A) * b : C + (B - C) * (1 - a) + (D - C) * (1 - b); };
    const fn = g.attributes.normal, col = new Float32Array(P.count * 3), c1 = new T.Color(d.grass[0]), c2 = new T.Color(d.grass[1]), rk = new T.Color(d.rock), tp = new T.Color(d.top), sand = new T.Color('#d8c691'), c = new T.Color();
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), x = P.getX(i), z = P.getZ(i); c.copy(c1).lerp(c2, .5 + .5 * Math.sin(x * .04 + z * .03) * Math.cos(z * .05)).lerp(rk, smooth(.1, .32, 1 - fn.getY(i))).lerp(tp, smooth(115, 160, y + wave(x, z) * 10)); if (d.lake && y < water + 1.3) c.lerp(sand, .8); c.toArray(col, i * 3); }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); const bleu = { crit: '1.-c.b/max(c.r,.001)', vert: [.48, .68] }, SG = { lac: { a: 'herbe', b: 'roche', ...bleu }, plaine: { a: 'herbe', b: 'gravier', ...bleu }, col: { a: 'feuilles', b: 'falaise', ...bleu }, neige: { a: 'neige', b: 'roche', crit: 'c.g', vert: [.3, .62] } }[id];
    const mont = { lac: { lisiere: 92, neige: 134, roche: [.235, .225, .205], bois: [[.030, .052, .022], [.075, .098, .032]] }, col: { lisiere: 80, neige: 196, roche: [.300, .262, .215], bois: [[.150, .078, .026], [.060, .072, .026]] }, neige: { lisiere: 86, neige: -20, roche: [.19, .19, .205], bois: [[.10, .12, .13], [.26, .29, .33]] } }[id];
    const ground = new T.Mesh(g, sol({ vertexColors: true }, hi, { ...SG, mont })); ground.receiveShadow = true; S.add(ground);
    if (d.lake) { const w = new T.Mesh(new T.PlaneGeometry(1300, 1300, 1, 1).rotateX(-Math.PI / 2), waterMat(hi, { deep: '#12302f', trees: '#2b3a26', shore: .10, vague: .8 })); w.position.y = water; w.receiveShadow = true; S.add(w); }

    // Route : bande roulante, lignes, accotements qui plongent sous l'herbe
    const cross = [[-8, -1.1, 0, 0], [-4.15, -.25, 0, 0], [-3.6, -.13, 0, 1], [-3.1, 0, .1, 1], [-3.1, 0, .1, 0], [3.1, 0, .9, 0], [3.1, 0, .9, 1], [3.6, -.13, 1, 1], [4.15, -.25, 1, 0], [8, -1.1, 1, 0]], rp = [], uv = [], ix = { road: [], side: [] }, cc = [], W = cross.length, sc = new T.Color(d.grass[0]).multiplyScalar(.95), gc = new T.Color(id === 'neige' ? d.grass[1] : '#9d9079');
    for (let i = 0; i <= R.n; i++) { const a = R.at(i * R.step); cross.forEach(([o, h, u, e]) => { rp.push(a.x + a.tz * o, a.y + h, a.z - a.tx * o); uv.push(u, i * R.step / 8); (e ? gc : sc).toArray(cc, cc.length); }); }
    for (let i = 0; i < R.n; i++) for (const k of [0, 1, 2, 4, 6, 7, 8]) { const a = i * W + k, b = a + W; ix[k === 4 ? 'road' : 'side'].push(a, b, a + 1, b, b + 1, a + 1); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rg.setAttribute('color', new T.Float32BufferAttribute(cc, 3));
    // Bitume clair, lignes blanches usées (motif de 7,75 m sur 8 m)
    const asphalt = labelTex(hi ? 2048 : 1024, 1024, (x, w, h) => { const base = id === 'neige' ? '#a2a6ad' : '#75736f', px = w / 7.75; x.fillStyle = base; x.fillRect(0, 0, w, h); for (const [k, a] of [[.32, .10], [.68, .10], [.5, .05]]) { const g = x.createLinearGradient((k - .09) * w, 0, (k + .09) * w, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, `rgba(20,20,22,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
      if (id !== 'neige') { x.fillStyle = '#d9d8d1'; const e = .1 * w + .22 * px, l = .11 * px; x.fillRect(e, 0, l, h); x.fillRect(w - e - l, 0, l, h); x.fillRect(w / 2 - l / 2, 0, l, h * .375); x.fillStyle = base; const q = px / 132; for (let i = 0; i < 9000; i++) { const s = (rand() ** 3 * 5 + .7) * q, X = [e, w - e - l, w / 2 - l / 2][i % 3] - 3 * q + rand() * (l + 6 * q); x.globalAlpha = .25 + rand() * .6; x.beginPath(); x.ellipse(X, rand() * h, s, s * (.4 + rand() * .9) / q, rand() * 3, 0, 6.3); x.fill(); } x.globalAlpha = 1; } });
    asphalt.wrapT = T.RepeatWrapping;
    for (const [k, m] of [['road', sol({ map: asphalt, side: T.DoubleSide }, hi, id === 'neige' ? { a: 'verglas', force: .62, relief: .55, bord: [.74, .78, .85], bordAt: .74 } : { a: 'route', bord: [.27, .235, .175], bordAt: .84 })], ['side', sol({ vertexColors: true, side: T.DoubleSide }, hi, id === 'neige' ? { a: 'neige' } : { ...SG, b: 'gravier' })]]) { const gg = rg.clone(); gg.setIndex(ix[k]); gg.computeVertexNormals(); const me = new T.Mesh(gg, m); me.receiveShadow = true; S.add(me); }

    // Végétation instanciée
    const vm = () => new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Z = new T.Vector3();
    const scatter = (geo, mat, count, minD, spread, sMin, sMax, shadow = true) => {
      // Par tronçons : ceux qui sont loin ou hors champ ne sont pas dessinés.
      const total = Math.round(count * (d.density ?? 1)), K = Math.max(1, Math.round(R.length / 300)), per = Math.ceil(total / K);
      for (let c = 0; c < K; c++) {
      const me = new T.InstancedMesh(geo, mat, per); let k = 0, guard = 0;
      while (k < per && guard++ < per * 6) {
        const a = R.at((c + rand()) / K * R.length), side = rand() < .5 ? -1 : 1, o = side * (minD + (rand() ** 2) * spread), x = a.x + a.tz * o, z = a.z - a.tx * o, h = height(x, z);
        if (h.dist < minD * .95 || (d.lake && h.y < water + .7) || h.y > 130) continue;
        const s = mix(sMin, sMax, rand()); E.set((rand() - .5) * .1, rand() * 6.3, (rand() - .5) * .1); M.compose(V.set(x, h.y - .12, z), Q.setFromEuler(E), Z.set(s, s * mix(.85, 1.2, rand()), s)); me.setMatrixAt(k++, M);
      }
      me.count = k; me.castShadow = shadow; me.receiveShadow = true; if (!k) { me.dispose(); continue; } me.computeBoundingSphere(); S.add(me); this.chunks.push({ me, far: shadow ? (dens === 1 ? 1100 : 650) : 170 });
      }
    };
    const woods = d.place === 'foret', total = Math.round((woods ? 4600 : 2600) * (hi ? 1 : .75) * (d.density ?? 1)), wood = [], tc = new T.Color(); for (let i = 0, guard = 0; i < total && guard < total * 6; guard++) { const pine = rand() < d.pines, q = (i + rand()) / total * R.length, a = R.at(q), s = mix(.72, 1.6, rand()), hh = s * (pine ? 11.5 : 9), rr = s * (pine ? 2.5 : 3.5), off = (rand() < .5 ? -1 : 1) * (Math.max(7.2, 4.6 + rr * .9) + rand() ** 2 * 230), x = a.x + a.tz * off, z = a.z - a.tx * off, h = height(x, z); if (h.dist < Math.max(7, 4.2 + rr * .85) || (d.lake && h.y < water + .7) || h.y > 130) { if (rand() < .3) i++; continue; } i++; if (d.lake && h.inside && rand() < (Math.sin(q / 31) > -.6 ? .95 : .35)) continue; // la rive reste dégagée : on voit le lac en courant
     
      const set = pine ? d.pine : d.leaves; tc.set(set[rand() * set.length | 0]).multiplyScalar(mix(.82, 1.22, rand())); wood.push({ x, z, y: ground0(x, z) - .12, h: hh * mix(.88, 1.12, rand()), r: rr * mix(.88, 1.12, rand()), k: pine ? 1 : 0, c: tc.toArray() }); if (id !== 'neige' && rand() < (woods ? .34 : .2)) { const e = rand() * 6.3, q = 1.5 + rand() * 3, bx = x + Math.cos(e) * q, bz = z + Math.sin(e) * q; if (height(bx, bz).dist > 6.2) { tc.set(d.leaves[rand() * d.leaves.length | 0]).multiplyScalar(mix(.75, 1.1, rand())); wood.push({ x: bx, z: bz, y: ground0(bx, bz) - .1, h: mix(.8, 2.1, rand()), r: mix(.7, 1.7, rand()), k: 3, c: tc.toArray() }); } } }
    const F = forest(S, gl, wood, { hi, snow: id === 'neige', sun: this.sunDir }); this.kits.push(F); ups.push((p, t) => F.update(p, t));
    if (id === 'plaine') { // bottes de paille rondes dans les champs
      const n = hi ? 40 : 20, g = new T.CylinderGeometry(.74, .74, 1.22, n, 1).rotateZ(Math.PI / 2).translate(0, .66, 0), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) - .66, z = p.getZ(i), a = Math.atan2(y, z), end = Math.abs(g.attributes.normal.getX(i)) > .9, k = end ? .74 + .2 * Math.hypot(y, z) : .92 + .12 * Math.sin(a * 5); p.setY(i, Math.max(.02, y * (1 + .02 * Math.sin(a * 7)) + .66)); [.70 * k, .52 * k, .235 * k].forEach((v, j) => { c[i * 3 + j] = v; }); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); g.computeVertexNormals(); scatter(g, sol({ vertexColors: true }, hi, { a: 'herbe', axe: 'roche', relief: 1.4 }), 260 * dens, 9.5, 120, .92, 1.08);
    } else { const rm = sol({ color: d.rock }, hi, { a: id === 'col' ? 'falaise' : 'roche', axe: 'roche' }); for (const s of [3, 8]) scatter(rock(s, hi ? 4 : 2), rm, 130 * dens, 5.6, 60, .22, 1.25); }
    // Herbe : bas-côtés fauchés, puis prairie, blés ou sous-bois
    if (id !== 'neige') { let si = 0; const lane = (x, z) => { let b = 1e9, y = 0; for (let j = si - 24; j <= si + 24; j++) { const p = R.p[(j + R.n) % R.n], v = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (v < b) { b = v; y = p[1]; } } return [Math.sqrt(b), y]; };
      const H = { lac: { colors: ['#77853f', '#5b7031'], bands: [.12, .58, .14, .16], tall: 1.2, flower: [['#efe9f2', .017, .24], ['#c9708f', .02, .28]] }, plaine: { colors: ['#b8974a', '#74803c'], flower: [['#c22a1c', .036, .36], ['#5b72c4', .02, .4]], style: (x, z, k) => { const q = lane(x, z)[0]; return q > 6.6 ? [2, .78 + k * .2, k * .16] : [k < .8 ? 1 : 3, .26, .55 + k * .45]; } }, col: { colors: ['#9b8445', '#7d763b'], bands: [.35, .5, .15, 0], tall: .95 } }[id];
      const herb = meadow(S, { hi, ...H, ok: (x, z) => (lane(x, z)[0] - 3.55 - .26 * Math.sin(x * 1.7) * Math.sin(z * 1.3)) / 1.35, height: (x, z) => { const [q, y] = lane(x, z); return Math.max(ground0(x, z), q < 8 ? y - .02 - 1.08 * (q - 3.1) / 4.9 : -1e9); } }); ups.push((p, t, s) => { si = Math.round((((s % R.length) + R.length) % R.length) / R.step); herb(p); }); }

    // Maisons de pierre, au bord du parcours
    { const snow = id === 'neige', wall = (w, h, list) => labelTex(w * 96, h * 96, (x, W, H) => { x.fillStyle = '#cfc5b2'; x.fillRect(0, 0, W, H); x.fillStyle = '#9c9283'; x.fillRect(0, H * .88, W, H * .12); for (const [k, a, b, c, e] of list) { const X = a * 96, Y = H - (b + e) * 96, U = c * 96, V = e * 96; x.fillStyle = '#a89e8d'; x.fillRect(X - 13, Y - 13, U + 26, V + (k ? 13 : 24)); x.fillStyle = '#efeadf'; x.fillRect(X - 4, Y - 4, U + 8, V + 4); if (k) { x.fillStyle = '#4a3628'; x.fillRect(X, Y, U, V); x.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 1; i < 6; i++) x.fillRect(X + i * U / 6, Y, 2, V); x.fillStyle = '#c9b98a'; x.fillRect(X + U * .82, Y + V * .52, 5, 9); } else { const g = x.createLinearGradient(X, Y, X + U, Y + V); g.addColorStop(0, '#27343c'); g.addColorStop(.5, '#5d747f'); g.addColorStop(1, '#222d34'); x.fillStyle = g; x.fillRect(X, Y, U, V); x.fillStyle = '#efeadf'; x.fillRect(X + U / 2 - 2, Y, 4, V); x.fillRect(X, Y + V * .4, U, 3); x.fillStyle = '#5d6f62'; x.fillRect(X - U * .56, Y - 4, U * .5, V + 8); x.fillRect(X + U * 1.06, Y - 4, U * .5, V + 8); x.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < 9; i++) { x.fillRect(X - U * .53, Y + i * V / 9, U * .44, 2); x.fillRect(X + U * 1.09, Y + i * V / 9, U * .44, 2); } } } weather(x, W, H, w, 1.3); });
      const st = (map) => new T.MeshStandardMaterial({ map, roughness: 1 }), f = st(wall(7.4, 3.6, [[1, 3.15, 0, 1.05, 2.1], [0, 1.2, 1, .8, 1.15], [0, 5.4, 1, .8, 1.15]])), e = st(wall(5.6, 3.6, [[0, 2.4, 1, .8, 1.15]])), rf = sol({ color: snow ? '#e3e8f0' : '#a0988c' }, hi, { a: snow ? 'neige' : 'route', axe: 'roche' }), tri = new T.Shape([new T.Vector2(-2.8, 0), new T.Vector2(2.8, 0), new T.Vector2(0, 2.3)]), gm = new T.MeshStandardMaterial({ color: '#c9bfac', roughness: 1 }), slab = (s) => new T.BoxGeometry(8.6, .16, 3.95).rotateX(s * .69).translate(0, 4.62, s * 1.47);
      const parts = [[new T.BoxGeometry(7.4, 3.6, 5.6).translate(0, 1.7, 0), [e, e, gm, gm, f, f]], [new T.ExtrudeGeometry(tri, { depth: 7.3, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-3.65, 3.5, 0), gm], [slab(1), rf], [slab(-1), rf], [new T.BoxGeometry(.7, 1.5, .7).translate(2.1, 5.7, -.7), gm]];
      const cabins = Math.round((woods ? 7 : 12) * (d.density ?? 1)); for (let i = 0; i < cabins; i++) { const a = R.at((i + .4 + rand() * .3) / cabins * R.length), o = rand() < .5 && !d.lake ? 26 : -26, x = a.x + a.tz * o, z = a.z - a.tx * o, m = new T.Group(); m.position.set(x, Math.min(ground0(x, z), ground0(x + 3, z), ground0(x - 3, z), ground0(x, z + 3), ground0(x, z - 3)) + .1, z); m.rotation.y = Math.atan2(a.x - x, a.z - z) + (rand() - .5) * .5; for (const [q, w] of parts) { const b = new T.Mesh(q, w); b.castShadow = b.receiveShadow = true; m.add(b); } S.add(m); wood.length = 0; } }
    }

    // Arche de départ et panneaux tous les 500 m
    const post = new T.MeshStandardMaterial({ color: '#17302b', roughness: .6 }), sign = (s, text, big) => {
      const a = R.at(s), gr = new T.Group(), px = R.w ? R.w[Math.floor(s / R.step) % R.n] / 2 + .9 : 4.1; gr.position.set(a.x, a.y, a.z); gr.rotation.y = a.heading + Math.PI;
      const add = (geo, mat, x, y, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; gr.add(m); };
      const tex = new T.MeshStandardMaterial({ map: labelTex(big ? 1024 : 256, 128, (c, w, h) => { c.fillStyle = big ? '#f2572b' : '#17302b'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `800 ${big ? 88 : 72}px Rubik, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 6); }), roughness: .7 });
      if (big) { add(new T.BoxGeometry(.4, 5.4, .4), post, -4, 2.4); add(new T.BoxGeometry(.4, 5.4, .4), post, 4, 2.4); add(new T.BoxGeometry(8.4, 1.05, .5), [post, post, post, post, tex, tex], 0, 4.7); }
      else { add(new T.BoxGeometry(.1, 2.2, .1), post, px, .6); add(new T.BoxGeometry(1.5, .75, .08), [post, post, post, post, tex, tex], px, 1.9); } S.add(gr);
    };
    sign(2, 'DÉPART  •  ARRIVÉE', true); for (let s = d.km ?? 500; s < R.length - 120; s += d.km ?? 500) sign(s, (s / 1000).toLocaleString('fr-FR') + ' km');

    this.runner = new Runner(look, false, !hi); S.add(this.runner.root);
    const tops = ['#e0452f', '#2f6fd6', '#f2b632', '#f4f4f0', '#7a4bc2', '#1c2626', '#0f7a5f', '#e76f9a', '#8a9493'], skins = ['#f4d0b2', '#e0ac86', '#c98d63', '#a56c46', '#7a4a30', '#4f3022'], hairs = ['#4a2d1c', '#a8713a', '#1d1512', '#6b3f22', '#d9b36c', '#a9adad', '#b5482a'];
    const outfit = (i) => { const f = i * 3 % 7 < 3, t = (i * 5 + (i >> 1)) % 6, dark = t > 2; return { body: f ? 'femme' : 'homme', skin: skins[t], hair: dark ? '#1d1512' : hairs[i * 4 % 7], hairStyle: f ? ['long', 'chignon', 'long', 'court'][i % 4] : dark ? ['rase', 'afro', 'court'][i % 3] : ['court', 'court', 'rase', 'court'][i % 4], top: tops[i * 4 % 9], top2: tops[(i * 4 + 3) % 9], pattern: ['uni', 'bande', 'uni', 'rayures', 'moitie', 'chevron'][i % 6], bottom: f ? ['collant', 'short', 'jupe', 'collant'][(i >> 1) % 4] : ['short', 'short', 'collant'][i % 3], bottomColor: ['#1c2626', '#26324f', '#3a3f45'][i % 3], shoes: tops[(i * 2 + 1) % 9], head: ['aucun', 'aucun', 'casquette', 'aucun', 'bandeau', 'aucun', 'visiere', 'aucun', 'bonnet'][i % 9], headColor: tops[(i + 5) % 9] }; };
    if (bots) { this.crowd = new Crowd(dens === 1 ? 26 : 16); this.people = Array.from({ length: this.crowd.n }, (_, i) => { const r = new Runner(outfit(i), true); r.root.scale.setScalar(.93 + (i * 7 % 10) / 80); S.add(r.root); return r; }); }
  }
  addBot(s, speed, look, lane = 1.3) { const r = new Runner(look, true), b = { r, s, speed, lane }; this.scene.add(r.root); this.bots.push(b); return b; }
  place(r, s, lane) { const a = this.route.at(s); lane *= this.route.room(s); r.root.position.set(a.x - a.tz * lane, a.y + .005, a.z + a.tx * lane); r.root.rotation.y = a.heading; return a; }

  /** s : distance parcourue (m), speed : km/h */
  update(dt, s, speed, t) {
    this.tick = (this.tick ?? 0) + 1; if (this.eco > 1) { this.gl.shadowMap.autoUpdate = false; if (this.tick % (this.eco > 2 ? 3 : 2) === 0) this.gl.shadowMap.needsUpdate = true; }
    // Les coureurs lointains bougent une image sur deux ou trois : à cette distance, ça ne se voit pas.
    if (this.crowd) { this.crowd.step(dt, s, speed, this.bots); this.crowd.members.forEach((b, i) => { const r = this.people[i], d = b.s - s, q = Math.abs(d); r.root.visible = q < (this.hi ? 260 : this.eco > 2 ? 70 : 130); if (!r.root.visible) return; r.late = (r.late ?? 0) + dt; const nap = dt < 1 && !r.fresh === false && (this.tick + i) % (q < 28 ? 1 : q < 70 ? 2 : 3) !== 0; r.doze(nap); if (nap) return; r.fresh = true; r.animate(r.late, b.speed, this.place(r, b.s, b.lane).grade); r.late = 0; if (r.mesh) r.mesh.castShadow = d > -12 && d < (this.hi ? 45 : 22); }); }
    for (const b of this.bots) { if (!b.hold) b.s += b.speed / 3.6 * dt; b.r.animate(dt, b.hold ? 0 : b.speed, this.place(b.r, b.s, b.lane).grade); }
    const a = this.place(this.runner, s, 0); this.runner.animate(dt, speed, a.grade); const p = this.runner.root.position, f = this.route.at(s + (this.view === 2 ? 14 : 7));
    const fwd = new T.Vector3(a.tx, 0, a.tz), side = new T.Vector3(-a.tz, 0, a.tx), want = p.clone(), look = new T.Vector3();
    this.runner.root.visible = this.view !== 2;
    if (this.view === 0) { want.addScaledVector(fwd, -4.3).addScaledVector(side, 1.05); const e = this.route.at(s - 4.3); if (this.route.w) { want.x = mix(want.x, e.x - e.tz * .6, .6); want.z = mix(want.z, e.z + e.tx * .6, .6); const l = Math.hypot(want.x - p.x, want.z - p.z) || 1; if (l < 3.4) { want.x = p.x + (want.x - p.x) / l * 3.4; want.z = p.z + (want.z - p.z) / l * 3.4; } } want.y = Math.max(p.y, e.y) + 2.15; look.set(f.x, mix(p.y, f.y, .6) + 1.15, f.z);
      if (this.route.w) { const ax = f.x - p.x, az = f.z - p.z, bx = p.x - want.x, bz = p.z - want.z, k = Math.max(0, (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1)) ** 2; look.x = mix(p.x, f.x, k); look.z = mix(p.z, f.z, k); } } // dans un virage serré, on regarde le coureur
    else if (this.view === 1) { want.addScaledVector(fwd, 3.2).addScaledVector(side, 2.3); want.y += 1.35; look.copy(p); look.y += 1; }
    else { want.y += 1.66; look.set(f.x, f.y + 1.45, f.z); }
    if (!this.#cam || this.#cam.v !== this.view || dt > 1) this.#cam = { v: this.view, off: want.clone().sub(p), look: look.clone().sub(p) };
    const k = 1 - Math.exp(-dt * 6); this.#cam.off.lerp(want.sub(p), k); this.#cam.look.lerp(look.sub(p), k);
    this.camera.position.copy(p).add(this.#cam.off); this.camera.lookAt(this.#cam.look.clone().add(p));
    if (this.free) { this.camera.position.set(...this.free.slice(0, 3)); this.camera.lookAt(...this.free.slice(3)); }
    this.sun.position.copy(p).addScaledVector(this.sunDir, 100); this.sun.target.position.copy(p).addScaledVector(fwd, 14); this.sky.position.copy(this.camera.position);
    for (const { me, far } of this.chunks) me.visible = me.boundingSphere.center.distanceTo(p) - me.boundingSphere.radius < far; for (const f of this.ups) f(p, t, s);
    this.parc?.update(dt, p, t);
    return a;
  }
  /** Prépare tout pendant l'écran d'attente : sans cela, la course se fige quand un nouvel objet apparaît. */
  async warm(s = 0) {
    const gl = this.gl, off = [], cull = [], cast = [], crew = [this.runner, ...this.people ?? [], ...this.bots.map((b) => b.r)];
    await Promise.race([Promise.allSettled(crew.map((r) => r.ready)), new Promise((r) => setTimeout(r, 8000))]); // habits et visages d'abord
    this.update(2, s, 0, 0); for (const r of crew) if (r.mesh && !r.mesh.castShadow) { r.mesh.castShadow = true; cast.push(r.mesh); } this.scene.traverse((o) => { if (!o.visible) { off.push(o); o.visible = true; } if (o.frustumCulled) { cull.push(o); o.frustumCulled = false; } });
    try { await gl.compileAsync(this.scene, this.camera); const v = gl.getViewport(new T.Vector4()); gl.setViewport(0, 0, 2, 2); gl.render(this.scene, this.camera); gl.setViewport(v); } finally { for (const m of cast) m.castShadow = false; for (const o of off) o.visible = false; for (const o of cull) o.frustumCulled = true; }
  }
  dispose() { this.gl.shadowMap.autoUpdate = true; this.scene.traverse((o) => { o.geometry?.dispose(); o.skeleton?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } o.customDepthMaterial?.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.sun.shadow.map?.dispose(); this.env.dispose(); for (const k of this.kits) k.dispose(); }
}

/** Studio clair pour l'accueil et le vestiaire. */
let box = null;
/** Lumière de studio : grands panneaux doux, calculée une fois. */
function softbox(gl) {
  if (box) return box; const s = new T.Scene(), panel = (w, h, x, y, z, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 1, 0); s.add(m); };
  s.add(new T.Mesh(new T.SphereGeometry(12, 24, 12), new T.MeshBasicMaterial({ color: new T.Color(.62, .66, .68), side: T.BackSide }))); panel(20, 20, 0, -3, 0, '#b8b2a6', .55); panel(5, 6, 5, 5, 5, '#fff4e2', 7); panel(3, 7, -7, 3, 1, '#dcecff', 4); panel(6, 2.5, 0, 8, -4, '#ffffff', 5); panel(2, 6, 4, 2, -8, '#eaf4ff', 3.5);
  const p = new T.PMREMGenerator(gl); box = p.fromScene(s, .035).texture; p.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); return box;
}
export class Studio {
  scene = new T.Scene(); camera = new T.PerspectiveCamera(28, 1, .1, 50); angle = .5; mode = 'home'; near = false; #z = 0;
  constructor(look, gl) {
    this.runner = new Runner(look); this.scene.add(this.runner.root, new T.HemisphereLight('#ffffff', '#b9c4c4', gl ? .30 : 2.1)); if (gl) { this.scene.environment = softbox(gl); this.scene.environmentIntensity = .60; }
    const k = new T.DirectionalLight('#fff4e4', 2.7); k.position.set(3.4, 4.2, 4); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1 }); k.shadow.radius = 7; k.shadow.bias = -.0005; k.shadow.normalBias = .02;
    const r = new T.DirectionalLight('#cfe4ff', 2.2); r.position.set(-4, 3, -3); this.scene.add(k, r);
    const f = new T.Mesh(new T.CircleGeometry(4, 48).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: .2 })); f.receiveShadow = true; this.scene.add(f);
  }
  update(dt, w, h) {
    this.runner.animate(dt, 0); this.runner.root.rotation.y = this.angle;
    const room = this.mode === 'room', narrow = w < 900; this.camera.aspect = w / h;
    // vestiaire « de près » : la caméra vient cadrer le visage
    this.#z += ((this.near && room ? 1 : 0) - this.#z) * Math.min(1, dt * 5); const z = this.#z * this.#z * (3 - 2 * this.#z), y = this.runner.headY, m = (a, b) => a + (b - a) * z;
    this.camera.position.set(0, m(1.15, y + .02), m(room ? narrow ? 9.2 : 4.5 : 4.55, 1.12)); // en hauteur, tout le corps tient au-dessus du panneau
    this.camera.lookAt(0, m(.93, y - .035), 0);
    this.camera.setViewOffset(w, h, narrow ? 0 : room ? w * .2 : -w * .305, narrow && room ? h * .2 : 0, w, h);
  }
}
