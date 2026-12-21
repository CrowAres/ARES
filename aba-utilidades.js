/* ================================================================
   Ares — Aba Utilidades, expansão "50 ideias" (ideias 45–50):
   conversor de unidades, desconto/gorjeta/divisão, idade exata,
   validador CPF/CNPJ, tradutor rápido e contador de texto.
   O coordenador carrega este arquivo preguiçosamente e chama
   iniciar(ctx) uma vez; os cards novos são anexados em
   ctx.secao sem tocar nos existentes.

   Contrato ctx: { esc, urlSegura, brl, buscarJSON(url, ms),
   buscarRobo(), carregarBiblioteca(src), getPosicao(),
   pedirLocalizacao(), aoLocalizar(cb), secao }.
   Quase tudo é local (nada sai do aparelho); a única exceção é
   o tradutor, que envia o texto digitado ao MyMemory — o card
   avisa isso. Cada card falha sozinho, em português.

   CSP necessária no index.html (connect-src):
     https://api.mymemory.translated.net  (novo — tradutor)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaUtilidades) return;

  var iniciado = false;
  var ctx = null;
  var esc = function (s) { return String(s == null ? "" : s); };
  var brl = function (v) {
    return v == null || isNaN(v) ? "—"
      : Number(v).toLocaleString("pt-BR",
          { style: "currency", currency: "BRL" });
  };

  function el(id) { return document.getElementById(id); }
  /* aceita "12,5" e "12.5" */
  function numero(texto) {
    var v = parseFloat(String(texto == null ? "" : texto).replace(",", "."));
    return isFinite(v) ? v : NaN;
  }
  function fmtNum(v) {
    if (!isFinite(v)) return "—";
    if (v !== 0 && (Math.abs(v) < 0.000001 || Math.abs(v) >= 1e15)) {
      return v.toExponential(4).replace(".", ",");
    }
    return Number(v.toFixed(6)).toLocaleString("pt-BR",
      { maximumFractionDigits: 6 });
  }

  /* ================================================================
     45 · Conversor de unidades (local, instantâneo)
     Cada unidade guarda o fator para a unidade-base da categoria;
     temperatura é tratada à parte (não é proporcional).
     ================================================================ */
  var CATEGORIAS = {
    comprimento: { nome: "Comprimento", unidades: [
      ["mm", "Milímetro (mm)", 0.001], ["cm", "Centímetro (cm)", 0.01],
      ["m", "Metro (m)", 1], ["km", "Quilômetro (km)", 1000],
      ["pol", "Polegada (pol)", 0.0254], ["pe", "Pé (ft)", 0.3048],
      ["mi", "Milha (mi)", 1609.344]
    ]},
    peso: { nome: "Peso", unidades: [
      ["g", "Grama (g)", 0.001], ["kg", "Quilograma (kg)", 1],
      ["t", "Tonelada (t)", 1000], ["lb", "Libra (lb)", 0.45359237],
      ["oz", "Onça (oz)", 0.028349523125]
    ]},
    temperatura: { nome: "Temperatura", unidades: [
      ["c", "Celsius (°C)", null], ["f", "Fahrenheit (°F)", null],
      ["k", "Kelvin (K)", null]
    ]},
    velocidade: { nome: "Velocidade", unidades: [
      ["kmh", "Quilômetros por hora (km/h)", 1],
      ["ms", "Metros por segundo (m/s)", 3.6],
      ["mph", "Milhas por hora (mph)", 1.609344],
      ["no", "Nós (milhas náuticas/h)", 1.852]
    ]},
    dados: { nome: "Dados digitais", unidades: [
      ["bit", "Bit", 0.125], ["b", "Byte (B)", 1],
      ["kb", "Kilobyte (KB)", 1024], ["mb", "Megabyte (MB)", 1048576],
      ["gb", "Gigabyte (GB)", 1073741824],
      ["tb", "Terabyte (TB)", 1099511627776]
    ]}
  };
  var PADROES = { /* [de, para] ao trocar de categoria */
    comprimento: ["m", "km"], peso: ["kg", "lb"],
    temperatura: ["c", "f"], velocidade: ["kmh", "ms"],
    dados: ["mb", "gb"]
  };

  function converterTemperatura(v, de, para) {
    var c = de === "c" ? v : de === "f" ? (v - 32) * 5 / 9 : v - 273.15;
    return para === "c" ? c : para === "f" ? c * 9 / 5 + 32 : c + 273.15;
  }

  function opcoesUnidades(categoria, selecionada) {
    return CATEGORIAS[categoria].unidades.map(function (u) {
      return '<option value="' + u[0] + '"' +
        (u[0] === selecionada ? " selected" : "") + ">" + esc(u[1]) + "</option>";
    }).join("");
  }
  function rotuloUnidade(categoria, codigo) {
    var lista = CATEGORIAS[categoria].unidades;
    for (var i = 0; i < lista.length; i++) {
      if (lista[i][0] === codigo) return lista[i][1];
    }
    return codigo;
  }
  function fatorUnidade(categoria, codigo) {
    var lista = CATEGORIAS[categoria].unidades;
    for (var i = 0; i < lista.length; i++) {
      if (lista[i][0] === codigo) return lista[i][2];
    }
    return NaN;
  }

  function montarConversor() {
    var selCat = el("ex-util-conv-categoria");
    var selDe = el("ex-util-conv-de");
    var selPara = el("ex-util-conv-para");
    var entrada = el("ex-util-conv-valor");
    var saida = el("ex-util-conv-resultado");

    function preencherUnidades() {
      var cat = selCat.value;
      var padrao = PADROES[cat] || [];
      selDe.innerHTML = opcoesUnidades(cat, padrao[0]);
      selPara.innerHTML = opcoesUnidades(cat, padrao[1]);
    }
    function calcular() {
      var cat = selCat.value, v = numero(entrada.value);
      if (isNaN(v)) { saida.textContent = "—"; return; }
      var resultado = cat === "temperatura"
        ? converterTemperatura(v, selDe.value, selPara.value)
        : v * fatorUnidade(cat, selDe.value) / fatorUnidade(cat, selPara.value);
      saida.textContent = fmtNum(resultado) + " " +
        rotuloUnidade(cat, selPara.value).replace(/^.*\((.*)\)$/, "$1");
    }
    selCat.addEventListener("change", function () {
      preencherUnidades(); calcular();
    });
    [selDe, selPara].forEach(function (s) {
      s.addEventListener("change", calcular);
    });
    entrada.addEventListener("input", calcular);
    el("ex-util-conv-inverter").addEventListener("click", function () {
      var tmp = selDe.value; selDe.value = selPara.value; selPara.value = tmp;
      calcular();
    });
    preencherUnidades();
    calcular();
  }

  /* ================================================================
     46 · Desconto, gorjeta e divisão da conta (local)
     ================================================================ */
  function montarDescontoGorjeta() {
    function desconto() {
      var preco = numero(el("ex-util-desc-preco").value);
      var pctDesc = numero(el("ex-util-desc-pct").value);
      var saida = el("ex-util-desc-resultado");
      var detalhe = el("ex-util-desc-detalhe");
      if (isNaN(preco) || isNaN(pctDesc) || preco < 0) {
        saida.textContent = "—";
        detalhe.textContent = "Informe o preço e o desconto para ver o valor final.";
        return;
      }
      var economia = preco * pctDesc / 100;
      saida.textContent = brl(preco - economia);
      detalhe.textContent = "Você economiza " + brl(economia) +
        " (" + fmtNum(pctDesc) + "% de " + brl(preco) + ").";
    }
    function gorjeta() {
      var conta = numero(el("ex-util-gorj-conta").value);
      var pctGorj = numero(el("ex-util-gorj-pct").value);
      var pessoas = Math.floor(numero(el("ex-util-gorj-pessoas").value));
      var saida = el("ex-util-gorj-resultado");
      var detalhe = el("ex-util-gorj-detalhe");
      if (isNaN(conta) || isNaN(pctGorj) || conta < 0 || !(pessoas >= 1)) {
        saida.textContent = "—";
        detalhe.textContent = "Informe a conta, a gorjeta e quantas pessoas dividem.";
        return;
      }
      var total = conta * (1 + pctGorj / 100);
      saida.textContent = brl(total / pessoas) + " por pessoa";
      detalhe.textContent = "Total com gorjeta: " + brl(total) +
        " (gorjeta de " + brl(total - conta) + ") ÷ " + pessoas +
        (pessoas === 1 ? " pessoa." : " pessoas.");
    }
    ["ex-util-desc-preco", "ex-util-desc-pct"].forEach(function (id) {
      el(id).addEventListener("input", desconto);
    });
    ["ex-util-gorj-conta", "ex-util-gorj-pct", "ex-util-gorj-pessoas"]
      .forEach(function (id) { el(id).addEventListener("input", gorjeta); });
    desconto(); gorjeta();
  }

  /* ================================================================
     47 · Idade exata (local; a data fica só neste aparelho)
     ================================================================ */
  var CHAVE_NASCIMENTO = "ex-idade-nascimento";

  function calcularIdade() {
    var entrada = el("ex-util-idade-data");
    var saida = el("ex-util-idade-resultado");
    var detalhe = el("ex-util-idade-detalhe");
    var partes = String(entrada.value || "").split("-").map(Number);
    if (partes.length !== 3 || partes.some(isNaN)) {
      saida.textContent = "—";
      detalhe.textContent =
        "Informe a data de nascimento. Ela fica salva só neste aparelho.";
      return;
    }
    var nasc = new Date(partes[0], partes[1] - 1, partes[2]);
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    if (nasc > hoje) {
      saida.textContent = "—";
      detalhe.textContent = "Essa data ainda não chegou — confira o ano.";
      return;
    }
    try { localStorage.setItem(CHAVE_NASCIMENTO, entrada.value); }
    catch (e) { /* sem armazenamento, calcula mesmo assim */ }

    var anos = hoje.getFullYear() - nasc.getFullYear();
    var meses = hoje.getMonth() - nasc.getMonth();
    var dias = hoje.getDate() - nasc.getDate();
    if (dias < 0) {
      meses--;
      dias += new Date(hoje.getFullYear(), hoje.getMonth(), 0).getDate();
    }
    if (meses < 0) { anos--; meses += 12; }
    var totalDias = Math.round(
      (Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) -
       Date.UTC(partes[0], partes[1] - 1, partes[2])) / 864e5);

    var proximo = new Date(hoje.getFullYear(), partes[1] - 1, partes[2]);
    if (proximo < hoje) {
      proximo = new Date(hoje.getFullYear() + 1, partes[1] - 1, partes[2]);
    }
    var faltam = Math.round((proximo - hoje) / 864e5);

    saida.textContent = anos + (anos === 1 ? " ano, " : " anos, ") +
      meses + (meses === 1 ? " mês e " : " meses e ") +
      dias + (dias === 1 ? " dia" : " dias");
    detalhe.textContent =
      "Total: " + totalDias.toLocaleString("pt-BR") + " dias de vida. " +
      (faltam === 0
        ? "O aniversário é hoje — parabéns!"
        : "Próximo aniversário em " +
          proximo.toLocaleDateString("pt-BR",
            { day: "numeric", month: "short", year: "numeric" }) +
          " (daqui a " + faltam + (faltam === 1 ? " dia)." : " dias)."));
  }

  function montarIdade() {
    var entrada = el("ex-util-idade-data");
    var hoje = new Date();
    entrada.max = hoje.getFullYear() + "-" +
      String(hoje.getMonth() + 1).padStart(2, "0") + "-" +
      String(hoje.getDate()).padStart(2, "0");
    try {
      var salva = localStorage.getItem(CHAVE_NASCIMENTO);
      if (salva) entrada.value = salva;
    } catch (e) { /* idem */ }
    entrada.addEventListener("change", calcularIdade);
    entrada.addEventListener("input", calcularIdade);
    el("ex-util-idade-apagar").addEventListener("click", function () {
      try { localStorage.removeItem(CHAVE_NASCIMENTO); } catch (e) { /* idem */ }
      entrada.value = "";
      calcularIdade();
    });
    calcularIdade();
  }

  /* ================================================================
     48 · Validador CPF/CNPJ (local — nada sai do aparelho).
     Dígitos verificadores pelo módulo 11. CNPJ também aceita o
     formato alfanumérico novo (valor do caractere = ASCII − 48).
     ================================================================ */
  function digitoModulo11(valores, pesos) {
    var soma = 0;
    for (var i = 0; i < pesos.length; i++) soma += valores[i] * pesos[i];
    var resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  }
  function validarCpf(digitos) {
    if (/^(\d)\1{10}$/.test(digitos)) return false;
    var v = digitos.split("").map(Number);
    return digitoModulo11(v, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === v[9] &&
           digitoModulo11(v, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === v[10];
  }
  function validarCnpj(texto) {
    if (/^(.)\1{13}$/.test(texto)) return false;
    var v = texto.split("").map(function (c) { return c.charCodeAt(0) - 48; });
    var dv = texto.slice(12).split("").map(Number);
    return digitoModulo11(v, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === dv[0] &&
           digitoModulo11(v, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === dv[1];
  }
  function formatarCpf(d) {
    return d.slice(0, 3) + "." + d.slice(3, 6) + "." +
           d.slice(6, 9) + "-" + d.slice(9);
  }
  function formatarCnpj(t) {
    return t.slice(0, 2) + "." + t.slice(2, 5) + "." +
           t.slice(5, 8) + "/" + t.slice(8, 12) + "-" + t.slice(12);
  }

  function montarValidador() {
    var entrada = el("ex-util-doc-valor");
    var saida = el("ex-util-doc-resultado");
    var detalhe = el("ex-util-doc-detalhe");
    var aviso = "Conferido só no seu aparelho — nada é enviado para lugar nenhum.";
    function conferir() {
      var limpo = String(entrada.value || "").toUpperCase()
        .replace(/[^0-9A-Z]/g, "");
      if (!limpo) {
        saida.textContent = "—";
        detalhe.textContent = "Digite um CPF (11 dígitos) ou CNPJ (14). " + aviso;
        return;
      }
      if (/^\d{11}$/.test(limpo)) {
        var okCpf = validarCpf(limpo);
        saida.textContent = okCpf ? "CPF válido" : "CPF inválido";
        detalhe.textContent = formatarCpf(limpo) + " · " +
          (okCpf ? "dígitos verificadores conferem."
                 : "dígitos verificadores não conferem.") + " " + aviso;
      } else if (/^[0-9A-Z]{12}\d{2}$/.test(limpo)) {
        var okCnpj = validarCnpj(limpo);
        saida.textContent = okCnpj ? "CNPJ válido" : "CNPJ inválido";
        detalhe.textContent = formatarCnpj(limpo) + " · " +
          (okCnpj ? "dígitos verificadores conferem."
                  : "dígitos verificadores não conferem.") + " " + aviso;
      } else {
        saida.textContent = "—";
        detalhe.textContent = limpo.length < 11
          ? "Continue digitando: CPF tem 11 dígitos, CNPJ tem 14. " + aviso
          : "Não reconheci o formato: CPF tem 11 dígitos e CNPJ tem 14 " +
            "(os dois últimos sempre números). " + aviso;
      }
    }
    entrada.addEventListener("input", conferir);
    conferir();
  }

  /* ================================================================
     49 · Tradutor rápido PT↔EN/ES — MyMemory, sem chave.
     GET https://api.mymemory.translated.net/get?q=…&langpair=pt-BR|en
     CORS liberado (verificado). O plano anônimo tem limite diário
     por rede: quando estoura, a API responde 429 e/ou o texto
     "MYMEMORY WARNING…" no lugar da tradução — tratamos os dois.
     ================================================================ */
  function montarTradutor() {
    var texto = el("ex-util-trad-texto");
    var direcao = el("ex-util-trad-direcao");
    var botao = el("ex-util-trad-botao");
    var saida = el("ex-util-trad-resultado");

    function traduzir() {
      var q = String(texto.value || "").trim();
      if (!q) {
        saida.textContent = "Escreva um texto para traduzir.";
        return;
      }
      botao.disabled = true;
      botao.textContent = "Traduzindo…";
      saida.textContent = "buscando tradução…";
      var url = "https://api.mymemory.translated.net/get?q=" +
        encodeURIComponent(q) + "&langpair=" + encodeURIComponent(direcao.value);
      ctx.buscarJSON(url, 15000).then(function (d) {
        var traduzido = d && d.responseData && d.responseData.translatedText;
        var status = d && Number(d.responseStatus);
        if (!traduzido || status !== 200 || d.quotaFinished ||
            /^MYMEMORY WARNING/i.test(traduzido)) {
          throw new Error("limite");
        }
        saida.textContent = traduzido;
      }).catch(function () {
        saida.textContent =
          "Não consegui traduzir agora — o limite gratuito de hoje pode " +
          "ter acabado, ou o serviço está fora do ar. Tente mais tarde.";
      }).then(function () {
        botao.disabled = false;
        botao.textContent = "Traduzir";
      });
    }
    botao.addEventListener("click", traduzir);
  }

  /* ================================================================
     50 · Contador de texto (local)
     ================================================================ */
  function montarContador() {
    var texto = el("ex-util-texto-valor");
    var saida = el("ex-util-texto-resultado");
    var detalhe = el("ex-util-texto-detalhe");
    function contar() {
      var t = String(texto.value || "");
      var palavras = (t.match(/\S+/g) || []).length;
      var frases = (t.match(/[^.!?…]+[.!?…]+/g) || []).length;
      if (palavras > 0 && frases === 0) frases = 1;
      var paragrafos = t.split(/\n\s*\n/).filter(function (p) {
        return p.trim();
      }).length;
      var minutos = palavras / 200; /* ritmo médio de leitura */
      var leitura = palavras === 0 ? "—"
        : minutos < 1 ? "menos de 1 minuto"
        : Math.round(minutos) + (Math.round(minutos) === 1 ? " minuto" : " minutos");
      saida.textContent = palavras.toLocaleString("pt-BR") +
        (palavras === 1 ? " palavra" : " palavras");
      detalhe.textContent =
        t.length.toLocaleString("pt-BR") + " caracteres (" +
        t.replace(/\s/g, "").length.toLocaleString("pt-BR") + " sem espaços) · " +
        frases + (frases === 1 ? " frase" : " frases") + " · " +
        paragrafos + (paragrafos === 1 ? " parágrafo" : " parágrafos") +
        " · tempo de leitura estimado: " + leitura + ".";
    }
    texto.addEventListener("input", contar);
    contar();
  }

  /* ---------------- montagem ---------------- */
  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    if (typeof ctx.esc === "function") esc = ctx.esc;
    if (typeof ctx.brl === "function") brl = ctx.brl;

    var opcoesCategoria = Object.keys(CATEGORIAS).map(function (chave) {
      return '<option value="' + chave + '">' +
        esc(CATEGORIAS[chave].nome) + "</option>";
    }).join("");

    var bloco = document.createElement("div");
    bloco.innerHTML =
      /* textareas não têm estilo no index: estilo escopado, sem brilho */
      "<style>" +
        ".ex-util-textarea{background:rgba(0,0,0,.45);color:inherit;" +
        "border:1px solid rgba(255,255,255,.22);border-radius:12px;" +
        "padding:11px 12px;font-size:16px;width:100%;font-family:inherit;" +
        "line-height:1.5;resize:vertical;margin-top:14px}" +
        ".ex-util-textarea:focus{outline:none;border-color:#e11d2e}" +
      "</style>" +

      '<h3 class="sub">Conversões e contas</h3>' +
      '<div class="grid">' +

      /* 45 · conversor de unidades */
      '<section class="card wide">' +
        '<div class="label">Conversor de unidades</div>' +
        '<div class="campos">' +
          '<label>Categoria<select id="ex-util-conv-categoria">' +
            opcoesCategoria + "</select></label>" +
          '<label>Valor<input id="ex-util-conv-valor" type="number" ' +
            'inputmode="decimal" value="1"></label>' +
        "</div>" +
        '<div class="conv">' +
          '<select id="ex-util-conv-de" aria-label="Converter de"></select>' +
          '<button type="button" class="secundario" id="ex-util-conv-inverter" ' +
            'style="margin:0" aria-label="Inverter unidades">⇄</button>' +
          '<select id="ex-util-conv-para" aria-label="Converter para"></select>' +
        "</div>" +
        '<div class="big" id="ex-util-conv-resultado" style="font-size:26px">—</div>' +
        '<div class="detail">Conversão instantânea, calculada no seu aparelho. ' +
          "Em dados digitais, 1 KB = 1024 bytes.</div>" +
      "</section>" +

      /* 46 · desconto */
      '<section class="card">' +
        '<div class="label">Calculadora de desconto</div>' +
        '<div class="campos">' +
          '<label>Preço (R$)<input id="ex-util-desc-preco" type="number" ' +
            'inputmode="decimal" min="0" value="100"></label>' +
          '<label>Desconto (%)<input id="ex-util-desc-pct" type="number" ' +
            'inputmode="decimal" min="0" max="100" value="10"></label>' +
        "</div>" +
        '<div class="big" id="ex-util-desc-resultado" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-util-desc-detalhe"></div>' +
      "</section>" +

      /* 46 · gorjeta e divisão */
      '<section class="card">' +
        '<div class="label">Gorjeta e divisão da conta</div>' +
        '<div class="campos">' +
          '<label>Conta (R$)<input id="ex-util-gorj-conta" type="number" ' +
            'inputmode="decimal" min="0" value="100"></label>' +
          '<label>Gorjeta (%)<input id="ex-util-gorj-pct" type="number" ' +
            'inputmode="decimal" min="0" value="10"></label>' +
          '<label>Pessoas<input id="ex-util-gorj-pessoas" type="number" ' +
            'inputmode="numeric" min="1" value="2"></label>' +
        "</div>" +
        '<div class="big" id="ex-util-gorj-resultado" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-util-gorj-detalhe"></div>' +
      "</section>" +

      /* 47 · idade exata */
      '<section class="card">' +
        '<div class="label">Idade exata</div>' +
        '<div class="campos">' +
          '<label>Data de nascimento<input id="ex-util-idade-data" type="date"></label>' +
        "</div>" +
        '<div class="big" id="ex-util-idade-resultado" style="font-size:22px">—</div>' +
        '<div class="detail" id="ex-util-idade-detalhe"></div>' +
        '<button type="button" class="secundario" id="ex-util-idade-apagar" ' +
          'style="margin-left:0">Apagar data salva</button>' +
      "</section>" +

      /* 48 · CPF/CNPJ */
      '<section class="card">' +
        '<div class="label">Validador de CPF e CNPJ</div>' +
        '<div class="campos">' +
          '<label>Número<input id="ex-util-doc-valor" type="text" ' +
            'inputmode="text" autocomplete="off" ' +
            'placeholder="Ex.: 529.982.247-25"></label>' +
        "</div>" +
        '<div class="big" id="ex-util-doc-resultado" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-util-doc-detalhe"></div>' +
      "</section>" +

      "</div>" +

      '<h3 class="sub">Texto e idioma</h3>' +
      '<div class="grid">' +

      /* 49 · tradutor */
      '<section class="card wide">' +
        '<div class="label">Tradutor rápido</div>' +
        '<div class="campos">' +
          '<label>Direção<select id="ex-util-trad-direcao">' +
            '<option value="pt-BR|en">Português → Inglês</option>' +
            '<option value="en|pt-BR">Inglês → Português</option>' +
            '<option value="pt-BR|es">Português → Espanhol</option>' +
            '<option value="es|pt-BR">Espanhol → Português</option>' +
          "</select></label>" +
        "</div>" +
        '<textarea class="ex-util-textarea" id="ex-util-trad-texto" rows="3" ' +
          'maxlength="500" placeholder="Escreva o texto para traduzir…"></textarea>' +
        '<button type="button" id="ex-util-trad-botao">Traduzir</button>' +
        '<div class="detail" id="ex-util-trad-resultado" ' +
          'style="font-size:17px;color:#ffffff"></div>' +
        '<div class="detail">Tradução do MyMemory (grátis, com limite diário). ' +
          "O texto digitado é enviado ao MyMemory para traduzir.</div>" +
      "</section>" +

      /* 50 · contador de texto */
      '<section class="card wide">' +
        '<div class="label">Contador de texto</div>' +
        '<textarea class="ex-util-textarea" id="ex-util-texto-valor" rows="4" ' +
          'placeholder="Cole ou escreva um texto para contar…"></textarea>' +
        '<div class="big" id="ex-util-texto-resultado" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-util-texto-detalhe"></div>' +
      "</section>" +

      "</div>";
    ctx.secao.appendChild(bloco);

    /* cada ferramenta monta sozinha; uma falha não derruba as outras */
    [montarConversor, montarDescontoGorjeta, montarIdade,
     montarValidador, montarTradutor, montarContador]
      .forEach(function (montar) {
        try { montar(); } catch (e) { /* card falha sozinho */ }
      });
  }

  window.AresAbaUtilidades = { iniciar: iniciar };
})();
