/* ================================================================
   Ares — Lote 4 (robô diário), aba dinheiro: Taxas do Tesouro Direto e NCM/custo de importação.
   Contrato: window.AresExtraLote4Dinheiro = { iniciar(ctx) }, 1x ao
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
  if (window.AresExtraLote4Dinheiro) return;
  var ABA = "dinheiro";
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
    var g = sub("Tesouro Direto e importação");
    var rTesouro = card(g, "Tesouro Direto — taxas", true,
      ["tesouro direto", "titulo publico", "selic", "ipca+", "prefixado", "investimento"]);
    var rNcm = card(g, "NCM e custo de importação", true,
      ["ncm", "importacao", "imposto de importacao", "remessa conforme", "taxa"]);
    robo().then(function (d) {
      d = d || {};
      var t = d.tesouro_direto;
      if (!t || !(t.titulos || []).length) falha(rTesouro);
      else {
        var primeiro = t.titulos[0];
        rTesouro.big.textContent = primeiro.titulo.replace("Tesouro ", "") +
          " " + num(primeiro.taxa_compra_pct, 2) + "%";
        rTesouro.detail.textContent = "taxas de compra de " + dataBR(t.data_base) +
          " · " + t.titulos.length + " títulos · toque para ver todos";
        rTesouro.completo.innerHTML = lista(t.titulos.map(function (x) {
          return "<strong>" + esc(x.titulo) + "</strong> vence " +
            esc(x.vencimento) + " · compra " + num(x.taxa_compra_pct, 2) +
            "% a.a." + (x.preco_compra != null
              ? " · preço " + brl(x.preco_compra) : ""); })) +
          credito(t.fonte, t.nota);
      }
      var n = d.ncm_importacao;
      if (!n) falha(rNcm);
      else {
        rNcm.big.textContent = "II de 0% a 35%";
        rNcm.detail.textContent = "conforme o NCM do produto · estimativa no toque";
        rNcm.completo.innerHTML =
          lista((n.impostos || []).map(function (i) {
            return "<strong>" + esc(i.nome) + "</strong>: " + esc(i.aliquota); })) +
          lista((n.exemplos_ncm || []).map(function (e) {
            return "Capítulo " + esc(e.capitulo) + " (" + esc(e.produto) +
              "): II " + esc(e.ii_tipico); })) +
          '<div class="detail">' + esc(n.compras_internacionais || "") + "</div>" +
          '<div class="campos"><label>Produto + frete (R$)' +
          '<input type="number" min="0" data-valor placeholder="ex.: 500"></label>' +
          '<label>II do NCM (%)<input type="number" min="0" max="60" data-ii placeholder="ex.: 16"></label>' +
          '<label>ICMS do estado (%)<input type="number" min="0" max="30" data-icms placeholder="ex.: 18"></label></div>' +
          '<button type="button" class="secundario" data-calcular>Estimar custo total</button>' +
          '<div class="detail" data-resultado></div>' + credito(n.fonte, n.nota);
        var q = function (sel) { return rNcm.completo.querySelector(sel); };
        q("[data-calcular]").addEventListener("click", function () {
          var valor = parseFloat(q("[data-valor]").value);
          var ii = parseFloat(q("[data-ii]").value) || 0;
          var icms = parseFloat(q("[data-icms]").value) || 0;
          var res = q("[data-resultado]");
          if (!isFinite(valor) || valor <= 0) {
            res.textContent = "Digite o valor do produto com frete."; return;
          }
          var comII = valor * (1 + ii / 100);
          var pisCofins = comII * 0.1175;
          var base = comII + pisCofins;
          var total = icms > 0 ? base / (1 - icms / 100) : base;
          res.textContent = "Estimativa: " + brl(total) + " no total (" +
            brl(total - valor) + " de impostos: II, PIS/Cofins e ICMS por dentro; " +
            "sem IPI, Siscomex e frete interno).";
        });
      }
    });
    registrarCatalogo();
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote4Dinheiro = { iniciar: iniciar };
})();
