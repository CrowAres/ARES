/* Ares — porta de entrada: convite de instalação, service worker,
   anel de pontos da logo e, só no modo-app, a busca do app.js.
   Extraído do index.html em 22/12/2026 (Engenheiro). */
/* porta de entrada: botão baixar usa o convite de instalação do navegador */
(function () {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js").catch(function () { /* offline é bônus */ });
    });
  }
  var convite = null;
  window.addEventListener("beforeinstallprompt", function (evento) {
    evento.preventDefault();
    convite = evento;
  });
  window.addEventListener("appinstalled", function () {
    var aviso = document.getElementById("porta-aviso");
    if (aviso) aviso.textContent = "Instalado! Abra o Ares pelo ícone na sua tela inicial. ⛧";
  });
  var botao = document.getElementById("btn-baixar");
  if (!botao) return;
  botao.addEventListener("click", async function () {
    var aviso = document.getElementById("porta-aviso");
    if (convite) {
      convite.prompt();
      var escolha = await convite.userChoice.catch(function () { return null; });
      convite = null;
      if (escolha && escolha.outcome === "accepted") {
        aviso.textContent = "Instalando… depois abra o Ares pelo ícone na sua tela inicial. ⛧";
      } else {
        aviso.textContent = "Sem problema — quando quiser, toque em Baixar de novo.";
      }
    } else {
      aviso.textContent = "Seu navegador não mostrou o botão automático — siga o passo a passo do seu aparelho aqui embaixo. ⛧";
    }
  });
})();

/* anel 3D envolvendo o nome: pausa, volta completa, pausa, repete */
(function () {
  var logos = document.querySelectorAll(".logo-viva");
  if (!logos.length) return;
  var reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INCLINA = 0; /* inclinação do anel, radianos */
  function desenha(giro) {
    logos.forEach(function (logo) {
      var W = logo.clientWidth, H = logo.clientHeight;
      var atras = logo.querySelectorAll(".pontos.atras i");
      var frente = logo.querySelectorAll(".pontos.frente i");
      for (var k = 0; k < 5; k++) {
        var a = giro + Math.PI / 2 + k * (Math.PI * 2 / 5);
        var prof = Math.sin(a); /* 1 = frente (baixo), -1 = atrás (cima) */
        var dx = Math.cos(a) * W * 0.475;
        var dy = prof * H * 0.40;
        var x = W / 2 + dx * Math.cos(INCLINA) - dy * Math.sin(INCLINA);
        var y = H / 2 + dx * Math.sin(INCLINA) + dy * Math.cos(INCLINA);
        var esc = 1;
        var op = 1;
        var alvo = frente[k];
        var outro = atras[k];
        alvo.style.left = x + "px"; alvo.style.top = y + "px";
        alvo.style.transform = "translate(-50%,-50%) scale(" + esc + ")";
        alvo.style.opacity = op;
        outro.style.opacity = 0;
      }
    });
  }
  if (reduz) { desenha(0); return; }
  var inicio = performance.now();
  (function quadro(agora) {
    var t = ((agora - inicio) / 1000) % 9;
    var giro = 0;
    if (t > 2.7 && t < 6.3) {
      var u = (t - 2.7) / 3.6;
      giro = (u < .5 ? 2*u*u : 1 - Math.pow(-2*u + 2, 2) / 2) * Math.PI * 2;
    } else if (t >= 6.3) giro = Math.PI * 2;
    desenha(giro);
    requestAnimationFrame(quadro);
  })(inicio);
})();

/* conteúdo completo só dentro do aplicativo instalado */
if (document.documentElement.classList.contains("modo-app")) {
  var scriptApp = document.createElement("script");
  scriptApp.src = "app.js";
  document.body.appendChild(scriptApp);
}
