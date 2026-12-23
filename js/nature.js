// Matières et végétation communes à tous les parcours : tout est peint au chargement, rien à télécharger.
import * as T from '../vendor/three.module.js';
const { sin, cos, PI, min, max, abs, floor, hypot, atan2 } = Math, TAU = PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d', { willReadFrequently: true }), w, h); return c; };

/* ---------- Tuiles répétables : rouge et vert = pente (relief), bleu = clarté ---------- */
function tile(n, seed, draw, strength) {
  const R = rng(seed), c = paint(n, n, (x) => { x.fillStyle = '#808080'; x.fillRect(0, 0, n, n); draw(x, n, R, (px, py, r, f) => { for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) if (px + a > -r && px + a < n + r && py + b > -r && py + b < n + r) { x.save(); x.translate(px + a, py + b); f(); x.restore(); } }); });
  const x = c.getContext('2d'), I = x.getImageData(0, 0, n, n), d = I.data, h = new Float32Array(n * n); let m = 0; for (let i = 0; i < h.length; i++) m += h[i] = d[i * 4] / 255; m /= h.length;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, a = h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n], b = h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i]; d[o * 4] = clamp(.5 - a * strength) * 255; d[o * 4 + 1] = clamp(.5 - b * strength) * 255; d[o * 4 + 2] = clamp(.5 + (h[o] - m) * 1.1) * 255; d[o * 4 + 3] = 255; }
  x.putImageData(I, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.NoColorSpace; return t;
}
const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
const TILES = {
  grass: (n) => tile(n, 3, (x, n, R, at) => { x.fillStyle = grey(54); x.fillRect(0, 0, n, n); const N = n * 26; for (let i = 0; i < N; i++) { const u = i / N, l = (10 + R() * 20) * n / 512, a = R() * TAU, b = (R() - .5) * .9, v = mix(40, 205, u ** 1.4) * (.8 + R() * .4), px = R() * n, py = R() * n; at(px, py, l, () => { x.rotate(a); x.strokeStyle = grey(v); x.lineWidth = (1 + R() * 1.4) * n / 512; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .5, 0, l, b * l * .6); x.stroke(); }); } }, 1.6),
  stone: (n) => tile(n, 5, (x, n, R, at) => { x.fillStyle = grey(88); x.fillRect(0, 0, n, n); for (let i = 0; i < n * 22; i++) { const r = (R() ** 3 * 4.4 + .8) * n / 512, v = 100 + R() * 85, px = R() * n, py = R() * n; at(px, py, r * 2, () => { x.rotate(R() * 3); x.fillStyle = grey(v - 50, .8); x.beginPath(); x.ellipse(.5, .7, r * 1.15, r, 0, 0, 7); x.fill(); x.fillStyle = grey(v); x.beginPath(); x.ellipse(0, 0, r, r * .75, 0, 0, 7); x.fill(); }); } for (let i = 0; i < 26; i++) { const px = R() * n, py = R() * n, r = n * (.05 + R() * .1), v = R() > .5 ? 255 : 0; at(px, py, r, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, grey(v, .1)); g.addColorStop(1, grey(v, 0)); x.fillStyle = g; x.fillRect(-r, -r, 2 * r, 2 * r); }); } }, 1.1),
  bark: (n) => tile(n, 9, (x, n, R, at) => { x.fillStyle = grey(60); x.fillRect(0, 0, n, n); for (let i = 0; i < 620; i++) { const l = n * (.08 + R() * .2), w = n * (.008 + R() * .02), v = 90 + R() * 120, px = R() * n, py = R() * n; at(px, py, l, () => { x.rotate((R() - .5) * .16); x.fillStyle = grey(v * .5, .9); x.fillRect(-w * .7, -l / 2, w * 1.6, l); x.fillStyle = grey(v); x.beginPath(); x.ellipse(0, 0, w * .6, l / 2, 0, 0, 7); x.fill(); }); } }, 1.5),
};
let kit = {}; export const tileTex = (name, hi) => { const n = hi ? 1024 : 512, k = name + n; if (!kit[k]) { kit[k] = TILES[name](n); kit[k].anisotropy = hi ? 8 : 4; } return kit[k]; };

