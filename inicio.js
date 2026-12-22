/* Ares — início: configuração do Sentry (antes do loader assíncrono)
   e decisão modo-app/modo-site antes da primeira pintura.
   Extraído do index.html em 22/12/2026 (Engenheiro). */
window.sentryOnLoad = function () {
  Sentry.init({
    tracesSampleRate: 0,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    sendDefaultPii: false,
    enableLogs: false,
    integrations: function (padrao) {
      return padrao.filter(function (i) {
        return ["Replay", "BrowserTracing", "Feedback", "BrowserSession"].indexOf(i.name) === -1;
      });
    },
    beforeSend: function (evento) {
      try {
        if (evento.request && evento.request.url) {
          evento.request.url = evento.request.url.split("?")[0].split("#")[0];
          delete evento.request.query_string;
          delete evento.request.cookies;
          delete evento.request.headers;
        }
        if (evento.breadcrumbs) {
          evento.breadcrumbs.forEach(function (b) {
            if (b.data && b.data.url) b.data.url = String(b.data.url).split("?")[0].split("#")[0];
          });
        }
        delete evento.user;
      } catch (e) {}
      return evento;
    }
  });
};

(function () {
  var app = window.matchMedia("(display-mode: standalone)").matches ||
            window.matchMedia("(display-mode: fullscreen)").matches ||
            window.matchMedia("(display-mode: minimal-ui)").matches ||
            window.navigator.standalone === true ||
            document.referrer.indexOf("android-app://") === 0 ||
            navigator.userAgent.indexOf("AresApp/") >= 0;
  document.documentElement.className += app ? " modo-app" : " modo-site";
  /* Cinzel/Cormorant/Inter só existem na tela de baixar (design
     aprovado); o aplicativo usa a fonte do sistema. Pedir as fontes
     só no modo-site — e só os pesos que a tela usa (Cinzel 500 na
     chamada, Cormorant 500/600 nas instruções, Inter 700 no botão) —
     tira três famílias do caminho de abertura do app. */
  if (!app) {
    var fontes = document.createElement("link");
    fontes.rel = "stylesheet";
    fontes.href = "https://fonts.googleapis.com/css2?family=Cinzel:wght@500" +
      "&family=Cormorant+Garamond:wght@500;600&family=Inter:wght@700&display=swap";
    document.head.appendChild(fontes);
  }
  /* ajustes salvos (tema/fonte/movimento/alvos) valem so no modo-app;
     a tela de baixar nunca muda. Aplicados aqui para nao piscar. */
  if (app) {
    try {
      var aj = JSON.parse(localStorage.getItem("ares-ajustes") || "{}");
      var raiz = document.documentElement;
      if (["escuro", "claro", "contraste", "sepia"].indexOf(aj.tema) >= 0)
        raiz.dataset.tema = aj.tema;
      if (aj.fonte >= 90 && aj.fonte <= 130)
        raiz.style.setProperty("--escala", aj.fonte / 100);
      if (aj.movimento) raiz.classList.add("sem-movimento");
      if (aj.alvos) raiz.classList.add("alvos-grandes");
    } catch (e) { /* sem armazenamento, padrao */ }
  }
})();
