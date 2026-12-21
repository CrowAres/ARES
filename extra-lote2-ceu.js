/* ===============================================================
   Ares — Lote 2, aba Céu e clima: terremotos USGS, natureza e
   aves perto (iNaturalist), temperatura do mar, altitude e
   gravidade, solo/evapotranspiração e fósseis perto.
   Localização só via ctx (salva/consentida, arredondada).
   Prévias: compacto essencial; .completo oculto expande via
   window.AresPrevia.registrar se existir, senão botão local;
   a busca de aves só roda na 1ª expansão.
   CSP connect-src: https://earthquake.usgs.gov
   https://api.inaturalist.org https://marine-api.open-meteo.com
   https://api.open-meteo.com https://paleobiodb.org
   (só paleobiodb.org é novo; demais já liberados)
   ================================================================= */
(function () {
  "use strict";
  if (window.AresExtraLote2Ceu) return;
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
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function num(v, casas) {
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function busca(r, placeholder, rotuloBtn, cb, tipo) {
    var linha = el("div", "linha-busca");
    var inp = el("input"); inp.type = tipo || "text"; inp.placeholder = placeholder;
    inp.setAttribute("aria-label", placeholder);
    var b = el("button", null, esc(rotuloBtn)); b.type = "button";
    function vai() { var v = inp.value.trim(); if (v) cb(v); }
    b.addEventListener("click", vai);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
    linha.appendChild(inp); linha.appendChild(b); r.acao.appendChild(linha);
    return inp;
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
  function quando(ts) {
    var min = Math.round((Date.now() - ts) / 6e4);
    if (min < 60) return "há " + Math.max(1, min) + " min";
    var h = Math.round(min / 60);
    if (h < 24) return "há " + h + (h === 1 ? " hora" : " horas");
    return "há " + Math.round(h / 24) + " dias";
  }

  /* ---------- terremotos (USGS, magnitude 4,5+ nas últimas 24h) ---------- */
  function cardTerremotos(g) {
    var r = card(g, "Terremotos no mundo (24h)", true);
    ctx.buscarJSON(
      "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson",
      15000).then(function (d) {
      var feats = (d.features || []).slice().sort(function (a, b) {
        return b.properties.mag - a.properties.mag;
      });
      if (!feats.length) {
        r.big.textContent = "Nenhum terremoto forte";
        r.detail.textContent = "Sem magnitude 4,5+ nas últimas 24 horas · USGS";
        r.completo.innerHTML = '<div class="detail">Dia calmo no planeta. ' +
          link("https://earthquake.usgs.gov/earthquakes/map/", "Mapa ao vivo do USGS") + "</div>";
        return;
      }
      var maior = feats[0].properties;
      r.big.textContent = feats.length + " terremotos 4,5+ · maior: " +
        num(maior.mag, 1);
      r.detail.textContent = "Maior: " + (maior.place || "") + " · " +
        quando(maior.time) + " · USGS";
      r.completo.innerHTML = lista(feats.slice(0, 8).map(function (f) {
        var p = f.properties;
        var prof = f.geometry && f.geometry.coordinates
          ? Math.round(f.geometry.coordinates[2]) : null;
        return "<strong>M " + esc(num(p.mag, 1)) + "</strong> · " +
          link(p.url, p.place || "local não informado") +
          ' <span class="fonte">' + esc(quando(p.time)) +
          (prof != null ? " · " + prof + " km de profundidade" : "") +
          (p.tsunami ? " · alerta de tsunami emitido" : "") + "</span>";
      })) + '<div class="detail">Escala de magnitude: cada ponto inteiro é ~32× ' +
        "mais energia liberada. " +
        link("https://earthquake.usgs.gov/earthquakes/map/", "Mapa ao vivo do USGS") + "</div>";
    }).catch(function () {
      falha(r, "Não consegui ler os terremotos do USGS agora.",
        "https://earthquake.usgs.gov/earthquakes/map/", "USGS");
    });
    return r;
  }

  /* ---------- natureza perto de você (iNaturalist, localização) ---------- */
  function itensObs(d) {
    return (d.results || []).map(function (o) {
      var nome = (o.taxon && (o.taxon.preferred_common_name || o.taxon.name)) ||
        "espécie em identificação";
      var foto = o.photos && o.photos[0] && o.photos[0].url;
      var quandoObs = o.observed_on
        ? new Date(o.observed_on + "T12:00:00").toLocaleDateString("pt-BR") : "";
      return (foto ? '<img loading="lazy" alt="" src="' + esc(urlSegura(foto)) + '">' : "") +
        '<span class="texto-item">' + link(o.uri || "https://www.inaturalist.org", nome) +
        (o.taxon && o.taxon.name && o.taxon.preferred_common_name
          ? ' <span class="fonte"><em>' + esc(o.taxon.name) + "</em></span>" : "") +
        (quandoObs ? '<br><span class="fonte">visto em ' + esc(quandoObs) +
          (o.place_guess ? " · " + esc(o.place_guess) : "") + "</span>" : "") +
        "</span>";
    });
  }
  function cardNatureza(g) {
    var r = card(g, "Natureza perto de você", true);
    comLocal(r, function (p) {
      r.big.textContent = "buscando…";
      var base = "https://api.inaturalist.org/v1/observations?lat=" + p.latitude +
        "&lng=" + p.longitude + "&radius=25&per_page=6&order_by=observed_on" +
        "&order=desc&photos=true&locale=pt-BR";
      ctx.buscarJSON(base, 15000).then(function (d) {
        if (!d.results || !d.results.length) {
          r.big.textContent = "Nada registrado por perto";
          r.detail.textContent = "Sem observações recentes num raio de 25 km · iNaturalist";
          return;
        }
        var primeira = d.results[0];
        r.big.textContent = (primeira.taxon &&
          (primeira.taxon.preferred_common_name || primeira.taxon.name)) ||
          "Vida selvagem por perto";
        r.detail.textContent = num(d.total_results) +
          " observações registradas num raio de 25 km · iNaturalist";
        r.completo.innerHTML = lista(itensObs(d), true) +
          '<div class="detail" data-aves>buscando aves da região…</div>';
        /* aves só na expansão: segunda busca, mais cara */
        r.aoExpandir(function () {
          ctx.buscarJSON(base + "&iconic_taxa=Aves", 15000).then(function (da) {
            var caixa = r.completo.querySelector("[data-aves]");
            if (!caixa) return;
            caixa.innerHTML = da.results && da.results.length
              ? "<strong>Aves vistas por perto:</strong>" + lista(itensObs(da), true)
              : "Sem aves registradas por perto recentemente.";
          }).catch(function () {
            var caixa = r.completo.querySelector("[data-aves]");
            if (caixa) caixa.textContent = "Não consegui buscar as aves agora.";
          });
        });
      }).catch(function () {
        falha(r, "Não consegui falar com o iNaturalist agora.",
          "https://www.inaturalist.org", "iNaturalist");
      });
    }, "Veja animais e plantas registrados perto de você (raio de 25 km, localização arredondada).");
    return r;
  }

  /* ---------- oceanos: temperatura da superfície (Open-Meteo Marine) ---------- */
  function cardOceanos(g) {
    var r = card(g, "Temperatura do mar", false);
    comLocal(r, function (p) {
      r.big.textContent = "buscando…";
      ctx.buscarJSON("https://marine-api.open-meteo.com/v1/marine?latitude=" +
        p.latitude + "&longitude=" + p.longitude +
        "&current=wave_height,wave_period,sea_surface_temperature" +
        "&hourly=sea_surface_temperature&forecast_days=2&timezone=auto", 12000)
        .then(function (d) {
          var c = d.current || {};
          if (c.sea_surface_temperature == null) {
            r.big.textContent = "Longe do mar";
            r.detail.textContent = "Sem leitura oceânica para a sua posição — " +
              "este card brilha no litoral.";
            r.completo.innerHTML = '<div class="detail">O modelo marinho do Open-Meteo ' +
              "só cobre pontos de oceano. Se você está na praia e mesmo assim não veio, " +
              "a posição arredondada pode ter caído em terra firme.</div>";
            return;
          }
          r.big.textContent = num(c.sea_surface_temperature, 1) + " °C";
          r.detail.textContent = "temperatura da superfície do mar perto de você" +
            (c.wave_height != null ? " · ondas de " + num(c.wave_height, 1) + " m" : "") +
            " · Open-Meteo";
          var amanha = null;
          if (d.hourly && d.hourly.sea_surface_temperature) {
            var vals = d.hourly.sea_surface_temperature.slice(24, 48).filter(isFinite);
            if (vals.length) amanha = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
          }
          r.completo.innerHTML = lista([
            "Superfície do mar agora: <strong>" + num(c.sea_surface_temperature, 1) + " °C</strong>",
            c.wave_height != null ? "Altura das ondas: <strong>" + num(c.wave_height, 1) +
              " m</strong>" + (c.wave_period != null
                ? " · período de " + num(c.wave_period, 0) + " s" : "") : "",
            amanha != null ? "Média prevista para amanhã: <strong>" + num(amanha, 1) + " °C</strong>" : ""
          ].filter(Boolean)) +
            '<div class="detail">Modelo oceânico do Open-Meteo no ponto de mar mais ' +
            "próximo da sua posição arredondada — não substitui o aviso da Marinha para navegar.</div>";
        }).catch(function () {
          falha(r, "Não consegui ler o mar agora.", "https://open-meteo.com", "Open-Meteo");
        });
    }, "Temperatura do mar e ondas perto de você (localização arredondada).");
    return r;
  }

  /* ---------- altitude e gravidade local ---------- */
  function cardAltitude(g) {
    var r = card(g, "Altitude e gravidade local", false);
    comLocal(r, function (p) {
      r.big.textContent = "buscando…";
      ctx.buscarJSON("https://api.open-meteo.com/v1/elevation?latitude=" +
        p.latitude + "&longitude=" + p.longitude, 10000).then(function (d) {
        var alt = d.elevation && d.elevation[0];
        if (alt == null) throw new Error("sem altitude");
        var phi = p.latitude * Math.PI / 180;
        var grav = 9.780327 * (1 + 0.0053024 * Math.pow(Math.sin(phi), 2) -
          0.0000058 * Math.pow(Math.sin(2 * phi), 2)) - 3.086e-6 * alt;
        r.big.textContent = num(Math.round(alt)) + " m de altitude";
        r.detail.textContent = "gravidade local ≈ " + num(grav, 3) + " m/s² · Open-Meteo";
        r.completo.innerHTML = lista([
          "Altitude aproximada: <strong>" + num(Math.round(alt)) + " m</strong> " +
            "(posição arredondada, modelo de terreno)",
          "Gravidade: <strong>" + num(grav, 4) + " m/s²</strong> — " +
            num(Math.abs(grav - 9.80665) / 9.80665 * 100, 2) +
            "% " + (grav < 9.80665 ? "abaixo" : "acima") + " do padrão (9,80665)",
          "Uma pessoa de 70 kg pesa aqui o equivalente a <strong>" +
            num(70 * grav / 9.80665, 2) + " kg</strong> no padrão",
          "Latitude " + num(Math.abs(p.latitude), 2) + "° " +
            (p.latitude < 0 ? "sul" : "norte") + ": quanto mais perto do equador, " +
            "menor a gravidade (a Terra gira e é achatada nos polos)."
        ]);
      }).catch(function () {
        falha(r, "Não consegui medir a altitude agora.",
          "https://open-meteo.com", "Open-Meteo");
      });
    }, "Sua altitude e a gravidade exata do lugar (localização arredondada).");
    return r;
  }

  /* ---------- solo e evapotranspiração (Open-Meteo) ---------- */
  function cardSolo(g) {
    var r = card(g, "Solo e evapotranspiração", false);
    comLocal(r, function (p) {
      r.big.textContent = "buscando…";
      ctx.buscarJSON("https://api.open-meteo.com/v1/forecast?latitude=" +
        p.latitude + "&longitude=" + p.longitude +
        "&hourly=soil_temperature_0cm,soil_moisture_0_to_1cm," +
        "et0_fao_evapotranspiration&forecast_days=2&timezone=auto", 12000)
        .then(function (d) {
          var h = d.hourly || {};
          var hora = Math.min(new Date().getHours(), 23);
          var etHoje = (h.et0_fao_evapotranspiration || []).slice(0, 24)
            .filter(isFinite).reduce(function (a, b) { return a + b; }, 0);
          var etAmanha = (h.et0_fao_evapotranspiration || []).slice(24, 48)
            .filter(isFinite).reduce(function (a, b) { return a + b; }, 0);
          var umid = h.soil_moisture_0_to_1cm && h.soil_moisture_0_to_1cm[hora];
          var tempSolo = h.soil_temperature_0cm && h.soil_temperature_0cm[hora];
          r.big.textContent = "Evaporação hoje: " + num(etHoje, 1) + " mm";
          r.detail.textContent = "água que solo e plantas perdem para o ar (ET0) · Open-Meteo";
          r.completo.innerHTML = lista([
            "ET0 de hoje: <strong>" + num(etHoje, 1) + " mm</strong> · amanhã: <strong>" +
              num(etAmanha, 1) + " mm</strong> (1 mm = 1 litro por m²)",
            tempSolo != null ? "Temperatura do solo (superfície): <strong>" +
              num(tempSolo, 1) + " °C</strong>" : "",
            umid != null ? "Umidade do solo (0–1 cm): <strong>" +
              num(umid * 100, 0) + "%</strong> em volume" : "",
            etHoje >= 5 ? "Dia de muita perda de água: horta e vasos pedem rega reforçada."
              : etHoje <= 2 ? "Dia de pouca perda de água: dá para espaçar a rega."
              : "Perda de água moderada hoje."
          ].filter(Boolean)) +
            '<div class="detail">Modelo do Open-Meteo para a sua posição arredondada; ' +
            "ET0 é a referência FAO para irrigação.</div>";
        }).catch(function () {
          falha(r, "Não consegui ler o solo agora.", "https://open-meteo.com", "Open-Meteo");
        });
    }, "Umidade do solo e quanta água as plantas perdem hoje (localização arredondada).");
    return r;
  }

  /* ---------- fósseis perto de você (Paleobiology Database) ---------- */
  function cardFosseis(g) {
    var r = card(g, "Fósseis perto de você", true);
    comLocal(r, function (p) {
      r.big.textContent = "buscando…";
      var url = "https://paleobiodb.org/data1.2/occs/list.json?lngmin=" +
        (p.longitude - 1.5) + "&lngmax=" + (p.longitude + 1.5) +
        "&latmin=" + (p.latitude - 1.5) + "&latmax=" + (p.latitude + 1.5) +
        "&limit=50&show=coords,ident,loc";
      ctx.buscarJSON(url, 15000).then(function (d) {
        var recs = d.records || [];
        if (!recs.length) {
          r.big.textContent = "Nenhum fóssil catalogado por perto";
          r.detail.textContent = "Sem registros num raio de ~150 km · Paleobiology Database";
          r.completo.innerHTML = '<div class="detail">A base reúne achados publicados por ' +
            "pesquisadores; ausência aqui não quer dizer que não haja fósseis — só que " +
            "ninguém catalogou. " +
            link("https://paleobiodb.org/navigator/", "Explorar o mapa de fósseis") + "</div>";
          return;
        }
        var maisAntigo = recs.reduce(function (a, x) {
          return (x.eag || 0) > (a.eag || 0) ? x : a; }, recs[0]);
        r.big.textContent = recs.length + (recs.length >= 50 ? "+" : "") +
          " fósseis catalogados por perto";
        r.detail.textContent = "O mais antigo: " + (maisAntigo.tna || "espécie") +
          (maisAntigo.eag ? ", ~" + num(Math.round(maisAntigo.eag)) +
            " milhões de anos" : "") + " · Paleobiology Database";
        r.completo.innerHTML = lista(recs.slice(0, 8).map(function (x) {
          return "<strong><em>" + esc(x.tna || "espécie não identificada") + "</em></strong>" +
            ' <span class="fonte">' +
            esc([x.oei, x.eag ? "~" + Math.round(x.eag) + "–" +
              Math.round(x.lag || x.eag) + " milhões de anos" : ""]
              .filter(Boolean).join(" · ")) + "</span>";
        })) + '<div class="detail">Registros científicos num raio de ~150 km da sua ' +
          "posição arredondada. " +
          link("https://paleobiodb.org/navigator/", "Mapa completo de fósseis") + "</div>";
      }).catch(function () {
        falha(r, "Não consegui consultar a base de fósseis agora.",
          "https://paleobiodb.org", "Paleobiology Database");
      });
    }, "Fósseis catalogados num raio de ~150 km (localização arredondada).");
    return r;
  }

  function montar() {
    var g1 = sub("Planeta ao vivo");
    cardTerremotos(g1);
    cardNatureza(g1);
    var g2 = sub("Seu lugar na Terra");
    cardOceanos(g2);
    cardAltitude(g2);
    cardSolo(g2);
    cardFosseis(g2);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "Terremotos no mundo (24h)", aba: "ceu",
          sinonimos: ["terremoto", "sismo", "magnitude", "usgs", "tremor"] },
        { titulo: "Natureza perto de você", aba: "ceu",
          sinonimos: ["natureza", "aves", "pássaros", "animais", "inaturalist", "plantas"] },
        { titulo: "Temperatura do mar", aba: "ceu",
          sinonimos: ["mar", "oceano", "ondas", "praia", "água"] },
        { titulo: "Altitude e gravidade local", aba: "ceu",
          sinonimos: ["altitude", "gravidade", "altura", "peso"] },
        { titulo: "Solo e evapotranspiração", aba: "ceu",
          sinonimos: ["solo", "evapotranspiração", "rega", "horta", "umidade"] },
        { titulo: "Fósseis perto de você", aba: "ceu",
          sinonimos: ["fósseis", "dinossauro", "paleontologia", "antigo"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Ceu = { iniciar: iniciar };
})();
