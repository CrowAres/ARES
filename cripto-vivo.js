/* ================================================================
   Ares — Cripto ao vivo: BTC e ETH em tempo real, sem chave.
   Fonte principal: Binance (pares em USDT). Reserva: Coinbase
   (pares em USD). Só conecta quando o coordenador chama iniciar()
   com a página visível; fecha ao pausar, ao ocultar a página e
   ao sair (pagehide). Reconecta com espera crescente limitada e,
   se a fonte principal nunca entregar dado, alterna para a
   reserva. Se cair, mantém o último valor e avisa discretamente.

   Carregar preguiçosamente (só ao abrir a aba que usa). O módulo
   monta o próprio conteúdo dentro do recipiente recebido, com
   estilos embutidos na paleta preto/branco/vermelho, sem brilho.
   Não busca câmbio: a conversão aproximada para reais só aparece
   se o coordenador passar cambioUsdBrl.

   API global:
     AresCriptoVivo.iniciar({
       recipiente: elementoOuId,   // obrigatório na 1ª chamada
       cambioUsdBrl: 5.67,         // opcional: número ou função
       aoAtualizar: function (simbolo, preco, fonte) {}, // opcional
       maxPontos: 90               // opcional: pontos do gráfico
     }) -> true/false
     AresCriptoVivo.pausar()   // fecha o socket, mantém valores
     AresCriptoVivo.retomar()  // reconecta (se a página visível)
     AresCriptoVivo.parar()    // desliga de vez até novo iniciar()
     AresCriptoVivo.estado()   // { desejado, conectado, fonte,
                               //   precos: {BTC, ETH}, ultimaMensagemEm }

   CSP necessária no index.html (connect-src):
     wss://stream.binance.com:9443 wss://ws-feed.exchange.coinbase.com
   ================================================================ */
