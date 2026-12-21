/* ================================================================
   Ares — Lote 2 (verificados sem chave), aba Agora:
   qualidade do ar + UV, hoje na história e obra de arte do dia.
   Contrato: window.AresExtraLote2Agora = { iniciar(ctx) }, chamado
   1x ao abrir a aba, depois do módulo principal.
   Prévias: cada card mostra título + dado principal compacto; o
   pesado vive em .completo (oculto) e só carrega na 1ª expansão
   via window.AresPrevia.registrar se existir; senão, botão local
   "Ver mais/Recolher" faz o mesmo papel.
   CSP connect-src necessária: https://air-quality-api.open-meteo.com
   https://geocoding-api.open-meteo.com https://api.wikimedia.org
   https://collectionapi.metmuseum.org (img-src https: já cobre capas)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote2Agora) return;
  var ctx = null, iniciado = false;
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
  function card(g, rotulo, largo) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">buscando…</div>' +
      '<div class="detail"></div><div class="acao"></div>' +
      '<div class="completo" data-completo hidden></div>';
    g.appendChild(s);
    var r = { card: s, big: s.querySelector(".big"),
      detail: s.querySelector(".detail"), acao: s.querySelector(".acao"),
      completo: s.querySelector(".completo"), _lazy: null, _feito: false };
    function expandir() {
      if (r._lazy && !r._feito) { r._feito = true; try { r._lazy(); } catch (e) {} }
    }
    r.aoExpandir = function (fn) { r._lazy = fn; };
    function botao() {
      var b = el("button", "secundario", "Ver mais");
      b.type = "button"; b.style.marginLeft = "0";
      b.addEventListener("click", function () {
        var abrir = r.completo.hidden;
        r.completo.hidden = !abrir;
        b.textContent = abrir ? "Recolher" : "Ver mais";
        if (abrir) expandir();
      });
      s.appendChild(b); r.botao = b;
    }
    if (window.AresPrevia && typeof window.AresPrevia.registrar === "function") {
      try { window.AresPrevia.registrar(s, { aoExpandir: expandir }); }
      catch (e) { botao(); }
    } else botao();
    r.mostrar = function () {
      r.completo.hidden = false;
      if (r.botao) r.botao.textContent = "Recolher";
      expandir();
    };
    return r;
  }
  function link(url, txt) {
    return '<a href="' + esc(urlSegura(url)) +
      '" target="_blank" rel="noopener">' + esc(txt) + "</a>";
  }
  function falha(r, msg, url, txt) {
    r.big.textContent = "—";
    r.detail.innerHTML = esc(msg) + (url ? " " + link(url, txt || "Abrir fonte oficial") : "");
  }
  function lista(itens, comCapa) {
    return '<ul class="lista' + (comCapa ? " com-capa" : "") + '">' +
      itens.map(function (i) { return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function num(v, casas) {
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function normPos(a, b) {
    if (a && isFinite(a.latitude) && isFinite(a.longitude))
      return { latitude: +a.latitude, longitude: +a.longitude };
    if (a && isFinite(a.lat) && isFinite(a.lon))
      return { latitude: +a.lat, longitude: +a.lon };
    if (isFinite(a) && isFinite(b)) return { latitude: +a, longitude: +b };
    return null;
  }
  function posicao() {
    try { return normPos(ctx.getPosicao && ctx.getPosicao()); }
    catch (e) { return null; }
  }
  /* Localização: usa a salva (consentida antes) ou botão; nunca pede sozinho. */
  function comLocal(r, cb, msgSem) {
    var ultima = "";
    function vai(p) {
      if (!p) return;
      var k = p.latitude + "," + p.longitude;
      if (k === ultima) return;
      ultima = k; cb(p);
    }
    r._vaiLocal = vai;
    var p = posicao();
    if (p) vai(p);
    else {
      r.big.textContent = "—";
      r.detail.textContent = msgSem ||
        "Precisa da sua localização (arredondada, guardada só neste aparelho).";
      var b = el("button", null, "Usar minha localização");
      b.type = "button";
      b.addEventListener("click", function () {
        if (ctx.pedirLocalizacao) ctx.pedirLocalizacao();
      });
      r.acao.appendChild(b);
    }
    if (ctx.aoLocalizar) ctx.aoLocalizar(function (a, b) { vai(normPos(a, b)); });
  }
  function busca(r, placeholder, rotuloBtn, cb) {
    var linha = el("div", "linha-busca");
    var inp = el("input"); inp.type = "text"; inp.placeholder = placeholder;
    inp.setAttribute("aria-label", placeholder);
    var b = el("button", null, esc(rotuloBtn)); b.type = "button";
    function vai() { var v = inp.value.trim(); if (v) cb(v); }
    b.addEventListener("click", vai);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
    linha.appendChild(inp); linha.appendChild(b); r.acao.appendChild(linha);
    return inp;
  }

  /* ---------- qualidade do ar + UV (Open-Meteo Air Quality) ---------- */
  function nivelAqi(aqi) {
    if (aqi == null) return "sem leitura";
    if (aqi <= 50) return "bom";
    if (aqi <= 100) return "moderado";
    if (aqi <= 150) return "ruim para grupos sensíveis";
    if (aqi <= 200) return "ruim";
    if (aqi <= 300) return "muito ruim";
    return "perigoso";
  }
  function nivelUv(uv) {
    if (uv == null) return "sem leitura";
    if (uv < 3) return "baixo";
    if (uv < 6) return "moderado";
    if (uv < 8) return "alto";
    if (uv < 11) return "muito alto";
    return "extremo";
  }
  function carregarAr(r, p, rotuloLocal) {
    r.big.textContent = "buscando…";
    var url = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" +
      p.latitude + "&longitude=" + p.longitude +
      "&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,carbon_monoxide" +
      "&hourly=uv_index&forecast_days=1&timezone=auto";
    ctx.buscarJSON(url, 12000).then(function (d) {
      var c = d.current || {};
      var uv = null, picoUv = null;
      if (d.hourly && d.hourly.uv_index) {
        var agora = new Date();
        var idx = Math.min(agora.getHours(), d.hourly.uv_index.length - 1);
        uv = d.hourly.uv_index[idx];
        picoUv = Math.max.apply(null, d.hourly.uv_index.filter(isFinite));
      }
      r.big.textContent = "Ar " + nivelAqi(c.us_aqi) +
        (c.us_aqi != null ? " (" + Math.round(c.us_aqi) + ")" : "");
      r.detail.textContent = "UV agora: " +
        (uv == null ? "sem leitura" : num(uv, 1) + " · " + nivelUv(uv)) +
        (rotuloLocal ? " · " + rotuloLocal : "") + " · Open-Meteo";
      var linhas = [
        "Índice de qualidade do ar (escala dos EUA): <strong>" +
          esc(c.us_aqi == null ? "—" : Math.round(c.us_aqi)) + "</strong> — " +
          esc(nivelAqi(c.us_aqi)),
        "Índice europeu: <strong>" +
          esc(c.european_aqi == null ? "—" : Math.round(c.european_aqi)) + "</strong>",
        "Partículas finas PM2,5: <strong>" + esc(c.pm2_5 == null ? "—" : num(c.pm2_5, 1)) +
          " µg/m³</strong> · PM10: <strong>" + esc(c.pm10 == null ? "—" : num(c.pm10, 1)) + " µg/m³</strong>",
        "Ozônio: <strong>" + esc(c.ozone == null ? "—" : num(c.ozone, 0)) +
          " µg/m³</strong> · Dióxido de nitrogênio: <strong>" +
          esc(c.nitrogen_dioxide == null ? "—" : num(c.nitrogen_dioxide, 1)) + " µg/m³</strong>",
        "UV: agora <strong>" + esc(uv == null ? "—" : num(uv, 1)) + "</strong> (" +
          esc(nivelUv(uv)) + "), pico de hoje <strong>" +
          esc(picoUv == null ? "—" : num(picoUv, 1)) + "</strong> (" + esc(nivelUv(picoUv)) + ")." +
          (picoUv >= 6 ? " Protetor solar e sombra no pico fazem diferença." : "")
      ];
      r.completo.innerHTML = lista(linhas) +
        '<div class="detail">Modelo do Open-Meteo (CAMS), não é medição de estação na sua rua. ' +
        link("https://open-meteo.com/en/docs/air-quality-api", "Fonte: Open-Meteo") + "</div>";
    }).catch(function () {
      falha(r, "Não consegui ler o ar agora — tente de novo em instantes.",
        "https://open-meteo.com", "Open-Meteo");
    });
  }
  function cardAr(g) {
    var r = card(g, "Qualidade do ar e UV", false);
    comLocal(r, function (p) { carregarAr(r, p); });
    /* alternativa sem localização: buscar uma cidade (só ao expandir) */
    r.aoExpandir(function () {
      if (r._buscaCidade) return; r._buscaCidade = true;
      var caixa = el("div");
      caixa.innerHTML = '<div class="detail">Ou veja outra cidade:</div>';
      r.completo.appendChild(caixa);
      var falso = { acao: caixa };
      busca(falso, "Nome da cidade — ex.: Fortaleza", "Ver ar", function (nome) {
        ctx.buscarJSON("https://geocoding-api.open-meteo.com/v1/search?name=" +
          encodeURIComponent(nome) + "&count=1&language=pt&format=json", 10000)
          .then(function (d) {
            var c = d.results && d.results[0];
            if (!c) { r.detail.textContent = "Cidade não encontrada — confira o nome."; return; }
            carregarAr(r, { latitude: Math.round(c.latitude * 100) / 100,
              longitude: Math.round(c.longitude * 100) / 100 },
              c.name + (c.admin1 ? ", " + c.admin1 : ""));
            r.mostrar();
          }).catch(function () {
            r.detail.textContent = "Não consegui buscar a cidade agora.";
          });
      });
    });
    return r;
  }

  /* ---------- hoje na história (Wikimedia, pt) ---------- */
  function cardHistoria(g) {
    var r = card(g, "Hoje na história", true);
    var hoje = new Date();
    var mm = String(hoje.getMonth() + 1).padStart(2, "0");
    var dd = String(hoje.getDate()).padStart(2, "0");
    ctx.buscarJSON("https://api.wikimedia.org/feed/v1/wikipedia/pt/onthisday/events/" +
      mm + "/" + dd, 15000).then(function (d) {
      var evs = (d.events || []).filter(function (e) { return e.text; });
      if (!evs.length) throw new Error("vazio");
      /* compacto: o fato mais recente; completo: seleção espalhada no tempo */
      var ordenados = evs.slice().sort(function (a, b) { return (b.year || 0) - (a.year || 0); });
      var primeiro = ordenados[0];
      r.big.textContent = (primeiro.year ? primeiro.year + " · " : "") +
        primeiro.text.slice(0, 90) + (primeiro.text.length > 90 ? "…" : "");
      r.detail.textContent = "Neste dia, " + dd + "/" + mm +
        " · Wikipédia em português";
      var passo = Math.max(1, Math.floor(ordenados.length / 8));
      var itens = [];
      for (var i = 0; i < ordenados.length && itens.length < 8; i += passo) {
        var e = ordenados[i];
        var pagina = e.pages && e.pages[0];
        var url = pagina && pagina.content_urls && pagina.content_urls.desktop &&
          pagina.content_urls.desktop.page;
        itens.push("<strong>" + esc(e.year || "") + "</strong> · " +
          (url ? link(url, e.text) : esc(e.text)));
      }
      r.completo.innerHTML = lista(itens) +
        '<div class="detail">' +
        link("https://pt.wikipedia.org/wiki/" + dd + "_de_" +
          ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto",
           "setembro","outubro","novembro","dezembro"][hoje.getMonth()],
          "Ver o dia inteiro na Wikipédia") + "</div>";
    }).catch(function () {
      falha(r, "Não consegui carregar os fatos de hoje agora.",
        "https://pt.wikipedia.org", "Wikipédia");
    });
    return r;
  }

  /* ---------- obra de arte do dia (Met Museum, domínio público) ---------- */
  function cardObra(g) {
    var r = card(g, "Obra de arte do dia", false);
    var temas = ["landscape", "portrait", "sea", "flowers", "mountain",
      "city", "river", "garden", "night", "horse"];
    var hoje = new Date();
    var diaAno = Math.floor((hoje - new Date(hoje.getFullYear(), 0, 0)) / 864e5);
    var tema = temas[diaAno % temas.length];
    /* busca leve no compacto; a ficha completa só na expansão */
    ctx.buscarJSON("https://collectionapi.metmuseum.org/public/collection/v1.1/search" +
      "?hasImages=true&q=" + tema + "&limit=1&offset=" + (diaAno % 40), 15000)
      .then(function (d) {
        var id = d.objectIDs && d.objectIDs[0];
        if (!id) throw new Error("vazio");
        return ctx.buscarJSON(
          "https://collectionapi.metmuseum.org/public/collection/v1/objects/" + id, 15000);
      }).then(function (o) {
        r.big.textContent = o.title || "Obra sem título";
        r.detail.textContent = [o.artistDisplayName, o.objectDate, o.medium]
          .filter(Boolean).join(" · ") || "Met Museum";
        r.aoExpandir(function () {
          var img = o.primaryImageSmall || o.primaryImage;
          r.completo.innerHTML =
            (img ? '<img class="foto" loading="lazy" alt="' +
              esc(o.title || "Obra de arte") + '" src="' +
              esc(urlSegura(img)) + '">' : "") +
            '<div class="detail">' +
            esc([o.culture, o.period, o.dimensions].filter(Boolean).join(" · ")) +
            (o.isPublicDomain ? " · Domínio público." : "") + "<br>" +
            link(o.objectURL || "https://www.metmuseum.org",
              "Ver no Met Museum (Nova York)") + "</div>";
        });
      }).catch(function () {
        falha(r, "Não consegui trazer a obra de hoje agora.",
          "https://www.metmuseum.org/art/collection", "Coleção do Met");
      });
    return r;
  }

  function montar() {
    var g = sub("Ar, história e arte");
    cardAr(g);
    cardObra(g);
    cardHistoria(g);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "Qualidade do ar e UV", aba: "agora",
          sinonimos: ["ar", "poluição", "uv", "ultravioleta", "aqi", "pm2.5"] },
        { titulo: "Obra de arte do dia", aba: "agora",
          sinonimos: ["arte", "quadro", "museu", "met", "pintura"] },
        { titulo: "Hoje na história", aba: "agora",
          sinonimos: ["história", "efemérides", "neste dia", "aconteceu"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Agora = { iniciar: iniciar };
})();
