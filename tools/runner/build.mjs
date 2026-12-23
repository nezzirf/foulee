// Sculpte le coureur (volumes implicites → maillages) et écrit public/data/runner.gz.  node tools/runner/build.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
const { sin, cos, abs, min, max, sqrt, hypot, PI, atan2, floor, round } = Math;
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, a, b, c) => { x -= cx; y -= cy; z -= cz; const k0 = sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2), k1 = sqrt((x / a / a) ** 2 + (y / b / b) ** 2 + (z / c / c) ** 2); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
const rc = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(r1, r2, t); };
const hsh = (i, j, k) => { const s = sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - floor(s); };
const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const h = (p, q, r) => hsh(i + p, j + q, k + r); return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), a), mix(h(0, 1, 0), h(1, 1, 0), a), b), mix(mix(h(0, 0, 1), h(1, 0, 1), a), mix(h(0, 1, 1), h(1, 1, 1), a), b), c) - .5; };

/* ---------- Squelette au repos (bras écartés) ---------- */
const A = .73, SA = sin(A), CA = cos(A), SH = [.163, 1.425, -.012], L1 = .282, L2 = .25, HI = [.088, .92, 0], KN = [.098, .505, .012], AN = [.102, .092, -.022];
const EL = [SH[0] + SA * L1, SH[1] - CA * L1, SH[2]], WR = [SH[0] + SA * (L1 + L2), SH[1] - CA * (L1 + L2), SH[2] + .012], HC = [0, 1.652, .018];
const along = (x, y) => (x - SH[0]) * SA - (y - SH[1]) * CA; // distance le long du bras

/* ---------- Corps ---------- */
const torso = (x, y, z) => { const X = abs(x);
  let d = ell(x, y, z, 0, .965, -.004, .14, .115, .096); d = smin(d, ell(X, y, z, .066, .925, -.05, .078, .085, .07), .05);
  d = smin(d, ell(x, y, z, 0, 1.09, .002, .114, .15, .082), .08); d = smin(d, ell(x, y, z, 0, 1.285, -.006, .139, .185, .099), .07);
  d = smin(d, ell(X, y, z, .068, 1.335, .058, .07, .055, .042), .04); d = smin(d, ell(X, y, z, .095, 1.36, -.062, .06, .085, .04), .05);
  d = smin(d, rc(X, y, z, .02, 1.452, -.016, .142, 1.436, -.014, .046, .045), .05); d = smin(d, rc(X, y, z, .025, 1.525, -.014, .125, 1.462, -.016, .03, .034), .04);
  return smin(d, rc(x, y, z, 0, 1.44, -.012, 0, 1.6, .012, .051, .048), .035); };