const NOISE = 'float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*97.3);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}';
/** Ajoute au sol l'herbe ou le gravier de près, d'après sa teinte ; `mode` : 'auto' ou 'stone'. */
export function groundDetail(m, hi, mode = 'auto') {
  const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.uniforms.tG = { value: tileTex('grass', hi) }; s.uniforms.tS = { value: tileTex('stone', hi) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform sampler2D tG,tS;vec2 gN;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float dv=length(vViewPosition),n1=1.-smoothstep(30.,${hi ? '150.' : '70.'},dv),n2=1.-smoothstep(5.,26.,dv); vec3 c=diffuseColor.rgb;
          float gr=${{ stone: '0.', grass: '1.', hedge: '1.', snow: '0.' }[mode] ?? 'smoothstep(1.05,1.55,c.g/max(c.r,.001))'}; gr=clamp(gr+(texture2D(tG,vW.xz*.21).b-.5)*1.6*gr*(1.-gr)*2.,0.,1.);
          vec2 P=${mode === 'hedge' ? 'vec2(vW.x+vW.z,vW.y+vW.x*.3)' : 'vW.xz'};vec3 a=mix(texture2D(tS,P*.62).rgb,texture2D(tG,P*.55).rgb,gr),b=mix(texture2D(tS,P.yx*.171+.3).rgb,texture2D(tG,P.yx*.147+.3).rgb,gr);
          float L=(a.b-.5)*mix(.75,1.5,gr)*n2+(b.b-.5)*mix(.45,1.1,gr)*n1; ${mode === 'snow' ? 'L*=.16;' : ''}gN=((a.rg-.5)*n2*1.3+(b.rg-.5)*n1*.5)*mix(.75,1.,gr);
          float big=ns(vW.xz*.045)*.6+ns(vW.xz*.17)*.4-.5; c*=1.+L; c*=1.+big*mix(.14,.34,gr); c=mix(c,c*vec3(1.22,1.05,.62),gr*smoothstep(.12,.42,ns(vW.xz*.09+7.)-.38)*.55);
          ${mode === 'auto' ? 'c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(1.05,1.,.8),gr*.22)*mix(1.,.8,gr);' : ''}diffuseColor.rgb=max(c,0.); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gN.x,0.,gN.y,0.)).xyz);'); };
  m.customProgramCacheKey = () => 'sol' + mode + hi; return m;
}

/* ---------- Feuillages peints : 4 touffes (feuillu, sapin, cèdre, buisson) sur une planche ---------- */
function leafSheet(n) {
  const c = paint(n, n, (x) => { const h = n / 2, R = rng(21); x.clearRect(0, 0, n, n); const cell = (i, f) => { x.save(); x.beginPath(); x.rect((i % 2) * h, (i >> 1) * h, h, h); x.clip(); x.translate((i % 2) * h + h / 2, (i >> 1) * h + h / 2); x.scale(h / 2, h / 2); f(); x.restore(); };
    const col = (l, w = 0) => `rgb(${clamp(l * (1.0 + w), 0, 255) | 0},${clamp(l * 1.04, 0, 255) | 0},${clamp(l * (.86 - w), 0, 255) | 0})`;
    const leaf = (px, py, a, l, w, v, ww) => { x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = col(v, ww); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .45, -w, l, 0); x.quadraticCurveTo(l * .45, w, 0, 0); x.fill(); x.fillStyle = col(v * .8, ww); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * .45, w, l, 0); x.lineTo(0, 0); x.fill(); x.restore(); };
    const clump = (N, l0, w0, sq) => { for (let i = 0; i < N; i++) { const u = i / N, a = R() * TAU, r = Math.sqrt(R()) * .84 * mix(1, .86, u), px = cos(a) * r, py = sin(a) * r * sq, l = l0 * (.7 + R() * .6); leaf(px, py, a + (R() - .5) * 2.4, l, l * w0, mix(82, 236, u ** .8) * (.82 + R() * .3) * mix(1.08, .84, (py + 1) / 2), (R() - .5) * .16); } };
    cell(0, () => { x.strokeStyle = '#6d6250'; x.lineWidth = .02; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; x.beginPath(); x.moveTo(0, .1); x.quadraticCurveTo(cos(a) * .3, sin(a) * .2, cos(a) * .72, sin(a) * .72); x.stroke(); } clump(620, .17, .34, .96); });
    const needles = (N, w, len, dir) => { for (let b = 0; b < N; b++) { const u = b / (N - 1), s = b % 2 ? 1 : -1, px = s * u * .0, py = mix(-.86, .8, u), L = mix(.3, .92, u ** .7) * (.85 + R() * .3); for (let k = 0; k < 46; k++) { const q = k / 46, bx = px + s * q * L, by = py + q * L * dir + (R() - .5) * .03, a = s > 0 ? .5 : PI - .5; for (const e of [-1, 1]) { x.strokeStyle = col(mix(90, 225, u * .5 + q * .5) * (.75 + R() * .4)); x.lineWidth = w; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + cos(a + e * .55) * len, by + sin(a + e * .55) * len * .9 + .012); x.stroke(); } } } };
    cell(1, () => needles(30, .017, .12, .42)); cell(2, () => { needles(26, .016, .1, .12); clump(260, .1, .16, .8); }); cell(3, () => clump(900, .12, .4, .97));
    const I = x.getImageData(0, 0, n, n), d = I.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = d[i + 1] = 120; d[i + 2] = 96; } x.putImageData(I, 0, 0); });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
