// Klung Stock service worker (hand-written, no build step).
// - pages: network first, cached copy when offline (so the installed app still opens)
// - /_next/static/*, icons: cache first (file names are hashed)
// - /api/*: never cached — stock must be live
// bump when this file or an icon / logo in public/ changes: the old caches are dropped on activate
const VERSION = "v2";
const PAGES = `klung-pages-${VERSION}`;
const STATIC = `klung-static-${VERSION}`;
const SHELL = ["/", "/in", "/out", "/stock", "/offline.html", "/logo.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(SHELL).catch(() => undefined)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (![PAGES, STATIC].includes(key)) await caches.delete(key);
      await self.clients.claim();
    })()
  );
});

// the page asks to switch to a waiting new version ("อัปเดต")
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) (await caches.open(PAGES)).put(req, res.clone());
          return res;
        } catch {
          const cache = await caches.open(PAGES);
          return (await cache.match(req, { ignoreSearch: true })) ?? (await cache.match("/")) ?? (await cache.match("/offline.html"));
        }
      })()
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC);
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })()
    );
  }
});
