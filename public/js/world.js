import * as T from '../vendor/three.module.js';
import { Runner } from './runner.js';
import { Crowd } from './crowd.js';
import { PARC } from './parc-routes.js';
import { buildParc } from './parc.js';

/** Lieux proposés dans Free run. */
export const PLACES = [['parc', 'Parc'], ['foret', 'Forêt'], ['lac', 'Lac'], ['campagne', 'Campagne'], ['ville', 'Ville'], ['mer', 'Mer']];
const PARK = { place: 'parc', parc: true, seed: 57, sky: ['#4a97d8', '#dcebf0'], sun: '#fff0d2', sunDir: [-.5, .72, .48], hemi: ['#d8ebff', '#7f8f5c'] };

export const ROUTES = {
  parc_tour: { ...PARK, name: 'Grand tour du parc', text: 'Le tour complet : lac, roseraie, zoo, jardin botanique et grandes serres.', points: 'tour' },
  parc_lac: { ...PARK, name: 'Tour du lac', text: 'Autour du lac et de l’île du Souvenir, par le vélodrome.', points: 'lac' },
  parc_jardin: { ...PARK, name: 'Boucle des serres', text: 'Petite boucle entre les daims, les serres et les girafes.', points: 'jardin' },
  plaine: { place: 'campagne', name: 'Les 10 bornes', text: 'Tout plat, pile 10 km entre les champs.', radius: 1180, length: 10000, size: 4700, flat: 34, mount: .3, density: 2.6, wobble: [[2, .06, .6], [3, .12, 2], [7, .13, .4]], hills: [], maxGrade: 0, seed: 63,
    sky: ['#3f95d6', '#e4f1ee'], sun: '#fff1cf', sunDir: [.45, .7, -.4], hemi: ['#dcefff', '#9a9250'], grass: ['#d3b750', '#a9b04c'], rock: '#9a9684', top: '#f2efe2', leaves: ['#5f9a45', '#7fae4a', '#497f43'], pine: ['#3f7549', '#4c8650'], pines: .22 },
  lac: { place: 'lac', name: 'Lac de montagne', text: 'Plat et roulant, au bord de l’eau.', radius: 370, wobble: [[2, .13, 1.1], [3, .07, 2.4], [5, .02, 0]], hills: [[2, 1, 0], [5, .3, 1]], maxGrade: 1.5, seed: 7, lake: true,
    sky: ['#4f9fd8', '#d5ecf2'], sun: '#fff3d9', sunDir: [.55, .75, .35], hemi: ['#d4ecff', '#6d8a4c'], grass: ['#7fb04a', '#5f9640'], rock: '#8c8f86', top: '#eef4f5', leaves: ['#4e8b3d', '#6ba544', '#3a7a4a'], pine: ['#2f6b47', '#3c7d4e'], pines: .35 },
  col: { place: 'foret', name: 'Col des Érables', text: 'Vallonné, longues montées en automne.', radius: 470, wobble: [[2, .16, .4], [3, .1, 1.7], [4, .05, 3]], hills: [[1, 1, 2.6], [3, .24, .7], [6, .07, 2]], maxGrade: 8, seed: 21,
    sky: ['#e08a57', '#fbe3b8'], sun: '#ffd29a', sunDir: [-.6, .42, .5], hemi: ['#ffe3c0', '#8a6a3c'], grass: ['#b99a45', '#94843c'], rock: '#8b7565', top: '#f3dfc6', leaves: ['#c9491f', '#e28a24', '#d9b02f', '#a83a22'], pine: ['#4d6b3a', '#5f7a3c'], pines: .25 },
  neige: { place: 'foret', name: 'Forêt blanche', text: 'Faux plats au milieu des sapins.', radius: 420, wobble: [[2, .1, 2], [3, .12, .3], [5, .03, 1]], hills: [[2, 1, 1], [4, .35, 2], [7, .08, 0]], maxGrade: 4.5, seed: 44,
    sky: ['#6f95c4', '#f3dfe4'], sun: '#ffe9e0', sunDir: [.5, .5, -.55], hemi: ['#dbe7ff', '#a9b4cc'], grass: ['#f1f5fb', '#dfe7f3'], rock: '#7f8a9c', top: '#ffffff', leaves: ['#b9c8da'], pine: ['#33584f', '#5a7f78', '#e3ecf4'], pines: .95 },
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
  #real(a) {
    const q = []; for (let i = 0; i < a.length; i += 3) q.push([a[i] / 10, a[i + 2] / 100, a[i + 1] / 10]); const N = q.length, c = (p, r, s, t) => .0625 * (9 * (r + s) - p - t); this.p = [];
    for (let i = 0; i < N; i++) { const z = q[(i - 1 + N) % N], b = q[i], e = q[(i + 1) % N], f = q[(i + 2) % N]; this.p.push(b, [0, 1, 2].map((k) => c(z[k], b[k], e[k], f[k]))); }
    const n = this.n = this.p.length; this.length = this.p.reduce((s, p, i) => { const e = this.p[(i + 1) % n]; return s + Math.hypot(e[0] - p[0], e[2] - p[2]); }, 0); this.step = this.length / n;
    this.max = Math.max(...this.p.map((p) => p[1])); this.climb = this.p.reduce((s, p, i) => s + Math.max(0, this.p[(i + 1) % n][1] - p[1]), 0);
  }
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
  scene = new T.Scene(); camera = new T.PerspectiveCamera(58, 1, 0.1, 3500); bots = []; crowd = null; chunks = []; view = 0; #cam = null;
  constructor(id, look, { quality = 'haute', bots = true, parc = null } = {}) {
    this.route = new Route(id); const d = this.route.d, R = this.route, rand = rng(d.seed), S = this.scene, dens = quality === 'haute' ? 1 : 0.45;
    S.background = new T.Color(d.sky[1]); S.fog = new T.Fog(d.sky[1], d.parc ? 320 : 170, d.parc ? 9000 : 1500); if (d.parc) { this.camera.near = .25; this.camera.far = 14000; }
    S.add(new T.HemisphereLight(d.hemi[0], d.hemi[1], 1.7));
    const sun = this.sun = new T.DirectionalLight(d.sun, 3); this.sunDir = new T.Vector3(...d.sunDir).normalize();
    sun.castShadow = true; const q = quality === 'haute' ? 2048 : 1024; sun.shadow.mapSize.set(q, q); Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 220 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; S.add(sun, sun.target);

    // Ciel
    const sky = this.sky = new T.Mesh(new T.SphereGeometry(3000, 32, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new T.Color(d.sky[0]) }, b: { value: new T.Color(d.sky[1]) }, s: { value: this.sunDir }, c: { value: new T.Color(d.sun) } },
      vertexShader: 'varying vec3 v; void main(){ v=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 a,b,s,c; varying vec3 v; void main(){ vec3 n=normalize(v); float h=pow(clamp(n.y,0.,1.),.55); vec3 k=mix(b,a,h); float g=max(dot(n,s),0.); k+=c*(pow(g,900.)*2.+pow(g,14.)*.22); gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}' })); sky.renderOrder = -1; S.add(sky);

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
    const flat = g.toNonIndexed(); flat.computeVertexNormals();
    const fp = flat.attributes.position, fn = flat.attributes.normal, col = new Float32Array(fp.count * 3), c1 = new T.Color(d.grass[0]), c2 = new T.Color(d.grass[1]), rk = new T.Color(d.rock), tp = new T.Color(d.top), sand = new T.Color('#d8c691'), c = new T.Color();
    for (let i = 0; i < fp.count; i += 3) {
      const y = (fp.getY(i) + fp.getY(i + 1) + fp.getY(i + 2)) / 3, x = fp.getX(i), z = fp.getZ(i);
      c.copy(c1).lerp(c2, .5 + .5 * Math.sin(x * .04 + z * .03) * Math.cos(z * .05)).lerp(rk, smooth(.12, .4, 1 - fn.getY(i))).lerp(tp, smooth(115, 160, y + wave(x, z) * 10));
      if (d.lake && y < water + 1.3) c.lerp(sand, .8); c.multiplyScalar(.96 + rand() * .08);
      for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
    }
    flat.setAttribute('color', new T.BufferAttribute(col, 3));
    const ground = new T.Mesh(flat, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })); ground.receiveShadow = true; S.add(ground);
    if (d.lake) { const w = this.lake = new T.Mesh(new T.PlaneGeometry(1300, 1300, 90, 90).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#3f97b5', roughness: .22, metalness: .15, flatShading: true, transparent: true, opacity: .93 })); w.position.y = water; S.add(w); }

    // Route : bande roulante, lignes, accotements qui plongent sous l'herbe
    const cross = [[-8, -1.1, 0], [-3.1, -.02, .1], [-3.1, 0, .1], [3.1, 0, .9], [3.1, -.02, .9], [8, -1.1, 1]], rp = [], uv = [], ix = [], cc = [], W = cross.length, sc = new T.Color(d.grass[0]).multiplyScalar(.92), wc = new T.Color('#ffffff');
    for (let i = 0; i <= R.n; i++) { const a = R.at(i * R.step); cross.forEach(([o, h, u], k) => { rp.push(a.x - a.tz * -o, a.y + h, a.z - a.tx * o); uv.push(u, i * R.step / 8); (k < 2 || k > 3 ? sc : wc).toArray(cc, cc.length); }); }
    for (let i = 0; i < R.n; i++) for (const k of [0, 2, 4]) { const a = i * W + k, b = a + W; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rg.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); 
    const asphalt = labelTex(256, 512, (x, w, h) => { x.fillStyle = id === 'neige' ? '#a3adbb' : '#77797c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { x.fillStyle = rand() > .5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.07)'; x.fillRect(rand() * w, rand() * h, 2, 2); } x.fillStyle = '#eef0ea'; x.fillRect(33, 0, 5, h); x.fillRect(w - 38, 0, 5, h); x.fillStyle = '#f3c93f'; x.fillRect(w / 2 - 3, 0, 6, h / 2); x.fillStyle = '#fff'; x.fillRect(0, 0, 4, 4); });
    asphalt.wrapT = T.RepeatWrapping;
    const idx = { road: [], side: [] }; for (let i = 0; i < ix.length; i += 6) ((i / 6) % 3 === 1 ? idx.road : idx.side).push(...ix.slice(i, i + 6));
    for (const [k, m] of [['road', { map: asphalt, roughness: .92 }], ['side', { vertexColors: true, roughness: 1 }]]) { const gg = rg.clone(); gg.setIndex(idx[k]); gg.computeVertexNormals(); const me = new T.Mesh(gg, new T.MeshStandardMaterial({ side: T.DoubleSide, ...m })); me.receiveShadow = true; S.add(me); }

    // Végétation instanciée
    const vm = () => new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Z = new T.Vector3();
    const scatter = (geo, count, minD, spread, sMin, sMax, shadow = true) => {
      // Par tronçons : ceux qui sont loin ou hors champ ne sont pas dessinés.
      const total = Math.round(count * (d.density ?? 1)), K = Math.max(1, Math.round(R.length / 300)), mat = vm(), per = Math.ceil(total / K);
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
    const cone = (r, h, y) => new T.ConeGeometry(r, h, 7).translate(0, y, 0), trunk = (h) => new T.CylinderGeometry(.13, .2, h, 6).translate(0, h / 2, 0);
    const total = 2300 * dens;
    d.pine.forEach((co) => scatter(merged([[trunk(1.4), '#6a4a33'], [cone(1.75, 2.6, 2.3), co], [cone(1.35, 2.3, 3.7), co], [cone(.9, 2, 5), co]]), Math.round(total * d.pines / d.pine.length), 11, 230, .8, 1.9));
    d.leaves.forEach((co) => { const b = (r, x, y, z) => new T.IcosahedronGeometry(r, 1).translate(x, y, z); scatter(merged([[trunk(2.4), '#75553c'], [b(1.55, 0, 3.5, 0), co], [b(1.1, .95, 2.95, .35), co], [b(1, -.8, 3.1, -.5), co]]), Math.round(total * (1 - d.pines) / d.leaves.length), 10.5, 230, .8, 1.8); });
    scatter(merged([[new T.IcosahedronGeometry(.6, 0).scale(1.3, .75, 1), d.rock]]), 260 * dens, 7, 60, .4, 1.7);
    const blade = (x, z, r) => new T.ConeGeometry(.045, .42, 3).rotateZ(r).translate(x, .24, z);
    scatter(merged([-.12, 0, .13].map((x, i) => [blade(x, (i % 2) * .1, x * -2), d.grass[i % 2]])), 7000 * dens, 4.6, 14, .7, 1.7, false);
    if (id !== 'neige') ['#f6f0d8', id === 'lac' ? '#e76f8a' : id === 'plaine' ? '#d8372b' : '#e6a52b'].forEach((co) => scatter(merged([[new T.CylinderGeometry(.012, .012, .3, 3).translate(0, .3, 0), d.grass[1]], [new T.IcosahedronGeometry(.075, 0).translate(0, .47, 0), co]]), 900 * dens, 4.6, 12, .8, 1.4, false));

    // Chalets
    const cab = merged([[new T.BoxGeometry(7, 3.4, 5.4).translate(0, 1.4, 0), '#b98a5c'], [new T.CylinderGeometry(4.4, 4.4, 8, 3, 1).rotateZ(Math.PI / 2).rotateX(Math.PI).scale(1, .62, .92).translate(0, 4.3, 0), id === 'neige' ? '#f3f6fb' : '#9c4632'], [new T.BoxGeometry(1.1, 2, .1).translate(0, .9, 2.75), '#4a3324'], [new T.BoxGeometry(1.2, 1, .1).translate(2.2, 1.6, 2.75), '#cfe6ee'], [new T.BoxGeometry(1.2, 1, .1).translate(-2.2, 1.6, 2.75), '#cfe6ee']]), cm = vm();
    const cabins = Math.round(12 * (d.density ?? 1)); for (let i = 0; i < cabins; i++) { const a = R.at((i + .4 + rand() * .3) / cabins * R.length), o = rand() < .5 && !d.lake ? 24 : -24, x = a.x + a.tz * o, z = a.z - a.tx * o, h = height(x, z); const m = new T.Mesh(cab, cm); m.position.set(x, h.y, z); m.lookAt(a.x, h.y, a.z); m.castShadow = m.receiveShadow = true; S.add(m); }
    }

    // Arche de départ et panneaux tous les 500 m
    const post = new T.MeshStandardMaterial({ color: '#17302b', roughness: .6 }), sign = (s, text, big) => {
      const a = R.at(s), gr = new T.Group(); gr.position.set(a.x, a.y, a.z); gr.rotation.y = a.heading + Math.PI;
      const add = (geo, mat, x, y, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; gr.add(m); };
      const tex = new T.MeshStandardMaterial({ map: labelTex(big ? 1024 : 256, 128, (c, w, h) => { c.fillStyle = big ? '#f2572b' : '#17302b'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `800 ${big ? 88 : 72}px Rubik, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, w / 2, h / 2 + 6); }), roughness: .7 });
      if (big) { add(new T.BoxGeometry(.4, 5.4, .4), post, -4, 2.4); add(new T.BoxGeometry(.4, 5.4, .4), post, 4, 2.4); add(new T.BoxGeometry(8.4, 1.05, .5), [post, post, post, post, tex, tex], 0, 4.7); }
      else { add(new T.BoxGeometry(.1, 2.2, .1), post, 4.1, .6); add(new T.BoxGeometry(1.5, .75, .08), [post, post, post, post, tex, tex], 4.1, 1.9); } S.add(gr);
    };
    sign(2, 'DÉPART  •  ARRIVÉE', true); for (let s = 500; s < R.length - 120; s += 500) sign(s, (s / 1000).toLocaleString('fr-FR') + ' km');

    // Nuages
    const cg = merged([[new T.IcosahedronGeometry(20, 1).scale(1.7, .5, 1), '#ffffff'], [new T.IcosahedronGeometry(15, 1).scale(1.3, .6, 1).translate(22, -1, 5), '#ffffff'], [new T.IcosahedronGeometry(13, 1).scale(1.3, .55, 1).translate(-23, -2, -3), '#ffffff']]); this.clouds = new T.Group();
    for (let i = 0; i < 20; i++) { const m = new T.Mesh(cg, new T.MeshStandardMaterial({ color: '#fff', emissive: d.sky[1], emissiveIntensity: .42, roughness: 1, flatShading: true, fog: false, transparent: true, opacity: .9 })), a = rand() * 6.3, r = 500 + rand() * 1100; m.position.set(Math.cos(a) * r, 250 + rand() * 170, Math.sin(a) * r); m.rotation.y = rand() * 6; m.scale.setScalar(1 + rand() * 1.8); this.clouds.add(m); } S.add(this.clouds);

    this.runner = new Runner(look); S.add(this.runner.root);
    const tops = ['#e0452f', '#2f6fd6', '#f2b632', '#7a4bc2', '#f4f4f0', '#1c2626'], skins = ['#f0c3a0', '#c98d63', '#8a5a3c', '#5c3a28'], hs = ['court', 'long', 'chignon', 'afro', 'rase'];
    const outfit = (i) => ({ top: tops[i % 6], top2: tops[(i + 1 + i % 5) % 6], pattern: ['uni', 'bande', 'rayures', 'moitie', 'chevron'][i % 5], skin: skins[i * 3 % 4], hair: ['#2b1d16', '#6b3f22', '#c79a55'][i % 3], hairStyle: hs[i % 5], bottom: ['collant', 'short', 'short', 'jupe'][i % 4], bottomColor: ['#1c2626', '#26324f', '#3a3f45'][i % 3], shoes: tops[(i + 1) % 6], head: ['aucun', 'casquette', 'aucun', 'bandeau', 'visiere', 'aucun', 'bonnet'][i % 7], headColor: tops[(i + 3) % 6] });
    if (bots) { this.crowd = new Crowd(dens === 1 ? 26 : 16); this.people = Array.from({ length: this.crowd.n }, (_, i) => { const r = new Runner(outfit(i), true); r.root.scale.setScalar(.93 + (i * 7 % 10) / 80); S.add(r.root); return r; }); }
  }
  addBot(s, speed, look, lane = 1.3) { const r = new Runner(look, true), b = { r, s, speed, lane }; this.scene.add(r.root); this.bots.push(b); return b; }
  place(r, s, lane) { const a = this.route.at(s); r.root.position.set(a.x - a.tz * lane, a.y + .005, a.z + a.tx * lane); r.root.rotation.y = a.heading; return a; }

  /** s : distance parcourue (m), speed : km/h */
  update(dt, s, speed, t) {
    if (this.crowd) { this.crowd.step(dt, s, speed, this.bots); this.crowd.members.forEach((b, i) => { const r = this.people[i]; r.animate(dt, b.speed); this.place(r, b.s, b.lane); }); }
    for (const b of this.bots) { if (!b.hold) b.s += b.speed / 3.6 * dt; b.r.animate(dt, b.hold ? 0 : b.speed); this.place(b.r, b.s, b.lane); }
    this.runner.animate(dt, speed); const a = this.place(this.runner, s, 0), p = this.runner.root.position, f = this.route.at(s + (this.view === 2 ? 14 : 7));
    const fwd = new T.Vector3(a.tx, 0, a.tz), side = new T.Vector3(-a.tz, 0, a.tx), want = p.clone(), look = new T.Vector3();
    this.runner.root.visible = this.view !== 2;
    if (this.view === 0) { want.addScaledVector(fwd, -4.3).addScaledVector(side, 1.05); want.y = Math.max(p.y, this.route.at(s - 4.3).y) + 2.15; look.set(f.x, mix(p.y, f.y, .6) + 1.15, f.z); }
    else if (this.view === 1) { want.addScaledVector(fwd, 3.2).addScaledVector(side, 2.3); want.y += 1.35; look.copy(p); look.y += 1; }
    else { want.y += 1.66; look.set(f.x, f.y + 1.45, f.z); }
    if (!this.#cam || this.#cam.v !== this.view || dt > 1) this.#cam = { v: this.view, off: want.clone().sub(p), look: look.clone().sub(p) };
    const k = 1 - Math.exp(-dt * 6); this.#cam.off.lerp(want.sub(p), k); this.#cam.look.lerp(look.sub(p), k);
    this.camera.position.copy(p).add(this.#cam.off); this.camera.lookAt(this.#cam.look.clone().add(p));
    if (this.free) { this.camera.position.set(...this.free.slice(0, 3)); this.camera.lookAt(...this.free.slice(3)); }
    this.sun.position.copy(p).addScaledVector(this.sunDir, 100); this.sun.target.position.copy(p).addScaledVector(fwd, 14); this.sky.position.copy(this.camera.position); this.clouds.position.set(this.camera.position.x, 0, this.camera.position.z);
    for (const { me, far } of this.chunks) me.visible = me.boundingSphere.center.distanceTo(p) - me.boundingSphere.radius < far; this.clouds.rotation.y = t * .0015;
    this.parc?.update(dt, p, t);
    if (this.lake) { const q = this.lake.geometry.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, Math.sin(q.getX(i) * .11 + t * .9) * .1 + Math.cos(q.getZ(i) * .13 + t * .7) * .1); q.needsUpdate = true; }
    return a;
  }
  dispose() { this.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } o.customDepthMaterial?.dispose(); if (o.isInstancedMesh) o.dispose(); }); this.sun.shadow.map?.dispose(); }
}

/** Studio clair pour l'accueil et le vestiaire. */
export class Studio {
  scene = new T.Scene(); camera = new T.PerspectiveCamera(28, 1, .1, 50); angle = .5; mode = 'home';
  constructor(look) {
    this.runner = new Runner(look); this.scene.add(this.runner.root, new T.HemisphereLight('#ffffff', '#b9c4c4', 2.1));
    const k = new T.DirectionalLight('#fff6e8', 3); k.position.set(3, 5, 4); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1 }); k.shadow.radius = 7; k.shadow.bias = -.0005; k.shadow.normalBias = .02;
    const r = new T.DirectionalLight('#cfe9ff', 1.6); r.position.set(-4, 3, -3); this.scene.add(k, r);
    const f = new T.Mesh(new T.CircleGeometry(4, 48).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: .2 })); f.receiveShadow = true; this.scene.add(f);
  }
  update(dt, w, h) {
    this.runner.animate(dt, 0); this.runner.root.rotation.y = this.angle;
    const room = this.mode === 'room', narrow = w < 900; this.camera.aspect = w / h;
    this.camera.position.set(0, 1.15, room ? 4.5 : 4.55); this.camera.lookAt(0, .93, 0);
    this.camera.setViewOffset(w, h, narrow ? 0 : room ? w * .2 : -w * .305, 0, w, h);
  }
}
