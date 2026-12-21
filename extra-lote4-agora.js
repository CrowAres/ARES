/* ================================================================
   Ares — Lote 4 (robô diário), aba agora: Bandeira tarifária/conta de luz, cesta básica/botijão e foto do dia.
   Contrato: window.AresExtraLote4Agora = { iniciar(ctx) }, 1x ao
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
  if (window.AresExtraLote4Agora) return;
  var ABA = "agora";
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
    var g = sub("Conta de luz, mercado e foto do dia");
    var rBandeira = card(g, "Bandeira tarifária e conta de luz", false,
      ["bandeira", "energia", "luz", "conta de luz", "aneel", "kwh"]);
    var rCesta = card(g, "Cesta básica e botijão de gás", false,
      ["cesta basica", "dieese", "mercado", "botijao", "gas", "glp"]);
    var rFoto = card(g, "Foto do dia", false,
      ["foto", "imagem do dia", "picsum", "unsplash"]);
    robo().then(function (d) {
      d = d || {};
      /* bandeira + calculadora do adicional */
      var b = d.bandeira_tarifaria;
      if (!b) falha(rBandeira);
      else {
        rBandeira.big.textContent = "Bandeira " + b.bandeira;
        rBandeira.detail.textContent = "em " + dataBR(b.competencia + "-01").slice(3) +
          (b.adicional_por_100kwh != null
            ? " · adicional de " + brl(b.adicional_por_100kwh) + " a cada 100 kWh"
            : " · sem adicional no consumo");
        var hist = (b.historico || []).map(function (h) {
          return esc(dataBR(h.competencia + "-01").slice(3)) + ": <strong>" +
            esc(h.bandeira) + "</strong>"; });
        rBandeira.completo.innerHTML =
          '<div class="linha-busca"><input type="number" min="0" max="100000" ' +
          'inputmode="numeric" placeholder="Seu consumo no mês (kWh)" ' +
          'aria-label="Consumo em kWh"><button type="button">Calcular extra</button></div>' +
          '<div class="detail" data-resultado></div>' +
          (hist.length ? lista(hist) : "") + credito(b.fonte, b.nota);
        var inp = rBandeira.completo.querySelector("input");
        var res = rBandeira.completo.querySelector("[data-resultado]");
        rBandeira.completo.querySelector("button").addEventListener("click", function () {
          var kwh = parseFloat(inp.value);
          if (!isFinite(kwh) || kwh < 0) { res.textContent = "Digite o consumo em kWh da sua conta."; return; }
          var extra = (b.adicional_por_100kwh || 0) * kwh / 100;
          res.textContent = "Extra da bandeira " + b.bandeira + " para " +
            num(kwh) + " kWh: " + brl(extra) + " (sem a tarifa base e impostos).";
        });
      }
      /* cesta + botijão */
      var c = d.cesta_basica, gas = d.botijao_gas;
      if (!c && !gas) falha(rCesta);
      else {
        rCesta.big.textContent = c ? brl(c.media) : brl(gas && gas.preco_medio);
        rCesta.detail.textContent = c
          ? "cesta média nas capitais · " + dataBR(c.referencia + "-01").slice(3) +
            (gas ? " · botijão " + brl(gas.preco_medio) : "")
          : "botijão de gás 13 kg (média nacional)";
        var html = "";
        if (c) {
          html += "<div class=\"detail\">Mais cara: <strong>" +
            esc(c.mais_cara.capital) + "</strong> " + brl(c.mais_cara.valor) +
            " · mais barata: <strong>" + esc(c.mais_barata.capital) +
            "</strong> " + brl(c.mais_barata.valor) + "</div>" +
            lista((c.capitais || []).map(function (cap) {
              return esc(cap.capital) + ": <strong>" + brl(cap.valor) +
                "</strong>" + (cap.variacao_mes_pct != null
                  ? " (" + (cap.variacao_mes_pct >= 0 ? "+" : "") +
                    num(cap.variacao_mes_pct, 2) + "% no mês)" : ""); })) +
            (c.salario_minimo_necessario
              ? '<div class="detail">Salário mínimo necessário (DIEESE): ' +
                brl(c.salario_minimo_necessario) + "</div>" : "") +
            credito(c.fonte);
        }
        if (gas) {
          html += '<div class="detail" style="margin-top:10px">Botijão 13 kg: média ' +
            "<strong>" + brl(gas.preco_medio) + "</strong> (" +
            esc(gas.data) + ", " + num(gas.amostra) + " preços; de " +
            brl(gas.menor) + " a " + brl(gas.maior) + ")</div>" +
            lista((gas.por_regiao || []).map(function (r) {
              return "Região " + esc(r.regiao) + ": " + brl(r.preco_medio); })) +
            credito(gas.fonte);
        }
        rCesta.completo.innerHTML = html;
      }
      /* foto do dia: miniatura na prévia, maior no completo */
      var f = d.foto_dia;
      if (!f) falha(rFoto);
      else {
        rFoto.big.innerHTML = imagem(f.imagem, "Foto do dia de " + (f.autor || ""), 140);
        rFoto.detail.textContent = "de " + (f.autor || "autor desconhecido") +
          " · toque para ampliar";
        rFoto.completo.innerHTML = imagem(f.imagem, "Foto do dia", 420) +
          '<div class="detail">' + link(f.pagina, "Ver no Unsplash") +
          "</div>" + credito(f.fonte);
      }
    });
    registrarCatalogo();
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote4Agora = { iniciar: iniciar };
})();