let sheets = {}; const leafTex = (hi) => sheets[hi] ??= leafSheet(hi ? 1024 : 512);

/* ---------- Accumulateur de géométrie : aT = nature (0 écorce, 1 feuille), balancement ---------- */
class Geo { p = []; n = []; u = []; c = []; t = [];
  v(p, n, u, c, k, w) { this.p.push(...p); this.n.push(...n); this.u.push(...u); this.c.push(...c); this.t.push(k, w); }
  tube(a, b, r1, r2, seg, sy) { const d = [b[0] - a[0], (b[1] - a[1]) * sy, b[2] - a[2]], l = hypot(...d) || 1, ax = abs(d[1] / l) > .9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nm = (p) => { const m = hypot(...p) || 1; return p.map((e) => e / m); }, U = nm(cr(d, ax)), V = nm(cr(d, U));
    const P = (e, r, i) => { const an = i / seg * TAU, n = U.map((q, j) => q * cos(an) + V[j] * sin(an)); return [[e[0] + n[0] * r, e[1] + n[1] * r / sy, e[2] + n[2] * r], n]; };
    for (let i = 0; i < seg; i++) { const q = [P(a, r1, i), P(a, r1, i + 1), P(b, r2, i + 1), P(b, r2, i)], uv = [[i / seg * 2, a[1] * 4], [(i + 1) / seg * 2, a[1] * 4], [(i + 1) / seg * 2, a[1] * 4 + l * 2], [i / seg * 2, a[1] * 4 + l * 2]]; for (const k of [0, 2, 1, 0, 3, 2]) this.v(q[k][0], q[k][1], uv[k], [1, 1, 1], 0, 0); } }
  card(o, right, up, w, h, kind, center, shade, bend = 0) { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = [0, 1, 2].map((k) => o[k] + right[k] * a * w + up[k] * b * h); if (bend) p[1] -= bend * (a * a); const n = [p[0] - center[0], (p[1] - center[1]) * center[3] + .25, p[2] - center[2]], l = hypot(...n) || 1; return [p, n.map((e) => e / l), [(kind % 2) * .5 + (a * .5 + .5) * .5, 1 - ((kind >> 1) * .5 + (.5 - b * .5) * .5)], shade(p)]; }); for (const k of [0, 1, 2, 0, 2, 3]) this.v(q[k][0], q[k][1], q[k][2], q[k][3], 1, .4 + abs(o[0]) + abs(o[2])); }
  build() { const g = new T.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3], ['aT', this.t, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, s)); return g; } }
