/* ================================================================
   Ares — aba Brasil, expansão "50 ideias" (ideias 13–19):
   13 consulta de CNPJ · 14 DDD e bancos/Pix · 15 outras loterias
   (robô) · 16 Câmara dos Deputados · 17 Senado · 18 sua cidade em
   números · 19 dias úteis restantes.

   Contrato: window.AresAbaBrasil = { iniciar(ctx) }, com
   ctx = { esc, urlSegura, brl, buscarJSON(url, ms),
           buscarRobo() -> Promise<dados.json|null>,
           carregarBiblioteca, getPosicao() -> {latitude,longitude}|null,
           pedirLocalizacao(), aoLocalizar(cb), secao }.
   Anexa subseções novas ao fim de ctx.secao, com as classes que já
   existem no index.html (h3.sub, div.grid, section.card[.wide],
   div.label, div.big, div.detail, ul.lista, div.campos,
   div.linha-busca, button.secundario). IDs com prefixo ex-.
   Paleta preto/branco/vermelho discreto, sem glow. Todo texto de
   fora passa por esc()/urlSegura(). Falha de uma fonte só afeta o
   próprio cartão. Nenhuma chave paga ou secreta. A localização só
   é obtida via ctx (nunca direto do navegador aqui).

   Fontes (todas públicas, sem chave):
   - BrasilAPI (brasilapi.com.br): CNPJ, DDD, bancos, feriados e
     lista de municípios por UF (código IBGE). CORS aberto (*),
     verificado em 21/12/2026. Já está na CSP.
   - Robô diário (dados.json): dados.loterias.{lotofacil,quina,
     timemania} = { concurso, data, dezenas[], premio_proximo,
     time? }.
   - Câmara: dadosabertos.camara.leg.br/api/v2/proposicoes.
   - Senado: legis.senado.leg.br/dadosabertos/materia/pesquisa/lista.json.
     (CORS dos dois não pôde ser confirmado da VM de desenvolvimento:
     o proxy de saída bloqueia os domínios. Se o navegador bloquear,
     o cartão mostra aviso + link oficial; relay é decisão posterior.)
   - Nominatim/OpenStreetMap (já na CSP): município a partir da
     posição; o extratag IBGE:GEOCODIGO traz o código do município.
   - IBGE (servicodados.ibge.gov.br): localidades/municipios/{id} e
     agregados 6579/variável 9324 (população residente estimada).
     CORS aberto (*), verificado em 21/12/2026.

   CSP a acrescentar no connect-src do index.html:
     https://dadosabertos.camara.leg.br
     https://legis.senado.leg.br
     https://servicodados.ibge.gov.br
   (brasilapi.com.br e nominatim.openstreetmap.org já estão lá.)
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaBrasil) return;

  var BRASILAPI = "https://brasilapi.com.br/api";
  var iniciado = false;
  var ctx = null;
  var feriadosCache = {};   // ano -> Promise<[{date,name}]|null>
  var bancosCache = null;   // Promise<lista|null>, só no 1º uso
  var cidadeCache = {};     // "lat,lon" arredondado -> Promise

  function $(id) { return document.getElementById(id); }
  function esc(s) { return ctx.esc(s); }
  function urlSegura(u) { return ctx.urlSegura(u); }

  function semAcento(s) {
    return String(s == null ? "" : s).normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }
  function titulo(s) { // "BANCO DO BRASIL SA" -> "Banco do Brasil S.A."
    var minusculas = { de: 1, do: 1, da: 1, dos: 1, das: 1, e: 1 };
    return String(s == null ? "" : s).toLowerCase().split(/\s+/)
      .map(function (p, i) {
        if (p === "sa" || p === "s.a." || p === "s/a") return "S.A.";
        if (i > 0 && minusculas[p]) return p;
        return p.replace(/^\S/, function (c) { return c.toUpperCase(); });
      }).join(" ");
  }
  function dataBR(v) {
    var m = String(v == null ? "" : v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + "/" + m[2] + "/" + m[1];
    return String(v == null ? "" : v);
  }
  function numero(v) {
    var n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
    return isFinite(n) ? n : null;
  }
  function credito(texto) {
    return '<div class="detail" style="color:#8a8a8a;font-size:12px">' +
      esc(texto) + "</div>";
  }
  function linkOficial(url, texto) {
    return '<a href="' + esc(urlSegura(url)) +
      '" target="_blank" rel="noopener noreferrer">' + esc(texto) + "</a>";
  }

  /* ---------------- estrutura ---------------- */
  function construir() {
    var html =
    '<h3 class="sub">Consultas</h3>' +
    '<div class="grid">' +

      /* 13 · CNPJ */
      '<section class="card wide">' +
        '<div class="label">Consulta de CNPJ</div>' +
        '<div class="linha-busca">' +
          '<input id="ex-cnpj-input" type="text" inputmode="numeric" ' +
            'autocomplete="off" maxlength="18" ' +
            'placeholder="Digite o CNPJ — ex.: 00.000.000/0001-91" ' +
            'aria-label="CNPJ para consultar">' +
          '<button id="ex-cnpj-btn" type="button">Consultar</button>' +
        '</div>' +
        '<div class="detail" id="ex-cnpj-resultado">Razão social, situação ' +
          'e atividade de qualquer empresa, direto do cadastro oficial.</div>' +
        credito("Fonte: BrasilAPI, a partir dos dados abertos da Receita Federal.") +
      '</section>' +

      /* 14a · DDD */
      '<section class="card">' +
        '<div class="label">De onde é este DDD?</div>' +
        '<div class="linha-busca">' +
          '<input id="ex-ddd-input" type="text" inputmode="numeric" ' +
            'autocomplete="off" maxlength="2" placeholder="DDD — ex.: 11" ' +
            'aria-label="DDD para consultar">' +
          '<button id="ex-ddd-btn" type="button">Buscar</button>' +
        '</div>' +
        '<div class="detail" id="ex-ddd-resultado">Estado e cidades de ' +
          'cada código de área do Brasil.</div>' +
        credito("Fonte: BrasilAPI.") +
      '</section>' +

      /* 19 · dias úteis (fica nas Consultas p/ equilibrar a grade) */
      '<section class="card">' +
        '<div class="label">Dias úteis restantes</div>' +
        '<div class="big" id="ex-uteis-mes">—</div>' +
        '<div class="detail" id="ex-uteis-detalhe">contando…</div>' +
        credito("Cálculo local: fins de semana e feriados nacionais (BrasilAPI).") +
      '</section>' +

      /* 14b · bancos / Pix */
      '<section class="card wide">' +
        '<div class="label">Bancos e Pix — códigos</div>' +
        '<div class="campos"><label>Buscar instituição' +
          '<input id="ex-banco-input" type="text" autocomplete="off" ' +
            'placeholder="Nome ou código — ex.: nubank, 260, caixa" ' +
            'aria-label="Buscar banco por nome ou código">' +
        '</label></div>' +
        '<ul class="lista" id="ex-banco-lista">' +
          '<li class="detail">Digite para buscar entre as instituições ' +
          'do país: código do banco (COMPE) e ISPB, o identificador da ' +
          'instituição no Pix.</li></ul>' +
        credito("Fonte: BrasilAPI, a partir da lista de instituições do Banco Central.") +
      '</section>' +
    '</div>' +

    /* 15 · outras loterias */
    '<h3 class="sub">Outras loterias</h3>' +
    '<div class="grid" id="ex-loterias">' +
      cartaoLoteria("lotofacil", "Lotofácil") +
      cartaoLoteria("quina", "Quina") +
      cartaoLoteria("timemania", "Timemania") +
    '</div>' +

    /* 16–18 · Brasil oficial */
    '<h3 class="sub">Brasil oficial</h3>' +
    '<div class="grid">' +
      '<section class="card wide">' +
        '<div class="label">Câmara dos Deputados — proposições recentes</div>' +
        '<ul class="lista" id="ex-camara-lista">' +
          '<li class="detail">buscando as proposições mais recentes…</li></ul>' +
        credito("Fonte: Dados Abertos da Câmara dos Deputados.") +
      '</section>' +
      '<section class="card wide">' +
        '<div class="label">Senado — matérias recentes</div>' +
        '<ul class="lista" id="ex-senado-lista">' +
          '<li class="detail">buscando as matérias mais recentes…</li></ul>' +
        credito("Fonte: Dados Abertos do Senado Federal.") +
      '</section>' +
      '<section class="card wide">' +
        '<div class="label">Sua cidade em números</div>' +
        '<div class="big" id="ex-cidade-nome" style="font-size:26px">—</div>' +
        '<div class="detail" id="ex-cidade-detalhe">Com a sua localização, ' +
          'mostro o município e a população estimada pelo IBGE. A posição ' +
          'fica só no seu aparelho.</div>' +
        '<button id="ex-cidade-btn" type="button" class="secundario" ' +
          'style="margin-left:0">Usar minha localização</button>' +
        credito("Fontes: IBGE (população estimada) e OpenStreetMap/Nominatim (município).") +
      '</section>' +
    '</div>';
    ctx.secao.insertAdjacentHTML("beforeend", html);
  }

  function cartaoLoteria(chave, nome) {
    return '<section class="card">' +
      '<div class="label">' + esc(nome) + '</div>' +
      '<div id="ex-lot-' + chave + '-dezenas" style="display:flex;gap:6px;' +
        'flex-wrap:wrap;margin-top:12px"></div>' +
      '<div class="detail" id="ex-lot-' + chave + '-detalhe">' +
        'buscando o último resultado…</div>' +
      credito("Fonte: Caixa, via robô diário do Ares.") +
    '</section>';
  }

  /* ---------------- 13 · CNPJ ---------------- */
  function mascaraCnpj(v) {
    var d = String(v).replace(/\D/g, "").slice(0, 14), out = d;
    if (d.length > 12) out = d.slice(0,2)+"."+d.slice(2,5)+"."+d.slice(5,8)+"/"+d.slice(8,12)+"-"+d.slice(12);
    else if (d.length > 8) out = d.slice(0,2)+"."+d.slice(2,5)+"."+d.slice(5,8)+"/"+d.slice(8);
    else if (d.length > 5) out = d.slice(0,2)+"."+d.slice(2,5)+"."+d.slice(5);
    else if (d.length > 2) out = d.slice(0,2)+"."+d.slice(2);
    return out;
  }
  async function consultarCnpj() {
    var input = $("ex-cnpj-input"), saida = $("ex-cnpj-resultado");
    var digitos = input.value.replace(/\D/g, "");
    if (digitos.length !== 14) {
      saida.textContent = "Digite um CNPJ com 14 números — ex.: 00.000.000/0001-91.";
      return;
    }
    saida.textContent = "consultando…";
    try {
      var d = await ctx.buscarJSON(BRASILAPI + "/cnpj/v1/" + digitos, 15000);
      if (!d || !d.razao_social) throw new Error("sem dados");
      var linhas = [];
      linhas.push("<strong>" + esc(titulo(d.razao_social)) + "</strong>");
      if (d.nome_fantasia &&
          semAcento(d.nome_fantasia) !== semAcento(d.razao_social)) {
        linhas.push("Nome fantasia: " + esc(titulo(d.nome_fantasia)));
      }
      var situacao = d.descricao_situacao_cadastral || "";
      if (situacao) {
        linhas.push("Situação: " + esc(titulo(situacao)) +
          (d.descricao_identificador_matriz_filial
            ? " · " + esc(titulo(d.descricao_identificador_matriz_filial)) : ""));
      }
      if (d.data_inicio_atividade) {
        linhas.push("Aberta em " + esc(dataBR(d.data_inicio_atividade)));
      }
      if (d.municipio || d.uf) {
        linhas.push("Sede: " + esc(titulo(d.municipio || "")) +
          (d.uf ? " · " + esc(d.uf) : ""));
      }
      if (d.cnae_fiscal_descricao) {
        linhas.push("Atividade principal: " + esc(d.cnae_fiscal_descricao));
      }
      var capital = numero(d.capital_social);
      if (capital != null && capital > 0) {
        linhas.push("Capital social: " + esc(ctx.brl(capital)));
      }
      saida.innerHTML = linhas.join("<br>");
    } catch (e) {
      saida.textContent = "Não consegui consultar esse CNPJ agora. " +
        "Confira os números e tente de novo em instantes.";
    }
  }

  /* ---------------- 14 · DDD e bancos ---------------- */
  async function consultarDdd() {
    var input = $("ex-ddd-input"), saida = $("ex-ddd-resultado");
    var ddd = input.value.replace(/\D/g, "");
    if (ddd.length !== 2) {
      saida.textContent = "Digite um DDD com 2 números — ex.: 11.";
      return;
    }
    saida.textContent = "buscando…";
    try {
      var d = await ctx.buscarJSON(BRASILAPI + "/ddd/v1/" + ddd, 12000);
      var cidades = Array.isArray(d && d.cities) ? d.cities.slice() : [];
      if (!d || !d.state || !cidades.length) throw new Error("sem dados");
      cidades.sort(function (a, b) { return String(a).localeCompare(String(b), "pt-BR"); });
      var primeiras = cidades.slice(0, 8).map(titulo);
      saida.innerHTML = "<strong>DDD " + esc(ddd) + " · " + esc(d.state) +
        "</strong> — " + cidades.length +
        (cidades.length === 1 ? " cidade" : " cidades") + ":<br>" +
        esc(primeiras.join(", ")) +
        (cidades.length > primeiras.length
          ? " e mais " + (cidades.length - primeiras.length) + "." : ".");
    } catch (e) {
      saida.textContent = "Não achei esse DDD agora — confira o código " +
        "e tente de novo em instantes.";
    }
  }

  function carregarBancos() {
    /* A lista completa tem ~250 KB (474 instituições): só baixa no
       primeiro uso do cartão, nunca ao abrir a aba. */
    if (!bancosCache) {
      bancosCache = ctx.buscarJSON(BRASILAPI + "/banks/v1", 20000)
        .then(function (d) { return Array.isArray(d) ? d : null; })
        .catch(function () { bancosCache = null; return null; });
    }
    return bancosCache;
  }
  async function buscarBanco() {
    var termo = semAcento($("ex-banco-input").value);
    var lista = $("ex-banco-lista");
    if (termo.length < 2) {
      lista.innerHTML = '<li class="detail">Digite pelo menos 2 letras ' +
        'ou o código do banco.</li>';
      return;
    }
    lista.innerHTML = '<li class="detail">buscando instituições…</li>';
    var bancos = await carregarBancos();
    if (semAcento($("ex-banco-input").value) !== termo) return; // já mudou
    if (!bancos) {
      lista.innerHTML = '<li class="detail">Não consegui baixar a lista ' +
        'de instituições agora. Tente de novo em instantes.</li>';
      return;
    }
    var apelidos = { nubank: "nu pagamentos", nu: "nu pagamentos" };
    var termoBusca = apelidos[termo] || termo;
    var achados = bancos.filter(function (b) {
      if (!b) return false;
      var codigo = b.code == null ? "" : String(b.code);
      return semAcento(b.fullName || b.name).indexOf(termoBusca) >= 0 ||
             semAcento(b.name).indexOf(termoBusca) >= 0 ||
             codigo === termo || codigo.replace(/^0+/, "") === termo.replace(/^0+/, "") ||
             String(b.ispb || "") === termo;
    }).slice(0, 8);
    if (!achados.length) {
      lista.innerHTML = '<li class="detail">Nenhuma instituição encontrada ' +
        'para “' + esc($("ex-banco-input").value.trim()) + '”.</li>';
      return;
    }
    lista.innerHTML = achados.map(function (b) {
      var codigo = b.code == null ? "—" : String(b.code).padStart(3, "0");
      return "<li><strong>" + esc(b.fullName || b.name || "—") + "</strong>" +
        '<br><span class="fonte">código ' + esc(codigo) +
        " · ISPB " + esc(b.ispb || "—") + "</span></li>";
    }).join("");
  }

  /* ---------------- 15 · outras loterias (robô) ---------------- */
  function bolinha(n) {
    var texto = String(n).padStart(2, "0");
    return '<span style="display:inline-flex;align-items:center;' +
      'justify-content:center;width:34px;height:34px;border-radius:50%;' +
      'border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.06);' +
      'color:#fff;font-weight:700;font-size:14px;' +
      'font-variant-numeric:tabular-nums">' + esc(texto) + "</span>";
  }
  async function carregarLoterias() {
    var robo = null;
    try { robo = await ctx.buscarRobo(); } catch (e) { robo = null; }
    var loterias = (robo && robo.loterias) || {};
    [["lotofacil", "Lotofácil"], ["quina", "Quina"],
     ["timemania", "Timemania"]].forEach(function (par) {
      var chave = par[0], d = loterias[chave];
      var dezenasEl = $("ex-lot-" + chave + "-dezenas");
      var detalheEl = $("ex-lot-" + chave + "-detalhe");
      if (!detalheEl || !dezenasEl) return; /* card fora no enxugamento */
      if (!d || !Array.isArray(d.dezenas) || !d.dezenas.length) {
        detalheEl.textContent = "Resultado ainda não chegou pelo robô " +
          "diário — volta na próxima atualização.";
        return;
      }
      dezenasEl.innerHTML = d.dezenas.map(bolinha).join("");
      var partes = [];
      if (d.concurso != null) partes.push("Concurso " + esc(d.concurso));
      if (d.data) partes.push(esc(dataBR(d.data)));
      if (d.time) partes.push("Time do coração: " + esc(d.time));
      var premio = d.premio_proximo != null ? d.premio_proximo
                 : d.premio_estimado;
      if (premio != null && premio !== "") {
        var valor = numero(premio);
        partes.push("próximo prêmio " +
          esc(valor != null ? ctx.brl(valor) : String(premio)));
      }
      detalheEl.innerHTML = partes.join(" · ");
    });
  }

  /* ---------------- 16 · Câmara ---------------- */
  function ementaCurta(texto, max) {
    var t = String(texto == null ? "" : texto).replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, max - 1).trim() + "…" : t;
  }
  async function carregarCamara() {
    var lista = $("ex-camara-lista");
    try {
      var d = await ctx.buscarJSON(
        "https://dadosabertos.camara.leg.br/api/v2/proposicoes" +
        "?itens=5&ordem=DESC&ordenarPor=id", 15000);
      var itens = (d && Array.isArray(d.dados)) ? d.dados : [];
      if (!itens.length) throw new Error("vazio");
      lista.innerHTML = itens.map(function (p) {
        var tituloItem = [p.siglaTipo, p.numero && p.ano
          ? p.numero + "/" + p.ano : p.numero].filter(Boolean).join(" ");
        var id = String(p.id == null ? "" : p.id);
        var cabeca = /^\d+$/.test(id)
          ? linkOficial("https://www.camara.leg.br/proposicoesWeb/" +
              "fichadetramitacao?idProposicao=" + id, tituloItem || "Proposição")
          : "<strong>" + esc(tituloItem || "Proposição") + "</strong>";
        return "<li>" + cabeca +
          (p.dataApresentacao
            ? ' <span class="fonte">' + esc(dataBR(p.dataApresentacao)) + "</span>"
            : "") +
          (p.ementa ? "<br>" + esc(ementaCurta(p.ementa, 170)) : "") +
          "</li>";
      }).join("");
    } catch (e) {
      lista.innerHTML = '<li class="detail">Não consegui buscar as ' +
        'proposições agora. Veja direto nos ' +
        linkOficial("https://dadosabertos.camara.leg.br",
          "Dados Abertos da Câmara") + ".</li>";
    }
  }

  /* ---------------- 17 · Senado ---------------- */
  function listaSenado(d) {
    var materias = d && d.PesquisaBasicaMateria &&
                   d.PesquisaBasicaMateria.Materias &&
                   d.PesquisaBasicaMateria.Materias.Materia;
    if (!materias) return [];
    return Array.isArray(materias) ? materias : [materias];
  }
  function itemSenado(m) {
    var idf = (m && m.IdentificacaoMateria) || m || {};
    var basicos = (m && m.DadosBasicosMateria) || {};
    return {
      codigo: String(idf.CodigoMateria == null ? "" : idf.CodigoMateria),
      titulo: idf.DescricaoIdentificacaoMateria ||
        [idf.SiglaSubtipoMateria || idf.SiglaMateria,
         idf.NumeroMateria && idf.AnoMateria
           ? idf.NumeroMateria + "/" + idf.AnoMateria : idf.NumeroMateria]
          .filter(Boolean).join(" "),
      ementa: basicos.EmentaMateria || idf.EmentaMateria || "",
      data: basicos.DataApresentacao || idf.DataApresentacao || ""
    };
  }
  async function carregarSenado() {
    var lista = $("ex-senado-lista");
    function yyyymmdd(data) {
      return data.getFullYear() +
        String(data.getMonth() + 1).padStart(2, "0") +
        String(data.getDate()).padStart(2, "0");
    }
    var hoje = new Date();
    var inicio = new Date(hoje.getTime() - 90 * 864e5);
    var base = "https://legis.senado.leg.br/dadosabertos/materia/pesquisa/lista.json";
    try {
      var d = await ctx.buscarJSON(base + "?sigla=PL" +
        "&dataInicioApresentacao=" + yyyymmdd(inicio) +
        "&dataFimApresentacao=" + yyyymmdd(hoje), 20000);
      var itens = listaSenado(d).map(itemSenado)
        .filter(function (i) { return i.titulo; });
      if (!itens.length) { // recesso longo: cai para o ano corrente
        d = await ctx.buscarJSON(base + "?sigla=PL&ano=" +
          hoje.getFullYear(), 20000);
        itens = listaSenado(d).map(itemSenado)
          .filter(function (i) { return i.titulo; });
      }
      if (!itens.length) throw new Error("vazio");
      itens.sort(function (a, b) {
        return String(b.data).localeCompare(String(a.data));
      });
      lista.innerHTML = itens.slice(0, 5).map(function (i) {
        var cabeca = /^\d+$/.test(i.codigo)
          ? linkOficial("https://www25.senado.leg.br/web/atividade/" +
              "materias/-/materia/" + i.codigo, i.titulo)
          : "<strong>" + esc(i.titulo) + "</strong>";
        return "<li>" + cabeca +
          (i.data ? ' <span class="fonte">' + esc(dataBR(i.data)) + "</span>" : "") +
          (i.ementa ? "<br>" + esc(ementaCurta(i.ementa, 170)) : "") +
          "</li>";
      }).join("");
    } catch (e) {
      lista.innerHTML = '<li class="detail">Não consegui buscar as ' +
        'matérias agora. Veja direto nos ' +
        linkOficial("https://legis.senado.leg.br/dadosabertos",
          "Dados Abertos do Senado") + ".</li>";
    }
  }

  /* ---------------- 18 · sua cidade em números ---------------- */
  async function codigoIbge(nome, uf, extratags) {
    var direto = extratags && extratags["IBGE:GEOCODIGO"];
    if (direto && /^\d{7}$/.test(String(direto))) return String(direto);
    if (!uf) return null;
    try {
      var lista = await ctx.buscarJSON(
        BRASILAPI + "/ibge/municipios/v1/" + encodeURIComponent(uf), 15000);
      if (!Array.isArray(lista)) return null;
      var alvo = semAcento(nome);
      var achado = lista.find(function (m) {
        return m && semAcento(m.nome) === alvo;
      });
      return achado && /^\d{7}$/.test(String(achado.codigo_ibge))
        ? String(achado.codigo_ibge) : null;
    } catch (e) { return null; }
  }
  async function dadosCidade(lat, lon) {
    var rev = await ctx.buscarJSON(
      "https://nominatim.openstreetmap.org/reverse?format=jsonv2" +
      "&lat=" + encodeURIComponent(lat) + "&lon=" + encodeURIComponent(lon) +
      "&zoom=10&addressdetails=1&extratags=1&accept-language=pt-BR", 15000);
    var end = (rev && rev.address) || {};
    if (end.country_code && end.country_code !== "br") {
      return { fora: true, pais: end.country || "" };
    }
    var nome = end.municipality || end.city || end.town || end.village ||
               (rev && rev.name) || "";
    if (!nome) throw new Error("sem município");
    var uf = "";
    var iso = end["ISO3166-2-lvl4"] || "";
    if (/^BR-[A-Z]{2}$/.test(iso)) uf = iso.slice(3);
    var codigo = await codigoIbge(nome, uf, rev.extratags);
    var resultado = { nome: nome, uf: uf, estado: end.state || "",
                      codigo: codigo, populacao: null, anoPop: null,
                      mesorregiao: "", regiao: "" };
    if (codigo) {
      var buscas = [
        ctx.buscarJSON("https://servicodados.ibge.gov.br/api/v1/localidades" +
          "/municipios/" + codigo, 15000).catch(function () { return null; }),
        ctx.buscarJSON("https://servicodados.ibge.gov.br/api/v3/agregados" +
          "/6579/periodos/-1/variaveis/9324?localidades=N6[" + codigo + "]",
          15000).catch(function () { return null; })
      ];
      var respostas = await Promise.all(buscas);
      var loc = respostas[0], pop = respostas[1];
      if (loc && loc.nome) {
        resultado.nome = loc.nome;
        var micro = loc.microrregiao || {};
        var meso = micro.mesorregiao || {};
        resultado.mesorregiao = meso.nome || "";
        var ufObj = meso.UF || {};
        if (ufObj.sigla) resultado.uf = ufObj.sigla;
        if (ufObj.nome) resultado.estado = ufObj.nome;
        if (ufObj.regiao && ufObj.regiao.nome) resultado.regiao = ufObj.regiao.nome;
      }
      try {
        var serie = pop[0].resultados[0].series[0].serie;
        var anos = Object.keys(serie).sort();
        var ultimo = anos[anos.length - 1];
        var valor = numero(serie[ultimo]);
        if (valor != null) { resultado.populacao = valor; resultado.anoPop = ultimo; }
      } catch (e) { /* população é opcional no cartão */ }
    }
    return resultado;
  }
  async function mostrarCidade(pos) {
    if (!pos || !isFinite(pos.latitude) || !isFinite(pos.longitude)) return;
    var nomeEl = $("ex-cidade-nome"), detalheEl = $("ex-cidade-detalhe");
    var chave = pos.latitude.toFixed(2) + "," + pos.longitude.toFixed(2);
    if (!cidadeCache[chave]) {
      cidadeCache[chave] = dadosCidade(pos.latitude, pos.longitude)
        .catch(function (e) { delete cidadeCache[chave]; throw e; });
    }
    detalheEl.textContent = "descobrindo seu município…";
    try {
      var d = await cidadeCache[chave];
      if (d.fora) {
        nomeEl.textContent = "Fora do Brasil";
        detalheEl.textContent = "Sua posição parece estar em " +
          (d.pais || "outro país") + " — este cartão usa dados do IBGE, " +
          "só para municípios brasileiros.";
        return;
      }
      nomeEl.textContent = d.nome + (d.uf ? " · " + d.uf : "");
      var partes = [];
      if (d.populacao != null) {
        partes.push("População estimada: " +
          d.populacao.toLocaleString("pt-BR") + " habitantes" +
          (d.anoPop ? " (" + d.anoPop + ", IBGE)" : ""));
      } else {
        partes.push("Não consegui a população estimada agora.");
      }
      if (d.mesorregiao) partes.push("Mesorregião de " + d.mesorregiao);
      if (d.estado && d.regiao) {
        partes.push(d.estado + ", região " + d.regiao);
      } else if (d.estado) partes.push(d.estado);
      if (d.codigo) partes.push("código IBGE " + d.codigo);
      detalheEl.textContent = partes.join(" · ") + ".";
    } catch (e) {
      detalheEl.textContent = "Não consegui identificar seu município " +
        "agora. Tente de novo em instantes.";
    }
  }

  /* ---------------- 19 · dias úteis restantes ---------------- */
  function feriadosDoAno(ano) {
    if (!feriadosCache[ano]) {
      feriadosCache[ano] = ctx.buscarJSON(
        BRASILAPI + "/feriados/v1/" + ano, 12000)
        .then(function (d) {
          if (!Array.isArray(d)) return null;
          return d.filter(function (f) {
            return f && /^\d{4}-\d{2}-\d{2}$/.test(f.date || "");
          });
        })
        .catch(function () { return null; });
    }
    return feriadosCache[ano];
  }
  function chaveData(data) {
    return data.getFullYear() + "-" +
      String(data.getMonth() + 1).padStart(2, "0") + "-" +
      String(data.getDate()).padStart(2, "0");
  }
  async function carregarUteis() {
    var mesEl = $("ex-uteis-mes"), detalheEl = $("ex-uteis-detalhe");
    var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    var ano = hoje.getFullYear();
    var feriados = await feriadosDoAno(ano);
    var comFeriados = !!feriados;
    var mapa = {};
    (feriados || []).forEach(function (f) { mapa[f.date] = f.name || "feriado"; });
    /* próximo dia útil pode cair no ano seguinte (fim de dezembro) */
    var precisaProximoAno = hoje.getMonth() === 11 && hoje.getDate() >= 24;
    if (precisaProximoAno) {
      var seguintes = await feriadosDoAno(ano + 1);
      if (seguintes) {
        seguintes.forEach(function (f) { mapa[f.date] = f.name || "feriado"; });
      } else comFeriados = false;
    }
    function util(data) {
      var dia = data.getDay();
      return dia !== 0 && dia !== 6 && !mapa[chaveData(data)];
    }
    function contar(inicio, fim) { // inclusive nos dois extremos
      var total = 0, d = new Date(inicio);
      while (d <= fim) { if (util(d)) total++; d.setDate(d.getDate() + 1); }
      return total;
    }
    var fimMes = new Date(ano, hoje.getMonth() + 1, 0);
    var fimAno = new Date(ano, 11, 31);
    var noMes = contar(hoje, fimMes);
    var noAno = contar(hoje, fimAno);
    var nomeMes = hoje.toLocaleDateString("pt-BR", { month: "long" });
    mesEl.textContent = noMes + (noMes === 1 ? " dia útil" : " dias úteis");
    var partes = ["restantes em " + nomeMes +
      (util(hoje) ? " (contando hoje)" : "") +
      " · " + noAno + " até o fim de " + ano + "."];
    if (!util(hoje)) {
      var proximo = new Date(hoje);
      do { proximo.setDate(proximo.getDate() + 1); } while (!util(proximo));
      var motivo = mapa[chaveData(hoje)]
        ? "Hoje é feriado (" + mapa[chaveData(hoje)] + "). "
        : "Hoje é fim de semana. ";
      partes.push(motivo + "Próximo dia útil: " +
        proximo.toLocaleDateString("pt-BR",
          { weekday: "long", day: "numeric", month: "long" }) + ".");
    }
    if (!comFeriados) {
      partes.push("Sem a lista de feriados agora: contagem só com " +
        "fins de semana.");
    }
    detalheEl.textContent = partes.join(" ");
  }

  /* ---------------- entrada ---------------- */
  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    construir();

    $("ex-cnpj-input").addEventListener("input", function (e) {
      e.target.value = mascaraCnpj(e.target.value);
    });
    $("ex-cnpj-input").addEventListener("keydown", function (e) {
      if (e.key === "Enter") consultarCnpj();
    });
    $("ex-cnpj-btn").addEventListener("click", consultarCnpj);

    $("ex-ddd-input").addEventListener("input", function (e) {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 2);
    });
    $("ex-ddd-input").addEventListener("keydown", function (e) {
      if (e.key === "Enter") consultarDdd();
    });
    $("ex-ddd-btn").addEventListener("click", consultarDdd);

    var relogioBanco = null;
    $("ex-banco-input").addEventListener("input", function () {
      clearTimeout(relogioBanco);
      relogioBanco = setTimeout(buscarBanco, 250);
    });

    $("ex-cidade-btn").addEventListener("click", function () {
      $("ex-cidade-detalhe").textContent =
        "aguardando a permissão de localização…";
      ctx.pedirLocalizacao();
    });
    if (typeof ctx.aoLocalizar === "function") {
      ctx.aoLocalizar(function (pos) { mostrarCidade(pos); });
    }
    var posicao = null;
    try { posicao = ctx.getPosicao(); } catch (e) { posicao = null; }
    if (posicao) mostrarCidade(posicao);

    /* buscas automáticas da aba (cada uma falha sozinha) */
    carregarLoterias();
    carregarCamara();
    carregarSenado();
    carregarUteis();
  }

  window.AresAbaBrasil = { iniciar: iniciar };
})();
