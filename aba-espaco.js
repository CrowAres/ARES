/* ================================================================
   Ares — aba Espaço, expansão "50 ideias" (27, 28, 30, 31, 32;
   a 29, EPIC, já existe e não é duplicada aqui):
     27 Satélites passando  TLE do robô (dados.satelites) +
                            propagação própria no cliente
     28 Aurora agora        NOAA SWPC, índice Kp (direto)
     30 Exoplaneta do dia   campo do robô dados.exoplaneta
     31 Cometas da vez      campo do robô dados.cometas
     32 Notícias do espaço  Spaceflight News API (direto)

   Contrato: window.AresAbaEspaco = { iniciar(ctx) }, com ctx =
   { esc, urlSegura, brl, buscarJSON(url,ms), buscarRobo(),
     carregarBiblioteca(src), getPosicao(), pedirLocalizacao(),
     aoLocalizar(cb), secao }.
   Anexa subseções/cards em ctx.secao usando as classes existentes.
   Localização só via ctx, arredondada a 2 casas (~1 km); nunca
   pede sem toque do usuário. Cada card falha sozinho.

   Propagação orbital (27): Kepler a partir dos elementos médios
   do TLE + taxas seculares J2 do nó e do perigeu. A anomalia
   média avança com o movimento médio do próprio TLE (que já é
   o de Kozai — somar a correção J2 de novo desloca ~1°/dia;
   conferido contra a posição real da ISS) mais o termo
   quadrático da derivada do movimento médio (arrasto).
   NÃO é SGP4 completo: sem perturbações periódicas nem B*.
   Com TLE fresco, o horário do passo erra de segundos a poucos
   minutos e a posição, de quilômetros a dezenas de km; com TLE
   velho, piora rápido. É estimativa honesta para "vale a pena
   olhar para cima?", não efeméride.

   CSP nova necessária (connect-src):
     https://api.spaceflightnewsapi.net
   (https://services.swpc.noaa.gov já está na CSP. O mapa de
   probabilidade OVATION da NOAA tem ~920 KB; de propósito só o
   Kp, leve, é baixado.)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaEspaco) return;

  var ctx = null;
  var montado = false;
  var nos = [];
  var carregadoresLocal = [];
  var ultimaChavePos = "";
  var promessaRobo = null;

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

  function fmtHora(ms) {
    return new Intl.DateTimeFormat("pt-BR", {
      hour: "2-digit", minute: "2-digit"
    }).format(new Date(ms));
  }

  function fmtQuando(ms) {
    var d = new Date(ms);
    var hoje = new Date();
    var mesmoDia = d.getFullYear() === hoje.getFullYear() &&
                   d.getMonth() === hoje.getMonth() &&
                   d.getDate() === hoje.getDate();
    var amanha = new Date(hoje.getFullYear(), hoje.getMonth(),
                          hoje.getDate() + 1);
    var ehAmanha = d.getFullYear() === amanha.getFullYear() &&
                   d.getMonth() === amanha.getMonth() &&
                   d.getDate() === amanha.getDate();
    if (mesmoDia) return "hoje às " + fmtHora(ms);
    if (ehAmanha) return "amanhã às " + fmtHora(ms);
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit", month: "2-digit",
      hour: "2-digit", minute: "2-digit"
    }).format(d);
  }

  function fmtData(v) {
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

  function cardLocalizacao(corpo, carregar) {
    carregadoresLocal.push(carregar);
    var p = posicaoAtual();
    if (p) {
      ultimaChavePos = chavePos(p);
      carregar(p);
      return;
    }
    corpo.innerHTML = '<div class="detail">Este card usa a sua ' +
      "localização (arredondada a ~1 km) para calcular os passos " +
      "sobre você. Nada é pedido sem o seu toque.</div>";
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

  /* ================================================================
     27 · Satélites passando — propagação Kepler + J2 secular
     ================================================================ */

  var MU = 398600.4418;        // km³/s²
  var RE = 6378.137;           // km
  var J2 = 1.08262668e-3;
  var GRAU = Math.PI / 180;

  function analisarTLE(item) {
    if (!item || typeof item !== "object") return null;
    var l1 = texto(item.linha1, 80);
    var l2 = texto(item.linha2, 80);
    if (l1.length < 32 || l2.length < 63) return null;
    var ano2 = parseInt(l1.substring(18, 20), 10);
    var diaEpoca = parseFloat(l1.substring(20, 32));
    var inclinacao = parseFloat(l2.substring(8, 16));
    var raan = parseFloat(l2.substring(17, 25));
    var excentricidade = parseFloat("0." + l2.substring(26, 33).trim());
    var argPerigeu = parseFloat(l2.substring(34, 42));
    var anomaliaMedia = parseFloat(l2.substring(43, 51));
    var movimentoMedio = parseFloat(l2.substring(52, 63)); // voltas/dia
    var valores = [ano2, diaEpoca, inclinacao, raan, excentricidade,
                   argPerigeu, anomaliaMedia, movimentoMedio];
    if (valores.some(function (v) { return !isFinite(v); })) return null;
    if (inclinacao < 0 || inclinacao > 180) return null;
    if (excentricidade < 0 || excentricidade >= 0.9) return null;
    if (movimentoMedio < 0.2 || movimentoMedio > 30) return null;
    var ano = ano2 < 57 ? 2000 + ano2 : 1900 + ano2;
    var epocaMs = Date.UTC(ano, 0, 1) + (diaEpoca - 1) * 86400000;
    var n = movimentoMedio * 2 * Math.PI / 86400;         // rad/s
    var a = Math.cbrt(MU / (n * n));                      // km
    if (!(a > RE)) return null;
    // Linha 1, colunas 34–43: metade da derivada do movimento
    // médio (voltas/dia²) — efeito secular do arrasto.
    var derivada = parseFloat(l1.substring(33, 43));
    if (!isFinite(derivada) || Math.abs(derivada) > 0.01) derivada = 0;
    return {
      nome: texto(item.nome, 60) || "Satélite",
      epocaMs: epocaMs,
      inclinacao: inclinacao * GRAU,
      raan: raan * GRAU,
      excentricidade: excentricidade,
      argPerigeu: argPerigeu * GRAU,
      anomaliaMedia: anomaliaMedia * GRAU,
      derivadaMovimento: derivada,
      n: n,
      a: a
    };
  }

  /* Posição ECI (km) no instante ms: Kepler + taxas seculares J2. */
  function propagarECI(sat, ms) {
    var dt = (ms - sat.epocaMs) / 1000;
    var e = sat.excentricidade;
    var cosI = Math.cos(sat.inclinacao);
    var p = sat.a * (1 - e * e);
    var fator = 1.5 * J2 * Math.pow(RE / p, 2) * sat.n;
    var raan = sat.raan - fator * cosI * dt;
    var argPerigeu = sat.argPerigeu +
      0.5 * fator * (5 * cosI * cosI - 1) * dt;
    // O movimento médio do TLE já é o de Kozai (inclui a correção
    // J2 da anomalia média); somá-la de novo desloca ~1°/dia.
    // Entra só o termo quadrático do arrasto: derivada × dias²
    // voltas extras.
    var dias = dt / 86400;
    var anomaliaMedia = sat.anomaliaMedia + sat.n * dt +
      2 * Math.PI * sat.derivadaMovimento * dias * dias;
    // Equação de Kepler por Newton.
    var M = Math.atan2(Math.sin(anomaliaMedia), Math.cos(anomaliaMedia));
    var E = M + e * Math.sin(M);
    for (var i = 0; i < 8; i++) {
      E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    }
    var nu = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E),
                        Math.cos(E) - e);
    var r = sat.a * (1 - e * Math.cos(E));
    var u = argPerigeu + nu;
    var xp = r * Math.cos(u), yp = r * Math.sin(u);
    var cosO = Math.cos(raan), sinO = Math.sin(raan);
    var sinI = Math.sin(sat.inclinacao);
    return {
      x: cosO * xp - sinO * cosI * yp,
      y: sinO * xp + cosO * cosI * yp,
      z: sinI * yp,
      r: r
    };
  }

  function gmstRad(ms) {
    var jd = ms / 86400000 + 2440587.5;
    var t = (jd - 2451545.0) / 36525;
    var graus = 280.46061837 + 360.98564736629 * (jd - 2451545.0) +
      0.000387933 * t * t - t * t * t / 38710000;
    return ((graus % 360) + 360) % 360 * GRAU;
  }

  /* Direção do Sol em ECI (aproximação de ~0,01°). */
  function direcaoSolECI(ms) {
    var n = ms / 86400000 + 2440587.5 - 2451545.0;
    var L = (280.46 + 0.9856474 * n) * GRAU;
    var g = (357.528 + 0.9856003 * n) * GRAU;
    var lambda = L + (1.915 * Math.sin(g) +
                      0.02 * Math.sin(2 * g)) * GRAU;
    var epsilon = (23.439 - 0.0000004 * n) * GRAU;
    return {
      x: Math.cos(lambda),
      y: Math.cos(epsilon) * Math.sin(lambda),
      z: Math.sin(epsilon) * Math.sin(lambda)
    };
  }

  function observador(p) {
    var lat = p.latitude * GRAU, lon = p.longitude * GRAU;
    return {
      pos: {
        x: RE * Math.cos(lat) * Math.cos(lon),
        y: RE * Math.cos(lat) * Math.sin(lon),
        z: RE * Math.sin(lat)
      },
      cima: {
        x: Math.cos(lat) * Math.cos(lon),
        y: Math.cos(lat) * Math.sin(lon),
        z: Math.sin(lat)
      },
      leste: { x: -Math.sin(lon), y: Math.cos(lon), z: 0 },
      norte: {
        x: -Math.sin(lat) * Math.cos(lon),
        y: -Math.sin(lat) * Math.sin(lon),
        z: Math.cos(lat)
      }
    };
  }

  function girarParaECEF(v, gmst) {
    var c = Math.cos(gmst), s = Math.sin(gmst);
    return { x: c * v.x + s * v.y, y: -s * v.x + c * v.y, z: v.z };
  }

  function produto(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }

  /* Elevação/azimute do satélite, altitude do Sol e sombra da Terra. */
  function avaliar(sat, ms, obs) {
    var eci = propagarECI(sat, ms);
    var gmst = gmstRad(ms);
    var ecef = girarParaECEF(eci, gmst);
    var rho = {
      x: ecef.x - obs.pos.x,
      y: ecef.y - obs.pos.y,
      z: ecef.z - obs.pos.z
    };
    var distancia = Math.sqrt(produto(rho, rho));
    var elevacao = Math.asin(
      Math.max(-1, Math.min(1, produto(rho, obs.cima) / distancia))) / GRAU;
    var azimute = Math.atan2(produto(rho, obs.leste),
                             produto(rho, obs.norte)) / GRAU;
    var sol = direcaoSolECI(ms);
    var solEcef = girarParaECEF(sol, gmst);
    var solAltitude = Math.asin(
      Math.max(-1, Math.min(1, produto(solEcef, obs.cima)))) / GRAU;
    // Sombra cilíndrica da Terra (aproximação usual).
    var aoLongoSol = produto(eci, sol);
    var eclipsado = aoLongoSol < 0 &&
      (eci.r * eci.r - aoLongoSol * aoLongoSol) < RE * RE;
    return {
      elevacao: elevacao,
      azimute: ((azimute % 360) + 360) % 360,
      distancia: distancia,
      solAltitude: solAltitude,
      eclipsado: eclipsado
    };
  }

  /* Passos com elevação máxima > 20° nas próximas 24 h. */
  function proximosPassos(satelites, p) {
    var obs = observador(p);
    var agora = Date.now();
    var fim = agora + 24 * 3600 * 1000;
    var passoMs = 60000;
    var passos = [];
    satelites.forEach(function (sat) {
      var atual = null;
      function fechar() {
        if (!atual) return;
        // Refina o pico por busca ternária em ±90 s.
        var a = atual.tMax - 90000, b = atual.tMax + 90000;
        for (var i = 0; i < 24; i++) {
          var m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
          if (avaliar(sat, m1, obs).elevacao <
              avaliar(sat, m2, obs).elevacao) a = m1; else b = m2;
        }
        var tPico = Math.round((a + b) / 2);
        var pico = avaliar(sat, tPico, obs);
        if (pico.elevacao > 20) {
          passos.push({
            nome: sat.nome,
            tPico: tPico,
            elevacao: pico.elevacao,
            azimute: pico.azimute,
            solAltitude: pico.solAltitude,
            eclipsado: pico.eclipsado,
            duracaoMin: Math.max(1, Math.round(
              (atual.fim - atual.inicio) / 60000)),
            visivel: pico.solAltitude < -6 && !pico.eclipsado
          });
        }
        atual = null;
      }
      for (var t = agora; t <= fim; t += passoMs) {
        var av = avaliar(sat, t, obs);
        if (av.elevacao > 20) {
          if (!atual) {
            atual = { inicio: t, fim: t, tMax: t, elevMax: av.elevacao };
          } else {
            atual.fim = t;
            if (av.elevacao > atual.elevMax) {
              atual.elevMax = av.elevacao;
              atual.tMax = t;
            }
          }
        } else {
          fechar();
        }
      }
      fechar();
    });
    passos.sort(function (a, b) { return a.tPico - b.tPico; });
    return passos;
  }

  function linhaPasso(passo, comMotivo) {
    var motivo = "";
    if (comMotivo && !passo.visivel) {
      motivo = passo.solAltitude >= -6
        ? " — ainda claro (Sol a " + fmt(passo.solAltitude, 0) + "°)"
        : " — satélite na sombra da Terra";
    }
    var duracao = passo.duracaoMin > 120
      ? "acima de 20° por mais de 2 h"
      : "acima de 20° por ~" + fmt(passo.duracaoMin, 0) + " min";
    return "<li><strong>" + esc(passo.nome) + "</strong> · " +
      esc(fmtQuando(passo.tPico)) + " · elevação máxima " +
      fmt(passo.elevacao, 0) + "° para " + esc(cardeal(passo.azimute)) +
      '<br><span class="fonte">' + esc(duracao + motivo) + "</span></li>";
  }

  function carregarSatelites(corpo, p, forcar) {
    carregando(corpo, "calculando os passos…");
    robo(forcar).then(function (dados) {
      var bloco = dados ? dados.satelites : null;
      var lista = bloco && Array.isArray(bloco.tle) ? bloco.tle : null;
      if (!lista || !lista.length) {
        corpo.innerHTML = '<div class="detail">Os satélites ainda ' +
          "não chegam pelo robô diário do Ares (faltam os TLE).</div>" +
          credito("CelesTrak · elementos orbitais TLE.");
        return;
      }
      var satelites = lista.slice(0, 12)
        .map(analisarTLE)
        .filter(Boolean);
      if (!satelites.length) {
        corpo.innerHTML = '<div class="detail">Os TLE que o robô ' +
          "trouxe não puderam ser lidos.</div>" +
          credito("CelesTrak · elementos orbitais TLE.");
        return;
      }
      var idadeMaxDias = Math.max.apply(null, satelites.map(
        function (s) { return (Date.now() - s.epocaMs) / 86400000; }));
      var passos = proximosPassos(satelites, p);
      var visiveis = passos.filter(function (x) { return x.visivel; });
      var html = "";
      if (visiveis.length) {
        html += '<div class="detail">Passos <strong>visíveis a olho ' +
          "nu</strong> nas próximas 24 h (elevação acima de 20°, céu " +
          "escuro e satélite iluminado pelo Sol):</div>" +
          '<ul class="lista">' +
          visiveis.slice(0, 6).map(function (x) {
            return linhaPasso(x, false);
          }).join("") + "</ul>";
      } else if (passos.length) {
        html += '<div class="detail">Nenhum passo visível a olho nu ' +
          "nas próximas 24 h. Os próximos passos altos, mas não " +
          "visíveis:</div>" +
          '<ul class="lista">' +
          passos.slice(0, 3).map(function (x) {
            return linhaPasso(x, true);
          }).join("") + "</ul>";
      } else {
        html += '<div class="detail">Nenhum dos satélites ' +
          "acompanhados passa acima de 20° de elevação sobre você " +
          "nas próximas 24 h.</div>";
      }
      if (idadeMaxDias > 7) {
        html += '<div class="detail">Atenção: o TLE mais velho tem ' +
          fmt(idadeMaxDias, 0) + " dias — os horários podem errar " +
          "por vários minutos.</div>";
      }
      if (lista.length > 12) {
        html += '<div class="detail">Calculando só os 12 primeiros ' +
          "satélites da lista do robô.</div>";
      }
      html += '<div class="detail">Horários estimados por propagação ' +
        "kepleriana com correção J2 no aparelho (não é SGP4 " +
        "completo): com TLE fresco, erro de segundos a poucos " +
        "minutos. Chegue uns minutos antes e olhe na direção " +
        "indicada.</div>" +
        credito("CelesTrak · TLE via robô diário do Ares" +
          (bloco.atualizado
            ? " · atualizado em " + fmtData(bloco.atualizado) : "") +
          ".");
      corpo.innerHTML = html;
    }).catch(function () {
      falha(corpo, "Não consegui calcular os passos agora.",
        function () {
          carregarSatelites(corpo, posicaoAtual() || p, true);
        },
        "CelesTrak · elementos orbitais TLE.");
    });
  }

  /* ---------- 28 · Aurora agora (NOAA SWPC) ---------- */

  function carregarAurora(corpo) {
    carregando(corpo, "medindo o vento solar…");
    var urlKp = "https://services.swpc.noaa.gov/products/" +
                "noaa-planetary-k-index.json";
    var urlPrevisao = "https://services.swpc.noaa.gov/products/" +
                      "noaa-planetary-k-index-forecast.json";
    Promise.all([
      buscarJSON(urlKp),
      buscarJSON(urlPrevisao).catch(function () { return null; })
    ]).then(function (resultados) {
      var serie = Array.isArray(resultados[0]) ? resultados[0] : [];
      var ultimo = null;
      serie.forEach(function (item) {
        var kp = num(item && (item.Kp != null ? item.Kp : item.kp));
        if (kp !== null) ultimo = { kp: kp, quando: item.time_tag };
      });
      if (!ultimo) throw new Error("sem Kp");
      var kp = ultimo.kp;
      var significado = kp < 4 ? "campo magnético calmo"
        : kp < 5 ? "campo magnético ativo, sem tempestade"
        : kp < 6 ? "tempestade geomagnética fraca (G1)"
        : kp < 7 ? "tempestade geomagnética moderada (G2)"
        : kp < 8 ? "tempestade geomagnética forte (G3)"
        : kp < 9 ? "tempestade geomagnética severa (G4)"
        : "tempestade geomagnética extrema (G5)";
      var brasil = kp >= 8
        ? "evento raríssimo: em tempestades assim, aurora já foi " +
          "vista de latitudes baixas — vale olhar baixo no horizonte " +
          "sul, longe das luzes da cidade, sem garantia"
        : "para o Brasil, chance praticamente nula: aurora aqui é " +
          "raríssima e só aparece, talvez, em tempestades extremas " +
          "(Kp 8–9)";
      var previsao = "";
      var seriePrev = Array.isArray(resultados[1]) ? resultados[1] : [];
      var agora = Date.now();
      var maxPrev = null;
      seriePrev.forEach(function (item) {
        var t = Date.parse(texto(item && item.time_tag, 40) + "Z");
        var v = num(item && item.kp);
        if (v !== null && isFinite(t) && t > agora &&
            t <= agora + 24 * 3600 * 1000) {
          if (maxPrev === null || v > maxPrev) maxPrev = v;
        }
      });
      if (maxPrev !== null) {
        previsao = '<div class="detail">Kp máximo previsto nas ' +
          "próximas 24 h: " + fmt(maxPrev, 1) + ".</div>";
      }
      var quando = ultimo.quando
        ? new Date(texto(ultimo.quando, 40) + "Z") : null;
      corpo.innerHTML =
        '<div class="big">Kp ' + fmt(kp, 1) + "</div>" +
        '<div class="detail"><strong>' + esc(significado) +
          "</strong> (escala de 0 a 9)" +
          (quando && !isNaN(quando.getTime())
            ? " · medição das " + esc(fmtHora(quando.getTime()))
            : "") + ".</div>" +
        '<div class="detail">' + esc(brasil) + ".</div>" +
        previsao +
        credito("NOAA SWPC · índice Kp planetário, sem chave.");
    }).catch(function () {
      falha(corpo, "Não consegui falar com a NOAA agora.",
        function () { carregarAurora(corpo); },
        "NOAA SWPC · índice Kp planetário.");
    });
  }

  /* ---------- 30 · Exoplaneta do dia (robô) ---------- */

  function valorComUnidade(v, unidade) {
    var n = num(v);
    if (n !== null) return fmt(n, Math.abs(n) < 10 ? 2 : 1) +
                           (unidade ? " " + unidade : "");
    return texto(v, 60);
  }

  function carregarExoplaneta(corpo, forcar) {
    carregando(corpo, "procurando um mundo distante…");
    robo(forcar).then(function (dados) {
      var exo = dados ? dados.exoplaneta : null;
      if (!exo || typeof exo !== "object" || !texto(exo.nome, 80)) {
        corpo.innerHTML = '<div class="detail">O exoplaneta do dia ' +
          "ainda não chega pelo robô diário do Ares.</div>" +
          credito("NASA Exoplanet Archive.");
        return;
      }
      var linhas = [];
      if (texto(exo.estrela, 80)) {
        linhas.push("estrela hospedeira: " + texto(exo.estrela, 80));
      }
      var distancia = valorComUnidade(exo.distancia_anos_luz, "anos-luz");
      if (distancia) linhas.push("distância: " + distancia);
      if (num(exo.ano_descoberta) !== null) {
        linhas.push("descoberto em " + fmt(exo.ano_descoberta, 0));
      } else if (texto(exo.ano_descoberta, 20)) {
        linhas.push("descoberto em " + texto(exo.ano_descoberta, 20));
      }
      if (texto(exo.metodo, 80)) {
        linhas.push("método: " + texto(exo.metodo, 80));
      }
      var massa = valorComUnidade(exo.massa, "");
      if (massa) linhas.push("massa: " + massa);
      var raio = valorComUnidade(exo.raio, "");
      if (raio) linhas.push("raio: " + raio);
      corpo.innerHTML =
        '<div class="big">' + esc(texto(exo.nome, 80)) + "</div>" +
        (linhas.length
          ? '<ul class="lista">' + linhas.map(function (l) {
              return "<li>" + esc(l) + "</li>";
            }).join("") + "</ul>"
          : "") +
        credito("NASA Exoplanet Archive, via robô diário do Ares.");
    });
  }

  /* ---------- 31 · Cometas da vez (robô) ---------- */

  function carregarCometas(corpo, forcar) {
    carregando(corpo, "procurando cometas…");
    robo(forcar).then(function (dados) {
      var lista = dados && Array.isArray(dados.cometas)
        ? dados.cometas : null;
      if (!lista || !lista.length) {
        corpo.innerHTML = '<div class="detail">Os cometas ainda não ' +
          "chegam pelo robô diário do Ares.</div>" +
          credito("NASA/JPL · Small-Body Database.");
        return;
      }
      var agora = Date.now();
      var cometas = lista.map(function (c) {
        c = c || {};
        var quando = Date.parse(texto(c.perihelio, 40));
        return {
          nome: texto(c.nome, 80) || "Cometa",
          perihelio: c.perihelio,
          quando: isFinite(quando) ? quando : null,
          distancia: num(c.distancia_au)
        };
      }).sort(function (a, b) {
        if (a.quando === null) return 1;
        if (b.quando === null) return -1;
        return a.quando - b.quando;
      });
      var futuros = cometas.filter(function (c) {
        return c.quando === null || c.quando >= agora - 30 * 86400000;
      });
      var mostrar = (futuros.length ? futuros : cometas).slice(0, 6);
      var itens = mostrar.map(function (c) {
        var partes = [];
        if (c.perihelio) {
          partes.push("periélio em " + fmtData(c.perihelio) +
            (c.quando !== null && c.quando < agora ? " (já passou)" : ""));
        }
        if (c.distancia !== null) {
          partes.push(fmt(c.distancia, 2) + " UA do Sol no periélio");
        }
        return "<li><strong>" + esc(c.nome) + "</strong>" +
          (partes.length
            ? '<br><span class="fonte">' + esc(partes.join(" · ")) +
              "</span>"
            : "") + "</li>";
      }).join("");
      corpo.innerHTML =
        '<div class="detail">Próximos periélios (ponto mais perto ' +
        "do Sol) dos cometas acompanhados:</div>" +
        '<ul class="lista">' + itens + "</ul>" +
        '<div class="detail">Periélio perto do Sol não garante ' +
        "brilho visível — depende do cometa e do céu.</div>" +
        credito("NASA/JPL · Small-Body Database, via robô diário " +
                "do Ares.");
    });
  }

  /* ---------- 32 · Notícias do espaço ---------- */

  function carregarNoticias(corpo) {
    carregando(corpo, "buscando manchetes…");
    var url = "https://api.spaceflightnewsapi.net/v4/articles/" +
              "?limit=5&ordering=-published_at";
    buscarJSON(url).then(function (d) {
      var artigos = Array.isArray(d.results) ? d.results : [];
      var itens = artigos.slice(0, 5).map(function (a) {
        a = a || {};
        var titulo = texto(a.title, 220);
        if (!titulo) return "";
        var fonte = texto(a.news_site, 60);
        var data = a.published_at ? fmtData(a.published_at) : "";
        var meta = [fonte, data].filter(Boolean).join(" · ");
        var link = urlOk(a.url);
        var tituloHtml = link
          ? '<a href="' + esc(link) + '" target="_blank" ' +
            'rel="noopener noreferrer">' + esc(titulo) + "</a>"
          : esc(titulo);
        return "<li>" + tituloHtml +
          (meta ? '<br><span class="fonte">' + esc(meta) + "</span>" : "") +
          "</li>";
      }).filter(Boolean).join("");
      if (!itens) throw new Error("sem manchetes");
      corpo.innerHTML =
        '<ul class="lista">' + itens + "</ul>" +
        '<div class="detail">Manchetes em inglês, das fontes ' +
        "indicadas.</div>" +
        credito("Spaceflight News API · sem chave.");
    }).catch(function () {
      falha(corpo, "Não consegui buscar as notícias do espaço agora.",
        function () { carregarNoticias(corpo); },
        "Spaceflight News API.");
    });
  }

  /* ---------- iniciar ---------- */

  function montar() {
    var gradePassos = subsecao("Passagens e aurora");
    var corpoSatelites = cartao(gradePassos, "Satélites passando",
                                 "ex-satelites", true);
    var corpoAurora = cartao(gradePassos, "Aurora agora",
                              "ex-aurora", false);

    var gradeDescobertas = subsecao("Descobertas e notícias");
    var corpoExo = cartao(gradeDescobertas, "Exoplaneta do dia",
                           "ex-exoplaneta", false);
    var corpoCometas = cartao(gradeDescobertas, "Cometas da vez",
                               "ex-cometas", false);
    var corpoNoticias = cartao(gradeDescobertas, "Notícias do espaço",
                                "ex-noticias-espaco", true);

    cardLocalizacao(corpoSatelites, function (p) {
      carregarSatelites(corpoSatelites, p, false);
    });
    carregarAurora(corpoAurora);
    carregarExoplaneta(corpoExo, false);
    carregarCometas(corpoCometas, false);
    carregarNoticias(corpoNoticias);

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

  window.AresAbaEspaco = {
    iniciar: iniciar,
    // Exposto só p/ teste da propagação orbital.
    _interno: {
      analisarTLE: analisarTLE,
      propagarECI: propagarECI,
      avaliar: avaliar,
      observador: observador,
      proximosPassos: proximosPassos
    }
  };
})();
