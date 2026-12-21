/* ===============================================================
   Ares — Lote 2, aba Brasil: CEP, domínio .br, rastreio honesto,
   emprego (IBGE SIDRA), seu nome (IBGE) e quiz do Brasil local.
   Prévias: compacto essencial; .completo oculto expande via
   window.AresPrevia.registrar se existir, senão botão local.
   CSP connect-src: https://viacep.com.br https://brasilapi.com.br
   https://servicodados.ibge.gov.br (já liberados no index atual)
   ================================================================= */
(function () {
  "use strict";
  if (window.AresExtraLote2Brasil) return;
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
  function semAcento(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  /* ---------- CEP → endereço (ViaCEP) ---------- */
  function cardCep(g) {
    var r = card(g, "CEP → endereço", false);
    r.big.textContent = "Digite um CEP";
    r.detail.textContent = "Rua, bairro, cidade e DDD a partir do CEP · ViaCEP";
    busca(r, "CEP — ex.: 01310-100", "Buscar", function (v) {
      var cep = v.replace(/\D/g, "");
      r.mostrar();
      if (cep.length !== 8) {
        r.big.textContent = "CEP incompleto";
        r.completo.innerHTML = '<div class="detail">O CEP tem 8 números. Confira e tente de novo.</div>';
        return;
      }
      r.completo.innerHTML = '<div class="detail">buscando…</div>';
      ctx.buscarJSON("https://viacep.com.br/ws/" + cep + "/json/", 10000)
        .then(function (d) {
          if (d.erro) {
            r.big.textContent = "CEP não encontrado";
            r.completo.innerHTML = '<div class="detail">Esse CEP não existe na base dos Correios. ' +
              link("https://buscacepinter.correios.com.br", "Buscar nos Correios") + "</div>";
            return;
          }
          r.big.textContent = d.logradouro || d.localidade || "Endereço encontrado";
          r.detail.textContent = [d.bairro, d.localidade + "/" + d.uf]
            .filter(Boolean).join(" · ");
          r.completo.innerHTML = lista([
            "CEP: <strong>" + esc(d.cep) + "</strong>",
            d.logradouro ? "Logradouro: <strong>" + esc(d.logradouro) + "</strong>" +
              (d.complemento ? " (" + esc(d.complemento) + ")" : "") : "",
            d.bairro ? "Bairro: <strong>" + esc(d.bairro) + "</strong>" : "",
            "Cidade: <strong>" + esc(d.localidade) + "/" + esc(d.uf) + "</strong>" +
              (d.estado ? " · " + esc(d.estado) : "") +
              (d.regiao ? " · " + esc(d.regiao) : ""),
            d.ddd ? "DDD: <strong>" + esc(d.ddd) + "</strong>" : ""
          ].filter(Boolean)) +
            '<div class="detail">' + link(
              "https://www.openstreetmap.org/search?query=" +
              encodeURIComponent((d.logradouro || "") + " " + d.localidade + " " + d.uf),
              "Ver no mapa (OpenStreetMap)") + "</div>";
        }).catch(function () {
          r.completo.innerHTML = '<div class="detail">Não consegui consultar o CEP agora. ' +
            link("https://buscacepinter.correios.com.br", "Buscar nos Correios") + "</div>";
        });
    });
    return r;
  }

  /* ---------- domínio .br livre? (BrasilAPI / Registro.br) ---------- */
  function cardDominio(g) {
    var r = card(g, "Domínio .br está livre?", false);
    r.big.textContent = "Teste um nome de site";
    r.detail.textContent = "Consulta a disponibilidade no Registro.br · BrasilAPI";
    busca(r, "Nome — ex.: minhaloja.com.br", "Verificar", function (v) {
      var dominio = semAcento(v).replace(/^https?:\/\//, "").replace(/\/.*$/, "").trim();
      if (dominio.indexOf(".") < 0) dominio += ".com.br";
      r.mostrar();
      if (!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(\.[a-z]{2})?$/.test(dominio) ||
          dominio.slice(-3) !== ".br") {
        r.big.textContent = "Use um domínio .br";
        r.completo.innerHTML = '<div class="detail">Exemplos: minhaloja.com.br, ' +
          "meunome.blog.br, projeto.org.br.</div>";
        return;
      }
      r.completo.innerHTML = '<div class="detail">consultando o Registro.br…</div>';
      ctx.buscarJSON("https://brasilapi.com.br/api/registrobr/v1/" +
        encodeURIComponent(dominio), 15000).then(function (d) {
        var livre = d.status === "AVAILABLE";
        r.big.textContent = dominio + (livre ? " está livre" : " não está livre");
        r.detail.textContent = livre
          ? "Registre logo: nome livre não fica reservado."
          : "Já registrado ou reservado — tente outra variação.";
        r.completo.innerHTML = '<div class="detail">' +
          (d.reasons && d.reasons.length
            ? "Motivo informado: " + esc(d.reasons.join("; ")) + ".<br>" : "") +
          (livre
            ? link("https://registro.br/busca-dominio/?fqdn=" + encodeURIComponent(dominio),
                "Registrar no Registro.br") +
              " — o registro .br custa em torno de R$ 40/ano direto na fonte."
            : link("https://registro.br/busca-dominio/?fqdn=" + encodeURIComponent(dominio),
                "Ver detalhes e sugestões no Registro.br")) +
          "</div>";
      }).catch(function () {
        r.completo.innerHTML = '<div class="detail">Não consegui consultar agora. ' +
          link("https://registro.br/busca-dominio/?fqdn=" + encodeURIComponent(dominio),
            "Consultar direto no Registro.br") + "</div>";
      });
    });
    return r;
  }

  /* ---------- seu nome no Brasil (IBGE Nomes) ---------- */
  function cardNome(g) {
    var r = card(g, "Seu nome no Brasil", false);
    r.big.textContent = "Quantos têm seu nome?";
    r.detail.textContent = "Frequência do primeiro nome nos censos · IBGE";
    busca(r, "Primeiro nome — ex.: Maria", "Buscar", function (v) {
      var nome = semAcento(v).replace(/[^a-z]/g, "");
      r.mostrar();
      if (nome.length < 2) {
        r.completo.innerHTML = '<div class="detail">Digite um nome com pelo menos 2 letras.</div>';
        return;
      }
      r.completo.innerHTML = '<div class="detail">buscando no IBGE…</div>';
      ctx.buscarJSON("https://servicodados.ibge.gov.br/api/v2/censos/nomes/" +
        encodeURIComponent(nome), 15000).then(function (d) {
        if (!d.length || !d[0].res || !d[0].res.length) {
          r.big.textContent = "Nome raro ou não registrado";
          r.completo.innerHTML = '<div class="detail">O IBGE não encontrou “' + esc(v) +
            "” entre os nomes dos censos (grafias diferentes contam como nomes diferentes).</div>";
          return;
        }
        var res = d[0].res;
        var total = res.reduce(function (a, x) { return a + x.frequencia; }, 0);
        var pico = res.reduce(function (a, x) {
          return x.frequencia > a.frequencia ? x : a; }, res[0]);
        function rotuloPeriodo(p) {
          var anos = String(p).match(/\d{4}/g);
          if (!anos) return p;
          return anos.length > 1 ? anos[0] + "–" + anos[1] : "antes de " + anos[0];
        }
        r.big.textContent = num(total) + " pessoas";
        r.detail.textContent = "chamadas " + (d[0].nome || v) +
          " nos censos · auge em " + rotuloPeriodo(pico.periodo);
        var max = pico.frequencia;
        r.completo.innerHTML = lista(res.map(function (x) {
          var pctBarra = Math.max(2, Math.round(x.frequencia / max * 100));
          return esc(rotuloPeriodo(x.periodo)) + ": <strong>" + num(x.frequencia) +
            '</strong><div class="medidor"><div class="medidor-preenchimento" style="width:' +
            pctBarra + '%"></div></div>';
        })) + '<div class="detail">Nascimentos por década registrados nos censos do IBGE ' +
          "(grafia exata do nome). " +
          link("https://censo2022.ibge.gov.br/nomes/", "Explorar no IBGE Nomes") + "</div>";
      }).catch(function () {
        r.completo.innerHTML = '<div class="detail">Não consegui falar com o IBGE agora. ' +
          link("https://censo2022.ibge.gov.br/nomes/", "IBGE Nomes") + "</div>";
      });
    });
    return r;
  }

  /* ---------- emprego: desocupação (IBGE SIDRA / PNAD Contínua) ---------- */
  function cardEmprego(g) {
    var r = card(g, "Emprego no Brasil", false);
    ctx.buscarJSON("https://servicodados.ibge.gov.br/api/v3/agregados/6381" +
      "/periodos/-6/variaveis/4099?localidades=N1%5Ball%5D", 15000)
      .then(function (d) {
        var serie = d[0].resultados[0].series[0].serie;
        var periodos = Object.keys(serie).sort();
        if (!periodos.length) throw new Error("vazio");
        function rotulo(p) {
          /* código AAAAMM do trimestre móvel: MM = mês final */
          var meses = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
          return meses[parseInt(p.slice(4), 10) - 1] + "/" + p.slice(0, 4);
        }
        var ultimo = periodos[periodos.length - 1];
        var taxa = parseFloat(serie[ultimo]);
        r.big.textContent = "Desemprego: " + num(taxa, 1) + "%";
        r.detail.textContent = "trimestre encerrado em " + rotulo(ultimo) +
          " · PNAD Contínua (IBGE)";
        var primeiro = parseFloat(serie[periodos[0]]);
        r.completo.innerHTML = lista(periodos.map(function (p) {
          return esc(rotulo(p)) + ": <strong>" + num(parseFloat(serie[p]), 1) + "%</strong>";
        })) + '<div class="detail">Taxa de desocupação de quem tem 14 anos ou mais ' +
          "e procurava trabalho. Em " + (periodos.length - 1) + " trimestres, foi de " +
          num(primeiro, 1) + "% para " + num(taxa, 1) + "%. " +
          link("https://www.ibge.gov.br/estatisticas/sociais/trabalho/9171-pesquisa-nacional-por-amostra-de-domicilios-continua-mensal.html",
            "Fonte: IBGE") + "</div>";
      }).catch(function () {
        falha(r, "Não consegui ler os dados de emprego do IBGE agora.",
          "https://www.ibge.gov.br", "IBGE");
      });
    return r;
  }

  /* ---------- quiz do Brasil (dataset local: UF, capitais, regiões) ---------- */
  var UFS = [
    ["AC","Acre","Rio Branco","Norte"],["AL","Alagoas","Maceió","Nordeste"],
    ["AP","Amapá","Macapá","Norte"],["AM","Amazonas","Manaus","Norte"],
    ["BA","Bahia","Salvador","Nordeste"],["CE","Ceará","Fortaleza","Nordeste"],
    ["DF","Distrito Federal","Brasília","Centro-Oeste"],["ES","Espírito Santo","Vitória","Sudeste"],
    ["GO","Goiás","Goiânia","Centro-Oeste"],["MA","Maranhão","São Luís","Nordeste"],
    ["MT","Mato Grosso","Cuiabá","Centro-Oeste"],["MS","Mato Grosso do Sul","Campo Grande","Centro-Oeste"],
    ["MG","Minas Gerais","Belo Horizonte","Sudeste"],["PA","Pará","Belém","Norte"],
    ["PB","Paraíba","João Pessoa","Nordeste"],["PR","Paraná","Curitiba","Sul"],
    ["PE","Pernambuco","Recife","Nordeste"],["PI","Piauí","Teresina","Nordeste"],
    ["RJ","Rio de Janeiro","Rio de Janeiro","Sudeste"],["RN","Rio Grande do Norte","Natal","Nordeste"],
    ["RS","Rio Grande do Sul","Porto Alegre","Sul"],["RO","Rondônia","Porto Velho","Norte"],
    ["RR","Roraima","Boa Vista","Norte"],["SC","Santa Catarina","Florianópolis","Sul"],
    ["SP","São Paulo","São Paulo","Sudeste"],["SE","Sergipe","Aracaju","Nordeste"],
    ["TO","Tocantins","Palmas","Norte"]
  ];
  function embaralhar(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function cardQuizBrasil(g) {
    var r = card(g, "Quiz do Brasil", true);
    var pontos = 0, total = 0;
    r.big.textContent = "Capitais, siglas e regiões";
    r.detail.textContent = "Toque para expandir e jogar — 27 unidades da federação.";
    function pergunta() {
      var certa = UFS[Math.floor(Math.random() * UFS.length)];
      var modo = Math.floor(Math.random() * 3);
      var enunciado, resposta, opcoes;
      if (modo === 0) {
        enunciado = "Qual é a capital de " + certa[1] + " (" + certa[0] + ")?";
        resposta = certa[2];
        opcoes = embaralhar(UFS.filter(function (u) { return u !== certa; }))
          .slice(0, 3).map(function (u) { return u[2]; });
      } else if (modo === 1) {
        enunciado = certa[2] + " é capital de qual estado?";
        resposta = certa[1] + " (" + certa[0] + ")";
        opcoes = embaralhar(UFS.filter(function (u) { return u !== certa; }))
          .slice(0, 3).map(function (u) { return u[1] + " (" + u[0] + ")"; });
      } else {
        enunciado = "Em qual região fica " + certa[1] + "?";
        resposta = certa[3];
        opcoes = ["Norte","Nordeste","Centro-Oeste","Sudeste","Sul"]
          .filter(function (x) { return x !== resposta; });
        opcoes = embaralhar(opcoes).slice(0, 3);
      }
      opcoes = embaralhar(opcoes.concat([resposta]));
      r.completo.innerHTML = '<div class="detail"><strong>' + esc(enunciado) +
        "</strong></div>";
      var caixa = el("div");
      opcoes.forEach(function (op) {
        var b = el("button", "secundario", esc(op));
        b.type = "button"; b.style.margin = "8px 8px 0 0";
        b.addEventListener("click", function () {
          total++;
          var acertou = op === resposta;
          if (acertou) pontos++;
          r.big.textContent = "Placar: " + pontos + "/" + total;
          r.detail.textContent = acertou ? "Acertou." :
            "Era " + resposta + ".";
          caixa.querySelectorAll("button").forEach(function (x) {
            x.disabled = true;
            if (x.textContent === resposta) x.style.borderColor = "var(--vermelho)";
          });
          var prox = el("button", null, "Próxima pergunta");
          prox.type = "button";
          prox.addEventListener("click", pergunta);
          r.completo.appendChild(prox);
        });
        caixa.appendChild(b);
      });
      r.completo.appendChild(caixa);
    }
    r.aoExpandir(pergunta);
    return r;
  }

  /* ---------- rastreio de encomenda: valida S10 + link oficial ---------- */
  function cardRastreio(g) {
    var r = card(g, "Rastrear encomenda", true);
    r.big.textContent = "Código de rastreio";
    r.detail.textContent = "Valido o formato aqui e abro o rastreio oficial dos Correios — " +
      "site de rastreio que pede pagamento é golpe.";
    busca(r, "Código — ex.: AA123456789BR", "Rastrear", function (v) {
      var codigo = v.replace(/[\s-]/g, "").toUpperCase();
      r.mostrar();
      var m = codigo.match(/^([A-Z]{2})(\d{8})(\d)([A-Z]{2})$/);
      if (!m) {
        r.big.textContent = "Formato não reconhecido";
        r.completo.innerHTML = '<div class="detail">O código padrão (S10) tem 13 caracteres: ' +
          "2 letras, 9 números e 2 letras (ex.: AA123456789BR). " +
          "Se o seu é diferente, rastreie direto no site da transportadora.</div>";
        return;
      }
      var pesos = [8, 6, 4, 2, 3, 5, 9, 7], soma = 0;
      for (var i = 0; i < 8; i++) soma += parseInt(m[2][i], 10) * pesos[i];
      var dv = 11 - (soma % 11);
      if (dv === 10) dv = 0;
      if (dv === 11) dv = 5;
      var ok = dv === parseInt(m[3], 10);
      var pais = m[4] === "BR" ? "postado no Brasil" : "origem: " + m[4];
      r.big.textContent = codigo + (ok ? " · formato válido" : " · dígito errado");
      r.detail.textContent = pais + " · Correios";
      r.completo.innerHTML = '<div class="detail">' + (ok
        ? "O dígito verificador confere. O andamento em tempo real fica no site oficial " +
          "(não tenho acesso direto à base dos Correios):<br>" +
          link("https://rastreamento.correios.com.br/app/index.php?objeto=" +
            encodeURIComponent(codigo), "Rastrear nos Correios")
        : "<strong>Dígito verificador não confere</strong> — o código foi copiado errado " +
          "ou é falso. Confira a etiqueta/recibo antes de clicar em links de \"rastreio\" " +
          "recebidos por mensagem.") + "</div>";
    });
    return r;
  }

  function montar() {
    var g1 = sub("Serviços e consultas");
    cardCep(g1);
    cardDominio(g1);
    cardRastreio(g1);
    var g2 = sub("Brasil em números");
    cardEmprego(g2);
    cardNome(g2);
    cardQuizBrasil(g2);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "CEP → endereço", aba: "brasil",
          sinonimos: ["cep", "endereço", "rua", "bairro", "viacep"] },
        { titulo: "Domínio .br está livre?", aba: "brasil",
          sinonimos: ["domínio", "site", "registro.br", ".com.br"] },
        { titulo: "Rastrear encomenda", aba: "brasil",
          sinonimos: ["rastreio", "correios", "encomenda", "pacote", "entrega"] },
        { titulo: "Emprego no Brasil", aba: "brasil",
          sinonimos: ["emprego", "desemprego", "desocupação", "pnad", "ibge"] },
        { titulo: "Seu nome no Brasil", aba: "brasil",
          sinonimos: ["nome", "ibge", "censo", "quantos"] },
        { titulo: "Quiz do Brasil", aba: "brasil",
          sinonimos: ["quiz", "capitais", "estados", "regiões", "jogo"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Brasil = { iniciar: iniciar };
})();
