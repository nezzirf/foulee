import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, toTcx, fmtPace, kcalPerMin } from '../public/js/session.js';
import { WORKOUTS, build, stepAt } from '../public/js/workouts.js';
test('une heure à 10 km/h donne 10 km et 10 splits de 6 min', () => {
  const s = new Session({ title: 'x', weight: 70 });
  for (let i = 0; i < 14404; i++) s.tick(0.25, { speed: 10, grade: 1, hr: 150 });
  assert.ok(Math.abs(s.dist - 10000) < 5); assert.equal(s.splits.length, 10); assert.ok(Math.abs(s.splits[4] - 360) < 1);
  assert.equal(s.avgHr, 150); assert.ok(Math.abs(s.climb - 100) < 1); assert.ok(s.kcal > 650 && s.kcal < 850, String(s.kcal));
  assert.equal(s.tick(1, { speed: 0, grade: 0 }), false);
  assert.match(toTcx(s), /<DistanceMeters>10002/); assert.equal(fmtPace(12), '5:00'); assert.equal(kcalPerMin(0, 5, 70), 0);
});
test('entraînements : plafond de vitesse et étapes', () => {
  for (const w of WORKOUTS) { const p = build(w, { vma: 20, maxSpeed: 13 }); assert.ok(p.steps.every((s) => s.speed <= 13 && s.speed >= 1)); assert.equal(stepAt(p, p.total), null); assert.equal(stepAt(p, 0).i, 0); }
});
