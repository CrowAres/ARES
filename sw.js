/* Ares — service worker: abre offline com os últimos dados salvos. */
const CACHE = "ares-v2";
const ESSENCIAIS = ["./", "index.html", "dados.json", "manifest.webmanifest"];

self.addEventListener("install", evento => {
  evento.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ESSENCIAIS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", evento => {
  evento.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(c => c !== CACHE).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", evento => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== "GET") return;

  // Página e dados do robô: rede primeiro, cache como reserva offline.
  if (url.origin === self.location.origin) {
    evento.respondWith(
      fetch(evento.request)
        .then(resposta => {
          const copia = resposta.clone();
          caches.open(CACHE).then(cache => cache.put(evento.request, copia));
          return resposta;
        })
        .catch(() => caches.match(evento.request, { ignoreSearch: true })
          .then(salvo => salvo || caches.match("index.html")))
    );
    return;
  }

  // Fontes e bibliotecas de CDN: cache primeiro (mudam raramente).
  if (url.hostname.endsWith("gstatic.com") || url.hostname.endsWith("googleapis.com") ||
      url.hostname.endsWith("jsdelivr.net")) {
    evento.respondWith(
      caches.match(evento.request).then(salvo => salvo || fetch(evento.request).then(resposta => {
        const copia = resposta.clone();
        caches.open(CACHE).then(cache => cache.put(evento.request, copia));
        return resposta;
      }))
    );
  }
  // APIs ao vivo: direto na rede, sem cache (dado velho não serve).
});
