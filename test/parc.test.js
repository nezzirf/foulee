import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { PARC } from '../public/js/parc-routes.js';
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/parc.gz', import.meta.url))));

test('parcours du parc : longueurs réelles, pas régulier, dans la zone relevée', () => {
  const want = { tour: 3429, lac: 2657, jardin: 1056 };
  for (const [k, r] of Object.entries(PARC)) {
    const p = []; for (let i = 0; i < r.length; i += 3) p.push([r[i] / 10, r[i + 1] / 10, r[i + 2] / 100]);
    let L = 0;
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); L += d; assert.ok(d < 8, `${k} saut de ${d}`); assert.ok(Math.abs(b[2] - a[2]) / d < .12, `${k} pente`); assert.ok(Math.abs(a[0]) < 770 && Math.abs(a[1]) < 880); });
    assert.ok(Math.abs(L - want[k]) < 30, `${k} ${L}`);
  }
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