// membres : un axe et un rayon qui varie en continu, donc ni bosse ni cassure aux articulations
const prof = (P) => (v) => { let i = 0; while (i < P.length - 2 && v > P[i + 1][0]) i++; const a = P[i], b = P[i + 1], p = P[max(0, i - 1)], q = P[min(P.length - 1, i + 2)], h = b[0] - a[0], u = clamp((v - a[0]) / h), m = (k, l) => (l[1] - k[1]) / (l[0] - k[0]) * h, m0 = m(p === a ? a : p, b), m1 = m(a, q === b ? b : q), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * m1; };
const armR = prof([[0, .047], [.05, .0505], [.12, .0445], [.2, .0385], [.282, .0335], [.35, .0365], [.43, .031], [.5, .0245], [.532, .0235]]), armZ = prof([[0, -.012], [.14, -.016], [.282, -.014], [.4, -.004], [.532, 0]]);
const arm = (x, y, z) => { const X = abs(x), t = along(X, y), p = (X - SH[0]) * CA + (y - SH[1]) * SA; return (hypot(p, z - armZ(t), max(0, -t, t - .532)) - armR(t)) * .96; };
const legR = prof([[.09, .031], [.13, .0315], [.2, .0355], [.3, .0475], [.37, .0515], [.44, .0475], [.505, .0475], [.58, .0535], [.7, .066], [.82, .0775], [.92, .083]]), legZ = prof([[.09, -.022], [.2, -.02], [.36, -.02], [.505, .006], [.7, .004], [.92, -.002]]);
const leg = (x, y, z) => { const X = abs(x), c = y > KN[1] ? mix(KN[0], HI[0], (y - KN[1]) / (HI[1] - KN[1])) : mix(AN[0], KN[0], (y - AN[1]) / (KN[1] - AN[1])); const d = (hypot(X - clamp(c, .086, .104), z - legZ(y), max(0, .092 - y, y - .92)) - legR(y)) * .94; return smin(d, ell(X, y, z, .098, .507, .034, .026, .034, .02), .03); };
const hand = (x, y, z, fine = 1) => { const X = abs(x) - WR[0], Y = y - WR[1], D = X * SA - Y * CA, M = -X * CA - Y * SA, Z = z - WR[2], r = fine ? 1 : 1.12, k = fine ? .006 : .012; // D : vers les doigts, M : vers la paume
  let d = rc(D, M, Z, -.03, 0, 0, .02, .001, .002, .026, .024); d = smin(d, ell(D, M, Z, .052, .002, .002, .05, .0165, .04), .02);
  for (const [o, l] of [[.03, .95], [.0105, 1.05], [-.0095, 1], [-.0285, .84]]) { let f = rc(D, M, Z, .082, 0, o, .082 + .036 * l, .012, o * .95, .0098 * r, .0092 * r); f = smin(f, rc(D, M, Z, .082 + .036 * l, .012, o * .95, .08 + .034 * l, .04 * l, o * .9, .0092 * r, .0085 * r), .004); f = smin(f, rc(D, M, Z, .08 + .034 * l, .04 * l, o * .9, .088, .043 * l, o * .88, .0085 * r, .0078 * r), .004); d = smin(d, f, k); }
  let t = rc(D, M, Z, .018, .008, .026, .058, .02, .044, .0145, .0115); t = smin(t, rc(D, M, Z, .058, .02, .044, .088, .036, .034, .0108, .009), .005); return smin(d, t, .012); };

/* ---------- Tête ---------- */
const cran = (X, y, z) => smin(ell(X, y, z, 0, .034, -.016, .0765, .089, .096), ell(X, y, z, 0, -.018, .02, .057, .084, .065), .04);
const head = (x, y, z) => { y -= HC[1]; z -= HC[2]; const X = abs(x);
  let d = cran(X, y, z); d = smin(d, ell(X, y, z, 0, -.066, .032, .041, .036, .047), .035); d = smin(d, ell(X, y, z, .041, -.05, .004, .011, .028, .024), .03); d = smin(d, ell(X, y, z, 0, -.092, .067, .019, .014, .013), .028);
  d = smin(d, ell(X, y, z, .0405, -.017, .06, .02, .0155, .016), .025); d = smin(d, rc(X, y, z, .006, .029, .0855, .044, .031, .0665, .0075, .007), .018);
  d = smax(d, -ell(X, y, z, .0315, .008, .1015, .0185, .0125, .019), .016); // orbites
  let n = rc(X, y, z, 0, .02, .087, 0, -.021, .1045, .0065, .0092); n = smin(n, ell(X, y, z, 0, -.0235, .1055, .0105, .0085, .009), .008); n = smin(n, ell(X, y, z, .0115, -.0265, .096, .0072, .0066, .009), .006); n = smax(n, -ell(X, y, z, .006, -.0335, .1, .0032, .0035, .0045), .004); d = smin(d, n, .012);
  d = smin(d, ell(X, y, z, 0, -.049, .0895, .0245, .0062, .0095), .008); d = smin(d, ell(X, y, z, 0, -.0595, .0875, .0195, .007, .0095), .008); d = smax(d, -ell(X, y + X * X * -3, z, 0, -.0537, .102, .026, .0013, .009), .003); d = smax(d, -ell(X, y, z, 0, -.0715, .096, .015, .004, .006), .012);
  let l = hypot(X - .0315, y - .0075, z - .0725) - .0156; l = smax(l, -ell(X, y - (X - .0315) * .08, z, .0318, .0064, .0935, .0137, .0054, .02), .002); d = smin(d, l, .006); // paupières
  let e = ell(X, y - (z + .012) * .25, z, .0795, .002, -.013, .0085, .0305, .0195); e = smax(e, -ell(X, y, z, .089, .003, -.008, .008, .02, .011), .004); return smin(d, e, .008); };
