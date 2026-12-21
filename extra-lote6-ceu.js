/* ================================================================
   Ares — Lote 6 (grandes), aba Céu e clima: alertas de tsunami,
   furacões/ciclones tropicais e biodiversidade perto (GBIF).
   Contrato: window.AresExtraLote6Ceu = { iniciar(ctx) }.
   Prévia: resumo fora; rede só ao expandir o .completo oculto.
   Localização só a consentida/arredondada do ctx.
   Fontes testadas em 21/12/2026:
   - GDACS (ONU/Comissão Europeia): CORS aberto; 204 = nenhum
     evento do tipo no momento (tratado como "nenhum alerta").
   - GBIF: CORS aberto, sem chave.
   - NOAA/NHC e PTWC não liberam CORS: entram como link oficial,
     não como busca fingida.
   CSP connect-src novo: https://www.gdacs.org https://api.gbif.org
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote6Ceu) return;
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
  function card(g, rotulo, resumo, largo, sinonimos, aoExpandir, aoRecolher) {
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
    function recolher() {
      r.completo.hidden = true;
      try { if (aoRecolher) aoRecolher(r); } catch (e) {}
    }
    if (window.AresPrevia && typeof window.AresPrevia.registrar === "function") {
      try { window.AresPrevia.registrar(s, { aoExpandir: expandir, aoRecolher: recolher }); }
      catch (e) { botaoLocal(); }
    } else botaoLocal();
    function botaoLocal() {
      var b = el("button", "secundario", "Abrir");
      b.type = "button"; b.style.marginLeft = "0";
      b.addEventListener("click", function () {
        if (r.completo.hidden) { expandir(); b.textContent = "Recolher"; }
        else { recolher(); b.textContent = "Abrir"; }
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
  function num(v, casas) {
    if (v == null || !isFinite(v)) return "—";
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function posicao() {
    try {
      var p = ctx.getPosicao && ctx.getPosicao();
      if (p && isFinite(p.latitude) && isFinite(p.longitude)) return p;
    } catch (e) {}
    return null;
  }
  function distanciaKm(lat1, lon1, lat2, lon2) {
    var rad = Math.PI / 180;
    var a = Math.sin((lat2 - lat1) * rad / 2);
    var b = Math.sin((lon2 - lon1) * rad / 2);
    var h = a * a + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * b * b;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  /* GDACS: 204 significa "nenhum evento" — não é erro. */
  function buscarGdacs(tipo) {
    var url = "https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH" +
      "?eventlist=" + tipo + "&alertlevel=green;orange;red";
    if (typeof fetch !== "function") return Promise.reject(new Error("sem fetch"));
    return fetch(url).then(function (resp) {
      if (resp.status === 204) return [];
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      return resp.json().then(function (d) { return (d && d.features) || []; });
    });
  }
  var NIVEL = { Green: "verde", Orange: "laranja", Red: "vermelho" };
  var PESO = { Red: 0, Orange: 1, Green: 2 };
  function ordenarEventos(eventos) {
    var pos = posicao();
    eventos.forEach(function (f) {
      var c = f.geometry && f.geometry.coordinates;
      if (pos && c) f._dist = distanciaKm(pos.latitude, pos.longitude, c[1], c[0]);
    });
    return eventos.sort(function (a, b) {
      var pa = PESO[a.properties.alertlevel], pb = PESO[b.properties.alertlevel];
      if (pa !== pb) return pa - pb;
      return String(b.properties.fromdate).localeCompare(String(a.properties.fromdate));
    });
  }
  function linhaEvento(f, extra) {
    var p = f.properties || {};
    var nome = String(p.name || p.eventname || "Evento")
      .replace(/^Tropical Cyclone /, "Ciclone tropical ")
      .replace(/^Tsunami /, "Tsunami ");
    var quando = String(p.fromdate || "").slice(0, 10).split("-").reverse().join("/");
    return "<strong>" + esc(nome) + "</strong>" +
      (p.country ? " · " + esc(p.country) : "") +
      " · alerta " + esc(NIVEL[p.alertlevel] || p.alertlevel || "") +
      (quando ? " · desde " + esc(quando) : "") +
      (f._dist != null ? " · a " + num(f._dist) + " km de você" : "") +
      (extra || "") +
      (p.url && p.url.report ? " · " + link(p.url.report, "relatório GDACS") : "");
  }

  /* ================================================================
     1) Alertas de tsunami (GDACS + NOAA/PTWC oficial)
     ================================================================ */
  function montarTsunami(g) {
    var r = card(g, "Alertas de tsunami no mundo", "GDACS + centro oficial da NOAA",
      true, "tsunami alerta onda maremoto noaa ptwc gdacs",
      function () { carregar(); });
    r.detail.textContent = "Eventos de tsunami monitorados pela ONU (GDACS) e o boletim oficial do Pacífico.";
    function carregar() {
      r._aoReexpandir = null;
      r.completo.innerHTML = '<div class="detail">Consultando o GDACS…</div>';
      buscarGdacs("TS").then(function (eventos) {
        eventos = ordenarEventos(eventos.filter(function (f) {
          return f.properties && f.properties.eventtype === "TS";
        }));
        if (!eventos.length) {
          r.big.textContent = "Nenhum alerta de tsunami agora";
          r.detail.textContent = "GDACS sem evento de tsunami ativo neste momento.";
        } else {
          r.big.textContent = eventos.length + " evento(s) de tsunami monitorado(s)";
        }
        r.completo.innerHTML =
          (eventos.length
            ? lista(eventos.slice(0, 10).map(function (f) { return linhaEvento(f); }))
            : '<div class="detail">Nada ativo. Tsunami de verdade é raro — e quando ' +
              "acontece, vem quase sempre depois de um terremoto forte no mar.</div>") +
          '<div class="detail">' +
          link("https://www.tsunami.gov/", "Centro de Alerta de Tsunami da NOAA (oficial)") +
          " · " + link("https://www.gdacs.org/", "GDACS") + "</div>" +
          credito("Fonte ao vivo: GDACS (ONU/Comissão Europeia). O boletim da NOAA/PTWC " +
            "não libera leitura direta do navegador, por isso entra como link oficial. " +
            "No Brasil, tsunami é raríssimo; o risco real aqui é ressaca e maré alta.");
      }).catch(function () {
        r._aoReexpandir = carregar; /* falhou: tenta de novo ao reexpandir */
        r.big.textContent = "Tsunami: fonte indisponível agora";
        r.completo.innerHTML = '<div class="detail">Não consegui consultar o GDACS agora. ' +
          "Boletim oficial: " + link("https://www.tsunami.gov/", "tsunami.gov") + ".</div>";
      });
    }
    return r;
  }

  /* ================================================================
     2) Furacões e ciclones tropicais (GDACS + NHC oficial)
     ================================================================ */
  function montarCiclones(g) {
    var r = card(g, "Furacões e ciclones tropicais", "Tempestades ativas no planeta",
      true, "furacao ciclone tempestade tropical tifao nhc noaa vento",
      function () { carregar(); });
    r.detail.textContent = "Ciclones tropicais ativos com vento máximo e distância até você.";
    function carregar() {
      r._aoReexpandir = null;
      r.completo.innerHTML = '<div class="detail">Consultando o GDACS…</div>';
      buscarGdacs("TC").then(function (eventos) {
        var limite = Date.now() - 21 * 86400000;
        eventos = ordenarEventos(eventos.filter(function (f) {
          var p = f.properties || {};
          if (p.eventtype !== "TC") return false;
          var fim = new Date(p.todate || p.fromdate).getTime();
          return isFinite(fim) && fim >= limite;
        }));
        if (!eventos.length) {
          r.big.textContent = "Nenhum ciclone tropical ativo";
          r.detail.textContent = "Planeta calmo neste momento, segundo o GDACS.";
        } else {
          var pior = eventos[0].properties;
          r.big.textContent = eventos.length + " ciclone(s) ativo(s) ou recentes";
          r.detail.textContent = "Maior alerta: " +
            String(pior.name || "").replace(/^Tropical Cyclone /, "") +
            " (" + (NIVEL[pior.alertlevel] || pior.alertlevel) + ").";
        }
        r.completo.innerHTML =
          (eventos.length
            ? lista(eventos.slice(0, 12).map(function (f) {
                var s = f.properties.severitydata || {};
                var vento = isFinite(s.severity)
                  ? " · vento máx. " + num(s.severity) + " km/h" : "";
                return linhaEvento(f, vento);
              }))
            : '<div class="detail">Nenhuma tempestade tropical ativa agora. ' +
              "A temporada do Atlântico vai de junho a novembro; a do Pacífico Sul, de novembro a abril.</div>") +
          '<div class="detail">' +
          link("https://www.nhc.noaa.gov/", "National Hurricane Center (NOAA) — oficial") +
          " · " + link("https://www.gdacs.org/", "GDACS") + "</div>" +
          credito("Fonte ao vivo: GDACS (ONU/Comissão Europeia), que reúne NHC e outros " +
            "centros. O feed direto do NHC não libera leitura do navegador, por isso é link. " +
            "Furacão no Atlântico Sul é raríssimo — o Catarina (2004) foi a exceção histórica.");
      }).catch(function () {
        r._aoReexpandir = carregar;
        r.big.textContent = "Ciclones: fonte indisponível agora";
        r.completo.innerHTML = '<div class="detail">Não consegui consultar o GDACS agora. ' +
          "Veja o " + link("https://www.nhc.noaa.gov/", "NHC/NOAA") + ".</div>";
      });
    }
    return r;
  }

  /* ================================================================
     3) Biodiversidade perto de você (GBIF)
     ================================================================ */
  function montarGbif(g) {
    var raioKm = 25;
    var r = card(g, "Biodiversidade perto de você (GBIF)", "Espécies registradas ao redor",
      true, "biodiversidade gbif especie especies animal planta natureza perto",
      function () { preparar(); });
    r.detail.textContent = "Registros científicos de espécies perto da sua localização, da maior base do mundo.";
    function preparar() {
      r.completo.innerHTML = '<div data-resultado></div>';
      var caixa = r.completo.querySelector("[data-resultado]");
      var sel = el("select"); sel.setAttribute("aria-label", "Raio de busca");
      [5, 10, 25, 50].forEach(function (km) {
        var o = el("option", null, km + " km"); o.value = km;
        if (km === raioKm) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener("change", function () {
        raioKm = +sel.value;
        var pos = posicao();
        if (pos) buscarEspecies(caixa, pos);
      });
      var linha = el("div", "linha-busca");
      linha.appendChild(el("span", "detail", "Raio: "));
      linha.appendChild(sel);
      r.completo.insertBefore(linha, caixa);
      var pos = posicao();
      if (pos) buscarEspecies(caixa, pos);
      else {
        caixa.innerHTML = '<div class="detail">Preciso da sua localização (arredondada, ' +
          "só para esta busca) para achar as espécies ao redor:</div>";
        var b = el("button", "secundario", "Usar minha localização");
        b.type = "button"; b.style.marginLeft = "0";
        b.addEventListener("click", function () {
          if (ctx.pedirLocalizacao) ctx.pedirLocalizacao();
        });
        caixa.appendChild(b);
        if (ctx.aoLocalizar) ctx.aoLocalizar(function (p) {
          if (p && isFinite(p.latitude))
            buscarEspecies(caixa, { latitude: p.latitude, longitude: p.longitude });
        });
      }
    }
    function buscarEspecies(caixa, pos) {
      caixa.innerHTML = '<div class="detail">Buscando registros num raio de ' + raioKm + " km…</div>";
      var base = "https://api.gbif.org/v1/occurrence/search?decimalLatitude=" +
        pos.latitude + "&decimalLongitude=" + pos.longitude +
        "&radius=" + raioKm + "km&hasCoordinate=true";
      var busca = ctx.buscarJSON
        ? function (u) { return ctx.buscarJSON(u, 25000); }
        : function (u) { return fetch(u).then(function (x) { return x.json(); }); };
      busca(base + "&limit=0&facet=speciesKey&facetLimit=8").then(function (d) {
        var total = d.count || 0;
        var facetas = (d.facets && d.facets[0] && d.facets[0].counts) || [];
        r.big.textContent = num(total) + " registros de espécies em " + raioKm + " km";
        if (!total) {
          caixa.innerHTML = '<div class="detail">Nenhum registro científico nesse raio. ' +
            "Aumente o raio — ou seja a primeira pessoa a registrar (iNaturalist alimenta o GBIF).</div>";
          return;
        }
        /* Resolve o nome das espécies mais registradas. */
        return Promise.all(facetas.map(function (f) {
          return busca("https://api.gbif.org/v1/species/" + f.name)
            .then(function (s) {
              return { nome: s.vernacularName || s.canonicalName || s.scientificName,
                cientifico: s.canonicalName || "", registros: f.count };
            }).catch(function () { return null; });
        })).then(function (especies) {
          especies = especies.filter(Boolean);
          caixa.innerHTML =
            '<div class="detail"><strong>Espécies mais registradas por perto</strong></div>' +
            lista(especies.map(function (e) {
              return "<strong>" + esc(e.nome) + "</strong>" +
                (e.cientifico && e.cientifico !== e.nome
                  ? " (<em>" + esc(e.cientifico) + "</em>)" : "") +
                " · " + num(e.registros) + " registro(s)";
            })) +
            '<div class="detail">' +
            link("https://www.gbif.org/occurrence/map?decimalLatitude=" + pos.latitude +
              "&decimalLongitude=" + pos.longitude, "Mapa de ocorrências (GBIF)") + "</div>" +
            credito("Fonte: GBIF — registros de museus, universidades e ciência cidadã " +
              "(inclui iNaturalist). Registro antigo ou de coleção conta; não é garantia " +
              "de que o bicho esteja lá hoje. Sua localização foi arredondada antes da busca.");
        });
      }).catch(function () {
        r._aoReexpandir = function () { var p = posicao(); if (p) buscarEspecies(caixa, p); };
        r.big.textContent = "GBIF indisponível agora";
        caixa.innerHTML = '<div class="detail">Não consegui consultar o GBIF agora.</div>';
      });
    }
    return r;
  }

  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    esc = ctx.esc || esc;
    urlSegura = ctx.urlSegura || urlSegura;
    var g = sub("Planeta em alerta e vida ao redor");
    montarTsunami(g);
    montarCiclones(g);
    montarGbif(g);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      try { AresCatalogo.registrar(catalogo); } catch (e) {}
    } else if (ctx.catalogo && ctx.catalogo.registrar) {
      try { ctx.catalogo.registrar(catalogo); } catch (e) {}
    }
  }
  window.AresExtraLote6Ceu = { iniciar: iniciar };
})();
