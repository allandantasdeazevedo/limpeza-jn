// Guarda só as telas. Registros e fotos nunca ficam aqui.
const V = 'lj-3', A = ['./', 'index.html', 'app.css', 'app.js', 'equipe.js', 'geo.js', 'config.js', 'leaflet.js', 'leaflet.css', 'icone.svg', 'icone-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(A))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('lj-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))); });
