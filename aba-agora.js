/* ================================================================
   Ares — Aba Agora, expansão "50 ideias" (ideias 1–5):
   estações do ano, Lua detalhada, ano em progresso, palavra do
   dia e aniversários de hoje. O coordenador carrega este arquivo
   preguiçosamente e chama iniciar(ctx) uma vez; os cards novos
   são anexados em ctx.secao sem tocar nos existentes.

   Contrato ctx: { esc, urlSegura, brl, buscarJSON(url, ms),
   buscarRobo(), carregarBiblioteca(src), getPosicao(),
   pedirLocalizacao(), aoLocalizar(cb), secao }.
   Localização só via ctx (consentida/arredondada) e só após toque.
   Cada card falha sozinho, com aviso gracioso em português.

   CSP necessária no index.html (connect-src):
     https://api.dicionario-aberto.net   (novo — palavra do dia)
     https://api.wikimedia.org           (já liberado)
   Astronomy Engine é local (astronomy.browser.min.js, via
   ctx.carregarBiblioteca) e não precisa de CSP nova.
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaAgora) return;

  var iniciado = false;
  var ctx = null;
  var esc = function (s) { return String(s == null ? "" : s); };
  var urlSegura = function (u) { return "#"; };

  /* ---------------- utilidades locais ---------------- */
  function el(id) { return document.getElementById(id); }
  function fmtData(d) {
    return d.toLocaleDateString("pt-BR",
      { day: "numeric", month: "short", year: "numeric" });
  }
  function fmtHora(d) {
    return d.toLocaleTimeString("pt-BR",
      { hour: "2-digit", minute: "2-digit" });
  }
  function numBR(v) { return Number(v).toLocaleString("pt-BR"); }
  function diaDoAno(d) {
    var ini = new Date(d.getFullYear(), 0, 0);
    return Math.floor((d - ini) / 864e5);
  }
  /* dias de calendário entre hoje e a data (0 = hoje, 1 = amanhã) */
  function diasDeCalendario(alvo) {
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var dia = new Date(alvo); dia.setHours(0, 0, 0, 0);
    return Math.round((dia - hoje) / 864e5);
  }
  function quandoFuturo(alvo) {
    var dias = diasDeCalendario(alvo);
    if (dias <= 0) return "hoje, às " + fmtHora(alvo);
    if (dias === 1) return "amanhã, às " + fmtHora(alvo);
    return "daqui a " + dias + " dias";
  }
  function quandoPassado(alvo) {
    var dias = -diasDeCalendario(alvo);
    if (dias <= 0) return "hoje, às " + fmtHora(alvo);
    if (dias === 1) return "ontem";
    return "há " + dias + " dias";
  }

  /* ================================================================
     1 · Estações do ano (hemisfério sul)
     Astronomy Engine: Seasons(ano) devolve mar_equinox,
     jun_solstice, sep_equinox e dec_solstice (AstroTime .date).
     No sul: equinócio de março abre o outono, solstício de junho
     o inverno, equinócio de setembro a primavera e solstício de
     dezembro o verão. Sem a biblioteca, datas fixas aproximadas.
     ================================================================ */
  var MARCOS = [
    { chave: "mar_equinox", nome: "Equinócio de março", estacao: "Outono",
      mes: 2, dia: 20 },
    { chave: "jun_solstice", nome: "Solstício de junho", estacao: "Inverno",
      mes: 5, dia: 21 },
    { chave: "sep_equinox", nome: "Equinócio de setembro", estacao: "Primavera",
      mes: 8, dia: 22 },
    { chave: "dec_solstice", nome: "Solstício de dezembro", estacao: "Verão",
      mes: 11, dia: 21 }
  ];

  function marcosComAstronomy(A, agora) {
    var lista = [];
    [agora.getFullYear() - 1, agora.getFullYear(), agora.getFullYear() + 1]
      .forEach(function (ano) {
        var s = A.Seasons(ano);
        MARCOS.forEach(function (m) {
          lista.push({ nome: m.nome, estacao: m.estacao, data: s[m.chave].date });
        });
      });
    return lista.sort(function (a, b) { return a.data - b.data; });
  }
  function marcosAproximados(agora) {
    var lista = [];
    [agora.getFullYear() - 1, agora.getFullYear(), agora.getFullYear() + 1]
      .forEach(function (ano) {
        MARCOS.forEach(function (m) {
          lista.push({ nome: m.nome, estacao: m.estacao,
                       data: new Date(ano, m.mes, m.dia, 12, 0, 0) });
        });
      });
    return lista.sort(function (a, b) { return a.data - b.data; });
  }

  function desenharEstacoes(marcos, aproximado) {
    var agora = new Date();
    var atual = null, proximo = null;
    marcos.forEach(function (m) {
      if (m.data <= agora) atual = m;
      else if (!proximo) proximo = m;
    });
    if (!atual || !proximo) throw new Error("marcos incompletos");
    el("ex-agora-estacao").textContent = atual.estacao;
    el("ex-agora-estacao-detalhe").innerHTML =
      "Começou no " + esc(atual.nome.toLowerCase()) + ", em " +
      esc(fmtData(atual.data)) + " (" + esc(quandoPassado(atual.data)) + ").<br>" +
      "Próximo marco: " + esc(proximo.nome.toLowerCase()) + " em " +
      esc(fmtData(proximo.data)) + " — " + esc(quandoFuturo(proximo.data)) +
      ", começa " + (proximo.estacao === "Primavera" ? "a " : "o ") +
      esc(proximo.estacao.toLowerCase()) + ".<br>" +
      (aproximado
        ? "Datas aproximadas (a biblioteca de astronomia não carregou) · hemisfério sul."
        : "Cálculo local com Astronomy Engine · hemisfério sul.");
  }

  /* ================================================================
     2 · Lua detalhada: distância, fase, próxima cheia/nova e
     nascer/pôr (este último só com localização consentida).
     GeoMoon devolve o vetor Terra→Lua em UA; 1 UA = 149.597.870,7 km.
     ================================================================ */
  var UA_KM = 149597870.7;
  var luaPronta = false;      /* Astronomy Engine disponível */
  var posicaoLua = null;      /* {latitude, longitude} via ctx */

  function nomeDaFase(angulo) {
    var nomes = [
      [6, "Lua nova"], [84, "Lua crescente"], [96, "Quarto crescente"],
      [174, "Lua gibosa crescente"], [186, "Lua cheia"],
      [264, "Lua gibosa minguante"], [276, "Quarto minguante"],
      [354, "Lua minguante"], [361, "Lua nova"]
    ];
    for (var i = 0; i < nomes.length; i++) {
      if (angulo < nomes[i][0]) return nomes[i][1];
    }
    return "Lua nova";
  }

  function horaDoEventoLua(A, direcao, pos) {
    /* procura a partir da meia-noite local de hoje, por 1 dia */
    var inicio = new Date(); inicio.setHours(0, 0, 0, 0);
    var obs = new A.Observer(pos.latitude, pos.longitude, 0);
    var ev = A.SearchRiseSet("Moon", obs, direcao, inicio, 1);
    if (!ev || !ev.date) return null;
    var dias = diasDeCalendario(ev.date);
    var rotulo = dias === 0 ? "" : dias === 1 ? " (amanhã)" : " (" + fmtData(ev.date) + ")";
    return fmtHora(ev.date) + rotulo;
  }

  function desenharNascerPorLua() {
    var caixa = el("ex-agora-lua-horarios");
    var botao = el("ex-agora-lua-localizar");
    if (!caixa) return;
    if (!luaPronta) return; /* o aviso de falha já está no card */
    if (!posicaoLua) {
      caixa.textContent =
        "Nascer e pôr da Lua dependem de onde você está.";
      if (botao) botao.hidden = false;
      return;
    }
    try {
      var A = window.Astronomy;
      var nasce = horaDoEventoLua(A, +1, posicaoLua);
      var poe = horaDoEventoLua(A, -1, posicaoLua);
      caixa.textContent =
        "Nasce hoje às " + (nasce || "—") + " · põe-se às " + (poe || "—") +
        " (na sua localização salva).";
      if (botao) botao.hidden = true;
    } catch (e) {
      caixa.textContent = "Não consegui calcular o nascer e o pôr da Lua agora.";
    }
  }

  function desenharLua() {
    var A = window.Astronomy;
    var agora = new Date();
    var g = A.GeoMoon(agora);
    var distanciaKm = Math.hypot(g.x, g.y, g.z) * UA_KM;
    var fase = A.MoonPhase(agora);
    var iluminada = Math.round(A.Illumination("Moon", agora).phase_fraction * 100);
    var cheia = A.SearchMoonPhase(180, agora, 40);
    var nova = A.SearchMoonPhase(0, agora, 40);

    el("ex-agora-lua-distancia").textContent = numBR(Math.round(distanciaKm)) + " km";
    el("ex-agora-lua-detalhe").innerHTML =
      esc(nomeDaFase(fase)) + " · " + iluminada + "% iluminada<br>" +
      (cheia ? "Próxima lua cheia: " + esc(fmtData(cheia.date)) +
               " (" + esc(quandoFuturo(cheia.date)) + ")<br>" : "") +
      (nova ? "Próxima lua nova: " + esc(fmtData(nova.date)) +
              " (" + esc(quandoFuturo(nova.date)) + ")<br>" : "") +
      "Distância da Terra agora · cálculo local com Astronomy Engine.";
    luaPronta = true;
    desenharNascerPorLua();
  }

  function falharLua() {
    var dist = el("ex-agora-lua-distancia"), det = el("ex-agora-lua-detalhe");
    if (dist) dist.textContent = "—";
    if (det) det.textContent =
      "Não consegui carregar o cálculo da Lua agora. Tente de novo mais tarde.";
    var caixa = el("ex-agora-lua-horarios");
    if (caixa) caixa.textContent = "";
    var botao = el("ex-agora-lua-localizar");
    if (botao) botao.hidden = true;
  }

  /* ================================================================
     3 · Ano em progresso (local, atualiza a cada minuto)
     ================================================================ */
  function semanaISO(d) {
    var data = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var diaSemana = data.getUTCDay() || 7;         /* seg=1 … dom=7 */
    data.setUTCDate(data.getUTCDate() + 4 - diaSemana); /* quinta da semana */
    var inicioAno = new Date(Date.UTC(data.getUTCFullYear(), 0, 1));
    return Math.ceil(((data - inicioAno) / 864e5 + 1) / 7);
  }

  function desenharAno() {
    var agora = new Date();
    var ano = agora.getFullYear();
    var inicio = new Date(ano, 0, 1).getTime();
    var fim = new Date(ano + 1, 0, 1).getTime();
    var fracao = (agora.getTime() - inicio) / (fim - inicio);
    var totalDias = Math.round((fim - inicio) / 864e5);
    var dia = diaDoAno(agora);
    var restantes = totalDias - dia;

    el("ex-agora-ano-pct").textContent =
      (fracao * 100).toFixed(1).replace(".", ",") + "%";
    el("ex-agora-ano-barra").style.width = (fracao * 100).toFixed(2) + "%";
    el("ex-agora-ano-detalhe").textContent =
      "de " + ano + " já passou · dia " + dia + " de " + totalDias +
      " · semana " + semanaISO(agora) + " · " +
      (restantes === 0 ? "hoje é o último dia do ano."
        : restantes === 1 ? "falta 1 dia para " + (ano + 1) + "."
        : "faltam " + restantes + " dias para " + (ano + 1) + ".");
  }

  /* ================================================================
     4 · Palavra do dia.
     1º: campo do robô dados.palavra_dia {palavra, definicao, fonte}.
     2º: Dicionário Aberto direto (CORS liberado, verificado):
         GET https://api.dicionario-aberto.net/word/<palavra>
         devolve [{word, xml: "<entry>…<def>…</def>…</entry>"}].
         Palavra determinística pelo dia do ano, de lista embutida
         (todas conferidas na API), com cache do dia no aparelho.
     ================================================================ */
  var PALAVRAS = [
    "aurora", "brisa", "coragem", "destino", "farol", "gratidão",
    "horizonte", "ilha", "jardim", "liberdade", "maré", "névoa",
    "oceano", "pedra", "quietude", "rio", "saudade", "tempo",
    "universo", "vento", "alvorada", "caminho", "desejo", "floresta",
    "girassol", "herança", "inverno", "janela", "luar", "memória",
    "noite", "orvalho", "ponte", "raiz", "silêncio", "trovão",
    "verão", "zênite", "abismo", "bússola", "carta", "duna", "eco"
  ];

  function mostrarPalavra(palavra, definicao, fonte) {
    var titulo = String(palavra || "").trim();
    el("ex-agora-palavra").textContent =
      titulo.charAt(0).toUpperCase() + titulo.slice(1);
    el("ex-agora-palavra-detalhe").innerHTML =
      esc(definicao) + "<br>Fonte: " + esc(fonte || "Dicionário Aberto") + ".";
  }

  function definicaoDoXml(xml) {
    var m = /<def>([\s\S]*?)<\/def>/.exec(String(xml || ""));
    if (!m) return "";
    var texto = m[1]
      .replace(/<[^>]+>/g, " ")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/_/g, "")
      .split("\n").map(function (l) { return l.trim(); })
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (texto.length > 240) {
      texto = texto.slice(0, 240).replace(/\s+\S*$/, "") + "…";
    }
    return texto;
  }

  function carregarPalavra() {
    var hoje = new Date();
    var chaveDia = hoje.getFullYear() + "-" + (hoje.getMonth() + 1) +
                   "-" + hoje.getDate();

    function doDicionario() {
      /* cache do dia, só neste aparelho */
      try {
        var cache = JSON.parse(localStorage.getItem("ex-palavra-dia") || "null");
        if (cache && cache.dia === chaveDia && cache.palavra && cache.definicao) {
          mostrarPalavra(cache.palavra, cache.definicao, cache.fonte);
          return Promise.resolve();
        }
      } catch (e) { /* sem armazenamento, segue para a rede */ }

      var base = diaDoAno(hoje) % PALAVRAS.length;
      function tentar(deslocamento) {
        if (deslocamento >= 3) throw new Error("sem definição");
        var palavra = PALAVRAS[(base + deslocamento) % PALAVRAS.length];
        return ctx.buscarJSON(
          "https://api.dicionario-aberto.net/word/" + encodeURIComponent(palavra),
          10000
        ).then(function (resp) {
          var item = Array.isArray(resp) ? resp[0] : null;
          var definicao = item ? definicaoDoXml(item.xml) : "";
          if (!definicao) return tentar(deslocamento + 1);
          mostrarPalavra(item.word || palavra, definicao, "Dicionário Aberto");
          try {
            localStorage.setItem("ex-palavra-dia", JSON.stringify({
              dia: chaveDia, palavra: item.word || palavra,
              definicao: definicao, fonte: "Dicionário Aberto"
            }));
          } catch (e) { /* idem */ }
        });
      }
      return tentar(0);
    }

    var robo = (typeof ctx.buscarRobo === "function")
      ? Promise.resolve().then(function () { return ctx.buscarRobo(); })
      : Promise.resolve(null);
    robo.then(function (dados) {
      var p = dados && dados.palavra_dia;
      if (p && p.palavra && p.definicao) {
        mostrarPalavra(p.palavra, p.definicao, p.fonte);
        return null;
      }
      return doDicionario();
    }).catch(function () {
      return doDicionario().catch(function () {
        el("ex-agora-palavra").textContent = "—";
        el("ex-agora-palavra-detalhe").textContent =
          "Não consegui buscar a palavra de hoje. Tente de novo mais tarde.";
      });
    });
  }

  /* ================================================================
     5 · Aniversários de hoje (Wikimedia onthisday).
     GET https://api.wikimedia.org/feed/v1/wikipedia/<pt|en>/
         onthisday/<births|deaths>/<MM>/<DD>
     Prefere pt; se faltar ou vier curto, usa en rotulado.
     Mostra uma amostra espalhada pelos séculos (5 nascimentos,
     3 mortes), em ordem de ano.
     ================================================================ */
  function amostraEspalhada(itens, quantos) {
    var ordenados = itens.slice().sort(function (a, b) {
      return (a.year || 0) - (b.year || 0);
    });
    if (ordenados.length <= quantos) return ordenados;
    var escolhidos = [], usados = {};
    for (var i = 0; i < quantos; i++) {
      var idx = Math.round(i * (ordenados.length - 1) / (quantos - 1));
      if (!usados[idx]) { usados[idx] = true; escolhidos.push(ordenados[idx]); }
    }
    return escolhidos;
  }

  function itemAniversario(ev) {
    var pagina = ev.pages && ev.pages[0];
    var link = pagina && pagina.content_urls &&
               pagina.content_urls.desktop && pagina.content_urls.desktop.page;
    var texto = String(ev.text || "").trim();
    if (texto.length > 150) texto = texto.slice(0, 150).replace(/\s+\S*$/, "") + "…";
    var ano = parseInt(ev.year, 10);
    return "<li><strong>" + (isNaN(ano) ? "" : ano) + "</strong> · " +
      (link
        ? '<a href="' + esc(urlSegura(link)) +
          '" target="_blank" rel="noopener">' + esc(texto) + "</a>"
        : esc(texto)) + "</li>";
  }

  function buscarAniversarios(tipo, caminho, minimo) {
    function tentar(lang) {
      return ctx.buscarJSON(
        "https://api.wikimedia.org/feed/v1/wikipedia/" + lang +
        "/onthisday/" + tipo + "/" + caminho, 12000
      ).then(function (d) {
        var itens = d && d[tipo];
        if (!Array.isArray(itens) || itens.length < minimo) {
          throw new Error("poucos itens");
        }
        return { itens: itens, idioma: lang };
      });
    }
    return tentar("pt").catch(function () { return tentar("en"); });
  }

  function carregarAniversarios() {
    var hoje = new Date();
    var caminho = String(hoje.getMonth() + 1).padStart(2, "0") + "/" +
                  String(hoje.getDate()).padStart(2, "0");
    Promise.all([
      buscarAniversarios("births", caminho, 5),
      buscarAniversarios("deaths", caminho, 3)
    ]).then(function (res) {
      var nasc = res[0], mortes = res[1];
      el("ex-agora-aniversarios-nasc").innerHTML =
        amostraEspalhada(nasc.itens, 5).map(itemAniversario).join("");
      el("ex-agora-aniversarios-mortes").innerHTML =
        amostraEspalhada(mortes.itens, 3).map(itemAniversario).join("");
      el("ex-agora-aniversarios-fonte").textContent =
        "Fonte: Wikipédia (Wikimedia)" +
        (nasc.idioma === "en" || mortes.idioma === "en"
          ? " · parte em inglês hoje, a Wikipédia em português tinha poucos itens para esta data."
          : ".");
    }).catch(function () {
      el("ex-agora-aniversarios-nasc").innerHTML =
        '<li class="detail">Não consegui buscar os aniversários de hoje.</li>';
      el("ex-agora-aniversarios-mortes").innerHTML = "";
      el("ex-agora-aniversarios-fonte").textContent = "";
    });
  }

  /* ---------------- montagem ---------------- */
  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    if (typeof ctx.esc === "function") esc = ctx.esc;
    if (typeof ctx.urlSegura === "function") urlSegura = ctx.urlSegura;

    var bloco = document.createElement("div");
    bloco.innerHTML =
      '<h3 class="sub">Hoje e o céu</h3>' +
      '<div class="grid">' +

      /* 1 · estações */
      '<section class="card">' +
        '<div class="label">Estação do ano</div>' +
        '<div class="big" id="ex-agora-estacao" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-agora-estacao-detalhe">calculando…</div>' +
      '</section>' +

      /* 3 · ano em progresso */
      '<section class="card">' +
        '<div class="label">Ano em progresso</div>' +
        '<div class="big" id="ex-agora-ano-pct">—</div>' +
        '<div style="height:8px;border-radius:999px;margin-top:12px;' +
             'background:rgba(255,255,255,.12);overflow:hidden">' +
          '<div id="ex-agora-ano-barra" style="height:100%;width:0;' +
               'border-radius:999px;background:#e11d2e;' +
               'transition:width .6s ease"></div>' +
        '</div>' +
        '<div class="detail" id="ex-agora-ano-detalhe"></div>' +
      '</section>' +

      /* 2 · Lua detalhada */
      '<section class="card wide">' +
        '<div class="label">Lua detalhada — distância da Terra</div>' +
        '<div class="big" id="ex-agora-lua-distancia" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-agora-lua-detalhe">calculando…</div>' +
        '<div class="detail" id="ex-agora-lua-horarios"></div>' +
        '<button type="button" class="secundario" id="ex-agora-lua-localizar" hidden>' +
          'Usar minha localização</button>' +
      '</section>' +

      /* 4 · palavra do dia */
      '<section class="card">' +
        '<div class="label">Palavra do dia</div>' +
        '<div class="big" id="ex-agora-palavra" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-agora-palavra-detalhe">buscando a palavra de hoje…</div>' +
      '</section>' +

      /* 5 · aniversários de hoje */
      '<section class="card wide">' +
        '<div class="label">Aniversários de hoje</div>' +
        '<div class="detail" style="margin-top:12px">Nasceram neste dia</div>' +
        '<ul class="lista" id="ex-agora-aniversarios-nasc">' +
          '<li class="detail">buscando aniversários…</li></ul>' +
        '<div class="detail" style="margin-top:12px">Morreram neste dia</div>' +
        '<ul class="lista" id="ex-agora-aniversarios-mortes"></ul>' +
        '<div class="detail" id="ex-agora-aniversarios-fonte"></div>' +
      '</section>' +

      '</div>';
    ctx.secao.appendChild(bloco);

    /* 3 · ano: imediato + a cada minuto */
    try { desenharAno(); } catch (e) { /* card falha sozinho */ }
    setInterval(function () {
      try { desenharAno(); } catch (e) { /* idem */ }
    }, 60000);

    /* 2 · localização: só lê a salva; pedir, só no toque do botão */
    try {
      posicaoLua = (typeof ctx.getPosicao === "function")
        ? ctx.getPosicao() : null;
    } catch (e) { posicaoLua = null; }
    if (typeof ctx.aoLocalizar === "function") {
      ctx.aoLocalizar(function (lat, lon) {
        posicaoLua = { latitude: lat, longitude: lon };
        desenharNascerPorLua();
      });
    }
    var botaoLua = el("ex-agora-lua-localizar");
    if (botaoLua) {
      botaoLua.addEventListener("click", function () {
        botaoLua.disabled = true;
        botaoLua.textContent = "Pedindo localização…";
        try {
          var r = ctx.pedirLocalizacao();
          if (r && typeof r.catch === "function") {
            r.catch(function () {
              botaoLua.disabled = false;
              botaoLua.textContent = "Usar minha localização";
            });
          }
        } catch (e) {
          botaoLua.disabled = false;
          botaoLua.textContent = "Usar minha localização";
        }
      });
    }

    /* 1+2 · Astronomy Engine depois do iniciar, sem bloquear */
    Promise.resolve()
      .then(function () { return ctx.carregarBiblioteca("astronomy.browser.min.js"); })
      .then(function (ok) {
        if (!ok || !window.Astronomy) throw new Error("biblioteca não carregou");
        try { desenharEstacoes(marcosComAstronomy(window.Astronomy, new Date()), false); }
        catch (e) { desenharEstacoes(marcosAproximados(new Date()), true); }
        try { desenharLua(); } catch (e) { falharLua(); }
      })
      .catch(function () {
        try { desenharEstacoes(marcosAproximados(new Date()), true); }
        catch (e) {
          var detEst = el("ex-agora-estacao-detalhe");
          if (detEst) detEst.textContent =
            "Não consegui calcular a estação agora.";
        }
        falharLua();
      });

    /* 4 e 5 · rede, cada um por si */
    try { carregarPalavra(); } catch (e) { /* aviso já tratado dentro */ }
    try { carregarAniversarios(); } catch (e) { /* idem */ }
  }

  window.AresAbaAgora = { iniciar: iniciar };
})();