/** Modèles normalisés : hauteur 1, rayon de houppier 1. sy = hauteur/rayon typique, pour des branches bien rondes. */
function treeGeo(k, hi, seed) {
  const G = new Geo(), R = rng(seed * 97 + k * 13 + 5), sh = (lo, y0, y1) => (p) => { const v = mix(lo, 1.12, ss(y0, y1, p[1])) * mix(.72, 1.05, ss(.15, .95, hypot(p[0], p[2]))) * (.92 + R() * .16); return [v, v, v]; };
  if (k === 0) { const sy = 2.6, lobes = [[0, .66, 0, .52, .2]]; for (let i = 0; i < 11; i++) { const u = i / 10, a = i * 2.4 + seed * 1.7 + R() * .7, y = mix(.38, .86, u), r = mix(.44, .3, u) * (.85 + R() * .35), d = Math.sqrt(1 - ((y - .56) / .42) ** 2) * (.5 + R() * .2); lobes.push([cos(a) * d, y, sin(a) * d, r, r / sy * .95]); } G.tube([0, -.02, 0], [.02, .3, 0], .085, .055, hi ? 9 : 6, sy); G.tube([.02, .3, 0], [0, .7, 0], .055, .02, hi ? 7 : 5, sy); for (const [x, y, z] of lobes.slice(1)) G.tube([.01, .28 + R() * .1, 0], [x * .8, y, z * .8], .034, .01, hi ? 5 : 4, sy);
    for (const [x, y, z, r, h] of lobes) { const N = Math.round((hi ? 15 : 8) * r / .45); for (let i = 0; i < N; i++) { const a = i * 2.4 + seed, e = 1 - 2 * (i + .5) / N, q = Math.sqrt(1 - e * e), o = [x + cos(a) * q * r * .72, y + e * h * .72, z + sin(a) * q * r * .72], b = R() * TAU, t = (R() - .5) * 1.2; G.card(o, [cos(b), 0, sin(b)], [-sin(b) * sin(t), cos(t) / sy, cos(b) * sin(t)], r * .62, r * .62, 0, [x * .7, y - .06, z * .7, sy], ((g) => (p) => g(p).map((v) => v * mix(.52, 1.12, ss(-.8, .7, (p[1] - y) / h))))(sh(.62, .3, .95))); } } }
  if (k === 1) { const sy = 4; G.tube([0, -.02, 0], [0, .86, 0], .07, .008, hi ? 7 : 5, sy); const L = hi ? 13 : 9; for (let i = 0; i < L; i++) { const u = i / (L - 1), y = mix(.14, .9, u), r = mix(1, .16, u ** .9), N = max(4, Math.round(mix(hi ? 9 : 7, 4, u))); for (let j = 0; j < N; j++) { const a = j / N * TAU + i * 1.1 + R() * .3, c = [cos(a), 0, sin(a)], rr = r * (.88 + R() * .24), dr = mix(.075, .03, u); G.card([c[0] * rr * .5, y - dr * .4, c[2] * rr * .5], [-c[2], 0, c[0]], [-c[0], dr * 2.1 / rr, -c[2]], rr * .5, rr * .56, 1, [0, y - .12, 0, 3], sh(.55, 0, 1), .012); } } for (const a of [0, 1.05, 2.1]) G.card([0, .92, 0], [cos(a), 0, sin(a)], [0, 1, 0], .15, .085, 1, [0, .8, 0, 3], sh(.8, 0, 1)); }
  if (k === 2) { const sy = 2; G.tube([0, -.02, 0], [.03, .5, 0], .075, .05, hi ? 8 : 6, sy); G.tube([.03, .5, 0], [0, .88, .02], .05, .012, 6, sy); const L = hi ? 9 : 7; for (let i = 0; i < L; i++) { const u = i / (L - 1), y = mix(.27, .95, u), r = mix(1, .3, u ** 1.5), N = Math.round(mix(hi ? 7 : 5, 3, u)); for (let j = 0; j < N; j++) { const a = j / N * TAU + i * 2.1 + R() * .5, rr = r * (.7 + R() * .35), c = [cos(a), 0, sin(a)], e = [c[0] * rr * .62, y + .02 + R() * .02, c[2] * rr * .62]; if (i < L - 1) G.tube([0, y - .05, 0], e, .018, .006, 3, sy); for (let q = 0; q < 2; q++) G.card([e[0] * (q ? .55 : 1), e[1] + q * .018, e[2] * (q ? .55 : 1)], [-c[2], .02, c[0]], [c[0], .035 + R() * .03, c[2]], rr * .44, rr * .44, 2, [0, y - .1, 0, 3], sh(.62, .1, 1), .01); } } for (const a of [0, 1.6]) G.card([0, .95, 0], [cos(a), 0, sin(a)], [0, 1, 0], .2, .06, 2, [0, .8, 0, 3], sh(.8, 0, 1)); }
  if (k === 3) { const N = hi ? 26 : 14; for (let i = 0; i < N; i++) { const a = i * 2.4, e = (i + .5) / N, q = Math.sqrt(1 - e * e), o = [cos(a) * q * .62, .12 + e * .58, sin(a) * q * .62], b = R() * TAU; G.card(o, [cos(b), 0, sin(b)], [-sin(b) * .2, 1, cos(b) * .2], .46, .34, 3, [0, .1, 0, 1.4], sh(.5, 0, .9)); } }
  return G.build();
}
const wind = { value: 0 };
const COVER = { alphaToCoverage: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }; // bords doux sans rendre la 3D transparente
/** Matière des arbres : écorce en relief ou feuilles découpées, qui bougent au vent. */
function treeMat(hi, snow) {
  const m = new T.MeshStandardMaterial({ map: leafTex(hi), vertexColors: true, roughness: .82, side: T.DoubleSide, ...COVER });
  const dep = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: leafTex(hi), alphaTest: .45, side: T.DoubleSide });
  const sway = 'float wv=aT.y*instanceMatrix[1][1]*.0045;vec3 wo=instanceMatrix[3].xyz;transformed.x+=wv*sin(uT*1.4+wo.x*.2+position.y*3.)/max(.2,length(instanceMatrix[0].xyz));transformed.z+=wv*.7*cos(uT*1.1+wo.z*.2+position.x*2.)/max(.2,length(instanceMatrix[0].xyz));';
  const vert = (s) => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aT;varying float vT;uniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvT=aT.x;${sway}`); };
  m.onBeforeCompile = (s) => { vert(s); s.uniforms.tB = { value: tileTex('bark', false) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT;uniform sampler2D tB;vec3 bk;')
      .replace('#include <map_fragment>', `vec4 lf=texture2D(map,vMapUv);bk=texture2D(tB,vMapUv).rgb; if(vT>.5){vec2 q=vMapUv*vec2(${hi ? '1024.' : '512.'});float lod=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));lf.a*=1.+lod*.28;lf.a=clamp((lf.a-.45)/max(fwidth(lf.a),.0001)+.5,0.,1.);if(lf.a<.04)discard;diffuseColor*=lf;}`)
      .replace('#include <color_fragment>', `if(vT>.5){diffuseColor.rgb*=vColor.rgb*1.5;${snow ? 'float sn=smoothstep(.1,.7,vNormal.y+ (lf.g-.4)*.6);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.97),sn*.75);' : ''}}else{diffuseColor.rgb=vec3(.21,.155,.11)*(.45+bk.b*1.35);}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif(vT>.5)normal=normalize(vNormal);else normal=normalize(normal+vec3(bk.rg-.5,0.)*1.1);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nif(vT>.5){float tr=pow(saturate(dot(-normalize(vViewPosition),-directionalLights[0].direction)*-1.),3.)*.5+saturate(-dot(normal,directionalLights[0].direction))*.28;reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*tr*vec3(.26,.28,.07);}\n#endif'); };
  dep.onBeforeCompile = (s) => { vert(s); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT;').replace('#include <alphatest_fragment>', 'if(vT>.5&&diffuseColor.a<alphaTest)discard;'); };
  m.customProgramCacheKey = () => 'arbre' + hi + snow; return [m, dep];
}