const headNeck = (x, y, z) => smin(head(x, y, z), rc(x, y, z, 0, 1.44, -.012, 0, 1.6, .012, .051, .048), .03);
const line = (z) => z > .03 ? mix(.022, .071, ss(.03, .068, z)) : z > -.02 ? mix(.004, .022, ss(-.02, .02, z)) : mix(-.062, .004, ss(-.075, -.02, z)); // naissance des cheveux
const hair = (vol, amp, tight) => (x, y, z) => { y -= HC[1]; z -= HC[2]; const X = abs(x), top = ss(.02, .11, y), a = atan2(x, z + .02);
  const f = tight ? sin(a * 34 + y * 30) * .0011 + noise(x * 90, y * 22, z * 40) * .003 : (noise(x * 62 + y * 20, y * 34, z * 30 + 9) * 1.5 + noise(x * 130, y * 60, z * 70) * .7) * amp;
  const root = ss(-.004, tight ? .045 : .03, y - line(z)); let d = cran(X, y, z) - (vol * (.55 + .65 * top) + f) * root - .0012 + .003 * (1 - root); d = smax(d, -(y - line(z) - noise(x * 90, 3, z * 90) * .016), tight ? .003 : .006); return smax(d, -ell(X, y, z, .0815, .002, -.01, .012, .026, .016), .006); };
const afro = (x, y, z) => { y -= HC[1]; z -= HC[2]; const d = ell(x, y, z, 0, .062, -.03, .132, .124, .125) - (noise(x * 55, y * 55, z * 55) + noise(x * 120, y * 120, z * 120) * .6) * .013; return smax(d, -(y - mix(line(z), -.03, ss(.02, -.03, z)) + .004), .02); };
const TAIL = [0, HC[1] + .05, HC[2] - .115];
const tail = (x, y, z) => { y -= TAIL[1]; z -= TAIL[2]; const f = sin(atan2(x, z + .02) * 9 + y * 25) * .0016 + noise(x * 90, y * 14, z * 90) * .005; let d = ell(x, y, z, 0, 0, .004, .02, .02, .022); d = smin(d, rc(x, y, z, 0, 0, -.012, 0, -.09, -.036, .017, .031), .02); d = smin(d, rc(x, y, z, 0, -.09, -.036, 0, -.2, -.03, .031, .02), .03); return smin(d, rc(x, y, z, 0, -.2, -.03, 0, -.275, -.012, .02, .004), .02) - f; };
const band = (x, y, z) => { y -= TAIL[1]; z -= TAIL[2]; const R = hypot(x, y + .006) - .019; return hypot(R, z + .012) - .006; };
const bun = (x, y, z) => { y -= HC[1] + .085; z -= HC[2] - .1; const a = atan2(x, y); return ell(x, y, z, 0, 0, 0, .045, .042, .036) - sin(a * 5 + hypot(x, y) * 160) * .0022 - noise(x * 80, y * 80, z * 80) * .003; };
const hatShell = (o, y0, tilt, knit = 0) => (x, y, z) => { y -= HC[1]; z -= HC[2]; const f = knit ? sin(atan2(x, z) * 46) * .0013 : 0; return smax(cran(abs(x), y, z) - o - f - (knit ? .012 * ss(.06, .13, y) : .004 * ss(.05, .1, y)), -(y - y0 - z * tilt), .004); };
const brim = (x, y, z) => { y -= HC[1]; z -= HC[2]; const Y = y - (.055 - (x * x) * 3.2 - max(0, z - .08) * .26), R = hypot(x / .083, (z - .062) / .105) - 1; return smax(smax(abs(Y) - .0036, R * .08, .003), -(cran(abs(x), y, z) - .008), .004); };
const visor = (x, y, z) => { y -= HC[1]; z -= HC[2]; return smax(smax(cran(abs(x), y, z) - .022, -(y - .045 - z * .1), .004), y - .076 - z * .1, .004); };
const headband = (x, y, z) => { y -= HC[1]; z -= HC[2]; return smax(smax(cran(abs(x), y, z) - .0215, -(y - .04 - z * .22), .004), y - .07 - z * .22, .004); };
const pom = (x, y, z) => ell(x, y, z, 0, HC[1] + .158, HC[2] - .02, .033, .031, .033) - noise(x * 140, y * 140, z * 140) * .012;

