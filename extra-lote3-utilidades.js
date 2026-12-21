/* Ares — LOTE 3 · Utilidades: ferramentas locais/offline (senhas,
   cronômetro, lanterna, nível, bússola, conversores, datas,
   constantes, tabela periódica, cozinha, idioma, compartilhar,
   dados do app, leitor QR/Pix/boleto). PhET é LINK (frame-src é
   'none'; iframe exigiria frame-src https://phet.colorado.edu).
   Câmera/sensores só no clique e desligam ao recolher/ocultar.
   Senhas nunca são salvas. Contrato:
   window.AresExtraLote3Utilidades = { iniciar(ctx) } 1x ao abrir
   a aba; anexa h2.sub + div.grid em ctx.secao. Sem domínio CSP novo.
   PRÉVIAS: card compacto + botão Abrir; pesado em div.completo
   escondido, inicializa na 1ª expansão, recolher pausa. Se
   window.AresPrevia.registrar existir, registramos ganchos
   idempotentes; o botão próprio é quem alterna. */
(function () {
  "use strict";
  if (window.AresExtraLote3Utilidades) return;
  var iniciado = false;

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;
    var esc = ctx.esc || function (s) { return String(s == null ? "" : s); };
    var urlSegura = ctx.urlSegura || function (u) {
      return /^https?:\/\//i.test(String(u || "")) ? String(u) : "";
    };

    if (!document.getElementById("l3u-estilo")) {
      var st = document.createElement("style");
      st.id = "l3u-estilo";
      st.textContent =
        ".l3u .completo{margin-top:12px}.l3u .completo[hidden]{display:none}" +
        ".l3u .l3u-abrir{margin-top:12px}" +
        ".l3u .res{margin-top:12px;display:grid;gap:6px}" +
        ".l3u .res .linha{display:flex;justify-content:space-between;gap:12px;" +
        "border-bottom:1px solid rgba(255,255,255,.08);padding:5px 0;font-size:14px}" +
        ".l3u .res .linha b{color:#fff;font-variant-numeric:tabular-nums;text-align:right}" +
        ".l3u .res .linha span{color:#cfcfcf}" +
        ".l3u .destaque{font-size:26px;font-weight:800;color:#fff;margin-top:10px;" +
        "font-variant-numeric:tabular-nums;overflow-wrap:anywhere}" +
        ".l3u .aviso{color:#9a9a9a;font-size:12.5px;line-height:1.5;margin-top:10px}" +
        ".l3u .botoes{display:flex;gap:8px;flex-wrap:wrap;align-items:center}" +
        ".l3u .botoes button{margin-top:12px}" +
        ".l3u .botoes button.secundario{margin-left:0}" +
        ".l3u label.check{display:flex;gap:8px;align-items:center;font-size:14px;" +
        "color:#cfcfcf;text-transform:none;letter-spacing:0}" +
        ".l3u label.check input{width:auto}" +
        ".l3u textarea{width:100%;background:rgba(0,0,0,.45);color:#f2f2f2;" +
        "border:1px solid rgba(255,255,255,.22);border-radius:12px;padding:11px 12px;" +
        "font-size:15px;font-family:inherit;min-height:76px;resize:vertical}" +
        ".l3u .mono{font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all}" +
        ".l3u .relogio{font-size:44px;font-weight:800;color:#fff;margin-top:8px;" +
        "font-variant-numeric:tabular-nums;letter-spacing:.02em}" +
        ".l3u .mostrador{position:relative;width:190px;height:190px;margin:14px auto 4px;" +
        "border:1px solid rgba(255,255,255,.25);border-radius:50%;background:#0a0a0a}" +
        ".l3u .mostrador .cruz{position:absolute;background:rgba(255,255,255,.18)}" +
        ".l3u .bolha{position:absolute;width:34px;height:34px;border-radius:50%;" +
        "background:#fff;left:50%;top:50%;transform:translate(-50%,-50%)}" +
        ".l3u .bolha.centro{background:#e11d2e}" +
        ".l3u .agulha{position:absolute;left:50%;top:50%;width:4px;height:82px;" +
        "background:linear-gradient(180deg,#e11d2e 50%,#f2f2f2 50%);" +
        "transform-origin:50% 50%;margin:-41px 0 0 -2px;border-radius:2px}" +
        ".l3u .ponto-cardeal{position:absolute;font-weight:800;color:#fff;font-size:15px}" +
        ".l3u video{width:100%;border-radius:14px;margin-top:12px;background:#000;" +
        "aspect-ratio:4/3;object-fit:cover}" +
        ".l3u .grade-periodica{display:grid;grid-template-columns:repeat(18,1fr);" +
        "gap:2px;margin-top:12px}" +
        ".l3u .elemento{margin:0;padding:3px 0;border-radius:4px;background:#161616;" +
        "border:1px solid rgba(255,255,255,.14);color:#f2f2f2;font-size:10px;" +
        "font-weight:700;box-shadow:none;line-height:1.25;min-width:0}" +
        ".l3u .elemento small{display:block;font-size:8px;color:#9a9a9a;font-weight:400}" +
        ".l3u .elemento:hover{filter:brightness(1.5);box-shadow:none}" +
        ".l3u .elemento.sel{border-color:#e11d2e;color:#fff}" +
        ".l3u .legenda-cat{font-size:11.5px;color:#9a9a9a;margin-top:8px;line-height:1.7}" +
        ".l3u .legenda-cat i{display:inline-block;width:9px;height:9px;border-radius:2px;" +
        "margin:0 4px 0 10px;vertical-align:-1px}" +
        ".l3u ul.simples{list-style:none;margin-top:10px;display:grid;gap:4px;padding:0}" +
        ".l3u ul.simples li{font-size:14px;color:#cfcfcf;padding:6px 8px;" +
        "border-bottom:1px solid rgba(255,255,255,.07);line-height:1.45}" +
        ".l3u ul.simples b{color:#fff}";
      document.head.appendChild(st);
    }

    var titulo = document.createElement("h2");
    titulo.className = "sub";
    titulo.textContent = "Ferramentas de bolso";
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
      card.className = "card l3u" + (largo ? " wide" : "");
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
      botao.className = "l3u-abrir";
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
    function num(v) {
      if (v == null) return NaN;
      var s = String(v).replace(/[R$\s%]/g, "");
      if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
      var n = parseFloat(s);
      return isFinite(n) ? n : NaN;
    }
    function fmt(v, casas) {
      if (!isFinite(v)) return "—";
      if (v !== 0 && (Math.abs(v) < 0.000001 || Math.abs(v) >= 1e15)) {
        return v.toExponential(4).replace(".", ",");
      }
      return Number(v.toFixed(casas == null ? 6 : casas)).toLocaleString("pt-BR",
        { maximumFractionDigits: casas == null ? 6 : casas });
    }
    function campo(id, rotulo, valor, tipo) {
      return "<label>" + esc(rotulo) + '<input id="' + id + '" type="' +
        (tipo || "text") + '" inputmode="decimal" autocomplete="off" value="' +
        esc(valor) + '"></label>';
    }
    function linhas(pares) {
      return '<div class="res">' + pares.map(function (p) {
        return '<div class="linha"><span>' + esc(p[0]) + "</span><b>" +
          esc(p[1]) + "</b></div>";
      }).join("") + "</div>";
    }
    function val(corpo, id) { var e = corpo.querySelector("#" + id); return e ? num(e.value) : NaN; }
    function aoDigitar(corpo, fn) {
      corpo.addEventListener("input", fn);
      corpo.addEventListener("change", fn);
      fn();
    }
    function copiar(texto, botao) {
      function ok() {
        if (!botao) return;
        var antes = botao.textContent;
        botao.textContent = "Copiado";
        setTimeout(function () { botao.textContent = antes; }, 1600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texto).then(ok, function () { reserva(); });
      } else reserva();
      function reserva() {
        var ta = document.createElement("textarea");
        ta.value = texto;
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); ok(); } catch (e) { /* sem reserva */ }
        ta.remove();
      }
    }
        function temporizador(ms, tick) {
      var id = null;
      return {
        ligar: function () {
          if (id !== null) return;
          id = setInterval(function () { if (secaoVisivel()) tick(); }, ms);
        },
        desligar: function () { if (id !== null) { clearInterval(id); id = null; } },
        ligado: function () { return id !== null; }
      };
    }

    /* 1 · Gerador de senhas (crypto, nunca salva) */
    previa("Gerador de senhas",
      "Senha forte gerada no aparelho com aleatoriedade criptográfica. Não é salva em lugar nenhum.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' + campo("l3u-senha-tam", "Tamanho (8 a 64)", "16") +
          "</div>" +
          '<div class="campos" style="grid-template-columns:1fr 1fr">' +
          '<label class="check"><input type="checkbox" id="l3u-senha-mai" checked> Maiúsculas</label>' +
          '<label class="check"><input type="checkbox" id="l3u-senha-min" checked> Minúsculas</label>' +
          '<label class="check"><input type="checkbox" id="l3u-senha-num" checked> Números</label>' +
          '<label class="check"><input type="checkbox" id="l3u-senha-sim" checked> Símbolos</label>' +
          "</div>" +
          '<input id="l3u-senha-saida" class="mono" readonly style="margin-top:12px" ' +
          'aria-label="Senha gerada">' +
          '<div class="detail l3u-senha-forca"></div>' +
          '<div class="botoes"><button type="button" class="l3u-senha-gerar">Gerar outra</button>' +
          '<button type="button" class="secundario l3u-senha-copiar">Copiar</button></div>' +
          '<div class="aviso">Gerada com crypto.getRandomValues e descartada ao ' +
          "fechar: nada fica salvo no aparelho nem sai dele. Guarde num gerenciador " +
          "de senhas; não reuse a mesma senha em vários lugares.</div>";
        var saida = corpo.querySelector("#l3u-senha-saida");
        var forca = corpo.querySelector(".l3u-senha-forca");
        function gerar() {
          var tam = Math.min(64, Math.max(8, Math.round(val(corpo, "l3u-senha-tam") || 16)));
          var grupos = [];
          if (corpo.querySelector("#l3u-senha-mai").checked) grupos.push("ABCDEFGHJKLMNPQRSTUVWXYZ");
          if (corpo.querySelector("#l3u-senha-min").checked) grupos.push("abcdefghijkmnpqrstuvwxyz");
          if (corpo.querySelector("#l3u-senha-num").checked) grupos.push("23456789");
          if (corpo.querySelector("#l3u-senha-sim").checked) grupos.push("!@#$%&*+-_=?.");
          if (!grupos.length) { forca.textContent = "Marque pelo menos um tipo de caractere."; return; }
          var alfabeto = grupos.join("");
          function sorteio(n) {
            var limite = Math.floor(4294967296 / n) * n, buf = new Uint32Array(1);
            do { crypto.getRandomValues(buf); } while (buf[0] >= limite);
            return buf[0] % n;
          }
          var chars = grupos.map(function (g) { return g[sorteio(g.length)]; });
          while (chars.length < tam) chars.push(alfabeto[sorteio(alfabeto.length)]);
          for (var i = chars.length - 1; i > 0; i--) {
            var j = sorteio(i + 1), t = chars[i]; chars[i] = chars[j]; chars[j] = t;
          }
          saida.value = chars.join("");
          var bits = Math.round(tam * Math.log2(alfabeto.length));
          forca.textContent = "Força estimada: ~" + bits + " bits (" +
            (bits < 60 ? "fraca" : bits < 80 ? "razoável" : bits < 110 ? "forte" : "muito forte") +
            "). Letras parecidas (I, l, O, 0, 1) ficam de fora para não confundir.";
        }
        corpo.querySelector(".l3u-senha-gerar").addEventListener("click", gerar);
        corpo.querySelector(".l3u-senha-copiar").addEventListener("click", function () {
          if (saida.value) copiar(saida.value, this);
        });
        corpo.addEventListener("change", gerar);
        gerar();
      });

    /* 2 · Cronômetro + temporizador utilitário
       Pausam ao recolher ou ocultar a aba (não são alarme). */
    var pausarRelogios = null;
    previa("Cronômetro e temporizador",
      "Cronômetro com voltas e contagem regressiva com aviso sonoro. Pausam ao sair da aba — não substituem um alarme.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="label">Cronômetro</div>' +
          '<div class="relogio l3u-crono">00:00,0</div>' +
          '<div class="botoes"><button type="button" class="l3u-crono-btn">Iniciar</button>' +
          '<button type="button" class="secundario l3u-crono-volta">Volta</button>' +
          '<button type="button" class="secundario l3u-crono-zerar">Zerar</button></div>' +
          '<ul class="simples l3u-crono-voltas"></ul>' +
          '<div class="label" style="margin-top:18px">Temporizador</div>' +
          '<div class="campos">' + campo("l3u-temp-min", "Minutos", "5") +
          campo("l3u-temp-seg", "Segundos", "0") + "</div>" +
          '<div class="relogio l3u-temp">05:00</div>' +
          '<div class="botoes"><button type="button" class="l3u-temp-btn">Iniciar</button>' +
          '<button type="button" class="secundario l3u-temp-zerar">Zerar</button></div>' +
          '<div class="aviso">Ao recolher o card ou trocar de aba, os dois pausam ' +
          "(o temporizador não apita com o app em segundo plano). Para compromisso " +
          "importante, use o alarme do relógio do celular.</div>";
        var elCrono = corpo.querySelector(".l3u-crono");
        var btnCrono = corpo.querySelector(".l3u-crono-btn");
        var elVoltas = corpo.querySelector(".l3u-crono-voltas");
        var elTemp = corpo.querySelector(".l3u-temp");
        var btnTemp = corpo.querySelector(".l3u-temp-btn");
        var crono = { acumulado: 0, desde: 0, rodando: false, voltas: [] };
        var temp = { restante: 300000, desde: 0, rodando: false };
        function fmtCrono(ms) {
          var d = Math.floor(ms / 100), s = Math.floor(d / 10), m = Math.floor(s / 60);
          return ("0" + m).slice(-2) + ":" + ("0" + (s % 60)).slice(-2) + "," + (d % 10);
        }
        function fmtTemp(ms) {
          var s = Math.max(0, Math.ceil(ms / 1000));
          return ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + (s % 60)).slice(-2);
        }
        function tempoCrono() {
          return crono.acumulado + (crono.rodando ? Date.now() - crono.desde : 0);
        }
        function tempoTemp() {
          return temp.restante - (temp.rodando ? Date.now() - temp.desde : 0);
        }
        function apitar() {
          try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            var ac = new AC(), o = ac.createOscillator(), g = ac.createGain();
            o.frequency.value = 880; o.connect(g); g.connect(ac.destination);
            g.gain.setValueAtTime(0.25, ac.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 1.2);
            o.start(); o.stop(ac.currentTime + 1.25);
          } catch (e) { /* sem som, sem problema */ }
          if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        }
        var relogio = temporizador(100, function () {
          elCrono.textContent = fmtCrono(tempoCrono());
          if (temp.rodando) {
            var falta = tempoTemp();
            elTemp.textContent = fmtTemp(falta);
            if (falta <= 0) {
              temp.rodando = false; temp.restante = 0;
              btnTemp.textContent = "Iniciar";
              elTemp.textContent = "00:00 · acabou";
              apitar();
            }
          }
          if (!crono.rodando && !temp.rodando) relogio.desligar();
        });
        function pausarCrono() {
          if (crono.rodando) {
            crono.acumulado = tempoCrono(); crono.rodando = false;
            btnCrono.textContent = "Continuar";
          }
          elCrono.textContent = fmtCrono(tempoCrono());
          if (!temp.rodando) relogio.desligar();
        }
        function pausarTemp() {
          if (temp.rodando) {
            temp.restante = Math.max(0, tempoTemp()); temp.rodando = false;
            btnTemp.textContent = "Continuar";
          }
          elTemp.textContent = fmtTemp(tempoTemp());
          if (!crono.rodando) relogio.desligar();
        }
        function pausarTudo() { pausarCrono(); pausarTemp(); }
        pausarRelogios = pausarTudo;
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) pausarTudo();
        });
        btnCrono.addEventListener("click", function () {
          if (crono.rodando) { pausarCrono(); return; }
          crono.desde = Date.now(); crono.rodando = true;
          btnCrono.textContent = "Pausar"; relogio.ligar();
        });
        corpo.querySelector(".l3u-crono-volta").addEventListener("click", function () {
          var t = tempoCrono();
          if (!t) return;
          var anterior = crono.voltas.length ? crono.voltas[crono.voltas.length - 1] : 0;
          crono.voltas.push(t);
          var li = document.createElement("li");
          li.innerHTML = "<b>Volta " + crono.voltas.length + "</b> · " +
            esc(fmtCrono(t - anterior)) + " (total " + esc(fmtCrono(t)) + ")";
          elVoltas.insertBefore(li, elVoltas.firstChild);
        });
        corpo.querySelector(".l3u-crono-zerar").addEventListener("click", function () {
          crono.acumulado = 0; crono.rodando = false; crono.voltas = [];
          elVoltas.innerHTML = ""; elCrono.textContent = "00:00,0";
          btnCrono.textContent = "Iniciar";
        });
        function lerTemp() {
          var m = Math.max(0, val(corpo, "l3u-temp-min") || 0);
          var s = Math.max(0, val(corpo, "l3u-temp-seg") || 0);
          temp.restante = (m * 60 + s) * 1000;
          elTemp.textContent = fmtTemp(temp.restante);
        }
        corpo.querySelector("#l3u-temp-min").addEventListener("input", function () {
          if (!temp.rodando) lerTemp();
        });
        corpo.querySelector("#l3u-temp-seg").addEventListener("input", function () {
          if (!temp.rodando) lerTemp();
        });
        btnTemp.addEventListener("click", function () {
          if (temp.rodando) { pausarTemp(); return; }
          if (temp.restante <= 0) lerTemp();
          if (temp.restante <= 0) return;
          temp.desde = Date.now(); temp.rodando = true;
          btnTemp.textContent = "Pausar"; relogio.ligar();
        });
        corpo.querySelector(".l3u-temp-zerar").addEventListener("click", function () {
          temp.rodando = false; lerTemp(); btnTemp.textContent = "Iniciar";
        });
      }, function () { if (pausarRelogios) pausarRelogios(); });

    /* 3 · Lanterna de tela (branca / vermelha / SOS) */
    var fecharLanterna = null;
    previa("Lanterna de tela",
      "Tela cheia branca ou vermelha (poupa a visão noturna) e sinal SOS piscando. Toque para fechar.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="botoes">' +
          '<button type="button" data-cor="#ffffff">Branca</button>' +
          '<button type="button" class="secundario" data-cor="#c40000">Vermelha</button>' +
          '<button type="button" class="secundario" data-cor="sos">SOS</button></div>' +
          '<div class="aviso">É a tela acesa, não o flash da câmera: aumente o ' +
          "brilho do celular para clarear mais. A vermelha atrapalha menos a " +
          "visão no escuro. Toque em qualquer lugar para fechar.</div>";
        var tela = null, sosTimer = null, trava = null;
        function fechar() {
          if (sosTimer) { clearTimeout(sosTimer); sosTimer = null; }
          if (trava && trava.release) { trava.release().catch(function () {}); trava = null; }
          if (tela) { tela.remove(); tela = null; }
        }
        fecharLanterna = fechar;
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) fechar();
        });
        corpo.querySelectorAll("button[data-cor]").forEach(function (b) {
          b.addEventListener("click", function () {
            fechar();
            tela = document.createElement("div");
            tela.setAttribute("role", "button");
            tela.setAttribute("aria-label", "Fechar lanterna");
            tela.style.cssText = "position:fixed;inset:0;z-index:9999;cursor:pointer;" +
              "background:" + (b.dataset.cor === "sos" ? "#ffffff" : b.dataset.cor);
            document.body.appendChild(tela);
            tela.addEventListener("click", fechar);
            if (navigator.wakeLock && navigator.wakeLock.request) {
              navigator.wakeLock.request("screen").then(function (t) { trava = t; },
                function () { /* sem trava, a tela pode apagar sozinha */ });
            }
            if (b.dataset.cor === "sos") {
              /* ... --- ... com unidade de 220ms */
              /* pares [aceso, duracao em unidades]: ... --- ... */
              var seq = [[1,1],[0,1],[1,1],[0,1],[1,1],[0,3],
                         [1,3],[0,1],[1,3],[0,1],[1,3],[0,3],
                         [1,1],[0,1],[1,1],[0,1],[1,1],[0,7]];
              var i = 0;
              (function passo() {
                if (!tela) return;
                if (!secaoVisivel()) { fechar(); return; }
                var etapa = seq[i % seq.length];
                tela.style.background = etapa[0] ? "#ffffff" : "#000000";
                i++;
                sosTimer = setTimeout(passo, etapa[1] * 220);
              })();
            }
          });
        });
      }, function () { if (fecharLanterna) fecharLanterna(); });

    /* 4 · Nível / inclinômetro (DeviceOrientation, no clique) */
    var pararNivel = null;
    previa("Nível e inclinômetro",
      "Bolha de nível e graus de inclinação usando o sensor de orientação do celular.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="mostrador"><div class="cruz" style="left:50%;top:0;width:1px;height:100%"></div>' +
          '<div class="cruz" style="top:50%;left:0;height:1px;width:100%"></div>' +
          '<div class="bolha l3u-nivel-bolha"></div></div>' +
          '<div class="detail l3u-nivel-txt" style="text-align:center">Sensor desligado.</div>' +
          '<div class="botoes"><button type="button" class="l3u-nivel-btn">Ligar sensor</button>' +
          '<button type="button" class="secundario l3u-nivel-cal">Calibrar aqui (zero)</button></div>' +
          '<div class="aviso">Precisa do sensor de orientação e de contexto seguro ' +
          "(HTTPS ou app instalado). Sem sensor, o card avisa em vez de fingir. " +
          "A calibração zera na posição atual — útil apoiando o celular na superfície.</div>";
        var bolha = corpo.querySelector(".l3u-nivel-bolha");
        var txt = corpo.querySelector(".l3u-nivel-txt");
        var btn = corpo.querySelector(".l3u-nivel-btn");
        var ligado = false, recebeu = false, cal = { beta: 0, gamma: 0 }, ultimo = null;
        function aoOrientar(e) {
          if (e.beta == null || e.gamma == null) return;
          recebeu = true; ultimo = e;
          var beta = e.beta - cal.beta, gamma = e.gamma - cal.gamma;
          var x = Math.max(-1, Math.min(1, gamma / 45));
          var y = Math.max(-1, Math.min(1, beta / 45));
          bolha.style.left = (50 + x * 38) + "%";
          bolha.style.top = (50 + y * 38) + "%";
          var inclinacao = Math.sqrt(beta * beta + gamma * gamma);
          bolha.classList.toggle("centro", inclinacao < 1);
          txt.textContent = "Frente-trás " + fmt(beta, 1) + "° · lados " +
            fmt(gamma, 1) + "° · inclinação total " + fmt(inclinacao, 1) + "°" +
            (inclinacao < 1 ? " · nivelado" : "");
        }
        function parar() {
          if (!ligado) return;
          ligado = false;
          window.removeEventListener("deviceorientation", aoOrientar);
          btn.textContent = "Ligar sensor";
          txt.textContent = "Sensor desligado.";
        }
        pararNivel = parar;
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) parar();
        });
        btn.addEventListener("click", function () {
          if (ligado) { parar(); return; }
          if (!("DeviceOrientationEvent" in window)) {
            txt.textContent = "Este aparelho/navegador não expõe sensor de orientação.";
            return;
          }
          function comecar() {
            ligado = true; recebeu = false;
            window.addEventListener("deviceorientation", aoOrientar);
            btn.textContent = "Desligar sensor";
            txt.textContent = "Esperando o sensor… mexa o celular.";
            setTimeout(function () {
              if (ligado && !recebeu) {
                txt.textContent = "Nenhum dado do sensor chegou. Pode não haver " +
                  "giroscópio/acelerômetro acessível neste aparelho, ou o navegador bloqueou.";
              }
            }, 3500);
          }
          if (typeof DeviceOrientationEvent.requestPermission === "function") {
            DeviceOrientationEvent.requestPermission().then(function (r) {
              if (r === "granted") comecar();
              else txt.textContent = "Permissão do sensor negada.";
            }, function () { txt.textContent = "Não foi possível pedir permissão do sensor."; });
          } else comecar();
        });
        corpo.querySelector(".l3u-nivel-cal").addEventListener("click", function () {
          if (ultimo) { cal = { beta: ultimo.beta, gamma: ultimo.gamma }; aoOrientar(ultimo); }
        });
      }, function () { if (pararNivel) pararNivel(); });

    /* 5 · Bússola (sensor; sem sensor, rumo do GPS andando) */
    var pararBussola = null;
    previa("Bússola",
      "Rumo pelo sensor magnético quando existe; sem sensor, usa o rumo do GPS enquanto você anda — parado, ele não inventa direção.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="mostrador">' +
          '<span class="ponto-cardeal" style="top:6px;left:50%;transform:translateX(-50%);color:#e11d2e">N</span>' +
          '<span class="ponto-cardeal" style="bottom:6px;left:50%;transform:translateX(-50%)">S</span>' +
          '<span class="ponto-cardeal" style="right:10px;top:50%;transform:translateY(-50%)">L</span>' +
          '<span class="ponto-cardeal" style="left:10px;top:50%;transform:translateY(-50%)">O</span>' +
          '<div class="agulha l3u-bussola-agulha"></div></div>' +
          '<div class="detail l3u-bussola-txt" style="text-align:center">Desligada.</div>' +
          '<div class="botoes"><button type="button" class="l3u-bussola-btn">Ligar bússola</button>' +
          '<button type="button" class="secundario l3u-bussola-gps">Rumo pelo GPS</button></div>' +
          '<div class="aviso">A ponta vermelha aponta para onde o topo do celular ' +
          "está virado. Longe de ímãs e metal, o sensor magnético acerta melhor. " +
          "O rumo do GPS só existe em movimento e mostra a direção do deslocamento, " +
          "não para onde o celular aponta.</div>";
        var agulha = corpo.querySelector(".l3u-bussola-agulha");
        var txt = corpo.querySelector(".l3u-bussola-txt");
        var btn = corpo.querySelector(".l3u-bussola-btn");
        var ligado = false, recebeu = false, vigiaGPS = null;
        var cardeais = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
        function mostrar(graus, fonte) {
          var g = ((graus % 360) + 360) % 360;
          agulha.style.transform = "rotate(" + g + "deg)";
          txt.textContent = Math.round(g) + "° · " +
            cardeais[Math.round(g / 45) % 8] + " (" + fonte + ")";
        }
        function aoOrientar(e) {
          var rumo = null;
          if (typeof e.webkitCompassHeading === "number") rumo = e.webkitCompassHeading;
          else if (e.absolute && typeof e.alpha === "number") rumo = 360 - e.alpha;
          if (rumo == null) return;
          recebeu = true;
          mostrar(rumo, "sensor magnético");
        }
        function parar() {
          if (ligado) {
            ligado = false;
            window.removeEventListener("deviceorientationabsolute", aoOrientar);
            window.removeEventListener("deviceorientation", aoOrientar);
            btn.textContent = "Ligar bússola";
          }
          if (vigiaGPS !== null && navigator.geolocation) {
            navigator.geolocation.clearWatch(vigiaGPS);
            vigiaGPS = null;
          }
        }
        pararBussola = parar;
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) parar();
        });
        btn.addEventListener("click", function () {
          if (ligado) { parar(); txt.textContent = "Desligada."; return; }
          if (!("DeviceOrientationEvent" in window)) {
            txt.textContent = "Sem sensor de orientação neste aparelho. Tente o rumo pelo GPS.";
            return;
          }
          function comecar() {
            ligado = true; recebeu = false;
            window.addEventListener("deviceorientationabsolute", aoOrientar);
            window.addEventListener("deviceorientation", aoOrientar);
            btn.textContent = "Desligar bússola";
            txt.textContent = "Procurando o sensor magnético…";
            setTimeout(function () {
              if (ligado && !recebeu) {
                txt.textContent = "O sensor não entregou rumo absoluto (comum em " +
                  "celular sem magnetômetro). Use “Rumo pelo GPS” andando.";
              }
            }, 3500);
          }
          if (typeof DeviceOrientationEvent.requestPermission === "function") {
            DeviceOrientationEvent.requestPermission().then(function (r) {
              if (r === "granted") comecar();
              else txt.textContent = "Permissão do sensor negada.";
            }, function () { txt.textContent = "Não foi possível pedir permissão do sensor."; });
          } else comecar();
        });
        corpo.querySelector(".l3u-bussola-gps").addEventListener("click", function () {
          if (!navigator.geolocation) {
            txt.textContent = "GPS indisponível neste navegador.";
            return;
          }
          if (vigiaGPS !== null) { parar(); txt.textContent = "GPS desligado."; return; }
          txt.textContent = "GPS ligado: ande alguns metros para o rumo aparecer.";
          vigiaGPS = navigator.geolocation.watchPosition(function (pos) {
            var r = pos.coords.heading;
            if (r == null || isNaN(r) || (pos.coords.speed || 0) < 0.5) {
              txt.textContent = "GPS sem rumo: parado ou devagar demais, não há direção confiável.";
            } else mostrar(r, "GPS, em movimento");
          }, function (erro) {
            txt.textContent = "GPS recusado ou indisponível (" + esc(erro.message || "erro") + ").";
            parar();
          }, { enableHighAccuracy: true, maximumAge: 2000 });
        });
      }, function () { if (pararBussola) pararBussola(); });

    /* 6 · Conversor de unidades completo (local) */
    var UNIDADES = {
      comprimento: ["Comprimento", [["mm","Milímetro",0.001],["cm","Centímetro",0.01],
        ["m","Metro",1],["km","Quilômetro",1000],["pol","Polegada",0.0254],
        ["pe","Pé",0.3048],["jarda","Jarda",0.9144],["mi","Milha",1609.344],
        ["mn","Milha náutica",1852]]],
      massa: ["Massa", [["mg","Miligrama",0.000001],["g","Grama",0.001],["kg","Quilograma",1],
        ["t","Tonelada",1000],["oz","Onça",0.028349523125],["lb","Libra",0.45359237],
        ["arroba","Arroba (15 kg)",15]]],
      volume: ["Volume", [["ml","Mililitro",0.001],["l","Litro",1],["m3","Metro cúbico",1000],
        ["xicara","Xícara (240 ml)",0.24],["colher-sopa","Colher de sopa (15 ml)",0.015],
        ["colher-cha","Colher de chá (5 ml)",0.005],["galao","Galão (EUA)",3.785411784],
        ["floz","Onça fluida (EUA)",0.0295735295625]]],
      area: ["Área", [["cm2","Centímetro²",0.0001],["m2","Metro²",1],["ha","Hectare",10000],
        ["km2","Quilômetro²",1000000],["alqueire","Alqueire paulista",24200],
        ["acre","Acre",4046.8564224]]],
      velocidade: ["Velocidade", [["kmh","km/h",1],["ms","m/s",3.6],["mph","Milhas/h",1.609344],
        ["no","Nó",1.852]]],
      tempo: ["Tempo", [["s","Segundo",1],["min","Minuto",60],["h","Hora",3600],
        ["dia","Dia",86400],["semana","Semana",604800],["ano","Ano (365,25 dias)",31557600]]],
      temperatura: ["Temperatura", [["c","Celsius °C",null],["f","Fahrenheit °F",null],
        ["k","Kelvin K",null]]],
      dados: ["Dados digitais", [["bit","Bit",0.125],["B","Byte",1],["kB","Kilobyte (1000)",1000],
        ["KiB","Kibibyte (1024)",1024],["MB","Megabyte (1000²)",1000000],
        ["MiB","Mebibyte (1024²)",1048576],["GB","Gigabyte (1000³)",1000000000],
        ["GiB","Gibibyte (1024³)",1073741824],["TB","Terabyte (1000⁴)",1000000000000],
        ["TiB","Tebibyte (1024⁴)",1099511627776]]],
      pressao: ["Pressão", [["pa","Pascal",1],["hpa","Hectopascal",100],["kpa","Kilopascal",1000],
        ["bar","Bar",100000],["atm","Atmosfera",101325],["mmhg","mmHg",133.322387415],
        ["psi","PSI",6894.757293168]]],
      energia: ["Energia", [["j","Joule",1],["kj","Kilojoule",1000],["cal","Caloria",4.184],
        ["kcal","Quilocaloria",4184],["wh","Watt-hora",3600],["kwh","kWh",3600000],
        ["btu","BTU",1055.05585262]]],
      potencia: ["Potência", [["w","Watt",1],["kw","Kilowatt",1000],["cv","Cavalo-vapor (cv)",735.49875],
        ["hp","Horsepower (hp)",745.699872],["btu-h","BTU/h",0.29307107]]],
      angulo: ["Ângulo", [["grau","Grau",1],["rad","Radiano",57.29577951308232],
        ["volta","Volta",360],["grad","Grado",0.9]]],
      combustivel: ["Consumo de combustível", [["kml","km por litro",null],
        ["l100","Litros por 100 km",null],["mpg","Milhas por galão (EUA)",null]]]
    };
    previa("Conversor de unidades completo",
      "Comprimento, massa, volume e cozinha, área, velocidade, tempo, temperatura, dados, pressão, energia, potência, ângulo e consumo.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          '<label>Categoria<select id="l3u-conv-cat">' +
          Object.keys(UNIDADES).map(function (k) {
            return '<option value="' + k + '">' + esc(UNIDADES[k][0]) + "</option>";
          }).join("") + "</select></label>" +
          campo("l3u-conv-valor", "Valor", "1") +
          '<label>De<select id="l3u-conv-de"></select></label>' +
          '<label>Para<select id="l3u-conv-para"></select></label></div>' +
          '<div class="destaque l3u-conv-saida">—</div>' +
          '<div class="botoes"><button type="button" class="secundario l3u-conv-trocar">' +
          "Trocar de/para</button></div>" +
          '<div class="aviso">Dados digitais: KB/MB/GB são decimais (1000) e ' +
          "KiB/MiB/GiB binários (1024) — é por isso que o “GB” do disco parece " +
          "menor no sistema. Alqueire aqui é o paulista (24.200 m²); há outros regionais.</div>";
        var selCat = corpo.querySelector("#l3u-conv-cat");
        var selDe = corpo.querySelector("#l3u-conv-de");
        var selPara = corpo.querySelector("#l3u-conv-para");
        var entrada = corpo.querySelector("#l3u-conv-valor");
        var saida = corpo.querySelector(".l3u-conv-saida");
        function preencher() {
          var lista = UNIDADES[selCat.value][1];
          var html = lista.map(function (u) {
            return '<option value="' + u[0] + '">' + esc(u[1]) + "</option>";
          }).join("");
          selDe.innerHTML = html; selPara.innerHTML = html;
          selDe.selectedIndex = 0;
          selPara.selectedIndex = Math.min(1, lista.length - 1);
          /* padrões mais úteis em algumas categorias */
          var padrao = { comprimento: ["m", "km"], massa: ["kg", "lb"],
            temperatura: ["c", "f"], dados: ["GB", "GiB"], volume: ["xicara", "ml"],
            combustivel: ["kml", "l100"] }[selCat.value];
          if (padrao) { selDe.value = padrao[0]; selPara.value = padrao[1]; }
        }
        function converter(v, de, para) {
          if (selCat.value === "temperatura") {
            var c = de === "c" ? v : de === "f" ? (v - 32) * 5 / 9 : v - 273.15;
            return para === "c" ? c : para === "f" ? c * 9 / 5 + 32 : c + 273.15;
          }
          if (selCat.value === "combustivel") {
            if (v === 0) return NaN;
            var kml = de === "kml" ? v : de === "l100" ? 100 / v : v * 1.609344 / 3.785411784;
            return para === "kml" ? kml : para === "l100" ? 100 / kml
              : kml * 3.785411784 / 1.609344;
          }
          var lista = UNIDADES[selCat.value][1], fDe = NaN, fPara = NaN;
          lista.forEach(function (u) {
            if (u[0] === de) fDe = u[2];
            if (u[0] === para) fPara = u[2];
          });
          return v * fDe / fPara;
        }
        function rotulo(codigo) {
          var lista = UNIDADES[selCat.value][1];
          for (var i = 0; i < lista.length; i++) if (lista[i][0] === codigo) return lista[i][1];
          return codigo;
        }
        function calcular() {
          var v = num(entrada.value);
          if (!isFinite(v)) { saida.textContent = "—"; return; }
          var r = converter(v, selDe.value, selPara.value);
          saida.textContent = fmt(v) + " " + rotulo(selDe.value) + " = " +
            fmt(r) + " " + rotulo(selPara.value);
        }
        selCat.addEventListener("change", function () { preencher(); calcular(); });
        [selDe, selPara].forEach(function (s) { s.addEventListener("change", calcular); });
        entrada.addEventListener("input", calcular);
        corpo.querySelector(".l3u-conv-trocar").addEventListener("click", function () {
          var t = selDe.value; selDe.value = selPara.value; selPara.value = t; calcular();
        });
        preencher(); calcular();
      });

    /* 7 · Desconto, margem e regra de três */
    previa("Desconto, margem e regra de três",
      "Preço com desconto (e desconto reverso), margem sobre a venda contra markup sobre o custo, e proporção direta ou inversa.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="label">Desconto</div><div class="campos">' +
          campo("l3u-desc-preco", "Preço (R$)", "199,90") +
          campo("l3u-desc-pct", "Desconto (%)", "15") + "</div>" +
          '<div class="detail l3u-desc-saida"></div>' +
          '<div class="label" style="margin-top:16px">Margem e markup</div><div class="campos">' +
          campo("l3u-marg-custo", "Custo (R$)", "60") +
          campo("l3u-marg-pct", "Margem desejada sobre a venda (%)", "40") + "</div>" +
          '<div class="detail l3u-marg-saida"></div>' +
          '<div class="label" style="margin-top:16px">Regra de três</div><div class="campos">' +
          campo("l3u-regra-a", "Se A vale", "3") + campo("l3u-regra-b", "para B", "12") +
          campo("l3u-regra-c", "então C vale", "5") +
          '<label>Tipo<select id="l3u-regra-tipo"><option value="direta">Direta</option>' +
          '<option value="inversa">Inversa</option></select></label></div>' +
          '<div class="detail l3u-regra-saida"></div>';
        function brlFmt(v) {
          return isFinite(v) ? v.toLocaleString("pt-BR",
            { style: "currency", currency: "BRL" }) : "—";
        }
        aoDigitar(corpo, function () {
          var preco = val(corpo, "l3u-desc-preco"), pctD = val(corpo, "l3u-desc-pct");
          corpo.querySelector(".l3u-desc-saida").textContent =
            isFinite(preco) && isFinite(pctD)
              ? "Preço final " + brlFmt(preco * (1 - pctD / 100)) + " · economia de " +
                brlFmt(preco * pctD / 100) + ". Para voltar ao original, o aumento " +
                "necessário é de " + fmt(pctD < 100 ? pctD / (100 - pctD) * 100 : NaN, 2) +
                "% (desconto e aumento iguais não se anulam)."
              : "Preencha preço e desconto.";
          var custo = val(corpo, "l3u-marg-custo"), margem = val(corpo, "l3u-marg-pct");
          if (isFinite(custo) && isFinite(margem) && margem < 100) {
            var precoVenda = custo / (1 - margem / 100);
            corpo.querySelector(".l3u-marg-saida").textContent =
              "Preço de venda " + brlFmt(precoVenda) + " · lucro " +
              brlFmt(precoVenda - custo) + " por unidade. Isso é markup de " +
              fmt((precoVenda / custo - 1) * 100, 1) + "% sobre o custo — margem " +
              "e markup não são a mesma porcentagem.";
          } else {
            corpo.querySelector(".l3u-marg-saida").textContent =
              "Preencha custo e margem (menor que 100%).";
          }
          var a = val(corpo, "l3u-regra-a"), b = val(corpo, "l3u-regra-b"),
              c = val(corpo, "l3u-regra-c");
          var inversa = corpo.querySelector("#l3u-regra-tipo").value === "inversa";
          var x = inversa ? (c !== 0 ? a * b / c : NaN) : (a !== 0 ? b * c / a : NaN);
          corpo.querySelector(".l3u-regra-saida").textContent = isFinite(x)
            ? "Resultado: " + fmt(x) + (inversa
                ? " (inversa: quando um sobe, o outro desce — ex.: mais pessoas, menos tempo)"
                : " (direta: os dois sobem juntos — ex.: mais litros, mais custo)")
            : "Preencha A, B e C (sem zero no divisor).";
        });
      });

    /* 8 · Calculadora de datas completa */
    previa("Calculadora de datas",
      "Diferença entre datas, somar e subtrair dias/meses/anos, dia da semana, dias úteis e idade exata com próximo aniversário.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        function iso(d) {
          return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) +
            "-" + ("0" + d.getDate()).slice(-2);
        }
        var hoje = new Date();
        corpo.innerHTML =
          '<div class="campos">' +
          '<label>Data inicial<input type="date" id="l3u-data-a" value="' + iso(hoje) + '"></label>' +
          '<label>Data final<input type="date" id="l3u-data-b" value="' +
            iso(new Date(hoje.getFullYear(), 11, 31)) + '"></label>' +
          campo("l3u-data-somar", "Somar à inicial (dias, pode ser negativo)", "30") +
          '<label>Nascimento (idade)<input type="date" id="l3u-data-nasc"></label></div>' +
          '<div class="l3u-data-saida"></div>' +
          '<div class="aviso">Dias úteis aqui são só segunda a sexta, sem feriados ' +
          "(feriado muda por cidade). Meses/anos da diferença são de calendário, " +
          "não divisão por 30.</div>";
        var saida = corpo.querySelector(".l3u-data-saida");
        function ler(id) {
          var v = corpo.querySelector("#" + id).value;
          if (!v) return null;
          var p = v.split("-");
          return new Date(+p[0], +p[1] - 1, +p[2]);
        }
        function fmtD(d) {
          return d.toLocaleDateString("pt-BR",
            { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
        }
        function diasEntre(a, b) {
          return Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) -
            new Date(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
        }
        aoDigitar(corpo, function () {
          var a = ler("l3u-data-a"), b = ler("l3u-data-b");
          if (!a || !b) { saida.innerHTML = '<div class="detail">Escolha as datas.</div>'; return; }
          var dias = diasEntre(a, b);
          /* diferença de calendário anos/meses/dias */
          var ini = dias >= 0 ? a : b, fim = dias >= 0 ? b : a;
          var anos = fim.getFullYear() - ini.getFullYear();
          var meses = fim.getMonth() - ini.getMonth();
          var resto = fim.getDate() - ini.getDate();
          if (resto < 0) {
            meses--;
            resto += new Date(fim.getFullYear(), fim.getMonth(), 0).getDate();
          }
          if (meses < 0) { anos--; meses += 12; }
          var uteis = 0, passo = dias >= 0 ? 1 : -1, cursor = new Date(a);
          var totalDias = Math.abs(dias);
          uteis = Math.floor(totalDias / 7) * 5 * passo;
          cursor.setDate(cursor.getDate() + passo * Math.floor(totalDias / 7) * 7);
          for (var i = 0; i < totalDias % 7; i++) {
            cursor.setDate(cursor.getDate() + passo);
            if (cursor.getDay() >= 1 && cursor.getDay() <= 5) uteis += passo;
          }
          var somar = Math.round(val(corpo, "l3u-data-somar") || 0);
          var somada = new Date(a); somada.setDate(somada.getDate() + somar);
          var pares = [
            ["Inicial", fmtD(a)],
            ["Final", fmtD(b)],
            ["Diferença", Math.abs(dias) + " dias" + (dias < 0 ? " (final antes da inicial)" : "") +
              " · " + anos + " anos, " + meses + " meses e " + resto + " dias de calendário"],
            ["Semanas completas", Math.floor(Math.abs(dias) / 7) + " (sobram " +
              (Math.abs(dias) % 7) + " dias)"],
            ["Dias úteis (seg–sex, sem feriados)", String(Math.abs(uteis))],
            ["Inicial " + (somar >= 0 ? "+ " : "− ") + Math.abs(somar) + " dias", fmtD(somada)]
          ];
          var nasc = ler("l3u-data-nasc");
          if (nasc) {
            var idadeAnos = hoje.getFullYear() - nasc.getFullYear();
            var aniversario = new Date(hoje.getFullYear(), nasc.getMonth(), nasc.getDate());
            if (aniversario > hoje) idadeAnos--;
            var proximo = aniversario >= new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
              ? aniversario
              : new Date(hoje.getFullYear() + 1, nasc.getMonth(), nasc.getDate());
            pares.push(["Idade hoje", idadeAnos + " anos · " +
              diasEntre(nasc, hoje).toLocaleString("pt-BR") + " dias de vida"]);
            pares.push(["Próximo aniversário", fmtD(proximo) + " (faltam " +
              diasEntre(hoje, proximo) + " dias; fará " + (idadeAnos + 1) + ")"]);
          }
          saida.innerHTML = linhas(pares);
        });
      });

    /* 9 · Constantes e fórmulas offline (com busca) */
    var REFERENCIA = [
      ["Velocidade da luz (c)", "299.792.458 m/s", "limite do universo"],
      ["Gravidade na Terra (g)", "9,80665 m/s²", "peso = massa × g"],
      ["Constante de Planck (h)", "6,62607015×10⁻³⁴ J·s", "E = h × frequência"],
      ["Número de Avogadro", "6,02214076×10²³ /mol", "partículas por mol"],
      ["Carga do elétron", "1,602176634×10⁻¹⁹ C", "carga elementar"],
      ["Constante dos gases (R)", "8,314 J/(mol·K)", "PV = nRT"],
      ["Pressão atmosférica", "101.325 Pa = 1 atm", "ao nível do mar"],
      ["Zero absoluto", "−273,15 °C = 0 K", "menor temperatura possível"],
      ["Distância Terra–Sol (1 UA)", "≈149,6 milhões de km", "unidade astronômica"],
      ["Ano-luz", "≈9,46 trilhões de km", "distância, não tempo"],
      ["π (pi)", "3,1415926535…", "circunferência ÷ diâmetro"],
      ["e (Euler)", "2,7182818284…", "base do logaritmo natural"],
      ["Raiz de 2", "1,4142135623…", "diagonal do quadrado de lado 1"],
      ["Bhaskara", "x = (−b ± √(b²−4ac)) / 2a", "equação do 2º grau"],
      ["Pitágoras", "a² = b² + c²", "triângulo retângulo"],
      ["Área do círculo", "A = π × r²", "perímetro = 2πr"],
      ["Área do triângulo", "A = base × altura / 2", ""],
      ["Volume da esfera", "V = 4/3 × π × r³", ""],
      ["Juros simples", "J = C × i × t", "capital × taxa × tempo"],
      ["Juros compostos", "M = C × (1+i)ᵗ", "montante final"],
      ["Velocidade média", "v = Δs / Δt", "distância ÷ tempo"],
      ["2ª lei de Newton", "F = m × a", "força = massa × aceleração"],
      ["Lei de Ohm", "V = R × I", "tensão = resistência × corrente"],
      ["Potência elétrica", "P = V × I", "watts = volts × ampères"],
      ["Energia cinética", "Ec = m × v² / 2", ""],
      ["Densidade", "d = m / V", "massa ÷ volume"],
      ["IMC", "peso (kg) ÷ altura² (m)", "índice de massa corporal"],
      ["Conversão °F → °C", "°C = (°F − 32) × 5/9", ""],
      ["Regra de três direta", "x = B × C / A", "se A→B, então C→x"],
      ["Porcentagem", "parte ÷ todo × 100", ""],
      ["Média aritmética", "soma ÷ quantidade", ""],
      ["Probabilidade", "casos favoráveis ÷ casos possíveis", ""]
    ];
    previa("Constantes e fórmulas",
      "Referência rápida offline: constantes da física e as fórmulas que mais aparecem, com busca.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="linha-busca"><input type="search" id="l3u-ref-busca" ' +
          'placeholder="Buscar: pi, ohm, juros…" aria-label="Buscar constante ou fórmula"></div>' +
          '<ul class="simples l3u-ref-lista"></ul>';
        var lista = corpo.querySelector(".l3u-ref-lista");
        var busca = corpo.querySelector("#l3u-ref-busca");
        function semAcento(s) {
          return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        }
        function render() {
          var q = semAcento(busca.value.trim());
          var itens = REFERENCIA.filter(function (r) {
            return !q || semAcento(r.join(" ")).indexOf(q) >= 0;
          });
          lista.innerHTML = itens.length ? itens.map(function (r) {
            return "<li><b>" + esc(r[0]) + "</b> — " + esc(r[1]) +
              (r[2] ? ' <span style="color:#9a9a9a">(' + esc(r[2]) + ")</span>" : "") + "</li>";
          }).join("") : '<li>Nada encontrado para essa busca.</li>';
        }
        busca.addEventListener("input", render);
        render();
      });

    /* 10 · Tabela periódica interativa (dataset embutido) */
    var ELEMENTOS = ("H|Hidrogênio|1,008|n|1|1;He|Hélio|4,003|g|18|1;" +
      "Li|Lítio|6,94|a|1|2;Be|Berílio|9,012|t|2|2;B|Boro|10,81|s|13|2;" +
      "C|Carbono|12,011|n|14|2;N|Nitrogênio|14,007|n|15|2;O|Oxigênio|15,999|n|16|2;" +
      "F|Flúor|18,998|h|17|2;Ne|Neônio|20,180|g|18|2;Na|Sódio|22,990|a|1|3;" +
      "Mg|Magnésio|24,305|t|2|3;Al|Alumínio|26,982|p|13|3;Si|Silício|28,085|s|14|3;" +
      "P|Fósforo|30,974|n|15|3;S|Enxofre|32,06|n|16|3;Cl|Cloro|35,45|h|17|3;" +
      "Ar|Argônio|39,948|g|18|3;K|Potássio|39,098|a|1|4;Ca|Cálcio|40,078|t|2|4;" +
      "Sc|Escândio|44,956|m|3|4;Ti|Titânio|47,867|m|4|4;V|Vanádio|50,942|m|5|4;" +
      "Cr|Cromo|52,00|m|6|4;Mn|Manganês|54,938|m|7|4;Fe|Ferro|55,845|m|8|4;" +
      "Co|Cobalto|58,933|m|9|4;Ni|Níquel|58,693|m|10|4;Cu|Cobre|63,546|m|11|4;" +
      "Zn|Zinco|65,38|m|12|4;Ga|Gálio|69,723|p|13|4;Ge|Germânio|72,630|s|14|4;" +
      "As|Arsênio|74,922|s|15|4;Se|Selênio|78,971|n|16|4;Br|Bromo|79,904|h|17|4;" +
      "Kr|Criptônio|83,798|g|18|4;Rb|Rubídio|85,468|a|1|5;Sr|Estrôncio|87,62|t|2|5;" +
      "Y|Ítrio|88,906|m|3|5;Zr|Zircônio|91,224|m|4|5;Nb|Nióbio|92,906|m|5|5;" +
      "Mo|Molibdênio|95,95|m|6|5;Tc|Tecnécio|[98]|m|7|5;Ru|Rutênio|101,07|m|8|5;" +
      "Rh|Ródio|102,91|m|9|5;Pd|Paládio|106,42|m|10|5;Ag|Prata|107,87|m|11|5;" +
      "Cd|Cádmio|112,41|m|12|5;In|Índio|114,82|p|13|5;Sn|Estanho|118,71|p|14|5;" +
      "Sb|Antimônio|121,76|s|15|5;Te|Telúrio|127,60|s|16|5;I|Iodo|126,90|h|17|5;" +
      "Xe|Xenônio|131,29|g|18|5;Cs|Césio|132,91|a|1|6;Ba|Bário|137,33|t|2|6;" +
      "La|Lantânio|138,91|l|3|8;Ce|Cério|140,12|l|4|8;Pr|Praseodímio|140,91|l|5|8;" +
      "Nd|Neodímio|144,24|l|6|8;Pm|Promécio|[145]|l|7|8;Sm|Samário|150,36|l|8|8;" +
      "Eu|Európio|151,96|l|9|8;Gd|Gadolínio|157,25|l|10|8;Tb|Térbio|158,93|l|11|8;" +
      "Dy|Disprósio|162,50|l|12|8;Ho|Hólmio|164,93|l|13|8;Er|Érbio|167,26|l|14|8;" +
      "Tm|Túlio|168,93|l|15|8;Yb|Itérbio|173,05|l|16|8;Lu|Lutécio|174,97|l|17|8;" +
      "Hf|Háfnio|178,49|m|4|6;Ta|Tântalo|180,95|m|5|6;W|Tungstênio|183,84|m|6|6;" +
      "Re|Rênio|186,21|m|7|6;Os|Ósmio|190,23|m|8|6;Ir|Irídio|192,22|m|9|6;" +
      "Pt|Platina|195,08|m|10|6;Au|Ouro|196,97|m|11|6;Hg|Mercúrio|200,59|m|12|6;" +
      "Tl|Tálio|204,38|p|13|6;Pb|Chumbo|207,2|p|14|6;Bi|Bismuto|208,98|p|15|6;" +
      "Po|Polônio|[209]|p|16|6;At|Astato|[210]|h|17|6;Rn|Radônio|[222]|g|18|6;" +
      "Fr|Frâncio|[223]|a|1|7;Ra|Rádio|[226]|t|2|7;Ac|Actínio|[227]|c|3|9;" +
      "Th|Tório|232,04|c|4|9;Pa|Protactínio|231,04|c|5|9;U|Urânio|238,03|c|6|9;" +
      "Np|Netúnio|[237]|c|7|9;Pu|Plutônio|[244]|c|8|9;Am|Amerício|[243]|c|9|9;" +
      "Cm|Cúrio|[247]|c|10|9;Bk|Berquélio|[247]|c|11|9;Cf|Califórnio|[251]|c|12|9;" +
      "Es|Einstênio|[252]|c|13|9;Fm|Férmio|[257]|c|14|9;Md|Mendelévio|[258]|c|15|9;" +
      "No|Nobélio|[259]|c|16|9;Lr|Laurêncio|[266]|c|17|9;Rf|Rutherfórdio|[267]|m|4|7;" +
      "Db|Dúbnio|[268]|m|5|7;Sg|Seabórgio|[269]|m|6|7;Bh|Bóhrio|[270]|m|7|7;" +
      "Hs|Hássio|[277]|m|8|7;Mt|Meitnério|[278]|m|9|7;Ds|Darmstádio|[281]|m|10|7;" +
      "Rg|Roentgênio|[282]|m|11|7;Cn|Copernício|[285]|m|12|7;Nh|Nihônio|[286]|p|13|7;" +
      "Fl|Fleróvio|[289]|p|14|7;Mc|Moscóvio|[290]|p|15|7;Lv|Livermório|[293]|p|16|7;" +
      "Ts|Tenessino|[294]|h|17|7;Og|Oganessônio|[294]|g|18|7").split(";")
      .map(function (linha, i) {
        var p = linha.split("|");
        return { z: i + 1, simbolo: p[0], nome: p[1], massa: p[2],
                 cat: p[3], col: +p[4], lin: +p[5] };
      });
    var CATEGORIAS_EL = {
      a: ["Metal alcalino", "#4a0d12"], t: ["Metal alcalino-terroso", "#5c1218"],
      m: ["Metal de transição", "#2a2a2a"], p: ["Metal pós-transição", "#3d3d3d"],
      s: ["Metaloide", "#555555"], n: ["Não metal", "#e8e8e8"],
      h: ["Halogênio", "#8f1622"], g: ["Gás nobre", "#b9b9b9"],
      l: ["Lantanídeo", "#333333"], c: ["Actinídeo", "#222222"]
    };
    previa("Tabela periódica interativa",
      "Os 118 elementos no aparelho: toque num símbolo para ver nome, número atômico, massa e categoria. Com busca.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="linha-busca"><input type="search" id="l3u-tp-busca" ' +
          'placeholder="Buscar elemento ou símbolo: ferro, Fe, 26…" ' +
          'aria-label="Buscar elemento"></div>' +
          '<div class="grade-periodica" role="grid" aria-label="Tabela periódica">' +
          ELEMENTOS.map(function (e) {
            var claro = e.cat === "n" || e.cat === "g";
            return '<button type="button" class="elemento" data-z="' + e.z + '" ' +
              'style="grid-column:' + e.col + ";grid-row:" + e.lin +
              ";background:" + CATEGORIAS_EL[e.cat][1] +
              (claro ? ";color:#111" : "") + '" title="' + esc(e.nome) + '">' +
              "<small>" + e.z + "</small>" + esc(e.simbolo) + "</button>";
          }).join("") + "</div>" +
          '<div class="legenda-cat">' + Object.keys(CATEGORIAS_EL).map(function (k) {
            return '<i style="background:' + CATEGORIAS_EL[k][1] + '"></i>' +
              esc(CATEGORIAS_EL[k][0]);
          }).join("") + "</div>" +
          '<div class="detail l3u-tp-detalhe">Toque num elemento. Lantanídeos e ' +
          "actinídeos ficam nas duas fileiras de baixo, como na tabela clássica.</div>" +
          '<div class="aviso">Massas atômicas padrão aproximadas; entre colchetes, ' +
          "o número de massa do isótopo mais estável (elemento sem massa padrão). " +
          "Categorias dos elementos mais pesados são previstas pela posição.</div>";
        var detalhe = corpo.querySelector(".l3u-tp-detalhe");
        var botoes = corpo.querySelectorAll(".elemento");
        function mostrar(e) {
          botoes.forEach(function (b) {
            b.classList.toggle("sel", +b.dataset.z === e.z);
          });
          detalhe.innerHTML = "<b style='color:#fff;font-size:17px'>" + esc(e.simbolo) +
            " · " + esc(e.nome) + "</b><br>Número atômico " + e.z + " · massa " +
            esc(e.massa) + " u · " + esc(CATEGORIAS_EL[e.cat][0].toLowerCase()) +
            " · grupo " + e.col + ", período " + (e.lin > 7 ? (e.lin === 8 ? "6 (lantanídeos)" : "7 (actinídeos)") : e.lin) + ".";
        }
        botoes.forEach(function (b) {
          b.addEventListener("click", function () { mostrar(ELEMENTOS[+b.dataset.z - 1]); });
        });
        var busca = corpo.querySelector("#l3u-tp-busca");
        busca.addEventListener("input", function () {
          var q = busca.value.trim().toLowerCase();
          if (!q) return;
          var achado = ELEMENTOS.filter(function (e) {
            return e.nome.toLowerCase().indexOf(q) >= 0 ||
              e.simbolo.toLowerCase() === q || String(e.z) === q;
          })[0];
          if (achado) mostrar(achado);
          else detalhe.textContent = "Nenhum elemento encontrado para essa busca.";
        });
        mostrar(ELEMENTOS[25]);
      });

    /* 11 · PhET em português (LINK — frame-src é 'none') */
    previa("Simulações PhET em português",
      "Física, química, biologia e matemática interativas da Universidade do Colorado, gratuitas e em português.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="detail">São mais de 150 simulações para mexer e testar ' +
          "(circuitos, gravidade, moléculas, frações…). Como a segurança do Ares " +
          "não permite embutir páginas de fora, elas abrem no site do PhET, fora " +
          "do app — precisa de internet lá.</div>" +
          '<div class="botoes"><a href="https://phet.colorado.edu/pt_BR" ' +
          'target="_blank" rel="noopener noreferrer" style="text-decoration:none">' +
          '<button type="button">Abrir o PhET em português</button></a></div>' +
          '<div class="aviso">Projeto PhET Interactive Simulations, Universidade ' +
          "do Colorado em Boulder. Grátis, sem cadastro.</div>";
      });

    /* 12 · Medidas e substituições de cozinha */
    var INGREDIENTES = [
      ["Farinha de trigo", 120], ["Açúcar refinado", 200], ["Açúcar mascavo", 220],
      ["Manteiga", 227], ["Cacau em pó", 100], ["Arroz cru", 185],
      ["Aveia em flocos", 90], ["Fubá", 150], ["Amido de milho", 128],
      ["Mel", 340], ["Leite / água", 240], ["Óleo", 216],
      ["Queijo ralado", 100], ["Chocolate picado", 170], ["Fermento em pó (colher de sopa ≈ 12 g)", 192]
    ];
    var SUBSTITUICOES = [
      ["1 ovo (em bolo)", "1 colher de sopa de linhaça moída + 3 de água, descansar 10 min; ou ¼ de xícara de purê de maçã/banana."],
      ["Buttermilk (1 xícara)", "1 xícara de leite + 1 colher de sopa de vinagre ou limão, descansar 5 min."],
      ["Fermento em pó (1 colher de chá)", "¼ colher de chá de bicarbonato + ½ colher de chá de vinagre/limão (use na hora)."],
      ["Manteiga (1 xícara)", "¾ de xícara de óleo (bolo fica mais úmido, menos sabor) ou 1 xícara de margarina."],
      ["Açúcar (1 xícara)", "¾ de xícara de mel (reduza o líquido da receita em ¼ de xícara e baixe o forno em 15 °C)."],
      ["Creme de leite fresco", "Leite integral + manteiga derretida na proporção 3:1, ou iogurte natural em molhos (não ferver)."],
      ["Leite (1 xícara)", "Bebida vegetal na mesma medida; em bolo, água também funciona, com menos riqueza."],
      ["Farinha de trigo (1 xícara)", "½ xícara de farinha de arroz + ½ de amido de milho (sem glúten, textura muda)."],
      ["Chocolate em pó 50%", "Cacau em pó + açúcar na mesma proporção, metade de cada."],
      ["Limão (suco)", "Vinagre de maçã ou de vinho branco na mesma medida, em molhos e temperos."],
      ["Alho fresco (1 dente)", "⅛ de colher de chá de alho em pó."],
      ["Cebola média", "1 colher de sopa de cebola em pó, ou a parte branca de 3 cebolinhas."]
    ];
    previa("Medidas e substituições de cozinha",
      "Xícara, colher e gramas por ingrediente, e o que usar quando falta um item da receita.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          '<label>Ingrediente<select id="l3u-coz-ing">' +
          INGREDIENTES.map(function (i, idx) {
            return '<option value="' + idx + '">' + esc(i[0]) + "</option>";
          }).join("") + "</select></label>" +
          campo("l3u-coz-qtd", "Quantidade", "1") +
          '<label>Medida<select id="l3u-coz-un">' +
          '<option value="240">Xícara (240 ml)</option>' +
          '<option value="15">Colher de sopa (15 ml)</option>' +
          '<option value="5">Colher de chá (5 ml)</option>' +
          '<option value="ml">Mililitros</option>' +
          '<option value="g">Gramas</option></select></label></div>' +
          '<div class="detail l3u-coz-saida"></div>' +
          '<div class="label" style="margin-top:16px">Faltou um ingrediente?</div>' +
          '<div class="campos"><label>Substituir<select id="l3u-coz-sub">' +
          SUBSTITUICOES.map(function (s, idx) {
            return '<option value="' + idx + '">' + esc(s[0]) + "</option>";
          }).join("") + "</select></label></div>" +
          '<div class="detail l3u-coz-sub-saida"></div>' +
          '<div class="aviso">Gramas por xícara são médias de cozinha (colherada ' +
          "rasa, sem apertar). Para confeitaria precisa, balança ganha de xícara.</div>";
        aoDigitar(corpo, function () {
          var ing = INGREDIENTES[+corpo.querySelector("#l3u-coz-ing").value];
          var qtd = val(corpo, "l3u-coz-qtd");
          var un = corpo.querySelector("#l3u-coz-un").value;
          var saida = corpo.querySelector(".l3u-coz-saida");
          if (isFinite(qtd) && qtd >= 0) {
            var gramas, ml;
            if (un === "g") { gramas = qtd; ml = qtd / ing[1] * 240; }
            else if (un === "ml") { ml = qtd; gramas = qtd / 240 * ing[1]; }
            else { ml = qtd * Number(un); gramas = ml / 240 * ing[1]; }
            saida.textContent = fmt(qtd) + " × medida de " + ing[0].toLowerCase() +
              " ≈ " + fmt(gramas, 0) + " g · " + fmt(ml, 0) + " ml · " +
              fmt(ml / 240, 2) + " xícara(s) · " + fmt(ml / 15, 1) + " colher(es) de sopa.";
          } else saida.textContent = "Digite a quantidade.";
          var sub = SUBSTITUICOES[+corpo.querySelector("#l3u-coz-sub").value];
          corpo.querySelector(".l3u-coz-sub-saida").textContent =
            sub[0] + " → " + sub[1];
        });
      });

    /* 13 · Frase do dia em outro idioma + conjugador simples */
    var FRASES = [
      ["Bom dia, como você está?", "Good morning, how are you?",
       "Buenos días, ¿cómo estás?", "Bonjour, comment allez-vous ?"],
      ["Muito obrigado pela ajuda.", "Thank you very much for your help.",
       "Muchas gracias por tu ayuda.", "Merci beaucoup pour votre aide."],
      ["Onde fica a estação mais próxima?", "Where is the nearest station?",
       "¿Dónde está la estación más cercana?", "Où se trouve la gare la plus proche ?"],
      ["Eu gostaria de um café, por favor.", "I would like a coffee, please.",
       "Quisiera un café, por favor.", "Je voudrais un café, s'il vous plaît."],
      ["Quanto custa isto?", "How much does this cost?",
       "¿Cuánto cuesta esto?", "Combien ça coûte ?"],
      ["Não entendi, pode repetir devagar?", "I didn't understand, can you repeat slowly?",
       "No entendí, ¿puedes repetir despacio?", "Je n'ai pas compris, pouvez-vous répéter lentement ?"],
      ["Hoje o céu está limpo e bonito.", "Today the sky is clear and beautiful.",
       "Hoy el cielo está despejado y hermoso.", "Aujourd'hui le ciel est clair et beau."],
      ["A gente se vê amanhã, até logo!", "See you tomorrow, goodbye!",
       "¡Nos vemos mañana, hasta luego!", "À demain, au revoir !"],
      ["Estou aprendendo um pouco todo dia.", "I am learning a little every day.",
       "Estoy aprendiendo un poco cada día.", "J'apprends un peu chaque jour."],
      ["Você pode me ajudar com isto?", "Can you help me with this?",
       "¿Puedes ayudarme con esto?", "Pouvez-vous m'aider avec ça ?"],
      ["Que horas são agora?", "What time is it now?",
       "¿Qué hora es ahora?", "Quelle heure est-il maintenant ?"],
      ["Foi um prazer conhecer você.", "It was a pleasure to meet you.",
       "Fue un placer conocerte.", "C'était un plaisir de vous rencontrer."]
    ];
    var IRREGULARES = {
      ser: ["sou,és,é,somos,sois,são", "fui,foste,foi,fomos,fostes,foram"],
      estar: ["estou,estás,está,estamos,estais,estão", "estive,estiveste,esteve,estivemos,estivestes,estiveram"],
      ter: ["tenho,tens,tem,temos,tendes,têm", "tive,tiveste,teve,tivemos,tivestes,tiveram"],
      ir: ["vou,vais,vai,vamos,ides,vão", "fui,foste,foi,fomos,fostes,foram"],
      fazer: ["faço,fazes,faz,fazemos,fazeis,fazem", "fiz,fizeste,fez,fizemos,fizestes,fizeram"],
      poder: ["posso,podes,pode,podemos,podeis,podem", "pude,pudeste,pôde,pudemos,pudestes,puderam"],
      querer: ["quero,queres,quer,queremos,quereis,querem", "quis,quiseste,quis,quisemos,quisestes,quiseram"],
      dizer: ["digo,dizes,diz,dizemos,dizeis,dizem", "disse,disseste,disse,dissemos,dissestes,disseram"],
      ver: ["vejo,vês,vê,vemos,vedes,veem", "vi,viste,viu,vimos,vistes,viram"],
      vir: ["venho,vens,vem,vimos,vindes,vêm", "vim,vieste,veio,viemos,viestes,vieram"],
      saber: ["sei,sabes,sabe,sabemos,sabeis,sabem", "soube,soubeste,soube,soubemos,soubestes,souberam"],
      dar: ["dou,dás,dá,damos,dais,dão", "dei,deste,deu,demos,destes,deram"]
    };
    previa("Frase do dia em outro idioma e conjugador",
      "Uma frase útil por dia em inglês, espanhol ou francês, e conjugação de verbos regulares (e dos irregulares mais comuns).",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos"><label>Idioma<select id="l3u-idioma">' +
          '<option value="1">Inglês</option><option value="2">Espanhol</option>' +
          '<option value="3">Francês</option></select></label></div>' +
          '<div class="destaque l3u-frase" style="font-size:22px"></div>' +
          '<div class="detail l3u-frase-pt"></div>' +
          '<div class="botoes"><button type="button" class="secundario l3u-frase-outra">' +
          "Outra frase</button></div>" +
          '<div class="label" style="margin-top:18px">Conjugador de português</div>' +
          '<div class="campos">' +
          '<label>Verbo no infinitivo<input type="text" id="l3u-verbo" value="falar" ' +
          'autocomplete="off"></label>' +
          '<label>Tempo<select id="l3u-tempo">' +
          '<option value="presente">Presente</option>' +
          '<option value="perfeito">Pretérito perfeito</option>' +
          '<option value="imperfeito">Pretérito imperfeito</option>' +
          '<option value="futuro">Futuro</option>' +
          '<option value="subjuntivo">Presente do subjuntivo</option>' +
          "</select></label></div>" +
          '<div class="l3u-conj-saida"></div>' +
          '<div class="aviso">Conjugador simples: aplica as terminações regulares ' +
          "de -ar/-er/-ir e traz presente e pretérito de 12 irregulares comuns " +
          "(ser, estar, ter, ir, fazer, poder, querer, dizer, ver, vir, saber, dar). " +
          "Ajustes de grafia (ficar → fiquei, chegar → cheguei) e outros " +
          "irregulares não são tratados — confira num dicionário.</div>";
        var agora = new Date();
        var diaDoAno = Math.floor((agora - new Date(agora.getFullYear(), 0, 0)) / 86400000);
        var indice = diaDoAno % FRASES.length;
        var elFrase = corpo.querySelector(".l3u-frase");
        var elPt = corpo.querySelector(".l3u-frase-pt");
        function mostrarFrase() {
          var idioma = +corpo.querySelector("#l3u-idioma").value;
          elFrase.textContent = FRASES[indice][idioma];
          elPt.textContent = "Em português: " + FRASES[indice][0];
        }
        corpo.querySelector("#l3u-idioma").addEventListener("change", mostrarFrase);
        corpo.querySelector(".l3u-frase-outra").addEventListener("click", function () {
          indice = (indice + 1) % FRASES.length;
          mostrarFrase();
        });
        mostrarFrase();
        var pessoas = ["eu", "tu", "ele/ela", "nós", "vós", "eles/elas"];
        var terminacoes = {
          presente: { ar: "o,as,a,amos,ais,am", er: "o,es,e,emos,eis,em", ir: "o,es,e,imos,is,em" },
          perfeito: { ar: "ei,aste,ou,amos,astes,aram", er: "i,este,eu,emos,estes,eram", ir: "i,iste,iu,imos,istes,iram" },
          imperfeito: { ar: "ava,avas,ava,ávamos,áveis,avam", er: "ia,ias,ia,íamos,íeis,iam", ir: "ia,ias,ia,íamos,íeis,iam" },
          subjuntivo: { ar: "e,es,e,emos,eis,em", er: "a,as,a,amos,ais,am", ir: "a,as,a,amos,ais,am" }
        };
        function conjugar() {
          var verbo = corpo.querySelector("#l3u-verbo").value.trim().toLowerCase();
          var tempo = corpo.querySelector("#l3u-tempo").value;
          var saida = corpo.querySelector(".l3u-conj-saida");
          var formas = null, nota = "";
          if (IRREGULARES[verbo] && (tempo === "presente" || tempo === "perfeito")) {
            formas = IRREGULARES[verbo][tempo === "presente" ? 0 : 1].split(",");
            nota = "Verbo irregular (formas embutidas).";
          } else if (/(ar|er|ir)$/.test(verbo) && verbo.length > 2) {
            var grupo = verbo.slice(-2), radical = verbo.slice(0, -2);
            if (tempo === "futuro") {
              formas = "ei,ás,á,emos,eis,ão".split(",").map(function (t) { return verbo + t; });
            } else {
              formas = terminacoes[tempo][grupo].split(",").map(function (t) {
                return radical + t;
              });
            }
            if (IRREGULARES[verbo]) nota = "Neste tempo, segue o padrão regular aqui — o irregular embutido cobre presente e pretérito perfeito.";
          }
          if (!formas) {
            saida.innerHTML = '<div class="detail">Digite um verbo terminado em ' +
              "-ar, -er ou -ir (ex.: falar, comer, partir).</div>";
            return;
          }
          saida.innerHTML = linhas(pessoas.map(function (p, i) {
            return [p, formas[i]];
          })) + (nota ? '<div class="aviso">' + esc(nota) + "</div>" : "");
        }
        corpo.querySelector("#l3u-verbo").addEventListener("input", conjugar);
        corpo.querySelector("#l3u-tempo").addEventListener("change", conjugar);
        conjugar();
      });

    /* 14 · Compartilhar (Web Share com reserva de copiar) */
    previa("Compartilhar",
      "Manda um texto e o link do Ares pelo compartilhamento do celular; sem suporte, copia para colar onde quiser.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<textarea id="l3u-share-texto" aria-label="Texto para compartilhar">' +
          esc("Ares — hora, dinheiro, céu, notícias e curiosidades ao vivo, num app só.") +
          "</textarea>" +
          '<div class="botoes"><button type="button" class="l3u-share-btn">Compartilhar</button>' +
          '<button type="button" class="secundario l3u-share-copiar">Copiar texto + link</button></div>' +
          '<div class="detail l3u-share-status"></div>';
        var area = corpo.querySelector("#l3u-share-texto");
        var status = corpo.querySelector(".l3u-share-status");
        corpo.querySelector(".l3u-share-btn").addEventListener("click", function () {
          var dados = { title: "Ares", text: area.value, url: location.href };
          if (navigator.share) {
            navigator.share(dados).then(function () {
              status.textContent = "Compartilhado.";
            }, function (e) {
              if (e && e.name !== "AbortError") {
                status.textContent = "Compartilhamento não rolou; use “Copiar texto + link”.";
              }
            });
          } else {
            copiar(area.value + "\n" + location.href, null);
            status.textContent = "Este navegador não tem compartilhamento nativo: " +
              "copiei o texto com o link para você colar onde quiser.";
          }
        });
        corpo.querySelector(".l3u-share-copiar").addEventListener("click", function () {
          copiar(area.value + "\n" + location.href, this);
        });
      });

    /* 15 · Exportar / importar / apagar meus dados
       Só chaves do app (prefixo ares) no localStorage. */
    previa("Meus dados no aparelho",
      "Exporta um arquivo com o que o Ares guarda neste aparelho, importa de volta ou apaga tudo.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="detail l3u-dados-resumo"></div>' +
          '<div class="botoes">' +
          '<button type="button" class="l3u-dados-exportar">Exportar arquivo</button>' +
          '<button type="button" class="secundario l3u-dados-importar-btn">Importar arquivo</button>' +
          '<input type="file" accept="application/json,.json" class="l3u-dados-arquivo" hidden>' +
          '<button type="button" class="secundario l3u-dados-apagar">Apagar tudo</button></div>' +
          '<div class="detail l3u-dados-status"></div>' +
          '<div class="aviso">Entram só as chaves do próprio Ares neste aparelho ' +
          "(favoritos, progresso de leitura e de jogos, preferências). O arquivo " +
          "exportado é seu: guarde onde quiser. Importar substitui as chaves de " +
          "mesmo nome; apagar não tem volta. Livros baixados para leitura offline " +
          "ficam no cache do navegador e não entram neste arquivo.</div>";
        var resumo = corpo.querySelector(".l3u-dados-resumo");
        var status = corpo.querySelector(".l3u-dados-status");
        function chavesApp() {
          var lista = [];
          try {
            for (var i = 0; i < localStorage.length; i++) {
              var k = localStorage.key(i);
              if (k && /^ares([-_]|$)/.test(k)) lista.push(k);
            }
          } catch (e) { /* armazenamento bloqueado */ }
          return lista.sort();
        }
        function atualizar() {
          var chaves = chavesApp(), bytes = 0;
          chaves.forEach(function (k) {
            bytes += k.length + (localStorage.getItem(k) || "").length;
          });
          resumo.textContent = chaves.length
            ? chaves.length + " item(ns) guardado(s) neste aparelho, cerca de " +
              fmt(bytes / 1024, 1) + " KB: " + chaves.join(", ") + "."
            : "Nada guardado neste aparelho por enquanto.";
        }
        atualizar();
        corpo.querySelector(".l3u-dados-exportar").addEventListener("click", function () {
          var dados = { app: "ares", versao: 1, exportadoEm: new Date().toISOString(), itens: {} };
          chavesApp().forEach(function (k) { dados.itens[k] = localStorage.getItem(k); });
          var blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = "ares-meus-dados.json";
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
          status.textContent = "Arquivo gerado. Ele contém suas preferências e progresso — trate como documento pessoal.";
        });
        var arquivo = corpo.querySelector(".l3u-dados-arquivo");
        corpo.querySelector(".l3u-dados-importar-btn").addEventListener("click", function () {
          arquivo.click();
        });
        arquivo.addEventListener("change", function () {
          var f = arquivo.files && arquivo.files[0];
          if (!f) return;
          if (f.size > 2 * 1024 * 1024) {
            status.textContent = "Arquivo grande demais para ser uma exportação do Ares.";
            return;
          }
          f.text().then(function (texto) {
            var dados;
            try { dados = JSON.parse(texto); } catch (e) {
              status.textContent = "Não consegui ler: o arquivo não é um JSON válido.";
              return;
            }
            var itens = dados && dados.itens;
            if (!itens || typeof itens !== "object") {
              status.textContent = "Formato não reconhecido: esperava uma exportação do Ares.";
              return;
            }
            var validas = Object.keys(itens).filter(function (k) {
              return /^ares([-_]|$)/.test(k) && typeof itens[k] === "string";
            });
            if (!validas.length) {
              status.textContent = "Nenhum item do Ares encontrado no arquivo.";
              return;
            }
            if (!window.confirm("Importar " + validas.length +
                " item(ns)? Os de mesmo nome neste aparelho serão substituídos.")) return;
            validas.forEach(function (k) {
              try { localStorage.setItem(k, itens[k]); } catch (e) {}
            });
            status.textContent = "Importado. Feche e reabra o Ares para tudo valer.";
            atualizar();
          }, function () { status.textContent = "Não consegui ler o arquivo."; });
          arquivo.value = "";
        });
        corpo.querySelector(".l3u-dados-apagar").addEventListener("click", function () {
          var chaves = chavesApp();
          if (!chaves.length) { status.textContent = "Já está tudo apagado."; return; }
          if (!window.confirm("Apagar os " + chaves.length +
              " item(ns) do Ares neste aparelho? Não tem volta.")) return;
          chaves.forEach(function (k) {
            try { localStorage.removeItem(k); } catch (e) {}
          });
          status.textContent = "Apagado. O Ares volta ao estado de primeira abertura neste aparelho.";
          atualizar();
        });
      });

    /* 16 · Leitor QR / código de barras / Pix / boleto */
    var pararCamera = null;
    previa("Leitor de QR, Pix e boleto",
      "Aponta a câmera para um QR ou código de barras e traduz o conteúdo (valor, nome, vencimento). Também aceita colar o código.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="botoes"><button type="button" class="l3u-qr-btn">Ligar câmera</button></div>' +
          '<video class="l3u-qr-video" playsinline muted hidden></video>' +
          '<div class="detail l3u-qr-status"></div>' +
          '<div class="label" style="margin-top:16px">Ou cole o código</div>' +
          '<textarea id="l3u-qr-manual" placeholder="Pix copia e cola, linha digitável do boleto ou texto do QR" ' +
          'aria-label="Código colado manualmente"></textarea>' +
          '<div class="botoes"><button type="button" class="secundario l3u-qr-analisar">' +
          "Analisar código colado</button></div>" +
          '<div class="l3u-qr-saida"></div>' +
          '<div class="aviso">Tudo é lido e interpretado no aparelho: o Ares não ' +
          "paga nada nem envia o código para lugar nenhum. Confira sempre nome e " +
          "valor antes de pagar no seu banco.</div>";
        var btn = corpo.querySelector(".l3u-qr-btn");
        var video = corpo.querySelector(".l3u-qr-video");
        var status = corpo.querySelector(".l3u-qr-status");
        var saida = corpo.querySelector(".l3u-qr-saida");
        var fluxo = null, detector = null, lendo = null;

        function brlFmt(v) {
          return isFinite(v) ? v.toLocaleString("pt-BR",
            { style: "currency", currency: "BRL" }) : "—";
        }
        function lerTLV(s) {
          var campos = {}, i = 0;
          while (i + 4 <= s.length) {
            var id = s.substr(i, 2), tam = parseInt(s.substr(i + 2, 2), 10);
            if (isNaN(tam) || i + 4 + tam > s.length) return null;
            campos[id] = s.substr(i + 4, tam);
            i += 4 + tam;
          }
          return i === s.length ? campos : null;
        }
        function analisarPix(codigo) {
          var c = lerTLV(codigo.trim());
          if (!c || !c["26"]) return null;
          var conta = lerTLV(c["26"]);
          if (!conta || !/br\.gov\.bcb\.pix/i.test(conta["00"] || "")) return null;
          var pares = [["Tipo", "Pix (copia e cola / QR)"]];
          if (c["59"]) pares.push(["Recebedor", c["59"]]);
          if (c["60"]) pares.push(["Cidade", c["60"]]);
          if (conta["01"]) pares.push(["Chave", conta["01"]]);
          pares.push(["Valor", c["54"] ? brlFmt(parseFloat(c["54"])) : "aberto (você digita no banco)"]);
          var extra = c["62"] ? lerTLV(c["62"]) : null;
          if (extra && extra["05"] && extra["05"] !== "***") {
            pares.push(["Identificador (txid)", extra["05"]]);
          }
          if (c["01"] === "12") pares.push(["Uso", "QR dinâmico (de uso único)"]);
          return pares;
        }
        function mod10(digitos) {
          var soma = 0, peso = 2;
          for (var i = digitos.length - 1; i >= 0; i--) {
            var p = Number(digitos[i]) * peso;
            soma += Math.floor(p / 10) + (p % 10);
            peso = peso === 2 ? 1 : 2;
          }
          return (10 - (soma % 10)) % 10;
        }
        function dataFator(fator) {
          var base, dias;
          if (fator >= 1000) { base = new Date(2025, 1, 22); dias = fator - 1000; }
          else { base = new Date(1997, 9, 7); dias = fator; }
          base.setDate(base.getDate() + dias);
          return base.toLocaleDateString("pt-BR",
            { day: "2-digit", month: "2-digit", year: "numeric" });
        }
        function analisarBoleto(codigo) {
          var d = codigo.replace(/\D/g, "");
          if (d.length === 47) {
            var ok = mod10(d.substr(0, 9)) === Number(d[9]) &&
                     mod10(d.substr(10, 10)) === Number(d[20]) &&
                     mod10(d.substr(21, 10)) === Number(d[31]);
            var fator = Number(d.substr(33, 4));
            var valor = Number(d.substr(37, 10)) / 100;
            return [["Tipo", "Boleto de cobrança (linha digitável)"],
              ["Valor", valor > 0 ? brlFmt(valor) : "não informado no código"],
              ["Vencimento (fator " + fator + ")", fator > 0 ? dataFator(fator) : "sem vencimento no código"],
              ["Dígitos verificadores", ok ? "conferem" : "NÃO conferem — confira a digitação"]];
          }
          if (d.length === 48) {
            var barras = [0, 12, 24, 36].map(function (i) {
              return d.substr(i, 11);
            }).join("");
            return analisarArrecadacao(barras, "linha digitável");
          }
          if (d.length === 44 && d[0] === "8") return analisarArrecadacao(d, "código de barras");
          if (d.length === 44) {
            var fator2 = Number(d.substr(5, 4));
            var valor2 = Number(d.substr(9, 10)) / 100;
            return [["Tipo", "Boleto de cobrança (código de barras)"],
              ["Valor", valor2 > 0 ? brlFmt(valor2) : "não informado no código"],
              ["Vencimento (fator " + fator2 + ")", fator2 > 0 ? dataFator(fator2) : "sem vencimento no código"]];
          }
          return null;
        }
        function analisarArrecadacao(barras, origem) {
          var segmentos = { "1": "prefeitura", "2": "saneamento", "3": "energia/gás",
            "4": "telecomunicações", "5": "órgão governamental", "6": "carnê/assimilado",
            "7": "multa de trânsito", "9": "uso do banco" };
          var valor = Number(barras.substr(4, 11)) / 100;
          return [["Tipo", "Conta de arrecadação (" + origem + ")"],
            ["Segmento", segmentos[barras[1]] || "outro"],
            ["Valor", valor > 0 ? brlFmt(valor) : "não informado no código"]];
        }
        function analisar(codigo, origem) {
          var texto = String(codigo || "").trim();
          if (!texto) return;
          var pares = analisarPix(texto) || analisarBoleto(texto);
          if (pares) {
            saida.innerHTML = linhas(pares.concat([["Origem da leitura", origem]])) +
              '<div class="aviso">Confira recebedor e valor no banco antes de ' +
              "pagar. Vencimento de boleto aqui é o do código, sem juros/multa.</div>";
            return;
          }
          var url = urlSegura(texto);
          saida.innerHTML = '<div class="label" style="margin-top:12px">Conteúdo lido (' +
            esc(origem) + ')</div><div class="detail mono">' + esc(texto) + "</div>" +
            (url ? '<div class="botoes"><a href="' + esc(url) + '" target="_blank" ' +
              'rel="noopener noreferrer" style="text-decoration:none">' +
              '<button type="button" class="secundario">Abrir link</button></a></div>' +
              '<div class="aviso">Confira o endereço antes de abrir: QR pode ' +
              "apontar para site falso.</div>" : "") +
            '<div class="botoes"><button type="button" class="secundario l3u-qr-copiar">' +
            "Copiar conteúdo</button></div>";
          var bc = saida.querySelector(".l3u-qr-copiar");
          if (bc) bc.addEventListener("click", function () { copiar(texto, bc); });
        }
        corpo.querySelector(".l3u-qr-analisar").addEventListener("click", function () {
          analisar(corpo.querySelector("#l3u-qr-manual").value, "colado manualmente");
        });

        function parar() {
          if (lendo) { lendo.desligar(); lendo = null; }
          if (fluxo) {
            fluxo.getTracks().forEach(function (t) { t.stop(); });
            fluxo = null;
          }
          video.hidden = true;
          btn.textContent = "Ligar câmera";
        }
        pararCamera = parar;
        document.addEventListener("visibilitychange", function () {
          if (document.hidden) parar();
        });
        btn.addEventListener("click", function () {
          if (fluxo) { parar(); status.textContent = "Câmera desligada."; return; }
          if (!("BarcodeDetector" in window)) {
            status.textContent = "Este navegador não tem leitor de códigos embutido " +
              "(BarcodeDetector). Use a câmera do celular para ler, ou cole o código " +
              "abaixo que eu interpreto.";
            return;
          }
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            status.textContent = "Câmera indisponível neste navegador/contexto. Cole o código abaixo.";
            return;
          }
          status.textContent = "Pedindo a câmera…";
          var formatos = ["qr_code", "ean_13", "ean_8", "code_128", "itf", "upc_a"];
          var promessaFormatos = window.BarcodeDetector.getSupportedFormats
            ? BarcodeDetector.getSupportedFormats().catch(function () { return formatos; })
            : Promise.resolve(formatos);
          promessaFormatos.then(function (suportados) {
            var usar = formatos.filter(function (f) { return suportados.indexOf(f) >= 0; });
            detector = new BarcodeDetector(usar.length ? { formats: usar } : undefined);
            return navigator.mediaDevices.getUserMedia({
              video: { facingMode: "environment" }, audio: false
            });
          }).then(function (fluxoNovo) {
            fluxo = fluxoNovo;
            video.srcObject = fluxo;
            video.hidden = false;
            btn.textContent = "Desligar câmera";
            status.textContent = "Aponte para o QR ou código de barras.";
            video.play().catch(function () {});
            lendo = temporizador(300, function () {
              if (!detector || video.readyState < 2) return;
              detector.detect(video).then(function (achados) {
                if (achados && achados.length && achados[0].rawValue) {
                  var valor = achados[0].rawValue;
                  parar();
                  status.textContent = "Código lido (" +
                    (achados[0].format || "formato desconhecido") + "). Câmera desligada.";
                  if (navigator.vibrate) navigator.vibrate(80);
                  analisar(valor, "câmera");
                }
              }, function () { /* quadro ruim, tenta o próximo */ });
            });
            lendo.ligar();
          }).catch(function (erro) {
            parar();
            status.textContent = "Não consegui abrir a câmera (" +
              esc(erro && erro.name ? erro.name : "erro") + "). Verifique a " +
              "permissão, ou cole o código abaixo.";
          });
        });
      }, function () { if (pararCamera) pararCamera(); });

    var catalogo = (ctx && ctx.catalogo) || window.AresCatalogo;
    if (catalogo && typeof catalogo.registrar === "function") {
      try {
        catalogo.registrar([
          { titulo: "Gerador de senhas", aba: ctx.categoria || "utilidades", sinonimos: "senha forte password" },
          { titulo: "Cronômetro e temporizador", aba: ctx.categoria || "utilidades", sinonimos: "timer contagem regressiva voltas" },
          { titulo: "Lanterna de tela", aba: ctx.categoria || "utilidades", sinonimos: "luz SOS tela branca" },
          { titulo: "Nível e inclinômetro", aba: ctx.categoria || "utilidades", sinonimos: "bolha inclinação sensor" },
          { titulo: "Bússola", aba: ctx.categoria || "utilidades", sinonimos: "norte rumo GPS" },
          { titulo: "Conversor de unidades completo", aba: ctx.categoria || "utilidades", sinonimos: "medidas pressão energia dados" },
          { titulo: "Desconto, margem e regra de três", aba: ctx.categoria || "utilidades", sinonimos: "markup proporção preço" },
          { titulo: "Calculadora de datas", aba: ctx.categoria || "utilidades", sinonimos: "idade dias úteis aniversário" },
          { titulo: "Constantes e fórmulas", aba: ctx.categoria || "utilidades", sinonimos: "pi bhaskara ohm física" },
          { titulo: "Tabela periódica interativa", aba: ctx.categoria || "utilidades", sinonimos: "elementos química ferro" },
          { titulo: "Simulações PhET em português", aba: ctx.categoria || "utilidades", sinonimos: "física simulador ciência" },
          { titulo: "Medidas e substituições de cozinha", aba: ctx.categoria || "utilidades", sinonimos: "xícara receita gramas" },
          { titulo: "Frase do dia em outro idioma e conjugador", aba: ctx.categoria || "utilidades", sinonimos: "inglês espanhol francês verbo" },
          { titulo: "Compartilhar", aba: ctx.categoria || "utilidades", sinonimos: "enviar link" },
          { titulo: "Meus dados no aparelho", aba: ctx.categoria || "utilidades", sinonimos: "exportar importar apagar backup" },
          { titulo: "Leitor de QR, Pix e boleto", aba: ctx.categoria || "utilidades", sinonimos: "câmera código de barras copia e cola" }
        ]);
      } catch (e) { /* busca é opcional */ }
    }
  }

  window.AresExtraLote3Utilidades = { iniciar: iniciar };
})();
