/* ================================================================
   Ares — Lote 4 (robô diário), aba brasil: Reservatórios ONS, ENEM/SISU/ProUni, vacinas, Farmácia Popular, safra, concursos, licitações PNCP, contas SICONFI, segurança e pedágios/PRF.
   Contrato: window.AresExtraLote4Brasil = { iniciar(ctx) }, 1x ao
   abrir a aba. Tudo vem do dados.json via ctx.buscarRobo() — nenhuma
   chamada de rede própria, nenhum domínio novo de connect-src
   (imagens externas já cobertas por img-src https:).
   Prévias: título + dado principal fora; detalhe em .completo
   (oculto), expandido por window.AresPrevia.registrar se existir,
   senão por botão local Ver mais/Recolher. Campo ausente/null do
   robô vira aviso honesto "indisponível hoje", sem quebrar a aba.
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote4Brasil) return;
  var ABA = "brasil";
  var ctx = null, iniciado = false, catalogo = [];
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
  /* Prévia: título + dado principal fora; detalhe em .completo (oculto).
     Usa window.AresPrevia.registrar se o mecanismo genérico existir;
     senão, botão local Ver mais/Recolher faz o mesmo papel. */
  function card(g, rotulo, largo, sinonimos) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.setAttribute("data-previa", "lote4");
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">buscando…</div>' +
      '<div class="detail"></div><div class="acao"></div>' +
      '<div class="completo" data-completo hidden></div>';
    g.appendChild(s);
    var r = { card: s, big: s.querySelector(".big"),
      detail: s.querySelector(".detail"), acao: s.querySelector(".acao"),
      completo: s.querySelector(".completo") };
    if (window.AresPrevia && typeof window.AresPrevia.registrar === "function") {
      try { window.AresPrevia.registrar(s, {}); }
      catch (e) { botaoLocal(r); }
    } else botaoLocal(r);
    catalogo.push({ titulo: rotulo, aba: ABA, sinonimos: sinonimos || [] });
    return r;
  }
  function botaoLocal(r) {
    var b = el("button", "secundario", "Ver mais");
    b.type = "button"; b.style.marginLeft = "0";
    b.addEventListener("click", function () {
      var abrir = r.completo.hidden;
      r.completo.hidden = !abrir;
      b.textContent = abrir ? "Recolher" : "Ver mais";
    });
    r.card.appendChild(b);
  }
  function link(url, txt) {
    var u = urlSegura(url);
    if (!u || u === "#") return esc(txt);
    return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' +
      esc(txt) + "</a>";
  }
  function falha(r, msg) {
    r.big.textContent = "—";
    r.detail.textContent = msg || "Indisponível hoje — o robô tenta de novo amanhã.";
    r.completo.innerHTML = "";
  }
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function credito(fonte, nota) {
    return '<div class="detail" style="color:#8a8a8a;font-size:12px">' +
      esc(fonte || "") + (nota ? " " + esc(nota) : "") + "</div>";
  }
  function num(v, casas) {
    if (v == null || !isFinite(v)) return "—";
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function brl(v) {
    if (v == null || !isFinite(v)) return "—";
    if (ctx.brl) { try { return ctx.brl(v); } catch (e) {} }
    return "R$ " + num(v, 2);
  }
  function dataBR(v) {
    var m = String(v == null ? "" : v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + "/" + m[2] + "/" + m[1] : String(v == null ? "" : v);
  }
  function horaBR(isoUtc) { /* ISO UTC -> dd/mm hh:mm em Brasília */
    var d = new Date(isoUtc);
    if (isNaN(d)) return String(isoUtc || "");
    return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo",
      day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  function imagem(url, alt, altura) {
    var u = urlSegura(url);
    if (!u || u === "#") return "";
    return '<img src="' + esc(u) + '" alt="' + esc(alt || "") +
      '" loading="lazy" style="width:100%;max-height:' + (altura || 220) +
      'px;object-fit:cover;border-radius:10px;margin-top:10px">';
  }
  function robo() {
    if (!ctx.buscarRobo) return Promise.resolve(null);
    return Promise.resolve().then(function () { return ctx.buscarRobo(); })
      .catch(function () { return null; });
  }
  function registrarCatalogo() {
    if (window.AresCatalogo && AresCatalogo.registrar) {
      try { AresCatalogo.registrar(catalogo); } catch (e) {}
    }
  }
  function montar() {
    var g = sub("Água, estudo, saúde e serviços");
    var rReserv = card(g, "Reservatórios do país (ONS)", true,
      ["reservatorio", "ons", "agua", "energia armazenada", "hidreletrica"]);
    var rEnem = card(g, "ENEM, SISU e ProUni — cronograma", false,
      ["enem", "sisu", "prouni", "fies", "vestibular", "faculdade"]);
    var rVacinas = card(g, "Calendário de vacinas e campanhas", false,
      ["vacina", "vacinacao", "pni", "campanha", "influenza"]);
    var rFarmacia = card(g, "Farmácia Popular — buscar remédio", false,
      ["farmacia popular", "remedio", "medicamento", "gratis"]);
    var rSafra = card(g, "Safra do mês", false,
      ["safra", "colheita", "plantio", "agro", "conab"]);
    var rConcursos = card(g, "Concursos em diários oficiais", true,
      ["concurso", "edital", "diario oficial", "querido diario"]);
    var rLicit = card(g, "Licitações recentes (PNCP)", true,
      ["licitacao", "pregao", "pncp", "compras publicas"]);
    var rContas = card(g, "Contas das prefeituras (SICONFI)", true,
      ["prefeitura", "siconfi", "orcamento", "receitas", "despesas"]);
    var rSeguranca = card(g, "Segurança em números", false,
      ["seguranca", "homicidios", "violencia", "atlas"]);
    var rPedagios = card(g, "Pedágios e acidentes nas BRs", false,
      ["pedagio", "antt", "acidentes", "prf", "rodovia"]);
    robo().then(function (d) {
      d = d || {};
      var res = d.reservatorios;
      if (!res) falha(rReserv);
      else {
        rReserv.big.textContent = num(res.sin_percentual, 1) + "% cheios";
        rReserv.detail.textContent = "reservatórios do SIN em " +
          dataBR(res.data) + " · toque p/ subsistemas";
        rReserv.completo.innerHTML =
          lista((res.subsistemas || []).map(function (s) {
            return esc(s.nome) + ": <strong>" + num(s.percentual, 1) +
              "%</strong>"; })) +
          '<div class="detail"><strong>Maiores reservatórios</strong></div>' +
          lista((res.principais || []).map(function (p) {
            return esc(p.nome) + " (" + esc(p.subsistema) + "): " +
              num(p.percentual, 1) + "%"; })) +
          credito(res.fonte, res.nota);
      }
      var enem = d.enem_sisu_prouni;
      if (!enem) falha(rEnem);
      else {
        rEnem.big.textContent = "ENEM em novembro";
        rEnem.detail.textContent = "inscrições em maio/junho · SISU em janeiro";
        rEnem.completo.innerHTML = lista((enem.etapas || []).map(function (e) {
          return "<strong>" + esc(e.programa) + "</strong> — " + esc(e.quando) +
            ": " + esc(e.detalhe); })) + credito(enem.fonte, enem.nota);
      }
      var vac = d.vacinas;
      if (!vac) falha(rVacinas);
      else {
        rVacinas.big.textContent = "Influenza todo outono";
        rVacinas.detail.textContent = "calendário por idade no toque";
        rVacinas.completo.innerHTML =
          lista((vac.faixas || []).map(function (f) {
            return "<strong>" + esc(f.faixa) + "</strong>: " + esc(f.vacinas); })) +
          lista((vac.campanhas || []).map(function (c) { return esc(c); })) +
          credito(vac.fonte, vac.nota);
      }
      var far = d.farmacia_popular;
      if (!far || !(far.itens || []).length) falha(rFarmacia);
      else {
        rFarmacia.big.textContent = far.itens.length + " itens principais";
        rFarmacia.detail.textContent = "busque seu remédio no toque";
        rFarmacia.completo.innerHTML =
          '<div class="linha-busca"><input type="text" placeholder="Nome do remédio — ex.: losartana" ' +
          'aria-label="Buscar remédio"></div><div data-lista></div>' +
          credito(far.fonte, far.nota);
        var inp = rFarmacia.completo.querySelector("input");
        var caixa = rFarmacia.completo.querySelector("[data-lista]");
        function mostrar(termo) {
          var t = String(termo || "").normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "").toLowerCase();
          var achados = far.itens.filter(function (i) {
            return !t || (i.nome + " " + i.uso).normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "").toLowerCase().indexOf(t) >= 0;
          });
          caixa.innerHTML = achados.length
            ? lista(achados.map(function (i) {
                return "<strong>" + esc(i.nome) + "</strong> — " + esc(i.uso); }))
            : '<div class="detail">Não achei na lista resumida — confira a lista oficial na farmácia credenciada.</div>';
        }
        inp.addEventListener("input", function () { mostrar(inp.value); });
        mostrar("");
      }
      var safra = d.safra_mes;
      if (!safra) falha(rSafra);
      else {
        rSafra.big.textContent = "Colheita de " + safra.mes;
        rSafra.detail.textContent = safra.colheita;
        rSafra.completo.innerHTML = lista([
          "<strong>Colhendo:</strong> " + esc(safra.colheita),
          "<strong>Plantando:</strong> " + esc(safra.plantio)
        ]) + credito(safra.fonte, safra.nota);
      }
      var concursos = d.concursos || [];
      if (!concursos.length)
        falha(rConcursos, "Indisponível hoje — o Querido Diário não respondeu ao robô; tente amanhã.");
      else {
        var p = concursos[0];
        rConcursos.big.textContent = p.municipio + (p.uf ? " (" + p.uf + ")" : "");
        rConcursos.detail.textContent = "edital citado em " + dataBR(p.data) +
          " · toque p/ recentes";
        rConcursos.completo.innerHTML = lista(concursos.map(function (c) {
          return "<strong>" + esc(c.municipio) + (c.uf ? " (" + esc(c.uf) + ")" : "") +
            "</strong> · " + esc(dataBR(c.data)) +
            (c.trecho ? "<br>" + esc(c.trecho) : "") +
            (c.link ? "<br>" + link(c.link, "Ver no Querido Diário") : "");
        })) + credito("Querido Diário (diários oficiais municipais).",
          "Confira sempre o edital completo no diário oficial.");
      }
      var licit = d.licitacoes || [];
      if (!licit.length) falha(rLicit);
      else {
        var primeira = licit[0];
        rLicit.big.textContent = primeira.orgao;
        rLicit.detail.textContent = (primeira.objeto || "").slice(0, 110) +
          (primeira.valor_estimado != null
            ? " · " + brl(primeira.valor_estimado) : "");
        rLicit.completo.innerHTML = lista(licit.map(function (l) {
          return "<strong>" + esc(l.orgao) + "</strong>" +
            (l.uf ? " (" + esc(l.uf) + ")" : "") + ": " + esc(l.objeto) +
            (l.valor_estimado != null
              ? " · estimado " + brl(l.valor_estimado) : "") +
            (l.encerramento
              ? " · propostas até " + esc(dataBR(l.encerramento)) : "");
        })) + credito("PNCP — Portal Nacional de Contratações Públicas (pregões eletrônicos recentes).");
      }
      var contas = d.contas_prefeitura;
      if (!contas || !(contas.capitais || []).length) falha(rContas);
      else {
        var sp = contas.capitais[0];
        rContas.big.textContent = sp.capital + ": " +
          brl(sp.receitas_ate_bimestre / 1e9) + " bi";
        rContas.detail.textContent = "receitas até o " + sp.bimestre +
          "º bimestre de " + sp.ano + " · toque p/ capitais";
        rContas.completo.innerHTML = lista(contas.capitais.map(function (c) {
          return "<strong>" + esc(c.capital) + "</strong> (" + c.bimestre +
            "º bim./" + c.ano + "): receitas " +
            brl(c.receitas_ate_bimestre / 1e9) + " bi · despesas liquidadas " +
            brl(c.despesas_liquidadas_ate_bimestre / 1e9) + " bi";
        })) + credito(contas.fonte, contas.nota);
      }
      var seg = d.seguranca;
      if (!seg) falha(rSeguranca);
      else {
        var ultimo = (seg.serie || [])[seg.serie.length - 1] || {};
        rSeguranca.big.textContent = num(ultimo.taxa_100mil, 1) + " por 100 mil";
        rSeguranca.detail.textContent = "homicídios no Brasil em " + ultimo.ano +
          " (" + num(seg.homicidios_2023) + " mortes)";
        rSeguranca.completo.innerHTML = lista((seg.serie || []).map(function (s) {
          return s.ano + ": <strong>" + num(s.taxa_100mil, 1) +
            "</strong> por 100 mil habitantes"; })) +
          credito(seg.fonte, seg.nota);
      }
      var ped = d.pedagios_acidentes;
      if (!ped) falha(rPedagios);
      else {
        var anoRecente = (ped.prf || [])[ped.prf.length - 1] || {};
        rPedagios.big.textContent = num(anoRecente.mortes) + " mortes em " +
          anoRecente.ano;
        rPedagios.detail.textContent = "nas rodovias federais (PRF) · toque p/ detalhes";
        rPedagios.completo.innerHTML =
          lista((ped.prf || []).map(function (a) {
            return a.ano + ": <strong>" + num(a.sinistros) +
              " sinistros</strong>, " + num(a.mortes) + " mortes, " +
              num(a.feridos) + " feridos"; })) +
          '<div class="detail">' + esc(ped.pedagios || "") + "</div>" +
          credito(ped.fonte, ped.nota);
      }
    });
    registrarCatalogo();
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote4Brasil = { iniciar: iniciar };
})();
