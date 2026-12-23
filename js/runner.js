import * as T from '../vendor/three.module.js';

export const DEFAULT_LOOK = { skin: '#e0ac86', hair: '#6b3f22', hairStyle: 'court', head: 'aucun', headColor: '#1c2626', top: '#0f7a5f', top2: '#d8f34e', pattern: 'chevron', bottom: 'short', bottomColor: '#1c2626', shoes: '#f2572b', socks: '#ffffff' };

const { sin, cos, PI, min, max, abs, sqrt, acos, atan2, hypot } = Math, TAU = PI * 2;
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ---------- Modèle sculpté (tools/runner/build.mjs) ---------- */
let BODY = null, loading = null;
export const loadRunner = () => loading ??= fetch('data/runner.gz').then(async (r) => {
  if (!r.ok) throw new Error('runner ' + r.status); let b = await r.arrayBuffer(); const z = new Uint8Array(b); if (z[0] === 0x1f && z[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const L = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), o = 4 + L, at = (C, off, n) => new C(b.slice(o + off, o + off + n * C.BYTES_PER_ELEMENT)), parts = {};
  for (const p of h.parts) { const pos = at(Int16Array, p.p, p.n * 3), d = p.delta, ix = at(p.n > 65535 ? Uint32Array : Uint16Array, p.i, p.t); if (d) { for (let k = 0; k < 3; k++) { let v = 0; for (let i = k * p.n; i < (k + 1) * p.n; i++) pos[i] = v += pos[i]; } let v = 0; for (let i = 0; i < p.t; i++) ix[i] = v += ix[i]; }
    (parts[p.name] ??= [])[p.lod] = { mat: p.mat, n: p.n, soa: d, p: pos, no: at(Int8Array, p.no, p.n * 4), sh: at(Uint8Array, p.sh, p.n * 4), bi: at(Uint8Array, p.bi, p.n * 4), bw: at(Uint8Array, p.bw, p.n * 4), i: ix }; }
  BODY = { j: h.joints, names: h.bones, parts };
}).catch((e) => { loading = null; throw e; });

/* ---------- Peinture : maillot, visage, yeux ---------- */
const shadeOf = (hex, k) => { const c = new T.Color(hex); c.r *= k; c.g *= k; c.b *= k; return '#' + c.getHexString(); }, blend = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();
/** Une seule image par coureur : maillot devant et dos en haut, visage et œil en bas, case blanche dans l'angle. */
function atlas(L, n) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
  const half = n / 2, m = half / .8; // pixels par mètre
  for (const back of [0, 1]) {
    g.save(); g.beginPath(); g.rect(back * half, 0, half, half); g.clip(); g.translate(back * half + half / 2, 0); g.scale(m, m); g.translate(0, 1.7); g.scale(1, -1); // repère du corps, en mètres
    g.fillStyle = L.top; g.fillRect(-.4, .9, .8, .8); g.fillStyle = g.strokeStyle = L.top2; const a = L.pattern;
    if (a === 'chevron') { g.lineWidth = .019; g.lineJoin = 'miter'; for (let i = 0; i < 3; i++) { g.globalAlpha = 1 - i * .3; g.beginPath(); g.moveTo(-.3, 1.52 - i * .042); g.lineTo(0, 1.34 - i * .042); g.lineTo(.3, 1.52 - i * .042); g.stroke(); } g.globalAlpha = 1; }
    else if (a === 'rayures') for (let y = .95; y < 1.5; y += .06) g.fillRect(-.4, y, .8, .02);
    else if (a === 'bande') g.fillRect(-.21, 1.2, .42, .085);
    else if (a === 'moitie') { g.beginPath(); g.moveTo(-.4, .9); g.lineTo(.4, .9); g.lineTo(.4, 1.26); g.lineTo(-.4, 1.16); g.fill(); }
    // panneaux latéraux en maille, coutures, liseré du bas
    for (const s of [-1, 1]) { g.globalAlpha = .13; g.fillStyle = '#000'; g.beginPath(); g.moveTo(s * .125, .9); g.quadraticCurveTo(s * .1, 1.15, s * .155, 1.33); g.lineTo(s * .4, 1.42); g.lineTo(s * .4, .9); g.fill(); g.globalAlpha = .3; g.strokeStyle = '#000'; g.lineWidth = .0016; g.beginPath(); g.moveTo(s * .06, 1.5); g.quadraticCurveTo(s * .12, 1.42, s * .155, 1.33); g.stroke(); }
    g.globalAlpha = .25; g.setLineDash([.004, .003]); g.beginPath(); g.moveTo(-.3, .945); g.lineTo(.3, .945); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.scale(back ? -1 : 1, -1); g.fillStyle = new T.Color(L.top).getHSL({}).l > .62 ? '#16211f' : '#fff'; g.textAlign = 'center';
    if (n > 600) { g.font = `800 ${back ? .036 : .017}px Rubik, sans-serif`; g.globalAlpha = .92; g.fillText('FOULÉE', back ? 0 : .052, back ? -1.45 : -1.42); g.globalAlpha = 1; }
    g.restore();
  }
  // Visage, repère centré sur la tête
  const F = n * .375, f = F / .25, skin = L.skin, lip = blend(blend(skin, '#a8323a', .42), '#000000', .1), rnd = (i) => { const s = sin(i * 12.98) * 43758.5; return s - Math.floor(s); };
  g.save(); g.beginPath(); g.rect(0, half, F, F); g.clip(); g.fillStyle = skin; g.fillRect(0, half, F, F); g.translate(F / 2, half + F / 2); g.scale(f, -f);
  const soft = (x, y, r, col, a, sy = 1) => { g.save(); g.translate(x, y); g.scale(1, sy); const q = g.createRadialGradient(0, 0, 0, 0, 0, r), k = new T.Color(col).getHexString(), w = (v) => '#' + k + Math.round(v * 255).toString(16).padStart(2, '0'); q.addColorStop(0, w(a)); q.addColorStop(.55, w(a * .55)); q.addColorStop(1, w(0)); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); };
  for (const s of [-1, 1]) { soft(s * .044, -.022, .024, '#c0392b', .13); soft(s * .0315, .017, .017, '#4a2418', .2, .6); soft(s * .031, -.006, .016, '#5a2c33', .13, .5); soft(s * .0068, -.032, .006, '#3a1410', .55, .6); }
  soft(0, -.024, .017, '#c0392b', .17); soft(0, -.073, .018, '#3a1c10', .12, .4); soft(0, -.04, .008, '#3a1c10', .1);
  g.fillStyle = lip; g.globalAlpha = .85; g.beginPath(); g.moveTo(-.0235, -.052); g.quadraticCurveTo(-.012, -.046, -.004, -.0438); g.quadraticCurveTo(0, -.0458, .004, -.0438); g.quadraticCurveTo(.012, -.046, .0235, -.052); g.quadraticCurveTo(.011, -.0665, 0, -.0668); g.quadraticCurveTo(-.011, -.0665, -.0235, -.052); g.fill();
  g.globalAlpha = .7; g.strokeStyle = blend(lip, '#200808', .7); g.lineWidth = .0012; g.beginPath(); g.moveTo(-.0235, -.0518); g.quadraticCurveTo(0, -.0555, .0235, -.0518); g.stroke(); g.globalAlpha = 1;
  const br = blend(L.hair, '#1a100a', .35); g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.strokeStyle = br; g.globalAlpha = .62; for (let i = 0; i < 70; i++) { const u = i / 69, x = mix(.0125, .0505, u), y = .0285 + sin(u * 2.3) * .0075 + (rnd(i) - .5) * .0055 * (1 - u * .75); g.lineWidth = .0009; g.beginPath(); g.moveTo(s * x, y - .0014); g.lineTo(s * (x + .0045), y + .0022 * (1 - u * 1.3)); g.stroke(); }
    g.globalAlpha = .9; g.strokeStyle = '#1d120e'; g.lineWidth = .0019; g.beginPath(); g.moveTo(s * .0185, .0055); g.quadraticCurveTo(s * .0305, .0185, s * .0462, .0085); g.stroke(); g.globalAlpha = .3; g.lineWidth = .0011; g.beginPath(); g.moveTo(s * .0195, .0035); g.quadraticCurveTo(s * .032, -.0035, s * .045, .006); g.stroke();
    g.globalAlpha = .28; g.beginPath(); g.moveTo(s * .018, .013); g.quadraticCurveTo(s * .031, .0235, s * .047, .013); g.stroke(); g.globalAlpha = 1;
  }
  g.restore();
  // Œil
  const E = n / 8, ex = F + E / 2, ey = half + E / 2, disc = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(ex, ey, r * E, 0, 7); g.fill(); }; g.fillStyle = '#f1ece6'; g.fillRect(F, half, E, E); disc(.245, '#2a1a12'); const ir = g.createRadialGradient(ex, ey, 0, ex, ey, E * .23), ic = new T.Color(L.skin).getHSL({}).l > .6 && new T.Color(L.hair).getHSL({}).l > .3 ? ['#9cc3cf', '#4d7f92'] : ['#9a6a3c', '#4c2c18']; ir.addColorStop(.3, ic[0]); ir.addColorStop(1, ic[1]); disc(.23, ir); disc(.105, '#0b0807'); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + E * .07, ey - E * .09, E * .035, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = n > 600 ? 8 : 2; return t;
}

