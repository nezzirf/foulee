import { fmtNum, fmtTime } from './session.js';

/** Applis vidéo proposées. pkg : nom Android, pour ouvrir l'appli plutôt que le site. */
export const APPS = [
  { id: 'netflix', name: 'Netflix', color: '#c11119', url: 'https://www.netflix.com/browse', pkg: 'com.netflix.mediaclient' },
  { id: 'prime', name: 'Prime Video', color: '#0b63c4', url: 'https://www.primevideo.com/', pkg: 'com.amazon.avod.thirdpartyclient' },
  { id: 'hbo', name: 'HBO Max', color: '#4b2bb5', url: 'https://play.hbomax.com/', pkg: 'com.wbd.stream' },
  { id: 'disney', name: 'Disney+', color: '#0c4a6e', url: 'https://www.disneyplus.com/', pkg: 'com.disney.disneyplus' },
  { id: 'canal', name: 'Canal+', color: '#18211f', url: 'https://www.canalplus.com/', pkg: 'com.canal.android.canal' },
  { id: 'youtube', name: 'YouTube', color: '#a3171c', url: 'https://www.youtube.com/', pkg: 'com.google.android.youtube' },
  { id: 'autre', name: 'Autre appli', color: '#5b6765' },
];
/** Temps caché : il se montre quand on touche l'écran, à l'arrêt, en pause et pour les 5 dernières secondes du bloc. */
export const timeHidden = ({ on, left, speed, paused, now, peek }) => !!on && left > 5 && speed >= .4 && !paused && now > peek;
export const appLink = (a, android) => !a.url ? null : android ? `intent://${a.url.slice(8)}#Intent;scheme=https;package=${a.pkg};end` : a.url;

/** Ce que la bulle affiche, à partir de l'état de la course. */
export function bubbleState({ plan, at, time, dist, speed, hr, paused, moved, lost, auto, hide }) {
  const o = { speed, hr, dist, time, tone: '#0f9a76', done: 0, trend: 0 };
  if (!at) return { ...o, title: 'Séance terminée', big: fmtTime(time), target: null, next: 'Ralentis tranquillement', done: 1 };
  const { step, i, left } = at, mx = Math.max(...plan.steps.map((s) => s.speed)), next = plan.steps[i + 1];
  o.tone = step.incline >= 4 ? '#9a6be0' : step.speed / mx > .8 ? '#ff6a3d' : step.speed / mx > .6 ? '#f2b632' : '#1fbf93';
  o.trend = auto || speed < .4 || time - step.start < 8 ? 0 : speed - step.speed < -.6 ? 1 : speed - step.speed > .6 ? -1 : 0;
  if (hide) o.time = null;
  return { ...o, title: paused ? 'En pause' : lost ? 'Tapis déconnecté' : speed < .4 ? (moved ? 'Pause automatique' : 'Démarre le tapis') : step.label, big: hide ? '' : fmtTime(Math.ceil(left)), target: step.speed, incline: step.incline, soon: next && !paused && speed >= .4 && left <= 5 ? Math.ceil(left) : 0,
    next: next ? `Ensuite : ${next.label}, ${fmtNum(next.speed)} km/h` : 'Dernier bloc', done: hide ? 0 : 1 - left / step.dur };
}

const W = 640, H = 360;
export function draw(g, s) {
  const text = (t, x, y, size, color = '#fff', weight = 600, align = 'left', max = W) => { g.font = `${weight} ${size}px Rubik, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y, max); };
  g.fillStyle = '#101a18'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff24'; g.fillRect(0, 0, W, 14); g.fillStyle = s.tone; g.fillRect(0, 0, W * Math.min(1, Math.max(0, s.done)), 14);
  text(s.title, 28, 68, 40, '#fff', 600, 'left', 584);
  text(s.big, 24, 186, 124, s.tone, 700, 'left', 350);
  if (s.target != null) {
    text(fmtNum(s.target), 612, 152, 78, '#fff', 700, 'right', 210);
    text(`km/h${s.incline ? ` · pente ${s.incline}` : ''}`, 612, 190, 28, '#cfdbd8', 500, 'right', 230);
  }
  text(s.next, 28, 234, 27, '#cfdbd8', 400, 'left', 584);
  g.fillStyle = '#ffffff1c'; g.fillRect(0, 256, W, 104);
  const col = (v, l, x, c = '#fff') => { text(v, x, 308, 44, c, 600, 'center', 196); text(l, x, 343, 25, '#cfdbd8', 400, 'center', 196); };
  col(fmtNum(s.speed), s.trend > 0 ? 'accélère ▲' : s.trend < 0 ? 'ralentis ▼' : 'ta vitesse', 110, s.trend ? '#ffe08a' : '#fff');
  col(fmtNum(s.dist / 1000, 2), 'km', 320); s.hr ? col(String(s.hr), 'bpm', 530) : s.time != null && col(fmtTime(s.time), 'durée', 530);
}

/**
 * Fenêtre flottante du système (« image dans l'image ») : elle reste au-dessus des autres applis.
 * Elle n'accepte qu'une vidéo, donc les infos sont dessinées puis envoyées comme un flux vidéo.
 */
export class Bubble {
  onchange = () => {}; #v = null; #c = null; #g = null; #writer = null; #track = null; #sending = false;
  static get supported() { return typeof document !== 'undefined' && !!document.pictureInPictureEnabled; }
  get open() { return !!this.#v && document.pictureInPictureElement === this.#v; }
  /** À appeler avant le clic : la vidéo doit déjà tourner quand on demande la fenêtre. */
  prepare(state) {
    if (this.#v || !Bubble.supported) return;
    this.#c = document.createElement('canvas'); this.#c.width = W; this.#c.height = H; this.#g = this.#c.getContext('2d');
    draw(this.#g, state); let stream;
    if (typeof MediaStreamTrackGenerator === 'function') { // images envoyées une à une : ne dépend pas de l'affichage de la page
      this.#track = new MediaStreamTrackGenerator({ kind: 'video' }); this.#writer = this.#track.writable.getWriter(); stream = new MediaStream([this.#track]);
    } else { stream = this.#c.captureStream(5); this.#track = stream.getVideoTracks()[0]; }
    const v = this.#v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = stream; v.className = 'pipsrc'; document.body.append(v);
    v.addEventListener('enterpictureinpicture', () => this.onchange()); v.addEventListener('leavepictureinpicture', () => this.onchange());
    v.addEventListener('pause', () => { if (this.#v === v) v.play().catch(() => {}); });
    v.play().catch(() => {}); this.update(state);
  }
  update(state) {
    if (!this.#v) return; draw(this.#g, state);
    if (!this.#writer || this.#sending) return;
    const f = new VideoFrame(this.#c, { timestamp: Math.round(performance.now() * 1000) }); this.#sending = true;
    this.#writer.write(f).catch(() => f.close()).finally(() => { this.#sending = false; });
  }
  async show() {
    const v = this.#v; if (!v) throw new Error('fenêtre flottante indisponible');
    await v.requestPictureInPicture();
  }
  close() {
    const v = this.#v; if (!v) return; if (this.open) document.exitPictureInPicture().catch(() => {});
    this.#v = null; this.#track?.stop(); v.srcObject = null; v.remove(); this.#writer = this.#track = null; this.#sending = false;
  }
}
