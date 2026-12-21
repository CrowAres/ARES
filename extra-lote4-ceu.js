/* ================================================================
   Ares — Lote 4 (robô diário), aba ceu: Marés, gelo marinho, espécie do dia e espécies ameaçadas.
   Contrato: window.AresExtraLote4Ceu = { iniciar(ctx) }, 1x ao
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
  if (window.AresExtraLote4Ceu) return;
  var ABA = "ceu";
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
    var g = sub("Marés, gelo polar e vida brasileira");
    var rMares = card(g, "Marés nas capitais costeiras", true,
      ["mare", "mares", "praia", "litoral", "tabua de mares"]);
    var rGelo = card(g, "Gelo marinho polar", false,
      ["gelo", "artico", "antartica", "polo", "nsidc"]);
    var rEspecie = card(g, "Espécie brasileira do dia", false,
      ["especie", "animal", "planta", "inaturalist", "natureza"]);
    var rAmeacadas = card(g, "Espécies ameaçadas do Brasil", false,
      ["ameacadas", "extincao", "icmbio", "fauna"]);
    robo().then(function (d) {
      d = d || {};
      var mares = d.mares || [];
      if (!mares.length) falha(rMares);
      else {
        var primeiro = mares[0], ev = (primeiro.eventos || [])[0] || {};
        rMares.big.textContent = primeiro.local + ": maré " + (ev.tipo || "—");
        rMares.detail.textContent = ev.quando
          ? dataBR(ev.quando) + " às " + ev.quando.slice(11, 16) +
            " · nível " + num(ev.nivel_m, 2) + " m · toque p/ outras capitais"
          : "toque para ver as capitais";
        rMares.completo.innerHTML = lista(mares.map(function (m) {
          return "<strong>" + esc(m.local) + "</strong>: " +
            (m.eventos || []).map(function (e) {
              return esc(e.tipo) + " " + esc(dataBR(e.quando).slice(0, 5)) +
                " " + esc(e.quando.slice(11, 16)) + " (" +
                num(e.nivel_m, 2) + " m)"; }).join(" · "); })) +
          credito("Open-Meteo Marine (nível do mar modelado).",
            "Estimativa — para navegar, use a tábua oficial da Marinha (DHN).");
      }
      var gelo = d.gelo_marinho;
      if (!gelo || (!gelo.artico && !gelo.antartica)) falha(rGelo);
      else {
        var art = gelo.artico || {};
        rGelo.big.textContent = art.extensao_milhoes_km2 != null
          ? num(art.extensao_milhoes_km2, 2) + " milhões de km²" : "—";
        rGelo.detail.textContent = "de gelo no Ártico em " + dataBR(art.data) +
          (art.variacao_milhoes_km2 != null
            ? " · " + (art.variacao_milhoes_km2 >= 0 ? "+" : "") +
              num(art.variacao_milhoes_km2, 2) + " vs. ano passado" : "");
        var ant = gelo.antartica || {};
        rGelo.completo.innerHTML = lista([
          "Ártico: <strong>" + num(art.extensao_milhoes_km2, 2) +
            " milhões de km²</strong> (" + esc(dataBR(art.data)) + ")" +
            (art.mesmo_dia_ano_anterior != null
              ? " · ano passado: " + num(art.mesmo_dia_ano_anterior, 2) : ""),
          "Antártica: <strong>" + num(ant.extensao_milhoes_km2, 2) +
            " milhões de km²</strong> (" + esc(dataBR(ant.data)) + ")" +
            (ant.mesmo_dia_ano_anterior != null
              ? " · ano passado: " + num(ant.mesmo_dia_ano_anterior, 2) : "")
        ]) + credito(gelo.fonte);
      }
      var esp = d.especie_dia;
      if (!esp) falha(rEspecie);
      else {
        rEspecie.big.textContent = esp.nome_popular || esp.nome_cientifico;
        rEspecie.detail.textContent = esp.nome_cientifico +
          (esp.local ? " · vista em " + esp.local : "");
        rEspecie.completo.innerHTML = imagem(esp.foto, esp.nome_cientifico, 300) +
          '<div class="detail">Observada em ' + esc(dataBR(esp.observada_em)) +
          " · " + link(esp.link, "Ver observação") + "</div>" +
          credito(esp.fonte);
      }
      var am = d.especies_ameacadas;
      if (!am) falha(rAmeacadas);
      else {
        rAmeacadas.big.textContent = "CR · EN · VU";
        rAmeacadas.detail.textContent = "categorias de risco de extinção · toque p/ exemplos";
        rAmeacadas.completo.innerHTML =
          lista((am.categorias || []).map(function (c) {
            return "<strong>" + esc(c.sigla) + " — " + esc(c.nome) +
              "</strong>: " + esc(c.detalhe); })) +
          lista((am.exemplos || []).map(function (e) {
            return esc(e.nome) + " (" + esc(e.categoria) + ")"; })) +
          credito(am.fonte, am.nota);
      }
    });
    registrarCatalogo();
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote4Ceu = { iniciar: iniciar };
})();
