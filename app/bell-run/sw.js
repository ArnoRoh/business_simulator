// Cache this trial only. Its files and cache name are independent of the season.
const scope = self.registration.scope;
const prefix = 'bell-run:' + scope + ':';
const cacheName = prefix + 'market-20261213-1';
const files = [
  'index.html', 'style.css', 'game.js', 'model.js', 'words.js',
  'market-model.js', 'market-scene.js', 'market.js', 'market-words.js',
  'square.webp', 'cart.webp', 'cook.webp', 'customers.webp', 'goods.webp',
  'stall.webp', 'ride.webp', 'payday.webp', 'rider.webp', 'tray.webp',
].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.hash = '';
  const key = url.href === scope ? new URL('index.html', scope).href : url.href;
  if (!files.includes(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(event.request)));
});
