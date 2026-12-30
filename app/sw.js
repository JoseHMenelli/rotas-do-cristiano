/* SERVICE WORKER: guarda o próprio app no celular, para ele abrir sem internet.
   Mudou qualquer arquivo do app? Aumente a VERSAO aqui, senão o celular continua com o antigo. */
const VERSAO = 'rotas-1.0.0';
const ARQUIVOS = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'vendor/leaflet.js', 'vendor/leaflet.css', 'icones/icone-180.png', 'icones/icone-192.png', 'icones/icone-512.png',
  'js/mapa-es.js', 'js/regras.js', 'js/banco.js', 'js/sincronia.js', 'js/mapa.js', 'js/app.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('rotas-') && k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;       // planilha e ruas vão direto para a internet
  e.respondWith(caches.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
