/*
 * Igra bez mreže: datoteke igre spremaju se u preglednik.
 * - Datoteke igre: prvo mreža (da je verzija uvijek svježa), a bez mreže spremljena kopija.
 * - Fontovi: spremljena kopija, ako je ima.
 * - Poslužitelj za račune (Supabase) i sve ostalo ide izravno na mrežu.
 */
const CACHE = 'gds-v5';
const CORE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'js/pravila.js',
  'js/rjecnik.js',
  'js/korisnici.js',
  'js/config.js',
  'js/racun.js',
  'js/zvuk.js',
  'js/statistika.js',
  'js/racunalo.js',
  'js/karta.js',
  'js/soba.js',
  'js/cinjenice.js',
  'js/ucenje.js',
  'js/postignuca.js',
  'js/izazov.js',
  'js/ikone.js',
  'js/rjecnik-prosireni.js',
  'fonts/nunito-latin.woff2',
  'fonts/nunito-latin-ext.woff2',
  'fonts/baloo-2-latin.woff2',
  'fonts/baloo-2-latin-ext.woff2',
  'fonts/caveat-700-latin.woff2',
  'fonts/caveat-700-latin-ext.woff2',
  'js/atlas.js',
  'js/svijet.js',
  'js/realtime.js',
  'js/app.js'
];
const NETWORK_WAIT_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(CORE.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(request) {
  return caches.open(CACHE).then(cache => {
    const network = fetch(request).then(res => {
      if (res && res.ok) cache.put(request, res.clone());
      return res;
    });
    const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_WAIT_MS));
    const cached = () => cache.match(request, { ignoreSearch: true })
      .then(hit => hit || (request.mode === 'navigate' ? cache.match('index.html') : null));
    // Prvo mreža; ako ne stigne na vrijeme ili je nema, spremljena kopija.
    return Promise.race([network.catch(() => null), timeout])
      .then(res => res || cached().then(hit => hit || network));
  });
}

function cacheFirst(request) {
  return caches.open(CACHE).then(cache => cache.match(request).then(hit => hit || fetch(request).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  })));
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req));
  }
});
