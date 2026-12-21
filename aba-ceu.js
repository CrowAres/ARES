/* ================================================================
   Ares — aba Céu e clima, expansão "50 ideias" (20–26):
     20 Mar e ondas        Open-Meteo Marine (direto, sem chave)
     21 Rios e cheia       Open-Meteo Flood/GloFAS (direto)
     22 Alertas INMET      campo do robô dados.alertas_inmet
     23 Queimadas          campo do robô dados.queimadas (INPE)
     24 Neste dia, o clima Open-Meteo arquivo ERA5 (direto)
     25 Calor e conforto   cálculo local sobre o clima atual
     26 Chance de arco-íris estimativa local (sol + chuva + nuvens)

   Contrato: window.AresAbaCeu = { iniciar(ctx) }, com ctx =
   { esc, urlSegura, brl, buscarJSON(url,ms), buscarRobo(),
     carregarBiblioteca(src), getPosicao(), pedirLocalizacao(),
     aoLocalizar(cb), secao }.
   Anexa subseções/cards em ctx.secao usando as classes existentes.
   Localização só via ctx, arredondada a 2 casas (~1 km) antes de
   sair nas URLs; nunca pede sem toque do usuário. Cada card falha
   sozinho, com aviso honesto e botão de tentar de novo.

   CSP nova necessária (connect-src):
     https://marine-api.open-meteo.com
     https://flood-api.open-meteo.com
     https://archive-api.open-meteo.com
   (https://api.open-meteo.com já está na CSP.)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaCeu) return;

  var ctx = null;
  var montado = false;
  var nos = [];                 // nós anexados (p/ mover de seção)
  var carregadoresLocal = [];   // fn(posicao) dos cards de localização
  var ultimaChavePos = "";
  var promessaRobo = null;
  var promessaClima = null;
  var chaveClima = "";

  /* ---------- utilidades ---------- */

  function esc(v) {
    if (ctx && typeof ctx.esc === "function") return ctx.esc(v);
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function urlOk(u) {
    try {
      var s = ctx && typeof ctx.urlSegura === "function"
        ? ctx.urlSegura(u) : u;
      return typeof s === "string" && /^https:\/\//.test(s) ? s : null;
    } catch (e) { return null; }
  }

  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function texto(v, max) {
    if (typeof v !== "string" && typeof v !== "number") return "";
    return String(v).trim().slice(0, max || 200);
  }

  function fmt(v, casas) {
    var n = num(v);
    if (n === null) return "—";
    return new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: casas, maximumFractionDigits: casas
    }).format(n);
  }

  function cardeal(graus) {
    var nomes = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
    var g = ((graus % 360) + 360) % 360;
    return nomes[Math.round(g / 45) % 8];
  }

  function buscarJSON(url) {
    return Promise.resolve()
      .then(function () { return ctx.buscarJSON(url, 12000); })
      .then(function (d) {
        if (!d || typeof d !== "object") throw new Error("resposta vazia");
        return d;
      });
  }

  function robo(forcar) {
    if (forcar) promessaRobo = null;
    if (!promessaRobo) {
      promessaRobo = Promise.resolve()
        .then(function () { return ctx.buscarRobo(); })
        .then(function (d) {
          if (!d || typeof d !== "object") { promessaRobo = null; return null; }
          return d;
        })
        .catch(function () { promessaRobo = null; return null; });
    }
    return promessaRobo;
  }

  function posicaoValida(p) {
    if (!p) return null;
    var lat = num(p.latitude), lon = num(p.longitude);
    if (lat === null || lon === null) return null;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    // Arredonda antes de qualquer uso externo (~1 km).
    return {
      latitude: Math.round(lat * 100) / 100,
      longitude: Math.round(lon * 100) / 100
    };
  }

  function posicaoAtual() {
    try { return posicaoValida(ctx.getPosicao()); }
    catch (e) { return null; }
  }

  function chavePos(p) { return p.latitude + "," + p.longitude; }

  function fmtDataHora(v) {
    var d = v instanceof Date ? v : new Date(v);
    if (isNaN(d.getTime())) return texto(v, 40);
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit", month: "2-digit",
      hour: "2-digit", minute: "2-digit"
    }).format(d);
  }

  function fmtData(v) {
    // "2026-12-21" puro é data de calendário: não deslocar por fuso.
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      var p = v.split("-");
      return p[2] + "/" + p[1] + "/" + p[0];
    }
    var d = v instanceof Date ? v : new Date(v);
    if (isNaN(d.getTime())) return texto(v, 40);
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit", month: "2-digit", year: "numeric"
    }).format(d);
  }

  /* Posição aproximada do Sol (fórmulas NOAA simplificadas,
     erro típico < 0,5°): altitude e azimute em graus. */
  function posicaoSol(data, lat, lon) {
    var rad = Math.PI / 180;
    var ano = data.getUTCFullYear();
    var diaAno = Math.floor(
      (Date.UTC(ano, data.getUTCMonth(), data.getUTCDate()) -
       Date.UTC(ano, 0, 0)) / 86400000);
    var horaUtc = data.getUTCHours() + data.getUTCMinutes() / 60 +
                  data.getUTCSeconds() / 3600;
    var gama = 2 * Math.PI / 365 * (diaAno - 1 + (horaUtc - 12) / 24);
    var eqTempo = 229.18 * (0.000075 + 0.001868 * Math.cos(gama) -
      0.032077 * Math.sin(gama) - 0.014615 * Math.cos(2 * gama) -
      0.040849 * Math.sin(2 * gama));               // minutos
    var decl = 0.006918 - 0.399912 * Math.cos(gama) +
      0.070257 * Math.sin(gama) - 0.006758 * Math.cos(2 * gama) +
      0.000907 * Math.sin(2 * gama) - 0.002697 * Math.cos(3 * gama) +
      0.00148 * Math.sin(3 * gama);                 // radianos
    var tempoSolar = horaUtc * 60 + eqTempo + 4 * lon;  // minutos (UTC)
    var angHora = tempoSolar / 4 - 180;             // graus
    angHora = ((angHora + 540) % 360) - 180;
    var latRad = lat * rad, haRad = angHora * rad;
    var cosZenite = Math.sin(latRad) * Math.sin(decl) +
      Math.cos(latRad) * Math.cos(decl) * Math.cos(haRad);
    cosZenite = Math.max(-1, Math.min(1, cosZenite));
    var altitude = 90 - Math.acos(cosZenite) / rad;
    var azimute = Math.atan2(Math.sin(haRad),
      Math.cos(haRad) * Math.sin(latRad) -
      Math.tan(decl) * Math.cos(latRad)) / rad + 180;
    return { altitude: altitude, azimute: ((azimute % 360) + 360) % 360 };
  }

  /* ---------- montagem (classes existentes) ---------- */

  function elemento(tag, classe, conteudo) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (conteudo != null) e.textContent = conteudo;
    return e;
  }

  function subsecao(titulo) {
    var h = elemento("h3", "sub", titulo);
    ctx.secao.appendChild(h);
    nos.push(h);
    var grade = elemento("div", "grid");
    ctx.secao.appendChild(grade);
    nos.push(grade);
    return grade;
  }

  function cartao(grade, rotulo, id, largo) {
    var secao = elemento("section", "card" + (largo ? " wide" : ""));
    secao.id = id;
    secao.appendChild(elemento("div", "label", rotulo));
    var corpo = elemento("div");
    corpo.id = id + "-corpo";
    corpo.appendChild(elemento("div", "detail", "carregando…"));
    secao.appendChild(corpo);
    grade.appendChild(secao);
    return corpo;
  }

  function credito(t) {
    return '<div class="detail" style="color:#8a8a8a;font-size:12px">' +
           esc(t) + "</div>";
  }

  function carregando(corpo, msg) {
    corpo.innerHTML = '<div class="detail">' +
      esc(msg || "carregando…") + "</div>";
  }

  function falha(corpo, msg, tentarDeNovo, creditoTexto) {
    corpo.innerHTML = '<div class="detail">' + esc(msg) + "</div>" +
      (creditoTexto ? credito(creditoTexto) : "");
    if (tentarDeNovo) {
      var b = elemento("button", "secundario", "tentar de novo");
      b.type = "button";
      b.addEventListener("click", tentarDeNovo);
      corpo.appendChild(b);
    }
  }

  /* Card que depende da localização: com posição salva carrega já;
     sem, mostra botão (só pede no toque) e aoLocalizar preenche. */
  function cardLocalizacao(corpo, carregar) {
    carregadoresLocal.push(carregar);
    var p = posicaoAtual();
    if (p) {
      ultimaChavePos = chavePos(p);
      carregar(p);
      return;
    }
    corpo.innerHTML = '<div class="detail">Este card usa a sua ' +
      "localização (arredondada a ~1 km). Nada é pedido sem o " +
      "seu toque.</div>";
    var b = elemento("button", "secundario", "usar minha localização");
    b.type = "button";
    b.addEventListener("click", function () {
      b.disabled = true;
      b.textContent = "aguardando localização…";
      setTimeout(function () {
        b.disabled = false;
        b.textContent = "usar minha localização";
      }, 20000);
      try {
        var r = ctx.pedirLocalizacao();
        if (r && typeof r.catch === "function") r.catch(function () {});
      } catch (e) { /* o botão volta sozinho pelo timer */ }
    });
    corpo.appendChild(b);
  }

  /* ---------- 20 · Mar e ondas ---------- */

  function carregarMar(corpo, p) {
    carregando(corpo, "consultando o mar…");
    var url = "https://marine-api.open-meteo.com/v1/marine" +
      "?latitude=" + p.latitude + "&longitude=" + p.longitude +
      "&current=wave_height,wave_direction,wave_period," +
      "sea_surface_temperature&timezone=auto";
    buscarJSON(url).then(function (d) {
      var c = d.current || {};
      var altura = num(c.wave_height);
      if (altura === null) {
        corpo.innerHTML = '<div class="detail">Sem dados de mar ' +
          "para este ponto — o modelo só cobre o oceano e a costa; " +
          "provavelmente você está longe do mar.</div>" +
          credito("Open-Meteo Marine · modelo de ondas.");
        return;
      }
      var veredito = altura < 0.5 ? "mar calmo" :
                     altura < 1.5 ? "mar moderado" :
                     altura < 2.5 ? "mar agitado" : "mar muito agitado";
      var partes = [];
      var dir = num(c.wave_direction);
      if (dir !== null) {
        partes.push("direção das ondas " + fmt(dir, 0) + "° (" +
                    cardeal(dir) + ")");
      }
      var periodo = num(c.wave_period);
      if (periodo !== null) {
        partes.push("período " + fmt(periodo, 1) + " s entre ondas");
      }
      var tempMar = num(c.sea_surface_temperature);
      if (tempMar !== null) {
        partes.push("água a " + fmt(tempMar, 1) + " °C");
      }
      corpo.innerHTML =
        '<div class="big">' + fmt(altura, 2) + " m</div>" +
        '<div class="detail"><strong>' + esc(veredito) + "</strong>" +
        (partes.length ? " · " + esc(partes.join(" · ")) : "") + "</div>" +
        '<div class="detail">Altura significativa das ondas no ' +
        "ponto de mar mais próximo da grade do modelo — não é " +
        "medição na praia.</div>" +
        credito("Open-Meteo Marine · previsão de ondas, sem chave.");
    }).catch(function () {
      falha(corpo, "Não consegui consultar o mar agora.",
        function () { carregarMar(corpo, posicaoAtual() || p); },
        "Open-Meteo Marine.");
    });
  }

  /* ---------- 21 · Rios e cheia ---------- */

  function carregarRios(corpo, p) {
    carregando(corpo, "consultando os rios…");
    var url = "https://flood-api.open-meteo.com/v1/flood" +
      "?latitude=" + p.latitude + "&longitude=" + p.longitude +
      "&daily=river_discharge,river_discharge_max,river_discharge_min" +
      "&past_days=2&forecast_days=8";
    buscarJSON(url).then(function (d) {
      var diario = d.daily || {};
      var tempos = Array.isArray(diario.time) ? diario.time : [];
      var vazao = Array.isArray(diario.river_discharge)
        ? diario.river_discharge : [];
      var hoje = new Date();
      var hojeIso = hoje.getFullYear() + "-" +
        ("0" + (hoje.getMonth() + 1)).slice(-2) + "-" +
        ("0" + hoje.getDate()).slice(-2);
      var i0 = tempos.indexOf(hojeIso);
      if (i0 < 0) i0 = 0;
      var dias = [];
      for (var i = i0; i < tempos.length && dias.length < 7; i++) {
        dias.push({ data: tempos[i], vazao: num(vazao[i]) });
      }
      var hojeVazao = dias.length ? dias[0].vazao : null;
      if (hojeVazao === null &&
          !dias.some(function (x) { return x.vazao !== null; })) {
        corpo.innerHTML = '<div class="detail">Sem dados de rio ' +
          "para este ponto no modelo de vazão.</div>" +
          credito("Open-Meteo Flood · modelo GloFAS (Copernicus).");
        return;
      }
      var ultimo = null;
      for (var j = dias.length - 1; j >= 0; j--) {
        if (dias[j].vazao !== null) { ultimo = dias[j]; break; }
      }
      var tendencia = "";
      if (hojeVazao !== null && ultimo && ultimo !== dias[0] &&
          hojeVazao > 0) {
        var variacao = (ultimo.vazao / hojeVazao - 1) * 100;
        tendencia = Math.abs(variacao) < 10
          ? "tendência estável nos próximos dias"
          : (variacao > 0 ? "tendência de subida" : "tendência de queda") +
            " (" + (variacao > 0 ? "+" : "") + fmt(variacao, 0) +
            "% até " + fmtData(ultimo.data).slice(0, 5) + ")";
      }
      var maxHoje = num((diario.river_discharge_max || [])[i0]);
      var minHoje = num((diario.river_discharge_min || [])[i0]);
      var faixa = (minHoje !== null && maxHoje !== null)
        ? "faixa do conjunto de modelos hoje: " + fmt(minHoje, 1) +
          "–" + fmt(maxHoje, 1) + " m³/s"
        : "";
      var itens = dias.map(function (x) {
        var partesData = String(x.data).split("-");
        var dt = new Date(+partesData[0], +partesData[1] - 1,
                          +partesData[2]);
        var nomeDia = new Intl.DateTimeFormat("pt-BR",
          { weekday: "short" }).format(dt);
        return "<li>" + esc(nomeDia) + " " +
          esc(fmtData(x.data).slice(0, 5)) + " — <strong>" +
          (x.vazao === null ? "sem dado" : fmt(x.vazao, 1) + " m³/s") +
          "</strong></li>";
      }).join("");
      corpo.innerHTML =
        '<div class="big">' +
          (hojeVazao === null ? "—" : fmt(hojeVazao, 1) + " m³/s") +
        "</div>" +
        '<div class="detail">Vazão modelada do trecho de rio da ' +
        "grade (~5 km) mais próximo de você" +
        (tendencia ? " · <strong>" + esc(tendencia) + "</strong>" : "") +
        (faixa ? "<br>" + esc(faixa) : "") + "</div>" +
        '<ul class="lista">' + itens + "</ul>" +
        '<div class="detail">É simulação hidrológica, não medição ' +
        "local nem alerta de cheia. Em risco, siga a Defesa Civil.</div>" +
        credito("Open-Meteo Flood · GloFAS (Copernicus), sem chave.");
    }).catch(function () {
      falha(corpo, "Não consegui consultar os rios agora.",
        function () { carregarRios(corpo, posicaoAtual() || p); },
        "Open-Meteo Flood · GloFAS (Copernicus).");
    });
  }

  /* ---------- 22 · Alertas INMET (robô) ---------- */

  function linkInmet() {
    var u = urlOk("https://alertas2.inmet.gov.br/");
    if (!u) return "";
    return '<div class="detail"><a href="' + esc(u) +
      '" target="_blank" rel="noopener noreferrer" ' +
      'style="color:#f2f2f2;text-decoration:underline">' +
      "alertas oficiais do INMET</a></div>";
  }

  function carregarInmet(corpo, forcar) {
    carregando(corpo, "consultando os alertas…");
    robo(forcar).then(function (dados) {
      var alertas = dados ? dados.alertas_inmet : null;
      if (!Array.isArray(alertas)) {
        corpo.innerHTML = '<div class="detail">Os alertas do INMET ' +
          "ainda não chegam pelo robô diário do Ares. Por enquanto, " +
          "veja direto na fonte oficial:</div>" + linkInmet() +
          credito("INMET · Instituto Nacional de Meteorologia.");
        return;
      }
      if (!alertas.length) {
        corpo.innerHTML = '<div class="big">nenhum</div>' +
          '<div class="detail">Nenhum alerta ativo no recorte que ' +
          "o robô trouxe. Confira sempre a fonte oficial:</div>" +
          linkInmet() +
          credito("INMET, via robô diário do Ares.");
        return;
      }
      var itens = alertas.slice(0, 8).map(function (a) {
        a = a || {};
        var severidade = texto(a.severidade, 60);
        var grave = /perigo|extremo|vermelho/i.test(severidade);
        var regioes = Array.isArray(a.regioes)
          ? a.regioes.map(function (r) { return texto(r, 80); })
              .filter(Boolean).join(", ")
          : texto(a.regioes, 300);
        var periodo = "";
        if (a.inicio || a.fim) {
          periodo = (a.inicio ? "de " + fmtDataHora(a.inicio) : "") +
            (a.fim ? " até " + fmtDataHora(a.fim) : "");
        }
        return "<li><strong>" + esc(texto(a.titulo, 160) || "Alerta") +
          "</strong>" +
          (severidade
            ? ' · <span style="color:' + (grave ? "#ff5a68" : "#f2f2f2") +
              '">' + esc(severidade) + "</span>"
            : "") +
          (periodo ? '<br><span class="fonte">' + esc(periodo) +
                     "</span>" : "") +
          (regioes ? '<br><span class="fonte">' + esc(regioes) +
                     "</span>" : "") +
          "</li>";
      }).join("");
      corpo.innerHTML =
        '<div class="big">' + fmt(alertas.length, 0) +
          (alertas.length === 1 ? " alerta" : " alertas") + "</div>" +
        '<ul class="lista">' + itens + "</ul>" +
        (alertas.length > 8
          ? '<div class="detail">e mais ' + fmt(alertas.length - 8, 0) +
            " no site oficial.</div>"
          : "") +
        linkInmet() +
        credito("INMET, via robô diário do Ares · pode estar " +
                "desatualizado entre uma rodada e outra.");
    });
  }

  /* ---------- 23 · Queimadas (robô) ---------- */

  function carregarQueimadas(corpo, forcar) {
    carregando(corpo, "consultando os focos…");
    robo(forcar).then(function (dados) {
      var q = dados ? dados.queimadas : null;
      if (!q || typeof q !== "object" || num(q.focos) === null) {
        corpo.innerHTML = '<div class="detail">Os focos de queimada ' +
          "ainda não chegam pelo robô diário do Ares.</div>" +
          credito("INPE · Programa Queimadas.");
        return;
      }
      var total = num(q.focos);
      var estados = (Array.isArray(q.por_estado) ? q.por_estado : [])
        .map(function (e) {
          return { uf: texto(e && e.uf, 4).toUpperCase(),
                   focos: num(e && e.focos) };
        })
        .filter(function (e) { return e.uf && e.focos !== null; })
        .sort(function (a, b) { return b.focos - a.focos; })
        .slice(0, 5);
      var itens = estados.map(function (e) {
        var pct = total > 0 ? " (" + fmt(e.focos / total * 100, 0) +
                               "% do total)" : "";
        return "<li><strong>" + esc(e.uf) + "</strong> — " +
          fmt(e.focos, 0) + " focos" + esc(pct) + "</li>";
      }).join("");
      corpo.innerHTML =
        '<div class="big">' + fmt(total, 0) + " focos</div>" +
        '<div class="detail">Focos de calor detectados por satélite' +
        (q.data ? " em " + esc(fmtData(q.data)) : "") +
        " — foco de calor não é, sozinho, incêndio confirmado.</div>" +
        (itens ? '<ul class="lista">' + itens + "</ul>" : "") +
        credito("INPE · Programa Queimadas, via robô diário do Ares.");
    });
  }

  /* ---------- 24 · Neste dia, o clima (ERA5) ---------- */

  function dataAnosAtras(anos) {
    var hoje = new Date();
    var d = new Date(hoje.getFullYear() - anos, hoje.getMonth(),
                     hoje.getDate());
    // 29 de fevereiro em ano sem bissexto vira 1º de março: volta p/ 28.
    if (d.getMonth() !== hoje.getMonth()) {
      d = new Date(hoje.getFullYear() - anos, hoje.getMonth(), 28);
    }
    return d;
  }

  function isoLocal(d) {
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) +
           "-" + ("0" + d.getDate()).slice(-2);
  }

  function carregarNesteDia(corpo, p) {
    carregando(corpo, "folheando o arquivo do clima…");
    var pedidos = [1, 5, 10].map(function (anos) {
      var data = dataAnosAtras(anos);
      var iso = isoLocal(data);
      var url = "https://archive-api.open-meteo.com/v1/archive" +
        "?latitude=" + p.latitude + "&longitude=" + p.longitude +
        "&start_date=" + iso + "&end_date=" + iso +
        "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum" +
        "&timezone=auto";
      return buscarJSON(url)
        .then(function (d) { return { anos: anos, data: data, d: d }; })
        .catch(function () { return { anos: anos, data: data, d: null }; });
    });
    Promise.all(pedidos).then(function (resultados) {
      var linhas = resultados.map(function (r) {
        var diario = r.d && r.d.daily ? r.d.daily : {};
        var max = num((diario.temperature_2m_max || [])[0]);
        var min = num((diario.temperature_2m_min || [])[0]);
        var chuva = num((diario.precipitation_sum || [])[0]);
        var rotulo = "há " + r.anos + (r.anos === 1 ? " ano" : " anos") +
                     " (" + fmtData(r.data) + ")";
        if (max === null && min === null && chuva === null) {
          return "<li>" + esc(rotulo) +
                 ' — <span class="fonte">sem dado no arquivo</span></li>';
        }
        var partes = [];
        if (max !== null) partes.push("máx " + fmt(max, 1) + " °C");
        if (min !== null) partes.push("mín " + fmt(min, 1) + " °C");
        if (chuva !== null) {
          partes.push(chuva > 0 ? "chuva " + fmt(chuva, 1) + " mm"
                                : "sem chuva");
        }
        return "<li>" + esc(rotulo) + " — <strong>" +
               esc(partes.join(" · ")) + "</strong></li>";
      });
      var algum = resultados.some(function (r) { return r.d; });
      if (!algum) {
        falha(corpo, "Não consegui abrir o arquivo do clima agora.",
          function () { carregarNesteDia(corpo, posicaoAtual() || p); },
          "Open-Meteo · arquivo ERA5.");
        return;
      }
      corpo.innerHTML =
        '<ul class="lista">' + linhas.join("") + "</ul>" +
        '<div class="detail">Mesmo dia do calendário, na sua ' +
        "posição, segundo a reanálise ERA5 (grade de ~25 km): é " +
        "reconstrução do clima passado, não termômetro da esquina.</div>" +
        credito("Open-Meteo · arquivo ERA5 (Copernicus), sem chave.");
    });
  }

  /* ---------- clima atual compartilhado (25 e 26) ---------- */

  function climaAtual(p, forcar) {
    var chave = chavePos(p);
    if (forcar || chave !== chaveClima) {
      chaveClima = chave;
      var url = "https://api.open-meteo.com/v1/forecast" +
        "?latitude=" + p.latitude + "&longitude=" + p.longitude +
        "&current=temperature_2m,relative_humidity_2m," +
        "apparent_temperature,wind_speed_10m,weather_code," +
        "precipitation,cloud_cover,is_day" +
        "&hourly=precipitation,weather_code,cloud_cover" +
        "&past_days=1&forecast_days=2&timezone=auto";
      promessaClima = buscarJSON(url);
      promessaClima.catch(function () {
        if (chaveClima === chave) { promessaClima = null; chaveClima = ""; }
      });
    }
    return promessaClima;
  }

  /* ---------- 25 · Índice de calor e conforto ---------- */

  function pontoOrvalho(tempC, umidade) {
    if (tempC === null || umidade === null || umidade <= 0) return null;
    var a = 17.27, b = 237.7;               // Magnus, sobre água
    var alfa = Math.log(Math.min(umidade, 100) / 100) +
               a * tempC / (b + tempC);
    return b * alfa / (a - alfa);
  }

  function indiceCalor(tempC, umidade) {
    // Rothfusz (NOAA), válido p/ calor com umidade; fora disso, null.
    if (tempC === null || umidade === null) return null;
    if (tempC < 26.7 || umidade < 40) return null;
    var t = tempC * 9 / 5 + 32, r = umidade;
    var hi = -42.379 + 2.04901523 * t + 10.14333127 * r -
      0.22475541 * t * r - 0.00683783 * t * t - 0.05481717 * r * r +
      0.00122874 * t * t * r + 0.00085282 * t * r * r -
      0.00000199 * t * t * r * r;
    return (hi - 32) * 5 / 9;
  }

  function carregarConforto(corpo, p, forcar) {
    carregando(corpo, "medindo o conforto…");
    climaAtual(p, forcar).then(function (d) {
      var c = d.current || {};
      var temp = num(c.temperature_2m);
      var umidade = num(c.relative_humidity_2m);
      var aparente = num(c.apparent_temperature);
      var vento = num(c.wind_speed_10m);
      if (temp === null) throw new Error("sem clima atual");
      var calor = indiceCalor(temp, umidade);
      var sensacao = aparente !== null ? aparente
                   : (calor !== null ? calor : temp);
      var orvalho = pontoOrvalho(temp, umidade);
      var veredito;
      if (sensacao < 10) {
        veredito = "dá pra correr, de agasalho — esquente bem antes";
      } else if (sensacao < 24) {
        veredito = "dá pra correr bem";
      } else if (sensacao < 28) {
        veredito = "dá pra correr, hidrate-se";
      } else if (sensacao < 32) {
        veredito = "pesado: reduza o ritmo e procure sombra";
      } else if (sensacao < 36) {
        veredito = "evite esforço forte; se for, curto e devagar";
      } else {
        veredito = "não corra agora — risco de passar mal com o calor";
      }
      var partes = ["temperatura " + fmt(temp, 1) + " °C"];
      if (umidade !== null) partes.push("umidade " + fmt(umidade, 0) + "%");
      if (vento !== null) partes.push("vento " + fmt(vento, 0) + " km/h");
      corpo.innerHTML =
        '<div class="big">' + fmt(sensacao, 1) + " °C</div>" +
        '<div class="detail">sensação térmica · ' +
          esc(partes.join(" · ")) + "</div>" +
        (calor !== null
          ? '<div class="detail">índice de calor (temperatura + ' +
            "umidade): " + fmt(calor, 1) + " °C</div>"
          : "") +
        (orvalho !== null
          ? '<div class="detail">ponto de orvalho ' + fmt(orvalho, 1) +
            " °C" + (orvalho >= 20 ? " — ar abafado, o suor evapora mal"
                    : orvalho >= 16 ? " — um pouco abafado" : "") +
            "</div>"
          : "") +
        '<div class="detail"><strong>Dá pra correr?</strong> ' +
          esc(veredito) + ".</div>" +
        '<div class="detail">Estimativa por faixas simples a partir ' +
        "do modelo — não é orientação médica; ouça o seu corpo.</div>" +
        credito("Open-Meteo · clima atual; contas feitas no aparelho.");
    }).catch(function () {
      falha(corpo, "Não consegui buscar o clima atual agora.",
        function () { carregarConforto(corpo, posicaoAtual() || p, true); },
        "Open-Meteo.");
    });
  }

  /* ---------- 26 · Chance de arco-íris ---------- */

  function codigoChuva(codigo) {
    return [51, 53, 55, 56, 57, 61, 63, 65, 66, 67,
            80, 81, 82, 95, 96, 99].indexOf(codigo) >= 0;
  }

  function carregarArcoIris(corpo, p, forcar) {
    carregando(corpo, "olhando o céu…");
    climaAtual(p, forcar).then(function (d) {
      var c = d.current || {};
      var horario = d.hourly || {};
      var tempos = Array.isArray(horario.time) ? horario.time : [];
      var agoraIso = texto(c.time, 30);
      var idx = -1;
      for (var i = 0; i < tempos.length; i++) {
        if (tempos[i] <= agoraIso) idx = i;
      }
      function hora(campo, desloc) {
        var arr = horario[campo];
        if (!Array.isArray(arr) || idx < 0) return null;
        return num(arr[idx + desloc]);
      }
      var chuvaUltimaHora = hora("precipitation", 0);
      var chuvaProximaHora = hora("precipitation", 1);
      var chuvaAgora = num(c.precipitation);
      var nuvens = num(c.cloud_cover);
      if (nuvens === null) nuvens = hora("cloud_cover", 0);
      var choveu = codigoChuva(num(c.weather_code)) ||
                   codigoChuva(hora("weather_code", 0)) ||
                   codigoChuva(hora("weather_code", 1));
      var chuva = Math.max(chuvaUltimaHora || 0, chuvaProximaHora || 0,
                           chuvaAgora || 0);

      var sol = posicaoSol(new Date(), p.latitude, p.longitude);
      var pct, explicacao;
      if (sol.altitude <= 0) {
        pct = 0;
        explicacao = "o Sol está abaixo do horizonte (" +
          fmt(sol.altitude, 0) + "°) — sem sol, sem arco-íris";
      } else if (sol.altitude > 42) {
        pct = 2;
        explicacao = "o Sol está alto demais (" +
          fmt(sol.altitude, 0) + "°; arco-íris pede Sol abaixo " +
          "de ~42°, de manhã cedo ou no fim da tarde)";
      } else {
        var fatorSol = sol.altitude < 5 ? 0.55
          : sol.altitude <= 25 ? 1
          : 1 - (sol.altitude - 25) / 17 * 0.6;
        var fatorChuva = chuva >= 1 ? 1
          : chuva >= 0.3 ? 0.8
          : chuva > 0 ? 0.55
          : choveu ? 0.45 : 0.08;
        var fatorNuvem = nuvens === null ? 0.7
          : nuvens >= 95 ? 0.25
          : nuvens >= 80 ? 0.55
          : nuvens <= 10 ? (chuva > 0 ? 0.8 : 0.35)
          : 1;
        pct = Math.round(85 * fatorSol * fatorChuva * fatorNuvem);
        var condicoes = ["Sol a " + fmt(sol.altitude, 0) + "° de altura"];
        condicoes.push(chuva > 0
          ? "chuva de " + fmt(chuva, 1) + " mm na última/próxima hora"
          : choveu ? "chuva indicada no modelo, sem volume"
                   : "sem chuva recente nem prevista");
        if (nuvens !== null) {
          condicoes.push("nuvens cobrindo " + fmt(nuvens, 0) + "% do céu");
        }
        explicacao = condicoes.join(" · ");
      }
      var olharPara = cardeal(sol.azimute + 180);
      corpo.innerHTML =
        '<div class="big">' + fmt(pct, 0) + "%</div>" +
        '<div class="detail"><strong>chance estimada agora</strong> · ' +
          esc(explicacao) + ".</div>" +
        '<div class="detail">Arco-íris aparece com o Sol baixo ' +
        "atrás de você e chuva à frente: olhe para " +
        esc(olharPara) + " (lado oposto ao Sol). Estimativa " +
        "grosseira — o modelo não sabe se a chuva está justamente " +
        "na direção certa.</div>" +
        credito("Open-Meteo · chuva e nuvens; altura do Sol " +
                "calculada no aparelho.");
    }).catch(function () {
      falha(corpo, "Não consegui olhar o céu agora.",
        function () { carregarArcoIris(corpo, posicaoAtual() || p, true); },
        "Open-Meteo.");
    });
  }

  /* ---------- iniciar ---------- */

  function montar() {
    var gradeMar = subsecao("Mar, rios e alertas");
    var corpoMar = cartao(gradeMar, "Mar e ondas", "ex-mar", false);
    var corpoRios = cartao(gradeMar, "Rios e cheia", "ex-rios", false);
    var corpoInmet = cartao(gradeMar, "Alertas INMET", "ex-inmet", true);
    var corpoQueimadas = cartao(gradeMar, "Queimadas no Brasil",
                                 "ex-queimadas", false);

    var gradeConforto = subsecao("Conforto e memória do clima");
    var corpoNesteDia = cartao(gradeConforto, "Neste dia, o clima",
                                "ex-neste-dia", true);
    var corpoConforto = cartao(gradeConforto, "Calor e conforto",
                                "ex-conforto", false);
    var corpoArcoIris = cartao(gradeConforto, "Chance de arco-íris",
                                "ex-arco-iris", false);

    cardLocalizacao(corpoMar, function (p) { carregarMar(corpoMar, p); });
    cardLocalizacao(corpoRios, function (p) { carregarRios(corpoRios, p); });
    cardLocalizacao(corpoNesteDia, function (p) {
      carregarNesteDia(corpoNesteDia, p);
    });
    cardLocalizacao(corpoConforto, function (p) {
      carregarConforto(corpoConforto, p, false);
    });
    cardLocalizacao(corpoArcoIris, function (p) {
      carregarArcoIris(corpoArcoIris, p, false);
    });

    carregarInmet(corpoInmet, false);
    carregarQueimadas(corpoQueimadas, false);

    if (typeof ctx.aoLocalizar === "function") {
      ctx.aoLocalizar(function (pos) {
        var p = posicaoValida(pos) || posicaoAtual();
        if (!p) return;
        var chave = chavePos(p);
        if (chave === ultimaChavePos) return;
        ultimaChavePos = chave;
        carregadoresLocal.forEach(function (fn) {
          try { fn(p); } catch (e) { /* um card não derruba os outros */ }
        });
      });
    }
  }

  function iniciar(novoCtx) {
    if (!novoCtx || !novoCtx.secao) return false;
    ctx = novoCtx;
    if (montado) {
      if (nos.length && nos[0].parentNode !== ctx.secao) {
        nos.forEach(function (n) { ctx.secao.appendChild(n); });
      }
      return true;
    }
    montado = true;
    montar();
    return true;
  }

  window.AresAbaCeu = {
    iniciar: iniciar,
    // Exposto só p/ teste das contas locais.
    _interno: {
      posicaoSol: posicaoSol,
      pontoOrvalho: pontoOrvalho,
      indiceCalor: indiceCalor
    }
  };
})();