/* ---------- Arbres lointains : photo de chaque modèle, toujours tournée vers la caméra ---------- */
const COL = 4; // 4 espèces × 2 variantes
function impostors(gl, geos, mat, n) {
  const rt = new T.WebGLRenderTarget(n, n, { colorSpace: T.SRGBColorSpace, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 4 }), S = new T.Scene(), cam = new T.OrthographicCamera(-1.25, 1.25, 1.06, -.04, -5, 5); S.add(new T.HemisphereLight('#ffffff', '#aab09a', 3.0)); const l = new T.DirectionalLight('#fff', .55); l.position.set(.2, 1, .7); S.add(l);
  const old = [gl.getRenderTarget(), gl.toneMapping, gl.getClearAlpha(), gl.getClearColor(new T.Color()), gl.shadowMap.enabled, gl.autoClear]; gl.toneMapping = T.NoToneMapping; gl.shadowMap.enabled = false; gl.setClearColor('#5b6b45', 0); gl.autoClear = false; const w = n / COL, h = n / 2; rt.scissorTest = true; rt.viewport.set(0, 0, n, n); rt.scissor.set(0, 0, n, n); gl.setRenderTarget(rt); gl.clear();
  mat.blending = T.NormalBlending;
  geos.forEach((g, i) => { const m = new T.InstancedMesh(g, mat, 1); m.setMatrixAt(0, new T.Matrix4()); m.setColorAt(0, new T.Color(1, 1, 1)); m.frustumCulled = false; S.add(m); rt.viewport.set((i % COL) * w, (i / COL | 0) * h, w, h); rt.scissor.copy(rt.viewport); gl.setRenderTarget(rt); gl.render(S, cam); S.remove(m); m.dispose(); });
  mat.blending = T.CustomBlending; gl.setRenderTarget(old[0]); gl.toneMapping = old[1]; gl.setClearColor(old[3], old[2]); gl.shadowMap.enabled = old[4]; gl.autoClear = old[5]; rt.texture.anisotropy = 4; return rt;
}
function farMat(rt, n) {
  const m = new T.MeshStandardMaterial({ map: rt.texture, roughness: 1, ...COVER });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aV;varying vec2 vQ;varying vec3 vNN;')
    .replace('#include <project_vertex>', 'vec3 o=instanceMatrix[3].xyz;float sx=length(instanceMatrix[0].xyz),sy=length(instanceMatrix[1].xyz);vec3 dd=normalize(vec3(cameraPosition.x-o.x,.0001,cameraPosition.z-o.z)),rr=vec3(dd.z,0.,-dd.x);vec4 mvPosition=viewMatrix*vec4(o+rr*position.x*sx*1.25+vec3(0.,(position.y*1.1-.04)*sy,0.)+dd*sx*.4,1.);gl_Position=projectionMatrix*mvPosition;vQ=vec2((mod(aV,4.)+position.x*.5+.5)*.25,(floor(aV/4.)+position.y)*.5);vNN=(viewMatrix*vec4(normalize(rr*position.x*.9+dd*.55+vec3(0.,position.y*1.1-.1,0.)),0.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;varying vec3 vNN;')
      .replace('#include <map_fragment>', `vec4 lf=texture2D(map,vQ);vec2 q=vQ*${n}.;float lod=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));lf.rgb/=max(lf.a,.25);lf.rgb=pow(lf.rgb,vec3(1.18))*1.12;lf.a*=1.+lod*.2;lf.a=clamp((lf.a-.4)/max(fwidth(lf.a),.0001)+.5,0.,1.);if(lf.a<.04)discard;diffuseColor*=lf;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNN);'); };
  m.customProgramCacheKey = () => 'loin' + n; return m;
}

/** Forêt : liste d'arbres { x, y, z, h, r, k, c } ; détail complet près du coureur, photos tournantes au loin. */
export function forest(scene, gl, list, { hi, snow = false, near = hi ? 72 : 29, far = hi ? 1500 : 700, shadow = true }) {
  const geos = [0, 1].flatMap((v) => [0, 1, 2, 3].map((k) => treeGeo(k, hi, v + 1))), [mat, dep] = treeMat(hi, snow), n = hi ? 2048 : 1024, rt = impostors(gl, geos, mat, n), fm = farMat(rt, n), M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), V = new T.Vector3(), Z = new T.Vector3(), cap = hi ? 420 : 170;
  const items = list.map((t, i) => ({ x: t.x, z: t.z, g: t.k + (i % 2) * 4, m: M.compose(V.set(t.x, t.y, t.z), Q.setFromAxisAngle(Y, i * 2.4), Z.set(t.r, t.h, t.r)).toArray(), c: t.c }));
  const N = geos.map((g) => { const m = new T.InstancedMesh(g, mat, cap); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.castShadow = shadow; m.receiveShadow = true; m.customDepthMaterial = dep; m.frustumCulled = false; m.count = 0; scene.add(m); return m; });
  const cells = new Map(), CS = 120; for (const t of items) { const key = floor(t.x / CS) + '|' + floor(t.z / CS); (cells.get(key) ?? cells.set(key, []).get(key)).push(t); } // le lointain est découpé en zones, éliminées hors champ
  const quad = () => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const F = [...cells.values()].map((l) => { const g = quad(), m = new T.InstancedMesh(g, fm, l.length), a = new Float32Array(l.length); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(l.length * 3), 3); g.setAttribute('aV', new T.InstancedBufferAttribute(a, 1)); l.forEach((t, i) => m.instanceMatrix.array.set(t.m, i * 16)); m.computeBoundingSphere(); const s = m.boundingSphere; s.radius += 25; m.userData = { l, s, dirty: true }; m.count = 0; m.receiveShadow = false; scene.add(m); return m; });
  let lx = 1e9, lz = 1e9;
  return { dispose() { rt.dispose(); mat.dispose(); dep.dispose(); fm.dispose(); }, update(p, t) { wind.value = t; if ((p.x - lx) ** 2 + (p.z - lz) ** 2 < 36) return; lx = p.x; lz = p.z; N.forEach((m) => m.count = 0);
    for (const f of F) { const { l, s } = f.userData, d = hypot(s.center.x - p.x, s.center.z - p.z); f.visible = d - s.radius < far; if (!f.visible) continue; const close = d - s.radius < near + 30; if (!close && !f.userData.dirty) continue; let c = 0; for (const t of l) { if (close && (t.x - p.x) ** 2 + (t.z - p.z) ** 2 < near * near) { const m = N[t.g]; if (m.count < cap) { m.instanceMatrix.array.set(t.m, m.count * 16); m.instanceColor.array.set(t.c, m.count * 3); m.count++; continue; } } f.instanceMatrix.array.set(t.m, c * 16); f.instanceColor.array.set(t.c, c * 3); f.geometry.attributes.aV.array[c++] = t.g; } f.count = c; f.userData.dirty = close; f.instanceMatrix.needsUpdate = f.instanceColor.needsUpdate = f.geometry.attributes.aV.needsUpdate = true; }
    for (const m of N) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } } };
}

/* ---------- Herbe : brins courbés qui ondulent autour du coureur ---------- */
export function meadow(scene, { hi, colors, ok, height, flower = [], tall = 1 }) {
  const G = new Geo(), R = rng(4), nb = hi ? 9 : 6; for (let i = 0; i < nb; i++) { const a = R() * TAU, d = R() * .24, x = cos(a) * d, z = sin(a) * d, b = R() * TAU, h = (.13 + R() * .16) * tall, lean = .04 + R() * .1, w = .0085 + R() * .006, c = [cos(b) * w, 0, sin(b) * w], L = [-sin(b) * lean, 0, cos(b) * lean], n = [L[0] * 2, 1, L[2] * 2], P = [[x - c[0], -.02, z - c[2]], [x + c[0], -.02, z + c[2]], [x + c[0] * .7 + L[0] * .35, h * .6, z + c[2] * .7 + L[2] * .35], [x - c[0] * .7 + L[0] * .35, h * .6, z - c[2] * .7 + L[2] * .35], [x + L[0], h, z + L[2]]], v = .85 + R() * .3, C = [.5 * v, .5 * v, .95 * v, .95 * v, 1.3 * v]; for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) G.v(P[k], n, [0, 0], [C[k], C[k], C[k]], 1, P[k][1] * 8); }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .75 }); mat.onBeforeCompile = (s) => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aT;uniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 wo=instanceMatrix[3].xyz;float g=sin(uT*1.7+wo.x*.35+wo.z*.22)+.5*sin(uT*3.1+wo.x*1.1);transformed.x+=aT.y*aT.y*.012*g;transformed.z+=aT.y*aT.y*.008*g;'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);'); }; mat.customProgramCacheKey = () => 'herbe';
  const RG = hi ? 32 : 17, step = hi ? .4 : .55, cap = hi ? 16000 : 3600, m = new T.InstancedMesh(G.build(), mat, cap); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; scene.add(m);
  const fl = flower.map((col) => { const f = new Geo(), pc = new T.Color(col).toArray(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + .5, r = .026; for (const [p, c] of [[[0, .2, 0], [.75, .5, .05]], [[cos(a) * r, .206, sin(a) * r], pc], [[cos(b) * r, .206, sin(b) * r], pc]]) f.v(p, [0, 1, 0], [0, 0], c, 1, 1); } for (const p of [[-.003, 0, 0], [.003, 0, 0], [0, .2, 0]]) f.v(p, [0, 1, 0], [0, 0], [.1, .2, .04], 1, p[1] * 5); const q = new T.InstancedMesh(f.build(), mat, 900); q.count = 0; q.frustumCulled = false; q.receiveShadow = true; q.instanceColor = new T.InstancedBufferAttribute(new Float32Array(2700).fill(1), 3); scene.add(q); return q; });
  const M = new T.Matrix4(), Q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), V = new T.Vector3(), Z = new T.Vector3(), h2 = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5; return s - floor(s); }, cs = colors.map((c) => new T.Color(c).toArray()); let gx = 1e9, gz = 1e9;
  // le tapis d'herbe suit le coureur ; il est recalculé par tranches, en coulisse, pour ne jamais bloquer une image
  const BM = new Float32Array(cap * 16), BC = new Float32Array(cap * 3), BF = fl.map(() => new Float32Array(900 * 16)), rows = Math.ceil(2 * RG / step); let job = null;
  const work = (k) => { const J = job, { x: px, z: pz, a0, b0, nf } = J; for (const end = min(rows, J.j + k); J.j < end; J.j++) for (let i = 0; i < rows; i++) { const a = a0 + i, b = b0 + J.j, x = (a + h2(a, b)) * step, z = (b + h2(b, a + 9)) * step, d = hypot(x - px, z - pz); if (d > RG || J.n >= cap || (d > RG * .5 && h2(a + 7, b + 1) > mix(1, .35, (d / RG - .5) * 2)) || !ok(x, z)) continue; const e = mix(.65, 1.25, h2(a + 3, b)) * clamp((RG - d) / 5, .15, 1); M.compose(V.set(x, height(x, z), z), Q.setFromAxisAngle(Y, a * 1.7 + b), Z.set(1 + d / RG, e, 1 + d / RG));
      if (fl.length && h2(a, b + 5) < .022) { const f = (abs(a) + abs(b)) % fl.length; if (nf[f] < 900) M.toArray(BF[f], nf[f]++ * 16); } M.toArray(BM, J.n * 16); const u = h2(a * .31 | 0, b * .31 | 0) * .6 + h2(b, a) * .4, A = cs[0], B = cs[1]; for (let q = 0; q < 3; q++) BC[J.n * 3 + q] = mix(A[q], B[q], u); J.n++; }
    if (J.j < rows) return; const put = (at, src, len) => { at.array.set(src.subarray(0, len)); at.clearUpdateRanges(); at.addUpdateRange(0, len); at.needsUpdate = true; }; put(m.instanceMatrix, BM, J.n * 16); put(m.instanceColor, BC, J.n * 3); m.count = J.n; fl.forEach((f, q) => { put(f.instanceMatrix, BF[q], nf[q] * 16); f.count = nf[q]; }); job = null; };
  return (p) => { const D = hypot(p.x - gx, p.z - gz); if (D > 3 && (!job || D > RG)) { gx = p.x; gz = p.z; job = { x: gx, z: gz, a0: floor((gx - RG) / step), b0: floor((gz - RG) / step), j: 0, n: 0, nf: fl.map(() => 0) }; if (D > RG) return work(rows); } if (job) work(hi ? 12 : 5); };
}

/* ---------- Ciel : dégradé, soleil et nuages en volume, calculés dans le ciel lui-même ---------- */
export function skyDome(a, b, sun, dir, hi, cover = .5) {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color(a) }, b: { value: new T.Color(b) }, s: { value: dir }, c: { value: new T.Color(sun) }, uT: wind, k: { value: cover } },
    vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 a,b,s,c;uniform float uT,k;varying vec3 v;${NOISE}
      float fb(vec2 p){float t=0.,w=.5;for(int i=0;i<${hi ? 6 : 4};i++){t+=w*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;w*=.5;}return t;}
      void main(){vec3 n=normalize(v);float h=pow(clamp(n.y,0.,1.),.5);vec3 q=mix(b,a,h);float g=max(dot(n,s),0.);q=mix(q,q*.6+c*.45,pow(g,5.)*.4);q+=c*(smoothstep(.99935,.9997,g)*6.+pow(g,300.)*.6+pow(g,32.)*.14);
      if(n.y>.015){vec2 p=n.xz/(n.y+.16)*1.35+uT*.004;float d=fb(p),e=fb(p+s.xz*.16),m=smoothstep(k,k+.24,d)*smoothstep(.015,.2,n.y);float li=clamp(.62+(d-e)*2.6,0.,1.);vec3 cl=mix(mix(a,vec3(.62,.66,.74),.65),vec3(1.)*1.08+c*.08,li);cl+=c*pow(g,10.)*(1.-smoothstep(k+.05,k+.3,d))*.6;q=mix(q,cl,m*.93);
      float ci=fb(vec2(p.x*.5+3.,p.y*2.1))*fb(p*.7+9.);q=mix(q,vec3(1.),smoothstep(.26,.55,ci)*.35*smoothstep(.1,.5,n.y));}
      gl_FragColor=vec4(q,1.);\n#include <colorspace_fragment>\n}` });
  const o = new T.Mesh(new T.SphereGeometry(3000, 48, 24), m); o.renderOrder = -1; o.frustumCulled = false; return o;
}
/** Reflets : le ciel sert de miroir à l'eau, aux vitres et aux chaussures. */
export function skyLight(gl, a, b, ground, sun, dir) {
  const S = new T.Scene(), d = skyDome(a, b, sun, dir, false, .5), f = new T.Mesh(new T.CircleGeometry(2900, 24).rotateX(-PI / 2).translate(0, -60, 0), new T.MeshBasicMaterial({ color: ground })); d.scale.setScalar(.01); f.scale.setScalar(.01); S.add(d, f); const P = new T.PMREMGenerator(gl), tm = gl.toneMapping; gl.toneMapping = T.NoToneMapping; const rt = P.fromScene(S, 0, .1, 100); gl.toneMapping = tm; P.dispose(); d.geometry.dispose(); d.material.dispose(); f.geometry.dispose(); f.material.dispose(); return rt;
}
/** Vieillit une façade peinte : grain, coulures, ombre au sol. */
export function weather(x, w, h, seed = 1, k = 1) { const R = rng(seed); for (let i = 0; i < 500; i++) { x.fillStyle = R() > .5 ? `rgba(255,255,255,${.035 * k})` : `rgba(40,30,20,${.04 * k})`; const s = 2 + R() * w * .07; x.fillRect(R() * w, R() * h, s, s * (.3 + R())); } for (let i = 0; i < 16; i++) { const px = R() * w, l = h * (.1 + R() * .5), g = x.createLinearGradient(0, 0, 0, l); g.addColorStop(0, `rgba(50,42,34,${.09 * k})`); g.addColorStop(1, 'rgba(50,42,34,0)'); x.fillStyle = g; x.fillRect(px, 0, 1 + R() * w * .02, l); } }

