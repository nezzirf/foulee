import test from 'node:test';
import assert from 'node:assert/strict';
import * as Pr from '../public/js/profiles.js';
import { Crowd } from '../public/js/crowd.js';
import { fromText, fromZwo, fromFit, fromFile, exportJson, toBlocks } from '../public/js/import.js';
const D = { settings: { name: 'Coureur', weight: 70, vma: 12 }, look: { top: 'x' }, routes: ['lac', 'col'] };

test('profils : ancienne sauvegarde conservée, profils séparés', () => {
  const s = Pr.open(JSON.stringify({ settings: { name: 'Léo', weight: 80 }, history: [{ dist: 5000 }], custom: [{ id: 'a' }], route: 'col' }), D);
  assert.equal(s.profiles.length, 1); const p = s.profiles[0]; assert.equal(p.settings.name, 'Léo'); assert.equal(p.settings.vma, 12); assert.equal(p.history[0].dist, 5000); assert.equal(p.custom.length, 1); assert.equal(p.route, 'col');
  const q = Pr.add(s, { name: 'Ana', weight: 60, vma: 10 }, D); q.look.top = 'y'; assert.equal(p.look.top, 'x'); assert.notEqual(q.color, p.color); assert.notEqual(q.id, p.id);
  assert.deepEqual(Pr.open(JSON.stringify(s), D), s); assert.equal(Pr.open(null, D).profiles.length, 0); assert.equal(Pr.open('{cassé', D).profiles.length, 0);
});
for (const speed of [4, 5.5, 10, 15]) test(`peloton à ${speed} km/h : on double et on se fait doubler`, () => {
  let x = 7; const rand = () => (x = (x * 16807) % 2147483647) / 2147483647, c = new Crowd(24, rand); let s = 0, passed = 0, passedBy = 0, clash = 0; const prev = new Map();
  for (let i = 0; i < 6000; i++) { s += speed / 3.6 * .1; c.step(.1, s, speed); for (const b of c.members) { const d = b.s - s, o = prev.get(b); if (o !== undefined && Math.abs(d - o) < 5) { if (o > 0 && d <= 0) passed++; if (o < 0 && d >= 0) passedBy++; } prev.set(b, d); if (Math.abs(d) < .5 && Math.abs(b.lane) < .7) clash++; } }
  assert.ok(passed >= 10 && passedBy >= 10, `doublés ${passed}, doublé par ${passedBy} en 10 min`); assert.equal(clash, 0); assert.ok(new Set(c.members.map((b) => b.speed.toFixed(1))).size > 8);
});
test('texte : répétitions, allures, pentes, distances', () => {
  const w = fromText('Ma séance du mardi\n10 min échauffement 8 km/h\n5 x 3 min 12 km/h + 1 min 6 km/h\n30 s à 4:00/km\n400 m 12 km/h\n2 min 6,5 km/h pente 5\n1\'30 100% VMA\n5 min retour au calme', { vma: 14 });
  assert.equal(w.name, 'Ma séance du mardi'); assert.deepEqual(w.steps[0], [600, 8, 0, 'Échauffement']); assert.deepEqual(w.steps[1], [180, 12, 0, 'Effort 1/5']); assert.deepEqual(w.steps[2], [60, 6, 0, 'Récup']);
  assert.deepEqual(w.steps[11].slice(0, 2), [30, 15]); assert.deepEqual(w.steps[12].slice(0, 2), [120, 12]); assert.deepEqual(w.steps[13].slice(0, 3), [120, 6.5, 5]); assert.deepEqual(w.steps[14].slice(0, 2), [90, 14]); assert.equal(w.steps[15][3], 'Retour au calme');
  assert.deepEqual(w.blocks[1], { n: 5, a: [3, 12, 0], b: [1, 6, 0] }); assert.throws(() => fromText('5 min 8 km/h\nblabla'), /ligne 2/); assert.throws(() => fromText(''), /aucune étape/);
  assert.equal(fromText('5 min 99 km/h').steps[0][1], 16);
});
test('ZWO', () => {
  const w = fromZwo('<workout_file><name>VO2 &amp; co</name><sportType>run</sportType><workout><Warmup Duration="600" PowerLow="0.5" PowerHigh="0.7"/><IntervalsT Repeat="3" OnDuration="60" OffDuration="30" OnPower="1.1" OffPower="0.5"/><SteadyState Duration="300" Power="0.6"><textevent message="x"/></SteadyState></workout></workout_file>', { vma: 12 });
  assert.equal(w.name, 'VO2 & co'); assert.equal(w.steps.length, 8); assert.deepEqual(w.steps[0], [600, 5.1, 0, 'Échauffement', 7.1, 0], 'montée progressive'); assert.equal(w.steps[1][1], 11.2); assert.equal(w.steps.reduce((a, s) => a + s[0], 0), 1170);
});
test('FIT : séance avec répétition', () => {
  const o = [], u8 = (...x) => o.push(...x), u16 = (x) => u8(x & 255, x >> 8), u32 = (x) => { for (let i = 0; i < 4; i++) u8(Math.floor(x / 256 ** i) & 255); };
  u8(0x40, 0, 0); u16(26); u8(1, 8, 8, 7); u8(0); u8(...Buffer.from('Fract\0\0\0'));
  u8(0x41, 0, 0); u16(27); u8(8, 254, 2, 0x84, 1, 1, 0, 2, 4, 0x86, 3, 1, 0, 4, 4, 0x86, 5, 4, 0x86, 6, 4, 0x86, 7, 1, 0);
  const st = (i, t, d, g, tv, lo, hi, inten) => { u8(1); u16(i); u8(t); u32(d); u8(g); u32(tv); u32(lo); u32(hi); u8(inten); }, N = 0xffffffff;
  st(0, 0, 600000, 2, 0, N, N, 2); st(1, 1, 40000, 0, 0, 3900, 4100, 0); st(2, 0, 60000, 2, 0, N, N, 4); st(3, 6, 1, 2, 4, N, N, 255); st(4, 5, N, 2, 0, N, N, 3);
  const f = new Uint8Array(12 + o.length + 2); f.set([12, 16, 0, 0, o.length & 255, o.length >> 8, 0, 0, 46, 70, 73, 84]); f.set(o, 12);
  const w = fromFile(f.buffer, { vma: 15 }); assert.equal(w.name, 'Fract'); assert.equal(w.steps.length, 10); assert.deepEqual(w.steps[1], [100, 14.4, 0, 'Effort']); assert.deepEqual(w.steps[8], [60, 7.5, 0, 'Récup']); assert.deepEqual(w.steps[9].slice(0, 2), [300, 6.8]); assert.equal(w.blocks[1].n, 4);
});
test('JSON : export puis import ; fichiers étrangers refusés', () => {
  const w = { name: 'A', steps: [[60, 8, 0, 'x'], [30, 12, 2, 'y']] }, enc = (s) => new TextEncoder().encode(s).buffer;
  assert.deepEqual(fromFile(enc(exportJson(w))).steps, w.steps); assert.throws(() => fromFile(enc('{"a":1}')), /Foulée/); assert.throws(() => fromFile(enc('<gpx></gpx>')), /format/);
  assert.equal(toBlocks([[60, 8, 0, ''], [30, 12, 2, '']]).length, 2);
});