/* ---------- Vêtements ---------- */
const folds = (x, y, z) => { const X = abs(x); return (sin((y + X * .9) * 95 + sin(z * 28 + x * 9) * 2.2) * .0018 + noise(x * 13, y * 24, z * 13) * .009) * (ss(1.3, 1.02, y) * .9 + .25 + .7 * ss(.1, .02, hypot(X - .15, y - 1.35))); };
const NECK = (x, y, z) => (y - 1.497 + z * .6 - min(abs(x), .12) ** 2 * 5) * .8; // plan de l'encolure : plus haut derrière et sur les trapèzes
const shirt = (x, y, z) => { const X = abs(x), t = along(X, y); let d = smin(torso(x, y, z), ell(x, y, z, 0, .985, -.006, .168, .16, .128), .06) - .012; let a = arm(x, y, z) - .012 - .008 * ss(.02, .15, t); a = smax(a, t - .158, .009);
  d = smin(d, a, .035) + folds(x, y, z); d = smax(d, -(y - .92 - sin(atan2(x, z) * 2) * .004), .009); return smax(d, NECK(x, y, z), .004); };
const collar = (x, y, z) => { return hypot(NECK(x, y, z), smin(torso(x, y, z), arm(x, y, z), .035) - .0085) - .0068; };
const legCut = (x, y, z, o, y0, flare) => { const l = leg(x, y, z), g = o + flare * ss(.86, y0, y); return smax(l - g, y0 - y, .009); };
const shortBase = (x, y, z, o, y0, flare) => { const l = legCut(x, y, z, o, y0, flare), t = smax(torso(x, y, z) - o * .8, y - 1.0, .006); return smax(smin(l, t, .045), abs(x) < .012 && y < .845 ? .004 - abs(x) : -1, .008); };
const shorts = (x, y, z) => shortBase(x, y, z, .012, .7, .024) + (noise(x * 16, y * 14, z * 16) * .008 + sin(atan2(z, abs(x) - .095) * 5 + y * 30) * .0016) * ss(.95, .8, y);
const tights = (x, y, z) => { const l = smax(leg(x, y, z) - .0045, .135 - y, .004); return smin(l, smax(torso(x, y, z) - .006, y - 1.0, .006), .045); };
const under = (x, y, z) => smin(smax(leg(x, y, z) - .005, .79 - y, .004), smax(torso(x, y, z) - .005, y - 1.0, .006), .045);
const skirt = (x, y, z) => { const a = atan2(x, z), k = ss(1.0, .79, y), r = mix(.142, .2, k) + (sin(a * 16) * .0065 + noise(sin(a) * 4, y * 6, cos(a) * 4) * .014) * k, q = hypot(x, (z + .004) / .82) - r; return smax(q, abs(y - .905) - .122, .009); };
const sock = (x, y, z) => smax(leg(x, y, z) - .0055 - sin(y * 420) * .0004 - .002 * ss(.185, .2, y), abs(y - .14) - .07, .004);
const FX = .104; const foot2 = (x, z) => { const c = (a, b, ca, cb, r1, r2) => { const dx = cb[0] - ca[0], dz = cb[1] - ca[1], t = clamp(((a - ca[0]) * dx + (b - ca[1]) * dz) / (dx * dx + dz * dz)); return hypot(a - ca[0] - dx * t, b - ca[1] - dz * t) - mix(r1, r2, t); }; const X = abs(x) - FX; return smin(smin(c(X, z, [0, -.062], [.006, .02], .036, .036), c(X, z, [.006, .02], [.008, .105], .036, .047), .03), c(X, z, [.008, .105], [-.004, .152], .046, .032), .03); };
const rock = (z) => .032 * ss(.09, .2, z) ** 1.3 + .012 * ss(-.06, -.115, z);
const sole = (x, y, z) => { const f = foot2(x, z), r = rock(z), h = mix(.036, .026, ss(-.05, .12, z)); return smax(f - .006 + .004 * abs(sin(y * 150)), max(r - y, y - r - h), .008); };
const upper = (x, y, z) => { const X = abs(x) - FX, f = foot2(x, z), r = rock(z), top = z > .03 ? mix(.09, .052, ss(.03, .16, z)) + r * .6 : mix(.112, .09, ss(-.07, .03, z)) - .016 * ss(.035, 0, abs(z + .03)); const Y = clamp((y - r - .02) / (top - .02)); let d = f + .001 + Y * Y * (z > .0 ? .03 : .013) + noise(x * 40, y * 40, z * 40) * .0012; d = smax(d, max(r + .016 - y, y - top), .02);
  d = smin(d, ell(X, y, z, 0, .097, .034, .021, .024, .034), .012); return smax(d, -max(ell(X, y, z, -.001, .135, -.028, .031, .062, .046), -(y - .07)), .006); };
