/* Ares — service worker: abre offline com os últimos dados salvos.
   Segurança: só guarda respostas OK; nada de terceiros em
   "cache primeiro" eterno (fontes são rede primeiro). */
const CACHE = "ares-v11";
const ESSENCIAIS = ["./", "index.html", "dados.json", "manifest.webmanifest",
  "astronomy.browser.min.js", "qrcode.min.js"];
/* three.min.js, estrelas.js, espaco3d.js, mapa.js, maplibre-gl.js/.css,
   cripto-vivo.js, epic.js e aba-*.js NÃO são essenciais: só são baixados ao abrir
   a aba de cada um (carregamento preguiçoso) e aí o guardarSeOk abaixo
   os guarda para uso offline nas próximas vezes. */

self.addEventListener("install", evento => {
  evento.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ESSENCIAIS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", evento => {
  evento.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(c => c.startsWith("ares-v") && c !== CACHE).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

function guardarSeOk(pedido, resposta) {
  if (resposta && resposta.ok) {
    const copia = resposta.clone();
    caches.open(CACHE).then(cache => cache.put(pedido, copia));
  }
  return resposta;
}

self.addEventListener("fetch", evento => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== "GET") return;

  // Página, dados do robô e bibliotecas locais: rede primeiro,
  // cache como reserva offline. Erro (404/500) nunca é guardado.
  if (url.origin === self.location.origin) {
    evento.respondWith(
      fetch(evento.request)
        .then(resposta => guardarSeOk(evento.request, resposta))
        .catch(() => caches.match(evento.request, { ignoreSearch: true })
          .then(salvo => salvo || caches.match("index.html")))
    );
    return;
  }

  // Fontes do Google: rede primeiro, cache só como reserva offline.
  if (url.hostname === "fonts.gstatic.com" || url.hostname.endsWith(".gstatic.com") || url.hostname === "fonts.googleapis.com" || url.hostname.endsWith(".googleapis.com")) {
    evento.respondWith(
      fetch(evento.request)
        .then(resposta => guardarSeOk(evento.request, resposta))
        .catch(() => caches.match(evento.request))
    );
  }
  // APIs ao vivo: direto na rede, sem cache (dado velho não serve).
});

/* Avisos por tópico (Lote 6): só aparecem se o usuário assinar no card. */
self.addEventListener("push", evento => {
  let d = {}; try { d = evento.data.json(); } catch (e) {}
  evento.waitUntil(self.registration.showNotification(d.titulo || "Ares", {
    body: d.texto || "", icon: "icon-192.png", tag: d.topico || "ares",
    data: { url: d.url || "./" } }));
});
self.addEventListener("notificationclick", evento => {
  evento.notification.close();
  evento.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(cs => { for (const c of cs) if ("focus" in c) return c.focus();
      return clients.openWindow(evento.notification.data.url); }));
});
