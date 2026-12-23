/** Calories par minute, équations ACSM marche / course. */
export function kcalPerMin(kmh, grade, kg) {
  if (kmh < 0.5) return 0;
  const v = kmh * 1000 / 60, g = Math.max(0, grade) / 100;
  const vo2 = kmh < 7 ? 0.1 * v + 1.8 * v * g + 3.5 : 0.2 * v + 0.9 * v * g + 3.5;
  return vo2 * kg / 200;
}
export class Session {
  time = 0; dist = 0; climb = 0; kcal = 0; points = []; splits = []; #hrSum = 0; #hrT = 0; maxHr = 0; maxSpeed = 0; #next = 0; #splitT = 0;
  constructor({ title, weight, demo, start = Date.now() }) { Object.assign(this, { title, weight, demo, start }); }
  tick(dt, { speed, grade, hr }) {
    if (speed < 0.4) return false;                       // pause automatique
    const d = speed / 3.6 * dt; this.time += dt; this.dist += d;
    this.climb += d * Math.max(0, grade) / 100; this.kcal += kcalPerMin(speed, grade, this.weight) * dt / 60;
    if (hr) { this.#hrSum += hr * dt; this.#hrT += dt; this.maxHr = Math.max(this.maxHr, hr); }
    this.maxSpeed = Math.max(this.maxSpeed, speed);
    if (this.time >= this.#next) { this.points.push({ at: Date.now(), t: Math.round(this.time), d: Math.round(this.dist * 10) / 10, v: speed, hr: hr || 0 }); this.#next = Math.floor(this.time) + 1; }
    const km = Math.floor(this.dist / 1000);
    if (km > this.splits.length) { this.splits.push(this.time - this.#splitT); this.#splitT = this.time; }
    return true;
  }
  get avgHr() { return this.#hrT ? Math.round(this.#hrSum / this.#hrT) : 0; }
  get avgSpeed() { return this.time ? this.dist / this.time * 3.6 : 0; }
  summary() { return { title: this.title, start: this.start, time: Math.round(this.time), dist: Math.round(this.dist), climb: Math.round(this.climb), kcal: Math.round(this.kcal), avgHr: this.avgHr, maxHr: this.maxHr }; }
}
/** Fichier TCX, accepté par Garmin Connect et Strava. */
export function toTcx(s) {
  const iso = (t) => new Date(t).toISOString();
  const hr = (v) => v ? `<HeartRateBpm><Value>${Math.round(v)}</Value></HeartRateBpm>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Running"><Id>${iso(s.start)}</Id><Lap StartTime="${iso(s.start)}"><TotalTimeSeconds>${Math.round(s.time)}</TotalTimeSeconds><DistanceMeters>${s.dist.toFixed(1)}</DistanceMeters><Calories>${Math.round(s.kcal)}</Calories><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>
${s.points.map((p) => `<Trackpoint><Time>${iso(p.at)}</Time><DistanceMeters>${p.d.toFixed(1)}</DistanceMeters>${hr(p.hr)}</Trackpoint>`).join('\n')}
</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
}
export const fmtTime = (s) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
export const fmtPace = (kmh) => kmh < 1 ? '–:––' : fmtTime(3600 / kmh);
export const fmtNum = (n, d = 1) => (+n.toFixed(d) + 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
