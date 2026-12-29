import test from 'node:test';
import assert from 'node:assert/strict';
import { build, stepAt } from '../public/js/workouts.js';
import { exportJson, fromJson, fromText } from '../public/js/import.js';
import { bubbleState } from '../public/js/stream.js';
import { bandeau } from '../public/js/natif.js';
import { Pilot } from '../public/js/treadmill.js';
import * as P from '../public/js/profiles.js';
const w = { id: 'p', name: 'Prog', kmh: true, steps: [[100, 6, 0, 'Monte', 11, 5], [60, 8, 2, 'Plat'], [100, 10, 4, 'Descend', 5, 0]] }, plan = build(w, { vma: 12, maxSpeed: 14 });
test('bloc progressif : vitesse et pente glissent, bloc normal fixe', () => {
  const v = (t) => { const a = stepAt(plan, t); return [a.speed, a.incline]; };
  assert.deepEqual([0, 50, 99.9, 100, 159, 160, 210].map(v), [[6, 0], [8.5, 3], [11, 5], [8, 2], [8, 2], [10, 4], [7.5, 2]]);
  assert.equal(stepAt(build(w, { vma: 12, maxSpeed: 9 }), 99.9).speed, 9, 'vitesse maximale respectée');
});
test('bandeaux : valeur du moment et arrivée', () => {
  const s = (t) => bandeau(bubbleState({ plan, at: stepAt(plan, t), time: t, dist: 0, speed: 8.5, hr: 0, moved: true }));
  assert.equal(s(50).but, '8,5 → 11,0 km/h  ·  pente 3 → 5'); assert.equal(s(50).ecart, 0); assert.equal(s(120).but, '8,0 km/h  ·  pente 2'); assert.equal(s(120).suite, 'Descend, 10,0 → 5,0 km/h  ·  1:40');
});
test('import, export et transfert gardent le progressif', () => {
  assert.deepEqual(fromJson(exportJson(w)).steps, w.steps); assert.deepEqual(fromJson(exportJson(w)).blocks[0].a, [100 / 60, 6, 0, 11, 5]);
  const l = (t) => fromText(t).steps[0];
  assert.deepEqual(l('10 min 8 à 12 km/h pente 1 à 6'), [600, 8, 1, 'Effort', 12, 6]); assert.deepEqual(l('10 min de 8,5 km/h à 7 km/h'), [600, 8.5, 0, 'Effort', 7, 0]);
  for (const t of ['3:00 à 9 km/h', '3 min à 9 km/h', "3' à 9 km/h pente à 0"]) assert.deepEqual(l(t), [180, 9, 0, 'Effort'], t);
  assert.deepEqual(l('1min30 à 9 km/h').slice(0, 2), [90, 9]); assert.equal(l('1 min 30 à 9 km/h').length, 4);
  const base = { settings: { name: 'x', vma: 12, maxSpeed: 14 }, look: {}, routes: ['lac'] }, blocks = [{ n: 2, a: [1, 6, 0, 11, 5], b: [1, 5, 0] }];
  const c = P.importAll(P.exportAll({ profiles: [P.fill({ id: 'a', settings: {}, look: {}, custom: [{ ...w, blocks }] }, base)] }), base)[0].custom[0]; assert.deepEqual(c.steps, w.steps); assert.deepEqual(c.blocks, blocks);
});
const tapis = (speed) => { const o = { connected: true, canControl: true, fresh: true, running: true, speed, incline: 0, maxIncline: 15, speedChangedAt: 0, sent: [], target(c) { this.sent.push(c); } }; return o; };
/** Tapis qui suit à 0,3 km/h par seconde ; doigt(t) force une vitesse depuis la console. */
function course({ de, a, dur, depart, doigt = () => null }) {
  const tm = tapis(depart), p = new Pilot(); let but = depart; const vu = [];
  for (let t = 0; t < dur; t += .25) {
    const n = tm.sent.length, now = 1e5 + t * 1000; p.tick(now, tm, { speed: Math.round((de + (a - de) * t / dur) * 10) / 10, block: 0, cap: 14, ramp: Math.sign(a - de) });
    if (tm.sent.length > n && tm.sent.at(-1).speed != null) { but = tm.sent.at(-1).speed; vu.push([t, but]); }
    const d = doigt(t, but); if (d != null) but = d;
    const e = but - tm.speed; if (Math.abs(e) > .001) { tm.speed = Math.round((tm.speed + Math.sign(e) * Math.min(Math.abs(e), .075)) * 1000) / 1000; tm.speedChangedAt = now; }
  }
  return { tm, p, vu };
}
test('pilote progressif : suit la pente douce sans se croire repris en main', () => {
  for (const o of [{ de: 6, a: 12, dur: 300, depart: 6 }, { de: 12, a: 6, dur: 300, depart: 12 }, { de: 6, a: 10, dur: 120, depart: 12 }, { de: 10, a: 6, dur: 120, depart: 5 }, { de: 6, a: 12, dur: 60, depart: 6 }]) {
    const r = course(o); assert.equal(r.p.override, false, JSON.stringify(o)); assert.ok(Math.abs(r.tm.speed - o.a) < .8, JSON.stringify([o, r.tm.speed]));
    r.vu.forEach((x, i) => i && assert.ok(x[1] - r.vu[i - 1][1] <= .501)); 
  }
});
test('pilote progressif : la console garde le dernier mot', () => {
  for (const [o, d] of [[{ de: 6, a: 12, depart: 6 }, -1.5], [{ de: 6, a: 12, depart: 6 }, 1.5], [{ de: 12, a: 6, depart: 12 }, 1.5], [{ de: 12, a: 6, depart: 12 }, -1.5]]) {
    const r = course({ ...o, dur: 300, doigt: (t, b) => t === 150 ? b + d : null }), m = JSON.stringify([o, d]);
    assert.equal(r.p.override, true, m); assert.ok(r.vu.at(-1)[0] < 156, m + r.vu.at(-1));
  }
});