(function () {
  "use strict";
  if (window.AresCriptoVivo) return;

  var FONTES = [
    {
      id: "binance",
      rotulo: "Binance",
      unidade: "USDT",
      url: "wss://stream.binance.com:9443/stream" +
           "?streams=btcusdt@miniTicker/ethusdt@miniTicker",
      assinatura: null,
      interpretar: function (msg) {
        var d = msg && msg.data;
        if (!d || typeof d.s !== "string") return null;
        var simbolo = d.s === "BTCUSDT" ? "BTC" :
                      d.s === "ETHUSDT" ? "ETH" : null;
        if (!simbolo) return null;
        return { simbolo: simbolo, preco: Number(d.c),
                 abertura24h: Number(d.o) };
      }
    },
    {
      id: "coinbase",
      rotulo: "Coinbase",
      unidade: "USD",
      url: "wss://ws-feed.exchange.coinbase.com",
      assinatura: {
        type: "subscribe",
        product_ids: ["BTC-USD", "ETH-USD"],
        channels: ["ticker"]
      },
      interpretar: function (msg) {
        if (!msg || msg.type !== "ticker") return null;
        var simbolo = msg.product_id === "BTC-USD" ? "BTC" :
                      msg.product_id === "ETH-USD" ? "ETH" : null;
        if (!simbolo) return null;
        return { simbolo: simbolo, preco: Number(msg.price),
                 abertura24h: Number(msg.open_24h) };
      }
    }
  ];

  var SIMBOLOS = [
    { id: "BTC", nome: "Bitcoin" },
    { id: "ETH", nome: "Ethereum" }
  ];
  var MAX_TENTATIVAS = 10;      // falhas seguidas sem nenhum dado
  var ESPERA_MAX_MS = 30000;    // teto da espera entre tentativas
  var SILENCIO_MAX_MS = 20000;  // sem mensagem = conexão morta
  var AMOSTRA_MS = 1000;        // ritmo do mini-gráfico
  var TEXTO_MS = 250;           // ritmo máximo do preço na tela

  var fmtNumero = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  });
  var fmtBrl = new Intl.NumberFormat("pt-BR", {
    style: "currency", currency: "BRL", maximumFractionDigits: 0
  });
  var reduzMovimento = !!(window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  var desejado = "desligado";   // desligado | ativo | pausado
  var socket = null;
  var fonteAtual = 0;
  var recebeuNestaConexao = false;
  var tentativasSeguidas = 0;
  var ultimaMensagemEm = 0;
  var timerReconexao = null;
  var timerVigia = null;
  var opcoes = { cambioUsdBrl: null, aoAtualizar: null, maxPontos: 90 };
  var raiz = null;
  var els = {};                 // status, ponto, botao, por simbolo
  var dados = {
    BTC: { preco: null, abertura24h: null, serie: [],
           ultimoPontoEm: 0, ultimoTextoEm: 0, timerFlash: null },
    ETH: { preco: null, abertura24h: null, serie: [],
           ultimoPontoEm: 0, ultimoTextoEm: 0, timerFlash: null }
  };

  function el(tag, estilo, texto) {
    var e = document.createElement(tag);
    if (estilo) e.setAttribute("style", estilo);
    if (texto != null) e.textContent = texto;
    return e;
  }

  function construir(recipiente) {
    raiz = el("div", "font:inherit;color:#f2f2f2");
    raiz.setAttribute("role", "group");
    raiz.setAttribute("aria-label", "Cotações de criptomoedas ao vivo");

    var cabecalho = el("div",
      "display:flex;align-items:center;gap:8px;margin-bottom:10px");
    els.ponto = el("span",
      "width:8px;height:8px;border-radius:50%;background:#555;flex:none");
    els.ponto.setAttribute("aria-hidden", "true");
    els.status = el("span", "font-size:13px;color:#bdbdbd", "desligado");
    els.status.setAttribute("aria-live", "polite");
    els.botao = el("button",
      "margin-left:auto;background:transparent;color:#f2f2f2;" +
      "border:1px solid #444;border-radius:999px;padding:4px 12px;" +
      "font:inherit;font-size:13px;cursor:pointer;display:none",
      "tentar de novo");
    els.botao.type = "button";
    els.botao.addEventListener("click", function () {
      tentativasSeguidas = 0;
      fonteAtual = 0;
      if (desejado === "ativo") conectar();
    });
    cabecalho.appendChild(els.ponto);
    cabecalho.appendChild(els.status);
    cabecalho.appendChild(els.botao);
    raiz.appendChild(cabecalho);

    SIMBOLOS.forEach(function (s, i) {
      var linha = el("div",
        "display:flex;align-items:center;gap:14px;padding:10px 0" +
        (i ? ";border-top:1px solid #262626" : ""));
      var textos = el("div", "min-width:150px");
      var nome = el("div", "font-size:13px;color:#bdbdbd",
                    s.nome + " · " + s.id);
      var preco = el("div",
        "font-size:24px;font-weight:600;line-height:1.2;" +
        "transition:color .35s ease", "—");
      var detalhe = el("div", "font-size:13px;color:#bdbdbd", "aguardando…");
      textos.appendChild(nome);
      textos.appendChild(preco);
      textos.appendChild(detalhe);
      var canvas = document.createElement("canvas");
      canvas.setAttribute("style",
        "flex:1;min-width:80px;height:44px;display:block");
      canvas.setAttribute("aria-hidden", "true");
      linha.appendChild(textos);
      linha.appendChild(canvas);
      raiz.appendChild(linha);
      els[s.id] = { preco: preco, detalhe: detalhe, canvas: canvas };
    });

    var nota = el("div", "font-size:12px;color:#8a8a8a;margin-top:8px",
      "Preço do par negociado na fonte indicada (USDT na Binance, " +
      "USD na Coinbase); não é cotação em reais.");
    raiz.appendChild(nota);
    recipiente.appendChild(raiz);

    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    window.addEventListener("pagehide", fecharSocket);
    window.addEventListener("pageshow", function () {
      if (desejado === "ativo" && !document.hidden) conectar();
    });
  }

  function definirStatus(texto, aoVivo, mostrarBotao) {
    if (!els.status) return;
    els.status.textContent = texto;
    els.ponto.style.background = aoVivo ? "#e11d2e" : "#555";
    els.botao.style.display = mostrarBotao ? "" : "none";
  }

  function cambioAtual() {
    var c = opcoes.cambioUsdBrl;
    if (typeof c === "function") {
      try { c = c(); } catch (e) { c = null; }
    }
    c = Number(c);
    return isFinite(c) && c > 0 && c < 1000 ? c : null;
  }

  function atualizarTexto(simbolo) {
    var d = dados[simbolo];
    var e = els[simbolo];
    if (!e || d.preco == null) return;
    var fonte = FONTES[fonteAtual];
    e.preco.textContent = fmtNumero.format(d.preco) + " " + fonte.unidade;
    var partes = [];
    if (isFinite(d.abertura24h) && d.abertura24h > 0) {
      var variacao = (d.preco / d.abertura24h - 1) * 100;
      partes.push((variacao >= 0 ? "▲ " : "▼ ") +
        fmtNumero.format(Math.abs(variacao)) + "% em 24h");
      e.detalhe.style.color = variacao >= 0 ? "#bdbdbd" : "#ff5a68";
    } else {
      e.detalhe.style.color = "#bdbdbd";
    }
    var cambio = cambioAtual();
    if (cambio) partes.push("≈ " + fmtBrl.format(d.preco * cambio));
    e.detalhe.textContent = partes.length ? partes.join(" · ") : fonte.rotulo;
  }

  function desenhar(simbolo) {
    var d = dados[simbolo];
    var canvas = els[simbolo] && els[simbolo].canvas;
    if (!canvas || d.serie.length < 2) return;
    var larguraCss = canvas.clientWidth;
    var alturaCss = canvas.clientHeight;
    if (!larguraCss || !alturaCss) return; // aba oculta: redesenha ao voltar
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var largura = Math.round(larguraCss * dpr);
    var altura = Math.round(alturaCss * dpr);
    if (canvas.width !== largura || canvas.height !== altura) {
      canvas.width = largura;
      canvas.height = altura;
    }
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, largura, altura);
    var min = Math.min.apply(null, d.serie);
    var max = Math.max.apply(null, d.serie);
    if (max - min < 1e-9) { max += 0.5; min -= 0.5; }
    var margem = (max - min) * 0.12;
    max += margem; min -= margem;
    var pad = 3 * dpr;
    function x(i) {
      return pad + (largura - 2 * pad) * i / (d.serie.length - 1);
    }
    function y(v) {
      return pad + (altura - 2 * pad) * (1 - (v - min) / (max - min));
    }
    ctx.beginPath();
    d.serie.forEach(function (v, i) {
      if (i === 0) ctx.moveTo(x(i), y(v)); else ctx.lineTo(x(i), y(v));
    });
    ctx.strokeStyle = "#f2f2f2";
    ctx.lineWidth = 1.5 * dpr;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.lineTo(x(d.serie.length - 1), altura - pad);
    ctx.lineTo(x(0), altura - pad);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x(d.serie.length - 1), y(d.serie[d.serie.length - 1]),
            2.5 * dpr, 0, Math.PI * 2);
    ctx.fillStyle = "#e11d2e";
    ctx.fill();
  }

  function processar(tick) {
    var d = dados[tick.simbolo];
    if (!d || !isFinite(tick.preco) ||
        tick.preco <= 0 || tick.preco > 1e9) return;
    var agora = Date.now();
    var anterior = d.preco;
    d.preco = tick.preco;
    if (isFinite(tick.abertura24h) && tick.abertura24h > 0) {
      d.abertura24h = tick.abertura24h;
    }
    if (agora - d.ultimoTextoEm >= TEXTO_MS) {
      d.ultimoTextoEm = agora;
      atualizarTexto(tick.simbolo);
      if (!reduzMovimento && anterior != null && tick.preco !== anterior) {
        var e = els[tick.simbolo].preco;
        e.style.color = tick.preco > anterior ? "#ffffff" : "#ff5a68";
        clearTimeout(d.timerFlash);
        d.timerFlash = setTimeout(function () { e.style.color = ""; }, 350);
      }
    }
    if (agora - d.ultimoPontoEm >= AMOSTRA_MS) {
      d.ultimoPontoEm = agora;
      d.serie.push(tick.preco);
      while (d.serie.length > opcoes.maxPontos) d.serie.shift();
      desenhar(tick.simbolo);
    }
    if (opcoes.aoAtualizar) {
      try {
        opcoes.aoAtualizar(tick.simbolo, tick.preco, FONTES[fonteAtual].id);
      } catch (e) { /* callback do coordenador não derruba o módulo */ }
    }
  }

  function limparTimers() {
    clearTimeout(timerReconexao); timerReconexao = null;
    clearInterval(timerVigia); timerVigia = null;
  }

  function fecharSocket() {
    limparTimers();
    if (socket) {
      var s = socket;
      socket = null;
      s.onopen = s.onmessage = s.onerror = s.onclose = null;
      try { s.close(); } catch (e) { /* já fechado */ }
    }
  }

  function aoFalhar() {
    fecharSocket();
    if (desejado !== "ativo" || document.hidden) return;
    tentativasSeguidas += 1;
    if (tentativasSeguidas > MAX_TENTATIVAS) {
      definirStatus("ao vivo indisponível agora — último valor mantido",
                    false, true);
      return;
    }
    // Fonte que nunca entregou dado: tenta a reserva na próxima.
    if (!recebeuNestaConexao) fonteAtual = (fonteAtual + 1) % FONTES.length;
    var espera = Math.min(ESPERA_MAX_MS,
      1000 * Math.pow(2, tentativasSeguidas - 1));
    espera = Math.round(espera * (0.8 + Math.random() * 0.4));
    var temValor = dados.BTC.preco != null || dados.ETH.preco != null;
    definirStatus(temValor
      ? "conexão caiu — último valor mantido, tentando de novo…"
      : "sem conexão ao vivo — tentando de novo…", false, false);
    timerReconexao = setTimeout(conectar, espera);
  }

  function conectar() {
    if (desejado !== "ativo" || document.hidden || socket || !raiz) return;
    clearTimeout(timerReconexao); timerReconexao = null;
    var fonte = FONTES[fonteAtual];
    recebeuNestaConexao = false;
    ultimaMensagemEm = Date.now();
    definirStatus("conectando ao vivo · " + fonte.rotulo + "…", false, false);
    var s;
    try {
      s = new WebSocket(fonte.url);
    } catch (e) {
      aoFalhar();
      return;
    }
    socket = s;
    s.onopen = function () {
      if (socket !== s) return;
      if (fonte.assinatura) {
        try { s.send(JSON.stringify(fonte.assinatura)); }
        catch (e) { aoFalhar(); }
      }
    };
    s.onmessage = function (evento) {
      if (socket !== s) return;
      var msg;
      try { msg = JSON.parse(evento.data); } catch (e) { return; }
      var tick = fonte.interpretar(msg);
      if (!tick) return;
      ultimaMensagemEm = Date.now();
      if (!recebeuNestaConexao) {
        recebeuNestaConexao = true;
        tentativasSeguidas = 0;
        definirStatus("ao vivo · " + fonte.rotulo + " (" + fonte.unidade + ")",
                      true, false);
      }
      processar(tick);
    };
    s.onerror = function () { if (socket === s) aoFalhar(); };
    s.onclose = function () { if (socket === s) aoFalhar(); };
    // Vigia: conexão aberta mas muda por muito tempo também é queda.
    clearInterval(timerVigia);
    timerVigia = setInterval(function () {
      if (socket === s && Date.now() - ultimaMensagemEm > SILENCIO_MAX_MS) {
        aoFalhar();
      }
    }, 4000);
  }

  function aoMudarVisibilidade() {
    if (document.hidden) {
      fecharSocket();
      if (desejado === "ativo") {
        definirStatus("pausado enquanto a página está oculta", false, false);
      }
    } else if (desejado === "ativo") {
      conectar();
      SIMBOLOS.forEach(function (s) { desenhar(s.id); });
    }
  }

  function resolverRecipiente(valor) {
    if (typeof valor === "string") return document.getElementById(valor);
    if (valor && valor.nodeType === 1) return valor;
    return null;
  }

  function iniciar(novasOpcoes) {
    novasOpcoes = novasOpcoes || {};
    if (novasOpcoes.cambioUsdBrl !== undefined) {
      opcoes.cambioUsdBrl = novasOpcoes.cambioUsdBrl;
    }
    if (novasOpcoes.aoAtualizar !== undefined) {
      opcoes.aoAtualizar =
        typeof novasOpcoes.aoAtualizar === "function"
          ? novasOpcoes.aoAtualizar : null;
    }
    if (novasOpcoes.maxPontos !== undefined) {
      var n = Math.round(Number(novasOpcoes.maxPontos));
      if (isFinite(n)) opcoes.maxPontos = Math.max(20, Math.min(300, n));
    }
    var recipiente = resolverRecipiente(novasOpcoes.recipiente);
    if (!raiz) {
      if (!recipiente) {
        if (window.console) {
          console.warn("AresCriptoVivo.iniciar: recipiente ausente.");
        }
        return false;
      }
      construir(recipiente);
    } else if (recipiente && raiz.parentNode !== recipiente) {
      recipiente.appendChild(raiz); // move sem reconstruir nem reconectar
    }
    desejado = "ativo";
    if (document.hidden) {
      definirStatus("pausado enquanto a página está oculta", false, false);
    } else {
      conectar();
    }
    SIMBOLOS.forEach(function (s) {
      atualizarTexto(s.id);
      desenhar(s.id);
    });
    return true;
  }

  function pausar() {
    if (desejado === "desligado") return;
    desejado = "pausado";
    fecharSocket();
    definirStatus("pausado — último valor mantido", false, false);
  }

  function retomar() {
    if (!raiz) return false;
    desejado = "ativo";
    tentativasSeguidas = 0;
    if (document.hidden) {
      definirStatus("pausado enquanto a página está oculta", false, false);
    } else {
      conectar();
    }
    SIMBOLOS.forEach(function (s) { desenhar(s.id); });
    return true;
  }

  function parar() {
    desejado = "desligado";
    fecharSocket();
    definirStatus("ao vivo desligado", false, false);
  }

  window.AresCriptoVivo = {
    versao: 1,
    iniciar: iniciar,
    pausar: pausar,
    retomar: retomar,
    parar: parar,
    estado: function () {
      return {
        desejado: desejado,
        conectado: !!socket && recebeuNestaConexao,
        fonte: socket || recebeuNestaConexao ? FONTES[fonteAtual].id : null,
        precos: { BTC: dados.BTC.preco, ETH: dados.ETH.preco },
        ultimaMensagemEm: ultimaMensagemEm || null
      };
    }
  };
})();
