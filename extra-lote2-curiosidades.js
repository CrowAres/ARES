/* ===============================================================
   Ares — Lote 2, aba Curiosidades: piada em português (JokeAPI)
   + anti-tédio local, Open Food Facts (código/nome), quiz de
   bandeiras e capitais (dataset local, bandeiras via flagcdn)
   e drink do dia (TheCocktailDB, rótulo em inglês, guardado
   por dia no aparelho).
   Prévias: compacto essencial; .completo oculto expande via
   window.AresPrevia.registrar se existir, senão botão local.
   CSP connect-src novos: https://v2.jokeapi.dev
   https://world.openfoodfacts.org https://www.thecocktaildb.com
   (img-src https: já cobre flagcdn e fotos de produto/drink)
   ================================================================= */
(function () {
  "use strict";
  if (window.AresExtraLote2Curiosidades) return;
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
  /* ---------- piada em português + anti-tédio ---------- */
  var ANTI_TEDIO = [
    "Aprenda a dizer “obrigado” em 5 línguas diferentes.",
    "Desenhe sua casa de memória, com todos os cômodos.",
    "Escolha um país no mapa e descubra a capital, a moeda e um prato típico.",
    "Faça 20 agachamentos ou suba e desça uma escada 5 vezes.",
    "Escreva uma lista de 10 músicas que marcaram sua vida e por quê.",
    "Tente equilibrar uma colher no nariz por 30 segundos.",
    "Procure o objeto mais antigo da sua casa e imagine a história dele.",
    "Aprenda um truque de cartas simples num vídeo de 3 minutos.",
    "Monte uma playlist de 15 minutos só com músicas de um ano específico.",
    "Desafie-se: quantas capitais brasileiras você lista em 1 minuto?",
    "Fotografe 5 coisas vermelhas perto de você, compondo como um artista.",
    "Leia o primeiro capítulo de um livro em domínio público na Biblioteca do Ares.",
    "Tente escrever seu nome com a mão não dominante, caprichando.",
    "Descubra qual era a música nº 1 no dia em que você nasceu.",
    "Faça uma xícara de algo quente e beba sem olhar para nenhuma tela.",
    "Aprenda os nomes de 5 constelações e tente achá-las hoje à noite."
  ];
  function cardPiada(g) {
    var r = card(g, "Piada do momento", true);
    function novaPiada() {
      r.big.textContent = "buscando uma boa…";
      ctx.buscarJSON("https://v2.jokeapi.dev/joke/Any?lang=pt" +
        "&blacklistFlags=nsfw,religious,political,racist,sexist,explicit", 12000)
        .then(function (d) {
          if (d.error) throw new Error("sem piada");
          if (d.type === "twopart") {
            r.big.textContent = d.setup;
            r.detail.textContent = d.delivery;
          } else {
            r.big.textContent = d.joke;
            r.detail.textContent = "JokeAPI, em português";
          }
        }).catch(function () {
          r.big.textContent = "Fiquei sem piada agora";
          r.detail.textContent = "A fonte de piadas não respondeu — o anti-tédio abaixo salva.";
        });
    }
    novaPiada();
    var btn = el("button", "secundario", "Outra piada");
    btn.type = "button"; btn.style.marginLeft = "0";
    btn.addEventListener("click", novaPiada);
    r.acao.appendChild(btn);
    r.aoExpandir(function () {
      r.completo.innerHTML = '<div class="detail"><strong>Anti-tédio:</strong> ' +
        '<span data-ideia></span></div>';
      var span = r.completo.querySelector("[data-ideia]");
      function ideia() {
        span.textContent = ANTI_TEDIO[Math.floor(Math.random() * ANTI_TEDIO.length)];
      }
      ideia();
      var b = el("button", null, "Outra ideia");
      b.type = "button";
      b.addEventListener("click", ideia);
      r.completo.appendChild(b);
    });
    return r;
  }

  /* ---------- Open Food Facts: código de barras ou nome ---------- */
  function cardComida(g) {
    var r = card(g, "O que tem nesse produto?", true);
    r.big.textContent = "Consulte um alimento";
    r.detail.textContent = "Pelo código de barras ou pelo nome · Open Food Facts";
    function mostrarProduto(p, codigo) {
      var nutri = (p.nutriscore_grade || "").toUpperCase();
      r.big.textContent = p.product_name || "Produto sem nome cadastrado";
      r.detail.textContent = [p.brands, nutri ? "Nutri-Score " + nutri : ""]
        .filter(Boolean).join(" · ");
      r.completo.innerHTML =
        (p.image_front_small_url
          ? '<img loading="lazy" alt="" style="max-height:160px;border-radius:12px" src="' +
            esc(urlSegura(p.image_front_small_url)) + '">' : "") +
        lista([
          nutri ? "Nutri-Score: <strong>" + esc(nutri) + "</strong> " +
            "(A = melhor perfil nutricional, E = pior)" : "",
          p.nova_group ? "Processamento (NOVA): <strong>" + esc(p.nova_group) +
            "</strong> de 4" + (p.nova_group >= 4 ? " — ultraprocessado" : "") : "",
          p.quantity ? "Quantidade: <strong>" + esc(p.quantity) + "</strong>" : "",
          p.allergens ? "Alergênicos: <strong>" +
            esc(String(p.allergens).replace(/en:/g, "").replace(/,/g, ", ")) +
            "</strong>" : "",
          p.ingredients_text ? "Ingredientes: " + esc(p.ingredients_text.slice(0, 300)) : ""
        ].filter(Boolean)) +
        '<div class="detail">Dados colaborativos do Open Food Facts — ' +
        "confira sempre o rótulo físico. " +
        link("https://world.openfoodfacts.org/product/" + encodeURIComponent(codigo),
          "Ver ficha completa") + "</div>";
    }
    busca(r, "Código de barras ou nome — ex.: 7891000100103 ou leite condensado",
      "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando…</div>';
      var digitos = v.replace(/\D/g, "");
      var campos = "product_name,brands,nutriscore_grade,nova_group,quantity," +
        "allergens,ingredients_text,image_front_small_url,code";
      if (digitos.length >= 8 && digitos === v.replace(/[\s-]/g, "")) {
        ctx.buscarJSON("https://world.openfoodfacts.org/api/v2/product/" +
          digitos + ".json?fields=" + campos, 15000).then(function (d) {
          if (!d.product) {
            r.big.textContent = "Produto não cadastrado";
            r.completo.innerHTML = '<div class="detail">Esse código ainda não está no ' +
              "Open Food Facts. Dá para cadastrá-lo pelo app deles e ajudar a base.</div>";
            return;
          }
          mostrarProduto(d.product, digitos);
        }).catch(function () {
          r.completo.innerHTML = '<div class="detail">Não consegui consultar agora.</div>';
        });
      } else {
        ctx.buscarJSON("https://world.openfoodfacts.org/cgi/search.pl" +
          "?search_terms=" + encodeURIComponent(v) +
          "&search_simple=1&action=process&json=1&page_size=6&fields=" + campos,
          20000).then(function (d) {
          var produtos = (d.products || []).filter(function (p) {
            return p.product_name;
          });
          if (!produtos.length) {
            r.completo.innerHTML = '<div class="detail">Nada encontrado para “' +
              esc(v) + "”.</div>";
            return;
          }
          mostrarProduto(produtos[0], produtos[0].code || "");
          if (produtos.length > 1) {
            r.completo.innerHTML += '<div class="detail"><strong>Outros resultados:</strong></div>' +
              lista(produtos.slice(1).map(function (p) {
                return link("https://world.openfoodfacts.org/product/" +
                  encodeURIComponent(p.code || ""), p.product_name) +
                  (p.brands ? ' <span class="fonte">' + esc(p.brands) + "</span>" : "");
              }));
          }
        }).catch(function () {
          r.completo.innerHTML = '<div class="detail">Não consegui buscar agora.</div>';
        });
      }
    });
    return r;
  }

  /* ---------- quiz de bandeiras e capitais (dataset local) ---------- */
  var PAISES = [
    ["Brasil","Brasília","br"],["Argentina","Buenos Aires","ar"],
    ["Chile","Santiago","cl"],["Peru","Lima","pe"],["Colômbia","Bogotá","co"],
    ["México","Cidade do México","mx"],["Estados Unidos","Washington","us"],
    ["Canadá","Ottawa","ca"],["Portugal","Lisboa","pt"],["Espanha","Madri","es"],
    ["França","Paris","fr"],["Itália","Roma","it"],["Alemanha","Berlim","de"],
    ["Reino Unido","Londres","gb"],["Irlanda","Dublin","ie"],
    ["Holanda","Amsterdã","nl"],["Suécia","Estocolmo","se"],
    ["Noruega","Oslo","no"],["Finlândia","Helsinque","fi"],
    ["Grécia","Atenas","gr"],["Turquia","Ancara","tr"],["Egito","Cairo","eg"],
    ["Nigéria","Abuja","ng"],["África do Sul","Pretória","za"],
    ["Angola","Luanda","ao"],["Moçambique","Maputo","mz"],
    ["Japão","Tóquio","jp"],["China","Pequim","cn"],["Índia","Nova Délhi","in"],
    ["Coreia do Sul","Seul","kr"],["Tailândia","Bangkok","th"],
    ["Austrália","Camberra","au"],["Nova Zelândia","Wellington","nz"],
    ["Rússia","Moscou","ru"],["Ucrânia","Kiev","ua"],["Polônia","Varsóvia","pl"]
  ];
  function embaralhar(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function cardQuizMundo(g) {
    var r = card(g, "Quiz: bandeiras e capitais", true);
    var pontos = 0, total = 0;
    r.big.textContent = PAISES.length + " países no jogo";
    r.detail.textContent = "Toque para expandir e jogar.";
    function pergunta() {
      var certo = PAISES[Math.floor(Math.random() * PAISES.length)];
      var modoBandeira = Math.random() < 0.5;
      var resposta = modoBandeira ? certo[0] : certo[1];
      var opcoes = embaralhar(PAISES.filter(function (p) { return p !== certo; }))
        .slice(0, 3).map(function (p) { return modoBandeira ? p[0] : p[1]; });
      opcoes = embaralhar(opcoes.concat([resposta]));
      r.completo.innerHTML = "";
      if (modoBandeira) {
        r.completo.innerHTML =
          '<img loading="lazy" alt="Bandeira para identificar" ' +
          'style="width:160px;border-radius:10px;border:1px solid var(--borda)" src="' +
          esc(urlSegura("https://flagcdn.com/w320/" + certo[2] + ".png")) + '">' +
          '<div class="detail"><strong>De qual país é esta bandeira?</strong></div>';
      } else {
        r.completo.innerHTML = '<div class="detail"><strong>Qual é a capital de ' +
          esc(certo[0]) + "?</strong></div>";
      }
      var caixa = el("div");
      opcoes.forEach(function (op) {
        var b = el("button", "secundario", esc(op));
        b.type = "button"; b.style.margin = "8px 8px 0 0";
        b.addEventListener("click", function () {
          total++;
          var acertou = op === resposta;
          if (acertou) pontos++;
          r.big.textContent = "Placar: " + pontos + "/" + total;
          r.detail.textContent = acertou ? "Acertou." :
            "Era " + resposta + (modoBandeira
              ? " (capital: " + certo[1] + ")."
              : " — capital de " + certo[0] + ".");
          caixa.querySelectorAll("button").forEach(function (x) {
            x.disabled = true;
            if (x.textContent === resposta) x.style.borderColor = "var(--vermelho)";
          });
          var prox = el("button", null, "Próxima pergunta");
          prox.type = "button";
          prox.addEventListener("click", pergunta);
          r.completo.appendChild(prox);
        });
        caixa.appendChild(b);
      });
      r.completo.appendChild(caixa);
    }
    r.aoExpandir(pergunta);
    return r;
  }

  /* ---------- drink do dia (TheCocktailDB, rótulo em inglês) ---------- */
  function cardDrink(g) {
    var r = card(g, "Drink do dia", false);
    var hoje = new Date().toISOString().slice(0, 10);
    function desenhar(drink) {
      r.big.textContent = drink.strDrink;
      r.detail.textContent = [drink.strCategory, drink.strAlcoholic,
        drink.strGlass].filter(Boolean).join(" · ") +
        " · receita em inglês (TheCocktailDB)";
      var ingredientes = [];
      for (var i = 1; i <= 15; i++) {
        var nome = drink["strIngredient" + i];
        if (!nome) continue;
        var medida = drink["strMeasure" + i];
        ingredientes.push((medida ? esc(medida.trim()) + " " : "") + esc(nome));
      }
      r.completo.innerHTML =
        (drink.strDrinkThumb
          ? '<img class="foto" loading="lazy" alt="" src="' +
            esc(urlSegura(drink.strDrinkThumb + "/preview")) + '">' : "") +
        lista(ingredientes) +
        '<div class="detail">' + esc(drink.strInstructions || "") + "</div>" +
        '<div class="detail">Nomes e medidas como na fonte, em inglês. ' +
        "Beba com moderação — e versão sem álcool quase sempre funciona " +
        "trocando a base por suco ou refrigerante.</div>";
      var b = el("button", "secundario", "Sortear outro");
      b.type = "button"; b.style.marginLeft = "0";
      b.addEventListener("click", function () { buscar(true); });
      r.completo.appendChild(b);
    }
    function buscar(forcar) {
      if (!forcar) {
        try {
          var salvo = JSON.parse(localStorage.getItem("ares-drink-dia") || "null");
          if (salvo && salvo.data === hoje && salvo.drink) {
            desenhar(salvo.drink); return;
          }
        } catch (e) {}
      }
      r.big.textContent = "buscando…";
      ctx.buscarJSON("https://www.thecocktaildb.com/api/json/v1/1/random.php", 12000)
        .then(function (d) {
          var drink = d.drinks && d.drinks[0];
          if (!drink) throw new Error("vazio");
          try {
            localStorage.setItem("ares-drink-dia",
              JSON.stringify({ data: hoje, drink: drink }));
          } catch (e) {}
          desenhar(drink);
        }).catch(function () {
          falha(r, "Não consegui sortear o drink de hoje.",
            "https://www.thecocktaildb.com", "TheCocktailDB");
        });
    }
    buscar(false);
    return r;
  }

  function montar() {
    var g1 = sub("Para distrair");
    cardPiada(g1);
    cardQuizMundo(g1);
    var g2 = sub("Comer e beber");
    cardComida(g2);
    cardDrink(g2);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "Piada do momento", aba: "curiosidades",
          sinonimos: ["piada", "humor", "anti-tédio", "tédio", "rir"] },
        { titulo: "Quiz: bandeiras e capitais", aba: "curiosidades",
          sinonimos: ["quiz", "bandeiras", "capitais", "países", "jogo", "geografia"] },
        { titulo: "O que tem nesse produto?", aba: "curiosidades",
          sinonimos: ["alimento", "código de barras", "nutri-score", "rótulo",
            "open food facts", "ultraprocessado"] },
        { titulo: "Drink do dia", aba: "curiosidades",
          sinonimos: ["drink", "coquetel", "receita", "bebida"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Curiosidades = { iniciar: iniciar };
})();