/** Eau : vaguelettes, couleur profonde et reflets du ciel. */
export function waterMat() {
  const m = new T.MeshStandardMaterial({ color: '#1d4f4c', roughness: .07, metalness: 0, transparent: true, opacity: .94, envMapIntensity: 1.7 });
  m.onBeforeCompile = (s) => { s.uniforms.uT = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;uniform float uT;${NOISE}\nfloat wh(vec2 p){float t=uT;float h=0.,a=1.;vec2 q=p*vec2(.45,.8);for(int i=0;i<4;i++){h+=a*ns(q+t*vec2(.3,.22)*(1.+float(i)*.4));q=mat2(1.5,1.1,-1.1,1.5)*q+3.7;a*=.5;}return h;}`)
      .replace('#include <normal_fragment_maps>', 'float wd=length(vViewPosition),fa=mix(.13,.018,smoothstep(3.,140.,wd));vec2 w=vW.xz;float e=.18+wd*.006,w0=wh(w);vec3 wn=vec3(-(wh(w+vec2(e,0.))-w0),0.,-(wh(w+vec2(0.,e))-w0))/e*fa;normal=normalize(normal+(viewMatrix*vec4(wn,0.)).xyz);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.8+.5*ns(vW.xz*.03);'); };
  m.customProgramCacheKey = () => 'eau'; return m;
}
/** Massif de feuilles bosselé, pour les petits buissons. */
export function leafMass(r, sq, seed) { const g = new T.IcosahedronGeometry(r, 3), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + .13 * sin(x * 31 + seed) * sin(y * 27) * sin(z * 33) + .07 * sin(x * 63 + y * 51 + z * 57); a.setXYZ(i, x * k, y * k * sq + r * sq * .85, z * k); const l = hypot(x, y / sq, z), e = (k - 1) * 2; g.attributes.normal.setXYZ(i, x / l + e, y / sq / l, z / l - e); } g.userData.smooth = true; return g; }
