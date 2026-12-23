import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/runner.gz', import.meta.url))), L = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + L));
test('personnage : chaque pièce existe en détaillé et en léger', () => {
  const o = {}; for (const p of h.parts) (o[p.name] ??= [])[p.lod] = p.t / 3;
  for (const n of ['corps', 'tete', 'mains', 'yeux', 'maillot', 'col', 'short', 'collant', 'jupe', 'dessous', 'chaussette', 'chaussure', 'semelle', 'h_court', 'h_tire', 'h_rase', 'h_afro', 'h_queue', 'casquette', 'bonnet', 'bandeau', 'visiere']) { assert.ok(o[n]?.[0] > 0 && o[n][1] > 0, n); assert.ok(o[n][1] < o[n][0], n + ' léger'); }
});
test('personnage : triangles et os valides', () => {
  for (const p of h.parts) { const at = 4 + L, U = p.n > 65535 ? 4 : 2; let v = 0; for (let i = 0; i < p.t; i++) { const d = U === 4 ? b.readInt32LE(at + p.i + i * 4) : b.readInt16LE(at + p.i + i * 2); v += d; if (U === 2) v &= 65535; assert.ok(v >= 0 && v < p.n, p.name); }
    for (let i = 0; i < p.n * 4; i++) assert.ok(b[at + p.bi + i] < h.bones.length); }
});
