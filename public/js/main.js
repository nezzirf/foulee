import * as T from '../vendor/three.module.js';
import { Treadmill, HeartBelt, SimTreadmill, Pilot } from './treadmill.js';
import { World, Route, ROUTES, PLACES, Studio } from './world.js';
import { loadParc } from './parc.js';
import { loadDecor } from './nature.js';
import { DEFAULT_LOOK, loadRunner } from './runner.js';
import * as Profiles from './profiles.js';
import * as Import from './import.js';
import { WORKOUTS, build, span, stepAt } from './workouts.js';
import { every } from './clock.js';
import { APPS, appLink, Bubble, bubbleState, timeHidden } from './stream.js';
import { natif, bluetooth, Bandeaux, VERSION, DERNIERE } from './natif.js';
import { Session, toTcx, fmtTime, fmtPace, fmtNum } from './session.js';

/* ---------- Données locales ---------- */
const ANDROID = /Android/.test(navigator.userAgent);
const TOUCH = matchMedia('(pointer:coarse)').matches;
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
const DEFAULTS = { name: 'Coureur', weight: 70, vma: 12, maxSpeed: 14, autoIncline: false, autoSpeed: false, difficulty: 50, quality: TOUCH ? 'legere' : 'haute', bots: true, sound: true, bandOpacity: 55, bandSize: 64, hideTime: false };
const BASE = { settings: DEFAULTS, look: DEFAULT_LOOK, routes: ['lac', ...Object.keys(ROUTES).filter((r) => r !== 'lac')] };
const saved = (() => { try { return localStorage.foulee; } catch { return null; } })();
const store = Profiles.open(saved, BASE);
// db : profil en cours, S : ses réglages. Un profil neutre sert tant que personne n'est choisi.
let db = store.profiles.find((p) => p.id === store.last) ?? store.profiles[0] ?? Profiles.fill({}, BASE), S = db.settings;
const save = () => { try { localStorage.foulee = JSON.stringify(store); } catch { toast('Sauvegarde impossible : stockage du navigateur plein ou bloqué.'); } };

const app = document.getElementById('app'), layer = document.getElementById('layer');
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let toastT; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 5000); }
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = { back: icon('<path d="M15 5l-7 7 7 7"/>'), close: icon('<path d="M6 6l12 12M18 6L6 18"/>'), bt: icon('<path d="M7 7l10 10-5 4V3l5 4L7 17"/>'), pause: icon('<path d="M9 5v14M15 5v14"/>'), cam: icon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/>'),
  gear: icon('<path d="M18.7 10.2L21.4 10.3L21.4 13.7L18.7 13.8L18.0 15.4L19.9 17.5L17.5 19.9L15.4 18.0L13.8 18.7L13.7 21.4L10.3 21.4L10.2 18.7L8.6 18.0L6.5 19.9L4.1 17.5L6.0 15.4L5.3 13.8L2.6 13.7L2.6 10.3L5.3 10.2L6.0 8.6L4.1 6.5L6.5 4.1L8.6 6.0L10.2 5.3L10.3 2.6L13.7 2.6L13.8 5.3L15.4 6.0L17.5 4.1L19.9 6.5L18.0 8.6Z"/><circle cx="12" cy="12" r="2.9"/>') };

/* ---------- Appareils ---------- */
const treadmill = new Treadmill(), belt = new HeartBelt(), sim = new SimTreadmill();
treadmill.addEventListener('change', () => { if ($('#devices') && !devQueued) { devQueued = true; setTimeout(() => { devQueued = false; paintDevices(); }, 250); } paintPill(); });
belt.addEventListener('change', () => { if ($('#devices')) paintDevices(); });
let devQueued = false;
const STATE = { off: 'Non connecté', connecting: 'Connexion…', waiting: 'Connecté, en attente de données', ready: 'Connecté' };
if (natif) Object.defineProperty(navigator, 'bluetooth', { value: bluetooth(natif, pickDevice), configurable: true });
/** Liste des appareils Bluetooth trouvés, dans l'appli Android (Chrome affiche la sienne). */
function pickDevice({ voir, services }) {
  return new Promise((ok) => {
    const list = new Map(); let end = false, note = 'Recherche en cours…';
    const done = (d) => { if (end) return; end = true; clearTimeout(slow); if ($('#pickdev')) devices(); ok(d); };
    openLayer(`<div class="top"><h2>${services.length ? 'Choisis ton capteur' : 'Choisis ton tapis'}</h2></div><p class="note" id="pn" role="status">${note}</p><div class="found"></div><div class="acts" style="margin-top:18px"><button class="btn alt" id="pno">Annuler</button></div>`, { soft: false, id: 'pickdev' });
    $('#pno').onclick = () => done(null);
    const rank = (d) => (services.length || d.services.some((s) => /^0000(1826|fff0)-/.test(s)) ? 0 : 1);
    const paint = () => {
      const box = $('#pickdev .found'); if (!box) return done(null);
      box.innerHTML = [...list.values()].sort((a, b) => rank(a) - rank(b)).map((d) => `<button data-a="${esc(d.a)}"><b>${esc(d.nom || 'Appareil sans nom')}</b><span>${!services.length && !rank(d) ? 'Tapis probable · ' : ''}signal ${d.force > -70 ? 'fort' : d.force > -85 ? 'moyen' : 'faible'}</span></button>`).join('');
      $$('[data-a]', box).forEach((b) => b.onclick = () => done(list.get(b.dataset.a)));
    };
    const slow = setTimeout(() => { if (!list.size && !end && $('#pn')) $('#pn').textContent = services.length ? 'Rien pour l’instant. Mets ta ceinture, ou lance la diffusion cardio sur ta montre.' : 'Rien pour l’instant. Allume le tapis et vérifie qu’aucun autre appareil n’y est connecté.'; }, 9000);
    voir((d) => {
      if (end) return; if (!$('#pickdev')) return done(null); if (d.panne) { $('#pn').textContent = 'Recherche impossible : ' + d.panne + '. Attends une minute, puis réessaie.'; return; }
      const old = list.get(d.a); if (!d.nom && rank(d)) return; // les appareils anonymes sont des dizaines, et jamais le tapis
      list.set(d.a, { ...d, nom: d.nom || old?.nom, services: old ? [...new Set([...old.services, ...d.services])] : d.services }); $('#pn').textContent = 'Touche ton appareil dans la liste.';
      if (!old || rank(old) !== rank(list.get(d.a))) paint(); // la liste ne bouge pas sous le doigt
    });
  });
}
const paintPill = () => { const d = $('#devpill .dot'); if (d) d.className = 'dot ' + treadmill.state; };

/* ---------- Rendu 3D ---------- */
const canvas = document.getElementById('gl');
let gl = null; try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: location.search.includes('thumb') }); } catch { toast('La 3D est indisponible : active l’accélération graphique du navigateur.'); }
if (gl) { gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.NeutralToneMapping; gl.setClearAlpha(0); }
try { await loadRunner(); } catch { toast('Le coureur n’a pas pu être téléchargé. Vérifie le Wi-Fi, puis rouvre l’appli.'); }
const studio = new Studio(db.look, gl);
let world = null, run = null, last = performance.now();
// Fluidité : si l'appareil ne suit pas, l'image est calculée un peu moins fine, puis les ombres s'allègent. Elle remonte quand il a de la marge.
const CRANS = [1, .86, .74, .62, .52], flow = { eco: 0, t: 0, n: 0, calm: 0, top: 0 };
function pace(ms) {
  if (ms > 400) { flow.t = flow.n = 0; return; } flow.t += ms; if (++flow.n < 8 || flow.t < 1600) return; const avg = flow.t / flow.n; flow.t = flow.n = 0; let e = flow.eco;
  if (avg > 26) { flow.calm = 0; if (!e) flow.base = avg; if (e === 3 && avg > flow.base * .9) { flow.lock = true; e = 1; } else if (!flow.lock && e < CRANS.length - 1) { flow.top = e + 1; e++; } } else if (avg < 18.5) { if (++flow.calm > 14 && e > 0 && (e > flow.top || flow.calm > 60)) { e--; flow.calm = 0; } } else flow.calm = 0;
  if (e !== flow.eco) { flow.eco = e; size(); } if (world) world.eco = flow.eco;
}
function size() { if (!gl) return; gl.setPixelRatio(run && world ? Math.min(devicePixelRatio, S.quality === 'haute' ? 1.75 : 1) * CRANS[flow.eco] : Math.min(devicePixelRatio, 2)); // seul au vestiaire ou à l'accueil : image toujours fine
  gl.setSize(innerWidth, innerHeight, false); if (world) { world.camera.aspect = innerWidth / innerHeight; world.camera.updateProjectionMatrix(); } }
addEventListener('resize', size); size();
function frame(now) {
  requestAnimationFrame(frame); if (size.course !== !!(run && world)) { size.course = !size.course; size(); } const ms = now - last, dt = Math.min(0.1, ms / 1000); last = now;
  if (!gl) return;
  if (run && world) {
    if (!thumb) pace(ms);
    run.shown += run.speed / 3.6 * dt; run.shown += (run.s.dist - run.shown) * Math.min(1, dt * 1.5); // lisse entre deux mesures
    world.update(dt, run.from.at + run.shown, run.paused ? 0 : run.speed, now / 1000); gl.render(world.scene, world.camera);
  } else if (canvas.style.visibility !== 'hidden') { studio.update(dt, innerWidth, innerHeight); gl.render(studio.scene, studio.camera); }
}
requestAnimationFrame(frame);
{ let x = null; canvas.addEventListener('pointerdown', (e) => { x = e.clientX; canvas.setPointerCapture(e.pointerId); }); canvas.addEventListener('pointermove', (e) => { if (x != null) { studio.angle += (e.clientX - x) * 0.01; x = e.clientX; } }); canvas.addEventListener('pointerup', () => { x = null; }); }

