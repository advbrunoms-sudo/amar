// Guarda o app no celular pra abrir sem sinal
const CACHE = 'amar-v5';
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const ARQUIVOS = ['./', 'index.html', 'estilo.css', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  SDK + 'firebase-app.js', SDK + 'firebase-auth.js', SDK + 'firebase-firestore.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('amar-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// abre sempre pelo que está guardado no celular (não espera sinal fraco); versão nova entra quando o CACHE muda
self.addEventListener('fetch', (e) => {
  const url = e.request.url;
  if (e.request.method !== 'GET' || (!url.startsWith(self.registration.scope) && !url.startsWith(SDK))) return;
  const guardar = (r) => { if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); } return r; };
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((g) => g || fetch(e.request).then(guardar)));
});
