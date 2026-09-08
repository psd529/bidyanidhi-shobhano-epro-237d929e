// Minimal offline-first service worker for Bidyanidhi ERP.
// Cache-first for static assets, network-first for navigation & API.
const CACHE = "bidyanidhi-v1";
const CORE = ["/", "/manifest.webmanifest", "/icon-512.png", "/favicon.ico"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CORE))
      .catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never cache Supabase / API calls — always network.
  if (url.hostname.includes("supabase.co") || url.pathname.startsWith("/api/")) return;

  // Navigation: network-first, fallback to cached shell.
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches
            .open(CACHE)
            .then((c) => c.put(req, copy))
            .catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("/"))),
    );
    return;
  }

  // Static assets: cache-first.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req)
            .then((res) => {
              if (res.ok) {
                const copy = res.clone();
                caches
                  .open(CACHE)
                  .then((c) => c.put(req, copy))
                  .catch(() => {});
              }
              return res;
            })
            .catch(() => cached),
      ),
    );
  }
});
