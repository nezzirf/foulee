import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { PARC, NET } from '../public/js/parc-routes.js';
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/parc.gz', import.meta.url))));

const lire = (a, from = 0) => { const o = []; let x = 0, z = 0, y = 0; for (let i = from; i < a.length; i += 3) o.push([(x += a[i]) / 10, (z += a[i + 1]) / 10, (y += a[i + 2]) / 100]); return o; };
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
test('grand parcours du parc : une boucle de 33,5 km, sans saut ni mur', () => {
  assert.deepEqual(Object.keys(PARC), ['grand']); const p = lire(PARC.grand.p); let L = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], d = d2(a, b); L += d; assert.ok(d < 5, `saut de ${d} au point ${i}`); assert.ok(Math.abs(b[2] - a[2]) / Math.max(d, 1) < .1, `pente au point ${i}`); assert.ok(Math.abs(a[0]) < 770 && Math.abs(a[1]) < 880); });
  assert.ok(Math.abs(L - 33550) < 100, String(L)); assert.equal(PARC.grand.w.filter((_, i) => i % 2 === 0).reduce((s, n) => s + n, 0), p.length);
});
test('toutes les allées sont parcourues', () => {
  const p = lire(PARC.grand.p), cases = new Map(), k = (a) => Math.floor(a[0] / 8) + ',' + Math.floor(a[1] / 8); for (const a of p) (cases.get(k(a)) ?? cases.set(k(a), []).get(k(a))).push(a);
  let km = 0, rate = 0; for (const f of NET) { const l = lire(f, 2); for (let i = 1; i < l.length; i++) { const n = Math.ceil(d2(l[i], l[i - 1]) / 2); for (let j = 0; j < n; j++) { const q = [0, 1].map((c) => l[i - 1][c] + (l[i][c] - l[i - 1][c]) * (j + .5) / n), e = d2(l[i], l[i - 1]) / n; km += e; let ok = false; for (let a = -1; a < 2 && !ok; a++) for (let b = -1; b < 2 && !ok; b++) ok = (cases.get((Math.floor(q[0] / 8) + a) + ',' + (Math.floor(q[1] / 8) + b)) ?? []).some((r) => d2(r, q) < 4.6); if (!ok) rate += e; } } }
  assert.ok(km > 28000, String(km)); assert.ok(rate < 30, `${rate} m jamais parcourus`);
});
test('petits bâtiments : pas de tour due aux arbres', () => {
  for (const b of D.LB) if (/^(mur|petit|bois)$/.test(b.k)) { const h = b.h.filter(Boolean).sort((a, c) => a - c); if (h.length < 200) assert.ok(h[h.length >> 1] <= 86, `${b.n} ${h[h.length >> 1]}`); }
});
test('mode hors ligne : tous les fichiers listés existent', () => {
  const sw = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const files = [...sw.matchAll(/"((?:js|img|data|vendor)\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(files.includes('data/parc.gz') && files.length > 10);
  for (const f of files) assert.ok(fs.existsSync(new URL('../public/' + f, import.meta.url)), f);
});
