/* ================================================================
   Ares — Lote 4 (robô diário), aba espaco: Lançamentos de foguetes e APOD da NASA.
   Contrato: window.AresExtraLote4Espaco = { iniciar(ctx) }, 1x ao
   abrir a aba. Tudo vem do dados.json via ctx.buscarRobo() — nenhuma
   chamada de rede própria, nenhum domínio novo de connect-src
   (imagens externas já cobertas por img-src https:).
   Prévias: título + dado principal fora; detalhe em .completo
   (oculto), expandido por window.AresPrevia.registrar se existir,
   senão por botão local Ver mais/Recolher. Campo ausente/null do
   robô vira aviso honesto "indisponível hoje", sem quebrar a aba.
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote4Espaco) return;
  var ABA = "espaco";
  var ctx = null, iniciado = false, catalogo = [];
  var esc = function (s) { return String(s == null ? "" : s); };
  var urlSegura = function () { return "#"; };
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function sub(titulo) {
    var g = el("div", "grid");
    ctx.secao.appendChild(el("h2", "sub", esc(titulo)));
    ctx.secao.appendChild(g);
    return g;
  }
  /* Prévia: título + dado principal fora; detalhe em .completo (oculto).
     Usa window.AresPrevia.registrar se o mecanismo genérico existir;
     senão, botão local Ver mais/Recolher faz o mesmo papel. */
  function card(g, rotulo, largo, sinonimos) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.setAttribute("data-previa", "lote4");
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">buscando…</div>' +
      '<div class="detail"></div><div class="acao"></div>' +
      '<div class="completo" data-completo hidden></div>';
    g.appendChild(s);
    var r = { card: s, big: s.querySelector(".big"),
      detail: s.querySelector(".detail"), acao: s.querySelector(".acao"),
      completo: s.querySelector(".completo") };
    if (window.AresPrevia && typeof window.AresPrevia.registrar === "function") {
      try { window.AresPrevia.registrar(s, {}); }
      catch (e) { botaoLocal(r); }
    } else botaoLocal(r);
    catalogo.push({ titulo: rotulo, aba: ABA, sinonimos: sinonimos || [] });
    return r;
  }
  function botaoLocal(r) {
    var b = el("button", "secundario", "Ver mais");
    b.type = "button"; b.style.marginLeft = "0";
    b.addEventListener("click", function () {
      var abrir = r.completo.hidden;
      r.completo.hidden = !abrir;
      b.textContent = abrir ? "Recolher" : "Ver mais";
    });
    r.card.appendChild(b);
  }
  function link(url, txt) {
    var u = urlSegura(url);
    if (!u || u === "#") return esc(txt);
    return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' +
      esc(txt) + "</a>";
  }
  function falha(r, msg) {
    r.big.textContent = "—";
    r.detail.textContent = msg || "Indisponível hoje — o robô tenta de novo amanhã.";
    r.completo.innerHTML = "";
  }
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function credito(fonte, nota) {
    return '<div class="detail" style="color:#8a8a8a;font-size:12px">' +
      esc(fonte || "") + (nota ? " " + esc(nota) : "") + "</div>";
  }
  function num(v, casas) {
    if (v == null || !isFinite(v)) return "—";
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function brl(v) {
    if (v == null || !isFinite(v)) return "—";
    if (ctx.brl) { try { return ctx.brl(v); } catch (e) {} }
    return "R$ " + num(v, 2);
  }
  function dataBR(v) {
    var m = String(v == null ? "" : v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : String(v == null ? "" : v);
  }
  function horaBR(isoUtc) { /* ISO UTC -> dd/mm hh:mm em Brasília */
    var d = new Date(isoUtc);
    if (isNaN(d)) return String(isoUtc || "");
    return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo",
      day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  function imagem(url, alt, altura) {
    var u = urlSegura(url);
    if (!u || u === "#") return "";
    return '<img src="' + esc(u) + '" alt="' + esc(alt || "") +
      '" loading="lazy" style="width:100%;max-height:' + (altura || 220) +
      'px;object-fit:cover;border-radius:10px;margin-top:10px">';
  }
  function robo() {
    if (!ctx.buscarRobo) return Promise.resolve(null);
    return Promise.resolve().then(function () { return ctx.buscarRobo(); })
      .catch(function () { return null; });
  }
  function registrarCatalogo() {
    if (window.AresCatalogo && AresCatalogo.registrar) {
      try { AresCatalogo.registrar(catalogo); } catch (e) {}
    }
  }
  function montar() {
    var g = sub("Lançamentos e foto do dia da NASA");
    var rLanc = card(g, "Próximos lançamentos de foguetes", true,
      ["foguete", "lancamento", "spacex", "launch library"]);
    var rApod = card(g, "Foto astronômica do dia (NASA)", true,
      ["apod", "nasa", "foto astronomica", "astronomia"]);
    robo().then(function (d) {
      d = d || {};
      var listaLanc = d.lancamentos || [];
      if (!listaLanc.length) falha(rLanc);
      else {
        var p = listaLanc[0];
        rLanc.big.textContent = p.nome;
        rLanc.detail.textContent = horaBR(p.quando_utc) + " (Brasília)" +
          (p.empresa ? " · " + p.empresa : "") +
          (p.local ? " · " + p.local : "");
        rLanc.completo.innerHTML = lista(listaLanc.map(function (x) {
          return "<strong>" + esc(x.nome) + "</strong> — " +
            esc(horaBR(x.quando_utc)) + " (Brasília)" +
            (x.foguete ? " · " + esc(x.foguete) : "") +
            (x.local ? " · " + esc(x.local) : "") +
            (x.status ? " · " + esc(x.status) : "") +
            (x.missao ? "<br>" + esc(x.missao) : ""); })) +
          credito(p.fonte, "Horários podem mudar a qualquer momento.");
      }
      var a = d.apod;
      if (!a) falha(rApod, "Indisponível hoje — a NASA limitou a chave pública; o robô tenta amanhã.");
      else {
        rApod.big.textContent = a.titulo;
        rApod.detail.textContent = dataBR(a.data) +
          (a.credito ? " · " + a.credito : "") + " · toque para ver";
        rApod.completo.innerHTML =
          (a.tipo === "image" ? imagem(a.url, a.titulo, 420)
            : '<div class="detail">' + link(a.url, "Abrir o vídeo do dia") + "</div>") +
          '<div class="detail">' + esc(a.explicacao || "") + "</div>" +
          credito(a.fonte);
      }
    });
    registrarCatalogo();
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote4Espaco = { iniciar: iniciar };
})();
