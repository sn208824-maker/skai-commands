/* SKAi — 250 команд ИИ: офлайн-кэш оболочки приложения */
var CACHE = 'skai-commands-v1';
var ASSETS = [
  './', './index.html', './manifest.json',
  './assets/style.css', './assets/app.js', './assets/commands-1.js', './assets/commands-2.js', './assets/commands-3.js',
  './assets/img/hero-commands.webp', './assets/img/icon-192.png', './assets/img/icon-512.png',
  './assets/img/icon-maskable-192.png', './assets/img/icon-maskable-512.png', './assets/img/apple-touch-icon.png', './assets/img/favicon.png',
  './assets/img/qr-instagram.png', './assets/img/qr-whatsapp.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return res;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (e.request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
