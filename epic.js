/* ================================================================
   Ares — Terra hoje: foto mais recente da câmera EPIC (DSCOVR),
   via API pública da NASA com DEMO_KEY, imagem do arquivo oficial
   epic.gsfc.nasa.gov. Crédito NASA/NOAA exibido no cartão.

   Carregar preguiçosamente (só ao abrir a aba que usa). O módulo
   monta o próprio conteúdo dentro do recipiente recebido, com
   estilos embutidos na paleta preto/branco/vermelho, sem brilho.
   A DEMO_KEY tem cota baixa (30/hora, 50/dia por IP), por isso o
   resultado fica em cache por 30 minutos: alternar de aba não
   refaz a busca. Só busca com a página visível; pausar cancela a
   busca em andamento e mantém a foto já exibida.

   A URL da imagem é montada aqui, a partir de nome e data
   validados da resposta — nunca é aceita pronta do payload.
   Todo texto vindo da rede entra via textContent.

   API global:
     AresEpic.iniciar({
       recipiente: elementoOuId,  // obrigatório na 1ª chamada
       formato: "jpg",            // opcional: "jpg" (leve) ou "png"
       chaveApi: "DEMO_KEY",      // opcional: chave própria da NASA
       aoCarregar: function (foto) {} // opcional: {url, dataUtc, ...}
     }) -> true/false
     AresEpic.atualizar(forcar) // busca de novo (respeita o cache,
                                // salvo forcar === true)
     AresEpic.pausar()          // cancela busca, mantém a foto
     AresEpic.retomar()         // volta a poder buscar (com cache)
     AresEpic.parar()           // desliga até novo iniciar()
     AresEpic.estado()          // { desejado, buscando, foto,
                                //   ultimaBuscaOkEm }

   CSP necessária no index.html:
     connect-src: https://api.nasa.gov   (já presente)
     img-src:     https://epic.gsfc.nasa.gov
                  (o img-src atual, https:, já cobre)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresEpic) return;

  var API = "https://api.nasa.gov/EPIC/api/natural";
  var ARQUIVO = "https://epic.gsfc.nasa.gov/archive/natural/";
  var CACHE_MS = 30 * 60 * 1000;
  var TEMPO_MAX_MS = 15000;

  var fmtData = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long", timeStyle: "short", timeZone: "America/Sao_Paulo"
  });
  var fmtCoord = new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 1, maximumFractionDigits: 1
  });

  var desejado = "desligado";   // desligado | ativo | pausado
  var buscando = false;
  var controlador = null;       // AbortController da busca atual
  var motivoAbort = null;       // pausa | tempo
  var buscaPendente = false;    // iniciar/atualizar com página oculta
  var foto = null;              // última foto válida carregada
  var ultimaBuscaOkEm = 0;
  var opcoes = { formato: "jpg", chaveApi: "DEMO_KEY", aoCarregar: null };
  var raiz = null;
  var els = {};

  function el(tag, estilo, texto) {
    var e = document.createElement(tag);
    if (estilo) e.setAttribute("style", estilo);
    if (texto != null) e.textContent = texto;
    return e;
  }

  function dois(n) { return (n < 10 ? "0" : "") + n; }

  function construir(recipiente) {
    raiz = el("figure", "margin:0;font:inherit;color:#f2f2f2");
    raiz.setAttribute("role", "group");
    raiz.setAttribute("aria-label", "Foto mais recente da Terra (NASA EPIC)");

    els.imagem = document.createElement("img");
    els.imagem.setAttribute("style",
      "display:none;width:100%;max-width:520px;height:auto;" +
      "margin:0 auto;border-radius:8px;background:#000");
    els.imagem.loading = "lazy";
    els.imagem.decoding = "async";
    els.imagem.referrerPolicy = "no-referrer";
    els.imagem.alt = "Foto da Terra inteira vista pela câmera EPIC " +
                     "do satélite DSCOVR";
    raiz.appendChild(els.imagem);

    els.espera = el("div",
      "padding:28px 12px;text-align:center;color:#bdbdbd;font-size:14px",
      "buscando a foto mais recente da Terra…");
    raiz.appendChild(els.espera);

    var legenda = el("figcaption",
      "margin-top:10px;font-size:13px;color:#bdbdbd;line-height:1.5");
    els.quando = el("div", "color:#f2f2f2");
    els.detalhe = el("div", null, "");
    els.credito = el("div", "color:#8a8a8a",
      "NASA/NOAA · câmera EPIC a bordo do DSCOVR, a cerca de " +
      "1,5 milhão de km da Terra.");
    legenda.appendChild(els.quando);
    legenda.appendChild(els.detalhe);
    legenda.appendChild(els.credito);

    var rodape = el("div",
      "display:flex;align-items:center;gap:10px;margin-top:6px");
    els.status = el("span", "font-size:13px;color:#bdbdbd", "");
    els.status.setAttribute("aria-live", "polite");
    els.link = el("a", "color:#f2f2f2;font-size:13px;display:none",
                  "ver no arquivo da NASA");
    els.link.target = "_blank";
    els.link.rel = "noopener noreferrer";
    els.botao = el("button",
      "margin-left:auto;background:transparent;color:#f2f2f2;" +
      "border:1px solid #444;border-radius:999px;padding:4px 12px;" +
      "font:inherit;font-size:13px;cursor:pointer;display:none",
      "tentar de novo");
    els.botao.type = "button";
    els.botao.addEventListener("click", function () { atualizar(true); });
    rodape.appendChild(els.status);
    rodape.appendChild(els.link);
    rodape.appendChild(els.botao);
    legenda.appendChild(rodape);
    raiz.appendChild(legenda);
    recipiente.appendChild(raiz);

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && desejado === "ativo" && buscaPendente) {
        buscaPendente = false;
        atualizar(false);
      }
    });
  }

  function definirStatus(texto, mostrarBotao) {
    if (!els.status) return;
    els.status.textContent = texto || "";
    els.botao.style.display = mostrarBotao ? "" : "none";
  }

  /* Valida um item da resposta e monta a foto; null se inválido. */
  function interpretar(item) {
    if (!item || typeof item !== "object") return null;
    if (typeof item.image !== "string" ||
        !/^epic_[A-Za-z0-9_]{1,60}$/.test(item.image)) return null;
    if (typeof item.date !== "string") return null;
    var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/
      .exec(item.date);
    if (!m) return null;
    var ano = +m[1], mes = +m[2], dia = +m[3];
    var hora = +m[4], minuto = +m[5], segundo = +m[6];
    var instante = Date.UTC(ano, mes - 1, dia, hora, minuto, segundo);
    var d = new Date(instante);
    // Rejeita datas impossíveis (ex.: 31 de fevereiro vira março).
    if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 ||
        d.getUTCDate() !== dia || d.getUTCHours() !== hora ||
        d.getUTCMinutes() !== minuto) return null;
    if (instante > Date.now() + 24 * 3600 * 1000) return null; // futuro
    var url = ARQUIVO + ano + "/" + dois(mes) + "/" + dois(dia) + "/" +
              opcoes.formato + "/" + item.image + "." + opcoes.formato;
    if (url.indexOf("https://epic.gsfc.nasa.gov/archive/natural/") !== 0) {
      return null;
    }
    var centro = null;
    var c = item.centroid_coordinates;
    if (c && isFinite(Number(c.lat)) && isFinite(Number(c.lon)) &&
        Math.abs(Number(c.lat)) <= 90 && Math.abs(Number(c.lon)) <= 180) {
      centro = { lat: Number(c.lat), lon: Number(c.lon) };
    }
    return {
      url: url,
      nome: item.image,
      instante: instante,
      dataUtc: d.toISOString(),
      horaUtc: dois(hora) + ":" + dois(minuto),
      centro: centro,
      legendaApi: typeof item.caption === "string"
        ? item.caption.slice(0, 300) : ""
    };
  }

  function exibir(novaFoto) {
    foto = novaFoto;
    els.imagem.src = novaFoto.url;
    els.imagem.alt = "Foto da Terra inteira vista pela câmera EPIC do " +
      "satélite DSCOVR em " + fmtData.format(new Date(novaFoto.instante)) +
      " (horário de Brasília)";
    els.imagem.style.display = "block";
    els.espera.style.display = "none";
    els.quando.textContent =
      fmtData.format(new Date(novaFoto.instante)) +
      " (Brasília) · " + novaFoto.horaUtc + " UTC";
    var partes = [];
    if (novaFoto.centro) {
      partes.push("centro do disco: " +
        fmtCoord.format(Math.abs(novaFoto.centro.lat)) + "° " +
        (novaFoto.centro.lat >= 0 ? "N" : "S") + ", " +
        fmtCoord.format(Math.abs(novaFoto.centro.lon)) + "° " +
        (novaFoto.centro.lon >= 0 ? "L" : "O"));
    }
    els.detalhe.textContent = partes.join(" · ");
    els.link.href = novaFoto.url;
    els.link.style.display = "";
    definirStatus("", false);
    if (opcoes.aoCarregar) {
      try { opcoes.aoCarregar(novaFoto); } catch (e) { /* idem */ }
    }
  }

  function falhar(mensagem) {
    if (foto) {
      definirStatus(mensagem + " Mantendo a foto anterior.", true);
    } else {
      els.espera.textContent = "Foto da Terra indisponível agora.";
      els.espera.style.display = "";
      definirStatus(mensagem, true);
    }
  }

  function buscar() {
    buscando = true;
    motivoAbort = null;
    if (!foto) {
      els.espera.textContent = "buscando a foto mais recente da Terra…";
      els.espera.style.display = "";
      definirStatus("", false);
    } else {
      definirStatus("atualizando…", false);
    }
    controlador = typeof AbortController !== "undefined"
      ? new AbortController() : null;
    var timer = setTimeout(function () {
      motivoAbort = "tempo";
      if (controlador) controlador.abort();
    }, TEMPO_MAX_MS);
    var url = API + "?api_key=" + encodeURIComponent(opcoes.chaveApi);

    fetch(url, controlador ? { signal: controlador.signal } : undefined)
      .then(function (resposta) {
        if (resposta.status === 429) {
          throw new Error("limite da chave de demonstração atingido; " +
                          "tente mais tarde.");
        }
        if (!resposta.ok) throw new Error("a NASA respondeu " +
                                          resposta.status + ".");
        return resposta.json();
      })
      .then(function (lista) {
        if (!Array.isArray(lista) || !lista.length) {
          throw new Error("resposta vazia da NASA.");
        }
        var melhor = null;
        lista.forEach(function (item) {
          var candidata = interpretar(item);
          if (candidata && (!melhor || candidata.instante > melhor.instante)) {
            melhor = candidata;
          }
        });
        if (!melhor) throw new Error("resposta da NASA fora do esperado.");
        ultimaBuscaOkEm = Date.now();
        if (foto && foto.url === melhor.url) {
          definirStatus("", false); // mesma foto: nada a trocar
          return;
        }
        // Pré-carrega fora da tela: se a imagem falhar, a anterior fica.
        var previa = new Image();
        previa.referrerPolicy = "no-referrer";
        previa.onload = function () { exibir(melhor); };
        previa.onerror = function () {
          falhar("não consegui baixar a imagem do arquivo da NASA.");
        };
        previa.src = melhor.url;
      })
      .catch(function (erro) {
        if (motivoAbort === "pausa") return; // pausa não é falha
        if (motivoAbort === "tempo") {
          falhar("a busca demorou demais.");
        } else {
          falhar(erro && erro.message
            ? erro.message.charAt(0).toUpperCase() + erro.message.slice(1)
            : "Não consegui falar com a NASA agora.");
        }
      })
      .then(function () {
        clearTimeout(timer);
        buscando = false;
        controlador = null;
      });
  }

  function atualizar(forcar) {
    if (!raiz || desejado !== "ativo" || buscando) return false;
    if (document.hidden) { buscaPendente = true; return false; }
    if (!forcar && ultimaBuscaOkEm &&
        Date.now() - ultimaBuscaOkEm < CACHE_MS) return false;
    buscar();
    return true;
  }

  function cancelarBusca() {
    if (controlador && buscando) {
      motivoAbort = "pausa";
      controlador.abort();
    }
    buscaPendente = false;
  }

  function resolverRecipiente(valor) {
    if (typeof valor === "string") return document.getElementById(valor);
    if (valor && valor.nodeType === 1) return valor;
    return null;
  }

  function iniciar(novasOpcoes) {
    novasOpcoes = novasOpcoes || {};
    if (novasOpcoes.formato === "jpg" || novasOpcoes.formato === "png") {
      opcoes.formato = novasOpcoes.formato;
    }
    if (typeof novasOpcoes.chaveApi === "string" &&
        /^[A-Za-z0-9_-]{1,80}$/.test(novasOpcoes.chaveApi)) {
      opcoes.chaveApi = novasOpcoes.chaveApi;
    }
    if (novasOpcoes.aoCarregar !== undefined) {
      opcoes.aoCarregar = typeof novasOpcoes.aoCarregar === "function"
        ? novasOpcoes.aoCarregar : null;
    }
    var recipiente = resolverRecipiente(novasOpcoes.recipiente);
    if (!raiz) {
      if (!recipiente) {
        if (window.console) {
          console.warn("AresEpic.iniciar: recipiente ausente.");
        }
        return false;
      }
      construir(recipiente);
    } else if (recipiente && raiz.parentNode !== recipiente) {
      recipiente.appendChild(raiz);
    }
    desejado = "ativo";
    atualizar(false); // respeita o cache de 30 min
    return true;
  }

  function pausar() {
    if (desejado === "desligado") return;
    desejado = "pausado";
    cancelarBusca();
    if (foto) definirStatus("pausado", false);
  }

  function retomar() {
    if (!raiz) return false;
    desejado = "ativo";
    atualizar(false);
    return true;
  }

  function parar() {
    desejado = "desligado";
    cancelarBusca();
    if (foto) definirStatus("desligado", false);
  }

  window.AresEpic = {
    versao: 1,
    iniciar: iniciar,
    atualizar: atualizar,
    pausar: pausar,
    retomar: retomar,
    parar: parar,
    estado: function () {
      return {
        desejado: desejado,
        buscando: buscando,
        foto: foto ? { url: foto.url, dataUtc: foto.dataUtc } : null,
        ultimaBuscaOkEm: ultimaBuscaOkEm || null
      };
    }
  };
})();
