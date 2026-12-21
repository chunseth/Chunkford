// Increment when the app shell or bundled data changes.
const CACHE = 'chunkford-bible-v4';
const ROOT = new URL('./', self.location);
const assets = [
  './', './index.html', './bible.css', './app.js', './scripture.mjs', './manifest.webmanifest',
  './assets/icon.svg', './assets/apple-touch-icon.png', './assets/icon-192.png', './assets/icon-512.png', './assets/icon-maskable.png',
  './assets/fjord.webp', './assets/spectral.woff2',
  './data/web.json', './data/bsb.json', './data/kjv.json', './data/asv.json', './data/references.json',
].map(path => new URL(path, ROOT).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(assets.map(url => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const versions = await caches.keys();
    await Promise.all(versions.filter(name => name.startsWith('chunkford-bible-') && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const key = event.request.mode === 'navigate' && (url.pathname === ROOT.pathname || url.pathname === ROOT.pathname + 'index.html')
    ? ROOT.href
    : url.href;
  if (!assets.includes(key)) return;
  event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(key)) ?? fetch(event.request)));
});
