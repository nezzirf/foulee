import * as T from '../vendor/three.module.js';

export const DEFAULT_LOOK = { skin: '#e0ac86', hair: '#6b3f22', hairStyle: 'court', head: 'aucun', headColor: '#1c2626', top: '#0f7a5f', top2: '#d8f34e', pattern: 'chevron', bottom: 'short', bottomColor: '#1c2626', shoes: '#f2572b', socks: '#ffffff' };

let LITE = false; // coureurs virtuels : moins de triangles
/** Tube galbé le long de -Y : profil [[y, rayon], ...] */
function tube(profile, mat, sx = 1, sz = 1) {
  const pts = new T.SplineCurve(profile.map(([y, r]) => new T.Vector2(r, y))).getPoints(LITE ? 8 : 22).map((p) => new T.Vector2(Math.max(0.0005, p.x), p.y));
  if (pts[0].y > pts.at(-1).y) pts.reverse();
  const m = new T.Mesh(new T.LatheGeometry(pts, LITE ? 9 : 20), mat);
  m.scale.set(sx, 1, sz); m.castShadow = true; return m;
}
function ball(r, mat, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(new T.SphereGeometry(r, LITE ? 9 : 20, LITE ? 7 : 14), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m;
}
function group(parent, x, y, z) { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; }

function shirtTexture(a, b, pattern) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, 512, 256); g.fillStyle = b; g.strokeStyle = b;
  // Le lathe commence en +Z : devant = u 0 / 1, dos = u 0,5.
  if (pattern === 'chevron') {
    g.lineWidth = 15;
    for (const cx of [0, 256, 512]) for (let i = 0; i < 3; i++) { g.globalAlpha = 1 - i * 0.3; g.beginPath(); g.moveTo(cx - 95, 62 + i * 30); g.lineTo(cx, 112 + i * 30); g.lineTo(cx + 95, 62 + i * 30); g.stroke(); }
  } else if (pattern === 'rayures') { for (let y = 40; y < 256; y += 38) g.fillRect(0, y, 512, 13); }
  else if (pattern === 'bande') g.fillRect(0, 98, 512, 46);
  else if (pattern === 'moitie') g.fillRect(0, 128, 512, 128);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Runner {
  root = new T.Group(); phase = Math.random() * 6; #blend = 0;
  constructor(look = DEFAULT_LOOK, lite = false) { LITE = lite; this.setLook(look); LITE = false; if (lite) this.#bake(); }

  /** Une seule pièce par articulation : environ 4 fois moins d'appels de rendu. */
  #bake() {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), groups = [];
    this.root.traverse((o) => { if (o.isGroup) groups.push(o); });
    for (const g of groups) {
      const ms = g.children.filter((m) => m.isMesh && !m.material.map); if (!ms.length) continue;
      const pos = [], nor = [], col = [], idx = [], v = new T.Vector3(), nm = new T.Matrix3();
      for (const m of ms) {
        m.updateMatrix(); nm.getNormalMatrix(m.matrix); const a = m.geometry.attributes, base = pos.length / 3, c = m.material.color;
        for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrix); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
        for (const i of m.geometry.index.array) idx.push(base + i);
        g.remove(m); m.geometry.dispose(); m.material.dispose();
      }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); q.setIndex(idx);
      const m = new T.Mesh(q, mat); m.castShadow = true; g.add(m);
    }
  }

  setLook(look) {
    const L = this.look = { ...DEFAULT_LOOK, ...look };
    this.dispose();
    const mat = (color, roughness = 0.75) => new T.MeshStandardMaterial({ color, roughness });
    const skin = mat(L.skin, 0.62), hair = mat(L.hair, 0.9), top2 = mat(L.top2), bottom = mat(L.bottomColor), shoe = mat(L.shoes, 0.55), sole = mat('#f4f4ef', 0.6), sock = mat(L.socks), headM = mat(L.headColor), dark = mat('#22201e', 0.4), white = mat('#ffffff', 0.4);
    const top = new T.MeshStandardMaterial({ map: shirtTexture(L.top, L.top2, L.pattern), roughness: 0.78 }), topPlain = mat(L.top);
    const long = L.bottom === 'collant', skirt = L.bottom === 'jupe';

    const body = this.body = new T.Group(); this.root.add(body);
    const hips = this.hips = group(body, 0, 0.93, 0);
    hips.add(tube([[0.09, 0.112], [0.03, 0.137], [-0.05, 0.157], [-0.11, 0.12]], bottom, 1.04, 0.78));
    if (skirt) hips.add(tube([[0.08, 0.135], [-0.04, 0.17], [-0.2, 0.225]], bottom, 1, 0.86));

    const spine = this.spine = group(hips, 0, 0.06, 0);
    spine.add(tube([[-0.045, 0.15], [0.06, 0.134], [0.17, 0.142], [0.29, 0.166], [0.38, 0.168], [0.44, 0.135], [0.475, 0.07], [0.485, 0.052]], top, 1.08, 0.7));
    spine.add(tube([[0.44, 0.062], [0.5, 0.05], [0.58, 0.052]], skin));
    spine.add(tube([[0.468, 0.071], [0.487, 0.06]], top2, 1, 0.92));

    const head = this.head = group(spine, 0, 0.628, 0.02);
    head.scale.setScalar(1.1);
    const skull = ball(0.106, skin, 0, 0.012, 0, 0.9, 1.2, 1), sp = skull.geometry.attributes.position; // crâne affiné vers le menton
    for (let i = 0; i < sp.count; i++) { const k = Math.min(0, sp.getY(i)) / 0.106; sp.setX(i, sp.getX(i) * (1 + k * 0.3)); sp.setZ(i, sp.getZ(i) * (1 + k * 0.22) - k * 0.012); }
    skull.geometry.computeVertexNormals(); head.add(skull);
    head.add(ball(0.017, skin, 0, -0.004, 0.104, 0.8, 1.25, 1));
    for (const s of [-1, 1]) {
      head.add(ball(0.0145, white, s * 0.034, 0.02, 0.088, 1.15, 0.8, 0.6), ball(0.0085, dark, s * 0.034, 0.02, 0.0955, 1, 1, 0.5));
      const brow = ball(0.018, hair, s * 0.035, 0.044, 0.0925, 1.1, 0.24, 0.4); brow.rotation.z = -s * 0.08; brow.position.y = 0.05; head.add(brow);
      head.add(ball(0.021, skin, s * 0.093, 0.005, -0.004, 0.45, 1.2, 0.85));
    }
    const mouth = new T.Mesh(new T.TorusGeometry(0.024, 0.0032, 6, 14, Math.PI * 0.62), mat('#9c5144')); mouth.position.set(0, -0.036, 0.0885); mouth.rotation.set(0.2, 0, Math.PI * 1.19); head.add(mouth);

    if (L.hairStyle !== 'rase') {
      const cap = new T.Mesh(new T.SphereGeometry(0.113, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair);
      cap.scale.set(0.92, 1.1, 1.03); cap.position.set(0, 0.03, -0.008); cap.rotation.x = -0.36; cap.castShadow = true; head.add(cap);
      head.add(ball(0.1, hair, 0, 0.0, -0.03, 0.93, 1.0, 0.86));
      if (L.hairStyle === 'long') {
        this.tail = group(head, 0, 0.05, -0.1);
        this.tail.add(ball(0.03, hair, 0, 0, -0.01), tube([[0.01, 0.018], [-0.08, 0.036], [-0.18, 0.028], [-0.27, 0.004]], hair));
      } else if (L.hairStyle === 'chignon') head.add(ball(0.047, hair, 0, 0.1, -0.095));
      else if (L.hairStyle === 'afro') head.add(ball(0.15, hair, 0, 0.075, -0.032, 1.04, 0.95, 0.95));
    }
    if (L.head === 'casquette' || L.head === 'visiere') {
      if (L.head === 'casquette') { const c = new T.Mesh(new T.SphereGeometry(0.12, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), headM); c.scale.set(0.93, 1.08, 1.03); c.position.set(0, 0.037, -0.004); c.rotation.x = -0.12; c.castShadow = true; head.add(c); }
      else head.add(Object.assign(tube([[0.05, 0.111], [0.08, 0.107]], headM, 0.93, 1.03)));
      const peak = new T.Mesh(new T.CylinderGeometry(0.088, 0.088, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), headM);
      peak.scale.set(0.92, 1, 1.05); peak.position.set(0, 0.061, 0.075); peak.rotation.x = 0.16; peak.castShadow = true; head.add(peak);
    } else if (L.head === 'bandeau') { const b = tube([[0.045, 0.112], [0.062, 0.1135], [0.08, 0.109]], headM, 0.93, 1.05); b.rotation.x = -0.1; head.add(b); }
    else if (L.head === 'bonnet') { const c = new T.Mesh(new T.SphereGeometry(0.124, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), headM); c.scale.set(0.93, 1.16, 1.03); c.position.set(0, 0.032, -0.006); c.rotation.x = -0.15; head.add(c, ball(0.03, top2, 0, 0.18, -0.03)); }

    this.arms = []; this.legs = [];
    for (const s of [-1, 1]) {
      const sh = group(spine, s * 0.176, 0.383, 0);
      sh.add(ball(0.0535, topPlain, -s * 0.006, 0, 0), tube([[0.005, 0.0525], [-0.08, 0.055], [-0.155, 0.055]], topPlain), tube([[-0.146, 0.0565], [-0.16, 0.0565]], top2));
      sh.add(tube([[0, 0.043], [-0.14, 0.041], [-0.27, 0.033], [-0.285, 0.031]], skin));
      const el = group(sh, 0, -0.275, 0);
      el.add(ball(0.0335, skin), tube([[0.01, 0.032], [-0.07, 0.036], [-0.2, 0.024], [-0.235, 0.022]], skin));
      if (s === -1) el.add(tube([[-0.195, 0.028], [-0.222, 0.027]], dark), ball(0.017, dark, s * 0.024, -0.208, 0, 0.5, 1, 1));
      el.add(ball(0.036, skin, 0, -0.265, 0.004, 0.72, 1.15, 0.95), ball(0.013, skin, 0.004, -0.25, 0.034, 0.9, 1.7, 1));
      this.arms.push({ sh, el, s });

      const hip = group(hips, s * 0.082, -0.06, 0);
      hip.add(tube([[0.03, 0.078], [-0.1, 0.082], [-0.27, 0.063], [-0.4, 0.051], [-0.42, 0.049]], long ? bottom : skin));
      if (L.bottom === 'short') hip.add(tube([[0.05, 0.075], [-0.04, 0.093], [-0.2, 0.097]], bottom), tube([[-0.186, 0.0985], [-0.202, 0.099]], top2));
      const kn = group(hip, 0, -0.41, 0);
      const calf = tube([[0.015, 0.049], [-0.05, 0.047], [-0.13, 0.054], [-0.26, 0.038], [-0.385, 0.029]], long ? bottom : skin);
      calf.position.z = -0.006; kn.add(ball(0.0495, long ? bottom : skin), calf, tube([[-0.29, 0.0385], [-0.33, 0.0355], [-0.4, 0.034]], sock));
      const an = group(kn, 0, -0.4, 0);
      an.add(ball(0.043, shoe, 0, -0.018, -0.012, 0.92, 0.95, 1.05), ball(0.05, shoe, 0, -0.034, 0.075, 0.88, 0.62, 1.9), ball(0.012, white, 0, 0.002, 0.075, 1.5, 0.5, 3));
      const so = ball(0.05, sole, 0, -0.056, 0.05, 0.98, 0.3, 2.65); an.add(so);
      this.legs.push({ hip, kn, an, s });
    }
    this.animate(0, 0);
  }

  /** speed en km/h ; avance l'animation de dt secondes. */
  animate(dt, speed) {
    const moving = speed > 0.3;
    this.#blend += ((moving ? 1 : 0) - this.#blend) * Math.min(1, dt * 5);
    const k = this.#blend, run = Math.min(1, Math.max(0, (speed - 6) / 2.5)), v = Math.min(18, Math.max(3, speed));
    const spm = run ? 148 + v * 2.4 : 78 + v * 9;
    this.phase += dt * (moving ? spm / 60 * Math.PI : 0);
    this.idle = (this.idle ?? 0) + dt;
    const p = this.phase, amp = (run ? 0.42 + v * 0.021 : 0.24 + v * 0.03) * k;
    this.legs.forEach(({ hip, kn, an, s }) => {
      const q = p + (s > 0 ? Math.PI : 0), swing = Math.max(0, Math.cos(q + 0.42)) ** 1.4;
      const th = 0.12 * run * k + amp * Math.sin(q);
      const knee = (0.1 + 0.16 * run) * k + swing * (0.75 + run * (0.35 + v * 0.045)) * k;
      hip.rotation.x = -th; kn.rotation.x = knee; an.rotation.x = -0.12 * k + (th - knee) * -0.25 * k + Math.max(0, -Math.sin(q)) * 0.45 * k; hip.rotation.z = s * 0.025 * (1 - k);
    });
    this.arms.forEach(({ sh, el, s }) => {
      const q = p + (s > 0 ? Math.PI : 0), sw = -Math.sin(q);
      sh.rotation.x = -(sw * (0.38 + run * 0.32) - 0.22 * run) * k; sh.rotation.z = s * (0.13 + 0.05 * k * run);
      el.rotation.x = -(0.16 + (0.18 + run * 1.32 + sw * 0.2) * k); el.rotation.y = -s * 0.35 * run * k;
    });
    const breathe = Math.sin(this.idle * 1.6) * (1 - k);
    this.hips.position.y = 0.93 - 0.012 * k + (run ? Math.cos(2 * p + 0.5) * -0.03 : Math.cos(2 * p) * -0.012) * k;
    this.hips.rotation.y = Math.sin(p) * 0.1 * k; this.spine.rotation.y = -Math.sin(p) * 0.2 * k;
    this.spine.rotation.x = (0.05 + 0.08 * run) * k + breathe * 0.006; this.head.rotation.x = -0.06 * run * k; this.head.rotation.y = Math.sin(p) * 0.1 * k + Math.sin(this.idle * 0.5) * 0.12 * (1 - k);
    if (this.tail) { this.tail.rotation.x = 0.12 + 0.5 * run * k + Math.sin(2 * p) * 0.16 * k; this.tail.rotation.z = Math.sin(p) * 0.35 * k; }
  }
  dispose() {
    this.root.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
    this.root.clear(); this.tail = null;
  }
}
