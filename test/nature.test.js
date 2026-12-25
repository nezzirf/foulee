import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/runner.gz', import.meta.url))), L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L));
test('personnage : chaque silhouette existe en détaillé et en léger', () => {
  for (const k of ['m', 'f']) { const { hi, lo } = h.body[k]; for (const n of ['tete', 'bras', 'jambes']) assert.ok(hi[n].t > 0 && lo[n].t > 0 && lo[n].t < hi[n].t, k + ' ' + n);
    assert.ok(Object.keys(hi).length > 10 && Object.keys(lo).length > 8); for (const [n, p] of Object.entries(lo)) if (hi[n]) assert.ok(p.t <= hi[n].t, k + ' ' + n + ' léger'); }
});
test('personnage : triangles et os valides', () => {
  const at = 4 + L; for (const B of Object.values(h.body)) for (const [n, p] of [...Object.entries(B.hi), ...Object.entries(B.lo)]) { assert.ok(p.n > 0 && p.n < 65536, n);
    for (let i = 0, v = 0; i < p.t * 3; i++) { v = (v + b.readInt16LE(at + p.i + i * 2)) & 65535; assert.ok(v < p.n, n); } for (let k = 0; k < 4; k++) for (let i = 0, v = 0; i < p.n; i++) { v = (v + b[at + p.bi + k * p.n + i]) & 255; assert.ok(v < B.names.length, n + ' os'); } }
});
test('foulée : du pas lent à la course rapide, sans trou', () => {
  const v = h.clips.filter((c) => c.v > 0).map((c) => c.v * 3.6).sort((x, y) => x - y); assert.ok(v[0] < 6 && v.at(-1) > 15, v.map((x) => x.toFixed(1)).join(' ')); for (const c of h.clips) assert.ok(c.T > .3 && c.duty > 0 && c.duty <= 1, c.name);
});

test('arbres : modèles complets, triangles valides, trois niveaux de détail', () => {
  const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/arbres.gz', import.meta.url))), L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L)), at = 4 + L; assert.ok(h.S > 0);
  const by = {}; for (const m of h.m) { (by[m.nom] ??= [])[m.hi] = m; assert.ok(m.n > 0 && m.n < 65536 && m.t > 0, m.nom); for (let i = 0; i < m.t * 3; i++) assert.ok(b.readUInt16LE(at + m.i + i * 2) < m.n, m.nom + ' ' + m.hi); }
  for (const n of ['feuillu A', 'sapin A', 'cedre', 'buisson', 'nu A']) assert.ok(Object.keys(by).some((k) => k.toLowerCase() === n.toLowerCase()), n + ' parmi ' + Object.keys(by)); for (const [n, l] of Object.entries(by)) { assert.equal(l.filter(Boolean).length, 3, n); assert.ok(l[0].t < l[1].t && l[1].t <= l[2].t, n + ' ' + l.map((m) => m.t)); }
});