function screen(name, html, showCanvas = false) { document.body.className = name; canvas.style.visibility = showCanvas ? 'visible' : 'hidden'; app.style.pointerEvents = name === 'room' ? 'none' : ''; app.innerHTML = html; app.scrollTop = 0; layer.innerHTML = ''; }
const header = (title, right = '') => `<div class="head"><button class="pill sq" data-home aria-label="Retour à l’accueil">${I.back}</button><h1>${title}</h1>${right}</div>`;
document.addEventListener('click', (e) => { if (e.target.closest('[data-home]')) home(); if (e.target.closest('[data-close]') || e.target.classList.contains('over') && e.target.dataset.soft != null) closeLayer(); });
let backFocus = null;
function openLayer(html, { side = false, soft = true, id = '' } = {}) { backFocus = document.activeElement; layer.innerHTML = `<div class="over ${side ? 'side' : ''}" ${soft ? 'data-soft' : ''}><div class="box" role="dialog" aria-modal="true" id="${id}">${html}</div></div>`; $('button,input', layer)?.focus(); }
function closeLayer() { layer.innerHTML = ''; backFocus?.isConnected && backFocus.focus(); if (document.body.className === 'home') home(); }

/* ---------- Profils ---------- */
const BODY = { femme: 'Femme', homme: 'Homme' };
const faces = new Map();
const faceId = (look) => 'f' + [...JSON.stringify(look)].reduce((h, c) => (h * 33 ^ c.charCodeAt(0)) >>> 0, 5381).toString(36);
/** Portrait du coureur, rendu une fois puis gardé en mémoire. Vide tant que ses images se chargent : il se place alors tout seul. */
function face(look) {
  const id = faceId(look); if (faces.get(id) != null || !gl) return faces.get(id) ?? ''; faces.set(id, '');
  const st = new Studio(look, gl); st.runner.ready?.then(() => {
    if (run || !st.runner.mesh) { faces.set(id, null); return st.runner.dispose(); }
    const n = 240, c = document.createElement('canvas'), y = st.runner.headY; c.width = c.height = n;
    st.runner.animate(0, 0); st.runner.root.rotation.y = .32; st.camera.fov = 20; st.camera.aspect = 1; st.camera.position.set(0, y + .05, 1.6); st.camera.lookAt(0, y - .055, 0); st.camera.updateProjectionMatrix();
    st.scene.traverse((o) => { if (o.material?.isShadowMaterial) o.visible = false; });
    gl.setPixelRatio(1); gl.setSize(n, n, false); gl.render(st.scene, st.camera); c.getContext('2d').drawImage(canvas, 0, 0, n, n); st.runner.dispose(); size();
    faces.set(id, c.toDataURL()); $$(`[data-face="${id}"]`).forEach((e) => { e.innerHTML = `<img src="${faces.get(id)}" alt="">`; });
  });
  return '';
}
const pic = (look, tag, letter = '') => { const f = face(look); return `<i data-face="${faceId(look)}" ${tag}>${f ? `<img src="${f}" alt="">` : esc(letter)}</i>`; };
const avatar = (p) => pic(p.look, `style="background:${p.color}"`, p.settings.name[0]?.toUpperCase() ?? '?');
const total = (p) => fmtNum(p.history.reduce((a, h) => a + h.dist, 0) / 1000);
/** Silhouette du coureur : demandée une seule fois, modifiable dans le vestiaire. */
function askBody(p) {
  openLayer(`<div class="top"><h2>Choisis ta silhouette</h2></div><p class="note">Tu pourras la changer dans le vestiaire, avec le reste de ta tenue.</p><div class="people pair">${Object.entries(BODY).map(([b, n]) => `<button class="person" data-b="${b}">${pic({ ...p.look, body: b }, `style="background:${p.color}"`)}<b>${n}</b></button>`).join('')}</div>`, { soft: false });
  $$('[data-b]').forEach((b) => b.onclick = () => { p.look.body = b.dataset.b; layer.innerHTML = ''; choose(p); });
}
function choose(p) { if (!p.look.body) return askBody(p); db = p; S = p.settings; store.last = p.id; picked = null; pacer = 0; save(); studio.runner.setLook(db.look); size(); home(); }
function who() {
  screen('choose', `<div class="whoami"><h1>${store.profiles.length ? 'Qui court ?' : 'Bienvenue dans Foulée'}</h1><div class="people">${store.profiles.map((p) => `<button class="person" data-p="${esc(p.id)}">${avatar(p)}<b>${esc(p.settings.name)}</b><span>${total(p)} km</span></button>`).join('')}<button class="person new" id="newp"><i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></i><b>${store.profiles.length ? 'Ajouter' : 'Créer mon profil'}</b><span>&nbsp;</span></button></div></div>`);
  $$('[data-p]').forEach((b) => b.onclick = () => choose(store.profiles.find((p) => p.id === b.dataset.p)));
  $('#newp').onclick = newProfile;
}
function newProfile() {
  openLayer(`<div class="top"><h2>Nouveau profil</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div><form id="pf"><div class="panel"><label class="row"><div>Prénom</div><input type="text" id="pn" maxlength="24" required autocomplete="off"></label><label class="row"><div>Poids<small>Pour estimer les calories</small></div><input type="number" id="pw" min="30" max="200" value="70" required>kg</label><label class="row"><div>VMA<small>Ta vitesse maximale tenue environ 6 min. Laisse 12 si tu ne sais pas.</small></div><input type="number" id="pv" min="6" max="24" step=".5" value="12" required>km/h</label><div class="row"><div id="pb">Silhouette</div><div class="sws" role="group" aria-labelledby="pb">${Object.entries(BODY).map(([b, n]) => `<button type="button" class="opt" data-b="${b}" aria-pressed="false">${n}</button>`).join('')}</div></div></div><p class="note warn" id="pe" role="alert" hidden>Choisis une silhouette pour ton coureur.</p><div class="acts" style="margin-top:20px"><button class="btn">Créer le profil</button></div></form>`, { soft: false });
  let body = null; $$('[data-b]').forEach((b) => b.onclick = () => { body = b.dataset.b; $('#pe').hidden = true; $$('[data-b]').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
  $('#pn').focus();
  $('#pf').onsubmit = (e) => {
    e.preventDefault(); const name = $('#pn').value.trim(); if (!name) return $('#pn').focus(); if (!body) { $('#pe').hidden = false; return $('[data-b]').focus(); }
    const p = Profiles.add(store, { name, weight: +$('#pw').value, vma: +$('#pv').value }, BASE); p.look.body = body; choose(p);
  };
}

/* ---------- Accueil ---------- */
function home() {
  if (!store.profiles.includes(db)) return who();
  studio.mode = 'home'; studio.angle = -0.45;
  const bars = [22, 34, 34, 78, 40, 88, 40, 96, 40, 70, 28];
  screen('home', `<header class="bar"><button class="who" id="hist">${avatar(db)}<div><b>${esc(S.name)}</b><span>${total(db)} km parcourus</span></div></button>
   <div class="end"><button class="pill" id="devpill">${I.bt}<span class="t">Appareils</span><span class="dot ${treadmill.state}"></span></button><button class="pill sq" id="set" aria-label="Paramètres" title="Paramètres">${I.gear}</button></div></header>
   <nav class="tiles"><button class="tile free" id="free"><h2>Free run</h2><p>Cours à ton rythme</p></button>
   <button class="tile train" id="train"><svg viewBox="0 0 110 100" preserveAspectRatio="none" aria-hidden="true">${bars.map((h, i) => { const x = i * 10 + .8, y = 100 - h * .82; return `<path d="M${x} ${y}l1.7 -3h7.4l-1.7 3z" fill="#fff" opacity=".34"/><path d="M${x + 7.4} ${y}l1.7 -3V100h-1.7z" fill="#5c1600" opacity=".34"/><rect x="${x}" y="${y}" width="7.4" height="100" fill="#fff" opacity=".17"/>`; }).join('')}</svg><h2>Entraînement</h2><p>Séances guidées</p></button>
   <button class="tile room" id="room"><h2>Vestiaire</h2><p>Ta tenue de course</p></button></nav>`, true);
  $$('.tile').forEach(tilt); $('#free').onclick = freeRun; $('#train').onclick = () => training('perso'); $('#room').onclick = room; $('#set').onclick = settings; $('#devpill').onclick = devices; $('#hist').onclick = history;
}
/** Les tuiles s'inclinent légèrement sous la souris et leur image glisse en profondeur. */
function tilt(el) {
  if (TOUCH || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const put = (x, y) => { el.style.setProperty('--x', x.toFixed(3)); el.style.setProperty('--y', y.toFixed(3)); };
  el.onpointermove = (e) => { const b = el.getBoundingClientRect(); put((e.clientX - b.left) / b.width - .5, (e.clientY - b.top) / b.height - .5); }; el.onpointerleave = () => put(0, 0);
}
function history() {
  openLayer(`<div class="top"><h2>Mes courses</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div>${db.history.length ? `<div class="panel">${db.history.slice(0, 60).map((h) => `<div class="row"><div>${esc(h.title)}<small>${new Date(h.start).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div><b>${fmtNum(h.dist / 1000, 2)} km</b><span>${fmtTime(h.time)}</span></div>`).join('')}</div>` : '<p class="note">Tes courses avec le tapis connecté apparaîtront ici. Celles en mode démo ne sont pas comptées.</p>'}`);
}

/* ---------- Appareils ---------- */
function devices() { openLayer(`<div class="top"><h2>Appareils</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div><div id="devbody"></div>`, { side: true, id: 'devices' }); paintDevices(); }
function paintDevices() {
  const b = $('#devbody'); if (!b) return;
  const ok = !!navigator.bluetooth, open = $('details', b)?.open, focus = document.activeElement?.id;
  const card = (id, d, title, extra, hint) => `<div class="dev"><div class="l"><span class="dot ${d.state}"></span><div><b>${title}</b><small>${esc(d.name && d.state !== 'off' ? d.name + ' · ' : '')}${STATE[d.state]}${extra}</small></div></div>${d.state === 'off' ? `<button class="btn small" id="${id}" ${ok ? '' : 'disabled'}>Connecter</button>` : `<button class="btn small alt" id="${id}" style="background:var(--bg)">Déconnecter</button>`}<p class="note" style="margin-bottom:0">${hint}</p></div>`;
  b.innerHTML = (ok ? '' : '<p class="note">Le Bluetooth n’est pas accessible dans ce navigateur. Ouvre l’app dans Chrome ou Edge, sur PC ou tablette Android.</p>')
    + card('ctm', treadmill, 'Tapis de course', treadmill.state === 'ready' ? ` · ${treadmill.protocol} · ${fmtNum(treadmill.speed)} km/h · pente ${fmtNum(treadmill.incline, 0)}` : '', treadmill.connected ? (treadmill.canControl ? 'Le tapis accepte les consignes de l’app. À activer dans les paramètres.' : 'Lecture seule pour l’instant : vitesse et pente se règlent sur la console.') : 'Allume le tapis et ferme Kinomap sur ton téléphone : un seul appareil peut s’y connecter à la fois. Son nom commence souvent par « FS- ».')
    + card('chr', belt, 'Capteur cardio', belt.live ? ` · ${belt.live} bpm` : '', 'Ceinture Bluetooth, ou montre en mode diffusion de fréquence cardiaque.')
    + `<details ${open ? 'open' : ''}><summary>Journal du tapis</summary><p class="note">Si le tapis se connecte mais que la vitesse reste à zéro, copie ce journal et envoie-le-moi.</p><button class="btn small alt" id="copylog">Copier le journal</button><pre>${esc(treadmill.log.slice(-60).join('\n') || 'Rien pour l’instant.')}</pre></details>`;
  const toggle = (d) => async () => { if (d.state !== 'off') return d.disconnect(); try { treadmill.userWeight = S.weight; await d.choose(); } catch (e) { if (e.name !== 'NotFoundError') toast('Connexion impossible : ' + e.message); else if (/adapter|available/i.test(e.message)) toast('Bluetooth introuvable : active-le dans les réglages de l’appareil.'); } };
  $('#ctm').onclick = toggle(treadmill); $('#chr').onclick = toggle(belt); $('#copylog').onclick = async () => { try { const t = treadmill.log.join('\n'); await (natif ? natif.appel('copier', { texte: t }) : navigator.clipboard.writeText(t)); toast('Journal copié.'); } catch { toast('Copie refusée : sélectionne le texte à la main.'); } };
  if (focus) document.getElementById(focus)?.focus();
}

/* ---------- Paramètres ---------- */
const HIDE_NOTE = 'Touche l’écran pour le voir 5 secondes. Il revient aussi, avec des bips, à la fin de chaque bloc.';
function settings() {
  const num = (k, t, s, min, max, step = 1, u = '') => `<label class="row"><div>${t}<small>${s}</small></div><input type="number" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}">${u}</label>`;
  const sw = (k, t, s) => `<label class="row"><div>${t}<small>${s}</small></div><input class="sw" type="checkbox" role="switch" data-k="${k}" ${S[k] ? 'checked' : ''}></label>`;
  openLayer(`<div class="top"><h2>Paramètres</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div>
   <div class="dev me">${avatar(db)}<b>${esc(S.name)}</b><button class="btn small" id="swap">Changer de profil</button></div>
   <div class="panel"><label class="row"><div>Prénom</div><input type="text" data-k="name" maxlength="24" value="${esc(S.name)}"></label>${num('weight', 'Poids', 'Pour estimer les calories', 30, 200, 1, 'kg')}${num('vma', 'VMA', 'Sert à calculer la vitesse des séances', 6, 24, .5, 'km/h')}</div>
   <div class="panel">${num('maxSpeed', 'Vitesse maximale', 'L’app ne demandera jamais plus au tapis', 4, 16, .5, 'km/h')}
   ${sw('autoIncline', 'Pente automatique', 'Le tapis s’incline selon le parcours ou la séance')}
   <label class="row"><div>Intensité des côtes<small>À 50 %, une côte de 8 % devient 4 sur le tapis</small></div><input type="range" data-k="difficulty" min="10" max="100" step="10" value="${S.difficulty}"><output>${S.difficulty} %</output></label>
   ${sw('autoSpeed', 'Vitesse automatique en séance', 'Le tapis change seul de vitesse à chaque bloc. Accroche toujours la clé de sécurité.')}</div>
   <div class="panel"><label class="row"><div>Qualité graphique<small>Passe en légère si l’image saccade</small></div><select data-k="quality"><option value="haute" ${S.quality === 'haute' ? 'selected' : ''}>Haute</option><option value="legere" ${S.quality !== 'haute' ? 'selected' : ''}>Légère</option></select></label>${sw('bots', 'Coureurs virtuels', 'Animent les parcours')}${sw('sound', 'Bips', 'Décompte avant chaque bloc')}<div class="row"><div>Essayer un bip<small>Il suit le volume des vidéos et de la musique</small></div><button class="btn small alt" id="tbip">Écouter</button></div>${sw('hideTime', 'Cacher le temps en séance', HIDE_NOTE)}</div>${natif && VERSION < DERNIERE ? `<div class="dev"><b>Nouvelle version de l’appli</b><p class="note">Installe-la par-dessus l’ancienne : tes profils et tes courses restent en place.</p><a class="btn small" href="foulee.apk">Télécharger</a></div>` : ''}${natif || !ANDROID ? '' : `<div class="dev"><b>Appli Android</b><p class="note">Elle affiche ta séance en bandeaux transparents par-dessus Netflix et les autres applis vidéo.</p><div class="acts"><a class="btn small" href="foulee.apk">1. Télécharger l’appli</a><button class="btn small alt" id="send">2. Y envoyer mes profils</button></div></div>`}<div class="dev"><b>Sauvegarde</b><p class="note">Garde une copie de tous les profils de cet appareil, avec leurs courses et leurs séances.</p><input type="file" id="bfile" hidden><div class="acts"><button class="btn small alt" id="bsave">Enregistrer une copie</button><button class="btn small alt" id="bload">Reprendre une copie</button></div></div><div class="acts" style="margin-top:18px"><button class="btn small alt" id="delp">Supprimer ce profil</button></div>${natif ? `<p class="credit">Appli Android, version ${VERSION}</p>` : ''}<p class="credit">Corps et visages : MakeHuman (CC0). Foulée : captures de mocap.cs.cmu.edu (NSF EIA-0196217). Ciels, sols et feuillages : Poly Haven (CC0).</p>`, { side: true });
  $('#swap').onclick = who; if ($('#send')) $('#send').onclick = sendProfiles;
  $('#tbip').onclick = () => { beep(700, .22, true); setTimeout(() => beep(1100, .5, true), 900); };
  $('#bsave').onclick = () => download(`foulee-profils-${new Date().toISOString().slice(0, 10)}.json`, Profiles.exportAll(store), 'application/json');
  $('#bload').onclick = () => $('#bfile').click(); $('#bfile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; e.target.value = ''; receive(f.size > 2e7 ? '' : await f.text()); };
  $('#delp').onclick = () => { if (!confirm(`Supprimer le profil de ${S.name} ? Ses courses, ses séances et sa tenue seront effacées pour de bon.`)) return; store.profiles = store.profiles.filter((p) => p !== db); store.last = null; save(); who(); };
  $$('[data-k]', layer).forEach((el) => {
    el.oninput = () => { if (el.type === 'range') { el.nextElementSibling.textContent = el.value + ' %'; S[el.dataset.k] = +el.value; save(); } };
    el.onchange = () => {
      const k = el.dataset.k;
      if (el.type === 'number') { const v = Math.min(+el.max, Math.max(+el.min, parseFloat(el.value) || DEFAULTS[k])); el.value = v; S[k] = v; }
      else S[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : k === 'name' ? el.value.trim() || 'Coureur' : el.value;
      save(); if (k === 'quality') size();
    };
  });
}

/* ---------- Profils : envoi vers l'appli Android, copie, reprise ---------- */
async function sendProfiles() {
  const d = await Profiles.pack(Profiles.exportAll(store)); if (d.length > 3e5) return toast('Il y a trop de données pour un envoi direct : enregistre une copie, puis reprends-la dans l’appli.');
  const back = encodeURIComponent(location.origin + location.pathname + '?appli=absente'); location.href = `intent://transfert?d=${d}#Intent;scheme=foulee;package=fr.foulee.app;S.browser_fallback_url=${back};end`;
}
/** Rien n'est ajouté sans confirmation : n'importe quel site peut ouvrir l'appli avec des données. */
function receive(text) {
  let list; try { list = Profiles.importAll(text, BASE); } catch (e) { return toast('Reprise impossible : ' + e.message); }
  openLayer(`<div class="top"><h2>Ajouter ces profils ?</h2></div><div class="panel">${list.map((p) => `<div class="row"><div>${esc(p.settings.name)}<small>${store.profiles.some((q) => q.id === p.id) ? 'Déjà sur cet appareil : seules les courses et séances manquantes seront ajoutées' : 'Nouveau profil'}</small></div><b>${p.history.length} course${p.history.length > 1 ? 's' : ''}</b></div>`).join('')}</div><p class="note">La vitesse et la pente automatiques seront coupées dans les nouveaux profils. Tu pourras les réactiver dans les paramètres.</p><div class="acts" style="margin-top:18px"><button class="btn" id="rok">Ajouter</button><button class="btn alt" id="rno">Annuler</button></div>`, { soft: false });
  $('#rno').onclick = () => { layer.innerHTML = ''; }; $('#rok').onclick = () => { const r = Profiles.merge(store, list); save(); who(); toast(`${r.profiles} profil${r.profiles > 1 ? 's' : ''} et ${r.runs} course${r.runs > 1 ? 's' : ''} ajoutés.`); };
}
async function fetchTransfer() {
  if (run) return; const d = await natif.appel('transfert'); if (!d) return; // pendant une course, on attend la fin
  let t = ''; try { t = await Profiles.unpack(d); } catch { /* données abîmées : receive() le dira */ } receive(t);
}

/* ---------- Free run ---------- */
const routeCache = {}; const routeOf = (id) => routeCache[id] ??= new Route(id);
const profilePath = (r, w, h) => { let d = `M0 ${h}`; const top = Math.max(r.max, 14); for (let i = 0; i <= 160; i++) d += `L${(i / 160 * w).toFixed(1)} ${(h - 3 - r.p[Math.min(r.n - 1, Math.round(i / 160 * r.n))][1] / top * (h - 8)).toFixed(1)}`; return d + `L${w} ${h}Z`; };
/** Plan du parcours ; une fois sur deux points, c'est assez fin. */
const tracePath = (r, a = 0, b = r.n) => { const st = r.def.resume ? 3 : 8; let d = ''; for (let i = a; i < b; i += st) d += (d ? 'L' : 'M') + r.p[i][0].toFixed(0) + ' ' + r.p[i][2].toFixed(0); return d; };
const mapBox = (r) => { const X = r.p.map((p) => p[0]), Z = r.p.map((p) => p[2]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z), k = Math.max(x1 - x0, z1 - z0) / 2 * 1.08; return { k, box: `${(x0 + x1) / 2 - k} ${(z0 + z1) / 2 - k} ${2 * k} ${2 * k}` }; };
const doneTo = (r, at) => Math.min(r.n, Math.floor(at / r.step) + 1);
let pacer = 0, place = null;
function freeRun() {
  place = ROUTES[db.route].place;
  const draw = () => {
    const list = Object.entries(ROUTES).filter(([, d]) => d.place === place), long = list.find(([, d]) => d.resume), R = long && routeOf(long[0]), got = long && Profiles.resumeAt(db, long[0], R.length);
    const mine = !long ? '' : `<div class="panel trip"><svg viewBox="${mapBox(R).box}" aria-hidden="true"><path d="${tracePath(R)}" class="all"/>${got.at ? `<path d="${tracePath(R, 0, doneTo(R, got.at))}" class="did"/>` : ''}<circle cx="${R.at(got.at).x}" cy="${R.at(got.at).z}" r="17"/></svg><div><h3>${got.at ? `Tu en es à ${fmtNum(got.at / 1000)} km` : got.laps ? 'Prêt pour un nouveau tour' : 'Ta boucle commence ici'}</h3><p>${got.at ? `Encore ${fmtNum((R.length - got.at) / 1000)} km pour avoir couru dans toutes les allées. Ta prochaine sortie repart de là.` : `${fmtNum(R.length / 1000)} km au total. Cours-les en autant de sorties que tu veux : ta place est gardée.`}${got.laps ? ` <b>${got.laps} boucle${got.laps > 1 ? 's' : ''} terminée${got.laps > 1 ? 's' : ''}.</b>` : ''}</p><div class="adv"><i style="width:${(got.at / R.length * 100).toFixed(1)}%"></i></div>${got.at ? '<button class="btn alt" id="again">Repartir du début</button>' : ''}</div></div>`;
    screen('page-free', `<div class="page">${header('Free run', `<button class="btn" id="go">${got?.at ? 'Reprendre' : 'Démarrer'}</button>`)}<div class="places" role="group" aria-label="Lieu">${PLACES.map(([id, n]) => { const on = Object.values(ROUTES).some((d) => d.place === id); return `<button data-place="${id}" aria-pressed="${place === id}" ${on ? '' : 'disabled'}>${n}${on ? '' : '<small>Bientôt</small>'}</button>`; }).join('')}</div>
    ${place === 'parc' ? '<div class="lead"><h2>Parc de la Tête d’Or, Lyon</h2><p>Reconstitué à l’échelle réelle : un mètre couru, un mètre dans le parc.</p></div>' : ''}<div class="routes">${list.map(([id, d]) => { const r = routeOf(id); return `<button class="route" data-r="${id}" aria-pressed="${db.route === id}"><img src="img/${id}.jpg" alt=""><div><h3>${d.name}</h3><p>${d.text}</p><div class="meta"><span>${fmtNum(r.length / 1000)} km</span><span>${Math.round(r.climb)} m D+</span></div><svg viewBox="0 0 300 38" preserveAspectRatio="none" aria-hidden="true"><path d="${profilePath(r, 300, 38)}" fill="#0f7a5f"/></svg></div></button>`; }).join('')}${mine}</div>
    <div class="panel"><label class="row"><div>Lièvre<small>Un coureur qui tient l’allure devant toi</small></div><select id="pacer"><option value="0">Sans</option>${[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((v) => `<option value="${v}" ${pacer === v ? 'selected' : ''}>${v} km/h (${fmtPace(v)} /km)</option>`).join('')}</select></label></div>${place === 'parc' ? '<p class="credit">Données : © contributeurs OpenStreetMap (ODbL), IGN LiDAR HD, BD ORTHO et RGE ALTI (Licence Ouverte 2.0).</p>' : ''}</div>`);
    $$('[data-place]').forEach((b) => b.onclick = () => { place = b.dataset.place; if (ROUTES[db.route].place !== place) { db.route = Object.keys(ROUTES).find((r) => ROUTES[r].place === place); save(); } draw(); $(`[data-place=${place}]`).focus(); });
    $$('.route').forEach((b) => b.onclick = () => { db.route = b.dataset.r; save(); $$('.route').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
    if ($('#again')) $('#again').onclick = (e) => { const b = e.currentTarget; if (!b.dataset.ok) { b.dataset.ok = 1; b.textContent = 'Effacer ma place ? Oui, repartir de 0'; return; } db.resume[long[0]] = { at: 0, laps: got.laps }; save(); draw(); };
    $('#pacer').onchange = (e) => { pacer = +e.target.value; }; $('#go').onclick = () => startRun({ route: db.route, pacer });
  }; draw();
}

/* ---------- Entraînement ---------- */
const graph = (p, cls, cur = -1) => { const mx = Math.max(...p.steps.flatMap((s) => [s.speed, s.speed2]), 1), y = (v) => (100 - v / mx * 100).toFixed(1); return `<svg class="${cls}" viewBox="0 0 ${p.total} 100" preserveAspectRatio="none" aria-hidden="true">${p.steps.map((s, i) => { const v = (s.speed + s.speed2) / 2 / mx, x = s.start + Math.max(1, s.dur - p.total * .002); return `<path d="M${s.start} 100V${y(s.speed)}L${x} ${y(s.speed2)}V100Z" fill="${Math.max(s.incline, s.incline2) >= 4 ? '#7a4bc2' : v > .8 ? '#e54a1e' : v > .6 ? '#e5a21e' : '#0f9a76'}" opacity="${cur >= 0 && i < cur ? .4 : 1}"/>`; }).join('')}</svg>`; };
let picked = null, onglet = 'perso'; // perso : les séances du profil, foulee : celles de l'appli
function training(o = onglet) {
  const y = o === onglet ? $('.wklist')?.scrollTop : 0; onglet = o;
  const mine = o === 'perso', list = mine ? db.custom : WORKOUTS, w = list.find((x) => x.id === picked) ?? list[0], p = w && build(w, S);
  screen('page-train', `<div class="page">${header('Entraînement', '<div class="acts" style="margin-left:auto"><button class="btn alt" id="imp">Importer</button><button class="btn alt" id="new">Créer une séance</button></div>')}<div class="places" role="group" aria-label="Séances affichées">${[['perso', 'Mes séances', db.custom.length], ['foulee', 'Séances Foulée', WORKOUTS.length]].map(([id, n, k]) => `<button data-tab="${id}" aria-pressed="${id === o}">${n}<small>${k}</small></button>`).join('')}</div>${w ? `<div class="wks"><div class="wklist">${list.map((x) => `<button class="wk" data-w="${esc(x.id)}" aria-pressed="${x === w}"><div><b>${esc(x.name)}</b><span>${esc(x.text)}</span></div><em>${Math.round(x.steps.reduce((a, s) => a + s[0], 0) / 60)} min</em></button>`).join('')}</div>
   <section class="detail"><h2>${esc(w.name)}</h2><p>${w.kmh ? 'Vitesses fixes' : `Vitesses calculées pour une VMA de ${fmtNum(S.vma)} km/h`}</p>${graph(p, 'graph')}<div class="steps">${p.steps.map((s) => `<div><span>${esc(s.label)}</span><span>${fmtTime(s.dur)}</span><span>${span(s.speed, s.speed2)} km/h</span><span>pente ${span(s.incline, s.incline2, 0)}</span></div>`).join('')}</div><div class="acts"><button class="btn" id="go">Démarrer</button><button class="btn dark" id="tv">Avec une vidéo</button>${mine ? '<button class="btn alt" id="edit">Modifier</button><button class="btn alt" id="exp">Exporter</button><button class="btn alt" id="del">Supprimer</button>' : ''}</div></section></div>` : '<section class="detail"><h2>Tu n’as pas encore de séance à toi</h2><p>Appuie sur « Créer une séance » ou « Importer » : elle s’affichera ici. Tu peux aussi prendre une séance toute prête dans « Séances Foulée ».</p></section>'}</div>`);
  $$('[data-tab]').forEach((b) => b.onclick = () => { training(b.dataset.tab); $(`[data-tab=${onglet}]`).focus(); }); $('#new').onclick = () => editor(); $('#imp').onclick = () => importer(); if (!w) return;
  $$('.wk').forEach((b) => b.onclick = () => { picked = b.dataset.w; training(); $(`.wk[aria-pressed=true]`)?.focus(); });
  $('#go').onclick = () => startRun({ route: 'lac', plan: p }); $('#tv').onclick = () => pickApp(p);
  if (mine) { $('#exp').onclick = () => download(`${w.name.replace(/[^\p{L}\d]+/gu, '-').toLowerCase() || 'seance'}.json`, Import.exportJson(w), 'application/json'); $('#edit').onclick = () => editor(w); $('#del').onclick = () => { if (confirm(`Supprimer « ${w.name} » ?`)) { db.custom = db.custom.filter((x) => x !== w); save(); training(); } }; }
}
function download(name, text, type) {
  if (natif) { const b = new TextEncoder().encode(text); let s = ''; for (const x of b) s += String.fromCharCode(x); natif.appel('enregistrer', { nom: name, v: btoa(s) }).then((ok) => { if (ok) toast('Fichier enregistré.'); }, (e) => toast('Enregistrement impossible : ' + e.message)); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function importer() {
  let got = null;
  openLayer(`<div class="top"><h2>Importer une séance</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div>
   <div class="dev"><b>Depuis un fichier</b><p class="note">Séance Garmin (.fit), Zwift (.zwo), Foulée (.json) ou texte (.txt).</p><input type="file" id="file" hidden><button class="btn small" id="pick">Choisir un fichier</button></div>
   <div class="dev"><label for="txt"><b>Ou écris-la, une étape par ligne</b></label><textarea id="txt" rows="6" spellcheck="false" placeholder="10 min échauffement 8 km/h&#10;5 x 3 min 12 km/h + 1 min 6 km/h&#10;4 min 6 à 9 km/h pente 0 à 5&#10;5 min retour au calme 6 km/h"></textarea><button class="btn small alt" id="read" style="background:var(--bg)">Lire le texte</button></div><div id="prev" aria-live="polite"></div>`, { soft: false });
  const show = (fn) => {
    const box = $('#prev');
    try {
      got = fn(); const p = build({ ...got, id: 'x', kmh: true }, S), cut = got.steps.some((s) => Math.max(s[1], s[4] ?? 0) > S.maxSpeed);
      box.innerHTML = `<div class="dev"><label class="edit">Nom<input type="text" id="inm" maxlength="40" value="${esc(got.name)}" style="width:100%"></label>${graph(p, 'graph')}<p class="note">${p.steps.length} étape${p.steps.length > 1 ? 's' : ''}, ${fmtTime(p.total)}, jusqu’à ${fmtNum(Math.max(...p.steps.flatMap((s) => [s.speed, s.speed2])))} km/h</p>${[...got.notes, ...(cut ? [`Certaines vitesses sont ramenées à ta vitesse maximale (${fmtNum(S.maxSpeed)} km/h).`] : [])].map((n) => `<p class="note warn">${esc(n)}</p>`).join('')}<button class="btn" id="keep">Ajouter à mes séances</button></div>`;
      $('#keep').onclick = () => { const o = { id: 'perso-' + Date.now(), name: $('#inm').value.trim() || got.name, text: 'Séance importée', kmh: true, steps: got.steps, blocks: got.blocks }; db.custom.unshift(o); picked = o.id; save(); training('perso'); toast('Séance ajoutée.'); };
    } catch (e) { box.innerHTML = `<p class="note warn">Import impossible : ${esc(e.message)}</p>`; }
    box.scrollIntoView({ block: 'nearest' });
  };
  $('#pick').onclick = () => $('#file').click();
  $('#file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 2e6) { show(() => { throw new Error('fichier trop gros.'); }); return; } const buf = await f.arrayBuffer(); show(() => { const r = Import.fromFile(buf, { vma: S.vma }); if (r.name === 'Séance importée') r.name = f.name.replace(/\.[^.]+$/, '').slice(0, 40); return r; }); e.target.value = ''; };
  $('#read').onclick = () => show(() => Import.fromText($('#txt').value, { vma: S.vma }));
}
function editor(w) {
  let name = w?.name ?? 'Ma séance', blocks = structuredClone(w?.blocks ?? [{ n: 1, a: [5, 6, 0], b: null }, { n: 5, a: [2, 10, 0], b: [1, 6, 0] }, { n: 1, a: [5, 5, 0], b: null }]);
  const draw = () => {
    const f = (i, k, j, t, max, step, min = 0) => `<label>${t}<input type="number" data-i="${i}" data-p="${k}" data-j="${j}" min="${min}" max="${max}" step="${step}" value="${Math.round(blocks[i][k][j] * 100) / 100}"></label>`;
    const line = (i, k) => { const p = blocks[i][k].length > 3; return `<div>${k === 'a' ? `<label>Répétitions<input type="number" data-i="${i}" data-n min="1" max="30" value="${blocks[i].n}"></label>` : ''}${f(i, k, 0, k === 'a' ? 'Minutes' : 'Récup (min)', 120, 'any', .05)}${f(i, k, 1, p ? 'km/h au début' : 'km/h', 16, .1, 1)}${p ? f(i, k, 3, 'km/h à la fin', 16, .1, 1) : ''}${f(i, k, 2, p ? 'Palier au début' : 'Palier de pente', 15, 1)}${p ? f(i, k, 4, 'Palier à la fin', 15, 1) : ''}<button class="opt" data-prog="${i}" data-p2="${k}" aria-pressed="${p}">Progressif</button></div>${p ? '<p class="note">La vitesse et le palier de pente passent petit à petit du début à la fin. Mets deux fois la même valeur pour celle qui ne doit pas bouger.</p>' : ''}`; };
    openLayer(`<div class="top"><h2>${w ? 'Modifier la séance' : 'Créer une séance'}</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div><p class="note">Le palier de pente est le chiffre affiché sur la console du tapis, de 0 à 15.</p><label class="edit">Nom<input type="text" id="nm" maxlength="40" value="${esc(name)}"></label>
     ${blocks.map((b, i) => `<div class="dev edit">${line(i, 'a')}${b.b ? line(i, 'b') : ''}<div><button class="opt" data-rec="${i}">${b.b ? 'Retirer la récup' : 'Ajouter une récup'}</button>${blocks.length > 1 ? `<button class="opt" data-rm="${i}">Supprimer le bloc</button>` : ''}</div></div>`).join('')}
     <div class="acts" style="margin-top:18px"><button class="btn alt" id="add">Ajouter un bloc</button><button class="btn" id="ok">Enregistrer</button></div>`, { soft: false });
    const keep = () => { name = $('#nm').value.trim() || 'Ma séance'; $$('[data-i]', layer).forEach((el) => { const v = Math.min(+el.max, Math.max(+el.min, parseFloat(el.value) || +el.min)); const b = blocks[+el.dataset.i]; if ('n' in el.dataset) b.n = Math.round(v); else b[el.dataset.p][+el.dataset.j] = v; }); };
    $$('[data-prog]', layer).forEach((e) => e.onclick = () => { keep(); const q = `[data-prog="${e.dataset.prog}"][data-p2=${e.dataset.p2}]`, c = blocks[+e.dataset.prog][e.dataset.p2]; if (c.length > 3) c.length = 3; else c.push(c[1], c[2]); draw(); $(q).focus(); });
    $$('[data-rec]', layer).forEach((e) => e.onclick = () => { keep(); const b = blocks[+e.dataset.rec]; b.b = b.b ? null : [1, 5, 0]; draw(); });
    $$('[data-rm]', layer).forEach((e) => e.onclick = () => { keep(); blocks.splice(+e.dataset.rm, 1); draw(); });
    $('#add').onclick = () => { keep(); blocks.push({ n: 1, a: [5, 8, 0], b: null }); draw(); };
    $('#ok').onclick = () => {
      keep(); const etape = (c, t) => [Math.round(c[0] * 60), c[1], c[2], t, ...(c.length > 3 && (c[3] !== c[1] || c[4] !== c[2]) ? [c[3], c[4]] : [])], steps = blocks.flatMap((b, i) => Array.from({ length: b.n }, (_, k) => { const t = b.n > 1 ? `Effort ${k + 1}/${b.n}` : i === 0 ? 'Échauffement' : i === blocks.length - 1 ? 'Retour au calme' : 'Effort'; return [etape(b.a, t), ...(b.b ? [etape(b.b, 'Récup')] : [])]; }).flat());
      const o = { id: w?.id ?? 'perso-' + Date.now(), name, text: 'Séance personnelle', kmh: true, steps, blocks };
      if (w) db.custom[db.custom.indexOf(w)] = o; else db.custom.unshift(o); picked = o.id; save(); training('perso');
    };
  }; draw();
}

/* ---------- Vestiaire ---------- */
const COL = ['#0f7a5f', '#d8f34e', '#e54a1e', '#f2b632', '#2f6fd6', '#7a4bc2', '#e76f9a', '#1c2626', '#8a9493', '#ffffff'];
const PARTS = [['Haut', ['top', COL], ['top2', COL, 'Motif'], ['pattern', { uni: 'Uni', chevron: 'Chevrons', bande: 'Bande', rayures: 'Rayures', moitie: 'Bicolore' }]], ['Bas', ['bottom', { short: 'Short', collant: 'Collant', jupe: 'Jupe' }], ['bottomColor', COL]], ['Chaussures', ['shoes', COL]], ['Chaussettes', ['socks', COL]],
  ['Accessoire', ['head', { aucun: 'Aucun', casquette: 'Casquette', visiere: 'Visière', bandeau: 'Bandeau', bonnet: 'Bonnet' }], ['headColor', COL]], ['Silhouette', ['body', BODY]], ['Cheveux', ['hairStyle', { court: 'Courts', long: 'Queue-de-cheval', chignon: 'Chignon', afro: 'Afro', rase: 'Rasés' }], ['hair', ['#1d1512', '#4a2d1c', '#6b3f22', '#a8713a', '#d9b36c', '#b5482a', '#a9adad']]], ['Peau', ['skin', ['#f4d0b2', '#e0ac86', '#c98d63', '#a56c46', '#7a4a30', '#4f3022']]]];
const PRES = ['hairStyle', 'hair', 'skin', 'head', 'headColor', 'body'];
function room() {
  studio.mode = 'room'; studio.angle = 0.45; studio.near = false; const pres = (on) => { studio.near = on; if (on && Math.abs(studio.angle) > .6) studio.angle = .3; $('#pres').textContent = on ? 'Voir en entier' : 'Voir de près'; };
  screen('room', `<div class="bar" style="pointer-events:auto">${header('Vestiaire')}</div><button class="pill pres" id="pres">Voir de près</button><section class="room-ui" style="pointer-events:auto">${PARTS.map(([t, ...g]) => `<h3>${t}</h3>${g.map(([k, o, sub]) => `${sub ? `<h3>${sub}</h3>` : ''}<div class="sws" style="margin-bottom:10px">${Array.isArray(o) ? o.map((c, i) => `<button class="col" style="background:${c}" data-l="${k}" data-v="${c}" aria-label="${t}, couleur ${i + 1}" aria-pressed="${db.look[k] === c}"></button>`).join('') : Object.entries(o).map(([v, n]) => `<button class="opt" data-l="${k}" data-v="${v}" aria-pressed="${db.look[k] === v}">${n}</button>`).join('')}</div>`).join('')}`).join('')}</section>`, true);
  $('#pres').onclick = () => pres(!studio.near);
  $$('[data-l]').forEach((b) => b.onclick = () => { db.look[b.dataset.l] = b.dataset.v; save(); pres(PRES.includes(b.dataset.l)); // cheveux, peau… : on s'approche du visage
    studio.runner.setLook(db.look); $$(`[data-l=${b.dataset.l}]`).forEach((x) => x.setAttribute('aria-pressed', x === b)); });
}

/* ---------- Mode vidéo : la séance par-dessus une autre appli ---------- */
const bubble = natif ? new Bandeaux(natif) : new Bubble();
if (natif) bubble.reglages = () => ({ fond: S.bandOpacity, taille: S.bandSize });
const firstState = (plan) => bubbleState({ plan, at: stepAt(plan, 0), time: 0, dist: 0, speed: 0, hr: 0 });
async function pickApp(plan) {
  if (natif && !await natif.appel('bandeaux.droit')) {
    openLayer(`<div class="top"><h2>Autorise les bandeaux</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div><p class="note">Pour s’afficher par-dessus un film, Foulée a besoin de ton accord. Active « Foulée » dans l’écran qui s’ouvre, puis reviens ici.</p><p class="note">Si c’est grisé : Réglages, Applications, Foulée, menu ⋮, « Autoriser les paramètres restreints ».</p><div class="acts"><button class="btn" id="allow">Autoriser</button></div>`, { id: 'askband' });
    askedPlan = plan; $('#allow').onclick = () => natif.appel('bandeaux.demander').catch(() => toast('Ouvre Réglages, Applications, Foulée, « Afficher par-dessus ».')); return;
  }
  document.fonts?.load('600 40px Rubik').catch(() => {}); bubble.close(); bubble.prepare(firstState(plan)); // prête avant le clic
  openLayer(`<div class="top"><h2>Que veux-tu regarder ?</h2><button class="pill sq" data-close aria-label="Fermer">${I.close}</button></div><p class="note">${natif ? 'Ta séance s’affiche en deux bandeaux, en haut et en bas de la vidéo.' : 'Ta séance s’affiche dans une petite fenêtre par-dessus la vidéo.'}</p><div class="apps">${APPS.map((a) => `<button data-app="${a.id}" style="background:${a.color}">${a.name}</button>`).join('')}</div>${natif ? `<div class="panel">${[['autoSpeed', 'Vitesse automatique', 'Le tapis change seul de vitesse à chaque bloc. Accroche toujours la clé de sécurité.'], ['autoIncline', 'Pente automatique', 'Le tapis s’incline selon la séance'], ['hideTime', 'Cacher le temps', VERSION < 3 ? 'Il revient, avec des bips, à la fin de chaque bloc.' : 'Touche l’horloge, au milieu du bandeau du haut, pour le voir 5 secondes. Il revient aussi, avec des bips, à la fin de chaque bloc.']].map(([k, t, s]) => `<label class="row"><div>${t}<small>${s}</small></div><input class="sw" type="checkbox" role="switch" data-auto="${k}" ${S[k] ? 'checked' : ''}></label>`).join('')}</div>${VERSION < DERNIERE ? '<div class="dev"><b>Nouvelle version de l’appli</b><p class="note">Les bips s’entendent mieux par-dessus une vidéo. Installe-la par-dessus l’ancienne : tes profils restent en place.</p><a class="btn small" href="foulee.apk">Télécharger</a></div>' : ''}` : S.autoSpeed || S.autoIncline ? `<p class="note warn">Dans ce mode, la vitesse et la pente automatiques sont coupées : si la tablette met Foulée en veille, le tapis ne doit pas rester bloqué sur un bloc rapide. La fenêtre te dit quand changer, tu règles sur la console.</p>` : ''}`);
  $$('[data-auto]').forEach((e) => e.onchange = () => { S[e.dataset.auto] = e.checked; save(); });
  $$('[data-app]').forEach((b) => b.onclick = () => { const a = APPS.find((x) => x.id === b.dataset.app); showBubble(); startStream(plan, a); });
}
let askedPlan = null;
const showBubble = () => bubble.show().catch((e) => { if (run?.stream) paintStream(); toast(natif ? 'Les bandeaux ne se sont pas affichés : ' + e.message : Bubble.supported ? 'La fenêtre flottante ne s’est pas ouverte. Appuie sur « Afficher la fenêtre ».' : 'Ce navigateur ne permet pas la fenêtre flottante. Utilise l’écran partagé.'); console.warn(e.message); });
function startStream(plan, video) {
  world?.dispose(); world = null; const demo = !treadmill.connected; sim.speed = sim.wanted = 0;
  run = newRun({ route: 'lac', plan, demo }); run.stream = video;
  screen('stream', `<div class="live"><div class="now"><div id="wo"></div><div class="nums"><div><b id="sp">0,0</b><span>km/h</span></div><div><b id="ds">0,00</b><span>km</span></div><div><b id="tm">0:00</b><span>durée</span></div><div><b id="hr">–</b><span>bpm</span></div></div></div>
   <div class="side"><div id="wait"><h2>${demo ? 'Mode démo' : 'Prêt ?'}</h2><p>${demo ? 'Aucun tapis connecté. Règle la vitesse avec + et −.' : 'Accroche la clé de sécurité, puis démarre le tapis sur sa console. Le chrono partira tout seul.'}</p></div>
   ${demo ? '<div class="sim"><button id="mn" aria-label="Ralentir">−</button><span>Vitesse démo<b id="sv">0,0 km/h</b></span><button id="pl" aria-label="Accélérer">+</button></div>' : ''}<div id="go2"></div>${natif ? `<div class="band"><label>Fond des bandeaux<input type="range" id="bo" min="10" max="100" step="5" value="${S.bandOpacity}"></label><label>Hauteur<input type="range" id="bs" min="44" max="110" step="2" value="${S.bandSize}"></label></div>` : ''}<div class="acts"><button class="btn alt" id="pz">Pause</button>${demo ? '' : '<button class="btn red" id="stop">Arrêter le tapis</button>'}</div></div></div>`);
  if (natif) for (const [id, k] of [['bo', 'bandOpacity'], ['bs', 'bandSize']]) $('#' + id).oninput = (e) => { S[k] = +e.target.value; save(); bubble.regler(); };
  runButtons(); bubble.onchange = () => { if (run?.stream) paintStream(); }; paintStream(); wake(); run.stop = every(200, tick); tick();
}
function paintStream() {
  if (natif) {
    const box = $('#go2'), a = run.stream, on = bubble.open; if (!box) return;
    box.innerHTML = `${on ? '' : '<button class="btn" id="bb">Afficher les bandeaux</button>'}${a.pkg ? `<button class="btn ${on ? '' : 'alt'}" id="open">Ouvrir ${a.name}</button>` : ''}<p>${on ? (a.pkg ? 'Les bandeaux sont en place, lance ton film.' : 'Les bandeaux sont en place : ouvre ton appli depuis l’écran d’accueil.') + ' Pour mettre en pause ou terminer, reviens dans Foulée.' + (run.demo || !(S.autoSpeed || S.autoIncline) ? '' : treadmill.canControl ? ` ${S.autoSpeed && S.autoIncline ? 'La vitesse et la pente changent seules' : S.autoSpeed ? 'La vitesse change seule' : 'La pente change seule'} à chaque bloc.` : ' Le tapis n’accepte pas les consignes de l’appli : règle-le sur sa console.') : 'Affiche d’abord les bandeaux.'}</p>`;
    if (!on) $('#bb').onclick = showBubble; if (a.pkg) $('#open').onclick = async () => { if (!await natif.appel('ouvrir', { pkg: a.pkg }).catch(() => false)) toast(`${a.name} n’est pas installé sur cette tablette, ou porte un autre nom. Ouvre-le depuis l’écran d’accueil.`); }; return;
  }
  const box = $('#go2'); if (!box) return; const a = run.stream, link = appLink(a, ANDROID), on = bubble.open;
  box.innerHTML = `${on ? '' : `<button class="btn" id="bb" ${Bubble.supported ? '' : 'disabled'}>Afficher la fenêtre</button>`}${link ? `<a class="btn ${on ? '' : 'alt'}" id="open" href="${esc(link)}" target="_blank" rel="noopener">Ouvrir ${a.name}</a>` : ''}<p>${on ? (link ? 'La fenêtre est prête. Si le bouton n’ouvre pas la bonne appli, ouvre-la depuis l’écran d’accueil.' : 'La fenêtre est prête : ouvre ton appli depuis l’écran d’accueil.') : 'Affiche d’abord la fenêtre. Sinon, mets Foulée et ta vidéo côte à côte avec l’écran partagé.'}</p>`;
  if (!on) $('#bb').onclick = showBubble;
}

/* ---------- Course ---------- */
let audio; const beep = (f, d = .22, force = false) => { if (!S.sound && !force) return; if (VERSION >= 4) return natif.dire('bip', { f, d }); try { audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.45, audio.currentTime); g.gain.setValueAtTime(.45, audio.currentTime + d * .7); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + d); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + d); } catch { /* pas de son */ } };
let lock = null; const wake = async () => { if (natif) return natif.dire('ecran', { on: true }); try { lock = await navigator.wakeLock?.request('screen'); } catch { /* facultatif */ } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) comeBack(); });
function comeBack() { if (run) wake();
  if (run?.stream && run.lost > 10) { toast(`La tablette a mis Foulée en veille : ${fmtTime(run.lost)} de course non comptées.`); run.lost = 0; }
}
if (natif) {
  natif.on('tic', () => { if (run?.stream) tick(); }); natif.on('toucher', () => peek()); natif.on('retour', () => goBack(true)); natif.on('transfert', fetchTransfer);
  natif.on('reprise', async () => { comeBack(); if ($('#askband') && await natif.appel('bandeaux.droit')) pickApp(askedPlan); });
}

const newRun = ({ route, plan, demo }) => ({ route: routeOf(route), from: ROUTES[route].resume ? Profiles.resumeAt(db, route, routeOf(route).length) : { at: 0, laps: 0 }, kept: 0, plan, demo, pilot: new Pilot(), s: new Session({ title: plan?.name ?? ROUTES[route].name, weight: S.weight, demo }), shown: 0, speed: 0, paused: false, lastT: performance.now(), peek: 0, stepI: -1, beepAt: 99, done: false, moved: false, lost: 0 });
function startRun({ route, plan = null, pacer = 0 }) {
  if (TOUCH && !natif && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  screen('run', '<div class="hud wait"><h2>Préparation du parcours…</h2><i class="load"></i></div>');
  setTimeout(async () => {
    const here = $('.hud.wait'); let parc = null;
    if (gl && ROUTES[route].parc) { try { parc = await loadParc(); } catch { toast('Le parc n’a pas pu être téléchargé. Vérifie le Wi-Fi, puis réessaie.'); return freeRun(); } if (!here?.isConnected) return; }
    if (gl) { try { await loadDecor(ROUTES[route].parc ? 'parc' : route, S.quality === 'haute'); } catch { toast('Le décor n’a pas pu être téléchargé. Vérifie le Wi-Fi, puis réessaie.'); return freeRun(); } if (!here?.isConnected) return; }
    world?.dispose(); const from = ROUTES[route].resume ? Profiles.resumeAt(db, route, routeOf(route).length).at : 0; world = gl ? new World(route, db.look, { quality: S.quality, bots: S.bots, parc, gl }) : null; size(); const hare = pacer ? world?.addBot(from + 6, pacer, { top: '#f2b632', top2: '#1c2626', pattern: 'bande', head: 'casquette', headColor: '#f2b632', shoes: '#1c2626' }, 1.5) : null; if (hare) hare.hold = true; if (world) { try { await world.warm(from); } catch {} if (!here?.isConnected) return; flow.t = flow.n = 0; flow.lock = false; last = performance.now(); } canvas.style.visibility = 'visible';
    const demo = !treadmill.connected; sim.speed = sim.wanted = 0;
    run = newRun({ route, plan, demo });
    run.pacer = hare;
    hud(); wake(); run.stop = every(200, tick);
  }, 60);
}
function hud() {
  const r = run.route, long = r.def.resume, { k, box } = mapBox(r), th = long ? .4 : 1;
  app.innerHTML = `<div class="hud left"><b id="hr">–</b><p>bpm</p><b id="kc">0</b><p>kcal</p></div>
   <div class="hud main"><div><b id="tm">0:00</b><span>durée</span></div><div class="big"><b id="sp">0,0</b><span>km/h</span></div><div><b id="pc">–:––</b><span>min/km</span></div><div><b id="ds">0,00</b><span>km</span></div><div><b id="gr">0</b><span id="grl">pente</span></div></div>
   <div class="hud map"><svg viewBox="${box}" aria-hidden="true"><path d="${tracePath(r)}Z" fill="none" stroke="${long ? '#ffffff8c' : '#fff'}" stroke-width="${k * .05 * th}" stroke-linejoin="round"/>${long ? `<path id="did" fill="none" stroke="#ff6a3d" stroke-width="${k * .034}" stroke-linejoin="round"/>` : ''}${run.pacer ? `<circle id="mp" r="${k * .065}" fill="#f2b632"/>` : ''}<circle id="me" r="${k * (long ? .06 : .085)}" fill="#ff6a3d" stroke="#fff" stroke-width="${k * .03}"/></svg>${long ? '<p id="trip"></p>' : ''}</div>
   ${run.plan ? '<div class="hud wo" id="wo"></div>' : ''}
   <div class="hud prof"><svg viewBox="0 0 1000 66" preserveAspectRatio="none" aria-hidden="true"><path d="${profilePath(r, 1000, 66)}" fill="#ffffff52"/><clipPath id="cp"><rect id="cr" width="0" height="66"/></clipPath><path d="${profilePath(r, 1000, 66)}" fill="#ff6a3d" clip-path="url(#cp)"/></svg></div>
   ${run.demo ? '<div class="hud sim"><button id="mn" aria-label="Ralentir">−</button><span>Mode démo<b id="sv">0,0 km/h</b></span><button id="pl" aria-label="Accélérer">+</button></div>' : ''}
   <div class="hud ctl"><button class="pill" id="cam">${I.cam}Vue</button><button class="pill" id="pz">${I.pause}Pause</button>${run.demo ? '' : '<button class="pill stop" id="stop">Arrêter le tapis</button>'}</div>
   <div class="hud wait" id="wait"><h2>${run.demo ? 'Mode démo' : 'Prêt ?'}</h2><p>${run.demo ? `Aucun tapis connecté. Règle la vitesse avec + et −${TOUCH ? '' : ', ou les flèches ↑ ↓'}.` : 'Accroche la clé de sécurité, puis démarre le tapis sur sa console. Le chrono partira tout seul.'}</p></div>`;
  $('#cam').onclick = camera; runButtons();
}
function runButtons() {
  $('#pz').onclick = pause; if (run.demo) { $('#pl').onclick = () => sim.nudge(.5); $('#mn').onclick = () => sim.nudge(-.5); } else $('#stop').onclick = () => { treadmill.stop(); toast('Arrêt demandé au tapis. S’il continue, utilise la console ou la clé de sécurité.'); };
}
/** Montre le temps caché pendant 5 secondes. */
const peek = () => { if (!run?.plan || !S.hideTime || run.paused) return; run.peek = performance.now() + 5000; tick(); };
document.addEventListener('pointerdown', peek);
const camera = () => { if (world) world.view = (world.view + 1) % 3; };
const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
function tick() {
  if (!run) return; const now = performance.now(), hidden = () => timeHidden({ on: S.hideTime && r.plan, left: st?.left ?? 0, speed: r.speed, paused: r.paused, now, peek: r.peek }), gap = (now - run.lastT) / 1000, dt = Math.min(5, gap); run.lastT = now;
  if (gap > dt && run.speed > .4 && !run.paused) run.lost += gap - dt;
  const r = run, s = r.s; let st = r.plan ? stepAt(r.plan, s.time) : null;
  if (r.demo) { if (st && S.autoSpeed && (!r.stream || natif) && r.moved && sim.wanted > 0 && (r.stepI !== st.i || st.step.ramp && sim.wanted === r.auto)) sim.wanted = r.auto = st.speed; sim.tick(r.paused ? 0 : dt); r.speed = sim.speed; } else r.speed = treadmill.liveSpeed;
  const road = r.route.at(r.from.at + s.dist).grade, bump = road * S.difficulty / 100;
  const wanted = r.plan ? st?.incline ?? 0 : bump, grade = r.demo ? (r.plan ? wanted : road) : treadmill.incline;
  if (!r.paused) {
    const moving = s.tick(dt, { speed: r.speed, grade, hr: belt.live });
    if (moving && !r.moved) r.moved = true; if (r.pacer) { r.pacer.hold = !moving; r.pacer.s += (r.from.at + 6 + r.pacer.speed / 3.6 * s.time - r.pacer.s) * .3; } // calé sur le chrono, pas sur l'affichage
    $('#wait')?.toggleAttribute('hidden', moving || r.moved && r.demo && r.speed > 0);
    if (r.moved && !moving) { const w = $('#wait'); w.hidden = false; $('h2', w).textContent = 'Pause automatique'; $('p', w).textContent = !r.demo && !treadmill.connected ? 'Le tapis est déconnecté, reconnexion en cours…' : 'Le chrono reprend dès que tu cours.'; }
    if (!r.demo && (!r.stream || natif) && !(r.plan && !st)) r.pilot.tick(now, treadmill, { speed: r.plan && S.autoSpeed ? st?.speed : null, incline: S.autoIncline ? wanted : null, block: st?.i ?? null, cap: S.maxSpeed, ramp: st ? Math.sign(st.step.speed2 - st.step.speed) : 0 });
  } else if (r.pacer) r.pacer.hold = true;
  set('tm', fmtTime(s.time)); set('sp', fmtNum(r.speed)); set('pc', fmtPace(r.speed)); set('ds', fmtNum(s.dist / 1000, 2)); set('hr', belt.live ? String(belt.live) : '–'); set('kc', String(Math.round(s.kcal)));
  set('gr', r.demo || r.plan ? fmtNum(grade, r.plan ? 0 : 1) : fmtNum(road)); set('grl', r.demo || r.plan ? 'pente' : `pente · tapis ${fmtNum(treadmill.incline, 0)}`); set('sv', fmtNum(sim.wanted) + ' km/h');
  const pos = r.from.at + s.dist, a = r.route.at(pos); const me = $('#me'); me?.setAttribute('cx', a.x); me?.setAttribute('cy', a.z); $('#cr')?.setAttribute('width', (pos % r.route.length) / r.route.length * 1000);
  if (r.route.def.resume) {
    const at = pos % r.route.length, lap = Math.floor(pos / r.route.length), n = doneTo(r.route, at) / 6 | 0; set('trip', `${fmtNum(at / 1000)} / ${fmtNum(r.route.length / 1000)} km`);
    if (n !== r.drawn) { r.drawn = n; $('#did')?.setAttribute('d', tracePath(r.route, 0, n * 6 + 1)); }
    if (lap > (r.lap ?? 0)) { r.lap = lap; beep(900, .6); toast('Bravo, tu as couru dans toutes les allées du parc ! Une nouvelle boucle commence.'); }
    if (now - r.kept > 5000) { r.kept = now; hold(); }
  }
  if (r.pacer) { const b = r.route.at(r.pacer.s), m = $('#mp'); m.setAttribute('cx', b.x); m.setAttribute('cy', b.z); }
  if (r.plan) {
    st = stepAt(r.plan, s.time);
    if (st) {
      const { step, i, left } = st, next = r.plan.steps[i + 1], sec = Math.ceil(left);
      if (i !== r.stepI) { if (r.stepI >= 0) beep(1100, .5); r.stepI = i; r.beepAt = 99; $('#wo').innerHTML = `<span class="lf" id="lf"></span><h3>${esc(step.label)}</h3><div class="tg"><span id="tg"></span><small> km/h</small></div><p>pente <span id="tp"></span>${step.ramp ? ` · progressif, ${span(step.speed, step.speed2)} km/h${step.incline === step.incline2 ? '' : `, pente ${span(step.incline, step.incline2, 0)}`}` : ''}</p>${graph(r.plan, 'bars', i)}<p style="margin-top:9px">${next ? `Ensuite : ${esc(next.label)}, ${span(next.speed, next.speed2)} km/h` : 'Dernier bloc'}</p><p class="hint" id="ht"></p>`; }
      if (sec <= (S.hideTime ? 5 : 3) && sec < r.beepAt && r.speed > 0.4) { r.beepAt = sec; beep(700); }
      const off = r.speed - st.speed; set('tg', fmtNum(st.speed)); set('tp', String(st.incline)); set('lf', fmtTime(sec)); set('ht', r.speed < .4 || s.time - step.start < 8 ? '' : r.pilot.override ? 'Tu as la main jusqu’au prochain bloc' : off < -.6 ? 'Accélère un peu' : off > .6 ? 'Ralentis un peu' : '');
    } else if (!r.done) { r.done = true; beep(900, .6); $('#wo').innerHTML = '<h3>Séance terminée</h3><p>Ralentis tranquillement, puis arrête le tapis.</p>'; }
  }
  document.body.classList.toggle('notime', hidden());
  if (r.stream) bubble.update(bubbleState({ plan: r.plan, at: st, time: s.time, dist: s.dist, speed: r.speed, hr: belt.live, paused: r.paused, moved: r.moved, lost: !r.demo && !treadmill.connected, auto: !!natif && S.autoSpeed && !r.pilot.override && (r.demo || treadmill.canControl), hide: hidden() }));
}
/** Garde la place atteinte sur un long parcours, même si l'appli se ferme en pleine course. La démo ne compte pas. */
function hold() { const r = run; if (!r?.route.def.resume || r.demo || r.s.dist < 1) return; Profiles.keepPlace(db, r.route.id, r.from, r.s.dist, r.route.length); save(); }
addEventListener('pagehide', hold);
function pause() {
  if (!run || run.paused) return; run.paused = true; hold();
  openLayer(`<div class="top"><h2>Pause</h2></div><p class="note">${run.demo ? 'Le chrono est arrêté.' : 'Le chrono est arrêté, mais <b>le tapis tourne toujours</b> tant que tu ne l’arrêtes pas.'}</p><div class="acts"><button class="btn" id="rs">Reprendre</button><button class="btn alt" id="fin">Terminer la course</button>${run.demo ? '' : '<button class="btn red" id="st2">Arrêter le tapis</button>'}</div>`, { soft: false });
  document.body.classList.remove('notime'); $('#rs').onclick = resume; $('#fin').onclick = finish; if (!run.demo) $('#st2').onclick = () => treadmill.stop();
}
const resume = () => { run.paused = false; run.lastT = performance.now(); layer.innerHTML = ''; };
function finish() {
  const s = run.s, r = run; hold(); run.stop(); bubble.close(); if (natif) natif.dire('ecran', { on: false }); lock?.release().catch(() => {}); lock = null;
  if (s.dist < 50) { endRun(); toast('Course trop courte, non enregistrée.'); return; }
  if (!s.demo) { db.history.unshift(s.summary()); db.history.length = Math.min(500, db.history.length); save(); }
  const st = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  openLayer(`<div class="top"><h2>${esc(s.title)}</h2></div>${s.demo ? `<p class="note">Course en mode démo : elle ne compte pas dans ton total${r.route.def.resume ? ', et ta place dans le parc ne bouge pas' : ''}.</p>` : r.route.def.resume ? `<p class="note">Ta place est gardée : la prochaine fois, tu repars de <b>${fmtNum(db.resume[r.route.id]?.at / 1000 || 0)} km</b> sur ${fmtNum(r.route.length / 1000)}.</p>` : ''}<div class="stats">${st(fmtNum(s.dist / 1000, 2), 'km')}${st(fmtTime(s.time), 'durée')}${st(fmtPace(s.avgSpeed), 'min/km en moyenne')}${st(Math.round(s.climb) + ' m', 'dénivelé positif')}${st(Math.round(s.kcal), 'kcal estimées')}${st(s.avgHr || '–', 'bpm en moyenne')}</div>${s.splits.length ? `<div class="panel">${s.splits.map((t, i) => `<div class="row"><div>Kilomètre ${i + 1}</div><b>${fmtTime(t)}</b></div>`).join('')}</div>` : ''}<div class="acts" style="margin-top:20px"><button class="btn" id="hm">Retour à l’accueil</button>${s.demo ? '' : '<button class="btn alt" id="tcx">Exporter pour Garmin ou Strava</button>'}</div>`, { soft: false });
  $('#hm').onclick = endRun; if (!s.demo) $('#tcx').onclick = () => download(`foulee-${new Date(s.start).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.tcx`, toTcx(s), 'application/xml');
}
function endRun() { run?.stop?.(); bubble.close(); run = null; world?.dispose(); world = null; home(); }
function goBack(leave) {
  if (run) { if (!run.paused) pause(); else if ($('#rs')) resume(); } else if ($('#pno')) $('#pno').click(); else if (layer.innerHTML) closeLayer(); else if (!['home', 'choose'].includes(document.body.className)) home(); else if (leave) natif.dire('quitter');
}
addEventListener('beforeunload', (e) => { if (run?.moved) e.preventDefault(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return goBack();
  if (!run || run.paused) return;
  if (e.key === 'c' || e.key === 'C') camera(); if (run.demo && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { sim.nudge(e.key === 'ArrowUp' ? .5 : -.5); e.preventDefault(); }
});

/* ---------- Démarrage (et vignettes : ?thumb=lac|col|neige|vestiaire) ---------- */
const thumb = new URLSearchParams(location.search).get('thumb');
if (thumb && ROUTES[thumb]) { screen('thumb', '', true); const qs = new URLSearchParams(location.search); await loadDecor(ROUTES[thumb].parc ? 'parc' : thumb, (qs.get('q') ?? 'haute') === 'haute'); world = new World(thumb, db.look, { gl, bots: false, quality: qs.get('q') ?? 'haute', parc: ROUTES[thumb].parc ? await loadParc() : null }); window.world = world; world.view = +(qs.get('view') ?? 0); world.free = qs.get('cam')?.split(',').map(Number); const at = +(qs.get('at') ?? { plaine: 2300, lac: 640, col: 1500, neige: 900, parc_tout: 60 }[thumb]); [['#e0452f', -1.9], ['#2f6fd6', 1.6], ['#f2b632', -1.4], ['#7a4bc2', 1.9]].forEach(([top, lane], i) => world.addBot(at + 7 + i * 6, 10, { top, pattern: 'uni', hairStyle: ['court', 'long', 'chignon', 'afro'][i] }, lane)); size(); for (let i = 0; i < 40; i++) [world.runner, ...world.bots.map((b) => b.r)].forEach((r) => r.animate(.05, 10)); run = { shown: at, speed: 10, from: { at: 0 }, s: { dist: at } }; }
else if (thumb) { studio.mode = 'thumb'; studio.runner.root.scale.setScalar(1.35); studio.runner.root.position.set(-.62, -.72, 0); studio.angle = -.5; screen('thumb', '', true); studio.scene.background = new T.Color('#6a55b0'); }
else { who(); if (natif) fetchTransfer(); if (new URLSearchParams(location.search).get('appli') === 'absente') toast('L’appli Android n’est pas encore installée : télécharge-la d’abord dans Paramètres.'); }