const laces = (x, y, z) => { const X = abs(x) - FX; let d = 9; for (let i = 0; i < 5; i++) { const q = i / 4, zz = mix(.045, .108, q), yy = mix(.106, .074, q); d = min(d, rc(X, y, z, -.019, yy - .007, zz, .019, yy - .007, zz + (i % 2 ? .005 : -.004), .0034, .0034) - max(0, .0055 * (1 - (X / .02) ** 2))); } return d; };
const watch = (x, y, z) => { if (x > 0) return 1; const X = -x, t = along(X, y) - L1 - L2 + .022, M = -(X - WR[0]) * CA - (y - WR[1]) * SA, Z = z - WR[2] + .002, R = hypot(M, Z) - .0285; return min(smax(abs(R) - .0025, abs(t) - .009, .002), smax(hypot(t, Z) - .0175, abs(M + .031) - .0055, .003)); };
const eye = (x, y, z) => hypot(abs(x) - .0315, y - HC[1] - .0075, z - HC[2] - .0725) - .0141;

/* ---------- Poids des os ---------- */
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'tail', 'shL', 'elL', 'haL', 'hipL', 'knL', 'anL', 'toL', 'shR', 'elR', 'haR', 'hipR', 'knR', 'anR', 'toR'];
function weights(x, y, z, kind) {
  const w = new Float64Array(20), X = abs(x), R = x > 0 ? 7 : 0; if (kind === 'head') { w[4] = 1; return w; } if (kind === 'tail') { const k = ss(TAIL[1] + .01, TAIL[1] - .05, y); w[5] = k; w[4] = 1 - k; return w; }
  const t = along(X, y), da = arm(x, y, z), dt = torso(x, y, z); let a = y > .8 || X > .3 ? ss(-.022, .035, dt - da) * ss(-.045, .055, t) : 0; if (t > .2 && X > .27) a = 1; if (kind === 'leg') a = 0;
  const e = ss(-.035, .035, t - L1), h = ss(-.018, .018, t - L1 - L2); w[6 + R] = a * (1 - e); w[7 + R] = a * e * (1 - h); w[8 + R] = a * h;
  const b = 1 - a; let l = b * ss(HI[1] + .05, HI[1] - .1, y); if (kind === 'skirt') l *= .62; if (kind === 'shirt') l *= .35; const u = b - l;
  const s1 = ss(.98, 1.1, y), s2 = ss(1.12, 1.27, y), s3 = ss(1.455, 1.53, y), s4 = ss(1.535, 1.6, y); w[0] += u * (1 - s1); w[1] += u * s1 * (1 - s2); w[2] += u * s2 * (1 - s3); w[3] += u * s3 * (1 - s4); w[4] += u * s4;
  const m = kind === 'shoe' ? (x > 0 ? 1 : 0) : ss(-.03, .03, x), k = ss(KN[1] + .05, KN[1] - .05, y), n = ss(AN[1] + .045, AN[1] - .005, y), o = ss(.07, .12, z) * n; for (const [r, q] of [[7, m], [0, 1 - m]]) { w[9 + r] += l * q * (1 - k); w[10 + r] += l * q * k * (1 - n); w[11 + r] += l * q * n * (1 - o); w[12 + r] += l * q * o; } return w;
}

