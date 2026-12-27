/* Guarda el juego en el móvil para jugar sin conexión.
   Al publicar cambios hay que subir VERSION. */
const PREFIJO = 'desenreda-', VERSION = PREFIJO + '2';
const FICHEROS = ['./', 'index.html', 'estilo.css', 'motor.js', 'generador.js', 'taller.js', 'niveles.js', 'juego.js', 'manifest.webmanifest', 'iconos/icono-192.png', 'iconos/icono-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FICHEROS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  // Solo borra versiones viejas de este juego: el dominio puede alojar otros proyectos.
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIJO) && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
