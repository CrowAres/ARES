/* Ares — LOTE 3 · Cultura: jogos locais/offline (sudoku diário com
   solução única, forca, termo, cruzadas geradas, velha minimax,
   memória, campo minado, 2048, cobrinha, blackjack fictício,
   paciência simplificada) + horóscopo/numerologia/tarô rotulados
   como tradição/entretenimento, sem base científica (tarô
   Rider-Waite domínio público, cartas em CSS/texto). Recordes só
   no localStorage. Contrato: window.AresExtraLote3Cultura =
   { iniciar(ctx) } 1x ao abrir a aba; anexa h2.sub + div.grid em
   ctx.secao. Sem rede/CSP novo. PRÉVIAS: card compacto + Abrir;
   jogo só inicializa na 1ª expansão, recolher pausa timers. Se
   window.AresPrevia.registrar existir, registramos ganchos
   idempotentes; o botão próprio é quem alterna. */
(function () {
  "use strict";
  if (window.AresExtraLote3Cultura) return;
  var iniciado = false;

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;
    var esc = ctx.esc || function (s) { return String(s == null ? "" : s); };

    if (!document.getElementById("l3c-estilo")) {
      var st = document.createElement("style");
      st.id = "l3c-estilo";
      st.textContent =
        ".l3c .completo{margin-top:12px}.l3c .completo[hidden]{display:none}" +
        ".l3c .l3c-abrir{margin-top:12px}" +
        ".l3c .aviso{color:#9a9a9a;font-size:12.5px;line-height:1.5;margin-top:10px}" +
        ".l3c .botoes{display:flex;gap:8px;flex-wrap:wrap;align-items:center}" +
        ".l3c .botoes button{margin-top:12px}" +
        ".l3c .botoes button.secundario{margin-left:0}" +
        ".l3c .placar{font-size:14px;color:#cfcfcf;margin-top:10px;line-height:1.6}" +
        ".l3c .placar b{color:#fff}" +
        ".l3c .tabuleiro{display:grid;gap:3px;margin:14px auto 0;max-width:420px}" +
        ".l3c .casa{margin:0;padding:0;border-radius:8px;background:#141414;" +
        "border:1px solid rgba(255,255,255,.16);color:#f2f2f2;font-weight:800;" +
        "box-shadow:none;display:grid;place-items:center;aspect-ratio:1;" +
        "font-size:clamp(15px,4.5vw,22px);min-width:0}" +
        ".l3c .casa:hover{filter:brightness(1.6);box-shadow:none}" +
        ".l3c .casa:disabled{opacity:1;cursor:default}" +
        ".l3c .teclado{display:grid;gap:5px;margin-top:12px}" +
        ".l3c .teclado .fileira{display:flex;gap:5px;justify-content:center}" +
        ".l3c .tecla{margin:0;padding:10px 0;flex:1;max-width:44px;border-radius:8px;" +
        "background:#1c1c1c;border:1px solid rgba(255,255,255,.18);color:#f2f2f2;" +
        "font-weight:700;box-shadow:none;font-size:14px}" +
        ".l3c .tecla:hover{filter:brightness(1.5);box-shadow:none}" +
        ".l3c .tecla:disabled{opacity:.35;cursor:default}" +
        ".l3c .tecla.certa{background:#e11d2e;color:#fff;border-color:#e11d2e}" +
        ".l3c .tecla.presente{background:#f2f2f2;color:#111;border-color:#f2f2f2}" +
        ".l3c .tecla.ausente{opacity:.3}" +
        ".l3c canvas.jogo{display:block;margin:14px auto 0;width:min(100%,340px);" +
        "aspect-ratio:1;background:#0a0a0a;border:1px solid rgba(255,255,255,.18);" +
        "border-radius:12px;touch-action:none}" +
        ".l3c .dpad{display:grid;grid-template-columns:repeat(3,56px);gap:6px;" +
        "justify-content:center;margin-top:12px}" +
        ".l3c .dpad button{margin:0;padding:12px 0;border-radius:10px}" +
        ".l3c .carta-jogo{display:inline-grid;place-items:center;width:52px;height:74px;" +
        "border:1px solid rgba(255,255,255,.35);border-radius:8px;background:#111;" +
        "color:#f2f2f2;font-weight:800;font-size:17px;margin:0 4px 4px 0;vertical-align:top}" +
        ".l3c .carta-jogo.vermelha{color:#e11d2e}" +
        ".l3c .carta-jogo.verso{background:repeating-linear-gradient(45deg,#1c1c1c 0 6px,#2c2c2c 6px 12px);" +
        "color:#9a9a9a}" +
        ".l3c .carta-jogo.sel{border-color:#e11d2e;outline:2px solid #e11d2e}" +
        ".l3c .carta-taro{display:inline-grid;place-items:center;width:118px;min-height:178px;" +
        "border:1px solid rgba(255,255,255,.4);border-radius:12px;background:#0d0d0d;" +
        "margin:0 8px 8px 0;padding:10px;text-align:center;vertical-align:top}" +
        ".l3c .carta-taro .simbolo{font-size:40px;color:#e11d2e;line-height:1.1}" +
        ".l3c .carta-taro .nome{font-weight:800;color:#fff;font-size:14px;margin-top:6px}" +
        ".l3c .carta-taro.invertida .simbolo{transform:rotate(180deg)}" +
        ".l3c input.cruzada{padding:0;text-align:center;font-weight:800;text-transform:uppercase;" +
        "aspect-ratio:1;border-radius:4px;font-size:15px}" +
        ".l3c input.cruzada.errada{border-color:#e11d2e;color:#e11d2e}" +
        ".l3c input.cruzada.certa{border-color:rgba(255,255,255,.6);color:#fff}" +
        ".l3c .pilhas{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:12px}" +
        ".l3c .coluna-paciencia{display:flex;flex-direction:column;min-height:60px}" +
        ".l3c .coluna-paciencia .carta-jogo{width:100%;height:56px;margin:0;font-size:14px;" +
        "cursor:pointer;padding:0}" +
        ".l3c .coluna-paciencia .carta-jogo + .carta-jogo{margin-top:-34px}" +
        ".l3c .vazia{border:1px dashed rgba(255,255,255,.25);border-radius:8px;" +
        "height:56px;display:grid;place-items:center;color:#9a9a9a;font-size:12px;" +
        "background:transparent;width:100%;margin:0;padding:0;box-shadow:none}";
      document.head.appendChild(st);
    }

    var titulo = document.createElement("h2");
    titulo.className = "sub";
    titulo.textContent = "Jogos e tradição";
    ctx.secao.appendChild(titulo);
    var grade = document.createElement("div");
    grade.className = "grid";
    ctx.secao.appendChild(grade);

    function secaoVisivel() {
      return !document.hidden &&
        !(ctx.secao.closest && ctx.secao.closest("[hidden]"));
    }
    function previa(rotulo, resumo, largo, aoExpandir, aoRecolher) {
      var card = document.createElement("section");
      card.className = "card l3c" + (largo ? " wide" : "");
      card.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div class="detail">' + esc(resumo) + "</div>" +
        '<div class="completo" data-previa="oculto"></div>';
      grade.appendChild(card);
      var corpo = card.querySelector(".completo");
      var jaIniciou = false;
      function expandir() {
        if (aoExpandir) aoExpandir(corpo, !jaIniciou);
        jaIniciou = true;
      }
      function recolher() { if (aoRecolher) aoRecolher(corpo); }
      /* mecanismo generico do Lote 1: injeta estrela + Abrir/Fechar,
         mostra so label+resumo na previa e chama os ganchos */
      var mecanismo = (ctx && ctx.previa) || window.AresPrevia;
      if (mecanismo && typeof mecanismo.registrar === "function") {
        try {
          mecanismo.registrar(card, { aoExpandir: expandir, aoRecolher: recolher });
          return corpo;
        } catch (e) { /* cai para o botao proprio */ }
      }
      /* reserva sem mecanismo: botao proprio Abrir/Recolher */
      corpo.hidden = true;
      var botao = document.createElement("button");
      botao.type = "button";
      botao.className = "l3c-abrir";
      botao.textContent = "Abrir";
      botao.setAttribute("aria-expanded", "false");
      card.insertBefore(botao, corpo);
      var aberto = false;
      botao.addEventListener("click", function () {
        aberto = !aberto;
        corpo.hidden = !aberto;
        botao.textContent = aberto ? "Recolher" : "Abrir";
        botao.setAttribute("aria-expanded", String(aberto));
        if (aberto) expandir(); else recolher();
      });
      return corpo;
    }

    /* ---------- utilidades de jogo ---------- */
    function hashTexto(s) {
      var h = 2166136261;
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }
    function rngSemente(semente) { /* mulberry32 */
      var a = semente >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function hojeISO() {
      var d = new Date();
      return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) +
        "-" + ("0" + d.getDate()).slice(-2);
    }
    function embaralhar(lista, rng) {
      var r = rng || Math.random;
      for (var i = lista.length - 1; i > 0; i--) {
        var j = Math.floor(r() * (i + 1)), t = lista[i];
        lista[i] = lista[j]; lista[j] = t;
      }
      return lista;
    }
    function lerLocal(chave, padrao) {
      try {
        var v = JSON.parse(localStorage.getItem(chave) || "null");
        return v === null ? padrao : v;
      } catch (e) { return padrao; }
    }
    function gravarLocal(chave, valor) {
      try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) {}
    }
    function temporizador(ms, tick) {
      var id = null;
      return {
        ligar: function () {
          if (id !== null) return;
          id = setInterval(function () { if (secaoVisivel()) tick(); }, ms);
        },
        desligar: function () { if (id !== null) { clearInterval(id); id = null; } }
      };
    }
    function fmtTempo(seg) {
      return ("0" + Math.floor(seg / 60)).slice(-2) + ":" +
        ("0" + (seg % 60)).slice(-2);
    }

    /* 1 · Sudoku diário (solução única verificada ao gerar) */
    var pausarSudoku = null, retomarSudoku = null;
    previa("Sudoku do dia",
      "Um sudoku novo por dia, com solução única garantida. Progresso salvo no aparelho; dá para jogar outro depois.",
      true, function (corpo, primeira) {
        if (!primeira) { if (retomarSudoku) retomarSudoku(); return; }
        corpo.innerHTML =
          '<div class="tabuleiro" style="grid-template-columns:repeat(9,1fr);max-width:400px" ' +
          'role="grid" aria-label="Sudoku"></div>' +
          '<div class="teclado"><div class="fileira">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) {
            return '<button type="button" class="tecla" data-n="' + n + '">' + n + "</button>";
          }).join("") +
          '<button type="button" class="tecla" data-n="0" aria-label="Apagar">×</button>' +
          "</div></div>" +
          '<div class="placar l3c-sudoku-status"></div>' +
          '<div class="botoes"><button type="button" class="secundario l3c-sudoku-dica">Dica</button>' +
          '<button type="button" class="secundario l3c-sudoku-novo">Novo jogo (aleatório)</button></div>' +
          '<div class="aviso">Toque numa casa e depois no número. Número errado ' +
          "fica vermelho e conta erro; a dica preenche uma casa certa. O relógio " +
          "pausa ao recolher ou sair da aba.</div>";
        var tab = corpo.querySelector(".tabuleiro");
        var status = corpo.querySelector(".l3c-sudoku-status");
        var jogo = null, selecionada = -1, rodando = true;
        var relogio = temporizador(1000, function () {
          if (jogo && rodando && !jogo.fim) { jogo.segundos++; salvar(); mostrarStatus(); }
        });
        pausarSudoku = function () { relogio.desligar(); };
        retomarSudoku = function () { if (jogo && !jogo.fim) relogio.ligar(); };
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) relogio.desligar();
        });

        function solucaoCompleta(rng) {
          /* padrão válido + permutações que preservam as regras */
          var base = [];
          for (var r = 0; r < 9; r++) {
            base.push([]);
            for (var c = 0; c < 9; c++) {
              base[r].push((r * 3 + Math.floor(r / 3) + c) % 9 + 1);
            }
          }
          var digitos = embaralhar([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
          function ordemGrupos() {
            var grupos = embaralhar([0, 1, 2], rng), ordem = [];
            grupos.forEach(function (g) {
              embaralhar([0, 1, 2], rng).forEach(function (i) { ordem.push(g * 3 + i); });
            });
            return ordem;
          }
          var linhas = ordemGrupos(), colunas = ordemGrupos();
          var saida = [];
          linhas.forEach(function (r) {
            colunas.forEach(function (c) { saida.push(digitos[base[r][c] - 1]); });
          });
          if (rng() < 0.5) { /* transpor também preserva */
            var t = [];
            for (var i = 0; i < 81; i++) t.push(saida[(i % 9) * 9 + Math.floor(i / 9)]);
            saida = t;
          }
          return saida;
        }
        function contarSolucoes(gradeAtual, limite) {
          var g = gradeAtual.slice(), achadas = 0;
          function valido(pos, n) {
            var r = Math.floor(pos / 9), c = pos % 9;
            for (var i = 0; i < 9; i++) {
              if (g[r * 9 + i] === n || g[i * 9 + c] === n) return false;
            }
            var br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
            for (var dr = 0; dr < 3; dr++) for (var dc = 0; dc < 3; dc++) {
              if (g[(br + dr) * 9 + bc + dc] === n) return false;
            }
            return true;
          }
          (function resolver() {
            if (achadas >= limite) return;
            /* casa vazia com menos candidatos: poda muito mais rapido */
            var pos = -1, candidatos = null;
            for (var i = 0; i < 81; i++) {
              if (g[i]) continue;
              var lista = [];
              for (var n = 1; n <= 9; n++) if (valido(i, n)) lista.push(n);
              if (!lista.length) return;
              if (!candidatos || lista.length < candidatos.length) {
                pos = i; candidatos = lista;
                if (lista.length === 1) break;
              }
            }
            if (pos < 0) { achadas++; return; }
            for (var k = 0; k < candidatos.length; k++) {
              g[pos] = candidatos[k]; resolver(); g[pos] = 0;
              if (achadas >= limite) return;
            }
          })();
          return achadas;
        }
        function gerar(semente) {
          var rng = rngSemente(semente);
          var solucao = solucaoCompleta(rng);
          var puzzle = solucao.slice();
          var ordem = embaralhar(Array.from({ length: 81 }, function (_, i) { return i; }), rng);
          var removidas = 0;
          for (var k = 0; k < ordem.length && removidas < 46; k++) {
            var pos = ordem[k], guardado = puzzle[pos];
            puzzle[pos] = 0;
            if (contarSolucoes(puzzle, 2) !== 1) puzzle[pos] = guardado;
            else removidas++;
          }
          return { puzzle: puzzle, solucao: solucao };
        }
        function salvar() {
          if (jogo && jogo.diario) gravarLocal("ares-l3-sudoku", jogo);
        }
        function mostrarStatus() {
          status.innerHTML = (jogo.diario ? "Sudoku de hoje" : "Jogo aleatório") +
            " · tempo <b>" + fmtTempo(jogo.segundos) + "</b> · erros <b>" +
            jogo.erros + "</b> · dicas <b>" + jogo.dicas + "</b>" +
            (jogo.fim ? " · <b>completou!</b>" : "");
        }
        function desenhar() {
          tab.innerHTML = jogo.atual.map(function (n, i) {
            var fixo = jogo.puzzle[i] !== 0;
            var errado = n !== 0 && n !== jogo.solucao[i];
            var borda = "";
            if (i % 9 === 2 || i % 9 === 5) borda += "border-right:2px solid rgba(255,255,255,.45);";
            if (Math.floor(i / 9) === 2 || Math.floor(i / 9) === 5) {
              borda += "border-bottom:2px solid rgba(255,255,255,.45);";
            }
            return '<button type="button" class="casa" data-i="' + i + '" style="' + borda +
              (i === selecionada ? "outline:2px solid #e11d2e;" : "") +
              (fixo ? "color:#fff;background:#1e1e1e;" : "color:#bdbdbd;") +
              (errado ? "color:#e11d2e;" : "") + '">' + (n || "") + "</button>";
          }).join("");
          tab.querySelectorAll(".casa").forEach(function (b) {
            b.addEventListener("click", function () {
              selecionada = +b.dataset.i;
              desenhar();
            });
          });
          mostrarStatus();
        }
        function comecar(semente, diario) {
          var g = gerar(semente);
          jogo = { data: hojeISO(), diario: diario, puzzle: g.puzzle,
                   solucao: g.solucao, atual: g.puzzle.slice(),
                   erros: 0, dicas: 0, segundos: 0, fim: false };
          selecionada = -1;
          salvar(); desenhar();
          relogio.ligar();
        }
        corpo.querySelectorAll(".tecla[data-n]").forEach(function (b) {
          b.addEventListener("click", function () {
            if (!jogo || jogo.fim || selecionada < 0) return;
            if (jogo.puzzle[selecionada] !== 0) return;
            var n = +b.dataset.n;
            jogo.atual[selecionada] = n;
            if (n !== 0 && n !== jogo.solucao[selecionada]) jogo.erros++;
            if (jogo.atual.every(function (v, i) { return v === jogo.solucao[i]; })) {
              jogo.fim = true;
            }
            salvar(); desenhar();
          });
        });
        corpo.querySelector(".l3c-sudoku-dica").addEventListener("click", function () {
          if (!jogo || jogo.fim) return;
          var vazias = [];
          jogo.atual.forEach(function (v, i) {
            if (v !== jogo.solucao[i]) vazias.push(i);
          });
          if (!vazias.length) return;
          var pos = vazias[Math.floor(Math.random() * vazias.length)];
          jogo.atual[pos] = jogo.solucao[pos];
          jogo.dicas++;
          selecionada = pos;
          if (jogo.atual.every(function (v, i) { return v === jogo.solucao[i]; })) jogo.fim = true;
          salvar(); desenhar();
        });
        corpo.querySelector(".l3c-sudoku-novo").addEventListener("click", function () {
          comecar(Math.floor(Math.random() * 4294967295), false);
        });
        var salvo = lerLocal("ares-l3-sudoku", null);
        if (salvo && salvo.data === hojeISO() && salvo.diario &&
            Array.isArray(salvo.atual) && salvo.atual.length === 81) {
          jogo = salvo;
          desenhar();
          relogio.ligar();
        } else {
          comecar(hashTexto(hojeISO() + "|sudoku"), true);
        }
      }, function () { if (pausarSudoku) pausarSudoku(); });

    /* 2 · Forca em português */
    var PALAVRAS_FORCA = ("ABACAXI|fruta;BANANA|fruta;MORANGO|fruta;LARANJA|fruta;" +
      "CACHORRO|animal;GATO|animal;ELEFANTE|animal;BORBOLETA|animal;TARTARUGA|animal;" +
      "COMPUTADOR|tecnologia;TELEFONE|tecnologia;INTERNET|tecnologia;BICICLETA|transporte;" +
      "AVIAO|transporte;TREM|transporte;BARCO|transporte;ESCOLA|lugar;BIBLIOTECA|lugar;" +
      "MONTANHA|natureza;FLORESTA|natureza;OCEANO|natureza;ESTRELA|céu;PLANETA|céu;" +
      "GALAXIA|céu;COMETA|céu;CHOCOLATE|comida;FEIJOADA|comida;BRIGADEIRO|comida;" +
      "PIPOCA|comida;GUITARRA|música;VIOLAO|música;PIANO|música;TAMBOR|música;" +
      "FUTEBOL|esporte;NATACAO|esporte;CORRIDA|esporte;XADREZ|jogo;DOMINO|jogo;" +
      "AMIZADE|sentimento;CORAGEM|sentimento;ALEGRIA|sentimento;SAUDADE|sentimento;" +
      "JANELA|casa;CADEIRA|casa;GELADEIRA|casa;TRAVESSEIRO|casa;CHUVEIRO|casa;" +
      "ARCOIRIS|natureza;TEMPESTADE|natureza;AMANHECER|natureza;ENTARDECER|natureza;" +
      "BRASIL|país;PORTUGAL|país;ARGENTINA|país;AMAZONIA|região;NORDESTE|região;" +
      "CARNAVAL|festa;ANIVERSARIO|festa;FORMATURA|festa;CASAMENTO|festa;" +
      "BIBLIOTECA|lugar;MERCADO|lugar;HOSPITAL|lugar;FARMACIA|lugar;PADARIA|lugar;" +
      "ELETRICIDADE|ciência;GRAVIDADE|ciência;OXIGENIO|ciência;MOLECULA|ciência")
      .split(";").map(function (p) { var x = p.split("|"); return { palavra: x[0], dica: x[1] }; });
    previa("Forca",
      "Descubra a palavra em português antes de completar o desenho. Dica de categoria em cada rodada.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<svg viewBox="0 0 160 170" style="width:160px;height:170px;display:block;margin:8px auto 0" ' +
          'aria-label="Desenho da forca"></svg>' +
          '<div class="destaque l3c-forca-palavra" style="text-align:center;letter-spacing:.35em;font-size:30px"></div>' +
          '<div class="placar l3c-forca-status" style="text-align:center"></div>' +
          '<div class="teclado"></div>' +
          '<div class="botoes"><button type="button" class="l3c-forca-nova">Nova palavra</button></div>';
        var svg = corpo.querySelector("svg");
        var elPalavra = corpo.querySelector(".l3c-forca-palavra");
        var status = corpo.querySelector(".l3c-forca-status");
        var teclado = corpo.querySelector(".teclado");
        var jogo = null;
        var placar = lerLocal("ares-l3-forca", { vitorias: 0, derrotas: 0 });
        var partes = [
          '<line x1="20" y1="160" x2="90" y2="160" stroke="#f2f2f2" stroke-width="4"/>',
          '<line x1="40" y1="160" x2="40" y2="15" stroke="#f2f2f2" stroke-width="4"/>',
          '<line x1="40" y1="15" x2="110" y2="15" stroke="#f2f2f2" stroke-width="4"/>',
          '<line x1="110" y1="15" x2="110" y2="38" stroke="#e11d2e" stroke-width="3"/>',
          '<circle cx="110" cy="52" r="14" fill="none" stroke="#f2f2f2" stroke-width="3"/>',
          '<line x1="110" y1="66" x2="110" y2="108" stroke="#f2f2f2" stroke-width="3"/>',
          '<line x1="110" y1="78" x2="88" y2="96" stroke="#f2f2f2" stroke-width="3"/>',
          '<line x1="110" y1="78" x2="132" y2="96" stroke="#f2f2f2" stroke-width="3"/>',
          '<line x1="110" y1="108" x2="92" y2="136" stroke="#f2f2f2" stroke-width="3"/>',
          '<line x1="110" y1="108" x2="128" y2="136" stroke="#f2f2f2" stroke-width="3"/>'
        ];
        var MAX_ERROS = 6; /* cabeça, tronco, 2 braços, 2 pernas */
        function desenhar() {
          var mostrar = 4 + jogo.erros; /* forca sempre visível */
          svg.innerHTML = partes.slice(0, mostrar).join("");
          elPalavra.textContent = jogo.palavra.split("").map(function (letra) {
            return jogo.usadas.indexOf(letra) >= 0 || jogo.fim ? letra : "_";
          }).join("");
          status.innerHTML = "Dica: <b>" + esc(jogo.dica) + "</b> · erros " +
            jogo.erros + "/" + MAX_ERROS + " · vitórias " + placar.vitorias +
            " · derrotas " + placar.derrotas +
            (jogo.fim ? (jogo.venceu ? " · <b>você venceu!</b>"
              : " · <b>era " + esc(jogo.palavra) + "</b>") : "");
          teclado.innerHTML = ["ABCDEFGHIJKLM", "NOPQRSTUVWXYZ"].map(function (fileira) {
            return '<div class="fileira">' + fileira.split("").map(function (letra) {
              var usada = jogo.usadas.indexOf(letra) >= 0;
              var certa = usada && jogo.palavra.indexOf(letra) >= 0;
              return '<button type="button" class="tecla' +
                (certa ? " certa" : usada ? " ausente" : "") + '" data-letra="' +
                letra + '"' + (usada || jogo.fim ? " disabled" : "") + ">" + letra + "</button>";
            }).join("") + "</div>";
          }).join("");
          teclado.querySelectorAll(".tecla").forEach(function (b) {
            b.addEventListener("click", function () { chutar(b.dataset.letra); });
          });
        }
        function chutar(letra) {
          if (jogo.fim || jogo.usadas.indexOf(letra) >= 0) return;
          jogo.usadas.push(letra);
          if (jogo.palavra.indexOf(letra) < 0) jogo.erros++;
          var completa = jogo.palavra.split("").every(function (l) {
            return jogo.usadas.indexOf(l) >= 0;
          });
          if (completa) {
            jogo.fim = true; jogo.venceu = true; placar.vitorias++;
            gravarLocal("ares-l3-forca", placar);
          } else if (jogo.erros >= MAX_ERROS) {
            jogo.fim = true; jogo.venceu = false; placar.derrotas++;
            gravarLocal("ares-l3-forca", placar);
          }
          desenhar();
        }
        function nova() {
          var sorteada = PALAVRAS_FORCA[Math.floor(Math.random() * PALAVRAS_FORCA.length)];
          jogo = { palavra: sorteada.palavra, dica: sorteada.dica,
                   usadas: [], erros: 0, fim: false, venceu: false };
          desenhar();
        }
        corpo.querySelector(".l3c-forca-nova").addEventListener("click", nova);
        nova();
      });

    /* 3 · Termo (5 letras, palavra do dia) */
    var PALAVRAS_TERMO = ("ABRIR ACESO ACIMA ADUBO AGORA AGUDO AJUDA ALGUM ALMAS ALTAR AMIGO AMPLA " +
      "ANTES AREIA ARMAS ARROZ ASSIM ATLAS AVIAO BAIXO BALAO BANCO BARCO BARRA " +
      "BASTA BATER BEIJO BEIRA BENTO BICHO BOLSA BOMBA BONDE BORDA BOTAO BRAVO " +
      "BREVE BRISA BROTO BUSCA CAIXA CALMA CALOR CAMPO CANAL CANOA CANTO CAPAZ " +
      "CARGA CARNE CARRO CARTA CASAL CASCO CAUSA CERCA CERTO CESTA CHAMA CHAVE " +
      "CHEFE CHEIO CHORO CHUVA CINCO CINZA CIRCO CLARO CLIMA CLUBE COBRA COBRE " +
      "COFRE COISA COLAR COMER CONTA CONTO CORAL CORDA CORPO CORRE CORTE COSTA " +
      "COURO COUVE CRAVO CREME CRIAR CRISE CUIDA CULPA CUPOM CURSO CURTO CURVA " +
      "CUSTO DANCA DARDO DEIXA DELTA DENSO DENTE DESCE DESDE DEVER DIABO DIETA " +
      "DIGNO DISCO DOLAR DORME DRAMA DROGA DUPLA ENTRA ENTRE ENVIA EPOCA ESTAR " +
      "ETAPA EXAME EXATO EXIGE EXITO EXTRA FACIL FALTA FAROL FARPA FARRA FATAL " +
      "FAVOR FEBRE FECHA FECHO FEIRA FEIXE FELIZ FENDA FERIA FERRO FESTA FICHA " +
      "FILHO FILME FINAL FINCA FIRMA FLAMA FLUXO FOBIA FOGAO FOICE FOLGA FOLHA " +
      "FOLIA FONTE FORCA FORJA FORMA FORNO FORRA FORTE FOSCO FOSSO FRACO FRASE " +
      "FREIO FRETE FRISA FRITA FROTA FRUTA FRUTO FUGAZ FUGIR FUNDO FUNGO FUNIL " +
      "FURIA FUROR FUSCA FUSCO FUSIL GAITA GALAO GALHO GAMBA GANGA GANHA GANHO " +
      "GANSO GARFO GAROA GARRA GASTA GASTO GEADA GENIO GENRO GENTE GERAL GERME " +
      "GESSO GESTA GESTO GINGA GIRAR GIRIA GLOBO GLOSA GOLFE GOLFO GOLPE GORDA " +
      "GORDO GORRO GOSTO GRADE GRADO GRAFA GRAMA GRANO GRAPA GRATA GRATO GRAVA " +
      "GRAVE GRAVO GRAXA HABIL HORAS HORTA IDEIA IDEAL LIVRO LIVRE MARCO MARCA " +
      "NOITE SOLAR TERRA UVAIA VENTO ZEBRA DADOS GATOS HOMEM ILHAS JOGOS MESAS " +
      "NOMES OLHOS PATOS ROSAS SAPOS TETOS URSOS VELAS ZEROS HOTEL IDADE IGUAL " +
      "JEITO JOVEM JUIZO JUNTA JUNTO JURAR JUSTO LAPIS LARGO LASER LATIR LAUDO " +
      "LAVAR LEBRE LEGAL LENTO LERDO LESAO LETRA LEVAR LICAO LIDER LIGAR LIMAO " +
      "LIMPO LINDA LINDO LINHA LISTA LITRO LOCAL LOMBO LONGE LONGO LOUSA LOUCO " +
      "LOURO LUCRO LUGAR LUNAR LUTAR LUVAS LUXOS LUZES MACIO MADRE MAGIA MAGOA " +
      "MAGRO MAIOR MALHA MALHO MALTA MAMAO MANCO MANDA MANGA MANHA MANIA MANSA " +
      "MANSO MANTA MAPAS MARRA MARTE NACAO NADAR NAFTA NARIZ NARRA NASCE NATAL " +
      "NAVIO NEGAR NEGRA NEGRO NENEM NETAS NETOS NEVES NINHO NIVEL NOBRE NOIVO " +
      "NOIVA NORMA NORTE NOSSA NOSSO NOTAS NOVOS NOVAS NUCAS NUNCA NUVEM OBRAS " +
      "OBTER OBVIO OBVIA ODIAR ODIOS OGROS OITOS OLEOS OLFAO OLHAR PADRE PAGAR " +
      "PALCO PALHA PALMA PAPEL PARAR PARCO PARDA PARDO PARIR PARTE PASSA PASSO " +
      "PASTA PATIM PATIO PAUSA PAVAO PAVIO PECAR PEDAL PEDIR PEDRA PEGAR PEIXE " +
      "PENAL PENCA PENDA PENSA PENTE PERAL PERAS PERCA ").split(/\s+/);
    previa("Termo do dia",
      "Adivinhe a palavra de 5 letras em 6 tentativas. Vermelho é lugar certo, branco é letra presente em outro lugar.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="tabuleiro" style="grid-template-columns:repeat(5,1fr);max-width:320px" ' +
          'aria-label="Grade do termo"></div>' +
          '<div class="placar l3c-termo-status" style="text-align:center"></div>' +
          '<div class="teclado"></div>' +
          '<div class="botoes"><button type="button" class="l3c-termo-enviar">Enviar palpite</button>' +
          '<button type="button" class="secundario l3c-termo-apagar">Apagar letra</button>' +
          '<button type="button" class="secundario l3c-termo-novo">Nova palavra</button></div>' +
          '<div class="aviso">Palavra do dia igual para todo mundo; “nova palavra” ' +
          "sorteia outra. Aceito qualquer sequência de 5 letras como palpite (sem " +
          "acento) — a resposta é sempre uma palavra comum da lista embutida.</div>";
        var tab = corpo.querySelector(".tabuleiro");
        var status = corpo.querySelector(".l3c-termo-status");
        var teclado = corpo.querySelector(".teclado");
        var jogo = null;
        function avaliar(palpite, resposta) {
          var resultado = ["ausente", "ausente", "ausente", "ausente", "ausente"];
          var resto = {};
          for (var i = 0; i < 5; i++) {
            if (palpite[i] === resposta[i]) resultado[i] = "certa";
            else resto[resposta[i]] = (resto[resposta[i]] || 0) + 1;
          }
          for (var j = 0; j < 5; j++) {
            if (resultado[j] !== "certa" && resto[palpite[j]] > 0) {
              resultado[j] = "presente";
              resto[palpite[j]]--;
            }
          }
          return resultado;
        }
        function salvar() {
          if (jogo.diario) gravarLocal("ares-l3-termo", jogo);
        }
        function desenhar() {
          var html = "";
          for (var linha = 0; linha < 6; linha++) {
            var palpite = jogo.palpites[linha] || "";
            var atual = linha === jogo.palpites.length && !jogo.fim ? jogo.digitando : "";
            var letras = (palpite || atual).padEnd(5, " ");
            var cores = palpite ? avaliar(palpite, jogo.resposta) : null;
            for (var c = 0; c < 5; c++) {
              var estilo = "";
              if (cores) {
                if (cores[c] === "certa") estilo = "background:#e11d2e;border-color:#e11d2e;color:#fff;";
                else if (cores[c] === "presente") estilo = "background:#f2f2f2;border-color:#f2f2f2;color:#111;";
                else estilo = "background:#262626;color:#8a8a8a;";
              }
              html += '<div class="casa" style="' + estilo + '">' +
                esc(letras[c].trim()) + "</div>";
            }
          }
          tab.innerHTML = html;
          var estadoTecla = {};
          jogo.palpites.forEach(function (p) {
            var cores = avaliar(p, jogo.resposta);
            p.split("").forEach(function (letra, i) {
              var atualEstado = estadoTecla[letra];
              if (cores[i] === "certa" || !atualEstado ||
                  (cores[i] === "presente" && atualEstado === "ausente")) {
                estadoTecla[letra] = cores[i];
              }
            });
          });
          teclado.innerHTML = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map(function (fileira) {
            return '<div class="fileira">' + fileira.split("").map(function (letra) {
              return '<button type="button" class="tecla ' +
                (estadoTecla[letra] || "") + '" data-letra="' + letra + '">' +
                letra + "</button>";
            }).join("") + "</div>";
          }).join("");
          teclado.querySelectorAll(".tecla").forEach(function (b) {
            b.addEventListener("click", function () {
              if (jogo.fim || jogo.digitando.length >= 5) return;
              jogo.digitando += b.dataset.letra;
              desenhar();
            });
          });
          status.innerHTML = jogo.fim
            ? (jogo.venceu
                ? "<b>Acertou</b> em " + jogo.palpites.length + " tentativa(s)!"
                : "Acabaram as tentativas. A palavra era <b>" + esc(jogo.resposta) + "</b>.")
            : (jogo.diario ? "Palavra de hoje" : "Palavra sorteada") +
              " · tentativa " + (jogo.palpites.length + 1) + " de 6";
        }
        function comecar(resposta, diario) {
          jogo = { data: hojeISO(), diario: diario, resposta: resposta,
                   palpites: [], digitando: "", fim: false, venceu: false };
          salvar(); desenhar();
        }
        corpo.querySelector(".l3c-termo-enviar").addEventListener("click", function () {
          if (jogo.fim) return;
          if (jogo.digitando.length !== 5) {
            status.textContent = "Digite 5 letras antes de enviar.";
            return;
          }
          jogo.palpites.push(jogo.digitando);
          jogo.venceu = jogo.digitando === jogo.resposta;
          jogo.digitando = "";
          if (jogo.venceu || jogo.palpites.length >= 6) jogo.fim = true;
          salvar(); desenhar();
        });
        corpo.querySelector(".l3c-termo-apagar").addEventListener("click", function () {
          jogo.digitando = jogo.digitando.slice(0, -1);
          desenhar();
        });
        corpo.querySelector(".l3c-termo-novo").addEventListener("click", function () {
          comecar(PALAVRAS_TERMO[Math.floor(Math.random() * PALAVRAS_TERMO.length)], false);
        });
        var salvo = lerLocal("ares-l3-termo", null);
        if (salvo && salvo.data === hojeISO() && salvo.diario && salvo.resposta) {
          jogo = salvo;
          jogo.digitando = jogo.digitando || "";
          desenhar();
        } else {
          var rng = rngSemente(hashTexto(hojeISO() + "|termo"));
          comecar(PALAVRAS_TERMO[Math.floor(rng() * PALAVRAS_TERMO.length)], true);
        }
      });

    /* 4 · Mini cruzadas (geradas de lista embutida) */
    var PALAVRAS_CRUZADAS = [
      ["SOL", "Estrela do nosso sistema"], ["LUA", "Satélite natural da Terra"],
      ["MAR", "Água salgada sem fim"], ["RIO", "Corre para o mar"],
      ["CEU", "Onde ficam as nuvens"], ["FLOR", "Parte colorida da planta"],
      ["LIVRO", "Tem páginas e história"], ["MUSICA", "Arte dos sons"],
      ["BRASIL", "Nosso país"], ["CIDADE", "Onde mora muita gente"],
      ["ESCOLA", "Lugar de aprender"], ["JANELA", "Abre para a rua"],
      ["PORTA", "Entrada da casa"], ["MESA", "Onde se come"],
      ["GATO", "Animal que mia"], ["CACHORRO", "Melhor amigo do homem"],
      ["PASSARO", "Animal que voa"], ["ARVORE", "Tem tronco e folhas"],
      ["MONTANHA", "Elevação bem alta"], ["OCEANO", "Maior corpo de água"],
      ["ESTRELA", "Brilha no céu à noite"], ["PLANETA", "A Terra é um"],
      ["COMETA", "Tem cauda brilhante"], ["GALAXIA", "A nossa é a Via Láctea"],
      ["TEATRO", "Palco e plateia"], ["CINEMA", "Tela grande e pipoca"],
      ["POESIA", "Versos e rimas"], ["HISTORIA", "Estuda o passado"],
      ["CIENCIA", "Método e experimento"], ["NATUREZA", "Mata, rio e bicho"],
      ["INVERNO", "Estação do frio"], ["VERAO", "Estação do calor"],
      ["OUTONO", "Estação das folhas caindo"], ["CHUVA", "Água que cai do céu"],
      ["VENTO", "Ar em movimento"], ["FOGO", "Queima e ilumina"],
      ["TERRA", "Nosso planeta"], ["AGUA", "Essencial para a vida"],
      ["PEDRA", "Dura e pesada"], ["AREIA", "Grãozinho da praia"],
      ["ILHA", "Terra cercada de água"], ["PONTE", "Liga duas margens"],
      ["TORRE", "Construção alta e estreita"], ["CASTELO", "Casa de rei e rainha"],
      ["JARDIM", "Lugar das flores"], ["CAMPO", "Fora da cidade"],
      ["FLORESTA", "Muitas árvores juntas"], ["DESERTO", "Areia e pouca água"]
    ];
    previa("Mini palavras cruzadas",
      "Grade gerada na hora a partir de palavras e dicas em português. Confira as respostas quando quiser.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="tabuleiro l3c-cruz-grade" style="gap:2px" aria-label="Palavras cruzadas"></div>' +
          '<div class="placar l3c-cruz-status"></div>' +
          '<div class="campos" style="grid-template-columns:1fr 1fr;align-items:start">' +
          '<div><div class="label">Horizontais</div><ul class="simples l3c-cruz-h" ' +
          'style="list-style:none;padding:0;margin-top:8px"></ul></div>' +
          '<div><div class="label">Verticais</div><ul class="simples l3c-cruz-v" ' +
          'style="list-style:none;padding:0;margin-top:8px"></ul></div></div>' +
          '<div class="botoes"><button type="button" class="l3c-cruz-conferir">Conferir</button>' +
          '<button type="button" class="secundario l3c-cruz-revelar">Revelar respostas</button>' +
          '<button type="button" class="secundario l3c-cruz-nova">Nova grade</button></div>' +
          '<div class="aviso">Grade pequena gerada por algoritmo a partir da lista ' +
          "embutida (sem acentos nas respostas). Toque numa casa e digite a letra.</div>";
        var elGrade = corpo.querySelector(".l3c-cruz-grade");
        var status = corpo.querySelector(".l3c-cruz-status");
        var TAM = 11, gradeAtual = null, colocadas = [];
        function tentarGerar() {
          var grade = Array.from({ length: TAM }, function () {
            return Array(TAM).fill("");
          });
          var postas = [];
          var candidatas = embaralhar(PALAVRAS_CRUZADAS.slice());
          function pode(palavra, r, c, horizontal) {
            var dr = horizontal ? 0 : 1, dc = horizontal ? 1 : 0;
            var rFim = r + dr * (palavra.length - 1), cFim = c + dc * (palavra.length - 1);
            if (r < 0 || c < 0 || rFim >= TAM || cFim >= TAM) return false;
            /* casas antes/depois precisam estar livres */
            var rAntes = r - dr, cAntes = c - dc, rDepois = rFim + dr, cDepois = cFim + dc;
            if (rAntes >= 0 && cAntes >= 0 && grade[rAntes][cAntes]) return false;
            if (rDepois < TAM && cDepois < TAM && grade[rDepois][cDepois]) return false;
            var cruzamentos = 0;
            for (var i = 0; i < palavra.length; i++) {
              var rr = r + dr * i, cc = c + dc * i, atual = grade[rr][cc];
              if (atual) {
                if (atual !== palavra[i]) return false;
                cruzamentos++;
              } else {
                /* vizinhos perpendiculares livres p/ não criar palavra colada */
                var pr = horizontal ? 1 : 0, pc = horizontal ? 0 : 1;
                if (rr - pr >= 0 && cc - pc >= 0 && grade[rr - pr][cc - pc]) return false;
                if (rr + pr < TAM && cc + pc < TAM && grade[rr + pr][cc + pc]) return false;
              }
            }
            return postas.length === 0 || cruzamentos > 0;
          }
          function por(palavra, dica, r, c, horizontal) {
            var dr = horizontal ? 0 : 1, dc = horizontal ? 1 : 0;
            for (var i = 0; i < palavra.length; i++) {
              grade[r + dr * i][c + dc * i] = palavra[i];
            }
            postas.push({ palavra: palavra, dica: dica, r: r, c: c, horizontal: horizontal });
          }
          var primeira = candidatas.find(function (p) { return p[0].length >= 5; }) || candidatas[0];
          por(primeira[0], primeira[1], 5, Math.floor((TAM - primeira[0].length) / 2), true);
          var restantes = candidatas.filter(function (p) { return p !== primeira; });
          var progresso = true;
          while (progresso && postas.length < 9) {
            progresso = false;
            for (var idx = 0; idx < restantes.length && postas.length < 9; idx++) {
              var cand = restantes[idx], colocou = false;
              var tentativas = embaralhar(postas.slice());
              for (var t = 0; t < tentativas.length && !colocou; t++) {
                var base = tentativas[t];
                for (var i = 0; i < cand[0].length && !colocou; i++) {
                  for (var j = 0; j < base.palavra.length && !colocou; j++) {
                    if (cand[0][i] !== base.palavra[j]) continue;
                    var horizontal = !base.horizontal;
                    var rCruz = base.r + (base.horizontal ? 0 : j);
                    var cCruz = base.c + (base.horizontal ? j : 0);
                    var r = horizontal ? rCruz : rCruz - i;
                    var c = horizontal ? cCruz - i : cCruz;
                    if (pode(cand[0], r, c, horizontal)) {
                      por(cand[0], cand[1], r, c, horizontal);
                      colocou = true; progresso = true;
                    }
                  }
                }
              }
              if (colocou) restantes.splice(idx, 1), idx--;
            }
          }
          return { grade: grade, postas: postas };
        }
        function gerar() {
          var melhor = null;
          for (var t = 0; t < 30; t++) {
            var tentativa = tentarGerar();
            if (!melhor || tentativa.postas.length > melhor.postas.length) melhor = tentativa;
            if (melhor.postas.length >= 8) break;
          }
          gradeAtual = melhor.grade;
          colocadas = melhor.postas;
          /* numeração clássica: ordem de leitura */
          var numeros = {}, proximo = 1;
          for (var r = 0; r < TAM; r++) for (var c = 0; c < TAM; c++) {
            var comeca = colocadas.some(function (p) { return p.r === r && p.c === c; });
            if (comeca) numeros[r + "," + c] = proximo++;
          }
          colocadas.forEach(function (p) { p.numero = numeros[p.r + "," + p.c]; });
          desenhar();
        }
        function desenhar() {
          elGrade.style.gridTemplateColumns = "repeat(" + TAM + ",1fr)";
          elGrade.style.maxWidth = "420px";
          var html = "";
          for (var r = 0; r < TAM; r++) for (var c = 0; c < TAM; c++) {
            if (!gradeAtual[r][c]) {
              html += '<div style="aspect-ratio:1"></div>';
            } else {
              html += '<input class="cruzada" maxlength="1" data-r="' + r +
                '" data-c="' + c + '" aria-label="Casa ' + (r + 1) + " " + (c + 1) +
                '" autocomplete="off">';
            }
          }
          elGrade.innerHTML = html;
          elGrade.querySelectorAll("input.cruzada").forEach(function (input) {
            input.addEventListener("input", function () {
              input.value = input.value.toUpperCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "").slice(-1);
              input.classList.remove("errada", "certa");
              if (input.value) {
                var casas = Array.prototype.slice.call(
                  elGrade.querySelectorAll("input.cruzada"));
                var idx = casas.indexOf(input);
                if (casas[idx + 1]) casas[idx + 1].focus();
              }
            });
          });
          function listaDicas(horizontal) {
            return colocadas.filter(function (p) { return p.horizontal === horizontal; })
              .sort(function (a, b) { return a.numero - b.numero; })
              .map(function (p) {
                return '<li style="font-size:14px;color:#cfcfcf;padding:4px 0">' +
                  "<b style='color:#fff'>" + p.numero + ".</b> " + esc(p.dica) +
                  " (" + p.palavra.length + ")</li>";
              }).join("");
          }
          corpo.querySelector(".l3c-cruz-h").innerHTML = listaDicas(true);
          corpo.querySelector(".l3c-cruz-v").innerHTML = listaDicas(false);
          status.textContent = colocadas.length + " palavras na grade.";
        }
        corpo.querySelector(".l3c-cruz-conferir").addEventListener("click", function () {
          var certas = 0, total = 0;
          elGrade.querySelectorAll("input.cruzada").forEach(function (input) {
            total++;
            var esperado = gradeAtual[+input.dataset.r][+input.dataset.c];
            var certo = input.value.toUpperCase() === esperado;
            input.classList.toggle("certa", certo && !!input.value);
            input.classList.toggle("errada", !certo && !!input.value);
            if (certo) certas++;
          });
          status.innerHTML = certas === total
            ? "<b>Grade completa e correta!</b>"
            : certas + " de " + total + " letras certas (vermelho = errada).";
        });
        corpo.querySelector(".l3c-cruz-revelar").addEventListener("click", function () {
          elGrade.querySelectorAll("input.cruzada").forEach(function (input) {
            input.value = gradeAtual[+input.dataset.r][+input.dataset.c];
            input.classList.remove("errada");
            input.classList.add("certa");
          });
          status.textContent = "Respostas reveladas.";
        });
        corpo.querySelector(".l3c-cruz-nova").addEventListener("click", gerar);
        gerar();
      });

    /* 5 · Jogo da velha contra a IA (minimax) */
    previa("Jogo da velha contra a IA",
      "Você é o X. No difícil a IA joga perfeito (minimax) — o melhor resultado é empatar.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos"><label>Dificuldade<select id="l3c-velha-nivel">' +
          '<option value="facil">Fácil (erra bastante)</option>' +
          '<option value="medio" selected>Médio (às vezes erra)</option>' +
          '<option value="dificil">Difícil (perfeito)</option></select></label></div>' +
          '<div class="tabuleiro" style="grid-template-columns:repeat(3,1fr);max-width:280px" ' +
          'aria-label="Jogo da velha"></div>' +
          '<div class="placar l3c-velha-status" style="text-align:center"></div>' +
          '<div class="botoes"><button type="button" class="l3c-velha-novo">Nova partida</button></div>';
        var tab = corpo.querySelector(".tabuleiro");
        var status = corpo.querySelector(".l3c-velha-status");
        var nivel = corpo.querySelector("#l3c-velha-nivel");
        var tabuleiro, fim;
        var placar = lerLocal("ares-l3-velha", { voce: 0, ia: 0, empates: 0 });
        var LINHAS = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
        function vencedor(b) {
          for (var i = 0; i < LINHAS.length; i++) {
            var l = LINHAS[i];
            if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return b[l[0]];
          }
          return b.every(Boolean) ? "empate" : null;
        }
        function minimax(b, vezIA, profundidade) {
          var v = vencedor(b);
          if (v === "O") return 10 - profundidade;
          if (v === "X") return profundidade - 10;
          if (v === "empate") return 0;
          var melhor = vezIA ? -Infinity : Infinity;
          for (var i = 0; i < 9; i++) {
            if (b[i]) continue;
            b[i] = vezIA ? "O" : "X";
            var nota = minimax(b, !vezIA, profundidade + 1);
            b[i] = "";
            melhor = vezIA ? Math.max(melhor, nota) : Math.min(melhor, nota);
          }
          return melhor;
        }
        function jogadaIA() {
          var livres = [];
          tabuleiro.forEach(function (v, i) { if (!v) livres.push(i); });
          if (!livres.length) return;
          var erro = nivel.value === "facil" ? 0.65 : nivel.value === "medio" ? 0.3 : 0;
          if (Math.random() < erro) {
            tabuleiro[livres[Math.floor(Math.random() * livres.length)]] = "O";
            return;
          }
          var melhorNota = -Infinity, melhorJogada = livres[0];
          livres.forEach(function (i) {
            tabuleiro[i] = "O";
            var nota = minimax(tabuleiro, false, 0);
            tabuleiro[i] = "";
            if (nota > melhorNota) { melhorNota = nota; melhorJogada = i; }
          });
          tabuleiro[melhorJogada] = "O";
        }
        function desenhar(mensagem) {
          tab.innerHTML = tabuleiro.map(function (v, i) {
            return '<button type="button" class="casa" data-i="' + i + '" ' +
              'style="font-size:34px;' + (v === "O" ? "color:#e11d2e;" : "") + '"' +
              (v || fim ? " disabled" : "") + ">" + esc(v) + "</button>";
          }).join("");
          tab.querySelectorAll(".casa").forEach(function (b) {
            b.addEventListener("click", function () {
              if (fim || tabuleiro[+b.dataset.i]) return;
              tabuleiro[+b.dataset.i] = "X";
              if (!encerrar()) {
                jogadaIA();
                if (!encerrar()) desenhar("Sua vez (X).");
              }
            });
          });
          status.innerHTML = esc(mensagem || "") + "<br>Você <b>" + placar.voce +
            "</b> · IA <b>" + placar.ia + "</b> · empates <b>" + placar.empates + "</b>";
        }
        function encerrar() {
          var v = vencedor(tabuleiro);
          if (!v) return false;
          fim = true;
          if (v === "X") placar.voce++;
          else if (v === "O") placar.ia++;
          else placar.empates++;
          gravarLocal("ares-l3-velha", placar);
          desenhar(v === "X" ? "Você venceu!" : v === "O" ? "A IA venceu." : "Empate.");
          return true;
        }
        function nova() {
          tabuleiro = Array(9).fill("");
          fim = false;
          desenhar("Sua vez (X).");
        }
        corpo.querySelector(".l3c-velha-novo").addEventListener("click", nova);
        nivel.addEventListener("change", nova);
        nova();
      });

    /* 6 · Jogo da memória */
    var pausarMemoria = null, retomarMemoria = null;
    previa("Jogo da memória",
      "Ache os 8 pares de símbolos em 16 cartas, com contagem de jogadas e tempo.",
      false, function (corpo, primeira) {
        if (!primeira) { if (retomarMemoria) retomarMemoria(); return; }
        corpo.innerHTML =
          '<div class="tabuleiro" style="grid-template-columns:repeat(4,1fr);max-width:340px" ' +
          'aria-label="Jogo da memória"></div>' +
          '<div class="placar l3c-memoria-status" style="text-align:center"></div>' +
          '<div class="botoes"><button type="button" class="l3c-memoria-novo">Embaralhar de novo</button></div>';
        var tab = corpo.querySelector(".tabuleiro");
        var status = corpo.querySelector(".l3c-memoria-status");
        var simbolos = ["◆", "●", "▲", "■", "★", "♥︎", "♠︎", "♣︎"];
        var cartas, viradas, achados, jogadas, segundos, travado, fim;
        var melhor = lerLocal("ares-l3-memoria", null);
        var relogio = temporizador(1000, function () {
          if (!fim && jogadas > 0) { segundos++; mostrar(); }
        });
        pausarMemoria = function () { relogio.desligar(); };
        retomarMemoria = function () { if (!fim) relogio.ligar(); };
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) relogio.desligar();
        });
        function mostrar() {
          status.innerHTML = "Jogadas <b>" + jogadas + "</b> · pares <b>" + achados +
            "/8</b> · tempo <b>" + fmtTempo(segundos) + "</b>" +
            (melhor ? " · recorde <b>" + melhor.jogadas + " jogadas</b>" : "") +
            (fim ? " · <b>completou!</b>" : "");
        }
        function desenhar() {
          tab.innerHTML = cartas.map(function (c, i) {
            var aberta = c.achada || viradas.indexOf(i) >= 0;
            return '<button type="button" class="casa" data-i="' + i + '" style="' +
              (c.achada ? "border-color:#e11d2e;color:#e11d2e;" : "") +
              'font-size:26px"' + (aberta || travado ? " disabled" : "") + ">" +
              (aberta ? esc(c.simbolo) : "·") + "</button>";
          }).join("");
          tab.querySelectorAll(".casa").forEach(function (b) {
            b.addEventListener("click", function () { virar(+b.dataset.i); });
          });
          mostrar();
        }
        function virar(i) {
          if (travado || fim || cartas[i].achada || viradas.indexOf(i) >= 0) return;
          viradas.push(i);
          if (viradas.length === 2) {
            jogadas++;
            var a = cartas[viradas[0]], b = cartas[viradas[1]];
            if (a.simbolo === b.simbolo) {
              a.achada = b.achada = true;
              achados++;
              viradas = [];
              if (achados === 8) {
                fim = true;
                relogio.desligar();
                if (!melhor || jogadas < melhor.jogadas) {
                  melhor = { jogadas: jogadas, segundos: segundos };
                  gravarLocal("ares-l3-memoria", melhor);
                }
              }
              desenhar();
            } else {
              travado = true;
              desenhar();
              setTimeout(function () {
                viradas = [];
                travado = false;
                desenhar();
              }, 750);
            }
          } else desenhar();
        }
        function nova() {
          cartas = embaralhar(simbolos.concat(simbolos).map(function (s) {
            return { simbolo: s, achada: false };
          }));
          viradas = []; achados = 0; jogadas = 0; segundos = 0;
          travado = false; fim = false;
          desenhar();
          relogio.ligar();
        }
        corpo.querySelector(".l3c-memoria-novo").addEventListener("click", nova);
        nova();
      }, function () { if (pausarMemoria) pausarMemoria(); });

    /* 7 · Campo minado (9×9, 10 minas, 1º clique seguro) */
    var pausarMinado = null, retomarMinado = null;
    previa("Campo minado",
      "Grade 9×9 com 10 minas. O primeiro toque é sempre seguro; use o modo bandeira para marcar suspeitas.",
      true, function (corpo, primeira) {
        if (!primeira) { if (retomarMinado) retomarMinado(); return; }
        corpo.innerHTML =
          '<div class="tabuleiro" style="grid-template-columns:repeat(9,1fr);max-width:400px;gap:2px" ' +
          'aria-label="Campo minado"></div>' +
          '<div class="placar l3c-minado-status" style="text-align:center"></div>' +
          '<div class="botoes"><button type="button" class="secundario l3c-minado-bandeira" ' +
          'aria-pressed="false">Modo bandeira: desligado</button>' +
          '<button type="button" class="l3c-minado-novo">Novo jogo</button></div>' +
          '<div class="aviso">O número diz quantas minas encostam na casa. ' +
          "Bandeira é só marcação sua — não precisa acertar todas para vencer, " +
          "basta abrir todas as casas sem mina.</div>";
        var tab = corpo.querySelector(".tabuleiro");
        var status = corpo.querySelector(".l3c-minado-status");
        var btnBandeira = corpo.querySelector(".l3c-minado-bandeira");
        var TAM = 9, MINAS = 10;
        var minas, abertas, bandeiras, comecou, fim, segundos, modoBandeira = false;
        var relogio = temporizador(1000, function () {
          if (comecou && !fim) { segundos++; mostrar(); }
        });
        pausarMinado = function () { relogio.desligar(); };
        retomarMinado = function () { if (comecou && !fim) relogio.ligar(); };
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) relogio.desligar();
        });
        function vizinhos(i) {
          var r = Math.floor(i / TAM), c = i % TAM, lista = [];
          for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            var rr = r + dr, cc = c + dc;
            if (rr >= 0 && rr < TAM && cc >= 0 && cc < TAM) lista.push(rr * TAM + cc);
          }
          return lista;
        }
        function aoRedor(i) {
          return vizinhos(i).filter(function (v) { return minas[v]; }).length;
        }
        function mostrar() {
          var marcadas = bandeiras.filter(Boolean).length;
          status.innerHTML = "Minas <b>" + MINAS + "</b> · bandeiras <b>" + marcadas +
            "</b> · tempo <b>" + fmtTempo(segundos) + "</b>" +
            (fim === "venceu" ? " · <b>você venceu!</b>" :
             fim === "perdeu" ? " · <b>mina!</b> Fim de jogo." : "");
        }
        function desenhar() {
          tab.innerHTML = Array.from({ length: TAM * TAM }, function (_, i) {
            var conteudo = "", estilo = "font-size:15px;border-radius:5px;";
            if (abertas[i]) {
              if (minas[i]) { conteudo = "✸"; estilo += "background:#e11d2e;color:#fff;"; }
              else {
                var n = aoRedor(i);
                conteudo = n ? String(n) : "";
                estilo += "background:#050505;color:" +
                  (n >= 3 ? "#e11d2e" : "#f2f2f2") + ";";
              }
            } else if (bandeiras[i]) {
              conteudo = "⚑"; estilo += "color:#e11d2e;";
            }
            return '<button type="button" class="casa" data-i="' + i + '" style="' +
              estilo + '"' + (abertas[i] || fim ? " disabled" : "") + ">" +
              conteudo + "</button>";
          }).join("");
          tab.querySelectorAll(".casa").forEach(function (b) {
            b.addEventListener("click", function () { tocar(+b.dataset.i); });
          });
          mostrar();
        }
        function plantarMinas(primeiro) {
          minas = Array(TAM * TAM).fill(false);
          var proibidas = {};
          proibidas[primeiro] = true;
          vizinhos(primeiro).forEach(function (v) { proibidas[v] = true; });
          var postas = 0;
          while (postas < MINAS) {
            var i = Math.floor(Math.random() * TAM * TAM);
            if (!minas[i] && !proibidas[i]) { minas[i] = true; postas++; }
          }
        }
        function abrir(i) {
          if (abertas[i] || bandeiras[i]) return;
          abertas[i] = true;
          if (!minas[i] && aoRedor(i) === 0) vizinhos(i).forEach(abrir);
        }
        function tocar(i) {
          if (fim || abertas[i]) return;
          if (modoBandeira) {
            bandeiras[i] = !bandeiras[i];
            desenhar();
            return;
          }
          if (bandeiras[i]) return;
          if (!comecou) {
            comecou = true;
            plantarMinas(i);
            relogio.ligar();
          }
          if (minas[i]) {
            fim = "perdeu";
            minas.forEach(function (m, idx) { if (m) abertas[idx] = true; });
            relogio.desligar();
            desenhar();
            return;
          }
          abrir(i);
          var restantes = 0;
          for (var k = 0; k < TAM * TAM; k++) {
            if (!minas[k] && !abertas[k]) restantes++;
          }
          if (restantes === 0) { fim = "venceu"; relogio.desligar(); }
          desenhar();
        }
        function nova() {
          minas = Array(TAM * TAM).fill(false);
          abertas = Array(TAM * TAM).fill(false);
          bandeiras = Array(TAM * TAM).fill(false);
          comecou = false; fim = null; segundos = 0;
          desenhar();
        }
        btnBandeira.addEventListener("click", function () {
          modoBandeira = !modoBandeira;
          btnBandeira.textContent = "Modo bandeira: " + (modoBandeira ? "ligado" : "desligado");
          btnBandeira.setAttribute("aria-pressed", String(modoBandeira));
        });
        corpo.querySelector(".l3c-minado-novo").addEventListener("click", nova);
        nova();
      }, function () { if (pausarMinado) pausarMinado(); });

    /* 8 · 2048 */
    previa("2048",
      "Junte blocos iguais deslizando a grade até formar o 2048. Botões, deslize na grade ou setas do teclado.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="tabuleiro" tabindex="0" style="grid-template-columns:repeat(4,1fr);' +
          'max-width:340px;touch-action:none;outline:none" aria-label="Grade do 2048"></div>' +
          '<div class="placar l3c-2048-status" style="text-align:center"></div>' +
          '<div class="dpad">' +
          '<span></span><button type="button" class="secundario" data-dir="cima" aria-label="Para cima">↑</button><span></span>' +
          '<button type="button" class="secundario" data-dir="esquerda" aria-label="Para esquerda">←</button>' +
          '<button type="button" class="secundario" data-dir="baixo" aria-label="Para baixo">↓</button>' +
          '<button type="button" class="secundario" data-dir="direita" aria-label="Para direita">→</button></div>' +
          '<div class="botoes"><button type="button" class="l3c-2048-novo">Novo jogo</button></div>';
        var tab = corpo.querySelector(".tabuleiro");
        var status = corpo.querySelector(".l3c-2048-status");
        var grade, pontos, fim, venceu;
        var recorde = lerLocal("ares-l3-2048", 0);
        function novaPeca() {
          var vazias = [];
          grade.forEach(function (v, i) { if (!v) vazias.push(i); });
          if (!vazias.length) return;
          grade[vazias[Math.floor(Math.random() * vazias.length)]] =
            Math.random() < 0.9 ? 2 : 4;
        }
        function deslizarLinha(linha) {
          var nums = linha.filter(Boolean), saida = [];
          for (var i = 0; i < nums.length; i++) {
            if (nums[i] === nums[i + 1]) {
              saida.push(nums[i] * 2);
              pontos += nums[i] * 2;
              if (nums[i] * 2 === 2048) venceu = true;
              i++;
            } else saida.push(nums[i]);
          }
          while (saida.length < 4) saida.push(0);
          return saida;
        }
        function mover(direcao) {
          if (fim) return;
          var antes = grade.join(",");
          var nova = Array(16).fill(0);
          for (var k = 0; k < 4; k++) {
            var linha = [];
            for (var j = 0; j < 4; j++) {
              if (direcao === "esquerda") linha.push(grade[k * 4 + j]);
              else if (direcao === "direita") linha.push(grade[k * 4 + (3 - j)]);
              else if (direcao === "cima") linha.push(grade[j * 4 + k]);
              else linha.push(grade[(3 - j) * 4 + k]);
            }
            var deslizada = deslizarLinha(linha);
            for (var m = 0; m < 4; m++) {
              if (direcao === "esquerda") nova[k * 4 + m] = deslizada[m];
              else if (direcao === "direita") nova[k * 4 + (3 - m)] = deslizada[m];
              else if (direcao === "cima") nova[m * 4 + k] = deslizada[m];
              else nova[(3 - m) * 4 + k] = deslizada[m];
            }
          }
          if (nova.join(",") === antes) return;
          grade = nova;
          novaPeca();
          if (pontos > recorde) {
            recorde = pontos;
            gravarLocal("ares-l3-2048", recorde);
          }
          fim = !podeMover();
          desenhar();
        }
        function podeMover() {
          if (grade.some(function (v) { return !v; })) return true;
          for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
            var v = grade[r * 4 + c];
            if (c < 3 && grade[r * 4 + c + 1] === v) return true;
            if (r < 3 && grade[(r + 1) * 4 + c] === v) return true;
          }
          return false;
        }
        function desenhar() {
          var tons = { 2: "#262626", 4: "#333333", 8: "#454545", 16: "#595959",
            32: "#6e6e6e", 64: "#858585", 128: "#9e9e9e", 256: "#b5b5b5",
            512: "#cfcfcf", 1024: "#e8e8e8", 2048: "#e11d2e" };
          tab.innerHTML = grade.map(function (v) {
            var fundo = tons[v] || (v ? "#e11d2e" : "#101010");
            var texto = v >= 128 && v < 2048 ? "#111" : "#fff";
            return '<div class="casa" style="background:' + fundo + ";color:" + texto +
              ";font-size:" + (v >= 1024 ? "18px" : "24px") + '">' + (v || "") + "</div>";
          }).join("");
          status.innerHTML = "Pontos <b>" + pontos + "</b> · recorde <b>" + recorde +
            "</b>" + (venceu ? " · <b>você fez 2048!</b> Pode continuar." : "") +
            (fim ? " · <b>sem movimentos</b> — novo jogo?" : "");
        }
        function nova() {
          grade = Array(16).fill(0);
          pontos = 0; fim = false; venceu = false;
          novaPeca(); novaPeca();
          desenhar();
        }
        corpo.querySelectorAll("[data-dir]").forEach(function (b) {
          b.addEventListener("click", function () { mover(b.dataset.dir); });
        });
        tab.addEventListener("keydown", function (e) {
          var mapa = { ArrowUp: "cima", ArrowDown: "baixo",
                       ArrowLeft: "esquerda", ArrowRight: "direita" };
          if (mapa[e.key]) { e.preventDefault(); mover(mapa[e.key]); }
        });
        var toqueX = 0, toqueY = 0;
        tab.addEventListener("touchstart", function (e) {
          toqueX = e.touches[0].clientX; toqueY = e.touches[0].clientY;
        }, { passive: true });
        tab.addEventListener("touchend", function (e) {
          var dx = e.changedTouches[0].clientX - toqueX;
          var dy = e.changedTouches[0].clientY - toqueY;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          mover(Math.abs(dx) > Math.abs(dy)
            ? (dx > 0 ? "direita" : "esquerda")
            : (dy > 0 ? "baixo" : "cima"));
        }, { passive: true });
        corpo.querySelector(".l3c-2048-novo").addEventListener("click", nova);
        nova();
      });

    /* 9 · Cobrinha (canvas; pausa ao recolher/ocultar) */
    var pausarCobrinha = null, retomarCobrinha = null;
    previa("Cobrinha",
      "Coma os pontos vermelhos sem bater na parede nem em você. Botões, deslize ou setas do teclado.",
      false, function (corpo, primeira) {
        if (!primeira) { if (retomarCobrinha) retomarCobrinha(); return; }
        corpo.innerHTML =
          '<canvas class="jogo" width="340" height="340" tabindex="0" ' +
          'aria-label="Jogo da cobrinha"></canvas>' +
          '<div class="placar l3c-cobra-status" style="text-align:center"></div>' +
          '<div class="dpad">' +
          '<span></span><button type="button" class="secundario" data-dir="0,-1" aria-label="Para cima">↑</button><span></span>' +
          '<button type="button" class="secundario" data-dir="-1,0" aria-label="Para esquerda">←</button>' +
          '<button type="button" class="secundario" data-dir="0,1" aria-label="Para baixo">↓</button>' +
          '<button type="button" class="secundario" data-dir="1,0" aria-label="Para direita">→</button></div>' +
          '<div class="botoes"><button type="button" class="l3c-cobra-btn">Começar</button></div>';
        var canvas = corpo.querySelector("canvas");
        var ctx2d = canvas.getContext("2d");
        var status = corpo.querySelector(".l3c-cobra-status");
        var btn = corpo.querySelector(".l3c-cobra-btn");
        var CELULAS = 20, TAM = 340 / CELULAS;
        var cobra, direcao, proximaDirecao, comida, pontos, fim, rodando = false;
        var recorde = lerLocal("ares-l3-cobrinha", 0);
        function novaComida() {
          while (true) {
            var pos = { x: Math.floor(Math.random() * CELULAS),
                        y: Math.floor(Math.random() * CELULAS) };
            if (!cobra.some(function (p) { return p.x === pos.x && p.y === pos.y; })) {
              comida = pos;
              return;
            }
          }
        }
        function desenhar() {
          ctx2d.fillStyle = "#0a0a0a";
          ctx2d.fillRect(0, 0, 340, 340);
          ctx2d.strokeStyle = "rgba(255,255,255,.05)";
          for (var i = 1; i < CELULAS; i++) {
            ctx2d.beginPath(); ctx2d.moveTo(i * TAM, 0); ctx2d.lineTo(i * TAM, 340); ctx2d.stroke();
            ctx2d.beginPath(); ctx2d.moveTo(0, i * TAM); ctx2d.lineTo(340, i * TAM); ctx2d.stroke();
          }
          ctx2d.fillStyle = "#e11d2e";
          ctx2d.beginPath();
          ctx2d.arc(comida.x * TAM + TAM / 2, comida.y * TAM + TAM / 2, TAM / 2.6, 0, Math.PI * 2);
          ctx2d.fill();
          cobra.forEach(function (p, idx) {
            ctx2d.fillStyle = idx === 0 ? "#ffffff" : "#bdbdbd";
            ctx2d.fillRect(p.x * TAM + 1, p.y * TAM + 1, TAM - 2, TAM - 2);
          });
          status.innerHTML = "Pontos <b>" + pontos + "</b> · recorde <b>" + recorde +
            "</b>" + (fim ? " · <b>fim de jogo</b>" : rodando ? "" : " · pausado");
        }
        function passo() {
          if (!rodando || fim) return;
          direcao = proximaDirecao;
          var cabeca = { x: cobra[0].x + direcao.x, y: cobra[0].y + direcao.y };
          if (cabeca.x < 0 || cabeca.y < 0 || cabeca.x >= CELULAS || cabeca.y >= CELULAS ||
              cobra.some(function (p) { return p.x === cabeca.x && p.y === cabeca.y; })) {
            fim = true; rodando = false;
            relogio.desligar();
            btn.textContent = "Jogar de novo";
            desenhar();
            return;
          }
          cobra.unshift(cabeca);
          if (cabeca.x === comida.x && cabeca.y === comida.y) {
            pontos += 10;
            if (pontos > recorde) {
              recorde = pontos;
              gravarLocal("ares-l3-cobrinha", recorde);
            }
            novaComida();
          } else cobra.pop();
          desenhar();
        }
        var relogio = temporizador(150, passo);
        function pausar() {
          if (rodando) {
            rodando = false;
            relogio.desligar();
            btn.textContent = "Continuar";
            desenhar();
          }
        }
        pausarCobrinha = pausar;
        retomarCobrinha = function () { /* volta pausada: quem manda é o botão */ desenhar(); };
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) pausar();
        });
        function reiniciar() {
          cobra = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
          direcao = { x: 1, y: 0 };
          proximaDirecao = direcao;
          pontos = 0; fim = false;
          novaComida();
          desenhar();
        }
        btn.addEventListener("click", function () {
          if (fim) { reiniciar(); }
          rodando = !rodando;
          if (rodando) { relogio.ligar(); btn.textContent = "Pausar"; }
          else { relogio.desligar(); btn.textContent = "Continuar"; }
          desenhar();
        });
        function virar(dx, dy) {
          if (direcao.x === -dx && direcao.y === -dy) return;
          proximaDirecao = { x: dx, y: dy };
        }
        corpo.querySelectorAll("[data-dir]").forEach(function (b) {
          b.addEventListener("click", function () {
            var p = b.dataset.dir.split(",");
            virar(+p[0], +p[1]);
          });
        });
        canvas.addEventListener("keydown", function (e) {
          var mapa = { ArrowUp: [0, -1], ArrowDown: [0, 1],
                       ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
          if (mapa[e.key]) { e.preventDefault(); virar(mapa[e.key][0], mapa[e.key][1]); }
        });
        var toqueX = 0, toqueY = 0;
        canvas.addEventListener("touchstart", function (e) {
          toqueX = e.touches[0].clientX; toqueY = e.touches[0].clientY;
        }, { passive: true });
        canvas.addEventListener("touchend", function (e) {
          var dx = e.changedTouches[0].clientX - toqueX;
          var dy = e.changedTouches[0].clientY - toqueY;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
          if (Math.abs(dx) > Math.abs(dy)) virar(dx > 0 ? 1 : -1, 0);
          else virar(0, dy > 0 ? 1 : -1);
        }, { passive: true });
        reiniciar();
      }, function () { if (pausarCobrinha) pausarCobrinha(); });

    /* 10 · Blackjack (fichas fictícias, sem dinheiro de verdade) */
    previa("Blackjack",
      "21 contra a banca com fichas fictícias guardadas no aparelho. Blackjack paga 3 para 2; a banca para no 17.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos"><label>Aposta (fichas)<select id="l3c-bj-aposta">' +
          '<option value="10">10</option><option value="25" selected>25</option>' +
          '<option value="50">50</option><option value="100">100</option></select></label></div>' +
          '<div class="label" style="margin-top:12px">Banca <span class="l3c-bj-banca-pts"></span></div>' +
          '<div class="l3c-bj-banca" style="margin-top:6px"></div>' +
          '<div class="label" style="margin-top:12px">Você <span class="l3c-bj-voce-pts"></span></div>' +
          '<div class="l3c-bj-voce" style="margin-top:6px"></div>' +
          '<div class="placar l3c-bj-status"></div>' +
          '<div class="botoes"><button type="button" class="l3c-bj-dar">Dar as cartas</button>' +
          '<button type="button" class="secundario l3c-bj-pedir" disabled>Pedir carta</button>' +
          '<button type="button" class="secundario l3c-bj-parar" disabled>Parar</button>' +
          '<button type="button" class="secundario l3c-bj-dobrar" disabled>Dobrar</button></div>' +
          '<div class="aviso">Fichas fictícias, sem dinheiro de verdade e sem ' +
          "prêmio: é só o jogo. Baralho novo embaralhado a cada mão. Se o saldo " +
          "zerar, ele volta a 1.000 fichas.</div>";
        var naipes = ["♠︎", "♥︎", "♦︎", "♣︎"];
        var valores = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
        var saldo = lerLocal("ares-l3-blackjack", 1000);
        if (!(saldo > 0)) saldo = 1000;
        var baralho = [], maoVoce = [], maoBanca = [], aposta = 0, emJogo = false;
        var elBanca = corpo.querySelector(".l3c-bj-banca");
        var elVoce = corpo.querySelector(".l3c-bj-voce");
        var status = corpo.querySelector(".l3c-bj-status");
        var btnDar = corpo.querySelector(".l3c-bj-dar");
        var btnPedir = corpo.querySelector(".l3c-bj-pedir");
        var btnParar = corpo.querySelector(".l3c-bj-parar");
        var btnDobrar = corpo.querySelector(".l3c-bj-dobrar");
        function pontos(mao) {
          var total = 0, ases = 0;
          mao.forEach(function (c) {
            if (c.valor === "A") { total += 11; ases++; }
            else if ("JQK".indexOf(c.valor) >= 0) total += 10;
            else total += Number(c.valor);
          });
          while (total > 21 && ases > 0) { total -= 10; ases--; }
          return total;
        }
        function cartaHTML(c, oculta) {
          if (oculta) return '<span class="carta-jogo verso">?</span>';
          var vermelha = c.naipe === "♥︎" || c.naipe === "♦︎";
          return '<span class="carta-jogo' + (vermelha ? " vermelha" : "") + '">' +
            esc(c.valor + c.naipe) + "</span>";
        }
        function desenhar(mensagem) {
          elBanca.innerHTML = maoBanca.map(function (c, i) {
            return cartaHTML(c, emJogo && i === 1);
          }).join("") || '<span class="detail">—</span>';
          elVoce.innerHTML = maoVoce.map(function (c) {
            return cartaHTML(c, false);
          }).join("") || '<span class="detail">—</span>';
          corpo.querySelector(".l3c-bj-banca-pts").textContent = maoBanca.length
            ? "· " + (emJogo ? pontos([maoBanca[0]]) + " + ?" : pontos(maoBanca)) : "";
          corpo.querySelector(".l3c-bj-voce-pts").textContent = maoVoce.length
            ? "· " + pontos(maoVoce) : "";
          status.innerHTML = "Saldo <b>" + saldo + " fichas</b>" +
            (aposta ? " · aposta <b>" + aposta + "</b>" : "") +
            (mensagem ? "<br>" + esc(mensagem) : "");
          btnDar.disabled = emJogo;
          btnPedir.disabled = !emJogo;
          btnParar.disabled = !emJogo;
          btnDobrar.disabled = !emJogo || maoVoce.length !== 2 || saldo < aposta;
        }
        function novoBaralho() {
          baralho = [];
          naipes.forEach(function (n) {
            valores.forEach(function (v) { baralho.push({ valor: v, naipe: n }); });
          });
          embaralhar(baralho);
        }
        function encerrar(mensagem, retorno) {
          emJogo = false;
          saldo += retorno;
          if (saldo <= 0) {
            saldo = 1000;
            mensagem += " Saldo zerou e foi recarregado com 1.000 fichas fictícias.";
          }
          gravarLocal("ares-l3-blackjack", saldo);
          desenhar(mensagem);
        }
        function vezDaBanca() {
          while (pontos(maoBanca) < 17) maoBanca.push(baralho.pop());
          var pv = pontos(maoVoce), pb = pontos(maoBanca);
          if (pb > 21) encerrar("A banca estourou com " + pb + ". Você venceu!", aposta * 2);
          else if (pv > pb) encerrar("Você venceu: " + pv + " contra " + pb + ".", aposta * 2);
          else if (pv < pb) encerrar("A banca venceu: " + pb + " contra " + pv + ".", 0);
          else encerrar("Empate em " + pv + ". Aposta devolvida.", aposta);
        }
        btnDar.addEventListener("click", function () {
          aposta = Number(corpo.querySelector("#l3c-bj-aposta").value);
          if (aposta > saldo) {
            desenhar("Saldo insuficiente para essa aposta.");
            return;
          }
          saldo -= aposta;
          gravarLocal("ares-l3-blackjack", saldo);
          novoBaralho();
          maoVoce = [baralho.pop(), baralho.pop()];
          maoBanca = [baralho.pop(), baralho.pop()];
          emJogo = true;
          var pv = pontos(maoVoce), pb = pontos(maoBanca);
          if (pv === 21 && pb === 21) {
            encerrar("Blackjack dos dois lados: empate.", aposta);
          } else if (pv === 21) {
            encerrar("Blackjack! Pagamento de 3 para 2.",
              aposta + Math.floor(aposta * 1.5));
          } else if (pb === 21) {
            encerrar("Blackjack da banca.", 0);
          } else desenhar("Sua vez: pedir, parar ou dobrar?");
        });
        btnPedir.addEventListener("click", function () {
          if (!emJogo) return;
          maoVoce.push(baralho.pop());
          if (pontos(maoVoce) > 21) {
            encerrar("Estourou com " + pontos(maoVoce) + ". A banca leva.", 0);
          } else desenhar("Sua vez.");
        });
        btnParar.addEventListener("click", function () {
          if (emJogo) vezDaBanca();
        });
        btnDobrar.addEventListener("click", function () {
          if (!emJogo || maoVoce.length !== 2 || saldo < aposta) return;
          saldo -= aposta;
          aposta *= 2;
          gravarLocal("ares-l3-blackjack", saldo);
          maoVoce.push(baralho.pop());
          if (pontos(maoVoce) > 21) {
            encerrar("Dobrou e estourou com " + pontos(maoVoce) + ".", 0);
          } else vezDaBanca();
        });
        desenhar("Escolha a aposta e dê as cartas.");
      });

    /* 11 · Paciência simplificada (Klondike, virar 1) */
    previa("Paciência",
      "Klondike simplificado e honesto: virar 1 carta, reciclagem ilimitada do monte, sem desfazer. Toque para selecionar e toque no destino.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="pilhas l3c-pac-topo"></div>' +
          '<div class="pilhas l3c-pac-colunas"></div>' +
          '<div class="placar l3c-pac-status"></div>' +
          '<div class="botoes"><button type="button" class="l3c-pac-novo">Novo jogo</button>' +
          '<button type="button" class="secundario l3c-pac-auto">Subir cartas possíveis</button></div>' +
          '<div class="aviso">Colunas: descer alternando cor (vermelho/preto), ' +
          "rei em coluna vazia. Fundações: subir do ás ao rei por naipe. Toque " +
          "numa carta para selecionar (sequência inteira nas colunas) e toque no " +
          "destino; tocar de novo na selecionada tenta mandar para a fundação.</div>";
        var naipes = ["♠︎", "♥︎", "♦︎", "♣︎"];
        var rotulos = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
        var monte, descarte, fundacoes, colunas, selecao, movimentos, fim;
        var elTopo = corpo.querySelector(".l3c-pac-topo");
        var elColunas = corpo.querySelector(".l3c-pac-colunas");
        var status = corpo.querySelector(".l3c-pac-status");
        function vermelha(carta) { return carta.naipe === 1 || carta.naipe === 2; }
        function cartaHTML(carta, sel, dados) {
          if (!carta.virada) {
            return '<button type="button" class="carta-jogo verso" ' + dados + ">·</button>";
          }
          return '<button type="button" class="carta-jogo' +
            (vermelha(carta) ? " vermelha" : "") + (sel ? " sel" : "") + '" ' +
            dados + ">" + esc(rotulos[carta.valor - 1] + naipes[carta.naipe]) + "</button>";
        }
        function desenhar(mensagem) {
          var topo = "";
          topo += monte.length
            ? '<button type="button" class="carta-jogo verso" data-acao="monte" ' +
              'style="width:100%;height:56px;margin:0">monte<br>' + monte.length + "</button>"
            : '<button type="button" class="vazia" data-acao="monte">reciclar</button>';
          topo += descarte.length
            ? cartaHTML(descarte[descarte.length - 1],
                selecao && selecao.origem === "descarte",
                'data-acao="descarte" style="width:100%;height:56px;margin:0"')
            : '<div class="vazia">descarte</div>';
          topo += "<div></div>";
          fundacoes.forEach(function (f, i) {
            topo += f.length
              ? cartaHTML(f[f.length - 1],
                  selecao && selecao.origem === "fundacao" && selecao.coluna === i,
                  'data-acao="fundacao" data-col="' + i +
                  '" style="width:100%;height:56px;margin:0"')
              : '<button type="button" class="vazia" data-acao="fundacao" data-col="' +
                i + '">' + naipes[i] + "</button>";
          });
          elTopo.innerHTML = topo;
          elColunas.innerHTML = colunas.map(function (coluna, ci) {
            if (!coluna.length) {
              return '<div class="coluna-paciencia"><button type="button" class="vazia" ' +
                'data-acao="coluna" data-col="' + ci + '" data-idx="-1">K</button></div>';
            }
            return '<div class="coluna-paciencia">' + coluna.map(function (carta, idx) {
              var sel = selecao && selecao.origem === "coluna" &&
                selecao.coluna === ci && idx >= selecao.idx;
              return cartaHTML(carta, sel,
                'data-acao="coluna" data-col="' + ci + '" data-idx="' + idx + '"');
            }).join("") + "</div>";
          }).join("");
          corpo.querySelectorAll("[data-acao]").forEach(function (b) {
            b.addEventListener("click", function () {
              tocar(b.dataset.acao,
                b.dataset.col === undefined ? -1 : +b.dataset.col,
                b.dataset.idx === undefined ? -1 : +b.dataset.idx);
            });
          });
          var nasFundacoes = fundacoes.reduce(function (s, f) { return s + f.length; }, 0);
          status.innerHTML = "Movimentos <b>" + movimentos + "</b> · fundações <b>" +
            nasFundacoes + "/52</b>" +
            (fim ? " · <b>você completou a paciência!</b>" : "") +
            (mensagem ? "<br>" + esc(mensagem) : "");
        }
        function cartasSelecionadas() {
          if (!selecao) return null;
          if (selecao.origem === "descarte") return descarte.slice(-1);
          if (selecao.origem === "fundacao") return fundacoes[selecao.coluna].slice(-1);
          return colunas[selecao.coluna].slice(selecao.idx);
        }
        function retirarSelecionadas() {
          if (selecao.origem === "descarte") descarte.pop();
          else if (selecao.origem === "fundacao") fundacoes[selecao.coluna].pop();
          else {
            colunas[selecao.coluna].splice(selecao.idx);
            var coluna = colunas[selecao.coluna];
            if (coluna.length && !coluna[coluna.length - 1].virada) {
              coluna[coluna.length - 1].virada = true;
            }
          }
        }
        function podeFundacao(carta, i) {
          if (carta.naipe !== i) return false;
          var f = fundacoes[i];
          return carta.valor === (f.length ? f[f.length - 1].valor + 1 : 1);
        }
        function podeColuna(carta, ci) {
          var coluna = colunas[ci];
          if (!coluna.length) return carta.valor === 13;
          var topo = coluna[coluna.length - 1];
          return topo.virada && topo.valor === carta.valor + 1 &&
            vermelha(topo) !== vermelha(carta);
        }
        function verificarFim() {
          fim = fundacoes.every(function (f) { return f.length === 13; });
        }
        function tentarMover(destino, colDestino) {
          var cartas = cartasSelecionadas();
          if (!cartas || !cartas.length) return false;
          if (destino === "fundacao") {
            if (cartas.length !== 1 || !podeFundacao(cartas[0], colDestino)) return false;
            retirarSelecionadas();
            fundacoes[colDestino].push(cartas[0]);
          } else {
            if (selecao.origem === "coluna" && selecao.coluna === colDestino) return false;
            if (!podeColuna(cartas[0], colDestino)) return false;
            retirarSelecionadas();
            colunas[colDestino] = colunas[colDestino].concat(cartas);
          }
          movimentos++;
          selecao = null;
          verificarFim();
          return true;
        }
        function tocar(acao, col, idx) {
          if (fim) return;
          if (acao === "monte") {
            selecao = null;
            if (monte.length) {
              var carta = monte.pop();
              carta.virada = true;
              descarte.push(carta);
            } else if (descarte.length) {
              monte = descarte.reverse().map(function (c) {
                c.virada = false;
                return c;
              });
              descarte = [];
            }
            movimentos++;
            desenhar();
            return;
          }
          /* com seleção ativa, o toque é destino (ou tenta fundação) */
          if (selecao) {
            var mesma = (acao === selecao.origem &&
              (acao !== "coluna" && acao !== "fundacao" || col === selecao.coluna));
            if (mesma) {
              var cartas = cartasSelecionadas();
              if (cartas.length === 1 && tentarMover("fundacao", cartas[0].naipe)) {
                desenhar();
                return;
              }
              selecao = null;
              desenhar();
              return;
            }
            if (acao === "fundacao" && tentarMover("fundacao", col)) { desenhar(); return; }
            if (acao === "coluna" && tentarMover("coluna", col)) { desenhar(); return; }
            /* destino inválido: troca a seleção para a carta tocada */
          }
          if (acao === "descarte" && descarte.length) {
            selecao = { origem: "descarte" };
          } else if (acao === "fundacao" && fundacoes[col].length) {
            selecao = { origem: "fundacao", coluna: col };
          } else if (acao === "coluna" && idx >= 0 && colunas[col][idx].virada) {
            selecao = { origem: "coluna", coluna: col, idx: idx };
          } else {
            selecao = null;
          }
          desenhar();
        }
        function nova() {
          var baralho = [];
          for (var n = 0; n < 4; n++) for (var v = 1; v <= 13; v++) {
            baralho.push({ valor: v, naipe: n, virada: false });
          }
          embaralhar(baralho);
          colunas = [];
          for (var c = 0; c < 7; c++) {
            var coluna = [];
            for (var k = 0; k <= c; k++) coluna.push(baralho.pop());
            coluna[coluna.length - 1].virada = true;
            colunas.push(coluna);
          }
          monte = baralho;
          descarte = [];
          fundacoes = [[], [], [], []];
          selecao = null; movimentos = 0; fim = false;
          desenhar("Boa sorte. Toque no monte para virar uma carta.");
        }
        corpo.querySelector(".l3c-pac-novo").addEventListener("click", nova);
        corpo.querySelector(".l3c-pac-auto").addEventListener("click", function () {
          var moveu = true, total = 0;
          while (moveu) {
            moveu = false;
            var fontes = [];
            if (descarte.length) fontes.push({ origem: "descarte" });
            colunas.forEach(function (coluna, ci) {
              if (coluna.length && coluna[coluna.length - 1].virada) {
                fontes.push({ origem: "coluna", coluna: ci, idx: coluna.length - 1 });
              }
            });
            for (var i = 0; i < fontes.length; i++) {
              selecao = fontes[i];
              var cartas = cartasSelecionadas();
              if (cartas.length === 1 && tentarMover("fundacao", cartas[0].naipe)) {
                moveu = true; total++;
                break;
              }
            }
          }
          selecao = null;
          desenhar(total ? total + " carta(s) subiram para as fundações."
                         : "Nenhuma carta pode subir agora.");
        });
        nova();
      });

    /* 12 · Horóscopo (tradição/entretenimento, sem base científica) */
    var SIGNOS = [
      ["Capricórnio", "22/12–19/01"], ["Aquário", "20/01–18/02"],
      ["Peixes", "19/02–20/03"], ["Áries", "21/03–19/04"],
      ["Touro", "20/04–20/05"], ["Gêmeos", "21/05–20/06"],
      ["Câncer", "21/06–22/07"], ["Leão", "23/07–22/08"],
      ["Virgem", "23/08–22/09"], ["Libra", "23/09–22/10"],
      ["Escorpião", "23/10–21/11"], ["Sagitário", "22/11–21/12"]
    ];
    previa("Horóscopo do dia · tradição",
      "Leitura diária por signo, no espírito da tradição astrológica. Entretenimento, sem base científica.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos"><label>Seu signo<select id="l3c-signo">' +
          SIGNOS.map(function (s, i) {
            return '<option value="' + i + '">' + esc(s[0]) + " (" + esc(s[1]) + ")</option>";
          }).join("") + "</select></label>" +
          '<label>Ou data de nascimento<input type="date" id="l3c-signo-data"></label></div>' +
          '<div class="detail l3c-horoscopo-saida"></div>' +
          '<div class="aviso">Tradição e entretenimento: astrologia não tem ' +
          "comprovação científica e esta leitura é gerada de frases tradicionais " +
          "sorteadas pela data — a mesma o dia todo para cada signo. Não tome " +
          "decisão importante por causa dela.</div>";
        var gerais = [
          "O dia pede calma antes de responder: uma conversa antiga pode voltar à tona.",
          "Energia boa para organizar o que estava pendente e fechar ciclos pequenos.",
          "Um imprevisto leve muda a rota, mas abre uma possibilidade melhor do que a planejada.",
          "Dia de escutar mais do que falar; alguém próximo tem algo importante a dizer.",
          "A intuição está afiada para perceber o que não foi dito em voz alta.",
          "Bom momento para cuidar do corpo e desacelerar sem culpa.",
          "Uma ideia que parecia esquecida volta com força e pede atenção.",
          "O dia favorece acordos e pontes: ceder um pouco rende mais do que insistir.",
          "Cuidado com gastos por impulso; o desejo passa, a fatura fica.",
          "Trabalho em equipe rende mais do que esforço solitário hoje.",
          "Uma notícia esperada pode chegar por um caminho inesperado.",
          "Dia para revisar planos com carinho, não com cobrança."
        ];
        var focos = [
          "Foco do dia: terminar uma coisa de cada vez.",
          "Foco do dia: dizer não sem se explicar demais.",
          "Foco do dia: guardar um tempo só para você.",
          "Foco do dia: revisar antes de enviar.",
          "Foco do dia: começar pelo mais difícil.",
          "Foco do dia: agradecer quem ajudou no caminho.",
          "Foco do dia: mexer o corpo, nem que seja uma volta no quarteirão.",
          "Foco do dia: anotar as ideias antes que escapem."
        ];
        var palavras = ["paciência", "coragem", "leveza", "atenção", "confiança",
          "curiosidade", "gratidão", "firmeza", "silêncio", "recomeço"];
        var sel = corpo.querySelector("#l3c-signo");
        var saida = corpo.querySelector(".l3c-horoscopo-saida");
        function signoDaData(mes, dia) {
          var limites = [[1, 20], [2, 19], [3, 21], [4, 20], [5, 21], [6, 21],
            [7, 23], [8, 23], [9, 23], [10, 23], [11, 22], [12, 22]];
          for (var i = 0; i < 12; i++) {
            if (mes === limites[i][0]) {
              return dia < limites[i][1] ? i : (i + 1) % 12;
            }
          }
          return 0;
        }
        function mostrar() {
          var indice = +sel.value;
          var rng = rngSemente(hashTexto(hojeISO() + "|horoscopo|" + indice));
          var geral = gerais[Math.floor(rng() * gerais.length)];
          var foco = focos[Math.floor(rng() * focos.length)];
          var palavra = palavras[Math.floor(rng() * palavras.length)];
          var numero = 1 + Math.floor(rng() * 99);
          saida.innerHTML = "<b style='color:#fff;font-size:17px'>" +
            esc(SIGNOS[indice][0]) + "</b> · " + esc(SIGNOS[indice][1]) + "<br>" +
            esc(geral) + "<br>" + esc(foco) + "<br>Palavra do dia: <b style='color:#fff'>" +
            esc(palavra) + "</b> · número da tradição: <b style='color:#fff'>" + numero + "</b>";
          gravarLocal("ares-l3-signo", indice);
        }
        sel.value = String(lerLocal("ares-l3-signo", 0));
        sel.addEventListener("change", mostrar);
        corpo.querySelector("#l3c-signo-data").addEventListener("change", function () {
          if (!this.value) return;
          var p = this.value.split("-");
          sel.value = String(signoDaData(+p[1], +p[2]));
          mostrar();
        });
        mostrar();
      });

    /* 13 · Numerologia (tradição/entretenimento) */
    previa("Numerologia · tradição",
      "Caminho de vida, destino, alma e personalidade pelo nome e data de nascimento, na tabela pitagórica.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          '<label>Nome completo<input type="text" id="l3c-num-nome" autocomplete="off" ' +
          'placeholder="Seu nome"></label>' +
          '<label>Data de nascimento<input type="date" id="l3c-num-data"></label></div>' +
          '<div class="detail l3c-num-saida">Preencha nome e data — o cálculo é ' +
          "feito aqui e nada é salvo.</div>" +
          '<div class="aviso">Tradição e entretenimento, sem base científica. ' +
          "Números mestres 11 e 22 são mantidos sem reduzir, como manda a " +
          "tradição pitagórica mais comum.</div>";
        var significados = {
          1: "início, independência e vontade de abrir caminho",
          2: "parceria, sensibilidade e diplomacia",
          3: "expressão, criatividade e comunicação",
          4: "ordem, trabalho e construção paciente",
          5: "mudança, liberdade e movimento",
          6: "cuidado, família e responsabilidade afetiva",
          7: "introspecção, estudo e busca de sentido",
          8: "realização material, gestão e ambição prática",
          9: "compaixão, desapego e visão ampla",
          11: "número mestre: intuição e inspiração (na tradição)",
          22: "número mestre: construir algo grande e duradouro (na tradição)"
        };
        function reduzir(n) {
          while (n > 9 && n !== 11 && n !== 22) {
            n = String(n).split("").reduce(function (s, d) { return s + Number(d); }, 0);
          }
          return n;
        }
        var tabela = {};
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach(function (letra, i) {
          tabela[letra] = (i % 9) + 1;
        });
        function somarNome(nome, filtro) {
          var limpo = nome.toUpperCase().normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z]/g, "");
          var soma = 0;
          limpo.split("").forEach(function (letra) {
            var vogal = "AEIOU".indexOf(letra) >= 0;
            if (filtro === "vogais" && !vogal) return;
            if (filtro === "consoantes" && vogal) return;
            soma += tabela[letra];
          });
          return soma ? reduzir(soma) : null;
        }
        function calcular() {
          var nome = corpo.querySelector("#l3c-num-nome").value;
          var data = corpo.querySelector("#l3c-num-data").value;
          var saida = corpo.querySelector(".l3c-num-saida");
          var partes = [];
          if (data) {
            var somaData = data.replace(/\D/g, "").split("")
              .reduce(function (s, d) { return s + Number(d); }, 0);
            var caminho = reduzir(somaData);
            partes.push(["Caminho de vida (data)", caminho]);
          }
          if (nome.trim()) {
            partes.push(["Destino (nome todo)", somarNome(nome, "tudo")]);
            partes.push(["Alma (vogais)", somarNome(nome, "vogais")]);
            partes.push(["Personalidade (consoantes)", somarNome(nome, "consoantes")]);
          }
          partes = partes.filter(function (p) { return p[1]; });
          if (!partes.length) {
            saida.textContent = "Preencha nome e data — o cálculo é feito aqui e nada é salvo.";
            return;
          }
          saida.innerHTML = partes.map(function (p) {
            return "<b style='color:#fff'>" + esc(p[0]) + ": " + p[1] + "</b> — " +
              esc(significados[p[1]] || "") + ".";
          }).join("<br>");
        }
        corpo.querySelector("#l3c-num-nome").addEventListener("input", calcular);
        corpo.querySelector("#l3c-num-data").addEventListener("change", calcular);
      });

    /* 14 · Tarô (tradição; cartas em CSS/texto, sem imagens)
       Arcanos maiores + menores gerados por naipe/valor. */
    var ARCANOS = [
      ["O Louco", "0", "começo, salto de fé e liberdade", "imprudência e distração"],
      ["O Mago", "I", "habilidade, iniciativa e recursos à mão", "dispersão e truques"],
      ["A Sacerdotisa", "II", "intuição, silêncio e conhecimento oculto", "segredos e afastamento"],
      ["A Imperatriz", "III", "abundância, cuidado e criação", "excesso e dependência"],
      ["O Imperador", "IV", "estrutura, autoridade e ordem", "rigidez e controle"],
      ["O Hierofante", "V", "tradição, ensino e valores compartilhados", "dogma e conformismo"],
      ["Os Enamorados", "VI", "escolha, vínculo e alinhamento de valores", "dúvida e desalinhamento"],
      ["O Carro", "VII", "direção, vitória e força de vontade", "pressa e perda de rumo"],
      ["A Força", "VIII", "coragem gentil e domínio de si", "impaciência consigo"],
      ["O Eremita", "IX", "recolhimento, busca interior e sabedoria", "isolamento excessivo"],
      ["A Roda da Fortuna", "X", "virada de ciclo e sorte em movimento", "resistência à mudança"],
      ["A Justiça", "XI", "equilíbrio, verdade e consequências", "injustiça percebida e viés"],
      ["O Enforcado", "XII", "pausa, nova perspectiva e entrega", "estagnação e sacrifício inútil"],
      ["A Morte", "XIII", "fim de ciclo e transformação (não é literal)", "apego ao que já acabou"],
      ["A Temperança", "XIV", "moderação, mistura paciente e cura", "desequilíbrio e pressa"],
      ["O Diabo", "XV", "apegos, excessos e o que prende", "libertar-se de um vício ou padrão"],
      ["A Torre", "XVI", "ruptura que derruba o que era frágil", "medo da mudança necessária"],
      ["A Estrela", "XVII", "esperança, calma e renovação", "desânimo passageiro"],
      ["A Lua", "XVIII", "sonhos, incerteza e o inconsciente", "confusão se dissipando"],
      ["O Sol", "XIX", "clareza, alegria e vitalidade", "otimismo exagerado"],
      ["O Julgamento", "XX", "despertar, chamado e balanço de vida", "autocrítica paralisante"],
      ["O Mundo", "XXI", "conclusão, integração e realização", "ciclo quase fechado, falta um passo"]
    ];
    previa("Tarô · tradição",
      "Tire 1 carta ou 3 (passado, presente e futuro) do baralho completo de 78, desenhado em texto. Tradição e entretenimento.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="botoes"><button type="button" class="l3c-taro-1">Tirar 1 carta</button>' +
          '<button type="button" class="secundario l3c-taro-3">Tirar 3 cartas</button></div>' +
          '<div class="l3c-taro-saida" style="margin-top:14px"></div>' +
          '<div class="aviso">Tradição e entretenimento, sem base científica e ' +
          "sem poder de prever o futuro: use como espelho para pensar. As cartas " +
          "seguem a tradição Rider-Waite (domínio público), desenhadas aqui em " +
          "CSS e texto, sem baixar imagem nenhuma.</div>";
        var naipesMenores = [
          ["Paus", "♣︎", "ação, trabalho e energia"],
          ["Copas", "♥︎", "sentimentos e relações"],
          ["Espadas", "♠︎", "mente, conflito e verdade"],
          ["Ouros", "♦︎", "dinheiro, corpo e mundo material"]
        ];
        var valoresMenores = [
          ["Ás", "semente e começo"], ["Dois", "escolha e equilíbrio"],
          ["Três", "crescimento e colaboração"], ["Quatro", "estabilidade e pausa"],
          ["Cinco", "conflito e perda"], ["Seis", "harmonia e reconhecimento"],
          ["Sete", "estratégia e perseverança"], ["Oito", "movimento e esforço"],
          ["Nove", "quase lá, resistência"], ["Dez", "conclusão e peso do ciclo"],
          ["Valete", "curiosidade e notícia"], ["Cavaleiro", "impulso e busca"],
          ["Rainha", "cuidado maduro e intuição prática"],
          ["Rei", "domínio e responsabilidade"]
        ];
        function baralho() {
          var cartas = ARCANOS.map(function (a) {
            return { nome: a[0], simbolo: a[1], direito: a[2], invertido: a[3] };
          });
          naipesMenores.forEach(function (naipe) {
            valoresMenores.forEach(function (valor) {
              cartas.push({
                nome: valor[0] + " de " + naipe[0],
                simbolo: naipe[1],
                direito: valor[1] + ", no campo de " + naipe[2],
                invertido: "o avesso de: " + valor[1] + " (" + naipe[2] + ")"
              });
            });
          });
          return cartas;
        }
        function tirar(quantidade) {
          var cartas = embaralhar(baralho());
          var posicoes = quantidade === 3
            ? ["Passado", "Presente", "Futuro"] : ["Sua carta"];
          var sorteadas = cartas.slice(0, quantidade).map(function (carta, i) {
            return { carta: carta, posicao: posicoes[i],
                     invertida: Math.random() < 0.25 };
          });
          corpo.querySelector(".l3c-taro-saida").innerHTML =
            sorteadas.map(function (s) {
              return '<span class="carta-taro' + (s.invertida ? " invertida" : "") + '">' +
                '<span class="label">' + esc(s.posicao) + "</span>" +
                '<span class="simbolo">' + esc(s.carta.simbolo) + "</span>" +
                '<span class="nome">' + esc(s.carta.nome) +
                (s.invertida ? " (invertida)" : "") + "</span></span>";
            }).join("") +
            '<div class="detail" style="margin-top:6px">' +
            sorteadas.map(function (s) {
              return "<b style='color:#fff'>" + esc(s.posicao) + " · " +
                esc(s.carta.nome) + (s.invertida ? " invertida" : "") + ":</b> " +
                esc(s.invertida ? s.carta.invertido : s.carta.direito) + ".";
            }).join("<br>") + "</div>";
        }
        corpo.querySelector(".l3c-taro-1").addEventListener("click", function () { tirar(1); });
        corpo.querySelector(".l3c-taro-3").addEventListener("click", function () { tirar(3); });
      });

    var catalogo = (ctx && ctx.catalogo) || window.AresCatalogo;
    if (catalogo && typeof catalogo.registrar === "function") {
      try {
        catalogo.registrar([
          { titulo: "Sudoku do dia", aba: ctx.categoria || "cultura", sinonimos: "sudoku quebra-cabeça números" },
          { titulo: "Forca", aba: ctx.categoria || "cultura", sinonimos: "palavra letras jogo da forca" },
          { titulo: "Termo do dia", aba: ctx.categoria || "cultura", sinonimos: "termo palavra de 5 letras wordle" },
          { titulo: "Mini palavras cruzadas", aba: ctx.categoria || "cultura", sinonimos: "cruzadas palavras cruzadas" },
          { titulo: "Jogo da velha contra a IA", aba: ctx.categoria || "cultura", sinonimos: "velha tic tac toe" },
          { titulo: "Jogo da memória", aba: ctx.categoria || "cultura", sinonimos: "memória pares cartas" },
          { titulo: "Campo minado", aba: ctx.categoria || "cultura", sinonimos: "minas bandeira minesweeper" },
          { titulo: "2048", aba: ctx.categoria || "cultura", sinonimos: "2048 blocos juntar números" },
          { titulo: "Cobrinha", aba: ctx.categoria || "cultura", sinonimos: "cobra snake" },
          { titulo: "Blackjack", aba: ctx.categoria || "cultura", sinonimos: "21 cartas fichas" },
          { titulo: "Paciência", aba: ctx.categoria || "cultura", sinonimos: "paciência klondike cartas solitário" },
          { titulo: "Horóscopo do dia · tradição", aba: ctx.categoria || "cultura", sinonimos: "signo astrologia horóscopo" },
          { titulo: "Numerologia · tradição", aba: ctx.categoria || "cultura", sinonimos: "número caminho de vida nome" },
          { titulo: "Tarô · tradição", aba: ctx.categoria || "cultura", sinonimos: "tarô cartas arcanos" }
        ]);
      } catch (e) { /* busca é opcional */ }
    }
  }

  window.AresExtraLote3Cultura = { iniciar: iniciar };
})();
