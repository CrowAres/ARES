/* ================================================================
   Ares — Lote 2, aba Dinheiro: reajuste de aluguel (BCB SGS),
   validadores anti-golpe locais (Pix copia-e-cola, boleto, Renavam)
   e consulta de corretora na CVM (BrasilAPI).
   Prévias: compacto com o essencial; .completo oculto expande via
   window.AresPrevia.registrar se existir, senão botão local.
   A lista da CVM (~190 KB) só baixa na 1ª expansão/busca.
   CSP connect-src: https://api.bcb.gov.br https://brasilapi.com.br
   (ambos já liberados no index atual)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote2Dinheiro) return;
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

  /* ---------- reajuste de aluguel (IPCA/IGP-M/INPC, BCB SGS) ---------- */
  function cardAluguel(g) {
    var r = card(g, "Reajuste de aluguel", true);
    var indices = [
      { nome: "IPCA", serie: 433, uso: "o mais comum em contratos novos" },
      { nome: "IGP-M", serie: 189, uso: "comum em contratos antigos" },
      { nome: "INPC", serie: 188, uso: "usado em alguns contratos e benefícios" }
    ];
    var acumulados = null, valorAtual = 1500;
    var inp = busca(r, "Valor atual do aluguel (R$) — ex.: 1500", "Calcular",
      function (v) {
        valorAtual = parseFloat(String(v).replace(/\./g, "").replace(",", "."));
        if (!isFinite(valorAtual) || valorAtual <= 0) {
          r.detail.textContent = "Digite um valor válido, ex.: 1500 ou 1.500,00.";
          return;
        }
        desenhar(); r.mostrar();
      }, "text");
    inp.inputMode = "decimal";
    function desenhar() {
      if (!acumulados) return;
      var itens = indices.map(function (ix) {
        var a = acumulados[ix.nome];
        if (a == null) return "<strong>" + esc(ix.nome) + "</strong>: sem leitura agora";
        var novo = valorAtual * (1 + a / 100);
        return "<strong>" + esc(ix.nome) + "</strong> (" + esc(ix.uso) + "): " +
          (a >= 0 ? "+" : "") + num(a, 2) + "% em 12 meses · " +
          esc(ctx.brl(valorAtual)) + " → <strong>" + esc(ctx.brl(novo)) + "</strong>" +
          " (+" + esc(ctx.brl(novo - valorAtual)) + "/mês)";
      });
      r.completo.innerHTML = lista(itens) +
        '<div class="detail">Acumulado dos últimos 12 meses publicados pelo Banco Central. ' +
        "Vale o índice que está no seu contrato — confira antes de aceitar o reajuste. " +
        link("https://www.bcb.gov.br/estatisticas", "Fonte: Banco Central") + "</div>";
    }
    Promise.all(indices.map(function (ix) {
      return ctx.buscarJSON("https://api.bcb.gov.br/dados/serie/bcdata.sgs." +
        ix.serie + "/dados/ultimos/13?formato=json", 12000)
        .then(function (d) {
          var ultimos12 = d.slice(-12);
          var acum = ultimos12.reduce(function (acc, m) {
            return acc * (1 + parseFloat(m.valor) / 100);
          }, 1);
          return { nome: ix.nome, acum: (acum - 1) * 100,
            ate: d[d.length - 1] && d[d.length - 1].data };
        }).catch(function () { return { nome: ix.nome, acum: null }; });
    })).then(function (res) {
      acumulados = {};
      var ate = "";
      res.forEach(function (x) { acumulados[x.nome] = x.acum; if (x.ate) ate = x.ate; });
      if (acumulados.IPCA == null && acumulados["IGP-M"] == null) {
        falha(r, "Não consegui ler os índices do Banco Central agora.",
          "https://www.bcb.gov.br", "Banco Central");
        return;
      }
      r.big.textContent = "IPCA 12 meses: " +
        (acumulados.IPCA == null ? "—" : num(acumulados.IPCA, 2) + "%") +
        " · IGP-M: " + (acumulados["IGP-M"] == null ? "—" : num(acumulados["IGP-M"], 2) + "%");
      r.detail.textContent = "Digite o aluguel atual e veja o valor reajustado" +
        (ate ? " (índices até " + ate + ")" : "") + " · Banco Central";
      desenhar();
    });
    return r;
  }

  /* ---------- Pix copia-e-cola: lê recebedor/valor/CRC, tudo local ---------- */
  function crc16(str) {
    var crc = 0xFFFF;
    for (var i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++)
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      crc &= 0xFFFF;
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }
  function lerTLV(str) {
    var campos = {}, i = 0;
    while (i + 4 <= str.length) {
      var id = str.slice(i, i + 2);
      var tam = parseInt(str.slice(i + 2, i + 4), 10);
      if (!isFinite(tam) || i + 4 + tam > str.length) return null;
      campos[id] = str.slice(i + 4, i + 4 + tam);
      i += 4 + tam;
    }
    return i === str.length ? campos : null;
  }
  function mascararChave(chave) {
    if (!chave) return "—";
    if (chave.length <= 6) return chave.slice(0, 2) + "…";
    return chave.slice(0, 3) + "…" + chave.slice(-3);
  }
  function cardPix(g) {
    var r = card(g, "Conferir Pix copia-e-cola", true);
    r.big.textContent = "Cole o código antes de pagar";
    r.detail.textContent = "Lê recebedor, valor e o código de verificação (CRC) " +
      "sem enviar nada para fora do aparelho.";
    busca(r, "Cole aqui o código Pix copia-e-cola", "Conferir", function (codigo) {
      codigo = codigo.replace(/[\r\n\t]+/g, "").trim();
      var campos = lerTLV(codigo);
      if (!campos) { /* colado com espaços entre blocos: tenta sem nenhum */
        codigo = codigo.replace(/\s+/g, "");
        campos = lerTLV(codigo);
      }
      r.mostrar();
      if (!campos || !campos["26"]) {
        r.completo.innerHTML = '<div class="detail"><strong>Não parece um código Pix válido.</strong> ' +
          "Confira se copiou o código inteiro. Se veio de um desconhecido, não pague.</div>";
        return;
      }
      var conta = lerTLV(campos["26"]) || {};
      var crcInformado = (campos["63"] || "").toUpperCase();
      var crcCalculado = crc16(codigo.slice(0, -4));
      var crcOk = crcInformado === crcCalculado;
      var valor = campos["54"] ? parseFloat(campos["54"]) : null;
      var txid = campos["62"] ? (lerTLV(campos["62"]) || {})["05"] : null;
      var itens = [
        "Recebedor: <strong>" + esc(campos["59"] || "não informado") + "</strong>" +
          (campos["60"] ? " · " + esc(campos["60"]) : ""),
        "Valor: <strong>" + (valor != null && isFinite(valor)
          ? esc(ctx.brl(valor)) : "você digita na hora de pagar") + "</strong>",
        "Chave (mascarada): <strong>" + esc(mascararChave(conta["01"])) + "</strong>",
        txid && txid !== "***" ? "Identificador: <strong>" + esc(txid) + "</strong>" : "",
        "Código de verificação (CRC): <strong>" +
          (crcOk ? "confere" : "NÃO confere — código adulterado ou incompleto") + "</strong>"
      ].filter(Boolean);
      r.completo.innerHTML = lista(itens) +
        '<div class="detail">' + (crcOk
          ? "O código está íntegro, mas isso não prova que o recebedor é quem você espera: " +
            "compare nome e valor com o combinado antes de confirmar no banco."
          : "<strong>Não pague com este código.</strong> Peça um novo pelo canal oficial.") +
        "</div>";
      r.big.textContent = crcOk
        ? (campos["59"] || "Recebedor") + (valor ? " · " + ctx.brl(valor) : "")
        : "Código com problema — não pague";
    });
    return r;
  }

  /* ---------- boleto: linha digitável, dígitos verificadores ---------- */
  function dvMod10(digitos) {
    var soma = 0, peso = 2;
    for (var i = digitos.length - 1; i >= 0; i--) {
      var p = parseInt(digitos[i], 10) * peso;
      soma += p > 9 ? Math.floor(p / 10) + (p % 10) : p;
      peso = peso === 2 ? 1 : 2;
    }
    return (10 - (soma % 10)) % 10;
  }
  function dvMod11Boleto(digitos) {
    var soma = 0, peso = 2;
    for (var i = digitos.length - 1; i >= 0; i--) {
      soma += parseInt(digitos[i], 10) * peso;
      peso = peso === 9 ? 2 : peso + 1;
    }
    var dv = 11 - (soma % 11);
    return (dv === 0 || dv === 10 || dv === 11) ? 1 : dv;
  }
  function analisarBoleto(d) {
    if (d.length === 47) { /* cobrança */
      var c1 = d.slice(0, 9), c2 = d.slice(10, 20), c3 = d.slice(21, 31);
      var dvGeral = parseInt(d[32], 10);
      var fator = parseInt(d.slice(33, 37), 10);
      var valor = parseInt(d.slice(37), 10) / 100;
      var barras = d.slice(0, 4) + d[32] + d.slice(33) +
        d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
      var okCampos = dvMod10(c1) === parseInt(d[9], 10) &&
        dvMod10(c2) === parseInt(d[20], 10) &&
        dvMod10(c3) === parseInt(d[31], 10);
      var okGeral = dvMod11Boleto(barras.slice(0, 4) + barras.slice(5)) === dvGeral;
      var venc = null;
      if (fator > 0) {
        var base = new Date(1997, 9, 7).getTime();
        var candidato = new Date(base + fator * 864e5);
        /* ciclo novo do fator a partir de 22/02/2025 (fator 1000) */
        var candidato2 = new Date(new Date(2025, 1, 22).getTime() + (fator - 1000) * 864e5);
        var hoje = Date.now();
        venc = Math.abs(candidato2 - hoje) < Math.abs(candidato - hoje)
          ? candidato2 : candidato;
      }
      return { tipo: "Boleto de cobrança", ok: okCampos && okGeral,
        banco: d.slice(0, 3), valor: valor, vencimento: venc };
    }
    if (d.length === 48 && d[0] === "8") { /* arrecadação */
      var usaMod10 = d[2] === "6" || d[2] === "7";
      var ok = true;
      for (var i = 0; i < 4; i++) {
        var bloco = d.slice(i * 12, i * 12 + 11);
        var dv = parseInt(d[i * 12 + 11], 10);
        var calc = usaMod10 ? dvMod10(bloco)
          : (function () {
              var soma = 0, peso = 2;
              for (var j = bloco.length - 1; j >= 0; j--) {
                soma += parseInt(bloco[j], 10) * peso;
                peso = peso === 9 ? 2 : peso + 1;
              }
              var resto = soma % 11;
              return resto <= 1 ? 0 : 11 - resto;
            })();
        if (calc !== dv) ok = false;
      }
      var valorArr = (d[2] === "6" || d[2] === "8")
        ? parseInt(d.slice(4, 15), 10) / 100 : null;
      return { tipo: "Conta de arrecadação (água, luz, tributo…)",
        ok: ok, valor: valorArr, vencimento: null };
    }
    return null;
  }
  function cardBoleto(g) {
    var r = card(g, "Conferir boleto", false);
    r.big.textContent = "Confira antes de pagar";
    r.detail.textContent = "Valida os dígitos verificadores e mostra valor e vencimento, " +
      "tudo no aparelho.";
    busca(r, "Linha digitável (47 ou 48 números)", "Conferir", function (v) {
      var d = v.replace(/\D/g, "");
      r.mostrar();
      var a = analisarBoleto(d);
      if (!a) {
        r.big.textContent = "Não reconheci esse código";
        r.completo.innerHTML = '<div class="detail">Esperava 47 números (boleto de cobrança) ' +
          "ou 48 começando com 8 (conta de arrecadação); vieram " + d.length + ".</div>";
        return;
      }
      r.big.textContent = a.ok ? "Dígitos conferem" : "Dígitos NÃO conferem";
      var itens = [
        "Tipo: <strong>" + esc(a.tipo) + "</strong>" +
          (a.banco ? " · banco emissor (código): <strong>" + esc(a.banco) + "</strong>" : ""),
        "Valor: <strong>" + (a.valor != null && a.valor > 0
          ? esc(ctx.brl(a.valor)) : "não embutido / a preencher") + "</strong>",
        a.vencimento ? "Vencimento pelo fator: <strong>" +
          esc(a.vencimento.toLocaleDateString("pt-BR")) + "</strong>" : ""
      ].filter(Boolean);
      r.completo.innerHTML = lista(itens) +
        '<div class="detail">' + (a.ok
          ? "Código íntegro não garante beneficiário certo: no app do banco, confira quem " +
            "recebe antes de confirmar — golpe comum troca o beneficiário mantendo o valor."
          : "<strong>Não pague:</strong> algum dígito foi alterado ou copiado errado. " +
            "Pegue a 2ª via no site oficial de quem cobra.") + "</div>";
    });
    return r;
  }

  /* ---------- Renavam: dígito verificador ---------- */
  function cardRenavam(g) {
    var r = card(g, "Conferir Renavam", false);
    r.big.textContent = "Confira o número do veículo";
    r.detail.textContent = "Valida o dígito verificador do Renavam (11 números), no aparelho.";
    busca(r, "Renavam — ex.: 12345678901", "Conferir", function (v) {
      var d = v.replace(/\D/g, "").padStart(11, "0");
      r.mostrar();
      if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) {
        r.big.textContent = "Renavam inválido";
        r.completo.innerHTML = '<div class="detail">O Renavam tem 11 números ' +
          "(os antigos, com 9, ganham zeros à esquerda). Confira no documento do veículo.</div>";
        return;
      }
      var pesos = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2], soma = 0;
      for (var i = 0; i < 10; i++) soma += parseInt(d[i], 10) * pesos[i];
      var dv = 11 - (soma % 11);
      if (dv >= 10) dv = 0;
      var ok = dv === parseInt(d[10], 10);
      r.big.textContent = ok ? "Renavam válido" : "Renavam inválido";
      r.completo.innerHTML = '<div class="detail">' + (ok
        ? "O dígito verificador confere. Para débitos e situação do veículo, use o " +
          "Detran do seu estado ou a Carteira Digital de Trânsito."
        : "O último dígito deveria ser " + dv + ". Se copiou do documento, " +
          "desconfie de documento falso ou erro de digitação.") + "</div>";
    });
    return r;
  }

  /* ---------- corretora registrada na CVM (BrasilAPI) ---------- */
  function cardCorretora(g) {
    var r = card(g, "Corretora registrada na CVM?", true);
    r.big.textContent = "Confira antes de investir";
    r.detail.textContent = "Busque pelo nome e veja se a corretora/distribuidora " +
      "está ativa no cadastro da CVM.";
    var listaCVM = null, carregando = null;
    function carregarLista() {
      if (listaCVM) return Promise.resolve(listaCVM);
      if (!carregando) {
        carregando = ctx.buscarJSON(
          "https://brasilapi.com.br/api/cvm/corretoras/v1", 25000)
          .then(function (d) { listaCVM = d; return d; });
      }
      return carregando;
    }
    busca(r, "Nome da corretora — ex.: XP, Rico, NuInvest", "Buscar", function (nome) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no cadastro da CVM…</div>';
      carregarLista().then(function (todas) {
        var termo = semAcento(nome);
        var achadas = todas.filter(function (c) {
          return semAcento(c.nome_comercial).indexOf(termo) >= 0 ||
            semAcento(c.nome_social).indexOf(termo) >= 0;
        }).slice(0, 8);
        if (!achadas.length) {
          r.big.textContent = "Não achei “" + nome + "”";
          r.completo.innerHTML = '<div class="detail"><strong>Sinal de alerta:</strong> ' +
            "não encontrei esse nome no cadastro de corretoras/distribuidoras da CVM. " +
            "Pode ser nome fantasia diferente — confira o CNPJ no site oficial da empresa e " +
            link("https://www.gov.br/cvm/pt-br/assuntos/regulados/consultas",
              "consulte a CVM") + " antes de enviar dinheiro.</div>";
          return;
        }
        r.big.textContent = achadas.length + (achadas.length === 1
          ? " registro encontrado" : " registros encontrados");
        r.completo.innerHTML = lista(achadas.map(function (c) {
          var ativa = semAcento(c.status).indexOf("ativ") >= 0;
          return "<strong>" + esc(c.nome_comercial || c.nome_social) + "</strong> · " +
            (ativa ? "situação: <strong>ativa</strong>"
                   : "situação: <strong>" + esc(c.status || "—") + "</strong>") +
            '<br><span class="fonte">' + esc(c.nome_social || "") +
            (c.municipio ? " · " + esc(c.municipio) + "/" + esc(c.uf || "") : "") +
            "</span>";
        })) + '<div class="detail">Cadastro da CVM via BrasilAPI. ' +
          "Estar ativa não é garantia de retorno — promessa de lucro certo continua sendo golpe.</div>";
      }).catch(function () {
        r.completo.innerHTML = '<div class="detail">Não consegui ler o cadastro da CVM agora. ' +
          link("https://www.gov.br/cvm/pt-br/assuntos/regulados/consultas",
            "Consultar direto na CVM") + "</div>";
      });
    });
    return r;
  }

  function montar() {
    var g1 = sub("Aluguel e índices");
    cardAluguel(g1);
    var g2 = sub("Anti-golpe: confira antes de pagar");
    cardPix(g2);
    cardBoleto(g2);
    cardRenavam(g2);
    var g3 = sub("Investimento com segurança");
    cardCorretora(g3);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "Reajuste de aluguel", aba: "dinheiro",
          sinonimos: ["aluguel", "ipca", "igp-m", "inpc", "reajuste"] },
        { titulo: "Conferir Pix copia-e-cola", aba: "dinheiro",
          sinonimos: ["pix", "golpe", "recebedor", "crc", "copia e cola"] },
        { titulo: "Conferir boleto", aba: "dinheiro",
          sinonimos: ["boleto", "linha digitável", "golpe", "vencimento"] },
        { titulo: "Conferir Renavam", aba: "dinheiro",
          sinonimos: ["renavam", "veículo", "carro", "documento"] },
        { titulo: "Corretora registrada na CVM?", aba: "dinheiro",
          sinonimos: ["corretora", "cvm", "investimento", "golpe", "pirâmide"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Dinheiro = { iniciar: iniciar };
})();
