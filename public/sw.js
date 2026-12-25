// MEMORA minimal Service Worker for PWA installability.
// Private signed media URLs are never permanently cached in CacheStorage.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // Always bypass for API routes and signed storage URLs
  if (url.pathname.startsWith("/api/") || url.origin !== self.location.origin) {
    return;
  }
});
