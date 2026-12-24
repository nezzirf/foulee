// Réseau d'abord (toujours la dernière version), copie locale si la salle n'a pas de Wi-Fi.
const CACHE = 'foulee-v5', FILES = ["./","index.html","style.css","manifest.webmanifest","js/clock.js","js/crowd.js","js/import.js","js/main.js","js/nature.js","js/parc-routes.js","js/parc.js","js/profiles.js","js/protocol.js","js/runner.js","js/session.js","js/stream.js","js/treadmill.js","js/workouts.js","js/world.js","vendor/rubik-latin-wght-italic.woff2","vendor/rubik-latin-wght-normal.woff2","vendor/three.core.js","vendor/three.module.js","img/col.jpg","img/icon-512.png","img/lac.jpg","img/neige.jpg","img/vestiaire.jpg","img/plaine.jpg","img/parc_tour.jpg","img/parc_lac.jpg","img/parc_jardin.jpg","data/parc.gz","data/runner.gz"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('foulee-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
