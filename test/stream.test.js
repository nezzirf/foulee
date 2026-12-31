import test from 'node:test';
import assert from 'node:assert/strict';
import { APPS, appLink, bubbleState, timeHidden } from '../public/js/stream.js';
import { WORKOUTS, build, stepAt } from '../public/js/workouts.js';
const plan = build(WORKOUTS.find((w) => w.id === '3030'), { vma: 12, maxSpeed: 14 });
const at = (time, speed, o = {}) => bubbleState({ plan, at: stepAt(plan, time), time, dist: 0, speed, hr: 0, moved: true, ...o });
test('bulle : bloc, temps restant, consigne', () => {
  const s = at(610, 7.2); assert.equal(s.title, 'Vite'); assert.equal(s.big, '0:20'); assert.equal(s.target, 12); assert.equal(s.trend, 1); assert.match(s.next, /Récup, 6,0 km\/h {2}· {2}0:30$/); assert.ok(Math.abs(s.rest - 2 / 3) < 1e-9);
  assert.ok(at(625, 12).rest < s.rest, 'le trait rétrécit'); assert.equal(at(630, 12).rest, 1, 'plein au bloc suivant');
  assert.equal(at(602, 7.2).trend, 0, 'on laisse 8 s pour changer'); assert.equal(at(640, 12).trend, -1);
});
test('bulle : arrêt, pause, fin', () => {
  assert.equal(at(0, 0, { moved: false }).title, 'Démarre le tapis'); assert.equal(at(50, 0).title, 'Pause automatique'); assert.equal(at(50, 7, { paused: true }).title, 'En pause'); assert.equal(at(plan.total, 5).title, 'Séance terminée');
});
test('liens des applis', () => {
  const n = APPS[0]; assert.equal(appLink(n, false), 'https://www.netflix.com/browse'); assert.equal(appLink(n, true), 'intent://www.netflix.com/browse#Intent;scheme=https;package=com.netflix.mediaclient;end'); assert.equal(appLink(APPS.at(-1), true), null);
});
test('temps caché : revient au toucher, à l’arrêt, en pause et à 5 s de la fin', () => {
  const h = (o) => timeHidden({ on: true, left: 20, speed: 8, paused: false, now: 9000, peek: 0, ...o });
  assert.equal(h(), true); for (const o of [{ on: false }, { left: 5 }, { speed: 0 }, { paused: true }, { peek: 9500 }]) assert.equal(h(o), false, JSON.stringify(o));
  const s = at(610, 7.2, { hide: true }); assert.equal(s.big, ''); assert.equal(s.time, null); assert.ok(Math.abs(s.rest - 2 / 3) < 1e-9, 'le trait reste visible'); assert.equal(s.title, 'Vite'); assert.equal(s.target, 12);
});
