// Service worker tối giản: chỉ cache tài nguyên tĩnh công khai để cho phép cài đặt PWA.
// Không cache trang riêng tư hay dữ liệu API để tránh lộ dữ liệu giữa các phiên.
const CACHE = "eduverse-static-v1";
const STATIC = ["/icons/icon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (!url.pathname.startsWith("/icons/")) return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
