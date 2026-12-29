// L'appli Android de bout en bout, sans tablette : treadmill.js → natif.js → le vrai Bluetooth.java → un tapis simulé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { relier, bluetooth, bandeau, Bandeaux } from '../public/js/natif.js';
import { Treadmill } from '../public/js/treadmill.js';
import { bubbleState } from '../public/js/stream.js';
import { WORKOUTS, build, stepAt } from '../public/js/workouts.js';

const JDK = process.env.JDK ?? 'C:/Program Files/Android/openjdk/jdk-21.0.8', rac = fileURLToPath(new URL('../android/', import.meta.url)), skip = !existsSync(JDK) && 'JDK absent';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, quoi) => { for (let t = 0; t < ms; t += 25) { if (f()) return; await wait(25); } assert.fail('délai dépassé : ' + quoi); };

for (const sdk of [30, 34]) test(`tapis par l’appli, Android ${sdk === 30 ? 11 : 14}`, { skip }, async () => {
  const out = mkdtempSync(join(tmpdir(), 'foulee-')), faux = join(rac, 'test/faux');
  const src = [...readdirSync(faux, { recursive: true }).filter((f) => f.endsWith('.java')).map((f) => join(faux, f)), join(rac, 'test/src/Banc.java'), ...['Bluetooth', 'Reponse'].map((f) => join(rac, `appli/src/fr/foulee/app/${f}.java`))];
  const c = spawnSync(JDK + '/bin/javac', ['-encoding', 'UTF-8', '-nowarn', '-d', out, ...src], { encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr);
  const p = spawn(JDK + '/bin/java', [`-Dsdk=${sdk}`, '-cp', out, 'fr.foulee.app.Banc']); let err = ''; p.stderr.on('data', (d) => { err += d; });
  try {
    const monde = {}, n = relier({ appel: (id, cmd, a) => p.stdin.write(`${id}\t${cmd}\t${a}\n`) }, monde); createInterface({ input: p.stdout }).on('line', (l) => monde.__natif(JSON.parse(l)));
    const vus = [], bt = bluetooth(n, ({ voir }) => new Promise((ok) => voir((d) => { vus.push(d.a); if (d.nom === 'X-Trail 500') ok(d); })));
    const d = await bt.requestDevice({ acceptAllDevices: true }); assert.equal(d.name, 'X-Trail 500');
    const t = new Treadmill(); await t.connect(d, { pause: 60, ftmsWait: 300 });
    await until(() => t.state === 'ready', 3000, 'données du tapis'); assert.equal(t.protocol, 'FitShow'); assert.equal(t.speed, 6); assert.equal(t.incline, 1); assert.ok(t.canControl);
    assert.deepEqual((await n.appel('test.liens'))[0], 3, 'deux liaisons coupées, la troisième tient');
    assert.ok(t.target({ speed: 7.5, incline: 3 })); await until(() => t.speed === 7.5 && t.incline === 3, 2000, 'consigne suivie');
    await n.appel('test.coupure'); await until(() => t.state === 'connecting', 1000, 'coupure vue'); await until(() => t.state === 'ready' && t.liveSpeed === 7.5, 12000, 'reconnexion');
    t.stop(); await until(() => t.speed === 0, 2000, 'arrêt'); t.disconnect(); await wait(700); assert.deepEqual((await n.appel('test.liens'))[1], 0, 'toutes les liaisons sont refermées'); assert.equal(err, '');
  } finally { p.kill(); await wait(200); rmSync(out, { recursive: true, force: true }); }
});
test('annuler le choix ne montre pas d’erreur', async () => {
  const cmds = [], monde = {}, n = relier({ appel: (id, cmd) => { cmds.push(cmd); if (id) queueMicrotask(() => monde.__natif({ id, ok: true, v: true })); } }, monde);
  await assert.rejects(bluetooth(n, async () => null).requestDevice({}), { name: 'NotFoundError' }); assert.equal(cmds.at(-1), 'ble.finir');
});
test('bandeaux : textes, ouverture, tapis perdu', async () => {
  const plan = build(WORKOUTS.find((w) => w.id === 'cotes'), { vma: 12, maxSpeed: 14 }), etat = (time, o = {}) => bubbleState({ plan, at: stepAt(plan, time), time, dist: 1520, speed: 8.2, hr: 0, moved: true, ...o });
  assert.deepEqual(bandeau(etat(620)), { titre: 'Montée', reste: '0:40', but: '8,2 km/h  ·  pente 7', petit: 'Ensuite', suite: 'Récup, 5,8 km/h  ·  1:30', ton: '#9a6be0', cache: false, fait: .667, vitesse: '8,2', ecart: 0, km: '1,52', duree: '10:20', bpm: '' });
  assert.equal(bandeau(etat(620, { speed: 0, lost: true })).titre, 'Tapis déconnecté'); assert.equal(bandeau(etat(plan.total)).but, ''); assert.equal(bandeau(etat(657)).petit, 'Dans 3 s'); assert.equal(bandeau(etat(620, { hide: true })).cache, true); assert.equal(bandeau(etat(657, { paused: true })).petit, 'Ensuite');
  assert.equal(etat(620, { speed: 6 }).trend, 1); assert.equal(etat(620, { speed: 6, auto: true }).trend, 0, 'rien à demander quand le tapis change seul');
  const cmds = [], monde = {}, n = relier({ appel: (id, cmd) => { cmds.push(cmd); if (id) queueMicrotask(() => monde.__natif({ id, ok: true, v: true })); } }, monde), b = new Bandeaux(n);
  b.prepare(etat(0)); await b.show(); b.update(etat(1)); assert.equal(cmds.includes('bandeaux.etat'), false, 'rien avant l’ouverture'); monde.__natif({ ev: 'bandeaux', v: true }); b.update(etat(2)); assert.equal(cmds.at(-1), 'bandeaux.etat'); b.close(); assert.equal(b.open, false);
});
