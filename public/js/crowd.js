/**
 * Peloton virtuel : il vit autour de toi et s'adapte à ton allure.
 * Les plus lents apparaissent loin devant (tu les doubles, à droite), les plus rapides arrivent de derrière (à gauche).
 */
const AHEAD = 170, BEHIND = -95;
export class Crowd {
  members = [];
  constructor(n, rand = Math.random) { this.n = n; this.rand = rand; }
  #mix(a, b) { return a + (b - a) * this.rand(); }
  #pace(speed, faster) {
    if (faster) {
      if (speed < 6.5) return this.rand() < 0.4 ? Math.max(4.2, speed + this.#mix(0.9, 2)) : this.#mix(7.5, 12.5); // marcheurs pressés et joggeurs
      return Math.min(19, speed * this.#mix(1.14, 1.5));
    }
    return Math.max(2.2, speed * this.#mix(0.55, 0.86));
  }
  #spawn(b, s, speed, first) {
    const stopped = speed < 0.4, faster = stopped || speed < 2.9 || this.rand() < 0.5;
    b.speed = this.#pace(stopped ? 6 : speed, faster);
    let d = first ? (faster ? this.#mix(-85, 90) : this.#mix(-20, AHEAD - 5)) : faster ? this.#mix(-90, -45) : this.#mix(125, AHEAD - 2);
    if (Math.abs(d) < 6) d += d < 0 ? -8 : 8;
    b.s = s + d; b.side = faster ? -1 : 1; b.home = b.side * this.#mix(1.15, 2.6); b.lane = b.home; return b;
  }
  step(dt, s, speed, others = []) {
    if (!this.members.length) for (let i = 0; i < this.n; i++) this.members.push(this.#spawn({ id: i }, s, speed, true));
    for (const b of this.members) {
      b.s += b.speed / 3.6 * dt; const d = b.s - s;
      if (d > AHEAD || d < BEHIND) { this.#spawn(b, s, speed, false); continue; }
      const gap = b.speed - speed;
      if (speed > 0.4 && Math.abs(gap) < 0.7 && Math.abs(d) < 25) b.speed = Math.max(2.2, b.speed + (gap >= 0 ? 1 : -1) * dt * 0.25); // personne ne reste collé à toi
      if (Math.abs(d) > 9) { const side = gap >= 0 ? -1 : 1; if (side !== b.side) { b.side = side; b.home = side * Math.abs(b.home); } }
      let want = b.home;
      for (const o of [...this.members, ...others]) { // se décale pour doubler sans se traverser
        const a = o.s - b.s; if (o === b || a <= 0 || a > 5 || o.speed >= b.speed || Math.abs(o.lane - b.lane) > 0.75) continue;
        const out = Math.abs(o.lane) + 0.85; want = b.side * (out <= 2.9 ? out : Math.max(1.05, Math.abs(o.lane) - 0.85)); break;
      }
      b.lane += Math.sign(want - b.lane) * Math.min(Math.abs(want - b.lane), dt * 0.9);
    }
  }
}