/* ---------- Surface nets ---------- */
function mesh(f, [x0, y0, z0, x1, y1, z1], c) {
  const nx = Math.ceil((x1 - x0) / c) + 2, ny = Math.ceil((y1 - y0) / c) + 2, nz = Math.ceil((z1 - z0) / c) + 2, g = new Float32Array(nx * ny * nz), I = (i, j, k) => (k * ny + j) * nx + i; x0 -= c * .5; y0 -= c * .5; z0 -= c * .5;
  // d'abord une grille grossière : on ne calcule finement que près de la surface
  const B = 4; for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) { const v = f(x0 + (i + 1.5) * c, y0 + (j + 1.5) * c, z0 + (k + 1.5) * c), far = abs(v) > c * 9 + .02; for (let r = k; r < min(nz, k + B); r++) for (let q = j; q < min(ny, j + B); q++) for (let p = i; p < min(nx, i + B); p++) g[I(p, q, r)] = far ? v : f(x0 + p * c, y0 + q * c, z0 + r * c); }
  const id = new Int32Array(g.length).fill(-1), P = [], T = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const v = []; let s = 0; for (let q = 0; q < 8; q++) { v.push(g[I(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]); if (v[q] < 0) s++; } if (!s || s === 8) continue; let a = 0, b = 0, d = 0, n = 0; for (const [p, q] of E) if (v[p] < 0 !== v[q] < 0) { const t = v[p] / (v[p] - v[q]); a += mix(p & 1, q & 1, t); b += mix(p >> 1 & 1, q >> 1 & 1, t); d += mix(p >> 2, q >> 2, t); n++; } id[I(i, j, k)] = P.length; P.push([x0 + (i + a / n) * c, y0 + (j + b / n) * c, z0 + (k + d / n) * c]); }
  const quad = (a, b, d, e, fl) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (fl) [b, e] = [e, b]; const D = (p, q) => hypot(P[p][0] - P[q][0], P[p][1] - P[q][1], P[p][2] - P[q][2]); if (D(a, d) < D(b, e)) T.push(a, b, d, a, d, e); else T.push(a, b, e, b, d, e); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const v = g[I(i, j, k)] < 0; if (v !== g[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], !v); if (v !== g[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i - 1, j, k)], id[I(i, j, k)], id[I(i, j, k - 1)], !v); if (v !== g[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], !v); }
  const e = min(.0015, c * .25), N = []; const grad = (p) => { const a = f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), b = f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), d = f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e), l = hypot(a, b, d) || 1; return [a / l, b / l, d / l, l / (2 * e)]; };
  for (const p of P) { for (let i = 0; i < 2; i++) { const n = grad(p), s = clamp(f(...p) / max(.5, n[3]), -c * .5, c * .5); p[0] -= n[0] * s; p[1] -= n[1] * s; p[2] -= n[2] * s; } N.push(grad(p)); }
  // orientation vers l'extérieur
  let o = 0; for (let i = 0; i < T.length; i += 3) { const [a, b, d] = [P[T[i]], P[T[i + 1]], P[T[i + 2]]], n = N[T[i]]; o += ((b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1])) * n[0] + ((b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2])) * n[1] + ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) * n[2] > 0 ? 1 : -1; } if (o < 0) for (let i = 0; i < T.length; i += 3) [T[i], T[i + 1]] = [T[i + 1], T[i]];
  return { P, N, T };
}

