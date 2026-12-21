/* ===============================================================
   Ares — Lote 5 (relay com chave grátis), aba Cultura:
   TMDB (onde assistir no Brasil), OMDb (ficha IMDb/RT/Metacritic),
   RAWG (busca de jogos), letra de música (trecho curto + link,
   nunca a letra inteira), receitas em português (Wikilivros) e
   shows perto (Ticketmaster, cobertura BR parcial).
   Tudo pelo relay próprio (ares-relay.crowares.workers.dev, já no
   CSP) — nenhum domínio novo de connect-src. Chaves ficam só em
   secrets do Worker (TMDB_KEY, OMDB_KEY, RAWG_KEY,
   TICKETMASTER_KEY); sem secret o relay responde 503 e o card
   mostra "aguardando chave" com link de cadastro.
   Prévias: título + dado principal visíveis; pesado em
   .completo[data-previa="oculto"], registrado via
   (ctx.previa||window.AresPrevia).registrar se existir, senão
   botão local; busca cara só ao expandir/buscar.
   =============================================================== */
(function () {
  "use strict";
  if (window.AresExtraLote5Cultura) return;
  var RELAY = "https://ares-relay.crowares.workers.dev";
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
  function card(g, rotulo, largo, sinonimos) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">buscando…</div>' +
      '<div class="detail"></div><div class="acao"></div>' +
      '<div class="completo" data-previa="oculto"></div>';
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
    var mecanismo = (ctx && ctx.previa) || window.AresPrevia;
    if (mecanismo && typeof mecanismo.registrar === "function") {
      try { mecanismo.registrar(s, { aoExpandir: expandir }); }
      catch (e) { botao(); }
    } else { r.completo.hidden = true; botao(); }
    r.mostrar = function () {
      var m = (ctx && ctx.previa) || window.AresPrevia;
      if (m && typeof m.expandir === "function") {
        try { m.expandir(s); expandir(); return; } catch (e) {}
      }
      r.completo.hidden = false;
      if (r.botao) r.botao.textContent = "Recolher";
      expandir();
    };
    catalogo.push({ titulo: rotulo, aba: ctx.categoria || "cultura",
      sinonimos: sinonimos || [] });
    return r;
  }
  function link(url, txt) {
    var u = urlSegura(url);
    if (!u || u === "#") return esc(txt);
    return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' +
      esc(txt) + "</a>";
  }
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function num(v, casas) {
    if (v == null || !isFinite(v)) return "—";
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function eh503(e) { return /503/.test(String(e && e.message || e)); }
  function aguardandoChave(r, nome, urlCadastro) {
    r.big.textContent = "Aguardando chave";
    r.detail.textContent = "Falta a chave grátis do " + nome +
      " no relay do Ares.";
    r.completo.innerHTML = '<div class="detail">Este card já está ' +
      "pronto, mas a fonte exige uma chave gratuita guardada só no " +
      "servidor do Ares (nunca no aplicativo). Assim que a chave for " +
      "cadastrada, ele passa a funcionar sozinho. Cadastro oficial: " +
      link(urlCadastro, urlCadastro.replace(/^https:\/\//, "")) + "</div>";
  }
  function falhaBusca(r, msg, url, txt) {
    r.completo.innerHTML = '<div class="detail">' + esc(msg) +
      (url ? " " + link(url, txt || "Abrir fonte oficial") : "") + "</div>";
  }
  function busca(r, placeholder, rotuloBtn, cb) {
    var linha = el("div", "linha-busca");
    var inp = el("input"); inp.type = "text"; inp.placeholder = placeholder;
    inp.setAttribute("aria-label", placeholder);
    var b = el("button", null, esc(rotuloBtn)); b.type = "button";
    function vai() { var v = inp.value.trim(); if (v) cb(v, inp); }
    b.addEventListener("click", vai);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
    linha.appendChild(inp); linha.appendChild(b); r.acao.appendChild(linha);
    return inp;
  }
  function posicao() {
    try {
      var p = ctx.getPosicao && ctx.getPosicao();
      if (!p) return null;
      var lat = Number(p.latitude != null ? p.latitude : p.lat);
      var lon = Number(p.longitude != null ? p.longitude : p.lon);
      if (!isFinite(lat) || !isFinite(lon)) return null;
      return { lat: Math.round(lat * 100) / 100,
               lon: Math.round(lon * 100) / 100 };
    } catch (e) { return null; }
  }

  /* ---------- TMDB: onde assistir no Brasil ---------- */
  function cardTmdb(g) {
    var r = card(g, "Onde assistir no Brasil (TMDB)", true,
      ["onde assistir", "streaming", "filme", "serie", "netflix", "tmdb",
       "catalogo"]);
    r.big.textContent = "Onde tem esse filme?";
    r.detail.textContent = "Busque um filme ou série e veja em quais " +
      "streamings ele está no Brasil.";
    var linha = el("div", "linha-busca");
    var sel = el("select"); sel.setAttribute("aria-label", "Filme ou série");
    sel.innerHTML = '<option value="multi">Filme ou série</option>' +
      '<option value="movie">Só filme</option>' +
      '<option value="tv">Só série</option>';
    var inp = el("input"); inp.type = "text";
    inp.placeholder = "Título — ex.: Duna, Cidade de Deus";
    inp.setAttribute("aria-label", "Título do filme ou série");
    var b = el("button", null, "Buscar"); b.type = "button";
    linha.appendChild(sel); linha.appendChild(inp); linha.appendChild(b);
    r.acao.appendChild(linha);
    function vai() {
      var v = inp.value.trim();
      if (!v) { inp.focus(); return; }
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no TMDB…</div>';
      ctx.buscarJSON(RELAY + "/tmdb?tipo=" + sel.value + "&busca=" +
        encodeURIComponent(v), 30000)
        .then(function (d) {
          var itens = d.resultados || [];
          if (!itens.length) {
            falhaBusca(r, "Nada encontrado para “" + v + "” no TMDB.",
              "https://www.themoviedb.org/search?query=" +
              encodeURIComponent(v), "Buscar no TMDB");
            return;
          }
          function provedores(p) {
            if (!p) return "sem dados de streaming no Brasil";
            var partes = [];
            if (p.assinatura && p.assinatura.length)
              partes.push("assinatura: " + p.assinatura.join(", "));
            if (p.aluguel && p.aluguel.length)
              partes.push("aluguel: " + p.aluguel.join(", "));
            if (p.compra && p.compra.length)
              partes.push("compra: " + p.compra.join(", "));
            return partes.length ? partes.join(" · ")
              : "não está em streaming no Brasil agora";
          }
          r.big.textContent = itens[0].titulo +
            (itens[0].ano ? " (" + itens[0].ano + ")" : "");
          r.detail.textContent = provedores(itens[0].provedoresBR);
          r.completo.innerHTML = lista(itens.map(function (i) {
            var p = i.provedoresBR;
            var titulo = p && p.link ? link(p.link, i.titulo) : esc(i.titulo);
            return (i.poster ? '<img loading="lazy" alt="" src="' +
                esc(urlSegura(i.poster)) + '">' : "") +
              '<span class="texto-item">' + titulo +
              (i.ano ? " (" + esc(i.ano) + ")" : "") +
              (i.nota ? ' <span class="fonte">nota ' + num(i.nota, 1) +
                " no TMDB</span>" : "") +
              "<br><span class=\"fonte\">" +
              esc(provedores(p)) + "</span>" +
              (i.sinopse ? "<br>" + esc(i.sinopse) : "") + "</span>";
          })) + '<div class="detail">Catálogo brasileiro segundo o ' +
            "TMDB (dados de streaming do JustWatch); pode mudar sem aviso.</div>";
        })
        .catch(function (e) {
          if (eh503(e)) {
            aguardandoChave(r, "TMDB",
              "https://www.themoviedb.org/settings/api");
          } else {
            falhaBusca(r, "Não consegui consultar o TMDB agora.",
              "https://www.themoviedb.org/", "Abrir o TMDB");
          }
        });
    }
    b.addEventListener("click", vai);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") vai(); });
    return r;
  }

  /* ---------- OMDb: ficha com notas ---------- */
  function cardOmdb(g) {
    var r = card(g, "Ficha do filme (IMDb · RT · Metacritic)", false,
      ["imdb", "nota do filme", "rotten tomatoes", "metacritic", "omdb",
       "ficha"]);
    r.big.textContent = "Vale a pena assistir?";
    r.detail.textContent = "Notas do IMDb, Rotten Tomatoes e Metacritic " +
      "numa ficha só (título em inglês funciona melhor).";
    busca(r, "Título — ex.: Dune, The Matrix", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando a ficha…</div>';
      ctx.buscarJSON(RELAY + "/omdb?busca=" + encodeURIComponent(v), 30000)
        .then(function (d) {
          r.big.textContent = d.titulo + (d.ano ? " (" + d.ano + ")" : "");
          r.detail.textContent = (d.notas || []).map(function (n) {
            return n.fonte.replace("Internet Movie Database", "IMDb") +
              " " + n.valor;
          }).join(" · ") || "sem notas registradas";
          r.completo.innerHTML =
            (d.poster ? '<img loading="lazy" alt="" style="width:96px;' +
              'border-radius:10px" src="' + esc(urlSegura(d.poster)) + '">' : "") +
            lista([
              d.genero ? "<strong>Gênero:</strong> " + esc(d.genero) : "",
              d.diretor ? "<strong>Direção:</strong> " + esc(d.diretor) : "",
              d.elenco ? "<strong>Elenco:</strong> " + esc(d.elenco) : "",
              d.sinopse ? esc(d.sinopse) : ""
            ].filter(Boolean)) +
            '<div class="detail">Fonte: OMDb' +
            (d.imdb ? " · " + link("https://www.imdb.com/title/" + d.imdb + "/",
              "Ver no IMDb") : "") + "</div>";
        })
        .catch(function (e) {
          if (eh503(e)) {
            aguardandoChave(r, "OMDb", "https://www.omdbapi.com/apikey.aspx");
          } else if (/404/.test(String(e && e.message || e))) {
            falhaBusca(r, "Não achei “" + v + "” — tente o título " +
              "original em inglês.", "https://www.imdb.com/",
              "Buscar no IMDb");
          } else {
            falhaBusca(r, "Não consegui consultar a ficha agora.",
              "https://www.omdbapi.com/", "Abrir o OMDb");
          }
        });
    });
    return r;
  }

  /* ---------- RAWG: busca de jogos ---------- */
  function cardRawg(g) {
    var r = card(g, "Busca de jogos (RAWG)", false,
      ["jogos", "game", "rawg", "metacritic jogo", "plataformas"]);
    r.big.textContent = "Que jogo é esse?";
    r.detail.textContent = "Nota, Metacritic e plataformas pela base RAWG.";
    busca(r, "Jogo — ex.: Zelda, Elden Ring, Hades", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no RAWG…</div>';
      ctx.buscarJSON(RELAY + "/rawg?busca=" + encodeURIComponent(v), 30000)
        .then(function (d) {
          var jogos = d.jogos || [];
          if (!jogos.length) {
            falhaBusca(r, "Nada encontrado para “" + v + "” no RAWG.",
              "https://rawg.io/search?query=" + encodeURIComponent(v),
              "Buscar no RAWG");
            return;
          }
          r.big.textContent = jogos[0].nome;
          r.detail.textContent = [
            jogos[0].metacritic ? "Metacritic " + jogos[0].metacritic : "",
            jogos[0].nota ? "nota " + num(jogos[0].nota, 1) + "/5" : "",
            jogos[0].lancamento ? "lançado em " +
              jogos[0].lancamento.split("-").reverse().join("/") : ""
          ].filter(Boolean).join(" · ");
          r.completo.innerHTML = lista(jogos.map(function (j) {
            var nome = j.slug ? link("https://rawg.io/games/" + j.slug, j.nome)
              : esc(j.nome);
            return (j.imagem ? '<img loading="lazy" alt="" src="' +
                esc(urlSegura(j.imagem)) + '">' : "") +
              '<span class="texto-item">' + nome +
              "<br><span class=\"fonte\">" +
              esc([j.metacritic ? "Metacritic " + j.metacritic : "",
                (j.generos || []).join(", "),
                (j.plataformas || []).join(" · ")].filter(Boolean)
                .join(" · ")) + "</span></span>";
          })) + '<div class="detail">Fonte: RAWG (base de jogos da comunidade).</div>';
        })
        .catch(function (e) {
          if (eh503(e)) {
            aguardandoChave(r, "RAWG", "https://rawg.io/apidocs");
          } else {
            falhaBusca(r, "Não consegui consultar o RAWG agora.",
              "https://rawg.io/", "Abrir o RAWG");
          }
        });
    });
    return r;
  }

  /* ---------- letra de música: trecho curto + link ---------- */
  function cardLetra(g) {
    var r = card(g, "Letra de música (trecho)", false,
      ["letra", "lyrics", "musica", "cantar"]);
    r.big.textContent = "Como começa essa música?";
    r.detail.textContent = "Trecho curto para identificar a música e link " +
      "para a letra completa em fonte licenciada.";
    var linha = el("div", "linha-busca");
    var inpArtista = el("input"); inpArtista.type = "text";
    inpArtista.placeholder = "Artista — ex.: Legião Urbana";
    inpArtista.setAttribute("aria-label", "Artista");
    var inpMusica = el("input"); inpMusica.type = "text";
    inpMusica.placeholder = "Música — ex.: Tempo Perdido";
    inpMusica.setAttribute("aria-label", "Nome da música");
    var b = el("button", null, "Buscar"); b.type = "button";
    linha.appendChild(inpArtista); linha.appendChild(inpMusica);
    linha.appendChild(b); r.acao.appendChild(linha);
    function vai() {
      var artista = inpArtista.value.trim(), musica = inpMusica.value.trim();
      if (!artista || !musica) return;
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando o trecho…</div>';
      ctx.buscarJSON(RELAY + "/letra?artista=" +
        encodeURIComponent(artista) + "&musica=" +
        encodeURIComponent(musica), 30000)
        .then(function (d) {
          r.big.textContent = d.musica;
          r.detail.textContent = d.artista + " · trecho inicial";
          r.completo.innerHTML =
            '<div class="detail" style="white-space:pre-line;font-size:15px">' +
            esc(d.trecho) + "</div>" +
            '<div class="detail">' + esc(d.aviso || "") + " " +
            link(d.linkBusca, "Letra completa (buscar no Genius)") +
            "</div>";
        })
        .catch(function (e) {
          if (/404/.test(String(e && e.message || e))) {
            falhaBusca(r, "Não achei essa letra — confira artista e " +
              "título (sem acento às vezes ajuda).",
              "https://genius.com/search?q=" +
              encodeURIComponent(artista + " " + musica),
              "Buscar no Genius");
          } else {
            falhaBusca(r, "Não consegui buscar a letra agora.",
              "https://genius.com/", "Abrir o Genius");
          }
        });
    }
    b.addEventListener("click", vai);
    [inpArtista, inpMusica].forEach(function (inp) {
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") vai();
      });
    });
    return r;
  }

  /* ---------- receitas em português (Wikilivros) ---------- */
  function cardReceitas(g) {
    var r = card(g, "Receitas em português (Wikilivros)", true,
      ["receita", "cozinhar", "bolo", "wikilivros", "ingredientes"]);
    r.big.textContent = "O que vamos cozinhar?";
    r.detail.textContent = "Livro de receitas livre do Wikilivros, em português.";
    busca(r, "Receita — ex.: bolo de cenoura, feijoada", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando receitas…</div>';
      ctx.buscarJSON(RELAY + "/receitas?busca=" + encodeURIComponent(v), 30000)
        .then(function (d) {
          var receitas = d.receitas || [];
          if (!receitas.length) {
            falhaBusca(r, "Nada encontrado para “" + v + "” no Livro " +
              "de receitas.", "https://pt.wikibooks.org/wiki/Livro_de_receitas",
              "Abrir o Livro de receitas");
            return;
          }
          r.big.textContent = receitas[0].nome;
          r.detail.textContent = receitas.length +
            " receitas encontradas · toque numa para ler";
          r.completo.innerHTML = lista(receitas.map(function (rec, i) {
            return '<button type="button" class="secundario" data-receita="' +
              i + '" style="margin-left:0">' + esc(rec.nome) + "</button>" +
              (rec.trecho ? "<br><span class=\"fonte\">" +
                esc(rec.trecho) + "</span>" : "");
          })) + '<div class="detail" data-texto-receita></div>';
          var caixa = r.completo.querySelector("[data-texto-receita]");
          r.completo.querySelectorAll("[data-receita]").forEach(function (btn) {
            btn.addEventListener("click", function () {
              var rec = receitas[Number(btn.getAttribute("data-receita"))];
              caixa.innerHTML = "abrindo a receita…";
              ctx.buscarJSON(RELAY + "/receitas?titulo=" +
                encodeURIComponent(rec.titulo), 30000)
                .then(function (d2) {
                  r.big.textContent = d2.nome;
                  caixa.innerHTML =
                    '<div style="white-space:pre-line">' +
                    esc(d2.texto) + "</div>" +
                    '<div class="detail">Fonte: Wikilivros (texto livre, ' +
                    "CC BY-SA). " + link(d2.link, "Ver no Wikilivros") +
                    "</div>";
                })
                .catch(function () {
                  caixa.innerHTML = "Não consegui abrir agora. " +
                    link(rec.link, "Ler no Wikilivros");
                });
            });
          });
        })
        .catch(function () {
          falhaBusca(r, "Não consegui buscar receitas agora.",
            "https://pt.wikibooks.org/wiki/Livro_de_receitas",
            "Livro de receitas do Wikilivros");
        });
    });
    return r;
  }

  /* ---------- shows perto (Ticketmaster) ---------- */
  function cardShows(g) {
    var r = card(g, "Shows perto de você (Ticketmaster)", true,
      ["shows", "concerto", "ticketmaster", "ingressos", "agenda"]);
    r.big.textContent = "Shows por perto";
    r.detail.textContent = "Agenda da Ticketmaster no Brasil — cobertura " +
      "parcial: nem todo show entra aqui.";
    busca(r, "Cidade — ex.: São Paulo, Rio de Janeiro", "Buscar",
      function (v) { mostrar(RELAY + "/shows?cidade=" +
        encodeURIComponent(v)); });
    var linha = el("div", "linha-busca");
    var b = el("button", "secundario", "Usar minha localização");
    b.type = "button"; b.style.marginLeft = "0";
    linha.appendChild(b); r.acao.appendChild(linha);
    function mostrar(url) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando shows…</div>';
      ctx.buscarJSON(url, 30000)
        .then(function (d) {
          var eventos = d.eventos || [];
          if (!eventos.length) {
            r.big.textContent = "Nenhum show encontrado";
            r.detail.textContent = "A Ticketmaster cobre só parte dos " +
              "shows no Brasil.";
            falhaBusca(r, "Nada na agenda da Ticketmaster para esse " +
              "lugar agora — isso não quer dizer que não haja shows.",
              "https://www.ticketmaster.com.br/", "Ticketmaster Brasil");
            return;
          }
          var primeiro = eventos[0];
          r.big.textContent = primeiro.nome;
          r.detail.textContent = [
            primeiro.data ? primeiro.data.split("-").reverse().join("/") : "",
            primeiro.local || "", primeiro.cidade || ""
          ].filter(Boolean).join(" · ");
          r.completo.innerHTML = lista(eventos.map(function (e) {
            return (e.imagem ? '<img loading="lazy" alt="" src="' +
                esc(urlSegura(e.imagem)) + '">' : "") +
              '<span class="texto-item">' +
              (e.link ? link(e.link, e.nome) : esc(e.nome)) +
              "<br><span class=\"fonte\">" +
              esc([e.data ? e.data.split("-").reverse().join("/") : "",
                e.hora ? e.hora.slice(0, 5) : "", e.local || "",
                e.cidade || ""].filter(Boolean).join(" · ")) +
              "</span></span>";
          })) + '<div class="detail">Fonte: Ticketmaster. Cobertura ' +
            "parcial no Brasil e ingressos só no site oficial.</div>";
        })
        .catch(function (e) {
          if (eh503(e)) {
            aguardandoChave(r, "Ticketmaster",
              "https://developer.ticketmaster.com/");
          } else {
            falhaBusca(r, "Não consegui consultar a agenda agora.",
              "https://www.ticketmaster.com.br/", "Ticketmaster Brasil");
          }
        });
    }
    b.addEventListener("click", function () {
      var pos = posicao();
      if (pos) {
        mostrar(RELAY + "/shows?lat=" + pos.lat + "&lon=" + pos.lon +
          "&raioKm=50");
        return;
      }
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">aguardando a ' +
        "localização… se o navegador pedir permissão, aceite. " +
        "Ela é arredondada (~1 km) antes de sair do aparelho.</div>";
      if (ctx.pedirLocalizacao) ctx.pedirLocalizacao();
    });
    if (ctx.aoLocalizar) {
      ctx.aoLocalizar(function () {
        var pos = posicao();
        if (pos && r._feito) {
          mostrar(RELAY + "/shows?lat=" + pos.lat + "&lon=" + pos.lon +
            "&raioKm=50");
        }
      });
    }
    return r;
  }

  function montar() {
    var g1 = sub("Filmes, séries e jogos");
    cardTmdb(g1);
    cardOmdb(g1);
    cardRawg(g1);
    var g2 = sub("Música, cozinha e agenda");
    cardLetra(g2);
    cardReceitas(g2);
    cardShows(g2);
    var catalogoAlvo = (ctx && ctx.catalogo) || window.AresCatalogo;
    if (catalogoAlvo && catalogoAlvo.registrar) {
      try { catalogoAlvo.registrar(catalogo); } catch (e) {}
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx;
    esc = ctx.esc || esc; urlSegura = ctx.urlSegura || urlSegura;
    montar();
  }
  window.AresExtraLote5Cultura = { iniciar: iniciar };
})();
