/* ================================================================
   Ares — Lote 6 (grandes), aba Curiosidades ao vivo:
   biodiversidade histórica perto de você (GBIF) e recordes de
   furacões/tsunamis. Os alertas ao vivo de tsunami e ciclones
   ficaram na aba Céu e clima (extra-lote6-ceu.js); aqui é o
   lado curioso e histórico, sem duplicar o monitoramento.
   Contrato: window.AresExtraLote6Curiosidades = { iniciar(ctx) }.
   Prévia: resumo fora; rede só ao expandir. Localização só a
   consentida/arredondada do ctx.
   CSP connect-src novo: https://api.gbif.org (o mesmo do Céu).
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote6Curiosidades) return;
  var ABA = "curiosidades";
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
  function card(g, rotulo, resumo, largo, sinonimos, aoExpandir) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">' + esc(resumo) + "</div>" +
      '<div class="detail"></div>' +
      '<div class="completo" data-previa="oculto" hidden></div>';
    g.appendChild(s);
    var r = { card: s, big: s.querySelector(".big"),
      detail: s.querySelector(".detail"),
      completo: s.querySelector(".completo"), _feito: false };
    function expandir() {
      r.completo.hidden = false;
      if (!r._feito) {
        r._feito = true;
        try { var p = aoExpandir && aoExpandir(r); if (p && p.catch) p.catch(function () {}); }
        catch (e) {}
      } else if (r._aoReexpandir) {
        try { r._aoReexpandir(); } catch (e) {}
      }
    }
    if (window.AresPrevia && typeof window.AresPrevia.registrar === "function") {
      try {
        window.AresPrevia.registrar(s, { aoExpandir: expandir,
          aoRecolher: function () { r.completo.hidden = true; } });
      } catch (e) { botaoLocal(); }
    } else botaoLocal();
    function botaoLocal() {
      var b = el("button", "secundario", "Abrir");
      b.type = "button"; b.style.marginLeft = "0";
      b.addEventListener("click", function () {
        if (r.completo.hidden) { expandir(); b.textContent = "Recolher"; }
        else { r.completo.hidden = true; b.textContent = "Abrir"; }
      });
      s.appendChild(b);
    }
    catalogo.push({ titulo: rotulo, aba: ABA, sinonimos: sinonimos || "" });
    return r;
  }
  function link(url, txt) {
    var u = urlSegura(url);
    if (!u || u === "#") return esc(txt);
    return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(txt) + "</a>";
  }
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function credito(txt) {
    return '<div class="detail" style="color:#8a8a8a;font-size:12px">' + esc(txt) + "</div>";
  }
  function num(v) {
    return Number(v).toLocaleString("pt-BR");
  }
  function posicao() {
    try {
      var p = ctx.getPosicao && ctx.getPosicao();
      if (p && isFinite(p.latitude) && isFinite(p.longitude)) return p;
    } catch (e) {}
    return null;
  }
  function busca(url) {
    if (ctx.buscarJSON) return ctx.buscarJSON(url, 25000);
    return fetch(url).then(function (x) {
      if (!x.ok) throw new Error("HTTP " + x.status);
      return x.json();
    });
  }

  /* ================================================================
     1) Biodiversidade histórica local (GBIF, registros antigos)
     ================================================================ */
  function montarHistorica(g) {
    var r = card(g, "Quem vivia aqui há 100 anos? (GBIF)", "Registros antigos perto de você",
      true, "biodiversidade historica gbif especie antiga museu colecao passado",
      function () { preparar(); });
    r.detail.textContent = "Espécies coletadas perto da sua localização antes de 1950, guardadas em museus do mundo.";
    function preparar() {
      r.completo.innerHTML = '<div data-resultado></div>';
      var caixa = r.completo.querySelector("[data-resultado]");
      var pos = posicao();
      if (pos) carregar(caixa, pos);
      else {
        caixa.innerHTML = '<div class="detail">Preciso da sua localização (arredondada) ' +
          "para procurar os registros antigos ao redor:</div>";
        var b = el("button", "secundario", "Usar minha localização");
        b.type = "button"; b.style.marginLeft = "0";
        b.addEventListener("click", function () {
          if (ctx.pedirLocalizacao) ctx.pedirLocalizacao();
        });
        caixa.appendChild(b);
        if (ctx.aoLocalizar) ctx.aoLocalizar(function (p) {
          if (p && isFinite(p.latitude))
            carregar(caixa, { latitude: p.latitude, longitude: p.longitude });
        });
      }
    }
    function carregar(caixa, pos) {
      caixa.innerHTML = '<div class="detail">Procurando registros de antes de 1950 num raio de 50 km…</div>';
      var base = "https://api.gbif.org/v1/occurrence/search?decimalLatitude=" +
        pos.latitude + "&decimalLongitude=" + pos.longitude +
        "&radius=50km&hasCoordinate=true&year=1700,1950";
      Promise.all([
        busca(base + "&limit=0&facet=year&facetLimit=100"),
        busca(base + "&limit=30")
      ]).then(function (res) {
        var porAno = res[0], amostra = res[1];
        var total = porAno.count || 0;
        var anos = ((porAno.facets && porAno.facets[0] && porAno.facets[0].counts) || [])
          .map(function (f) { return { ano: +f.name, n: f.count }; })
          .filter(function (a) { return a.ano >= 1700; })
          .sort(function (a, b) { return a.ano - b.ano; });
        if (!total) {
          r.big.textContent = "Nenhum registro antigo por perto";
          caixa.innerHTML = '<div class="detail">Nenhuma coleta científica antiga ' +
            "registrada num raio de 50 km. Pode ser falta de coleta — não falta de bicho.</div>" +
            credito("Fonte: GBIF. O card de biodiversidade atual fica na aba Céu e clima.");
          return;
        }
        r.big.textContent = num(total) + " registros de antes de 1950 por perto";
        r.detail.textContent = anos.length
          ? "O mais antigo é de " + anos[0].ano + " — há " +
            (new Date().getFullYear() - anos[0].ano) + " anos."
          : "Coleções de museus e expedições científicas.";
        var vistos = {}, exemplos = [];
        (amostra.results || []).forEach(function (o) {
          var nome = o.species || o.scientificName;
          if (!nome || vistos[nome]) return;
          vistos[nome] = true;
          exemplos.push({ nome: nome, ano: o.year, local: o.locality || o.municipality || "" });
        });
        exemplos.sort(function (a, b) { return (a.ano || 9999) - (b.ano || 9999); });
        caixa.innerHTML =
          (anos.length
            ? '<div class="detail"><strong>Registros por época</strong></div>' +
              lista(anos.slice(0, 8).map(function (a) {
                return a.ano + ": " + num(a.n) + " registro(s)";
              }))
            : "") +
          (exemplos.length
            ? '<div class="detail"><strong>Quem foi coletado por aqui</strong></div>' +
              lista(exemplos.slice(0, 10).map(function (e) {
                return "<em>" + esc(e.nome) + "</em>" +
                  (e.ano ? " · " + e.ano : "") +
                  (e.local ? " · " + esc(e.local) : "");
              }))
            : "") +
          '<div class="detail">' +
          link("https://www.gbif.org/occurrence/map?decimalLatitude=" + pos.latitude +
            "&decimalLongitude=" + pos.longitude, "Explorar no mapa do GBIF") + "</div>" +
          credito("Fonte: GBIF — espécimes de museus e expedições, muitos coletados por " +
            "naturalistas dos séculos XIX e XX e digitalizados depois. Nome científico " +
            "como consta na coleção; a classificação pode ter mudado desde então.");
      }).catch(function () {
        r._aoReexpandir = function () { carregar(caixa, pos); };
        r.big.textContent = "GBIF indisponível agora";
        caixa.innerHTML = '<div class="detail">Não consegui consultar o GBIF agora.</div>';
      });
    }
    return r;
  }

  /* ================================================================
     2) Recordes de furacões e tsunamis (curado, com fonte)
     ================================================================ */
  function montarRecordes(g) {
    var r = card(g, "Recordes: furacões e tsunamis", "Os maiores já medidos",
      true, "recorde furacao tsunami maior historia catarina katrina",
      function () { preparar(); });
    r.detail.textContent = "Para acompanhar os de agora, veja os cards de alerta na aba Céu e clima.";
    function preparar() {
      r.completo.innerHTML = lista([
        "<strong>Furacão mais forte (vento):</strong> Patricia (2015, Pacífico) — ventos " +
          "sustentados de 345 km/h, o maior já medido num ciclone tropical.",
        "<strong>Menor pressão:</strong> Tip (1979, Pacífico) — 870 hPa no centro, " +
          "também o maior em tamanho: cerca de 2.200 km de diâmetro.",
        "<strong>Mais caro:</strong> Katrina (2005) e Harvey (2017), nos EUA — " +
          "cerca de US$ 125 bilhões cada um em prejuízos.",
        "<strong>O brasileiro:</strong> Catarina (março de 2004) foi o primeiro furacão " +
          "registrado no Atlântico Sul, atingindo Santa Catarina e o Rio Grande do Sul.",
        "<strong>Tsunami mais alto:</strong> baía de Lituya, Alasca (1958) — a onda de " +
          "um deslizamento subiu 524 m na encosta oposta. Foi local, não oceânico.",
        "<strong>Tsunami mais devastador:</strong> Oceano Índico (26/12/2004), após um " +
          "terremoto de magnitude 9,1 — mais de 220 mil mortes em 14 países.",
        "<strong>Maior terremoto gerador:</strong> Valdivia, Chile (1960), magnitude 9,5 — " +
          "o tsunami atravessou o Pacífico e chegou ao Japão cerca de 22 horas depois."
      ]) +
      '<div class="detail">' +
      link("https://www.nhc.noaa.gov/", "NHC/NOAA — furacões") + " · " +
      link("https://www.tsunami.gov/", "NOAA — tsunamis") + " · " +
      link("https://www.gdacs.org/", "GDACS — alertas ao vivo") + "</div>" +
      credito("Recordes compilados das séries oficiais da NOAA/NHC e do GDACS. " +
        "Valores de vento e pressão são estimativas de época; medições antigas têm margem maior.");
    }
    return r;
  }

  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    esc = ctx.esc || esc;
    urlSegura = ctx.urlSegura || urlSegura;
    var g = sub("História natural e extremos do planeta");
    montarHistorica(g);
    montarRecordes(g);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      try { AresCatalogo.registrar(catalogo); } catch (e) {}
    } else if (ctx.catalogo && ctx.catalogo.registrar) {
      try { ctx.catalogo.registrar(catalogo); } catch (e) {}
    }
  }
  window.AresExtraLote6Curiosidades = { iniciar: iniciar };
})();
