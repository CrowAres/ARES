/* ================================================================
   Ares — aba Dinheiro, expansão "50 ideias" (ideias 6 a 12).
   Anexa a subseção "Bolsas e Brasil" ao fim da aba, usando só as
   classes que já existem no index.html. Cada card busca e falha
   sozinho, sem travar os outros.

   Contrato (chamado pelo coordenador ao abrir a aba):
     window.AresAbaDinheiro.iniciar(ctx)
     ctx = { esc, urlSegura, brl, buscarJSON(url, ms),
             buscarRobo() -> Promise<dados.json|null>,
             carregarBiblioteca, getPosicao, pedirLocalizacao,
             aoLocalizar(cb), secao }

   Fontes (todas sem chave):
   - 6  Bolsas do mundo: campo `bolsas` do robô diário (dados.json).
   - 7  Ações favoritas: relay próprio /cotacao (Yahoo Finance,
        reserva brapi.dev) — cotação atrasada, lista salva no aparelho.
   - 8  Boletim Focus: Banco Central/Olinda direto do navegador
        (CORS aberto; o Olinda recusa o fetch do relay).
   - 9  Poupança (série BCB 196) x CDI mensal (série BCB 4391).
   - 10 Salário mínimo (série BCB 1619) corrigido pelo IPCA (433).
   - 11 Combustíveis: campo `combustiveis` do robô diário (ANP).
   - 12 Tabela FIPE: parallelum.com.br (a BrasilAPI não expõe
        anos por modelo e o /preco dela estava fora do ar no teste);
        só busca quando a pessoa interage.

   CSP: connect-src precisa de https://parallelum.com.br e de
   https://olinda.bcb.gov.br (api.bcb.gov.br e o relay já estão).
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaDinheiro) return;

  var RELAY = "https://ares-relay.crowares.workers.dev";
  var CHAVE_ACOES = "ares-acoes-favoritas";
  var MAX_ACOES = 12;
  var iniciado = false;

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;

    var esc = ctx.esc, brl = ctx.brl, buscarJSON = ctx.buscarJSON;

    /* ---------- utilidades locais ---------- */
    function numero(v) {
      if (v === null || v === undefined || v === "") return null;
      var n = Number(String(v).replace(",", "."));
      return isFinite(n) ? n : null;
    }
    function pct(v, casas) {
      return v === null ? "—" :
        v.toFixed(casas === undefined ? 2 : casas).replace(".", ",") + "%";
    }
    function pontos(v) {
      return v === null ? "—" : v.toLocaleString("pt-BR",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    /* variação na paleta do app: alta em branco, queda em vermelho */
    function variacao(v) {
      if (v === null) return "";
      return '<span class="' + (v >= 0 ? "up" : "down") + '">' +
        (v >= 0 ? "▲ +" : "▼ −") + pct(Math.abs(v)) + "</span>";
    }
    /* "2026-12-18" ou "18/12/2026" -> "18/12/2026" (só se for data válida) */
    function dataBR(v) {
      var s = String(v || "");
      var m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) return m[3] + "/" + m[2] + "/" + m[1];
      m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      return m ? s : "";
    }
    function mesAno(data) { /* Date -> "dez/2026" */
      return data.toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
        .replace(".", "").replace(" de ", "/");
    }
    /* série BCB: [{data:"01/12/2026", valor:"0.67"}] -> ordenada crescente */
    function serieBCB(lista) {
      if (!Array.isArray(lista)) return [];
      return lista.map(function (item) {
        var m = String(item && item.data || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        var valor = numero(item && item.valor);
        if (!m || valor === null) return null;
        return { data: new Date(+m[3], +m[2] - 1, +m[1]), valor: valor };
      }).filter(Boolean).sort(function (a, b) { return a.data - b.data; });
    }
    function urlBCB(serie, caminho) {
      return "https://api.bcb.gov.br/dados/serie/bcdata.sgs." + serie +
        caminho + "?formato=json";
    }

    /* ---------- estrutura dos cards ---------- */
    var titulo = document.createElement("h3");
    titulo.className = "sub";
    titulo.textContent = "Bolsas e Brasil";
    ctx.secao.appendChild(titulo);

    var grade = document.createElement("div");
    grade.className = "grid";
    ctx.secao.appendChild(grade);

    function card(rotulo, largo) {
      var el = document.createElement("section");
      el.className = "card" + (largo ? " wide" : "");
      el.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div class="detail">buscando…</div>';
      grade.appendChild(el);
      return el;
    }
    function aviso(el, rotulo, texto) {
      el.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div class="detail">' + esc(texto) + "</div>";
    }

    var cardBolsas = card("Ibovespa e bolsas do mundo", true);
    var cardAcoes = card("Ações favoritas", true);
    var cardFocus = card("Boletim Focus · o que o mercado espera", true);
    var cardPoupanca = card("Poupança x CDI", true);
    var cardSalario = card("Salário mínimo no tempo", true);
    var cardCombustiveis = card("Combustíveis · preço médio nacional", true);
    var cardFipe = card("Tabela FIPE · quanto vale o carro", true);

    /* ============================================================
       6 · Ibovespa e bolsas do mundo (campo `bolsas` do robô)
       ============================================================ */
    (async function bolsas() {
      var rotulo = "Ibovespa e bolsas do mundo";
      try {
        var robo = await ctx.buscarRobo();
        var lista = robo && Array.isArray(robo.bolsas) ? robo.bolsas : [];
        var itens = lista.map(function (b) {
          if (!b || typeof b !== "object") return null;
          var valor = numero(b.valor);
          if (valor === null) return null;
          return {
            nome: String(b.nome || b.simbolo || "Bolsa").slice(0, 60),
            simbolo: String(b.simbolo || "").slice(0, 20),
            valor: valor,
            variacao: numero(b.variacao_pct),
            data: dataBR(b.data),
          };
        }).filter(Boolean).slice(0, 12);
        if (!itens.length) {
          aviso(cardBolsas, rotulo,
            "O robô diário ainda não traz as bolsas. Assim que ele passar a " +
            "coletar o Ibovespa e as bolsas do mundo, elas aparecem aqui.");
          return;
        }
        var data = itens.map(function (i) { return i.data; }).filter(Boolean).sort().pop();
        var maiorVar = Math.max.apply(null, itens.map(function (i) {
          return Math.abs(i.variacao || 0);
        }).concat([0.5]));
        cardBolsas.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
          '<ul class="lista">' + itens.map(function (i) {
            var v = i.variacao;
            var largura = v === null ? 0 : Math.abs(v) / maiorVar * 50;
            var barra = v === null ? "" :
              '<div class="barra-dado" aria-hidden="true"><span class="meio"></span>' +
              '<i class="' + (v < 0 ? "neg" : "") + '" style="' +
              (v < 0 ? "right:50%" : "left:50%") + ";width:" +
              largura.toFixed(1) + '%"></i></div>';
            return '<li><span class="linha-dado"><strong>' + esc(i.nome) +
              "</strong>" +
              (i.simbolo && i.simbolo !== i.nome ?
                ' <span class="fonte">' + esc(i.simbolo) + "</span>" : "") +
              '<span class="valor">' + esc(pontos(i.valor)) + " pts</span>" +
              (v === null ? "" :
                '<span class="variacao ' + (v < 0 ? "desce" : "sobe") + '">' +
                variacao(v) + "</span>") +
              "</span>" + barra + "</li>";
          }).join("") + "</ul>" +
          '<div class="detail">Fechamento' + (data ? " de " + esc(data) : "") +
          " · coleta do robô diário do Ares.</div>";
      } catch (e) {
        aviso(cardBolsas, rotulo, "Não consegui ler as bolsas agora.");
      }
    })();

    /* ============================================================
       7 · Ações favoritas (watchlist no aparelho + relay /cotacao)
       ============================================================ */
    (function acoes() {
      var rotulo = "Ações favoritas";
      var favoritas = [];
      try {
        var salva = JSON.parse(localStorage.getItem(CHAVE_ACOES) || "[]");
        if (Array.isArray(salva)) {
          favoritas = salva.filter(function (t) {
            return typeof t === "string" && /^[A-Z]{4}[0-9]{1,2}$/.test(t);
          }).slice(0, MAX_ACOES);
        }
      } catch (e) { /* sem armazenamento, começa vazia */ }

      cardAcoes.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div class="detail">Monte sua lista de ações da B3. Ela fica salva ' +
        "só neste aparelho.</div>" +
        '<div class="campos"><label>Código da ação' +
        '<input id="ex-acao-codigo" type="text" maxlength="6" ' +
        'placeholder="Ex.: PETR4" autocomplete="off" autocapitalize="characters">' +
        "</label></div>" +
        '<button type="button" id="ex-acao-adicionar">Adicionar</button>' +
        '<button type="button" class="secundario" id="ex-acao-atualizar">Atualizar cotações</button>' +
        '<div class="detail" id="ex-acao-aviso" aria-live="polite"></div>' +
        '<ul class="lista" id="ex-acao-lista"></ul>' +
        '<div class="detail">Cotação atrasada (Yahoo Finance, via relay do Ares; ' +
        "reserva brapi.dev). É só acompanhamento — não é recomendação de investimento.</div>";

      var entrada = cardAcoes.querySelector("#ex-acao-codigo");
      var listaEl = cardAcoes.querySelector("#ex-acao-lista");
      var avisoEl = cardAcoes.querySelector("#ex-acao-aviso");

      function salvar() {
        try { localStorage.setItem(CHAVE_ACOES, JSON.stringify(favoritas)); }
        catch (e) { /* segue sem salvar */ }
      }

      function desenhar() {
        if (!favoritas.length) {
          listaEl.innerHTML = '<li class="detail">Nenhuma ação ainda. ' +
            "Experimente PETR4 (Petrobras), VALE3 (Vale) ou ITUB4 (Itaú).</li>";
          return;
        }
        listaEl.innerHTML = favoritas.map(function (ticker) {
          return '<li id="ex-acao-' + esc(ticker) + '"><strong>' + esc(ticker) +
            '</strong> <span class="detail">buscando cotação…</span>' +
            '<button type="button" class="secundario" data-remover="' + esc(ticker) +
            '" aria-label="Remover ' + esc(ticker) + '">Remover</button></li>';
        }).join("");
        listaEl.querySelectorAll("[data-remover]").forEach(function (botao) {
          botao.addEventListener("click", function () {
            favoritas = favoritas.filter(function (t) {
              return t !== botao.getAttribute("data-remover");
            });
            salvar();
            desenhar();
            atualizar();
          });
        });
      }

      async function cotar(ticker) {
        var linha = listaEl.querySelector("#ex-acao-" + ticker);
        if (!linha) return;
        try {
          var d = await buscarJSON(RELAY + "/cotacao?simbolo=" +
            encodeURIComponent(ticker), 15000);
          var preco = numero(d && d.preco);
          if (preco === null) throw new Error("sem preço");
          var hora = "";
          if (d.horario) {
            var quando = new Date(d.horario);
            if (!isNaN(quando)) {
              hora = " · " + quando.toLocaleString("pt-BR",
                { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
            }
          }
          linha.innerHTML = "<strong>" + esc(ticker) + "</strong> — " + esc(brl(preco)) +
            (numero(d.variacao_pct) === null ? "" :
              " · " + variacao(numero(d.variacao_pct)) + " no dia") +
            (d.nome && d.nome !== ticker ?
              ' <span class="fonte">' + esc(String(d.nome).slice(0, 60)) + esc(hora) + "</span>" :
              (hora ? ' <span class="fonte">' + esc(hora.slice(3)) + "</span>" : "")) +
            '<button type="button" class="secundario" data-remover="' + esc(ticker) +
            '" aria-label="Remover ' + esc(ticker) + '">Remover</button>';
        } catch (e) {
          linha.innerHTML = "<strong>" + esc(ticker) + "</strong> " +
            '<span class="detail">cotação indisponível agora — confira o código ' +
            "ou tente atualizar.</span>" +
            '<button type="button" class="secundario" data-remover="' + esc(ticker) +
            '" aria-label="Remover ' + esc(ticker) + '">Remover</button>';
        }
        var botao = linha.querySelector("[data-remover]");
        if (botao) botao.addEventListener("click", function () {
          favoritas = favoritas.filter(function (t) { return t !== ticker; });
          salvar();
          desenhar();
          atualizar();
        });
      }

      function atualizar() {
        favoritas.forEach(function (ticker) { cotar(ticker); });
      }

      function adicionar() {
        var ticker = String(entrada.value || "").trim().toUpperCase();
        if (!/^[A-Z]{4}[0-9]{1,2}$/.test(ticker)) {
          avisoEl.textContent = "Código inválido. Use o formato da B3, ex.: PETR4, VALE3, MXRF11.";
          return;
        }
        if (favoritas.indexOf(ticker) !== -1) {
          avisoEl.textContent = ticker + " já está na sua lista.";
          return;
        }
        if (favoritas.length >= MAX_ACOES) {
          avisoEl.textContent = "A lista guarda até " + MAX_ACOES + " ações. Remova uma para adicionar outra.";
          return;
        }
        favoritas.push(ticker);
        salvar();
        entrada.value = "";
        avisoEl.textContent = "";
        desenhar();
        atualizar();
      }

      cardAcoes.querySelector("#ex-acao-adicionar")
        .addEventListener("click", adicionar);
      entrada.addEventListener("keydown", function (evento) {
        if (evento.key === "Enter") adicionar();
      });
      cardAcoes.querySelector("#ex-acao-atualizar")
        .addEventListener("click", function () {
          avisoEl.textContent = "";
          desenhar();
          atualizar();
        });

      desenhar();
      atualizar();
    })();

    /* ============================================================
       8 · Boletim Focus (Banco Central/Olinda, direto do navegador)
       ============================================================ */
    (async function focus() {
      var rotulo = "Boletim Focus · o que o mercado espera";
      try {
        var anoAtual = new Date().getFullYear(), anoProximo = anoAtual + 1;
        /* Atenção: o Olinda exige espaços como %20 no $filter (com
           "+" ele responde 400), por isso encodeURIComponent. */
        var filtro = "baseCalculo eq 0 and (DataReferencia eq '" + anoAtual +
          "' or DataReferencia eq '" + anoProximo + "') and (Indicador eq 'Selic'" +
          " or Indicador eq 'IPCA' or Indicador eq 'Câmbio')";
        var url = "https://olinda.bcb.gov.br/olinda/servico/Expectativas" +
          "/versao/v1/odata/ExpectativasMercadoAnuais" +
          "?$top=200&$orderby=" + encodeURIComponent("Data desc") +
          "&$format=json&$select=" + encodeURIComponent(
            "Indicador,Data,DataReferencia,Mediana,numeroRespondentes") +
          "&$filter=" + encodeURIComponent(filtro);
        var d = await buscarJSON(url, 20000);
        var lista = d && Array.isArray(d.value) ? d.value : [];
        /* da coleta mais nova para a mais velha: a primeira ocorrência
           de cada indicador/ano é a expectativa mais recente */
        var porChave = {}, coleta = null, maxRespondentes = null;
        lista.forEach(function (i) {
          var mediana = numero(i && i.Mediana);
          var ano = numero(i && i.DataReferencia);
          var indicador = String(i && i.Indicador || "");
          if (mediana === null || ano === null || !indicador) return;
          var chave = indicador + "|" + ano;
          if (porChave[chave]) return;
          porChave[chave] = mediana;
          var data = String(i.Data || "");
          if (data && (!coleta || data > coleta)) coleta = data;
          var resp = numero(i.numeroRespondentes);
          if (resp !== null && (maxRespondentes === null || resp > maxRespondentes)) {
            maxRespondentes = resp;
          }
        });
        function linha(nome, indicador, formatar) {
          var a = porChave[indicador + "|" + anoAtual];
          var b = porChave[indicador + "|" + anoProximo];
          if (!a && !b) return "";
          return "<li><strong>" + esc(nome) + "</strong> — fim de " + anoAtual + ": " +
            esc(a === undefined ? "—" : formatar(a)) + " · fim de " + anoProximo + ": " +
            esc(b === undefined ? "—" : formatar(b)) + "</li>";
        }
        var linhas = [
          linha("Selic", "Selic", function (v) { return pct(v) + " ao ano"; }),
          linha("IPCA (inflação do ano)", "IPCA", function (v) { return pct(v); }),
          linha("Dólar", "Câmbio", function (v) { return brl(v); }),
        ].filter(Boolean).join("");
        if (!linhas) throw new Error("sem indicadores");
        var coletaBR = dataBR(coleta);
        cardFocus.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
          '<ul class="lista">' + linhas + "</ul>" +
          '<div class="detail">Mediana das expectativas do mercado' +
          (coletaBR ? " · coleta de " + esc(coletaBR) : "") +
          (maxRespondentes !== null ?
            " · cerca de " + maxRespondentes + " instituições" : "") +
          ". Fonte: Banco Central (Boletim Focus). Expectativa não é garantia.</div>";
      } catch (e) {
        aviso(cardFocus, rotulo, "Não consegui buscar o Boletim Focus agora.");
      }
    })();

    /* ============================================================
       9 · Poupança x CDI (séries BCB 196 e 4391, 12 meses fechados)
       ============================================================ */
    (async function poupancaCdi() {
      var rotulo = "Poupança x CDI";
      try {
        var respostas = await Promise.all([
          buscarJSON(urlBCB(196, "/dados/ultimos/14"), 15000),
          buscarJSON(urlBCB(4391, "/dados/ultimos/14"), 15000),
        ]);
        var agora = new Date();
        function ultimos12(lista) {
          /* fora o mês corrente: o CDI dele ainda está incompleto */
          var fechados = serieBCB(lista).filter(function (item) {
            return item.data.getFullYear() !== agora.getFullYear() ||
              item.data.getMonth() !== agora.getMonth();
          });
          return fechados.slice(-12);
        }
        var poupanca = ultimos12(respostas[0]);
        var cdi = ultimos12(respostas[1]);
        if (poupanca.length < 12 || cdi.length < 12) throw new Error("série curta");
        function acumular(serie) {
          return serie.reduce(function (acc, item) {
            return acc * (1 + item.valor / 100);
          }, 1);
        }
        var fatorPoupanca = acumular(poupanca), fatorCdi = acumular(cdi);
        var periodo = mesAno(poupanca[0].data) + " a " +
          mesAno(poupanca[poupanca.length - 1].data);
        var diferenca = 1000 * (fatorCdi - fatorPoupanca);
        cardPoupanca.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
          '<div class="big" style="font-size:26px">' +
          esc(brl(1000 * fatorPoupanca)) + " x " + esc(brl(1000 * fatorCdi)) + "</div>" +
          '<ul class="lista">' +
          "<li><strong>Poupança</strong> — R$ 1.000 viraram " +
          esc(brl(1000 * fatorPoupanca)) + " (" + esc(pct((fatorPoupanca - 1) * 100)) +
          " em 12 meses)</li>" +
          "<li><strong>CDI</strong> — R$ 1.000 viraram " +
          esc(brl(1000 * fatorCdi)) + " (" + esc(pct((fatorCdi - 1) * 100)) +
          " em 12 meses)</li></ul>" +
          '<div class="detail">Diferença de ' + esc(brl(Math.abs(diferenca))) +
          " a favor " + (diferenca >= 0 ? "do CDI" : "da poupança") +
          " no período de " + esc(periodo) +
          ". CDI antes de imposto de renda e taxas; poupança é isenta para pessoa física. " +
          "Fonte: Banco Central (séries 196 e 4391). Passado não garante futuro.</div>";
      } catch (e) {
        aviso(cardPoupanca, rotulo, "Não consegui comparar poupança e CDI agora.");
      }
    })();

    /* ============================================================
       10 · Salário mínimo no tempo (BCB 1619 corrigido pelo IPCA 433)
       ============================================================ */
    (async function salario() {
      var rotulo = "Salário mínimo no tempo";
      try {
        var agora = new Date();
        function fmt(d) {
          return ("0" + d.getDate()).slice(-2) + "/" +
            ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear();
        }
        var inicio = new Date(agora.getFullYear() - 11, 0, 1);
        var faixa = "/dados?formato=json&dataInicial=" + fmt(inicio) +
          "&dataFinal=" + fmt(agora);
        var respostas = await Promise.all([
          buscarJSON("https://api.bcb.gov.br/dados/serie/bcdata.sgs.1619" + faixa, 20000),
          buscarJSON("https://api.bcb.gov.br/dados/serie/bcdata.sgs.433" + faixa, 20000),
        ]);
        var salarios = serieBCB(respostas[0]);
        var ipca = serieBCB(respostas[1]);
        if (!salarios.length || !ipca.length) throw new Error("sem série");
        var atual = salarios[salarios.length - 1];

        function salarioHa(anos) {
          var alvo = new Date(atual.data.getFullYear() - anos,
            atual.data.getMonth(), 1);
          var achado = null;
          salarios.forEach(function (item) {
            if (item.data <= alvo) achado = item;
          });
          return achado;
        }
        function corrigido(item) {
          /* inflação do mês do salário antigo até o mês anterior ao atual */
          var fator = ipca.filter(function (m) {
            return m.data >= item.data && m.data < atual.data;
          }).reduce(function (acc, m) { return acc * (1 + m.valor / 100); }, 1);
          return item.valor * fator;
        }
        var linhas = [1, 5, 10].map(function (anos) {
          var antigo = salarioHa(anos);
          if (!antigo) return "";
          var valorCorrigido = corrigido(antigo);
          var real = (atual.valor / valorCorrigido - 1) * 100;
          return "<li>Há " + anos + (anos === 1 ? " ano" : " anos") + " (" +
            esc(mesAno(antigo.data)) + "): <strong>" + esc(brl(antigo.valor)) +
            "</strong> — corrigido pela inflação, seriam " +
            esc(brl(valorCorrigido)) + " hoje (" +
            (real >= 0 ? "ganho real de " : "perda real de ") +
            esc(pct(Math.abs(real), 1)) + ")</li>";
        }).filter(Boolean).join("");
        if (!linhas) throw new Error("sem histórico");
        cardSalario.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
          '<div class="big" style="font-size:26px">' + esc(brl(atual.valor)) + "</div>" +
          '<div class="detail">salário mínimo vigente em ' +
          esc(mesAno(atual.data)) + "</div>" +
          '<ul class="lista">' + linhas + "</ul>" +
          '<div class="detail">Correção pelo IPCA acumulado no período: mostra se o ' +
          "salário ganhou ou perdeu poder de compra. Fonte: Banco Central " +
          "(séries 1619 e 433).</div>";
      } catch (e) {
        aviso(cardSalario, rotulo, "Não consegui buscar o histórico do salário mínimo agora.");
      }
    })();

    /* ============================================================
       11 · Combustíveis (campo `combustiveis` do robô, fonte ANP)
       ============================================================ */
    (async function combustiveis() {
      var rotulo = "Combustíveis · preço médio nacional";
      try {
        var robo = await ctx.buscarRobo();
        var c = robo && robo.combustiveis && typeof robo.combustiveis === "object"
          ? robo.combustiveis : null;
        function preco(chave) {
          var v = c && c[chave] && typeof c[chave] === "object"
            ? numero(c[chave].preco) : numero(c && c[chave]);
          return v !== null && v > 0 ? v : null;
        }
        var gasolina = preco("gasolina"), etanol = preco("etanol"),
          diesel = preco("diesel");
        if (gasolina === null && etanol === null && diesel === null) {
          aviso(cardCombustiveis, rotulo,
            "O robô diário ainda não traz os preços dos combustíveis. Assim que " +
            "ele coletar a média nacional da ANP, ela aparece aqui.");
          return;
        }
        var maiorPreco = Math.max(gasolina || 0, etanol || 0, diesel || 0, 0.01);
        function linha(nome, valor) {
          return valor === null ? "" :
            '<li><span class="linha-dado"><strong>' + esc(nome) + "</strong>" +
            '<span class="valor">' + esc(brl(valor)) + "/litro</span></span>" +
            '<div class="barra-dado" aria-hidden="true"><i style="left:0;width:' +
            (valor / maiorPreco * 100).toFixed(1) + '%"></i></div></li>';
        }
        var relacao = gasolina !== null && etanol !== null
          ? " O etanol está a " + pct(etanol / gasolina * 100, 0) +
            " do preço da gasolina (abaixo de 70%, costuma compensar para carro flex)."
          : "";
        var data = dataBR(c.data);
        var fonte = String(c.fonte || "ANP").slice(0, 60);
        cardCombustiveis.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
          '<ul class="lista">' + linha("Gasolina", gasolina) +
          linha("Etanol", etanol) + linha("Diesel", diesel) + "</ul>" +
          '<div class="detail">Média nacional' + (data ? " de " + esc(data) : "") +
          " · fonte: " + esc(fonte) + "." + esc(relacao) + "</div>";
      } catch (e) {
        aviso(cardCombustiveis, rotulo, "Não consegui ler os combustíveis agora.");
      }
    })();

    /* ============================================================
       12 · Tabela FIPE (parallelum.com.br; só busca ao interagir)
       ============================================================ */
    (function fipe() {
      var rotulo = "Tabela FIPE · quanto vale o carro";
      var BASE = "https://parallelum.com.br/fipe/api/v1/carros";
      cardFipe.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div class="detail">Escolha marca, modelo e ano para ver o preço médio ' +
        "de referência. Nada é buscado até você tocar no botão.</div>" +
        '<button type="button" class="secundario" id="ex-fipe-carregar">Carregar marcas</button>' +
        '<div class="campos">' +
        '<label>Marca<select id="ex-fipe-marca" disabled>' +
        '<option value="">—</option></select></label>' +
        '<label>Modelo<select id="ex-fipe-modelo" disabled>' +
        '<option value="">—</option></select></label>' +
        '<label>Ano<select id="ex-fipe-ano" disabled>' +
        '<option value="">—</option></select></label></div>' +
        '<div class="big" id="ex-fipe-preco" style="font-size:26px"></div>' +
        '<div class="detail" id="ex-fipe-detalhe" aria-live="polite"></div>' +
        '<div class="detail">Fonte: Tabela FIPE, via Parallelum. É preço médio de ' +
        "referência, não o valor de uma venda específica.</div>";

      var botao = cardFipe.querySelector("#ex-fipe-carregar");
      var selMarca = cardFipe.querySelector("#ex-fipe-marca");
      var selModelo = cardFipe.querySelector("#ex-fipe-modelo");
      var selAno = cardFipe.querySelector("#ex-fipe-ano");
      var precoEl = cardFipe.querySelector("#ex-fipe-preco");
      var detalheEl = cardFipe.querySelector("#ex-fipe-detalhe");
      var modelosPorMarca = {};

      function preencher(select, itens, placeholder) {
        select.innerHTML = '<option value="">' + esc(placeholder) + "</option>" +
          itens.map(function (item) {
            return '<option value="' + esc(item.codigo) + '">' +
              esc(item.nome) + "</option>";
          }).join("");
        select.disabled = !itens.length;
      }
      function limparAbaixo(nivel) {
        if (nivel <= 1) preencher(selModelo, [], "—");
        if (nivel <= 2) preencher(selAno, [], "—");
        precoEl.textContent = "";
      }
      function codigoValido(v) { return /^\d{1,6}$/.test(v || ""); }

      botao.addEventListener("click", async function () {
        botao.disabled = true;
        detalheEl.textContent = "buscando marcas…";
        try {
          var marcas = await buscarJSON(BASE + "/marcas", 20000);
          var itens = (Array.isArray(marcas) ? marcas : []).map(function (m) {
            return codigoValido(String(m && m.codigo || "")) && m.nome
              ? { codigo: String(m.codigo), nome: String(m.nome).slice(0, 60) }
              : null;
          }).filter(Boolean).sort(function (a, b) {
            return a.nome.localeCompare(b.nome, "pt-BR");
          });
          if (!itens.length) throw new Error("sem marcas");
          preencher(selMarca, itens, "Escolha a marca");
          detalheEl.textContent = "";
          botao.textContent = "Marcas carregadas";
        } catch (e) {
          detalheEl.textContent = "Não consegui buscar as marcas agora. Tente de novo.";
          botao.disabled = false;
        }
      });

      selMarca.addEventListener("change", async function () {
        var marca = selMarca.value;
        limparAbaixo(1);
        if (!codigoValido(marca)) return;
        detalheEl.textContent = "buscando modelos…";
        try {
          var modelos = modelosPorMarca[marca];
          if (!modelos) {
            var d = await buscarJSON(BASE + "/marcas/" + marca + "/modelos", 25000);
            var lista = d && Array.isArray(d.modelos) ? d.modelos : [];
            modelos = lista.map(function (m) {
              return codigoValido(String(m && m.codigo || "")) && m.nome
                ? { codigo: String(m.codigo), nome: String(m.nome).slice(0, 90) }
                : null;
            }).filter(Boolean).sort(function (a, b) {
              return a.nome.localeCompare(b.nome, "pt-BR");
            });
            modelosPorMarca[marca] = modelos;
          }
          if (!modelos.length) throw new Error("sem modelos");
          preencher(selModelo, modelos, "Escolha o modelo");
          detalheEl.textContent = "";
        } catch (e) {
          detalheEl.textContent = "Não consegui buscar os modelos agora.";
        }
      });

      selModelo.addEventListener("change", async function () {
        var marca = selMarca.value, modelo = selModelo.value;
        limparAbaixo(2);
        if (!codigoValido(marca) || !codigoValido(modelo)) return;
        detalheEl.textContent = "buscando anos…";
        try {
          var anos = await buscarJSON(
            BASE + "/marcas/" + marca + "/modelos/" + modelo + "/anos", 20000);
          var itens = (Array.isArray(anos) ? anos : []).map(function (a) {
            return /^\d{4}-\d$/.test(String(a && a.codigo || "")) && a.nome
              ? { codigo: String(a.codigo), nome: String(a.nome).slice(0, 40) }
              : null;
          }).filter(Boolean);
          if (!itens.length) throw new Error("sem anos");
          preencher(selAno, itens, "Escolha o ano");
          detalheEl.textContent = "";
        } catch (e) {
          detalheEl.textContent = "Não consegui buscar os anos agora.";
        }
      });

      selAno.addEventListener("change", async function () {
        var marca = selMarca.value, modelo = selModelo.value, ano = selAno.value;
        precoEl.textContent = "";
        if (!codigoValido(marca) || !codigoValido(modelo) ||
            !/^\d{4}-\d$/.test(ano || "")) return;
        detalheEl.textContent = "buscando preço…";
        try {
          var d = await buscarJSON(BASE + "/marcas/" + marca + "/modelos/" +
            modelo + "/anos/" + ano, 20000);
          if (!d || !d.Valor) throw new Error("sem preço");
          precoEl.textContent = String(d.Valor).slice(0, 30);
          detalheEl.textContent =
            [d.Marca, d.Modelo, d.AnoModelo, d.Combustivel]
              .filter(Boolean).join(" · ") +
            (d.MesReferencia ? " · referência: " + d.MesReferencia : "") +
            (d.CodigoFipe ? " · código FIPE " + d.CodigoFipe : "") + ".";
        } catch (e) {
          detalheEl.textContent = "Não consegui buscar o preço agora.";
        }
      });
    })();
  }

  window.AresAbaDinheiro = { iniciar: iniciar };
})();
