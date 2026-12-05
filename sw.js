// Service worker: aplikacja uruchamia się także bez internetu i aktualizuje się sama w tle.
const CACHE = "razem-v1";
const FILES = [
  "./", "index.html", "razem.css", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png",
  "platform-web.js", "words.js", "questions.js", "razem-core.js", "razem-love.js", "razem-films.js",
  "razem-music.js", "razem-calendar.js", "razem-draw.js", "razem-games.js", "razem-start.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// najpierw z pamięci (szybko), a w tle pobierz nowszą wersję na następne uruchomienie
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => cached);
    return cached || fresh;
  }));
});
