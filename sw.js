// Hügelwerk – sw.js (Service Worker)
// Macht das Spiel offline spielbar: Alle Dateien werden zwischengespeichert.
// Mit Internet wird immer zuerst die neueste Version geholt (neue Abende kommen sofort an),
// ohne Internet nimmt das Spiel die gespeicherte Kopie.
const CACHE = 'huegelwerk-v22';
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './fonts/alegreya-sans-500.woff2', './fonts/alegreya-sans-800.woff2',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png',
  './bilder/armory.png',
  './bilder/bakery.png',
  './bilder/barracks.png',
  './bilder/brewery.png',
  './bilder/butcher.png',
  './bilder/castle.png',
  './bilder/donkeyfarm.png',
  './bilder/farm.png',
  './bilder/fisher.png',
  './bilder/forester.png',
  './bilder/fortress.png',
  './bilder/guardhouse.png',
  './bilder/hq.png',
  './bilder/hunter.png',
  './bilder/mill.png',
  './bilder/mineCoal.png',
  './bilder/mineGold.png',
  './bilder/mineGranite.png',
  './bilder/mineIron.png',
  './bilder/mint.png',
  './bilder/pigfarm.png',
  './bilder/quarry.png',
  './bilder/sawmill.png',
  './bilder/smelter.png',
  './bilder/storehouse.png',
  './bilder/toolsmith.png',
  './bilder/watchtower.png',
  './bilder/weaponsmith.png',
  './bilder/well.png',
  './bilder/woodcutter.png',
  "./js/ansicht.js",
  "./js/arbeiter.js",
  "./js/bevoelkerung.js",
  "./js/daten.js",
  "./js/waren-bilder.js",
  "./js/esel.js",
  "./js/gebaeude.js",
  "./js/gelaende-zeichnen.js",
  "./js/reiche.js",
  "./js/karte.js",
  "./js/militaer.js",
  "./js/natur.js",
  "./js/objekte-zeichnen.js",
  "./js/animation.js",
  "./js/landschaft.js",
  "./js/soldaten.js",
  "./js/gegner.js",
  "./js/kampf.js",
  "./js/speichern.js",
  "./js/menue.js",
  "./js/statistik.js",
  "./js/klang.js",
  "./js/start.js",
  "./js/steuerung.js",
  "./js/traeger.js",
  "./js/verteilung.js",
  "./js/wege.js",
  "./js/wirtschaft.js",
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })                      // zuerst die neueste Version
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))   // offline: gespeicherte Kopie
  );
});
