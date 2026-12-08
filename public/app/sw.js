// Service worker de la PWA DwaDZ (web uniquement : jamais enregistré dans l'app native).
// - L'interface (HTML, CSS, JS, icônes) est mise en cache : l'app s'ouvre même hors ligne.
// - Les appels à l'API (dzair-pharma.net) ne sont pas interceptés : l'app gère
//   elle-même son cache de données et le bandeau « hors ligne ».
// Changer VERSION à chaque déploiement pour forcer la mise à jour du cache.
var VERSION = 'dwadz-pwa-v3';
var SHELL = [
  './',
  'index.html',
  'styles.css',
  'i18n.js',
  'canal.js',
  'allergies.js',
  'app.js',
  'manifest.json',
  'vendor/dwadz-icons/dwadz-icons.css',
  'vendor/dwadz-icons/dwadz-icons.js',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/leaflet.js',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(VERSION).then(function (cache) { return cache.addAll(SHELL); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Pages : réseau d'abord (dernière version), cache si hors ligne.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(VERSION).then(function (cache) { cache.put('index.html', copy); });
      return res;
    }).catch(function () { return caches.match('index.html'); }));
    return;
  }

  // Fichiers statiques : cache immédiat, rafraîchi en arrière-plan.
  event.respondWith(caches.match(req).then(function (cached) {
    var network = fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(VERSION).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () { return cached; });
    return cached || network;
  }));
});
