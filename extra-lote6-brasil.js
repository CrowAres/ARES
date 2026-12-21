/* ================================================================
   Ares — Lote 6 (grandes), aba Brasil: ônibus ao vivo (Rio de
   verdade, São Paulo preparado), eleições (TSE), desmatamento
   DETER/INPE ao vivo, cota dos rios (ANA preparada + alternativa
   Open-Meteo Flood) e nota do ENEM por escola/cidade (honesto).
   Contrato: window.AresExtraLote6Brasil = { iniciar(ctx) }.
   Prévia: resumo fora; pesado em .completo [data-previa="oculto"],
   rede só ao expandir; ônibus atualiza a cada 30 s expandido e
   para ao recolher. Localização só a consentida/arredondada do ctx.
   Fontes testadas em 21/12/2026:
   - Rio: its.mobilidade.rio/v1/geolocalizacao/veiculos responde
     sem chave (SPPO+BRT+VLT), mas SEM CORS — o navegador não lê
     direto. Por isso o card chama a rota esperada do relay
     GET /onibus-rio?linha=584&sistema=sppo (ver relatório) e, se
     ela ainda não existir, tenta o endereço direto e avisa.
   - DETER: terrabrasilis.dpi.inpe.br (WFS) tem CORS aberto.
   - Flood: flood-api.open-meteo.com já liberado na CSP.
   CSP connect-src novo: https://terrabrasilis.dpi.inpe.br
   https://its.mobilidade.rio (tentativa direta do Rio).
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote6Brasil) return;
  var ABA = "brasil";
  var RELAY = "https://ares-relay.crowares.workers.dev";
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
  function buscar(url, ms) {
    if (ctx.buscarJSON) return ctx.buscarJSON(url, ms || 20000);
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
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
  function botaoLocalizacao(r, texto) {
    var b = el("button", "secundario", esc(texto || "Usar minha localização"));
    b.type = "button"; b.style.marginLeft = "0";
    b.addEventListener("click", function () {
      if (ctx.pedirLocalizacao) ctx.pedirLocalizacao();
    });
    r.completo.appendChild(b);
    return b;
  }

  /* ================================================================
     1) Ônibus ao vivo — Rio (GPS real, via relay) 
     ================================================================ */
  function montarOnibusRio(g) {
    var relogio = null, linhaAtual = "", sistemaAtual = "sppo";
    var r = card(g, "Ônibus ao vivo — Rio de Janeiro", "GPS da frota em tempo real",
      true, "onibus rio gps brt vlt sppo linha transporte",
      function () { preparar(); },
      function () { parar(); });
    r.detail.textContent = "Posição dos ônibus, BRT e VLT do Rio pela API pública da Prefeitura. Busque pela linha.";
    function parar() { if (relogio) { clearInterval(relogio); relogio = null; } }
    function preparar() {
      r.completo.innerHTML =
        '<div class="linha-busca"><input type="text" inputmode="numeric" ' +
        'placeholder="Linha — ex.: 584, 355, BRT 31" aria-label="Número da linha"></div>' +
        '<div data-resultado></div>';
      var inp = r.completo.querySelector("input");
      var caixa = r.completo.querySelector("[data-resultado]");
      var sel = el("select"); sel.setAttribute("aria-label", "Sistema");
      [["sppo", "Ônibus (SPPO)"], ["brt", "BRT"], ["vlt", "VLT"]].forEach(function (o) {
        var op = el("option", null, esc(o[1])); op.value = o[0]; sel.appendChild(op);
      });
      var btn = el("button", null, "Buscar"); btn.type = "button";
      var linhaBusca = r.completo.querySelector(".linha-busca");
      linhaBusca.appendChild(sel); linhaBusca.appendChild(btn);
      function vai() {
        linhaAtual = inp.value.trim().toUpperCase();
        sistemaAtual = sel.value;
        if (!linhaAtual) { caixa.innerHTML = '<div class="detail">Digite o número da linha.</div>'; return; }
        buscarVeiculos(caixa);
        parar();
        relogio = setInterval(function () { buscarVeiculos(caixa, true); }, 30000);
      }
      btn.addEventListener("click", vai);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
      r._aoReexpandir = function () {
        if (linhaAtual && !relogio) {
          buscarVeiculos(caixa, true);
          relogio = setInterval(function () { buscarVeiculos(caixa, true); }, 30000);
        }
      };
      caixa.innerHTML = '<div class="detail">A fonte é pública e sem chave; ' +
        "quem busca é o relay do Ares (a API do Rio não libera leitura direta do navegador).</div>";
    }
    function normalizarVeiculos(d) {
      /* Aceita o formato esperado do relay e o formato cru da API do Rio. */
      var listaBruta = (d && (d.veiculos || d.data)) || [];
      return listaBruta.map(function (v) {
        return {
          linha: String(v.linha || v.servico || ""),
          ordem: String(v.ordem || v.id_veiculo || v.codigo || ""),
          lat: Number(v.lat != null ? v.lat : v.latitude),
          lon: Number(v.lon != null ? v.lon : v.longitude),
          velocidade: Number(v.velocidade),
          sentido: String(v.sentido || ""),
          quando: v.quando || v.datetime || null
        };
      }).filter(function (v) { return isFinite(v.lat) && isFinite(v.lon); });
    }
    function buscarVeiculos(caixa, silencioso) {
      if (!silencioso) caixa.innerHTML = '<div class="detail">Buscando veículos da linha ' + esc(linhaAtual) + "…</div>";
      var urlRelay = RELAY + "/onibus-rio?linha=" + encodeURIComponent(linhaAtual) +
        "&sistema=" + encodeURIComponent(sistemaAtual);
      buscar(urlRelay, 25000).catch(function () {
        /* Reserva: endereço direto (hoje sem CORS; se um dia liberar,
           funciona). A API entrega um retrato por minuto e o minuto
           corrente às vezes vem vazio: junta os 3 últimos minutos e
           fica com a posição mais nova de cada veículo. A rota do
           relay deve fazer exatamente esta agregação no servidor. */
        var modo = sistemaAtual === "sppo" ? "onibus" : sistemaAtual;
        var base = "https://its.mobilidade.rio/v1/geolocalizacao/veiculos?limit=500" +
          "&sistema=" + (sistemaAtual === "vlt" ? "rio" : "sppo") +
          "&modo=" + modo + "&servico=" + encodeURIComponent(linhaAtual);
        var minutos = [0, 1, 2].map(function (atras) {
          var t = new Date(Date.now() - atras * 60000);
          t.setUTCSeconds(0, 0);
          return base + "&minuto_utc=" + encodeURIComponent(t.toISOString().replace(/\.\d+Z$/, "Z"));
        });
        return Promise.all(minutos.map(function (u) {
          return buscar(u, 25000).catch(function () { return null; });
        })).then(function (respostas) {
          var porVeiculo = {};
          respostas.forEach(function (resp) {
            ((resp && resp.data) || []).forEach(function (v) {
              var chave = v.id_veiculo || (v.servico + "@" + v.latitude + "," + v.longitude);
              if (!porVeiculo[chave] ||
                  String(v.datetime) > String(porVeiculo[chave].datetime))
                porVeiculo[chave] = v;
            });
          });
          var juntos = Object.keys(porVeiculo).map(function (k) { return porVeiculo[k]; });
          if (!juntos.length && respostas.every(function (x) { return !x; }))
            throw new Error("API do Rio inacessível do navegador");
          return { data: juntos };
        });
      }).then(function (d) {
        var veiculos = normalizarVeiculos(d)
          .filter(function (v) { return !v.linha || v.linha.toUpperCase() === linhaAtual; });
        var pos = posicao();
        if (pos) veiculos.forEach(function (v) {
          v.dist = distanciaKm(pos.latitude, pos.longitude, v.lat, v.lon);
        });
        veiculos.sort(function (a, b) {
          return (a.dist == null ? 1e9 : a.dist) - (b.dist == null ? 1e9 : b.dist);
        });
        r.big.textContent = veiculos.length + " veículo(s) na linha " + linhaAtual;
        if (!veiculos.length) {
          caixa.innerHTML = '<div class="detail">Nenhum veículo dessa linha no GPS agora ' +
            "(madrugada e fim de linha esvaziam a frota). Confira o número e o sistema.</div>";
          return;
        }
        caixa.innerHTML = lista(veiculos.slice(0, 12).map(function (v) {
          return "<strong>" + esc(v.ordem || "veículo") + "</strong>" +
            (v.sentido ? " · sentido " + esc(v.sentido) : "") +
            (isFinite(v.velocidade) ? " · " + num(v.velocidade) + " km/h" : "") +
            (v.dist != null ? " · a " + num(v.dist, 1) + " km de você" : "") +
            ' · <a href="' + esc(urlSegura("https://www.openstreetmap.org/?mlat=" +
              v.lat + "&mlon=" + v.lon + "#map=16/" + v.lat + "/" + v.lon)) +
            '" target="_blank" rel="noopener">ver no mapa</a>';
        })) + credito("Fonte: API pública de GPS da SMTR/Prefeitura do Rio " +
          "(its.mobilidade.rio), via relay do Ares. Atualiza a cada 30 s com o card aberto." +
          (pos ? "" : " Ative a localização no card do clima para ver a distância até você."));
      }).catch(function () {
        parar();
        r.big.textContent = "Ônibus do Rio: aguardando o relay";
        caixa.innerHTML = '<div class="detail">A API do Rio responde sem chave, mas não ' +
          "libera leitura direta do navegador (sem CORS), e a rota do relay do Ares " +
          "(<strong>/onibus-rio</strong>) ainda não foi ligada. Assim que ela existir, " +
          "este card passa a mostrar a frota sem mudar nada aqui.</div>" +
          credito("Fonte preparada: its.mobilidade.rio/v1/geolocalizacao/veiculos (SPPO, BRT e VLT).");
      });
    }
    return r;
  }

  /* ================================================================
     2) Ônibus ao vivo — São Paulo (preparado; exige token grátis)
     ================================================================ */
  function montarOnibusSp(g) {
    var r = card(g, "Ônibus ao vivo — São Paulo", "Preparado — falta o token da SPTrans",
      true, "onibus sao paulo sptrans olho vivo gtfs linha",
      function () { preparar(); });
    r.detail.textContent = "A SPTrans exige um token gratuito do dono do app. O card já sabe falar com o relay; falta só a chave.";
    function preparar() {
      r.completo.innerHTML =
        '<div class="linha-busca"><input type="text" ' +
        'placeholder="Linha — ex.: 8000-10, 477P-10" aria-label="Número da linha de São Paulo"></div>' +
        '<div data-resultado></div>';
      var inp = r.completo.querySelector("input");
      var caixa = r.completo.querySelector("[data-resultado]");
      var btn = el("button", null, "Buscar"); btn.type = "button";
      r.completo.querySelector(".linha-busca").appendChild(btn);
      function vai() {
        var linha = inp.value.trim().toUpperCase();
        if (!linha) { caixa.innerHTML = '<div class="detail">Digite a linha, com o sufixo (ex.: 8000-10).</div>'; return; }
        caixa.innerHTML = '<div class="detail">Buscando…</div>';
        buscar(RELAY + "/onibus-sp?linha=" + encodeURIComponent(linha), 25000)
          .then(function (d) {
            var veiculos = (d && d.veiculos) || [];
            r.big.textContent = veiculos.length + " ônibus na linha " + linha;
            var pos = posicao();
            if (pos) veiculos.forEach(function (v) {
              v.dist = distanciaKm(pos.latitude, pos.longitude, Number(v.lat), Number(v.lon));
            });
            veiculos.sort(function (a, b) {
              return (a.dist == null ? 1e9 : a.dist) - (b.dist == null ? 1e9 : b.dist);
            });
            caixa.innerHTML = veiculos.length
              ? lista(veiculos.slice(0, 12).map(function (v) {
                  return "<strong>" + esc(v.prefixo || v.ordem || "ônibus") + "</strong>" +
                    (v.acessivel ? " · acessível" : "") +
                    (v.dist != null ? " · a " + num(v.dist, 1) + " km de você" : "") +
                    ' · <a href="' + esc(urlSegura("https://www.openstreetmap.org/?mlat=" +
                      Number(v.lat) + "&mlon=" + Number(v.lon) + "#map=16/" +
                      Number(v.lat) + "/" + Number(v.lon))) +
                    '" target="_blank" rel="noopener">ver no mapa</a>';
                })) + credito("Fonte: SPTrans Olho Vivo, via relay do Ares.")
              : '<div class="detail">Nenhum ônibus dessa linha no GPS agora.</div>';
          })
          .catch(function () {
            r.big.textContent = "Preparado — falta o token da SPTrans";
            caixa.innerHTML = '<div class="detail">Ainda não ligado. O que falta, em ordem:</div>' +
              lista([
                "Cifra cria a conta gratuita de desenvolvedor em " +
                  link("https://www.sptrans.com.br/desenvolvedores/", "sptrans.com.br/desenvolvedores") +
                  " e gera o token do Olho Vivo (grátis).",
                "O token entra como segredo no relay (nunca no código do app) e a rota " +
                  "<strong>/onibus-sp?linha=</strong> é ligada.",
                "Aí este card mostra a frota de verdade — incluindo o GTFS da capital " +
                  "(horários e pontos) que a SPTrans publica no mesmo portal."
              ]) + credito("Nenhuma chave fica no navegador: o token vive só no servidor do relay.");
          });
      }
      btn.addEventListener("click", vai);
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
    }
    return r;
  }

  /* ================================================================
     3) Eleições (TSE) — calendário curado, apuração oficial
     ================================================================ */
  function montarEleicoes(g) {
    var r = card(g, "Eleições e apuração (TSE)", "Próxima: eleições gerais de 2026",
      true, "eleicao eleicoes tse voto apuracao urna titulo candidato",
      function () { preparar(); });
    r.detail.textContent = "Calendário, contagem regressiva e o link oficial da apuração quando ela abrir.";
    /* Datas previstas em lei (1º turno no 1º domingo de outubro;
       2º turno no último domingo). Conferidas: 04/10/2026 e
       25/10/2026 são domingos. O calendário oficial é o do TSE. */
    var TURNOS = [
      { nome: "1º turno — eleições gerais 2026", data: "2026-10-04" },
      { nome: "2º turno (onde houver)", data: "2026-10-25" },
      { nome: "1º turno — eleições municipais 2028", data: "2028-10-01" }];
    function preparar() {
      var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      var proximos = TURNOS.map(function (t) {
        var d = new Date(t.data + "T12:00:00");
        return { nome: t.nome, data: d,
          dias: Math.round((d - hoje) / 86400000) };
      }).filter(function (t) { return t.dias >= 0; });
      if (proximos.length) {
        var p = proximos[0];
        r.big.textContent = p.dias === 0 ? "É hoje: dia de votação"
          : "Faltam " + num(p.dias) + " dias";
        r.detail.textContent = p.nome + " · " +
          p.data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric",
            month: "long", year: "numeric" }) + ".";
      }
      r.completo.innerHTML =
        lista(proximos.map(function (t) {
          return "<strong>" + esc(t.nome) + "</strong> — " +
            esc(t.data.toLocaleDateString("pt-BR")) +
            " (em " + num(t.dias) + " dias)";
        })) +
        '<div class="detail"><strong>Marcos do ano eleitoral (gerais 2026)</strong></div>' +
        lista([
          "Até maio: prazo para tirar/regularizar o título e transferir o domicílio eleitoral.",
          "Julho–agosto: convenções partidárias escolhem os candidatos.",
          "Meados de agosto: começa a campanha e a propaganda eleitoral.",
          "Outubro: votação, das 8h às 17h (horário de Brasília).",
          "Diplomação dos eleitos até dezembro; posse em 1º de janeiro de 2027."
        ]) +
        '<div class="detail">' +
        link("https://www.tse.jus.br/eleicoes/calendario-eleitoral", "Calendário eleitoral oficial (TSE)") +
        " · " + link("https://resultados.tse.jus.br/", "Apuração oficial (resultados.tse.jus.br)") +
        " · " + link("https://www.tse.jus.br/servicos-eleitorais/autoatendimento-eleitoral", "Autoatendimento do eleitor") +
        "</div>" +
        credito("Datas previstas na Constituição e na lei eleitoral; o calendário " +
          "detalhado e qualquer mudança são do TSE. A apuração ao vivo abre no dia da " +
          "votação no site oficial — o Ares não inventa número de urna. " +
          "Plano futuro: o robô diário pode resumir a apuração aqui na noite da eleição.");
    }
    return r;
  }

  /* ================================================================
     4) Desmatamento DETER (INPE) — ao vivo
     ================================================================ */
  function montarDeter(g) {
    var r = card(g, "Desmatamento na Amazônia (DETER/INPE)", "Alertas dos últimos 30 dias",
      true, "desmatamento deter inpe amazonia floresta queimada alerta",
      function () { carregar(); });
    r.detail.textContent = "Alertas de satélite do INPE somados na hora — desmatamento, degradação e cicatriz de queimada.";
    var CLASSES = {
      DESMATAMENTO_CR: "Desmatamento (corte raso)",
      DESMATAMENTO_VEG: "Desmatamento (vegetação)",
      DEGRADACAO: "Degradação florestal",
      CICATRIZ_DE_QUEIMADA: "Cicatriz de queimada",
      CS_GEOMETRICO: "Corte seletivo geométrico",
      CS_DESORDENADO: "Corte seletivo desordenado",
      MINERACAO: "Mineração"
    };
    function carregar() {
      r.completo.innerHTML = '<div class="detail">Somando os alertas do INPE dos últimos 30 dias…</div>';
      var desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      var url = "https://terrabrasilis.dpi.inpe.br/geoserver/deter-amz/wfs" +
        "?service=WFS&version=2.0.0&request=GetFeature" +
        "&typeNames=deter-amz:deter_amz&count=20000" +
        "&propertyName=view_date,classname,areamunkm,uf" +
        "&outputFormat=application/json" +
        "&CQL_FILTER=" + encodeURIComponent("view_date>='" + desde + "'");
      buscar(url, 40000).then(function (d) {
        var feats = (d && d.features) || [];
        if (!feats.length) throw new Error("sem alertas");
        var porClasse = {}, porUf = {}, ultima = "";
        feats.forEach(function (f) {
          var p = f.properties || {};
          var area = Number(p.areamunkm) || 0;
          porClasse[p.classname] = (porClasse[p.classname] || 0) + area;
          if (p.uf) porUf[p.uf] = (porUf[p.uf] || 0) + area;
          if (p.view_date > ultima) ultima = p.view_date;
        });
        var desmat = (porClasse.DESMATAMENTO_CR || 0) + (porClasse.DESMATAMENTO_VEG || 0);
        r.big.textContent = num(desmat, 0) + " km² de desmatamento em 30 dias";
        r.detail.textContent = num(feats.length) + " alertas do DETER · imagem mais recente de " +
          ultima.split("-").reverse().join("/") + ".";
        var classes = Object.keys(porClasse).sort(function (a, b) {
          return porClasse[b] - porClasse[a];
        });
        var ufs = Object.keys(porUf).sort(function (a, b) {
          return porUf[b] - porUf[a];
        }).slice(0, 5);
        r.completo.innerHTML =
          lista(classes.map(function (c) {
            return esc(CLASSES[c] || c) + ": <strong>" + num(porClasse[c], 1) + " km²</strong>";
          })) +
          '<div class="detail"><strong>Estados com mais área alertada</strong></div>' +
          lista(ufs.map(function (uf) {
            return esc(uf) + ": <strong>" + num(porUf[uf], 1) + " km²</strong>";
          })) +
          '<div class="detail">' +
          link("https://terrabrasilis.dpi.inpe.br/", "TerraBrasilis (INPE) — mapa e dados") + "</div>" +
          credito("Fonte: DETER/INPE via TerraBrasilis, somado agora no seu aparelho. " +
            "Alerta DETER é aviso rápido para fiscalização — não é a taxa oficial anual " +
            "(essa é do PRODES). Nuvem esconde parte da floresta, então o número real pode ser maior.");
      }).catch(function () {
        r.big.textContent = "DETER indisponível agora";
        r.completo.innerHTML = '<div class="detail">Não consegui somar os alertas do INPE agora. ' +
          "Veja direto no " + link("https://terrabrasilis.dpi.inpe.br/", "TerraBrasilis") + ".</div>";
      });
    }
    return r;
  }

  /* ================================================================
     5) Cota dos rios (ANA preparada + Open-Meteo Flood ao vivo)
     ================================================================ */
  function montarRios(g) {
    var r = card(g, "Cota dos rios (ANA)", "Oficial pede cadastro; alternativa ao vivo aqui",
      true, "rio rios cota ana hidroweb enchente vazao nivel agua",
      function () { preparar(); });
    r.detail.textContent = "O nível oficial dos rios (ANA/HidroWeb) exige cadastro. Enquanto isso, a vazão estimada perto de você.";
    function preparar() {
      r.completo.innerHTML =
        '<div class="detail"><strong>Por que não é direto:</strong> a telemetria oficial da ANA ' +
        "(HidroWeb/SNIRH) só entrega dado com cadastro e chave de acesso. O passo exato: " +
        "Cifra se cadastra no portal SNIRH/HidroWeb da ANA, pede a chave da API de " +
        "telemetria, e ela entra como segredo no relay (rota <strong>/rios</strong>). " +
        "Nada de chave no app.</div>" +
        '<div data-flood></div>' +
        '<div class="detail">' +
        link("https://www.snirh.gov.br/hidroweb/", "HidroWeb (ANA) — consulta oficial") +
        " · " + link("https://www.gov.br/ana/pt-br", "ANA") + "</div>" +
        credito("Alternativa ao vivo: Open-Meteo Flood (modelo GloFAS), a mesma fonte do " +
          "card de cheia na aba Céu e clima. É estimativa de modelo, não a régua oficial da ANA.");
      var caixa = r.completo.querySelector("[data-flood]");
      var pos = posicao();
      if (pos) buscarFlood(caixa, pos);
      else {
        caixa.innerHTML = '<div class="detail">Para ver a vazão estimada do rio mais perto, ative a localização:</div>';
        botaoLocalizacao(r);
        if (ctx.aoLocalizar) ctx.aoLocalizar(function (p) {
          if (p && isFinite(p.latitude)) buscarFlood(caixa,
            { latitude: p.latitude, longitude: p.longitude });
        });
      }
    }
    function buscarFlood(caixa, pos) {
      caixa.innerHTML = '<div class="detail">Buscando a vazão estimada perto de você…</div>';
      var url = "https://flood-api.open-meteo.com/v1/flood?latitude=" + pos.latitude +
        "&longitude=" + pos.longitude + "&daily=river_discharge&forecast_days=7";
      buscar(url, 20000).then(function (d) {
        var dias = (d.daily && d.daily.time) || [];
        var vazoes = (d.daily && d.daily.river_discharge) || [];
        if (!dias.length || vazoes[0] == null) throw new Error("sem vazão");
        r.big.textContent = num(vazoes[0], 1) + " m³/s de vazão estimada hoje";
        caixa.innerHTML = lista(dias.map(function (dia, i) {
          return esc(dia.split("-").reverse().join("/")) + ": <strong>" +
            (vazoes[i] == null ? "—" : num(vazoes[i], 1) + " m³/s") + "</strong>";
        })) + credito("Vazão do rio mais próximo no modelo GloFAS (Open-Meteo Flood), " +
          "para a sua localização arredondada. Subindo vários dias seguidos = rio enchendo.");
      }).catch(function () {
        caixa.innerHTML = '<div class="detail">A alternativa ao vivo não respondeu agora; ' +
          "a consulta oficial continua no HidroWeb.</div>";
      });
    }
    return r;
  }

  /* ================================================================
     6) Nota do ENEM por escola/cidade — honesto
     ================================================================ */
  function montarEnem(g) {
    var r = card(g, "Nota do ENEM por escola e cidade", "O INEP não publica mais — entenda",
      true, "enem nota escola cidade media inep ranking",
      function () { preparar(); });
    r.detail.textContent = "Sem número inventado: o que existe, o que acabou e o plano para trazer média por município.";
    function preparar() {
      r.completo.innerHTML =
        '<div class="detail"><strong>A verdade curta:</strong> o INEP parou de calcular e ' +
        "divulgar a média do ENEM por escola depois da edição de 2015. Os microdados " +
        "atuais são pesados (gigabytes) e nem trazem o código da escola do participante " +
        "— ou seja, ranking recente de escola que circula por aí não é oficial.</div>" +
        lista([
          "<strong>Histórico oficial (2005–2015):</strong> microdados do ENEM por Escola, no portal do INEP.",
          "<strong>Resultado individual:</strong> só o participante vê, na Página do Participante.",
          "<strong>Plano do Ares:</strong> o robô diário baixa os microdados uma vez por ano, " +
            "agrega a média por município (dado que os microdados trazem) e grava um resumo " +
            "leve no dados.json — aí este card ganha busca por cidade, sem pesar no celular."
        ]) +
        '<div class="detail">' +
        link("https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/enem-por-escola",
          "ENEM por Escola 2005–2015 (INEP)") +
        " · " + link("https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/enem",
          "Microdados do ENEM (INEP)") +
        " · " + link("https://enem.inep.gov.br/participante/", "Página do Participante") +
        "</div>" +
        credito("Enquanto o robô não agrega por município, este card não mostra média " +
          "nenhuma — melhor um card honesto que um ranking falso.");
    }
    return r;
  }

  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    esc = ctx.esc || esc;
    urlSegura = ctx.urlSegura || urlSegura;
    var g = sub("Transporte, voto e território");
    montarOnibusRio(g);
    montarOnibusSp(g);
    montarEleicoes(g);
    montarDeter(g);
    montarRios(g);
    montarEnem(g);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      try { AresCatalogo.registrar(catalogo); } catch (e) {}
    } else if (ctx.catalogo && ctx.catalogo.registrar) {
      try { ctx.catalogo.registrar(catalogo); } catch (e) {}
    }
  }
  window.AresExtraLote6Brasil = { iniciar: iniciar };
})();
