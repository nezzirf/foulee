import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/js/protocol.js';
import { Treadmill, Pilot } from '../public/js/treadmill.js';

const uuid = (n) => `0000${n.toString(16)}-0000-1000-8000-00805f9b34fb`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
class Char extends EventTarget {
  properties = { write: true }; writes = [];
  constructor(onWrite) { super(); this.onWrite = onWrite; }
  async startNotifications() {} async stopNotifications() {}
  async writeValueWithResponse(b) { this.writes.push([...b]); this.onWrite?.([...b]); }
  push(bytes) { this.value = new DataView(new Uint8Array(bytes).buffer); this.dispatchEvent(new Event('characteristicvaluechanged')); }
}
function fakeDevice(services) {
  const d = new EventTarget(); d.name = 'FS-TEST';
  const list = Object.entries(services).map(([id, chars]) => ({ uuid: uuid(+id), getCharacteristic: async (c) => { if (!chars[c]) throw new Error('absent'); return chars[c]; } }));
  d.gatt = { connect: async () => ({ getPrimaryServices: async () => list }), disconnect() {} };
  return d;
}
const statusFrame = (kmh, inc, running = true) => [...P.fitshowFrame([0x51, running ? 3 : 4, kmh * 10, inc, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])];

test('trame FitShow : somme de contrôle et aller-retour', () => {
  assert.deepEqual([...P.fitshowFrame([0x51])], [2, 0x51, 0x51, 3]);
  assert.deepEqual([...P.fitshowPayload(P.fitshowFrame(P.fsTarget(12.3, 4)))], [0x53, 2, 123, 4]);
  assert.equal(P.fitshowPayload([2, 0x51, 0x50, 3]), null);
});
test('trame FTMS : vitesse et pente', () => {
  const dv = new DataView(new ArrayBuffer(11));
  dv.setUint16(0, 0x000c, true); dv.setUint16(2, 1050, true); dv.setInt16(7, 35, true);
  assert.deepEqual(P.parseFtmsTreadmill(dv), { speed: 10.5, incline: 3.5 });
  assert.deepEqual([...P.ftmsSpeed(10.5)], [2, 0x1a, 4]);
});
test('connexion FitShow : lecture, consigne, arrêt', async () => {
  const n = new Char(); let running = false;
  const w = new Char((b) => {
    if (b[1] === 0x50 && b[2] === 2) n.push(P.fitshowFrame([0x50, 2, 160, 10, 0]));
    if (b[1] === 0x50 && b[2] === 3) n.push(P.fitshowFrame([0x50, 3, 15, 0, 0]));
    if (b[1] === 0x51) { const f = statusFrame(8, 2, running); n.push(f.slice(0, 7)); n.push(f.slice(7)); } // trame coupée en deux
  });
  const t = new Treadmill();
  await t.connect(fakeDevice({ [0xfff0]: { [0xfff1]: n, [0xfff2]: w } }));
  await wait(700);
  assert.equal(t.protocol, 'FitShow'); assert.equal(t.maxSpeed, 16); assert.equal(t.speed, 0);
  assert.equal(t.target({ speed: 10 }), false, 'aucune commande à l’arrêt');
  running = true; await wait(600);
  assert.equal(t.speed, 8); assert.equal(t.incline, 2);
  t.target({ incline: 5 }); await wait(20);
  assert.deepEqual(w.writes.filter((b) => b[1] === 0x53 && b[2] === 2).at(-1).slice(1, 5), [0x53, 2, 80, 5]);
  t.stop(); await wait(20);
  assert.deepEqual(w.writes.filter((b) => b[1] === 0x53).at(-1).slice(1, 3), [0x53, 3]);
  t.disconnect();
});
test('liaison coupée juste après la connexion : l’app réessaie seule', async () => {
  const n = new Char(), w = new Char((b) => { if (b[1] === 0x51) n.push(statusFrame(7, 1)); });
  const d = fakeDevice({ [0xfff0]: { [0xfff1]: n, [0xfff2]: w } }), ok = d.gatt.connect; let tries = 0;
  d.gatt.connect = async () => (++tries < 4 ? { getPrimaryServices: async () => { d.dispatchEvent(new Event('gattserverdisconnected')); throw new Error('GATT Server is disconnected. Cannot retrieve services.'); } } : ok());
  const t = new Treadmill();
  await t.connect(d, { pause: 10 }); await wait(700);
  assert.equal(tries, 4); assert.equal(t.state, 'ready'); assert.equal(t.speed, 7);
  t.disconnect();
});
test('liaison toujours coupée : message clair, puis arrêt propre', async () => {
  const d = fakeDevice({}); let tries = 0;
  d.gatt.connect = async () => { tries++; throw new Error('GATT Server is disconnected'); };
  const t = new Treadmill();
  await assert.rejects(t.connect(d, { pause: 5 }), /signal est trop faible/);
  assert.equal(tries, 4); assert.equal(t.state, 'off');
});
test('annulation pendant les essais : pas de nouvel essai ni d’erreur', async () => {
  const d = fakeDevice({}); let tries = 0;
  d.gatt.connect = async () => { tries++; throw new Error('coupé'); };
  const t = new Treadmill(), p = t.connect(d, { pause: 50 }); await wait(20); t.disconnect(); await p;
  assert.equal(tries, 1); assert.equal(t.state, 'off');
});
test('FTMS muet : bascule sur FitShow', async () => {
  const n = new Char(), w = new Char((b) => { if (b[1] === 0x51) n.push(statusFrame(6, 0)); });
  const t = new Treadmill();
  await t.connect(fakeDevice({ [0x1826]: { [0x2acd]: new Char() }, [0xfff0]: { [0xfff1]: n, [0xfff2]: w } }), { ftmsWait: 200 });
  await wait(700);
  assert.equal(t.protocol, 'FitShow'); assert.equal(t.speed, 6); t.disconnect();
});
test('connexion FTMS : contrôle accordé puis consigne', async () => {
  const d = new Char(), cp = new Char((b) => cp.push([0x80, b[0], 1]));
  const t = new Treadmill();
  await t.connect(fakeDevice({ [0x1826]: { [0x2acd]: d, [0x2ad9]: cp } }));
  d.push([0, 0, 0xe8, 3]);
  assert.equal(t.speed, 10); assert.equal(t.canControl, true);
  t.target({ speed: 12, incline: 3 }); await wait(20);
  assert.deepEqual(cp.writes.slice(-2), [[2, 0xb0, 4], [3, 30, 0]]); t.disconnect();
});
test('pilote : rampe douce, plafond, reprise en main', () => {
  const sent = [], tm = { connected: true, canControl: true, fresh: true, running: true, speed: 6, incline: 0, maxIncline: 15, speedChangedAt: 0, target: (c) => sent.push(c) };
  const p = new Pilot(); let now = 10000;
  for (let i = 0; i < 30; i++) { p.tick(now, tm, { speed: 14, block: 1, cap: 9 }); if (sent.length) tm.speed = sent.at(-1).speed; now += 1000; }
  const v = sent.map((s) => s.speed);
  assert.equal(v[0], 6.5); assert.equal(v.at(-1), 9);
  tm.speed = 5; const count = sent.length;
  for (let i = 0; i < 10; i++) { p.tick(now, tm, { speed: 14, block: 1, cap: 9 }); now += 1000; }
  assert.equal(p.override, true); assert.equal(sent.length, count);
  p.tick(now, tm, { speed: 7, block: 2, cap: 9 }); assert.equal(sent.at(-1).speed, 5.5);
  tm.running = false; const c2 = sent.length; p.tick(now + 5000, tm, { speed: 7, incline: 4, block: 2 }); assert.equal(sent.length, c2);
});
