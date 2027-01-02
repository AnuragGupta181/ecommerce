/* Counter (POS) offline support: keeps the POS page and the app's static files, so a laptop that
 * loses the internet can still open /vendor/pos and bill into its local queue. Data (catalog,
 * queue) lives in localStorage, not here. Network first for pages, so online always gets fresh. */
const CACHE = "haat-pos-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith("haat-pos-") && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) void cache.put(request, response.clone());
        return response;
      }),
    );
    return;
  }

  if (request.mode === "navigate" && url.pathname === "/vendor/pos") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) void caches.open(CACHE).then((cache) => cache.put("/vendor/pos", response.clone()));
          return response;
        })
        .catch(() => caches.match("/vendor/pos").then((hit) => hit ?? Response.error())),
    );
  }
});
