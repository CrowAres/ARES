/*
   Ares — LOTE 3 (locais/ferramentas) · Dinheiro
   Calculadoras 100% locais/offline: SAC x Price com amortização
   extra, juros compostos com aportes, salário líquido estimado
   (tabelas 2026 embutidas), custo por km/viagem, simulador de
   Imposto de Renda anual e calendário/teto do INSS 2026.
   Nada sai do aparelho; só a preferência do calendário INSS
   (final do benefício/faixa) fica no localStorage.

   Contrato: window.AresExtraLote3Dinheiro = { iniciar(ctx) },
   chamado 1x ao abrir a aba. Anexa <h2 class="sub"> + div.grid
   em ctx.secao. Sem rede: nenhum domínio CSP novo.

   PRÉVIAS (ordem do dono): cada card nasce compacto (título +
   resumo + botão Abrir); o pesado vive em div.completo escondido
   e só inicializa na primeira expansão; recolher pausa o que
   houver (aqui não há timers). Se window.AresPrevia.registrar
   existir, registramos {aoExpandir, aoRecolher} idempotentes;
   o botão próprio continua sendo quem alterna (integração pode
   assumir o clique e só chamar os ganchos).

   Tabelas 2026 (fontes conferidas em dez/2026):
   - INSS empregado: Portaria Interministerial MPS/MF nº 13/2026
     (faixas 1.621,00 / 2.902,84 / 4.354,27 / teto 8.475,55).
   - IRRF mensal: Lei nº 15.191/2025 (isento até 2.428,80;
     desconto simplificado 607,20; dependente 189,59) + redutor
     da Lei nº 15.270/2025 (zera até 5.000, some em 7.350).
   - IR anual (ano-calendário 2026): tabela anual da Receita +
     redutor anual (zera até 60.000, some em 88.200).
   Tudo é ESTIMATIVA: não substitui holerite nem a Receita.
*/
(function () {
  "use strict";
  if (window.AresExtraLote3Dinheiro) return;
  var iniciado = false;

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;
    var esc = ctx.esc || function (s) { return String(s == null ? "" : s); };
    var brl = ctx.brl || function (v) {
      return v == null || !isFinite(v) ? "—" : Number(v).toLocaleString("pt-BR",
        { style: "currency", currency: "BRL" });
    };

    /* ---------- base das prévias ---------- */
    if (!document.getElementById("l3d-estilo")) {
      var st = document.createElement("style");
      st.id = "l3d-estilo";
      st.textContent =
        ".l3d .completo{margin-top:12px}.l3d .completo[hidden]{display:none}" +
        ".l3d .l3d-abrir{margin-top:12px}" +
        ".l3d .res{margin-top:12px;display:grid;gap:6px}" +
        ".l3d .res .linha{display:flex;justify-content:space-between;gap:12px;" +
        "border-bottom:1px solid rgba(255,255,255,.08);padding:5px 0;font-size:14px}" +
        ".l3d .res .linha b{color:#fff;font-variant-numeric:tabular-nums;text-align:right}" +
        ".l3d .res .linha span{color:#cfcfcf}" +
        ".l3d .destaque{font-size:26px;font-weight:800;color:#fff;margin-top:10px;" +
        "font-variant-numeric:tabular-nums;overflow-wrap:anywhere}" +
        ".l3d .aviso{color:#9a9a9a;font-size:12.5px;line-height:1.5;margin-top:10px}" +
        ".l3d svg{width:100%;height:140px;display:block;margin-top:12px}" +
        ".l3d .legenda{font-size:12px;color:#9a9a9a;margin-top:4px}";
      document.head.appendChild(st);
    }

    var titulo = document.createElement("h2");
    titulo.className = "sub";
    titulo.textContent = "Calculadoras do bolso";
    ctx.secao.appendChild(titulo);
    var grade = document.createElement("div");
    grade.className = "grid";
    ctx.secao.appendChild(grade);

    function previa(rotulo, resumo, largo, aoExpandir, aoRecolher) {
      var card = document.createElement("section");
      card.className = "card l3d" + (largo ? " wide" : "");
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
      botao.className = "l3d-abrir";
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

    /* ---------- utilidades ---------- */
    function num(v) { /* aceita "1.234,56", "1234.56", "R$ 10" */
      if (v == null) return NaN;
      var s = String(v).replace(/[R$\s%]/g, "");
      if (s.indexOf(",") >= 0) s = s.replace(/\./g, "").replace(",", ".");
      var n = parseFloat(s);
      return isFinite(n) ? n : NaN;
    }
    function campo(id, rotulo, valor, extra) {
      return "<label>" + esc(rotulo) + '<input id="' + id + '" type="text" ' +
        'inputmode="decimal" autocomplete="off" value="' + esc(valor) + '"' +
        (extra || "") + "></label>";
    }
    function linhas(pares) {
      return '<div class="res">' + pares.map(function (p) {
        return '<div class="linha"><span>' + esc(p[0]) + "</span><b>" +
          esc(p[1]) + "</b></div>";
      }).join("") + "</div>";
    }
    function pct(v, casas) {
      return isFinite(v) ? v.toFixed(casas == null ? 2 : casas).replace(".", ",") + "%" : "—";
    }
    /* recalcula ao digitar em qualquer campo do corpo */
    function aoDigitar(corpo, fn) {
      corpo.addEventListener("input", fn);
      corpo.addEventListener("change", fn);
      fn();
    }
    function val(corpo, id) { var e = corpo.querySelector("#" + id); return e ? num(e.value) : NaN; }

    /* 1 · SAC x Price + amortização extra mensal
       Extra reduz o prazo (parcela/amortização base mantidas).
       Sem seguros, taxas administrativas nem TR — estimativa. */
    previa("Financiamento · SAC x Price",
      "Compare os dois sistemas e veja quanto uma amortização extra por mês economiza de juros e de prazo.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          campo("l3d-fin-valor", "Valor financiado (R$)", "300000") +
          campo("l3d-fin-taxa", "Taxa de juros (% ao ano)", "10,5") +
          campo("l3d-fin-meses", "Prazo (meses)", "360") +
          campo("l3d-fin-extra", "Amortização extra/mês (R$)", "500") +
          '</div><div class="l3d-saida"></div>' +
          '<div class="aviso">Estimativa só com juros sobre o saldo: sem seguro, ' +
          "taxas do banco nem correção (TR). A amortização extra aqui encurta o " +
          "prazo mantendo a parcela-base; no banco você pode escolher reduzir a " +
          "parcela em vez do prazo.</div>";
        var saida = corpo.querySelector(".l3d-saida");
        function simular(valor, taxaMes, meses, extra, sistema) {
          var saldo = valor, jurosTot = 0, pago = 0, primeiraP = 0, ultimaP = 0, m = 0;
          var amortFixa = valor / meses;
          var parcelaFixa = taxaMes > 0
            ? valor * taxaMes / (1 - Math.pow(1 + taxaMes, -meses)) : valor / meses;
          while (saldo > 0.005 && m < meses + 1200) {
            m++;
            var juros = saldo * taxaMes;
            var amort = sistema === "sac" ? amortFixa : parcelaFixa - juros;
            amort = Math.min(amort + extra, saldo);
            var parcela = juros + amort;
            if (m === 1) primeiraP = parcela;
            ultimaP = parcela;
            jurosTot += juros; pago += parcela; saldo -= amort;
          }
          return { meses: m, juros: jurosTot, pago: pago, primeira: primeiraP, ultima: ultimaP };
        }
        aoDigitar(corpo, function () {
          var valor = val(corpo, "l3d-fin-valor"), taxaAno = val(corpo, "l3d-fin-taxa");
          var meses = Math.round(val(corpo, "l3d-fin-meses")), extra = val(corpo, "l3d-fin-extra");
          if (!(valor > 0) || !(taxaAno >= 0) || !(meses >= 1 && meses <= 600) || !(extra >= 0)) {
            saida.innerHTML = '<div class="detail">Preencha valor, taxa e prazo (1 a 600 meses).</div>';
            return;
          }
          var tm = Math.pow(1 + taxaAno / 100, 1 / 12) - 1;
          var sac = simular(valor, tm, meses, extra, "sac");
          var price = simular(valor, tm, meses, extra, "price");
          var sacSem = simular(valor, tm, meses, 0, "sac");
          var priceSem = simular(valor, tm, meses, 0, "price");
          function bloco(nome, r, sem) {
            return linhas([
              [nome + " · primeira parcela", brl(r.primeira)],
              [nome + " · última parcela", brl(r.ultima)],
              [nome + " · prazo real", r.meses + " meses" +
                (extra > 0 ? " (quita " + (sem.meses - r.meses) + " meses antes)" : "")],
              [nome + " · juros totais", brl(r.juros) +
                (extra > 0 ? " · economia de " + brl(sem.juros - r.juros) : "")],
              [nome + " · total pago", brl(r.pago)]
            ]);
          }
          var melhor = sac.juros <= price.juros ? "SAC" : "Price";
          saida.innerHTML = bloco("SAC", sac, sacSem) + bloco("Price", price, priceSem) +
            '<div class="detail">Nas condições digitadas, o <b>' + melhor +
            "</b> paga menos juros no total (" +
            esc(brl(Math.abs(sac.juros - price.juros))) + " de diferença). " +
            "O SAC começa com parcela maior e cai; a Price mantém a parcela.</div>";
        });
      });

    /* 2 · Juros compostos com aportes + gráfico simples (SVG) */
    previa("Juros compostos com aportes",
      "Quanto vira guardar um valor todo mês, com gráfico do total contra o que saiu do bolso.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          campo("l3d-jc-inicial", "Valor inicial (R$)", "1000") +
          campo("l3d-jc-aporte", "Aporte mensal (R$)", "500") +
          campo("l3d-jc-taxa", "Rentabilidade (% ao ano)", "10") +
          campo("l3d-jc-anos", "Período (anos)", "10") +
          '</div><div class="l3d-saida"></div>' +
          '<div class="aviso">Rentabilidade constante é hipótese de cálculo, não ' +
          "promessa: não desconta imposto de renda, taxas nem inflação.</div>";
        var saida = corpo.querySelector(".l3d-saida");
        aoDigitar(corpo, function () {
          var ini = val(corpo, "l3d-jc-inicial"), ap = val(corpo, "l3d-jc-aporte");
          var taxa = val(corpo, "l3d-jc-taxa"), anos = val(corpo, "l3d-jc-anos");
          if (!(ini >= 0) || !(ap >= 0) || !(taxa > -100) || !(anos > 0 && anos <= 60)) {
            saida.innerHTML = '<div class="detail">Preencha os campos (período até 60 anos).</div>';
            return;
          }
          var meses = Math.round(anos * 12);
          var tm = Math.pow(1 + taxa / 100, 1 / 12) - 1;
          var saldo = ini, investido = ini, pontos = [[0, saldo, investido]];
          for (var m = 1; m <= meses; m++) {
            saldo = saldo * (1 + tm) + ap;
            investido += ap;
            if (m % Math.max(1, Math.floor(meses / 60)) === 0 || m === meses) {
              pontos.push([m, saldo, investido]);
            }
          }
          var max = Math.max(saldo, investido, 1);
          function traco(idx) {
            return pontos.map(function (p, i) {
              var x = (p[0] / meses) * 580 + 10, y = 130 - (p[idx] / max) * 118;
              return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
            }).join(" ");
          }
          saida.innerHTML =
            '<div class="destaque">' + esc(brl(saldo)) + "</div>" +
            linhas([
              ["Saiu do seu bolso", brl(investido)],
              ["Juros acumulados", brl(saldo - investido)],
              ["Taxa mensal equivalente", pct(tm * 100, 3)]
            ]) +
            '<svg viewBox="0 0 600 140" role="img" aria-label="Gráfico de evolução do saldo">' +
            '<path d="' + traco(2) + '" fill="none" stroke="#8a8a8a" stroke-width="2"/>' +
            '<path d="' + traco(1) + '" fill="none" stroke="#e11d2e" stroke-width="2.5"/></svg>' +
            '<div class="legenda">Vermelho: saldo total · Cinza: só o que você guardou.</div>';
        });
      });

    /* ---------- tabelas 2026 compartilhadas ---------- */
    var INSS_FAIXAS = [[1621.00, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]];
    var TETO_INSS = 8475.55, MINIMO_2026 = 1621.00;
    function descontoINSS(bruto) {
      var base = Math.min(Math.max(bruto, 0), TETO_INSS), anterior = 0, total = 0;
      for (var i = 0; i < INSS_FAIXAS.length; i++) {
        var tetoFaixa = INSS_FAIXAS[i][0];
        if (base > anterior) total += (Math.min(base, tetoFaixa) - anterior) * INSS_FAIXAS[i][1];
        anterior = tetoFaixa;
      }
      return total;
    }
    var IRRF_FAIXAS = [ /* [limite da base, alíquota, parcela a deduzir] */
      [2428.80, 0, 0], [2826.65, 0.075, 182.16], [3751.05, 0.15, 394.16],
      [4664.68, 0.225, 675.49], [Infinity, 0.275, 908.73]
    ];
    function impostoTabela(base, faixas) {
      for (var i = 0; i < faixas.length; i++) {
        if (base <= faixas[i][0]) return Math.max(0, base * faixas[i][1] - faixas[i][2]);
      }
      return 0;
    }
    /* redutor mensal 2026 (Lei 15.270/2025) sobre o rendimento tributável */
    function redutorMensal(rendimento, imposto) {
      if (rendimento <= 5000) return Math.min(imposto, 312.89);
      if (rendimento < 7350) return Math.max(0, Math.min(imposto, 978.62 - 0.133145 * rendimento));
      return 0;
    }

    /* 3 · Salário líquido estimado (INSS + IRRF 2026) */
    previa("Salário líquido estimado",
      "Do bruto ao líquido com INSS progressivo e IRRF das tabelas de 2026, incluindo o redutor que zera o imposto até R$ 5.000.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          campo("l3d-sal-bruto", "Salário bruto mensal (R$)", "5000") +
          campo("l3d-sal-dep", "Dependentes", "0") +
          campo("l3d-sal-outros", "Outros descontos (R$)", "0") +
          '</div><div class="l3d-saida"></div>' +
          '<div class="aviso">Estimativa com as tabelas de 2026 (INSS da Portaria ' +
          "MPS/MF 13/2026; IRRF da Lei 15.191/2025 + redutor da Lei 15.270/2025). " +
          "Não inclui vale-transporte, plano de saúde, pensão nem horas extras — " +
          "some esses em “outros descontos”. O holerite oficial pode diferir.</div>";
        var saida = corpo.querySelector(".l3d-saida");
        aoDigitar(corpo, function () {
          var bruto = val(corpo, "l3d-sal-bruto");
          var dep = Math.max(0, Math.round(val(corpo, "l3d-sal-dep") || 0));
          var outros = val(corpo, "l3d-sal-outros") || 0;
          if (!(bruto > 0)) {
            saida.innerHTML = '<div class="detail">Digite o salário bruto.</div>';
            return;
          }
          var inss = descontoINSS(bruto);
          /* IRRF: deduções legais x desconto simplificado, vale o menor imposto */
          var baseLegal = Math.max(0, bruto - inss - dep * 189.59);
          var baseSimples = Math.max(0, bruto - 607.20);
          var impLegal = impostoTabela(baseLegal, IRRF_FAIXAS);
          var impSimples = impostoTabela(baseSimples, IRRF_FAIXAS);
          var usaSimples = impSimples < impLegal;
          var imposto = Math.min(impLegal, impSimples);
          var reducao = redutorMensal(bruto, imposto);
          var irrf = Math.max(0, imposto - reducao);
          var liquido = bruto - inss - irrf - outros;
          saida.innerHTML =
            '<div class="destaque">' + esc(brl(liquido)) + "</div>" +
            linhas([
              ["INSS (" + pct(inss / bruto * 100) + " efetivos)", "− " + brl(inss)],
              ["IRRF" + (reducao > 0 ? " (após redutor de " + brl(reducao) + ")" : ""),
                "− " + brl(irrf)],
              ["Base do IRRF (" + (usaSimples ? "desconto simplificado" : "deduções legais") + ")",
                brl(usaSimples ? baseSimples : baseLegal)],
              ["Outros descontos", "− " + brl(outros)],
              ["Total de descontos", brl(bruto - liquido) + " (" + pct((bruto - liquido) / bruto * 100) + ")"]
            ]);
        });
      });

    /* 4 · Custo por km / custo da viagem */
    previa("Custo por km e da viagem",
      "Combustível, pedágio e desgaste estimado: quanto custa rodar e quanto sai a viagem inteira.",
      false, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          campo("l3d-km-dist", "Distância (km, só ida)", "300") +
          campo("l3d-km-cons", "Consumo (km por litro)", "12") +
          campo("l3d-km-preco", "Combustível (R$/litro)", "6,20") +
          campo("l3d-km-pedagio", "Pedágios ida (R$)", "0") +
          campo("l3d-km-desgaste", "Desgaste/manutenção (R$/km)", "0,25") +
          '<label>Trajeto<select id="l3d-km-volta">' +
          '<option value="2" selected>Ida e volta</option>' +
          '<option value="1">Só ida</option></select></label>' +
          '</div><div class="l3d-saida"></div>' +
          '<div class="aviso">O desgaste é chute seu: pneu, óleo, revisão e ' +
          "depreciação divididos pelos km. Zero apaga essa parte da conta.</div>";
        var saida = corpo.querySelector(".l3d-saida");
        aoDigitar(corpo, function () {
          var dist = val(corpo, "l3d-km-dist"), cons = val(corpo, "l3d-km-cons");
          var preco = val(corpo, "l3d-km-preco"), pedagio = val(corpo, "l3d-km-pedagio") || 0;
          var desgaste = val(corpo, "l3d-km-desgaste") || 0;
          var vezes = Number(corpo.querySelector("#l3d-km-volta").value) || 1;
          if (!(dist > 0) || !(cons > 0) || !(preco >= 0)) {
            saida.innerHTML = '<div class="detail">Preencha distância, consumo e preço.</div>';
            return;
          }
          var kmTotal = dist * vezes, litros = kmTotal / cons;
          var comb = litros * preco, ped = pedagio * vezes, desg = desgaste * kmTotal;
          var total = comb + ped + desg;
          saida.innerHTML =
            '<div class="destaque">' + esc(brl(total)) + "</div>" +
            linhas([
              ["Custo por km (tudo somado)", brl(total / kmTotal)],
              ["Combustível · " + litros.toFixed(1).replace(".", ",") + " L", brl(comb)],
              ["Pedágios", brl(ped)],
              ["Desgaste estimado", brl(desg)],
              ["Dividindo por 2 / 4 pessoas", brl(total / 2) + " · " + brl(total / 4)]
            ]);
        });
      });

    /* 5 · Simulador de Imposto de Renda anual (estimativa)
       Ano-calendário 2026: tabela anual + redutor anual. */
    var IR_ANUAL = [
      [29145.60, 0, 0], [33919.80, 0.075, 2185.92], [45012.60, 0.15, 4729.91],
      [55976.16, 0.225, 8105.85], [Infinity, 0.275, 10904.66]
    ];
    previa("Imposto de Renda anual · simulador",
      "Estimativa da declaração do ano: modelo completo contra simplificado, com o redutor de 2026 e saldo a pagar ou restituir.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        corpo.innerHTML =
          '<div class="campos">' +
          campo("l3d-ir-rend", "Rendimentos tributáveis no ano (R$)", "72000") +
          campo("l3d-ir-inss", "INSS pago no ano (R$)", "7500") +
          campo("l3d-ir-dep", "Dependentes", "0") +
          campo("l3d-ir-saude", "Despesas de saúde (R$)", "0") +
          campo("l3d-ir-educ", "Educação (R$)", "0") +
          campo("l3d-ir-outras", "Outras deduções (R$)", "0") +
          campo("l3d-ir-retido", "IR já retido na fonte (R$)", "6000") +
          '</div><div class="l3d-saida"></div>' +
          '<div class="aviso">Estimativa honesta, não é a declaração: usa a tabela ' +
          "anual do ano-calendário 2026 e o redutor anual (zera o imposto de quem " +
          "teve até R$ 60.000 tributáveis; some em R$ 88.200). Educação limitada a " +
          "R$ 3.561,50 por pessoa (você + dependentes). Não trata rendimentos " +
          "isentos/exclusivos, ganho de capital, carnê-leão nem imposto mínimo " +
          "de altas rendas. Confira no programa da Receita.</div>";
        var saida = corpo.querySelector(".l3d-saida");
        aoDigitar(corpo, function () {
          var rend = val(corpo, "l3d-ir-rend");
          if (!(rend >= 0)) {
            saida.innerHTML = '<div class="detail">Digite os rendimentos do ano.</div>';
            return;
          }
          var dep = Math.max(0, Math.round(val(corpo, "l3d-ir-dep") || 0));
          var educ = Math.min(val(corpo, "l3d-ir-educ") || 0, 3561.50 * (dep + 1));
          var deducoes = (val(corpo, "l3d-ir-inss") || 0) + dep * 2275.08 +
            (val(corpo, "l3d-ir-saude") || 0) + educ + (val(corpo, "l3d-ir-outras") || 0);
          var baseCompleta = Math.max(0, rend - deducoes);
          var descontoSimples = Math.min(rend * 0.20, 17640.00);
          var baseSimples = Math.max(0, rend - descontoSimples);
          function comRedutor(base) {
            var imp = impostoTabela(base, IR_ANUAL), red = 0;
            if (rend <= 60000) red = Math.min(imp, 2694.15);
            else if (rend < 88200) red = Math.max(0, Math.min(imp, 8429.73 - 0.095575 * rend));
            return { imposto: Math.max(0, imp - red), reducao: red };
          }
          var completa = comRedutor(baseCompleta), simples = comRedutor(baseSimples);
          var usaSimples = simples.imposto < completa.imposto;
          var devido = Math.min(completa.imposto, simples.imposto);
          var retido = val(corpo, "l3d-ir-retido") || 0;
          var saldo = retido - devido;
          saida.innerHTML =
            '<div class="destaque">' + esc(brl(devido)) + "</div>" +
            linhas([
              ["Modelo mais vantajoso", usaSimples ? "Simplificado" : "Completo (deduções)"],
              ["Base de cálculo usada", brl(usaSimples ? baseSimples : baseCompleta)],
              ["Deduções completas somadas", brl(deducoes)],
              ["Desconto simplificado (20%, teto R$ 17.640)", brl(descontoSimples)],
              ["Redutor anual aplicado", brl(usaSimples ? simples.reducao : completa.reducao)],
              [saldo >= 0 ? "Restituição estimada" : "Imposto a pagar estimado",
                brl(Math.abs(saldo))],
              ["Alíquota efetiva sobre os rendimentos",
                rend > 0 ? pct(devido / rend * 100) : "—"]
            ]);
        });
      });

    /* 6 · INSS: calendário de pagamento 2026 + teto
       Regra oficial: até 1 salário mínimo, 10 dias úteis
       terminando no 5º dia útil do mês seguinte (finais 1..0);
       acima do mínimo, 1º ao 5º dia útil do mês seguinte
       (pares 1/6, 2/7, 3/8, 4/9, 5/0). Feriados bancários
       nacionais de 2026 embutidos. */
    var FERIADOS = {};
    ["2026-01-01", "2026-02-16", "2026-02-17", "2026-04-03", "2026-04-21",
     "2026-05-01", "2026-06-04", "2026-09-07", "2026-10-12", "2026-11-02",
     "2026-11-20", "2026-12-24", "2026-12-25", "2026-12-31", "2027-01-01"]
      .forEach(function (d) { FERIADOS[d] = true; });
    function ehUtil(d) {
      var s = d.getDay();
      if (s === 0 || s === 6) return false;
      var chave = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) +
        "-" + ("0" + d.getDate()).slice(-2);
      return !FERIADOS[chave];
    }
    function diasUteis(ano, mes) { /* mes 0-11 */
      var lista = [], d = new Date(ano, mes, 1);
      while (d.getMonth() === mes) {
        if (ehUtil(d)) lista.push(new Date(d));
        d.setDate(d.getDate() + 1);
      }
      return lista;
    }
    /* data de pagamento da competência (ano,mes) p/ final e faixa */
    function dataINSS(ano, mes, final, acima) {
      var prox = diasUteis(mes === 11 ? ano + 1 : ano, (mes + 1) % 12);
      if (acima) return prox[(final + 4) % 5]; /* 1/6->0, 2/7->1 ... 5/0->4 */
      var ordem = final === 0 ? 9 : final - 1; /* 1..9,0 */
      var janela = diasUteis(ano, mes).concat(prox);
      var fim = janela.indexOf(prox[4]);
      return janela[fim - 9 + ordem];
    }
    function fmtData(d) {
      return d.toLocaleDateString("pt-BR",
        { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    }
    previa("INSS · calendário de pagamento e teto",
      "O dia exato do benefício em 2026 pelo número final, mais piso, teto e desconto máximo do ano.",
      true, function (corpo, primeira) {
        if (!primeira) return;
        var salvo = {};
        try { salvo = JSON.parse(localStorage.getItem("ares-l3-inss") || "{}"); } catch (e) {}
        var hoje = new Date();
        var mesAtual = hoje.getFullYear() === 2026 ? hoje.getMonth() : 11;
        var meses = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
          "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
        corpo.innerHTML =
          '<div class="campos">' +
          '<label>Final do benefício (antes do traço)<select id="l3d-inss-final">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(function (n) {
            return '<option value="' + n + '"' +
              (Number(salvo.final) === n ? " selected" : "") + ">Final " + n + "</option>";
          }).join("") + "</select></label>" +
          '<label>Valor do benefício<select id="l3d-inss-faixa">' +
          '<option value="0"' + (!salvo.acima ? " selected" : "") +
          ">Até 1 salário mínimo</option>" +
          '<option value="1"' + (salvo.acima ? " selected" : "") +
          ">Acima de 1 salário mínimo</option></select></label>" +
          '<label>Competência<select id="l3d-inss-mes">' +
          meses.map(function (m, i) {
            return '<option value="' + i + '"' + (i === mesAtual ? " selected" : "") +
              ">" + esc(m) + " de 2026</option>";
          }).join("") + "</select></label></div>" +
          '<div class="l3d-saida"></div>' +
          '<div class="aviso">Calendário de 2026 calculado pela regra oficial de ' +
          "dias úteis (Lei 8.213/1991, art. 41-A) com os feriados bancários " +
          "nacionais; confira no Meu INSS se houver mudança. O final é o último " +
          "algarismo antes do traço, não o dígito verificador. Sua escolha fica " +
          "salva só neste aparelho.</div>";
        var saida = corpo.querySelector(".l3d-saida");
        aoDigitar(corpo, function () {
          var final = Number(corpo.querySelector("#l3d-inss-final").value);
          var acima = corpo.querySelector("#l3d-inss-faixa").value === "1";
          var mes = Number(corpo.querySelector("#l3d-inss-mes").value);
          try {
            localStorage.setItem("ares-l3-inss",
              JSON.stringify({ final: final, acima: acima }));
          } catch (e) {}
          var pares = [];
          for (var k = 0; k < 3; k++) {
            var mm = mes + k;
            if (mm > 11) break;
            pares.push(["Competência de " + meses[mm],
              fmtData(dataINSS(2026, mm, final, acima))]);
          }
          saida.innerHTML =
            '<div class="destaque">' + esc(fmtData(dataINSS(2026, mes, final, acima))) + "</div>" +
            linhas(pares.concat([
              ["Piso (salário mínimo 2026)", brl(MINIMO_2026)],
              ["Teto do INSS 2026", brl(TETO_INSS)],
              ["Desconto máximo do empregado/mês", brl(descontoINSS(TETO_INSS))]
            ]));
        });
      });

    var catalogo = (ctx && ctx.catalogo) || window.AresCatalogo;
    if (catalogo && typeof catalogo.registrar === "function") {
      try {
        catalogo.registrar([
          { titulo: "Financiamento · SAC x Price", aba: ctx.categoria || "dinheiro", sinonimos: "amortização prestação imóvel juros financiamento" },
          { titulo: "Juros compostos com aportes", aba: ctx.categoria || "dinheiro", sinonimos: "investimento guardar dinheiro rendimento" },
          { titulo: "Salário líquido estimado", aba: ctx.categoria || "dinheiro", sinonimos: "holerite INSS IRRF desconto salário" },
          { titulo: "Custo por km e da viagem", aba: ctx.categoria || "dinheiro", sinonimos: "combustível pedágio carro" },
          { titulo: "Imposto de Renda anual · simulador", aba: ctx.categoria || "dinheiro", sinonimos: "IRPF declaração restituição" },
          { titulo: "INSS · calendário de pagamento e teto", aba: ctx.categoria || "dinheiro", sinonimos: "aposentadoria benefício pagamento INSS" }
        ]);
      } catch (e) { /* busca é opcional */ }
    }
  }

  window.AresExtraLote3Dinheiro = { iniciar: iniciar };
})();
