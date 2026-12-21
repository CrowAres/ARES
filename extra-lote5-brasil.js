/* ===============================================================
   Ares — Lote 5 (relay com chave grátis), aba Brasil:
   Portal da Transparência (Bolsa Família por município + emendas),
   ANVISA (remédio registrado?), UBS/hospitais perto (OSM) e
   status metrô/trem SP. Tudo pelo relay próprio
   (ares-relay.crowares.workers.dev, já no CSP) — nenhum domínio
   novo de connect-src; a resolução município->código IBGE usa
   servicodados.ibge.gov.br, já liberado.
   Chave do Portal fica só em secret do Worker
   (PORTAL_TRANSPARENCIA_KEY); sem ela o relay responde 503 e o
   card mostra "aguardando chave" com link de cadastro.
   Prévias: título + dado principal visíveis; pesado em
   .completo[data-previa="oculto"], registrado via
   (ctx.previa||window.AresPrevia).registrar se existir, senão
   botão local; busca cara só ao expandir/buscar.
   =============================================================== */
(function () {
  "use strict";
  if (window.AresExtraLote5Brasil) return;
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
  function card(g, rotulo, largo, sinonimos) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">buscando…</div>' +
      '<div class="detail"></div><div class="acao"></div>' +
      '<div class="completo" data-previa="oculto"></div>';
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
    var mecanismo = (ctx && ctx.previa) || window.AresPrevia;
    if (mecanismo && typeof mecanismo.registrar === "function") {
      try { mecanismo.registrar(s, { aoExpandir: expandir }); }
      catch (e) { botao(); }
    } else { r.completo.hidden = true; botao(); }
    r.mostrar = function () {
      var m = (ctx && ctx.previa) || window.AresPrevia;
      if (m && typeof m.expandir === "function") {
        try { m.expandir(s); expandir(); return; } catch (e) {}
      }
      r.completo.hidden = false;
      if (r.botao) r.botao.textContent = "Recolher";
      expandir();
    };
    catalogo.push({ titulo: rotulo, aba: ctx.categoria || "brasil",
      sinonimos: sinonimos || [] });
    return r;
  }
  function link(url, txt) {
    var u = urlSegura(url);
    if (!u || u === "#") return esc(txt);
    return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' +
      esc(txt) + "</a>";
  }
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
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
  function semAcento(s) {
    return String(s || "").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }
  function aguardandoChave(r, nome, urlCadastro) {
    r.big.textContent = "Aguardando chave";
    r.detail.textContent = "Falta a chave grátis do " + nome +
      " no relay do Ares.";
    r.completo.innerHTML = '<div class="detail">Este card já está ' +
      "pronto, mas a fonte exige uma chave gratuita guardada só no " +
      "servidor do Ares (nunca no aplicativo). Assim que a chave for " +
      "cadastrada, ele passa a funcionar sozinho. Cadastro oficial: " +
      link(urlCadastro, urlCadastro.replace(/^https:\/\//, "")) + "</div>";
  }
  function eh503(e) { return /503/.test(String(e && e.message || e)); }
  function busca(r, placeholder, rotuloBtn, cb) {
    var linha = el("div", "linha-busca");
    var inp = el("input"); inp.type = "text"; inp.placeholder = placeholder;
    inp.setAttribute("aria-label", placeholder);
    var b = el("button", null, esc(rotuloBtn)); b.type = "button";
    function vai() { var v = inp.value.trim(); if (v) cb(v, inp); }
    b.addEventListener("click", vai);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
    linha.appendChild(inp); linha.appendChild(b); r.acao.appendChild(linha);
    return inp;
  }
  function posicao() {
    try {
      var p = ctx.getPosicao && ctx.getPosicao();
      if (!p) return null;
      var lat = Number(p.latitude != null ? p.latitude : p.lat);
      var lon = Number(p.longitude != null ? p.longitude : p.lon);
      if (!isFinite(lat) || !isFinite(lon)) return null;
      /* arredonda ~1 km antes de sair do aparelho */
      return { lat: Math.round(lat * 100) / 100,
               lon: Math.round(lon * 100) / 100 };
    } catch (e) { return null; }
  }

  /* ---------- Portal da Transparência ---------- */
  var UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS",
    "MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
  function cardTransparencia(g) {
    var r = card(g, "Transparência: Bolsa Família e emendas", true,
      ["transparencia", "bolsa familia", "emendas", "portal da transparencia",
       "dinheiro publico", "beneficiarios"]);
    r.big.textContent = "Para onde vai o dinheiro?";
    r.detail.textContent = "Bolsa Família por município e emendas parlamentares, " +
      "da API oficial do Portal da Transparência.";
    var linha = el("div", "linha-busca");
    var sel = el("select"); sel.setAttribute("aria-label", "Estado (UF)");
    sel.innerHTML = UFS.map(function (uf) {
      return '<option value="' + uf + '"' + (uf === "SP" ? " selected" : "") +
        ">" + uf + "</option>";
    }).join("");
    var inp = el("input"); inp.type = "text";
    inp.placeholder = "Município — ex.: São Paulo, Campinas";
    inp.setAttribute("aria-label", "Nome do município");
    var b = el("button", null, "Buscar"); b.type = "button";
    linha.appendChild(sel); linha.appendChild(inp); linha.appendChild(b);
    r.acao.appendChild(linha);
    var linha2 = el("div", "linha-busca");
    var bEmendas = el("button", "secundario", "Ver emendas do ano");
    bEmendas.type = "button"; bEmendas.style.marginLeft = "0";
    linha2.appendChild(bEmendas); r.acao.appendChild(linha2);

    function mostrarBolsa(d) {
      r.big.textContent = d.beneficiados != null
        ? num(d.beneficiados) + " beneficiados" : "Bolsa Família";
      r.detail.textContent = (d.municipio || "") +
        (d.uf ? " (" + d.uf + ")" : "") + " · mês " +
        String(d.mesAno || "").replace(/^(\d{4})(\d{2})$/, "$2/$1");
      r.completo.innerHTML = lista([
        "Valor total no mês: <strong>" + esc(brl(d.valor)) + "</strong>",
        "Beneficiados: <strong>" + num(d.beneficiados) + "</strong>",
        d.referencia ? "Referência: " + esc(d.referencia) : ""
      ].filter(Boolean)) +
        '<div class="detail">Fonte: Portal da Transparência (API oficial). ' +
        "O dado tem defasagem de alguns meses. " +
        link("https://portaldatransparencia.gov.br/beneficios",
          "Conferir no portal") + "</div>";
    }
    function buscarBolsa() {
      var nome = inp.value.trim();
      if (!nome) { inp.focus(); return; }
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">procurando o município…</div>';
      ctx.buscarJSON("https://servicodados.ibge.gov.br/api/v1/localidades" +
        "/estados/" + sel.value + "/municipios", 20000)
        .then(function (municipios) {
          var alvo = semAcento(nome);
          var achado = (municipios || []).filter(function (m) {
            return semAcento(m.nome) === alvo;
          })[0] || (municipios || []).filter(function (m) {
            return semAcento(m.nome).indexOf(alvo) === 0;
          })[0];
          if (!achado) throw new Error("municipio-nao-achado");
          r.completo.innerHTML = '<div class="detail">buscando no Portal ' +
            "da Transparência…</div>";
          return ctx.buscarJSON(RELAY +
            "/transparencia?tipo=bolsa&ibge=" + achado.id, 30000);
        })
        .then(mostrarBolsa)
        .catch(function (e) {
          if (eh503(e)) {
            aguardandoChave(r, "Portal da Transparência",
              "https://portaldatransparencia.gov.br/api-de-dados");
          } else if (String(e && e.message) === "municipio-nao-achado") {
            r.completo.innerHTML = '<div class="detail">Não achei “' +
              esc(nome) + "” em " + esc(sel.value) +
              ". Confira a grafia do município.</div>";
          } else {
            r.completo.innerHTML = '<div class="detail">Não consegui ' +
              "consultar agora. " +
              link("https://portaldatransparencia.gov.br/",
                "Abrir o Portal da Transparência") + "</div>";
          }
        });
    }
    b.addEventListener("click", buscarBolsa);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") buscarBolsa();
    });
    bEmendas.addEventListener("click", function () {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando emendas…</div>';
      ctx.buscarJSON(RELAY + "/transparencia?tipo=emendas&ano=" +
        new Date().getFullYear(), 30000)
        .then(function (d) {
          var itens = d.itens || [];
          if (!itens.length) throw new Error("vazio");
          r.big.textContent = "Emendas de " + d.ano;
          r.detail.textContent = "primeiros registros da API oficial";
          r.completo.innerHTML = lista(itens.map(function (e) {
            return "<strong>" + esc(e.autor || "—") + "</strong>" +
              (e.localidade ? " · " + esc(e.localidade) : "") +
              (e.funcao ? " · " + esc(e.funcao) : "") +
              "<br><span class=\"fonte\">empenhado " +
              esc(brl(e.valorEmpenhado)) + " · pago " +
              esc(brl(e.valorPago)) + "</span>";
          })) + '<div class="detail">' + esc(d.aviso || "") + " " +
            link("https://portaldatransparencia.gov.br/emendas",
              "Todas as emendas no portal") + "</div>";
        })
        .catch(function (e) {
          if (eh503(e)) {
            aguardandoChave(r, "Portal da Transparência",
              "https://portaldatransparencia.gov.br/api-de-dados");
          } else {
            r.completo.innerHTML = '<div class="detail">Não consegui ' +
              "consultar as emendas agora. " +
              link("https://portaldatransparencia.gov.br/emendas",
                "Ver no portal oficial") + "</div>";
          }
        });
    });
    return r;
  }

  /* ---------- ANVISA: remédio registrado? ---------- */
  function cardAnvisa(g) {
    var r = card(g, "Remédio registrado na ANVISA?", false,
      ["anvisa", "remedio", "medicamento", "registro", "farmacia"]);
    r.big.textContent = "Confira um medicamento";
    r.detail.textContent = "Busca no registro oficial da ANVISA pelo nome do produto.";
    busca(r, "Nome do remédio — ex.: dipirona", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">consultando a ANVISA…</div>';
      ctx.buscarJSON(RELAY + "/anvisa?busca=" + encodeURIComponent(v), 30000)
        .then(function (d) {
          var meds = d.medicamentos || [];
          if (!meds.length) {
            r.big.textContent = "Nada encontrado";
            r.detail.textContent = "Sem registro com esse nome na consulta.";
            r.completo.innerHTML = '<div class="detail">Não achei “' +
              esc(v) + "” na consulta de medicamentos da ANVISA. " +
              "Confira a grafia ou busque pelo nome comercial exato. " +
              link("https://consultas.anvisa.gov.br/#/medicamentos/",
                "Consulta oficial da ANVISA") + "</div>";
            return;
          }
          r.big.textContent = meds[0].nome;
          r.detail.textContent = (d.total != null
            ? num(d.total) + " registros encontrados · " : "") +
            (meds[0].empresa || "");
          r.completo.innerHTML = lista(meds.map(function (m) {
            return "<strong>" + esc(m.nome) + "</strong>" +
              (m.situacao ? " · " + esc(m.situacao) : "") +
              "<br><span class=\"fonte\">" + esc(m.empresa || "") +
              (m.registro ? " · registro " + esc(m.registro) : "") +
              (m.principioAtivo ? " · " + esc(m.principioAtivo) : "") +
              "</span>";
          })) + '<div class="detail">Fonte: consulta de medicamentos ' +
            "da ANVISA. Registro válido não é recomendação de uso — " +
            "siga a bula e orientação profissional. " +
            link("https://consultas.anvisa.gov.br/#/medicamentos/",
              "Consulta oficial") + "</div>";
        })
        .catch(function () {
          r.big.textContent = "Veja direto na ANVISA";
          r.detail.textContent = "A consulta oficial bloqueou a leitura pelo relay agora.";
          r.completo.innerHTML = '<div class="detail">O site da ANVISA ' +
            "costuma bloquear consultas vindas de servidores. O caminho " +
            "oficial continua aberto: " +
            link("https://consultas.anvisa.gov.br/#/medicamentos/",
              "Buscar “" + v + "” na ANVISA") + "</div>";
        });
    });
    return r;
  }

  /* ---------- UBS e hospitais perto (OSM) ---------- */
  function cardUbs(g) {
    var r = card(g, "UBS e hospitais perto de você", true,
      ["ubs", "hospital", "posto de saude", "clinica", "saude perto", "cnes"]);
    r.big.textContent = "Saúde perto de você";
    r.detail.textContent = "UBS, clínicas e hospitais do OpenStreetMap ao redor " +
      "da sua localização (arredondada).";
    var linha = el("div", "linha-busca");
    var b = el("button", null, "Usar minha localização"); b.type = "button";
    linha.appendChild(b); r.acao.appendChild(linha);
    var buscando = false;
    function mostrar(pos) {
      if (!pos || buscando) return;
      buscando = true;
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">procurando serviços de ' +
        "saúde por perto… (pode levar alguns segundos)</div>";
      ctx.buscarJSON(RELAY + "/ubs?lat=" + pos.lat + "&lon=" + pos.lon +
        "&raio=5000", 60000)
        .then(function (d) {
          var locais = d.locais || [];
          if (!locais.length) throw new Error("vazio");
          var tipos = { hospital: "hospital", clinic: "clínica/UBS",
            doctors: "consultório" };
          r.big.textContent = locais[0].nome;
          r.detail.textContent = "a cerca de " +
            num(locais[0].distanciaM / 1000, 1) + " km · " +
            (tipos[locais[0].tipo] || locais[0].tipo || "");
          r.completo.innerHTML = lista(locais.map(function (l) {
            var mapa = "https://www.openstreetmap.org/?mlat=" + l.lat +
              "&mlon=" + l.lon + "#map=16/" + l.lat + "/" + l.lon;
            return link(mapa, l.nome) +
              ' <span class="fonte">' +
              esc(tipos[l.tipo] || l.tipo || "") + " · ~" +
              num(l.distanciaM / 1000, 1) + " km" +
              (l.endereco ? " · " + esc(l.endereco) : "") +
              (l.telefone ? " · " + esc(l.telefone) : "") + "</span>";
          })) + '<div class="detail">' + esc(d.aviso || "") +
            " Distâncias aproximadas (localização arredondada). " +
            "Em emergência, ligue 192 (SAMU).</div>";
        })
        .catch(function () {
          r.completo.innerHTML = '<div class="detail">Não consegui ' +
            "procurar agora. Tente de novo em instantes ou veja no mapa: " +
            link("https://www.openstreetmap.org/search?query=UBS",
              "Buscar UBS no OpenStreetMap") +
            ". Em emergência, ligue 192 (SAMU).</div>";
        })
        .then(function () { buscando = false; });
    }
    b.addEventListener("click", function () {
      var pos = posicao();
      if (pos) { mostrar(pos); return; }
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">aguardando a ' +
        "localização… se o navegador pedir permissão, aceite.</div>";
      if (ctx.pedirLocalizacao) ctx.pedirLocalizacao();
    });
    if (ctx.aoLocalizar) {
      ctx.aoLocalizar(function () {
        /* só busca se o card já foi expandido/aberto pelo usuário */
        if (r._feito || (r.completo && !r.completo.hidden)) mostrar(posicao());
      });
    }
    r.aoExpandir(function () {
      var pos = posicao();
      if (pos) mostrar(pos);
      else if (!r.completo.innerHTML) {
        r.completo.innerHTML = '<div class="detail">Toque em “Usar ' +
          "minha localização” — ela é arredondada (~1 km) antes de " +
          "sair do aparelho e só serve para esta busca.</div>";
      }
    });
    return r;
  }

  /* ---------- status metrô e trem SP ---------- */
  function cardMetro(g) {
    var r = card(g, "Metrô e trem de SP agora", false,
      ["metro", "trem", "cptm", "viamobilidade", "linha", "sao paulo"]);
    r.big.textContent = "Status das linhas de SP";
    r.detail.textContent = "Metrô, CPTM e ViaMobilidade pelas páginas oficiais.";
    r.aoExpandir(function () {
      r.completo.innerHTML = '<div class="detail">lendo as páginas oficiais…</div>';
      ctx.buscarJSON(RELAY + "/metro", 30000)
        .then(function (d) {
          var linhas = d.linhas || [];
          var links = '<div class="detail">' +
            link(d.links && d.links.metro, "Metrô SP") + " · " +
            link(d.links && d.links.cptm, "CPTM") + " · " +
            link(d.links && d.links.viaMobilidade, "ViaMobilidade") +
            "</div>";
          if (!linhas.length) {
            r.big.textContent = "Confira na fonte oficial";
            r.detail.textContent = "As operadoras não publicam o status " +
              "em formato legível para o Ares.";
            r.completo.innerHTML = '<div class="detail">' +
              esc(d.aviso || "") + "</div>" + links;
            return;
          }
          var problema = linhas.filter(function (l) {
            return !/normal/i.test(l.situacao || "");
          });
          r.big.textContent = problema.length
            ? problema[0].linha + ": " + problema[0].situacao
            : "Linhas em operação normal";
          r.detail.textContent = linhas.length +
            " linhas lidas das páginas oficiais";
          r.completo.innerHTML = lista(linhas.map(function (l) {
            return "<strong>" + esc(l.linha) + "</strong> — " +
              esc(l.situacao) +
              ' <span class="fonte">' + esc(l.fonte || "") + "</span>";
          })) + links;
        })
        .catch(function () {
          r.big.textContent = "Confira na fonte oficial";
          r.completo.innerHTML = '<div class="detail">Não consegui ler ' +
            "as páginas oficiais agora. " +
            link("https://www.metro.sp.gov.br/sua-viagem/", "Metrô SP") +
            " · " + link("https://www.cptm.sp.gov.br/", "CPTM") +
            " · " + link("https://trilhos.motiva.com.br/",
              "ViaMobilidade") + "</div>";
        });
    });
    return r;
  }

  function montar() {
    var g = sub("Dinheiro público, saúde e transporte");
    cardTransparencia(g);
    cardAnvisa(g);
    cardUbs(g);
    cardMetro(g);
    var catalogoAlvo = (ctx && ctx.catalogo) || window.AresCatalogo;
    if (catalogoAlvo && catalogoAlvo.registrar) {
      try { catalogoAlvo.registrar(catalogo); } catch (e) {}
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx;
    esc = ctx.esc || esc; urlSegura = ctx.urlSegura || urlSegura;
    montar();
  }
  window.AresExtraLote5Brasil = { iniciar: iniciar };
})();
