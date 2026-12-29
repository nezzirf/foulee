import * as P from './protocol.js';
import { every, sleep } from './clock.js';

const FTMS = 0x1826, FITSHOW = 0xfff0, HEART = 0x180d;
const uuid = (n) => `0000${n.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;
export const STALE_MS = 4000;
const TRIES = 4;
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('pas de réponse')), ms); })]).finally(() => clearTimeout(t)); };

/** Beaucoup de modules coupent la liaison juste après l'avoir acceptée : on insiste avant d'abandonner. */
async function insist(device, open, { alive, say, pause }) {
  let err;
  for (let i = 1; i <= TRIES && alive(); i++) {
    try {
      await open();
      if (device.gatt.connected === false) throw new Error('liaison coupée');
      return true;
    } catch (e) {
      err = e;
      if (!alive()) return false;
      say(`Essai ${i}/${TRIES} : ${e.message}`);
      if (e.fatal) throw e;
      device.gatt.disconnect();
      if (i < TRIES) await sleep(pause * i);
    }
  }
  if (!alive()) return false;
  throw Object.assign(new Error('le lien avec le tapis ne tient pas. Le plus souvent, le signal est trop faible : rapproche l’appareil du tapis. Ferme aussi Kinomap sur le téléphone.'), { cause: err });
}

class Device extends EventTarget {
  state = 'off'; name = ''; log = [];
  say(t) { this.log.push(`${new Date().toLocaleTimeString('fr-FR')}  ${t}`); if (this.log.length > 200) this.log.shift(); this.emit(); }
  emit() { this.dispatchEvent(new Event('change')); }
  set(state) { this.state = state; this.emit(); }
}

export class Treadmill extends Device {
  protocol = null; speed = 0; incline = 0; running = false; lastPacket = 0; speedChangedAt = 0;
  maxSpeed = 16; minSpeed = 1; maxIncline = 15; safety = false; canControl = false;
  #queue = Promise.resolve(); #poll = null; #buf = []; #wanted = false; #device = null; #cp = null; #write = null; #opening = false;

  get connected() { return this.state === 'ready' || this.state === 'waiting'; }
  get fresh() { return performance.now() - this.lastPacket < STALE_MS; }
  get liveSpeed() { return this.connected && this.fresh ? this.speed : 0; }

  async choose() {
    const d = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [FTMS, FITSHOW, 0x180a] });
    if (this.#device) this.disconnect();
    await this.connect(d);
  }
  async connect(device, { ftmsWait = 4000, pause = 700 } = {}) {
    this.#device = device; this.#wanted = true; this.name = device.name || 'Tapis sans nom';
    device.addEventListener('gattserverdisconnected', this.#lost);
    this.say(`Version 3 · Appareil choisi : ${this.name}`);
    try { await this.#insist(device, ftmsWait, pause); } catch (e) { this.say(`Échec : ${e.message}`); if (this.#device === device) this.disconnect(); throw e; }
  }
  async #insist(device, ftmsWait = 4000, pause = 700) {
    this.#opening = true;
    try { return await insist(device, () => this.#open(ftmsWait), { alive: () => this.#wanted && this.#device === device, say: (t) => this.say(t), pause }); }
    finally { if (this.#device === device || !this.#device) this.#opening = false; }
  }
  async #open(ftmsWait) {
    this.set('connecting'); this.#poll?.(); this.#cp = this.#write = null; this.#queue = Promise.resolve();
    const gatt = await limit(this.#device.gatt.connect(), 12000);
    const t0 = performance.now(); this.say('Liaison ouverte, lecture des services…');
    const services = await limit(gatt.getPrimaryServices(), 30000).catch((e) => { throw new Error(`${e.message} (après ${Math.round(performance.now() - t0)} ms)`); });
    this.say('Services : ' + services.map((s) => s.uuid.slice(4, 8)).join(', '));
    const find = (n) => services.find((s) => s.uuid === uuid(n));
    this.protocol = null; this.canControl = false; this.lastPacket = 0;
    if (find(FTMS) && await this.#openFtms(find(FTMS), find(FITSHOW) ? ftmsWait : 0)) return;
    if (find(FITSHOW)) return this.#openFitshow(find(FITSHOW));
    throw Object.assign(new Error("cet appareil ne propose ni FTMS ni FitShow. Vérifie que tu as choisi le tapis."), { fatal: true });
  }

  async #openFtms(svc, wait) {
    const data = await svc.getCharacteristic(0x2acd).catch(() => null);
    if (!data) return false;
    const onData = (e) => {
      const m = P.parseFtmsTreadmill(e.target.value);
      this.#raw(e.target.value);
      this.#metrics({ speed: m.speed ?? this.speed, incline: m.incline ?? this.incline });
    };
    data.addEventListener('characteristicvaluechanged', onData);
    await data.startNotifications();
    this.protocol = 'FTMS'; this.set('waiting');
    // Certains modules exposent FTMS sans l'alimenter : dans ce cas on passe à FitShow.
    if (wait) {
      for (let t = 0; t < wait && !this.lastPacket; t += 100) await sleep(100);
      if (!this.lastPacket) {
        this.say('FTMS muet, essai de FitShow');
        data.removeEventListener('characteristicvaluechanged', onData);
        await data.stopNotifications().catch(() => {});
        return false;
      }
    }
    try {
      const cp = await svc.getCharacteristic(0x2ad9);
      cp.addEventListener('characteristicvaluechanged', (e) => {
        const v = e.target.value;
        this.say('Réponse : ' + P.hex(v));
        if (v.byteLength >= 3 && v.getUint8(0) === 0x80 && v.getUint8(1) === 0) { this.canControl = v.getUint8(2) === 1; this.emit(); }
      });
      await cp.startNotifications();
      this.#cp = cp;
      await this.#send(cp, P.ftmsRequestControl());
    } catch (e) { this.say('Contrôle indisponible : ' + e.message); }
    return true;
  }

  async #openFitshow(svc) {
    const notify = await svc.getCharacteristic(0xfff1), write = await svc.getCharacteristic(0xfff2);
    this.#buf = [];
    notify.addEventListener('characteristicvaluechanged', (e) => {
      const v = e.target.value;
      this.#raw(v);
      const bytes = [...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)];
      // Une trame peut arriver en plusieurs morceaux.
      let p = P.fitshowPayload(bytes);
      if (!p) { this.#buf.push(...bytes); p = P.fitshowPayload(this.#buf); if (!p) { if (this.#buf.length > 60) this.#buf = []; return; } }
      this.#buf = [];
      this.#fitshow(P.parseFitshow(p));
    });
    await notify.startNotifications();
    this.protocol = 'FitShow'; this.#write = write; this.set('waiting');
    for (const c of [P.fsUser(this.userWeight ?? 70), P.FS_INFO_SPEED, P.FS_INFO_INCLINE]) {
      await this.#send(write, P.fitshowFrame(c)); await sleep(150);
    }
    this.#poll?.();
    let busy = false;
    this.#poll = every(500, async () => {
      if (busy) return; busy = true;
      await this.#send(write, P.fitshowFrame(P.FS_STATUS), true); busy = false;
    });
  }
  #fitshow(m) {
    if (m.type === 'speedRange' && m.max > 0) { this.maxSpeed = m.max; this.minSpeed = m.min; this.canControl = true; this.emit(); }
    if (m.type === 'inclineRange') { this.maxIncline = m.max; this.emit(); }
    if (m.type === 'status') { this.safety = !!m.safety; this.#metrics({ speed: m.speed, incline: m.incline ?? this.incline }); }
  }

  #metrics({ speed, incline }) {
    const now = performance.now();
    if (Math.abs(speed - this.speed) > 0.04) this.speedChangedAt = now;
    this.speed = speed; this.incline = incline; this.running = speed > 0.4; this.lastPacket = now;
    if (this.state !== 'ready') this.set('ready'); else this.emit();
  }
  #lastRaw = '';
  #raw(v) { const h = P.hex(v); if (h !== this.#lastRaw) { this.#lastRaw = h; this.say('← ' + h); } }
  #send(ch, bytes, quiet) {
    if (!quiet) this.say('→ ' + P.hex(bytes));
    this.#queue = this.#queue.then(() => (ch.properties?.writeWithoutResponse && !ch.properties.write
      ? ch.writeValueWithoutResponse(bytes) : ch.writeValueWithResponse(bytes))).catch((e) => { if (!quiet) this.say('Écriture refusée : ' + e.message); });
    return this.#queue;
  }

  /** Consigne vitesse et/ou pente. Ne démarre jamais un tapis à l'arrêt. */
  target({ speed, incline }) {
    if (!this.connected || !this.canControl || !this.fresh || !this.running) return false;
    if (speed != null) speed = Math.min(this.maxSpeed, Math.max(this.minSpeed, speed));
    if (incline != null) incline = Math.min(this.maxIncline, Math.max(0, Math.round(incline)));
    if (this.protocol === 'FitShow') {
      // Une seule trame porte les deux valeurs : on renvoie la valeur actuelle pour celle qu'on ne change pas.
      this.#send(this.#write, P.fitshowFrame(P.fsTarget(speed ?? this.speed, incline ?? this.incline)));
    } else {
      if (speed != null) this.#send(this.#cp, P.ftmsSpeed(speed));
      if (incline != null) this.#send(this.#cp, P.ftmsIncline(incline));
    }
    return true;
  }
  stop() {
    if (!this.connected) return;
    if (this.protocol === 'FitShow') this.#send(this.#write, P.fitshowFrame(P.FS_STOP));
    else if (this.#cp) this.#send(this.#cp, P.ftmsStop());
  }

  #lost = async () => {
    this.#poll?.(); this.speed = 0; this.running = false;
    if (!this.#wanted || this.#opening) return; // pendant l'ouverture, c'est insist() qui relance
    this.say('Connexion perdue');
    const d = this.#device; this.set('connecting');
    try { if (await this.#insist(d)) this.say('Reconnecté'); } catch (e) { this.say('Abandon : ' + e.message); if (this.#device === d) this.disconnect(); }
  };
  disconnect() {
    this.#wanted = false; this.#poll?.();
    this.#device?.removeEventListener('gattserverdisconnected', this.#lost);
    this.#device?.gatt?.disconnect(); this.#device = null; this.#cp = null; this.#write = null;
    this.speed = 0; this.running = false; this.canControl = false; this.protocol = null; this.set('off');
  }
}

export class HeartBelt extends Device {
  hr = 0; lastPacket = 0; #device = null;
  get connected() { return this.state === 'ready'; }
  get live() { return this.connected && performance.now() - this.lastPacket < 6000 ? this.hr : 0; }
  async choose() {
    const d = await navigator.bluetooth.requestDevice({ filters: [{ services: [HEART] }] });
    this.disconnect(); this.#device = d; this.name = d.name || 'Capteur cardio'; this.set('connecting');
    try { await insist(d, () => this.#open(), { alive: () => this.#device === d, say: (t) => this.say(t), pause: 700 }); } catch (e) { if (this.#device === d) this.disconnect(); throw e; }
    if (this.#device !== d) return;
    d.addEventListener('gattserverdisconnected', this.#lost);
  }
  async #open() {
    const g = await this.#device.gatt.connect();
    const c = await (await g.getPrimaryService(HEART)).getCharacteristic(0x2a37);
    c.addEventListener('characteristicvaluechanged', (e) => { this.hr = P.parseHeartRate(e.target.value); this.lastPacket = performance.now(); this.emit(); });
    await c.startNotifications(); this.set('ready');
  }
  #lost = async () => {
    const d = this.#device;
    for (let i = 1; i <= 5 && this.#device === d && d; i++) {
      this.set('connecting'); await sleep(i * 1000);
      if (this.#device !== d) return;
      try { await this.#open(); return; } catch { /* essai suivant */ }
    }
    if (this.#device === d) this.disconnect();
  };
  disconnect() { const d = this.#device; this.#device = null; d?.removeEventListener('gattserverdisconnected', this.#lost); d?.gatt?.disconnect(); this.hr = 0; this.set('off'); }
}

/** Tapis simulé, pour essayer l'app sans matériel. */
export class SimTreadmill {
  speed = 0; incline = 0; wanted = 0;
  tick(dt) { const d = this.wanted - this.speed; this.speed += Math.sign(d) * Math.min(Math.abs(d), dt * 1.5); }
  nudge(d) { this.wanted = Math.min(16, Math.max(0, Math.round((this.wanted + d) * 10) / 10)); if (this.wanted < 1) this.wanted = d > 0 ? 1 : 0; }
}

/**
 * Pilote automatique du tapis. Règles de sécurité :
 *  - jamais de commande si le tapis est à l'arrêt, muet, ou si la course est en pause ;
 *  - accélération limitée à 0,5 km/h par seconde ;
 *  - bloc progressif (ramp : +1 monte, -1 descend) : petites consignes espacées d'au moins 3 s ;
 *  - si tu changes la vitesse sur la console, l'app te laisse la main jusqu'au bloc suivant.
 */
export class Pilot {
  lastSpeed = null; sentAt = -1e9; inclineAt = -1e9; lastIncline = null; override = false; block = null; #ext = null;
  tick(now, tm, { speed = null, incline = null, block = null, cap = 16, ramp = 0 }) {
    if (block !== this.block) { this.block = block; this.override = false; this.lastSpeed = null; this.#ext = null; }
    if (!tm.connected || !tm.canControl || !tm.fresh || !tm.running) { this.lastSpeed = null; this.lastIncline = null; this.#ext = null; return; }
    if (this.lastSpeed != null && now - this.sentAt > 6000 && Math.abs(tm.speed - this.lastSpeed) > 0.35) this.override = true;
    // En progressif, les consignes se suivent de trop près pour la règle ci-dessus. Une fois le tapis calé sur la consigne,
    // une vitesse qui repart à contresens ou qui la dépasse ne peut venir que de la console.
    if (ramp && speed != null && this.lastSpeed != null && !this.override) {
      if (this.#ext == null) { if (Math.abs(this.lastSpeed - Math.min(speed, cap)) <= 0.35 && Math.abs(tm.speed - this.lastSpeed) <= 0.35) this.#ext = tm.speed; }
      else {
        this.#ext = ramp > 0 ? Math.max(this.#ext, tm.speed) : Math.min(this.#ext, tm.speed);
        if ((this.#ext - tm.speed) * ramp > 0.45 || (tm.speed - this.lastSpeed) * ramp > 0.45) this.override = true;
      }
    }
    const cmd = {};
    const goal = Math.min(speed ?? 0, cap), from = this.lastSpeed ?? tm.speed;
    if (speed != null && !this.override && now - this.sentAt >= (ramp && Math.abs(goal - from) < 0.4 ? 3000 : 1000)) {
      const next = Math.round((from + Math.max(-1, Math.min(0.5, goal - from))) * 10) / 10;
      if (Math.abs(next - from) > 0.04) { cmd.speed = next; this.lastSpeed = next; this.sentAt = now; }
      else this.lastSpeed ??= from;
    }
    // La trame FitShow de pente contient aussi la vitesse : on attend qu'elle soit stable pour ne pas contrer la console.
    const steady = now - tm.speedChangedAt > 3000 || cmd.speed != null;
    if (incline != null && steady && now - this.inclineAt >= 4000) {
      const goal = Math.min(tm.maxIncline, Math.max(0, Math.round(incline)));
      if (goal !== this.lastIncline && goal !== Math.round(tm.incline)) { cmd.incline = goal; this.lastIncline = goal; this.inclineAt = now; }
      else if (goal === Math.round(tm.incline)) this.lastIncline = goal;
    }
    if (cmd.speed != null || cmd.incline != null) tm.target(cmd);
  }
}
