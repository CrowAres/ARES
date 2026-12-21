/* ===============================================================
   Ares — Lote 2, aba Espaço: Sol detalhado, planetas visíveis,
   eclipses, chuvas de meteoros e conjunções (Astronomy Engine
   local via ctx.carregarBiblioteca), arquivo de fotos da NASA,
   Marte pelos rovers (arquivo NASA, sem chave) e clima espacial
   NOAA SWPC (Kp). Localização só via ctx, arredondada.
   Prévias: compacto essencial; .completo oculto expande via
   window.AresPrevia.registrar se existir, senão botão local;
   grades de fotos da NASA só carregam na 1ª expansão.
   CSP connect-src: https://images-api.nasa.gov
   https://services.swpc.noaa.gov (já liberados no index atual)
   ================================================================= */
(function () {
  "use strict";
  if (window.AresExtraLote2Espaco) return;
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
  function horaFmt(d) {
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  function dataFmt(d) {
    return d.toLocaleDateString("pt-BR",
      { day: "numeric", month: "long", year: "numeric" });
  }
  function cardeal(az) {
    var dirs = ["norte", "nordeste", "leste", "sudeste",
      "sul", "sudoeste", "oeste", "noroeste"];
    return dirs[Math.round(((az % 360) + 360) % 360 / 45) % 8];
  }
  /* Astronomy Engine local; resolve null se a biblioteca falhar */
  function astronomia() {
    if (typeof Astronomy !== "undefined") return Promise.resolve(Astronomy);
    return ctx.carregarBiblioteca("astronomy.browser.min.js").then(function () {
      return typeof Astronomy !== "undefined" ? Astronomy : null;
    });
  }
  var PLANETAS = [["Mercury", "Mercúrio"], ["Venus", "Vênus"], ["Mars", "Marte"],
    ["Jupiter", "Júpiter"], ["Saturn", "Saturno"],
    ["Uranus", "Urano"], ["Neptune", "Netuno"]];

  /* ---------- Sol detalhado (cálculo local) ---------- */
  function cardSol(g) {
    var r = card(g, "O Sol hoje, em detalhe", true);
    comLocal(r, function (p) {
      r.big.textContent = "calculando…";
      astronomia().then(function (A) {
        if (!A) throw new Error("sem biblioteca");
        var obs = new A.Observer(p.latitude, p.longitude, 0);
        var meiaNoite = new Date(); meiaNoite.setHours(0, 0, 0, 0);
        var nasce = A.SearchRiseSet("Sun", obs, +1, meiaNoite, 1);
        var poe = A.SearchRiseSet("Sun", obs, -1, meiaNoite, 1);
        var meioDia = A.SearchHourAngle("Sun", obs, 0, meiaNoite);
        var amanhecer = A.SearchAltitude("Sun", obs, +1, meiaNoite, 1, -6);
        var anoitecer = A.SearchAltitude("Sun", obs, -1, meiaNoite, 1, -6);
        var agora = new Date();
        var eq = A.Equator("Sun", agora, obs, true, true);
        var hor = A.Horizon(agora, obs, eq.ra, eq.dec, "normal");
        if (!nasce || !poe) throw new Error("sem nascer/pôr");
        var duracaoMin = Math.round((poe.date - nasce.date) / 6e4);
        r.big.textContent = "Nasce " + horaFmt(nasce.date) +
          " · se põe " + horaFmt(poe.date);
        r.detail.textContent = "Dia com " + Math.floor(duracaoMin / 60) + "h" +
          String(duracaoMin % 60).padStart(2, "0") + " de luz · cálculo no aparelho";
        r.completo.innerHTML = lista([
          amanhecer ? "Primeira claridade (crepúsculo civil): <strong>" +
            horaFmt(amanhecer.date) + "</strong>" : "",
          "Nascer do Sol: <strong>" + horaFmt(nasce.date) + "</strong>",
          meioDia ? "Sol a pino (meio-dia solar): <strong>" +
            horaFmt(meioDia.time.date) + "</strong>" : "",
          "Pôr do Sol: <strong>" + horaFmt(poe.date) + "</strong>",
          anoitecer ? "Escurece de vez (fim do crepúsculo civil): <strong>" +
            horaFmt(anoitecer.date) + "</strong>" : "",
          "Agora: Sol a <strong>" + num(Math.round(hor.altitude)) + "°</strong> " +
            (hor.altitude > 0 ? "acima do horizonte, para " + cardeal(hor.azimuth)
                              : "abaixo do horizonte")
        ].filter(Boolean)) +
          '<div class="detail">Calculado no seu aparelho com o Astronomy Engine, ' +
          "para a posição arredondada — pode variar 1–2 minutos do horário oficial.</div>";
      }).catch(function () {
        falha(r, "Não consegui calcular o Sol agora — recarregue a aba.");
      });
    }, "Nascer, pôr do Sol e crepúsculos onde você está (localização arredondada).");
    return r;
  }

  /* ---------- planetas visíveis (cálculo local) ---------- */
  function cardPlanetas(g) {
    var r = card(g, "Planetas visíveis", true);
    comLocal(r, function (p) {
      r.big.textContent = "calculando…";
      astronomia().then(function (A) {
        if (!A) throw new Error("sem biblioteca");
        var obs = new A.Observer(p.latitude, p.longitude, 0);
        var agora = new Date();
        var infos = PLANETAS.map(function (par) {
          var eq = A.Equator(par[0], agora, obs, true, true);
          var hor = A.Horizon(agora, obs, eq.ra, eq.dec, "normal");
          var nasce = hor.altitude <= 0
            ? A.SearchRiseSet(par[0], obs, +1, agora, 1) : null;
          var ilum = null;
          try { ilum = A.Illumination(par[0], agora); } catch (e) {}
          return { nome: par[1], alt: hor.altitude, az: hor.azimuth,
            nasce: nasce && nasce.date, mag: ilum && ilum.mag };
        });
        var visiveis = infos.filter(function (i) { return i.alt > 5; });
        r.big.textContent = visiveis.length
          ? visiveis.map(function (i) { return i.nome; }).join(", ") + " no céu agora"
          : "Nenhum planeta bem visível agora";
        r.detail.textContent = "Acima de 5° do horizonte, da sua posição · cálculo local";
        r.completo.innerHTML = lista(infos.map(function (i) {
          return "<strong>" + esc(i.nome) + "</strong> · " +
            (i.alt > 0
              ? "a " + Math.round(i.alt) + "° de altura, olhando para " + cardeal(i.az)
              : "abaixo do horizonte" + (i.nasce
                  ? " · nasce às " + horaFmt(i.nasce) : "")) +
            (i.mag != null ? ' <span class="fonte">brilho (magnitude) ' +
              num(i.mag, 1) + "</span>" : "");
        })) + '<div class="detail">Magnitude menor = mais brilhante. Urano e Netuno ' +
          "pedem binóculo ou telescópio; os outros cinco dá para ver a olho nu.</div>";
      }).catch(function () {
        falha(r, "Não consegui calcular os planetas agora — recarregue a aba.");
      });
    }, "Quais planetas dá para ver daí, e para onde olhar (localização arredondada).");
    return r;
  }

  /* ---------- próximos eclipses (cálculo local) ---------- */
  function cardEclipses(g) {
    var r = card(g, "Próximos eclipses", false);
    astronomia().then(function (A) {
      if (!A) throw new Error("sem biblioteca");
      var agora = new Date();
      var sol = A.SearchGlobalSolarEclipse(agora);
      var lua = A.SearchLunarEclipse(agora);
      var tiposSol = { total: "total", annular: "anular", partial: "parcial" };
      var tiposLua = { total: "total", partial: "parcial", penumbral: "penumbral" };
      var proximo = sol.peak.date < lua.peak.date
        ? { rotulo: "Eclipse do Sol " + (tiposSol[sol.kind] || sol.kind),
            data: sol.peak.date }
        : { rotulo: "Eclipse da Lua " + (tiposLua[lua.kind] || lua.kind),
            data: lua.peak.date };
      var dias = Math.ceil((proximo.data - agora) / 864e5);
      r.big.textContent = proximo.rotulo;
      r.detail.textContent = dataFmt(proximo.data) + " · daqui a " + dias +
        (dias === 1 ? " dia" : " dias") + " · cálculo local";
      r.completo.innerHTML = lista([
        "<strong>Sol " + esc(tiposSol[sol.kind] || sol.kind) + "</strong>: " +
          esc(dataFmt(sol.peak.date)) + ", pico às " + horaFmt(sol.peak.date) +
          " (seu horário). Ponto máximo sobre latitude " + num(sol.latitude, 1) +
          "°, longitude " + num(sol.longitude, 1) + "°.",
        "<strong>Lua " + esc(tiposLua[lua.kind] || lua.kind) + "</strong>: " +
          esc(dataFmt(lua.peak.date)) + ", pico às " + horaFmt(lua.peak.date) +
          " (seu horário)."
      ]) + '<div class="detail">Se dá para ver da sua cidade depende de o astro ' +
        "estar acima do horizonte na hora — perto da data, confira a previsão local. " +
        "Nunca olhe direto para o Sol sem proteção própria para eclipse.</div>";
    }).catch(function () {
      falha(r, "Não consegui calcular os eclipses agora — recarregue a aba.");
    });
    return r;
  }

  /* ---------- chuvas de meteoros (datas locais + fase da Lua) ---------- */
  var CHUVAS = [
    ["Quadrântidas", 0, 3, 110, "melhor no hemisfério norte"],
    ["Líridas", 3, 22, 18, "visível dos dois hemisférios"],
    ["Eta Aquáridas", 4, 6, 50, "ótima do hemisfério sul, de madrugada"],
    ["Perseidas", 7, 13, 100, "famosa no norte; do Brasil, baixa no horizonte norte"],
    ["Oriônidas", 9, 21, 20, "visível dos dois hemisférios"],
    ["Leônidas", 10, 17, 15, "visível dos dois hemisférios"],
    ["Geminídeas", 11, 14, 150, "a mais forte do ano, boa também do Brasil"],
    ["Úrsidas", 11, 22, 10, "melhor no hemisfério norte"]
  ];
  function cardMeteoros(g) {
    var r = card(g, "Chuvas de meteoros", false);
    astronomia().then(function (A) {
      var hoje = new Date(); hoje.setHours(12, 0, 0, 0);
      var proximas = CHUVAS.map(function (c) {
        var d = new Date(hoje.getFullYear(), c[1], c[2], 12);
        if (d < hoje) d = new Date(hoje.getFullYear() + 1, c[1], c[2], 12);
        var luaCheia = null;
        if (A) {
          var fase = A.MoonPhase(d) * Math.PI / 180;
          luaCheia = Math.round((1 - Math.cos(fase)) / 2 * 100);
        }
        return { nome: c[0], data: d, zhr: c[3], nota: c[4], lua: luaCheia };
      }).sort(function (a, b) { return a.data - b.data; });
      var p = proximas[0];
      var dias = Math.round((p.data - hoje) / 864e5);
      r.big.textContent = p.nome + " · " + dataFmt(p.data);
      r.detail.textContent = (dias === 0 ? "pico hoje" : "pico daqui a " + dias +
        (dias === 1 ? " dia" : " dias")) + " · até ~" + p.zhr + " meteoros/hora no ideal";
      r.completo.innerHTML = lista(proximas.map(function (c) {
        return "<strong>" + esc(c.nome) + "</strong> · pico em " + esc(dataFmt(c.data)) +
          ' <span class="fonte">~' + c.zhr + "/h · " + esc(c.nota) +
          (c.lua != null ? " · Lua " + c.lua + "% iluminada" +
            (c.lua > 70 ? " (atrapalha)" : c.lua < 30 ? " (ajuda)" : "") : "") +
          "</span>";
      })) + '<div class="detail">Datas de pico das principais chuvas; a atividade ' +
        "dura alguns dias em volta do pico. Longe das luzes da cidade, deite e espere " +
        "20 minutos para os olhos acostumarem.</div>";
    });
    return r;
  }

  /* ---------- conjunções próximas (longitude eclíptica, local) ---------- */
  function cardConjuncoes(g) {
    var r = card(g, "Conjunções próximas", true);
    r.big.textContent = "calculando…";
    r.detail.textContent = "Quando dois astros passam pertinho um do outro no céu.";
    r.aoExpandir(function () {}); /* cálculo pesado só na expansão, abaixo */
    var calculado = false;
    function calcular() {
      if (calculado) return; calculado = true;
      astronomia().then(function (A) {
        if (!A) throw new Error("sem biblioteca");
        var corpos = PLANETAS.slice(0, 5);
        function lon(corpo, data) {
          try { return A.EclipticLongitude(corpo, data); }
          catch (e) { return null; }
        }
        function dif(a, b) {
          var d = Math.abs(a - b) % 360;
          return d > 180 ? 360 - d : d;
        }
        var achados = [];
        var hoje = new Date(); hoje.setHours(12, 0, 0, 0);
        /* planetas: amostragem a cada 2 dias por 120 dias */
        for (var i = 0; i < corpos.length; i++) {
          for (var j = i + 1; j < corpos.length; j++) {
            var anterior = null, melhor = null;
            for (var dia = 0; dia <= 120; dia += 2) {
              var data = new Date(hoje.getTime() + dia * 864e5);
              var la = lon(corpos[i][0], data), lb = lon(corpos[j][0], data);
              if (la == null || lb == null) continue;
              var d = dif(la, lb);
              if (!melhor || d < melhor.d) melhor = { d: d, data: data };
              anterior = d;
            }
            if (melhor && melhor.d < 6) {
              achados.push({ a: corpos[i][1], b: corpos[j][1],
                data: melhor.data, sep: melhor.d });
            }
          }
        }
        /* Lua × planetas: amostragem a cada 12h por 30 dias */
        corpos.forEach(function (par) {
          var melhor = null;
          for (var h = 0; h <= 30 * 24; h += 12) {
            var data = new Date(hoje.getTime() + h * 36e5);
            var lua = A.EclipticGeoMoon(data);
            var lp = lon(par[0], data);
            if (lp == null || !lua) continue;
            var d = dif(lua.lon, lp);
            if (!melhor || d < melhor.d) melhor = { d: d, data: data };
          }
          if (melhor && melhor.d < 4) {
            achados.push({ a: "Lua", b: par[1], data: melhor.data, sep: melhor.d });
          }
        });
        achados.sort(function (a, b) { return a.data - b.data; });
        if (!achados.length) {
          r.big.textContent = "Nenhuma conjunção próxima";
          r.completo.innerHTML = '<div class="detail">Nada muito juntinho nos ' +
            "próximos meses — o céu segue bonito mesmo assim.</div>";
          return;
        }
        var p = achados[0];
        r.big.textContent = p.a + " e " + p.b + " juntinhos";
        r.detail.textContent = dataFmt(p.data) + " · separação de ~" +
          num(p.sep, 1) + "° · cálculo local";
        r.completo.innerHTML = lista(achados.slice(0, 6).map(function (c) {
          return "<strong>" + esc(c.a) + " × " + esc(c.b) + "</strong> · " +
            esc(dataFmt(c.data)) + ' <span class="fonte">separação ~' +
            num(c.sep, 1) + "°</span>";
        })) + '<div class="detail">Aproximação pela longitude eclíptica calculada ' +
          "no aparelho; a separação visual exata varia um pouco. 1° ≈ dois dedos " +
          "esticados à frente dos olhos.</div>";
      }).catch(function () {
        falha(r, "Não consegui calcular as conjunções agora — recarregue a aba.");
      });
    }
    /* compacto já mostra a próxima: calcula ao abrir, mas fora do caminho crítico */
    setTimeout(calcular, 300);
    return r;
  }

  /* ---------- arquivo de imagens da NASA (busca) ---------- */
  function itensNasa(d) {
    return (d.collection.items || []).filter(function (it) {
      return it.data && it.data[0] && it.links && it.links[0];
    }).slice(0, 8);
  }
  function desenharNasa(r, itens, titulo) {
    if (!itens.length) {
      r.completo.innerHTML = '<div class="detail">Nada encontrado no arquivo da NASA ' +
        "para essa busca (os termos funcionam melhor em inglês).</div>";
      return;
    }
    r.completo.innerHTML = '<div class="detail">' + esc(titulo) + "</div>" +
      lista(itens.map(function (it) {
        var dados = it.data[0];
        var ano = dados.date_created ? dados.date_created.slice(0, 4) : "";
        return '<img loading="lazy" alt="" src="' +
          esc(urlSegura(it.links[0].href)) + '">' +
          '<span class="texto-item">' +
          link("https://images.nasa.gov/details/" +
            encodeURIComponent(dados.nasa_id || ""), dados.title || "Foto da NASA") +
          (ano ? '<br><span class="fonte">' + esc(ano) +
            (dados.center ? " · " + esc(dados.center) : "") + "</span>" : "") +
          "</span>";
      }), true);
  }
  function buscarNasa(r, termo, titulo) {
    return ctx.buscarJSON("https://images-api.nasa.gov/search?q=" +
      encodeURIComponent(termo) + "&media_type=image&page_size=12", 15000)
      .then(function (d) { desenharNasa(r, itensNasa(d), titulo); return d; });
  }
  function cardArquivoNasa(g) {
    var r = card(g, "Arquivo de fotos da NASA", true);
    var temas = [["Apollo 11 Moon landing", "Apollo 11"],
      ["Hubble nebula", "Nebulosas do Hubble"],
      ["Earth from ISS", "A Terra vista da estação espacial"],
      ["Jupiter Juno", "Júpiter pela sonda Juno"],
      ["Apollo astronaut", "Astronautas da era Apollo"]];
    var tema = temas[Math.floor(Date.now() / 864e5) % temas.length];
    r.big.textContent = tema[1];
    r.detail.textContent = "Do arquivo público da NASA — busque qualquer tema (em inglês rende mais).";
    busca(r, "Buscar no arquivo — ex.: Saturn, nebula, astronaut", "Buscar",
      function (v) {
        r.mostrar();
        r.completo.innerHTML = '<div class="detail">buscando na NASA…</div>';
        buscarNasa(r, v, "Resultados para “" + v + "”").catch(function () {
          r.completo.innerHTML = '<div class="detail">Não consegui buscar agora. ' +
            link("https://images.nasa.gov", "Arquivo da NASA") + "</div>";
        });
      });
    r.aoExpandir(function () {
      r.completo.innerHTML = '<div class="detail">buscando na NASA…</div>';
      buscarNasa(r, tema[0], tema[1]).catch(function () {
        r.completo.innerHTML = '<div class="detail">Não consegui carregar agora. ' +
          link("https://images.nasa.gov", "Arquivo da NASA") + "</div>";
      });
    });
    return r;
  }

  /* ---------- Marte: rovers pelo arquivo da NASA ---------- */
  function cardMarte(g) {
    var r = card(g, "Marte pelos rovers", false);
    ctx.buscarJSON("https://images-api.nasa.gov/search?q=" +
      encodeURIComponent("Mars Perseverance rover") +
      "&media_type=image&page_size=20", 15000).then(function (d) {
      var itens = itensNasa(d).filter(function (it) {
        return !it.data[0].date_created ||
          new Date(it.data[0].date_created) <= new Date();
      }).sort(function (a, b) {
        return String(b.data[0].date_created).localeCompare(
          String(a.data[0].date_created));
      });
      if (!itens.length) throw new Error("vazio");
      var recente = itens[0].data[0];
      r.big.textContent = "Perseverance em Marte";
      r.detail.textContent = "Foto do arquivo publicada em " +
        (recente.date_created
          ? new Date(recente.date_created).toLocaleDateString("pt-BR") : "") +
        " · NASA";
      r.aoExpandir(function () {
        desenharNasa(r, itens.slice(0, 6), "Do arquivo público da NASA:");
        r.completo.innerHTML += '<div class="detail">A API de fotos por sol marciano ' +
          "exige chave da NASA; aqui uso o arquivo público, sem chave, com as fotos " +
          "já publicadas dos rovers. " +
          link("https://mars.nasa.gov/mars2020/", "Missão Perseverance") + "</div>";
      });
    }).catch(function () {
      falha(r, "Não consegui trazer fotos de Marte agora.",
        "https://mars.nasa.gov/mars2020/", "Missão Perseverance");
    });
    return r;
  }

  /* ---------- clima espacial (NOAA SWPC, índice Kp) ---------- */
  function cardClimaEspacial(g) {
    var r = card(g, "Clima espacial (índice Kp)", false);
    ctx.buscarJSON("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
      15000).then(function (d) {
      var leituras = (Array.isArray(d) ? d : []).filter(function (x) {
        return x && isFinite(x.Kp);
      });
      if (!leituras.length) throw new Error("vazio");
      var ultima = leituras[leituras.length - 1];
      var kp = ultima.Kp;
      var nivel = kp >= 7 ? "tempestade geomagnética forte"
        : kp >= 5 ? "tempestade geomagnética"
        : kp >= 4 ? "atividade elevada"
        : kp >= 2 ? "calmo a moderado" : "bem calmo";
      r.big.textContent = "Kp " + num(kp, 1) + " · " + nivel;
      r.detail.textContent = "Atividade geomagnética da Terra agora · NOAA";
      r.completo.innerHTML = lista(leituras.slice(-8).reverse().map(function (x) {
        var t = new Date(x.time_tag + "Z");
        return esc(t.toLocaleString("pt-BR",
          { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })) +
          ": <strong>Kp " + num(x.Kp, 1) + "</strong>";
      })) + '<div class="detail">Kp vai de 0 a 9. A partir de 5 há tempestade ' +
        "geomagnética: auroras descem para latitudes menores e rádios/GPS podem " +
        "sofrer interferência. Do Brasil, aurora é raríssima mesmo em tempestade forte. " +
        link("https://www.swpc.noaa.gov", "Fonte: NOAA SWPC") + "</div>";
    }).catch(function () {
      falha(r, "Não consegui ler o clima espacial da NOAA agora.",
        "https://www.swpc.noaa.gov", "NOAA SWPC");
    });
    return r;
  }

  function montar() {
    var g1 = sub("Céu calculado no aparelho");
    cardSol(g1);
    cardPlanetas(g1);
    cardEclipses(g1);
    cardMeteoros(g1);
    cardConjuncoes(g1);
    var g2 = sub("NASA e clima espacial");
    cardArquivoNasa(g2);
    cardMarte(g2);
    cardClimaEspacial(g2);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "O Sol hoje, em detalhe", aba: "espaco",
          sinonimos: ["sol", "nascer do sol", "pôr do sol", "crepúsculo"] },
        { titulo: "Planetas visíveis", aba: "espaco",
          sinonimos: ["planetas", "vênus", "marte", "júpiter", "saturno", "céu"] },
        { titulo: "Próximos eclipses", aba: "espaco",
          sinonimos: ["eclipse", "sol", "lua"] },
        { titulo: "Chuvas de meteoros", aba: "espaco",
          sinonimos: ["meteoros", "estrela cadente", "geminídeas", "perseidas"] },
        { titulo: "Conjunções próximas", aba: "espaco",
          sinonimos: ["conjunção", "planetas juntos", "lua e vênus"] },
        { titulo: "Arquivo de fotos da NASA", aba: "espaco",
          sinonimos: ["nasa", "fotos", "arquivo", "apollo", "hubble"] },
        { titulo: "Marte pelos rovers", aba: "espaco",
          sinonimos: ["marte", "rover", "perseverance", "curiosity"] },
        { titulo: "Clima espacial (índice Kp)", aba: "espaco",
          sinonimos: ["kp", "tempestade geomagnética", "aurora", "noaa", "sol"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Espaco = { iniciar: iniciar };
})();