/* ---------- Matière unique : peau, tissu, cheveux, caoutchouc selon l'attribut aK (rugosité, nature) ---------- */
function material(map, fine) {
  const m = new T.MeshStandardMaterial({ map, vertexColors: true, roughness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aK;varying vec2 vK;varying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK;vB=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vK;varying vec3 vB;float rh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float rn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rh(i),rh(i+vec2(1,0)),f.x),mix(rh(i+vec2(0,1)),rh(i+1.),f.x),f.y);}')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vK.x;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fd=1.-smoothstep(3.,9.,length(vViewPosition)),dt=0.;
        if(vK.y>1.5&&vK.y<2.5){vec3 h=vB-vec3(0.,1.68,-.01);float a=atan(h.x,h.z+.02);dt=rn(vec2(a*46.,h.y*16.+h.z*9.))*.65+rn(vec2(a*120.,h.y*30.))*.35-.5;diffuseColor.rgb*=1.+dt*.75;}
        ${fine ? `else if(vK.y>.5&&vK.y<1.5){vec2 w=vec2(vB.x+vB.z,vB.y)*560.;dt=(sin(w.x)*sin(w.y))*.5*fd*(1.-smoothstep(.7,1.7,length(vViewPosition)));diffuseColor.rgb*=1.+dt*.14+(rn(vB.xy*38.)-.5)*.05;}
        else if(vK.y>2.5&&vK.y<3.5){dt=sin(atan(vB.x,vB.z)*90.+vB.x*900.)*.5*fd;diffuseColor.rgb*=1.+dt*.16;}
        else if(vK.y<.5){dt=(rn(vB.xy*170.)-.5)*.3+(rn(vB.xy*21.+vB.z*13.)-.5)*.7;diffuseColor.rgb*=1.+dt*vec3(.07,.12,.13)*fd;}` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(vK.y<.5){float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);totalEmissiveRadiance+=diffuseColor.rgb*vec3(.4,.24,.18)*fr*.4;} // la peau laisse passer un peu de lumière
        else if(vK.y<1.5&&vK.y>.5){float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);totalEmissiveRadiance+=diffuseColor.rgb*fr*.16;}`);
  }; m.customProgramCacheKey = () => 'coureur' + (fine ? 1 : 0); return m;
}
const NATURE = { skin: [.58, 0], face: [.52, 0], eye: [.08, 5], top: [.82, 1], top2: [.8, 1], bottom: [.78, 1], socks: [.95, 3], sole: [.7, 4], shoes: [.62, 1], lace: [.8, 4], dark: [.28, 4], hair: [.5, 2], stubble: [.8, 2], headColor: [.85, 1] };

export class Runner {
  root = new T.Group(); phase = Math.random() * 6; #blend = 0; #turn = 0;
  constructor(look = DEFAULT_LOOK, lite = false, eco = false) { this.lite = lite; this.eco = eco; /* eco : détail fin seulement sur la tenue et les cheveux, pour la tablette */ this.setLook(look); }

  setLook(look) {
    const L = this.look = { ...DEFAULT_LOOK, ...look }; this.dispose(); this.#bones(); if (!BODY) return;
    const H = L.head, hat = H === 'casquette' || H === 'bonnet', tied = L.hairStyle === 'long' || L.hairStyle === 'chignon', use = ['corps', 'tete', 'mains', 'yeux', 'maillot', 'col', 'chaussette', 'semelle', 'chaussure', 'lacets', 'montre'];
    use.push(...(L.bottom === 'collant' ? ['collant'] : L.bottom === 'jupe' ? ['dessous', 'jupe'] : ['short']));
    use.push(L.hairStyle === 'rase' ? 'h_rase' : L.hairStyle === 'afro' ? 'h_afro' : tied || (hat && L.hairStyle === 'court') ? 'h_tire' : 'h_court'); if (L.hairStyle === 'long') use.push('h_queue', 'h_elastique'); if (L.hairStyle === 'chignon' && !hat) use.push('h_chignon');
    if (H === 'casquette' || H === 'visiere') use.push(H, 'visiere_bord'); else if (H === 'bandeau') use.push('bandeau'); else if (H === 'bonnet') use.push('bonnet', 'pompon');
    const cover = 1 | (L.bottom === 'collant' ? 4 : L.bottom === 'jupe' ? 8 : 2) | 16 | 32, col = { skin: L.skin, face: L.skin, eye: '#ffffff', top: '#ffffff', top2: L.top2, bottom: L.bottomColor, socks: L.socks, sole: '#f2f1ea', shoes: L.shoes, lace: '#ffffff', dark: '#191c1e', hair: L.hair, stubble: blend(L.skin, L.hair, .62), headColor: L.headColor };
    const pos = [], nor = [], colr = [], uv = [], k = [], bi = [], bw = [], ix = [], HC = BODY.j.HC, lin = {}; for (const n in col) lin[n] = new T.Color(col[n]).toArray(); const acc = new T.Color(L.top2).toArray(), white = [.97, .97], HY = HC[1];
    for (const name of use) {
      const g = BODY.parts[name]?.[this.lite || (this.eco && /^(corps|tete|mains|yeux|dessous|montre)$/.test(name)) ? 1 : 0]; if (!g) continue; const n = g.n, map = new Map(), S = 1 / 16000, X = (i) => (g.soa ? g.p[i] : g.p[i * 3]) * S, Y = (i) => (g.soa ? g.p[n + i] : g.p[i * 3 + 1]) * S, Z = (i) => (g.soa ? g.p[2 * n + i] : g.p[i * 3 + 2]) * S, nat = NATURE[g.mat];
      const vert = (i, side) => { const key = i * 3 + side; let v = map.get(key); if (v !== undefined) return v; v = pos.length / 3; map.set(key, v); const x = X(i), y = Y(i), z = Z(i), sh = g.mat === 'face' || g.mat === 'skin' ? mix(1, g.sh[i * 4] / 255, .6) : g.sh[i * 4] / 255; pos.push(x, y, z); nor.push(g.no[i * 4] / 127, g.no[i * 4 + 1] / 127, g.no[i * 4 + 2] / 127); let c = lin[g.mat], u = white, r = nat[0];
        if (g.mat === 'top') u = [(side ? .5 : 0) + (x + .4) / .8 * .5, (1.7 - y) / .8 * .5];
        else if (g.mat === 'face') { if (side) { u = [(x + .125) / .25 * .375, .5 + clamp((HY + .125 - y) / .25, .004, .994) * .375]; c = [1, 1, 1]; if (y < HY - .04 && y > HY - .07 && abs(x) < .024) r = .36; } }
        else if (g.mat === 'eye') { u = [.375 + ((x - Math.sign(x) * .0315) / .0282 + .5) * .125, .5 + (.5 - (y - HY - .0075) / .0282) * .125]; }
        else if (g.mat === 'bottom' && L.bottom === 'short' && y < .73) { const q = ss(.728, .716, y); c = c.map((v, j) => mix(v, acc[j], q)); } else if (g.mat === 'shoes') { const q = (z + .02) * .9 + (y - .05); if (y < .1 && z > -.05 && z < .09 && ((q * 26 % 1) + 1) % 1 < .34 && abs(g.no[i * 4]) > 60) c = [.94, .94, .92]; else if (z < -.082) c = acc; }
        else if (g.mat === 'sole' && y < .012) c = [.05, .05, .055];
        colr.push(c[0] * sh, c[1] * sh, c[2] * sh); uv.push(...u); k.push(r, nat[1]); for (let j = 0; j < 4; j++) { bi.push(g.bi[i * 4 + j]); bw.push(g.bw[i * 4 + j] / 255); } return v; };
      const drop = hat && g.mat === 'hair', skin = g.mat === 'skin', T3 = g.i;
      for (let t = 0; t < T3.length; t += 3) { const a = T3[t], b = T3[t + 1], c = T3[t + 2]; if (skin && g.sh[a * 4 + 1] & g.sh[b * 4 + 1] & g.sh[c * 4 + 1] & cover) continue; if (drop && min(Y(a), Y(b), Y(c)) > HY + .05) continue;
        const z = Z(a) + Z(b) + Z(c), side = g.mat === 'top' ? (z < -.02 ? 1 : 0) : g.mat === 'face' ? (z > 3 * HC[2] + .03 ? 1 : 0) : 0; ix.push(vert(a, side), vert(b, side), vert(c, side)); }
    }
    const q = new T.BufferGeometry(), F = (n, a, s) => q.setAttribute(n, new T.Float32BufferAttribute(a, s)); F('position', pos, 3); F('normal', nor, 3); F('color', colr, 3); F('uv', uv, 2); F('aK', k, 2); q.setAttribute('skinIndex', new T.Uint8BufferAttribute(bi, 4)); F('skinWeight', bw, 4); q.setIndex(ix);
    const m = this.mesh = new T.SkinnedMesh(q, material(atlas(L, this.lite ? 512 : 2048), !this.lite)); m.castShadow = m.receiveShadow = true; m.frustumCulled = this.lite; m.boundingSphere = new T.Sphere(new T.Vector3(0, .95, 0), 1.25); this.root.add(m); m.bind(this.skeleton, new T.Matrix4()); this.animate(0, 0);
  }

  #bones() {
    const J = BODY?.j ?? { SH: [.172, 1.425, -.012], HI: [.088, .92, 0], KN: [.098, .505, .012], AN: [.102, .092, -.022], TO: [.108, .03, .1], HC: [0, 1.652, .018], TAIL: [0, 1.702, -.097], A: .73 }, B = {}, list = [];
    const bone = (n, parent, w, o = [0, 0, 0]) => { const b = B[n] = new T.Bone(); b.w = w; b.position.set(w[0] - o[0], w[1] - o[1], w[2] - o[2]); (parent ?? this.root).add(b); list.push(b); return b; }, ch = (n, p, w) => bone(n, B[p], w, B[p].w);
    bone('hips', null, [0, .95, 0]); ch('spine', 'hips', [0, 1.04, 0]); ch('chest', 'spine', [0, 1.2, -.005]); ch('neck', 'chest', [0, 1.49, -.01]); ch('head', 'neck', [0, 1.565, .008]); ch('tail', 'head', J.TAIL);
    for (const [s, e] of [[-1, 'L'], [1, 'R']]) { ch('sh' + e, 'chest', [s * J.SH[0], J.SH[1], J.SH[2]]).rotation.z = s * J.A; for (const [n, p, y, z] of [['el', 'sh', -.282, 0], ['ha', 'el', -.25, .012]]) { const b = B[n + e] = new T.Bone(); b.position.set(0, y, z); B[p + e].add(b); list.push(b); } ch('hip' + e, 'hips', [s * J.HI[0], J.HI[1], J.HI[2]]); ch('kn' + e, 'hip' + e, [s * J.KN[0], J.KN[1], J.KN[2]]); ch('an' + e, 'kn' + e, [s * J.AN[0], J.AN[1], J.AN[2]]); ch('to' + e, 'an' + e, [s * J.TO[0], J.TO[1], J.TO[2]]); }
    this.root.updateMatrixWorld(true); const inv = new T.Matrix4().copy(this.root.matrixWorld).invert(); this.skeleton = new T.Skeleton(list, list.map((b) => new T.Matrix4().multiplyMatrices(inv, b.matrixWorld).invert())); this.b = B; this.body = B.hips;
  }

  /** speed en km/h ; avance l'animation de dt secondes. Le pied posé recule exactement à la vitesse du sol. */
  animate(dt, speed) {
    const B = this.b, moving = speed > .3; this.#blend += ((moving ? 1 : 0) - this.#blend) * min(1, dt * 5);
    const k = this.#blend, R = ss(6.2, 8.2, speed), v = min(19, max(2, speed)), ms = v / 3.6, spm = mix(66 + v * 9.5, 150 + v * 2.3, R), T2 = 120 / spm, duty = mix(.62, clamp(.42 - v * .008, .26, .4), R), scale = this.root.scale.y || 1, run = min(ms * duty * T2 / scale, mix(.78, .92, R));
    this.phase += dt * (moving ? spm / 60 * PI : 0); this.idle = (this.idle ?? Math.random() * 9) + dt; const ph = this.phase / TAU, id = this.idle;
    const bob = cos(2 * TAU * (ph - duty / 2)), hy = mix(.914 + sin(id * 1.6) * .001, mix(.893 + .013 * bob, .884 - .034 * bob - .001 * v, R), k), lean = mix(.03, .1 + v * .004, R) * k;
    const off = mix(.62, .95, R), hit = mix(-.3, -.1, R);
    for (const [s, e] of [[-1, 'L'], [1, 'R']]) {
      const u = (((ph + (s > 0 ? .5 : 0)) % 1) + 1) % 1, ctr = .1 + mix(0, .035, R); let z, y, f, toe = 0;
      const plant = (q) => { const F = q < .16 ? hit * (1 - q / .16) : off * ss(.48, 1, q) ** 1.25, b = ctr + run * (.5 - q), up = F > 0, oz = up ? .122 : -.07, c = cos(F), n = sin(F); return [(up ? b : b - .192) - (-.092 * n + oz * c), .092 * c + oz * n, F]; };
      if (u < duty) { [z, y, f] = plant(u / duty); toe = -max(0, f) * .8; }
      else { const q = (u - duty) / (1 - duty), a = plant(1), b = plant(0), w = mix(q, ss(0, 1, q), .8), lift = mix(.055, .16 + v * .013, R); z = mix(a[0], b[0], w) - sin(q * PI) * mix(0, .05, R) * (1 - q); y = mix(a[1], b[1], ss(0, 1, q)) + lift * sin(PI * q ** mix(.7, .8, R)) ** 1.3; f = mix(a[2] + sin(min(1, q * 2.2) * PI) * .35 * R, b[2], ss(.12, .92, q)); toe = -max(0, a[2] * .8) * max(0, 1 - q * 4); }
      z = mix(s * .012, z, k); y = mix(.092, y, k); f *= k;
      // cinématique inverse : hanche → cheville
      const hz = 0, dz = z + .022 - hz, dy = y - hy, l1 = .4153, l2 = .4145, d = min(hypot(dz, dy), l1 + l2 - .0015), an = atan2(dz, -dy), th = an + acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), kn = PI - acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
      const hp = B['hip' + e]; hp.rotation.x = -th + .029; hp.rotation.z = -s * .035 * k * R; B['kn' + e].rotation.x = kn - .111; B['an' + e].rotation.x = f - (kn - th) + .082; B['to' + e].rotation.x = toe * k;
      // bras opposé à la jambe
      const c = cos(TAU * (u - .04)), sh = B['sh' + e], el = B['el' + e]; sh.rotation.set((c * mix(.36, .5 + v * .012, R) + .16 * R) * k + .03, -s * (.12 + .5 * R * k - c * .14 * R * k), s * mix(.17, .15 + .1 * R, k)); el.rotation.x = -mix(.2, mix(.34 - c * .14, 1.62 + c * .24, R), k); el.rotation.z = 0; B['ha' + e].rotation.set(-.08 * k * R, 0, -s * .08);
    }
    const p = this.phase, tw = cos(p - .2) * k, side = sin(p + 1.1) * k, br = sin(id * 1.6) * (1 - k);
    B.hips.position.y = hy + .03; B.hips.position.x = side * mix(.018, .008, R) + sin(id * .37) * .006 * (1 - k); B.hips.rotation.set(lean * .35, -tw * mix(.09, .13, R), side * .035);
    for (const e of 'LR') B['hip' + e].rotation.x -= lean * .35;
    B.spine.rotation.set(lean * .4, tw * .1, -side * .03); B.chest.rotation.set(lean * .3 + br * .008, tw * mix(.14, .24, R), -side * .02); B.neck.rotation.set(-lean * .3, -tw * .05, 0);
    B.head.rotation.set(-lean * .62 + bob * .012 * k + br * .004, -tw * .07 + sin(id * .5) * .1 * (1 - k), side * .012);
    const bounce = sin(2 * p + .6) * k; B.tail.rotation.set(-.05 + .42 * R * k + bounce * .2 * mix(.4, 1, R), 0, sin(p + .5) * mix(.12, .42, R) * k);
  }
  dispose() {
    this.root.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); this.skeleton?.dispose(); this.root.clear();
  }
}
