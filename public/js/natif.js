// Lien avec l'appli Android (dossier android/appli) : bandeaux par-dessus une vidéo, Bluetooth, fichiers.
// Dans un navigateur ordinaire, `natif` vaut null et rien ne change.
import { fmtNum, fmtTime } from './session.js';
import { span } from './workouts.js';

export function relier(pont, monde = globalThis) {
  const attente = new Map(), bus = new EventTarget(); let n = Math.floor(Math.random() * 1e8) + 1; // une page rechargée ne lit pas les réponses de l'ancienne
  monde.__natif = (m) => {
    if (m.id) { const a = attente.get(m.id); attente.delete(m.id); if (a) m.ok ? a.ok(m.v) : a.no(new Error(m.err)); }
    else bus.dispatchEvent(Object.assign(new Event(m.ev), { d: m }));
  };
  return {
    bus, on: (ev, f) => bus.addEventListener(ev, (e) => f(e.d.v, e.d)),
    dire: (cmd, a = {}) => pont.appel(0, cmd, JSON.stringify(a)),
    appel: (cmd, a = {}) => new Promise((ok, no) => { attente.set(++n, { ok, no }); pont.appel(n, cmd, JSON.stringify(a)); }),
  };
}

const uuid = (u) => typeof u === 'number' ? `0000${u.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb` : u.toLowerCase();
const hexa = (b) => [...new Uint8Array(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength)].map((x) => x.toString(16).padStart(2, '0')).join('');
const vue = (t) => new DataView(Uint8Array.from(t.match(/../g) ?? [], (x) => parseInt(x, 16)).buffer);
const absent = () => Object.assign(new Error('absent'), { name: 'NotFoundError' });

class Carac extends EventTarget {
  value = null; #n; #q;
  constructor(n, q, u, p) { super(); this.#n = n; this.#q = { ...q, c: u }; this.uuid = u; this.properties = { read: !!(p & 2), writeWithoutResponse: !!(p & 4), write: !!(p & 8), notify: !!(p & 16), indicate: !!(p & 32) }; }
  async startNotifications() { await this.#n.appel('ble.abonner', { ...this.#q, on: true }); return this; }
  async stopNotifications() { await this.#n.appel('ble.abonner', { ...this.#q, on: false }); return this; }
  writeValueWithResponse(b) { return this.#n.appel('ble.ecrire', { ...this.#q, v: hexa(b), rep: true }); }
  writeValueWithoutResponse(b) { return this.#n.appel('ble.ecrire', { ...this.#q, v: hexa(b), rep: false }); }
}
class Appareil extends EventTarget {
  constructor(n, a, name) {
    super(); this.id = a; this.name = name; let cars = new Map();
    const coupe = () => { if (!gatt.connected) return; gatt.connected = false; cars = new Map(); this.dispatchEvent(new Event('gattserverdisconnected')); };
    const gatt = this.gatt = {
      connected: false,
      connect: async () => { await n.appel('ble.connecter', { a }); gatt.connected = true; return gatt; },
      disconnect: () => { n.dire('ble.couper', { a }); coupe(); },
      getPrimaryServices: async () => {
        const l = await n.appel('ble.services', { a }); cars = new Map();
        return l.map((s) => {
          const m = new Map(); for (const c of s.c) if (!m.has(c.u)) { const x = new Carac(n, { a, s: s.u }, c.u, c.p); m.set(c.u, x); cars.set(s.u + c.u, x); }
          return { uuid: s.u, getCharacteristic: async (u) => m.get(uuid(u)) ?? Promise.reject(absent()) };
        });
      },
      getPrimaryService: async (u) => (await gatt.getPrimaryServices()).find((s) => s.uuid === uuid(u)) ?? Promise.reject(absent()),
    };
    n.on('perdu', (_, d) => { if (d.a === a) coupe(); });
    n.on('valeur', (_, d) => { const c = d.a === a && cars.get(d.s + d.c); if (c) { c.value = vue(d.v); c.dispatchEvent(new Event('characteristicvaluechanged')); } });
  }
}
/** Même mode d'emploi que navigator.bluetooth. choisir({ voir, services }) affiche la liste et rend l'appareil touché, ou null. */
export function bluetooth(n, choisir) {
  const connus = new Map(); let suivre = null;
  n.on('vu', (_, d) => suivre?.(d)); n.on('panne', (_, d) => suivre?.({ panne: d.err }));
  return {
    async requestDevice({ filters } = {}) {
      await n.appel('bluetooth');
      const services = (filters ?? []).flatMap((f) => f.services ?? []).map(uuid);
      try {
        await n.appel('ble.chercher');
        const d = await choisir({ services, voir: (f) => { suivre = (x) => { if (x.panne || !services.length || services.some((s) => x.services.includes(s))) f(x); }; } });
        if (!d) throw Object.assign(new Error('choix annulé'), { name: 'NotFoundError' });
        if (!connus.has(d.a)) connus.set(d.a, new Appareil(n, d.a, d.nom)); return connus.get(d.a);
      } finally { suivre = null; n.dire('ble.finir'); }
    },
  };
}

/** Textes des bandeaux, à partir du même état que la petite fenêtre du navigateur. */
export const bandeau = (s) => ({ titre: s.title, reste: s.big, but: s.target == null ? '' : `${span(s.target, s.target2)} km/h${s.incline || s.incline2 ? `  ·  pente ${span(s.incline, s.incline2, 0)}` : ''}`, petit: s.soon ? `Dans ${s.soon} s` : s.next.startsWith('Ensuite : ') ? 'Ensuite' : '', suite: s.next.replace(/^Ensuite : /, ''), ton: s.tone, cache: s.time === null, fait: Math.round(s.rest * 1000) / 1000, // « fait » : longueur du trait, nom gardé pour l’appli déjà installée
 
  vitesse: fmtNum(s.speed), ecart: s.trend, km: fmtNum(s.dist / 1000, 2), duree: s.time == null ? '' : fmtTime(s.time), bpm: s.hr ? String(s.hr) : '' });

/** Remplace la petite fenêtre du navigateur (voir Bubble dans stream.js). */
export class Bandeaux {
  onchange = () => {}; open = false; #n; #etat = null; reglages = () => ({ fond: 55, taille: 64 });
  constructor(n) { this.#n = n; n.on('bandeaux', (v) => { if (this.open !== v) { this.open = v; this.onchange(); } }); }
  prepare(s) { this.#etat = bandeau(s); }
  update(s) { this.#etat = bandeau(s); if (this.open) this.#n.dire('bandeaux.etat', this.#etat); }
  show() { return this.#n.appel('bandeaux.afficher', { etat: this.#etat, ...this.reglages() }); }
  regler() { this.#n.dire('bandeaux.regler', this.reglages()); }
  close() { this.open = false; this.#n.dire('bandeaux.retirer'); }
}

/** Version de l'appli installée (0 hors de l'appli), et la dernière publiée. */
export const VERSION = +(/FouleeAppli\/(\d+)/.exec(globalThis.navigator?.userAgent ?? '')?.[1] ?? 0), DERNIERE = 4;
export const natif = globalThis.FouleeNatif ? relier(globalThis.FouleeNatif) : null;
