// Guarda o app no celular pra abrir sem sinal
const CACHE = 'amar-v2';
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  SDK + 'firebase-app.js', SDK + 'firebase-auth.js', SDK + 'firebase-firestore.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('amar-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = e.request.url;
  const meu = url.startsWith(self.registration.scope), sdk = url.startsWith(SDK);
  if (e.request.method !== 'GET' || (!meu && !sdk)) return;
  const guardar = (r) => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); } return r; };
  e.respondWith(sdk
    ? caches.match(e.request).then((g) => g || fetch(e.request).then(guardar))
    : fetch(e.request).then(guardar).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
