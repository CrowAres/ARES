/* ================================================================
   Ares — aba Curiosidades, expansão "50 ideias" (ideias 41 a 44;
   a 40, aviões ao vivo, já existe e não é duplicada aqui):
     41 Vulcões ativos ....... campo do robô dados.vulcoes
     42 População ao vivo .... campo do robô dados.populacao
                               (base embutida rotulada se ausente)
     43 Quiz rápido .......... Open Trivia DB (em inglês, rotulado)
     44 Fato inútil do dia ... Useless Facts (em inglês, rotulado)

   Contrato (igual às outras abas da expansão):
     window.AresAbaCuriosidades = { iniciar(ctx) }
     ctx = { esc, urlSegura, brl, buscarJSON(url, ms),
             buscarRobo(), carregarBiblioteca, getPosicao,
             pedirLocalizacao, aoLocalizar(cb), secao }
   As subseções e cards são anexados em ctx.secao usando só as
   classes que já existem no index.html (h3.sub, div.grid,
   section.card[.wide], div.label, div.big, div.detail, ul.lista,
   div.campos, button.secundario). IDs com prefixo ex-.
   Paleta preto/branco/vermelho discreto, sem brilho (glow).

   Segurança: todo texto/URL vindo da rede ou do robô passa por
   esc() e urlSegura(). As entidades HTML do quiz são decodificadas
   via textarea (sem innerHTML cru) e escapadas na exibição.
   Cada card falha sozinho, com aviso e link da fonte.
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaCuriosidades) return;

  var iniciado = false;

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;

    var esc = ctx.esc;
    var urlSegura = ctx.urlSegura;
    var buscarJSON = ctx.buscarJSON;
    var secao = ctx.secao;

    /* ---------- utilidades ---------- */

    function dois(n) { return (n < 10 ? "0" : "") + n; }

    function hojeISO() {
      var d = new Date();
      return d.getFullYear() + "-" + dois(d.getMonth() + 1) + "-" + dois(d.getDate());
    }

    function lerCache(chave) {
      try {
        var bruto = JSON.parse(localStorage.getItem(chave) || "null");
        if (bruto && bruto.data === hojeISO() && bruto.item) return bruto.item;
      } catch (e) { /* sem armazenamento, sem problema */ }
      return null;
    }
    function gravarCache(chave, item) {
      try {
        localStorage.setItem(chave, JSON.stringify({ data: hojeISO(), item: item }));
      } catch (e) { /* idem */ }
    }

    function linkHTML(url, texto) {
      var u = urlSegura(url);
      if (u === "#") return esc(texto);
      return '<a href="' + esc(u) + '" target="_blank" rel="noopener" ' +
        'style="color:#a8a8a8">' + esc(texto) + "</a>";
    }

    function subsecao(titulo) {
      var h = document.createElement("h3");
      h.className = "sub";
      h.textContent = titulo;
      var grid = document.createElement("div");
      grid.className = "grid";
      secao.appendChild(h);
      secao.appendChild(grid);
      return grid;
    }

    function criarCard(grid, rotulo, idCorpo, largo) {
      var card = document.createElement("section");
      card.className = "card" + (largo ? " wide" : "");
      card.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div id="' + idCorpo + '"><div class="detail">buscando…</div></div>';
      grid.appendChild(card);
      return card.querySelector("#" + idCorpo);
    }

    function dataBR(valor) {
      var texto = String(valor || "");
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
      if (m) return m[3] + "/" + m[2] + "/" + m[1];
      var d = new Date(texto);
      if (!isNaN(d)) return d.toLocaleDateString("pt-BR");
      return texto;
    }

    function robo() {
      if (!ctx.buscarRobo) return Promise.resolve(null);
      try {
        return Promise.resolve(ctx.buscarRobo()).catch(function () { return null; });
      } catch (e) {
        return Promise.resolve(null);
      }
    }

    /* ============================================================
       41 · Vulcões ativos — campo do robô dados.vulcoes
       Formato esperado: [{ nome, pais, data, nivel }], dados do
       Smithsonian Global Volcanism Program (GVP). Sem o campo,
       aviso honesto em vez de lista inventada.
       ============================================================ */
    function carregarVulcoes(corpo) {
      corpo.innerHTML = '<div class="detail">consultando o robô diário…</div>';
      robo().then(function (dados) {
        var lista = dados && Array.isArray(dados.vulcoes) ? dados.vulcoes : null;
        if (!lista || !lista.length) {
          corpo.innerHTML =
            '<div class="detail">O robô diário ainda não traz os vulcões em ' +
            "atividade. O boletim oficial fica no " +
            linkHTML("https://volcano.si.edu", "Smithsonian GVP") + ".</div>" +
            '<div class="detail">Fonte prevista: Smithsonian Global ' +
            "Volcanism Program.</div>";
          return;
        }
        var ordenados = lista.slice().sort(function (a, b) {
          return String(b.data || "").localeCompare(String(a.data || ""));
        }).slice(0, 8);
        corpo.innerHTML = '<ul class="lista">' + ordenados.map(function (v) {
          var meta = [v.pais, v.data ? dataBR(v.data) : "",
            (v.nivel != null && v.nivel !== "") ? "nível " + v.nivel : ""]
            .filter(Boolean).join(" · ");
          return "<li><strong>" + esc(v.nome || "Vulcão sem nome") + "</strong>" +
            (meta ? '<div class="fonte">' + esc(meta) + "</div>" : "") + "</li>";
        }).join("") + "</ul>" +
          '<div class="detail">Erupções recentes registradas pelo ' +
          linkHTML("https://volcano.si.edu",
            "Smithsonian Global Volcanism Program (GVP)") +
          ", via robô diário.</div>";
      });
    }

    /* ============================================================
       42 · População do mundo ao vivo
       Campo do robô dados.populacao = { base, data_base,
       crescimento_por_segundo, fonte } (nascimentos_por_segundo é
       opcional). O contador anda localmente, 1x por segundo, a
       partir da base — sem rede. Pausa com a página oculta
       (visibilitychange) e não atualiza fora da aba, para não
       gastar bateria à toa.
       Sem o campo, usa a base embutida rotulada: estimativa da ONU
       (World Population Prospects 2024) de 8.231.613.070 pessoas
       em 1º de julho de 2025, crescendo ~69,6 milhões/ano
       (≈2,21/s; ~132 milhões de nascimentos/ano ≈ 4,18/s).
       ============================================================ */
    var POP_EMBUTIDA = {
      base: 8231613070,
      data_base: "2025-07-01T00:00:00Z",
      crescimento_por_segundo: 2.21,
      nascimentos_por_segundo: 4.18,
      fonte: "estimativa da ONU (World Population Prospects 2024), " +
        "base embutida de 1º de julho de 2025"
    };

    function montarPopulacao(corpo) {
      corpo.innerHTML = '<div class="detail">consultando o robô diário…</div>';
      robo().then(function (dados) {
        var p = dados && dados.populacao ? dados.populacao : null;
        var usandoRobo = !!(p && isFinite(Number(p.base)) &&
          isFinite(Number(p.crescimento_por_segundo)) &&
          !isNaN(new Date(p.data_base)));
        if (!usandoRobo) p = POP_EMBUTIDA;

        var base = Number(p.base);
        var baseEm = new Date(p.data_base).getTime();
        var crescimento = Number(p.crescimento_por_segundo);
        /* Nascimentos: campo do robô se houver; senão, proporção
           aproximada nascimentos/crescimento líquido (~132M/70M). */
        var nascimentos = isFinite(Number(p.nascimentos_por_segundo)) &&
          Number(p.nascimentos_por_segundo) > 0
          ? Number(p.nascimentos_por_segundo)
          : crescimento * 1.89;

        corpo.innerHTML =
          '<div class="big" id="ex-populacao-numero" ' +
          'style="font-size:clamp(26px,6vw,38px)">—</div>' +
          '<div class="numero-destaque" data-previa="visivel" id="ex-populacao-hoje"></div>' +
          '<div class="detail">Crescimento líquido estimado de ' +
          esc(crescimento.toLocaleString("pt-BR",
            { minimumFractionDigits: 2, maximumFractionDigits: 2 })) +
          " pessoas por segundo. Ninguém conta todo mundo em tempo real: " +
          "é a estimativa levada adiante segundo a segundo.</div>" +
          '<div class="detail">Fonte: ' + esc(p.fonte || "robô diário") +
          (usandoRobo ? " (via robô diário)" : "") + ".</div>";

        var numeroEl = corpo.querySelector("#ex-populacao-numero");
        var hojeEl = corpo.querySelector("#ex-populacao-hoje");
        var temporizador = null;

        function atualizar() {
          var agora = Date.now();
          var total = Math.floor(base + ((agora - baseEm) / 1000) * crescimento);
          numeroEl.textContent = total.toLocaleString("pt-BR");
          var meiaNoite = new Date();
          meiaNoite.setHours(0, 0, 0, 0);
          var nascidosHoje = Math.floor(
            ((agora - meiaNoite.getTime()) / 1000) * nascimentos);
          hojeEl.innerHTML = "<b>≈ " + nascidosHoje.toLocaleString("pt-BR") +
            "</b> nascimentos estimados hoje";
        }

        function ligar() {
          if (temporizador || document.hidden) return;
          atualizar();
          temporizador = setInterval(function () {
            /* Fora da aba (seção escondida) não mexe no DOM. */
            if (secao.hidden) return;
            atualizar();
          }, 1000);
        }
        function desligar() {
          if (temporizador) {
            clearInterval(temporizador);
            temporizador = null;
          }
        }

        document.addEventListener("visibilitychange", function () {
          if (document.hidden) desligar();
          else ligar();
        });
        ligar();
      });
    }

    /* ============================================================
       43 · Quiz rápido — Open Trivia DB (em inglês, rotulado)
       Entidades HTML decodificadas com textarea (o texto decodificado
       nunca entra como HTML: vai escapado/textContent). Acerto/erro
       imediato, placar da sessão e botão de próxima. A API pede no
       máximo 1 requisição a cada 5s por IP: o botão respeita isso.
       ============================================================ */
    function decodificar(texto) {
      var area = document.createElement("textarea");
      area.innerHTML = String(texto == null ? "" : texto);
      return area.value;
    }

    function montarQuiz(corpo) {
      var placar = { acertos: 0, total: 0 };
      var ultimaBusca = 0;

      corpo.innerHTML =
        '<div id="ex-quiz-area"><div class="detail">preparando a pergunta…</div></div>' +
        '<div class="detail" id="ex-quiz-placar"></div>' +
        '<div class="detail">Perguntas em inglês. Fonte: ' +
        linkHTML("https://opentdb.com", "Open Trivia DB") +
        " (CC BY-SA 4.0).</div>";
      var area = corpo.querySelector("#ex-quiz-area");
      var placarEl = corpo.querySelector("#ex-quiz-placar");

      function mostrarPlacar() {
        placarEl.textContent = placar.total
          ? "Placar desta visita: " + placar.acertos + " de " + placar.total +
            (placar.total === 1 ? " pergunta." : " perguntas.")
          : "";
      }

      function buscarPergunta() {
        var espera = 5000 - (Date.now() - ultimaBusca);
        if (espera > 0) {
          area.innerHTML = '<div class="detail">Um instante — a fonte pede ' +
            "uma pausa curta entre perguntas…</div>";
          setTimeout(buscarPergunta, espera + 100);
          return;
        }
        ultimaBusca = Date.now();
        area.innerHTML = '<div class="detail">buscando pergunta…</div>';
        buscarJSON("https://opentdb.com/api.php?amount=1&type=multiple", 20000)
          .then(function (d) {
            var q = d && d.results && d.results[0];
            if (!q) throw new Error("vazio");
            desenharPergunta(q);
          })
          .catch(function () {
            area.innerHTML = '<div class="detail">Não deu para buscar a ' +
              "pergunta agora.</div>" +
              '<button type="button" class="secundario" id="ex-quiz-repetir" ' +
              'style="margin-left:0">Tentar de novo</button>';
            var botao = area.querySelector("#ex-quiz-repetir");
            if (botao) botao.addEventListener("click", buscarPergunta);
          });
      }

      function desenharPergunta(q) {
        var dificuldades = { easy: "fácil", medium: "média", hard: "difícil" };
        var correta = decodificar(q.correct_answer);
        var opcoes = (q.incorrect_answers || []).map(decodificar);
        opcoes.push(correta);
        /* embaralha (Fisher-Yates) */
        for (var i = opcoes.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = opcoes[i]; opcoes[i] = opcoes[j]; opcoes[j] = tmp;
        }
        var meta = [decodificar(q.category),
          dificuldades[q.difficulty] ? "dificuldade " + dificuldades[q.difficulty] : ""]
          .filter(Boolean).join(" · ");

        area.innerHTML =
          (meta ? '<div class="detail">' + esc(meta) + "</div>" : "") +
          '<div class="detail" style="font-size:17px;color:#ffffff;line-height:1.5">' +
          esc(decodificar(q.question)) + "</div>" +
          '<div id="ex-quiz-opcoes" style="display:grid;gap:8px;margin-top:12px">' +
          opcoes.map(function (opcao, idx) {
            return '<button type="button" class="secundario" data-idx="' + idx +
              '" style="margin:0;text-align:left;border-radius:12px">' +
              esc(opcao) + "</button>";
          }).join("") + "</div>" +
          '<div class="detail" id="ex-quiz-retorno" aria-live="polite"></div>';

        var retorno = area.querySelector("#ex-quiz-retorno");
        var botoes = area.querySelectorAll("#ex-quiz-opcoes button");
        botoes.forEach(function (botao) {
          botao.addEventListener("click", function () {
            var escolhida = opcoes[Number(botao.dataset.idx)];
            var acertou = escolhida === correta;
            placar.total++;
            if (acertou) placar.acertos++;
            botoes.forEach(function (b) {
              b.disabled = true;
              var texto = opcoes[Number(b.dataset.idx)];
              if (texto === correta) {
                b.style.borderColor = "#ffffff";
                b.style.color = "#ffffff";
              } else if (b === botao) {
                b.style.borderColor = "#e11d2e";
                b.style.color = "#e11d2e";
              } else {
                b.style.opacity = ".55";
              }
            });
            retorno.innerHTML = (acertou
              ? "Acertou. ⛧"
              : "Não foi dessa vez — a resposta era: " + esc(correta)) +
              '<br><button type="button" id="ex-quiz-proxima">Próxima pergunta</button>';
            mostrarPlacar();
            var proxima = retorno.querySelector("#ex-quiz-proxima");
            if (proxima) proxima.addEventListener("click", buscarPergunta);
          });
        });
      }

      buscarPergunta();
    }

    /* ============================================================
       44 · Fato inútil do dia — Useless Facts (em inglês)
       O endpoint /today já é o fato do dia; ainda assim fica em
       cache do dia para não refazer a busca ao reabrir o app.
       "Outro fato" usa /random e não apaga o fato do dia.
       ============================================================ */
    function desenharFato(corpo, fato, doDia) {
      corpo.innerHTML =
        '<div class="detail" style="font-size:17px;color:#ffffff;line-height:1.55">' +
        esc(fato.texto) + "</div>" +
        '<div class="detail">' + (doDia ? "Fato do dia" : "Fato sorteado agora") +
        ", em inglês." +
        (fato.fonteUrl ? " " + linkHTML(fato.fonteUrl, "Fonte original") + "." : "") +
        "</div>" +
        '<button type="button" class="secundario" id="ex-fato-outro" ' +
        'style="margin-left:0">Outro fato</button>' +
        (doDia ? "" : '<button type="button" class="secundario" ' +
          'id="ex-fato-voltar">Voltar ao fato do dia</button>') +
        '<div class="detail">Fonte: ' +
        linkHTML("https://uselessfacts.jsph.pl", "Useless Facts") + ".</div>";
      var outro = corpo.querySelector("#ex-fato-outro");
      if (outro) outro.addEventListener("click", function () {
        buscarFato(corpo, false);
      });
      var voltar = corpo.querySelector("#ex-fato-voltar");
      if (voltar) voltar.addEventListener("click", function () {
        var cache = lerCache("ares-ex-fato-dia");
        if (cache) desenharFato(corpo, cache, true);
        else buscarFato(corpo, true);
      });
    }

    function buscarFato(corpo, doDia) {
      corpo.innerHTML = '<div class="detail">buscando um fato inútil…</div>';
      var url = "https://uselessfacts.jsph.pl/api/v2/facts/" +
        (doDia ? "today" : "random") + "?language=en";
      buscarJSON(url, 20000).then(function (d) {
        if (!d || !d.text) throw new Error("vazio");
        var fato = {
          texto: String(d.text),
          fonteUrl: String(d.source_url || "")
        };
        if (doDia) gravarCache("ares-ex-fato-dia", fato);
        desenharFato(corpo, fato, doDia);
      }).catch(function () {
        corpo.innerHTML = '<div class="detail">Não deu para buscar o fato ' +
          "agora. " + linkHTML("https://uselessfacts.jsph.pl", "Useless Facts") +
          "</div>" +
          '<button type="button" class="secundario" id="ex-fato-repetir" ' +
          'style="margin-left:0">Tentar de novo</button>';
        var botao = corpo.querySelector("#ex-fato-repetir");
        if (botao) botao.addEventListener("click", function () {
          buscarFato(corpo, doDia);
        });
      });
    }

    function carregarFato(corpo) {
      var cache = lerCache("ares-ex-fato-dia");
      if (cache) desenharFato(corpo, cache, true);
      else buscarFato(corpo, true);
    }

    /* ---------- montagem ---------- */
    var gridPlaneta = subsecao("Planeta e gente");
    carregarVulcoes(criarCard(gridPlaneta, "Vulcões em atividade",
      "ex-vulcoes-corpo", false));
    montarPopulacao(criarCard(gridPlaneta, "População do mundo — ao vivo",
      "ex-populacao-corpo", false));

    var gridDistrair = subsecao("Para distrair");
    montarQuiz(criarCard(gridDistrair, "Quiz rápido (em inglês)",
      "ex-quiz-corpo", false));
    carregarFato(criarCard(gridDistrair, "Fato inútil do dia (em inglês)",
      "ex-fato-corpo", false));
  }

  window.AresAbaCuriosidades = { iniciar: iniciar };
})();
