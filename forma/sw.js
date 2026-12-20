// Generated as sw.js with a digest of the app and all install assets.
const base = new URL("./", self.location);
const prefix = "forma:" + base.pathname + ":";
const cacheName = prefix + "59026de69a8329ab";
const urls = ["Forma.html","manifest.webmanifest","apple-touch-icon.png","icon-192.png","icon-512.png"].map((p) => new URL(p, base).href);
const entry = urls[0];
const pages = new Set([base.href, new URL("index.html", base).href, entry]);
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(
        urls.map((url) => new Request(url, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(prefix) && k !== cacheName)
          .map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  const key = pages.has(url.href) ? entry : url.href;
  if (!urls.includes(key)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const hit = await cache.match(key);
      if (hit) return hit;
      const res = await fetch(event.request);
      if (res.ok) event.waitUntil(cache.put(key, res.clone()));
      return res;
    })(),
  );
});