/* ---------- Pièces : [nom, volume, boîte, maille fine, maille légère, os, matière] ---------- */
const H = HC, hb = [-.13, H[1] - .12, H[2] - .15, .13, H[1] + .15, H[2] + .17], skinBody = (x, y, z) => { let d = smin(torso(x, y, z), arm(x, y, z), .035); d = smin(d, leg(x, y, z), .045); return smax(smax(d, y - 1.53, .001), abs(x) > .3 ? along(abs(x), y) - L1 - L2 + .012 : -1, .001); };
const PARTS = [
  ['corps', skinBody, [-.56, .06, -.16, .56, 1.54, .16], .0115, .025, '', 'skin'],
  ['tete', (x, y, z) => smax(headNeck(x, y, z), 1.5 - y, .001), [-.1, 1.49, -.12, .1, 1.79, .15], .0036, .0115, '', 'face'],
  ['mains', (x, y, z) => smax(hand(x, y, z), .03 - ((abs(x) - WR[0]) * SA - (y - WR[1]) * CA) - .055, .001), [-.68, .88, -.08, .68, 1.1, .1], .0052, .0125, '', 'skin'],
  ['yeux', eye, [-.05, 1.63, .07, .05, 1.69, .11], .0032, .006, 'head', 'eye'],
  ['maillot', shirt, [-.36, .9, -.17, .36, 1.56, .17], .0085, .021, 'shirt', 'top'], ['col', collar, [-.1, 1.43, -.1, .1, 1.58, .13], .0042, .0068, 'shirt', 'top2'],
  ['short', shorts, [-.23, .68, -.17, .23, 1.05, .17], .0085, .02, 'leg', 'bottom'], ['collant', tights, [-.2, .12, -.17, .2, 1.05, .17], .0105, .023, 'leg', 'bottom'], ['jupe', skirt, [-.23, .77, -.2, .23, 1.04, .2], .0075, .016, 'skirt', 'bottom'], ['dessous', under, [-.2, .77, -.17, .2, 1.05, .17], .012, .024, 'leg', 'bottom'],
  ['chaussette', sock, [-.17, .06, -.1, .17, .22, .06], .0065, .015, 'leg', 'socks'], ['semelle', sole, [-.17, -.005, -.125, .17, .085, .21], .0062, .0135, 'shoe', 'sole'], ['chaussure', upper, [-.17, .01, -.12, .17, .14, .2], .0056, .0125, 'shoe', 'shoes'], ['lacets', laces, [-.14, .06, .03, .14, .125, .125], .0034, 0, 'shoe', 'lace'],
  ['montre', watch, [-.62, .98, -.06, -.45, 1.13, .06], .0034, .008, '', 'dark'],
  ['h_court', hair(.0165, .0085, false), hb, .0046, .0125, 'head', 'hair'], ['h_tire', hair(.0085, 0, true), hb, .0046, .0125, 'head', 'hair'], ['h_rase', hair(.0024, .0004, false), hb, .0052, .013, 'head', 'stubble'], ['h_afro', afro, [-.16, H[1] - .09, H[2] - .18, .16, H[1] + .21, H[2] + .12], .0066, .016, 'head', 'hair'],
  ['h_queue', tail, [-.06, 1.4, -.2, .06, 1.75, -.04], .005, .0125, 'tail', 'hair'], ['h_elastique', band, [-.04, 1.66, -.13, .04, 1.74, -.08], .004, .009, 'head', 'top2'], ['h_chignon', bun, [-.06, H[1] + .03, H[2] - .15, .06, H[1] + .14, H[2] - .05], .0046, .0115, 'head', 'hair'],
  ['casquette', hatShell(.0215, .042, .06), hb, .0056, .0095, 'head', 'headColor'], ['visiere_bord', brim, [-.1, H[1] - .02, H[2] + .03, .1, H[1] + .07, H[2] + .18], .0042, .0068, 'head', 'headColor'], ['visiere', visor, hb, .0056, .0095, 'head', 'headColor'], ['bandeau', headband, hb, .0056, .0095, 'head', 'headColor'], ['bonnet', hatShell(.023, .03, .12, 1), hb, .0056, .014, 'head', 'headColor'], ['pompon', pom, [-.05, H[1] + .11, H[2] - .07, .05, H[1] + .21, H[2] + .03], .0056, .013, 'head', 'top2'],
];
const COVER = [shirt, shorts, tights, (x, y, z) => min(under(x, y, z), skirt(x, y, z)), sock, upper], body = (x, y, z) => min(torso(x, y, z), arm(x, y, z), leg(x, y, z), y > 1.5 ? headNeck(x, y, z) : 1);
const header = { bones: BONES, joints: { SH, EL, WR, HI, KN, AN, TO: [.108, .03, .1], HC, TAIL, A }, parts: [] }, bin = []; let off = 0; const push = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off; bin.push(b); off += b.length; if (off % 4) { const p = 4 - off % 4; bin.push(Buffer.alloc(p)); off += p; } return o; };
for (const [name, f, bx, hi, lo, kind, mat] of PARTS) for (const [lod, c] of [hi, lo].entries()) { if (!c) continue;
  const { P, N, T } = mesh(f, bx, c), n = P.length, p = new Int16Array(n * 3), no = new Int8Array(n * 4), sh = new Uint8Array(n * 4), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4);
  P.forEach((q, i) => { const m = N[i]; for (let k = 0; k < 3; k++) { p[k * n + i] = round(q[k] * 16000); no[i * 4 + k] = round(m[k] * 127); } let ao = 0, s = .6; for (const h of [.012, .03, .065]) { ao += s * max(0, h - max(0, body(q[0] + m[0] * h, q[1] + m[1] * h, q[2] + m[2] * h))) / h; s *= .6; }
    if (mat !== 'skin' && mat !== 'face') ao = max(0, ao - .55) * .8; sh[i * 4] = round(255 * clamp(1 - ao * .55, .35, 1)); let cv = 0; if (mat === 'skin') COVER.forEach((g, k) => { if (g(...q) < -.0035) cv |= 1 << k; }); sh[i * 4 + 1] = cv;
    const w = [...weights(...q, kind)].map((v, k) => [v, k]).sort((a, b) => b[0] - a[0]).slice(0, 4), t = w.reduce((s, v) => s + v[0], 0); let r = 255; w.forEach(([v, k], j) => { const e = j === 3 ? 0 : round(v / t * 255); bi[i * 4 + j] = k; bw[i * 4 + j] = e; r -= e; }); if (r >= 0) bw[i * 4 + 3] = r; else bw[i * 4] += r; });
  for (let k = 2; k >= 0; k--) for (let i = (k + 1) * n - 1; i > k * n; i--) p[i] -= p[i - 1];
  for (let i = T.length - 1; i > 0; i--) T[i] -= T[i - 1]; // différences : compresse bien mieux
  header.parts.push({ name, lod, mat, n, delta: 1, t: T.length, p: push(p), no: push(no), sh: push(sh), bi: push(bi), bw: push(bw), i: push(n > 65535 ? new Uint32Array(T) : new Uint16Array(T)) }); console.log(name, lod, n, 'sommets', T.length / 3, 'triangles'); }
const js = Buffer.from(JSON.stringify(header)), len = Buffer.alloc(4); const pad = Buffer.alloc((4 - js.length % 4) % 4, 32); len.writeUInt32LE(js.length + pad.length); const gz = zlib.gzipSync(Buffer.concat([len, js, pad, ...bin]), { level: 9 }); fs.writeFileSync(new URL('../../public/data/runner.gz', import.meta.url), gz); console.log(Math.round(gz.length / 1024), 'Ko');
