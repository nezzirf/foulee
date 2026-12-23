// Réseau d'abord (toujours la dernière version), copie locale si la salle n'a pas de Wi-Fi.
const CACHE = 'foulee-v1', FILES = ["./","index.html","style.css","manifest.webmanifest","js/main.js","js/protocol.js","js/runner.js","js/session.js","js/treadmill.js","js/workouts.js","js/world.js","vendor/rubik-latin-wght-italic.woff2","vendor/rubik-latin-wght-normal.woff2","vendor/three.core.js","vendor/three.module.js","img/col.jpg","img/lac.jpg","img/neige.jpg","img/vestiaire.jpg","img/icon-512.png"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); } return r; })
    .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
