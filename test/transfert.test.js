import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/js/profiles.js';
const base = { settings: { name: 'Coureur', weight: 70, vma: 12, maxSpeed: 14, autoIncline: false, autoSpeed: false, difficulty: 50, quality: 'legere', bots: true, sound: true }, look: { top: '#0f7a5f', body: undefined }, routes: ['lac', 'plaine'] };
const course = (start) => ({ title: 'Lac', start, time: 600, dist: 1500, climb: 3, kcal: 90, avgHr: 0, maxHr: 0 });
const magasin = () => ({ version: 2, last: 'pa', profiles: [P.fill({ id: 'pa', settings: { name: 'Zoé', vma: 14.5, autoSpeed: true }, look: { body: 'femme' }, history: [course(3e12), course(2e12)], custom: [{ id: 'perso-1', name: 'Moi', text: '', kmh: true, steps: [[60, 8, 0, 'Vite']], blocks: [{ n: 1, a: [1, 8, 0], b: null }] }] }, base)] });
test('transfert : aller-retour, puis second envoi sans doublon', async () => {
  const code = await P.pack(P.exportAll(magasin())); assert.match(code, /^[\w-]+$/);
  const l = P.importAll(await P.unpack(code), base), ici = { version: 2, last: null, profiles: [] };
  assert.deepEqual(P.merge(ici, l), { profiles: 1, runs: 2 }); const p = ici.profiles[0]; assert.equal(p.settings.name, 'Zoé'); assert.equal(p.settings.vma, 14.5); assert.equal(p.look.body, 'femme'); assert.equal(p.custom[0].steps[0][3], 'Vite');
  assert.equal(p.settings.autoSpeed, false, 'la vitesse automatique ne se transfère pas');
  p.settings.weight = 61; const m = magasin(); m.profiles[0].history.unshift(course(4e12)); assert.deepEqual(P.merge(ici, P.importAll(P.exportAll(m), base)), { profiles: 0, runs: 1 });
  assert.equal(ici.profiles.length, 1); assert.equal(p.history.length, 3); assert.equal(p.history[0].start, 4e12); assert.equal(p.settings.weight, 61); assert.equal(p.custom.length, 1);
});
test('transfert : données piégées nettoyées', () => {
  const x = '"><img src=x onerror=alert(1)>', l = P.importAll(JSON.stringify({ app: 'foulee-profils', profiles: [{ id: x }, null, { id: 'ok', color: x, route: x, settings: { name: x, vma: x, maxSpeed: 99, quality: x, weight: null }, look: { top: x, [x]: 'a' }, history: [{ start: x }, { ...course(1), dist: x }], custom: [{ id: x, steps: [] }, { id: 'c', name: 5, steps: [[x, x, x, x]], blocks: [{ n: x, a: [x], b: x }] }] }] }), base);
  assert.equal(l.length, 1); const p = l[0], { name, ...reste } = p.settings; assert.ok(name.length <= 24); assert.equal(p.settings.maxSpeed, 16); assert.equal(p.settings.vma, 12); assert.equal(p.route, 'lac'); assert.equal(p.look.top, '#0f7a5f');
  p.custom[0].steps[0].pop(); assert.equal(JSON.stringify([reste, p.look, p.color, p.route, p.history, p.custom]).includes('<'), false);
  assert.throws(() => P.importAll('{}', base), /aucun profil/); assert.throws(() => P.importAll('pas du json', base), /aucun profil/);
});
