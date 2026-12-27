import test from 'node:test';
import assert from 'node:assert/strict';
import { fill, resumeAt, keepPlace, exportAll, importAll } from '../public/js/profiles.js';
const base = { settings: { name: 'Coureur', weight: 70 }, look: {}, routes: ['lac', 'parc_tout'] };

test('la place est gardée, propre à chaque profil, et la boucle repart de zéro', () => {
  const a = fill({ id: 'a' }, base), b = fill({ id: 'b' }, base), L = 33550; assert.deepEqual(resumeAt(a, 'parc_tout', L), { at: 0, laps: 0 });
  keepPlace(a, 'parc_tout', resumeAt(a, 'parc_tout', L), 5200, L); assert.equal(resumeAt(a, 'parc_tout', L).at, 5200); assert.equal(resumeAt(b, 'parc_tout', L).at, 0);
  const from = resumeAt(a, 'parc_tout', L); for (const d of [10, 900, 3000]) keepPlace(a, 'parc_tout', from, d, L); assert.equal(resumeAt(a, 'parc_tout', L).at, 8200); // plusieurs sauvegardes dans une même course
  keepPlace(a, 'parc_tout', resumeAt(a, 'parc_tout', L), 26000, L); assert.deepEqual(resumeAt(a, 'parc_tout', L), { at: 650, laps: 1 });
});
test('sauvegarde abîmée : on repart du début', () => { for (const at of [-5, NaN, 'x', 1e9, null]) assert.equal(resumeAt({ resume: { parc_tout: { at } } }, 'parc_tout', 33550).at, 0); assert.equal(resumeAt({}, 'parc_tout', 33550).at, 0); });
test('les anciens parcours du parc mènent au nouveau', () => { for (const r of ['parc_tour', 'parc_lac', 'parc_jardin']) assert.equal(fill({ route: r }, base).route, 'parc_tout'); assert.equal(fill({ route: 'inconnu' }, base).route, 'lac'); });
test('la place suit le profil vers un autre appareil', () => { const a = fill({ id: 'a' }, base); keepPlace(a, 'parc_tout', { at: 0, laps: 2 }, 1234, 33550); assert.deepEqual(importAll(exportAll({ profiles: [a] }), base)[0].resume, { parc_tout: { at: 1234, laps: 2 } }); });
