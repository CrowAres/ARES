/* ===============================================================
   Ares — Lote 2, aba Cultura: séries de hoje (TVmaze), Deezer,
   Epic grátis, Steam promoções, cinema em domínio público
   (Internet Archive), podcasts BR (iTunes), discografia
   (MusicBrainz), mangá (MangaDex), dicionário/etimologia e
   perfil Chess.com.
   Deezer, Epic, Steam e MangaDex não têm CORS: desde o Lote 5
   os cards leem pelo relay próprio (rotas fechadas /deezer /epic
   /steam /mangadex, testadas ao vivo); se o relay falhar, degradam
   com link oficial. Os demais têm CORS liberado.
   Prévias: compacto essencial; .completo oculto expande via
   window.AresPrevia.registrar se existir, senão botão local;
   a lista de cinema só carrega na 1ª expansão.
   CSP connect-src novos: https://api.chess.com
   https://pt.wiktionary.org https://musicbrainz.org
   https://itunes.apple.com (api.deezer.com, Epic, Steam e
   api.mangadex.org não são mais chamados direto: podem sair do
   connect-src; o relay já está liberado)
   (api.tvmaze.com, archive.org e api.dicionario-aberto.net
   já liberados; img-src/media-src https: já cobrem capas/prévias)
   ================================================================= */
(function () {
  "use strict";
  if (window.AresExtraLote2Cultura) return;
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
  var RELAY = "https://ares-relay.crowares.workers.dev";
  /* Fontes sem CORS (Deezer, Epic, Steam, MangaDex) leem pelo relay;
     se ele falhar, aviso honesto + link oficial. */
  function degradado(r, nome, url, txt) {
    r.big.textContent = "Veja direto no " + nome;
    r.detail.textContent = "Não consegui ler pelo relay do Ares agora.";
    r.completo.innerHTML = '<div class="detail">Tentei ler os dados do ' + esc(nome) +
      " pelo relay do Ares, mas a fonte não respondeu agora. " +
      "O caminho oficial continua aberto: " + link(url, txt) + "</div>";
  }

  /* ---------- séries de hoje (TVmaze) ---------- */
  function cardSeries(g) {
    var r = card(g, "Séries com episódio hoje", true);
    var hoje = new Date();
    var data = hoje.getFullYear() + "-" +
      String(hoje.getMonth() + 1).padStart(2, "0") + "-" +
      String(hoje.getDate()).padStart(2, "0");
    ctx.buscarJSON("https://api.tvmaze.com/schedule/web?date=" + data, 20000)
      .then(function (d) {
        var vistos = {}, episodios = [];
        (d || []).forEach(function (ep) {
          var show = ep._embedded && ep._embedded.show;
          if (!show || vistos[show.id]) return;
          vistos[show.id] = true;
          episodios.push({ ep: ep, show: show,
            nota: (show.rating && show.rating.average) || 0 });
        });
        episodios.sort(function (a, b) { return b.nota - a.nota; });
        var top = episodios.slice(0, 8);
        if (!top.length) throw new Error("vazio");
        r.big.textContent = top[0].show.name;
        r.detail.textContent = "episódio novo hoje" +
          (top[0].nota ? " · nota " + num(top[0].nota, 1) + " no TVmaze" : "") +
          " · " + episodios.length + " séries com episódio hoje no mundo";
        r.completo.innerHTML = lista(top.map(function (x) {
          var img = x.show.image && (x.show.image.medium || x.show.image.original);
          var canal = (x.show.webChannel && x.show.webChannel.name) ||
            (x.show.network && x.show.network.name) || "";
          return (img ? '<img loading="lazy" alt="" src="' + esc(urlSegura(img)) + '">' : "") +
            '<span class="texto-item">' + link(x.show.url, x.show.name) +
            ' <span class="fonte">T' + esc(x.ep.season) + "E" + esc(x.ep.number) +
            (canal ? " · " + esc(canal) : "") +
            (x.nota ? " · nota " + num(x.nota, 1) : "") + "</span></span>";
        }), true) + '<div class="detail">Estreias de streaming do mundo todo hoje, ' +
          "ordenadas pela nota do TVmaze. Horários e catálogo variam por país.</div>";
      }).catch(function () {
        falha(r, "Não consegui ler a grade de séries de hoje.",
          "https://www.tvmaze.com/calendar", "Calendário do TVmaze");
      });
    return r;
  }

  /* ---------- Deezer: busca + prévia de 30s ---------- */
  function cardDeezer(g) {
    var r = card(g, "Música no Deezer", true);
    r.big.textContent = "Busque uma música";
    r.detail.textContent = "Busca e prévia de 30 segundos pelo relay do Ares.";
    busca(r, "Música ou artista — ex.: Legião Urbana", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no Deezer…</div>';
      ctx.buscarJSON(RELAY + "/deezer?busca=" +
        encodeURIComponent(v), 20000).then(function (d) {
        var faixas = d.faixas || [];
        if (!faixas.length) {
          r.completo.innerHTML = '<div class="detail">Nada encontrado para “' +
            esc(v) + "”.</div>";
          return;
        }
        r.big.textContent = faixas[0].titulo;
        r.detail.textContent = faixas[0].artista || "";
        r.completo.innerHTML = lista(faixas.map(function (f) {
          return (f.capa ? '<img loading="lazy" alt="" src="' + esc(urlSegura(f.capa)) + '">' : "") +
            '<span class="texto-item">' + link(f.link, f.titulo) +
            '<br><span class="fonte">' + esc(f.artista || "") +
            (f.album ? " · " + esc(f.album) : "") + "</span></span>" +
            (f.previa ? '<audio controls preload="none" src="' +
              esc(urlSegura(f.previa)) + '"></audio>' : "");
        }), true);
      }).catch(function () {
        degradado(r, "Deezer",
          "https://www.deezer.com/search/" + encodeURIComponent(v),
          "Buscar “" + v + "” no Deezer");
      });
    });
    return r;
  }

  /* ---------- Epic: jogos grátis da semana ---------- */
  function cardEpic(g) {
    var r = card(g, "Grátis na Epic esta semana", false);
    ctx.buscarJSON(RELAY + "/epic", 20000)
      .then(function (d) {
        var gratis = d.jogos || [];
        if (!gratis.length) {
          r.big.textContent = "Nada grátis no momento";
          r.detail.textContent = "A Epic troca os jogos grátis toda quinta-feira.";
          r.completo.innerHTML = '<div class="detail">' +
            link("https://store.epicgames.com/pt-BR/free-games",
              "Ver a página de jogos grátis") + "</div>";
          return;
        }
        r.big.textContent = gratis.map(function (e) { return e.titulo; }).join(" · ");
        r.detail.textContent = "Grátis para resgatar e ficar para sempre · Epic Games";
        r.completo.innerHTML = lista(gratis.map(function (e) {
          var comeca = e.comeca && new Date(e.comeca) > new Date();
          var nome = e.slug
            ? link("https://store.epicgames.com/pt-BR/p/" + e.slug, e.titulo)
            : esc(e.titulo);
          return nome +
            ' <span class="fonte">' + (comeca
              ? "grátis a partir de " +
                esc(new Date(e.comeca).toLocaleDateString("pt-BR"))
              : e.termina ? "resgate até " +
                esc(new Date(e.termina).toLocaleDateString("pt-BR")) : "") +
            "</span>";
        })) + '<div class="detail">Resgatou, é seu para sempre — mesmo sem baixar agora. ' +
          link("https://store.epicgames.com/pt-BR/free-games",
            "Página de jogos grátis") + "</div>";
      }).catch(function () {
        degradado(r, "Epic Games",
          "https://store.epicgames.com/pt-BR/free-games",
          "Jogos grátis da semana na Epic");
      });
    return r;
  }

  /* ---------- Steam: promoções ---------- */
  function cardSteam(g) {
    var r = card(g, "Promoções na Steam", false);
    ctx.buscarJSON(RELAY + "/steam", 20000).then(function (d) {
      var top = (d.jogos || []).slice(0, 6);
      if (!top.length) throw new Error("vazio");
      r.big.textContent = top[0].nome + " −" + top[0].desconto + "%";
      r.detail.textContent = "Maior destaque em promoção agora · Steam (preços em reais)";
      r.completo.innerHTML = lista(top.map(function (j) {
        return (j.imagem
          ? '<img loading="lazy" alt="" src="' + esc(urlSegura(j.imagem)) + '">' : "") +
          '<span class="texto-item">' +
          link("https://store.steampowered.com/app/" + j.id, j.nome) +
          '<br><span class="fonte">−' + esc(j.desconto) + "% · " +
          esc(ctx.brl(j.precoFinal / 100)) + " (era " +
          esc(ctx.brl(j.precoOriginal / 100)) + ")</span></span>";
      }), true);
    }).catch(function () {
      degradado(r, "Steam", "https://store.steampowered.com/specials",
        "Promoções atuais na Steam");
    });
    return r;
  }

  /* ---------- Chess.com: perfil e ratings ---------- */
  function cardChess(g) {
    var r = card(g, "Perfil no Chess.com", false);
    r.big.textContent = "Veja um jogador";
    r.detail.textContent = "Ratings de blitz, rápidas e diárias pelo nome de usuário.";
    busca(r, "Usuário do Chess.com — ex.: hikaru", "Buscar", function (v) {
      var usuario = v.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no Chess.com…</div>';
      Promise.all([
        ctx.buscarJSON("https://api.chess.com/pub/player/" + usuario, 12000),
        ctx.buscarJSON("https://api.chess.com/pub/player/" + usuario + "/stats", 12000)
          .catch(function () { return {}; })
      ]).then(function (res) {
        var perfil = res[0], stats = res[1];
        function rating(chave) {
          var s = stats[chave];
          return s && s.last ? s.last.rating : null;
        }
        var blitz = rating("chess_blitz"), rapidas = rating("chess_rapid");
        r.big.textContent = (perfil.title ? perfil.title + " " : "") +
          (perfil.name || perfil.username);
        r.detail.textContent = [blitz ? "blitz " + blitz : "",
          rapidas ? "rápidas " + rapidas : ""].filter(Boolean).join(" · ") ||
          "sem partidas ranqueadas recentes";
        var modalidades = [["chess_blitz", "Blitz"], ["chess_rapid", "Rápidas"],
          ["chess_bullet", "Bullet"], ["chess_daily", "Diárias"]];
        r.completo.innerHTML =
          (perfil.avatar ? '<img loading="lazy" alt="" style="width:64px;height:64px;' +
            'border-radius:14px" src="' + esc(urlSegura(perfil.avatar)) + '">' : "") +
          lista(modalidades.map(function (m) {
            var s = stats[m[0]];
            if (!s || !s.last) return "";
            var rec = s.record || {};
            return "<strong>" + esc(m[1]) + "</strong>: " + esc(s.last.rating) +
              (s.best ? " (recorde " + esc(s.best.rating) + ")" : "") +
              ' <span class="fonte">' + esc(rec.win || 0) + "V · " +
              esc(rec.draw || 0) + "E · " + esc(rec.loss || 0) + "D</span>";
          }).filter(Boolean).concat([
            perfil.followers != null ? "Seguidores: <strong>" +
              num(perfil.followers) + "</strong>" : "",
            perfil.joined ? "No Chess.com desde <strong>" +
              new Date(perfil.joined * 1000).getFullYear() + "</strong>" : ""
          ].filter(Boolean))) +
          '<div class="detail">' + link(perfil.url, "Ver perfil completo") + "</div>";
      }).catch(function () {
        r.big.textContent = "Jogador não encontrado";
        r.completo.innerHTML = '<div class="detail">Confira o nome de usuário ' +
          "(é o que aparece no endereço do perfil).</div>";
      });
    });
    return r;
  }

  /* ---------- dicionário e etimologia ---------- */
  function limparXml(xml) {
    var defs = [];
    var re = /<def>([\s\S]*?)<\/def>/g, m;
    while ((m = re.exec(xml)) !== null) {
      var texto = m[1].replace(/<[^>]+>/g, "").replace(/_/g, "").trim();
      texto.split(/\n+/).forEach(function (linha) {
        linha = linha.trim();
        if (linha) defs.push(linha);
      });
    }
    return defs;
  }
  function cardDicionario(g) {
    var r = card(g, "Dicionário e etimologia", true);
    r.big.textContent = "O que significa…?";
    r.detail.textContent = "Definição do Dicionário Aberto e origem da palavra no Wikcionário.";
    busca(r, "Palavra — ex.: aurora, saudade, abacaxi", "Buscar", function (v) {
      var palavra = v.trim().toLowerCase();
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando…</div>';
      Promise.all([
        ctx.buscarJSON("https://api.dicionario-aberto.net/word/" +
          encodeURIComponent(palavra), 12000).catch(function () { return null; }),
        ctx.buscarJSON("https://pt.wiktionary.org/w/api.php?action=query" +
          "&prop=extracts&explaintext=1&format=json&origin=*&titles=" +
          encodeURIComponent(palavra), 12000).catch(function () { return null; })
      ]).then(function (res) {
        var defs = [];
        if (Array.isArray(res[0])) {
          res[0].forEach(function (entrada) {
            if (entrada.xml) defs = defs.concat(limparXml(entrada.xml));
          });
        }
        var etimologia = "";
        try {
          var paginas = res[1].query.pages;
          var extrato = paginas[Object.keys(paginas)[0]].extract || "";
          var trecho = extrato.split(/==\s*Etimologia\s*==/i)[1];
          if (trecho) {
            etimologia = trecho.split(/==/)[0].replace(/\s+/g, " ").trim().slice(0, 400);
          }
        } catch (e) {}
        if (!defs.length && !etimologia) {
          r.big.textContent = "Palavra não encontrada";
          r.completo.innerHTML = '<div class="detail">Não achei “' + esc(palavra) +
            "” no Dicionário Aberto nem no Wikcionário. Confira a grafia " +
            "(verbos no infinitivo funcionam melhor).</div>";
          return;
        }
        r.big.textContent = palavra;
        r.detail.textContent = defs.length ? defs[0].slice(0, 110) : "etimologia abaixo";
        r.completo.innerHTML =
          (defs.length ? lista(defs.slice(0, 6).map(function (d) { return esc(d); })) : "") +
          (etimologia ? '<div class="detail"><strong>Origem:</strong> ' +
            esc(etimologia) + "</div>" : "") +
          '<div class="detail">' +
          link("https://dicionario-aberto.net/search/" + encodeURIComponent(palavra),
            "Dicionário Aberto") + " · " +
          link("https://pt.wiktionary.org/wiki/" + encodeURIComponent(palavra),
            "Wikcionário") + "</div>";
      });
    });
    return r;
  }

  /* ---------- mangá (MangaDex: metadados + link legal) ---------- */
  function cardManga(g) {
    var r = card(g, "Mangá no MangaDex", false);
    r.big.textContent = "Busque um mangá";
    r.detail.textContent = "Metadados e link para ler na fonte legal.";
    busca(r, "Título — ex.: Berserk, One Piece", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no MangaDex…</div>';
      ctx.buscarJSON(RELAY + "/mangadex?busca=" +
        encodeURIComponent(v), 20000)
        .then(function (d) {
          var itens = d.mangas || [];
          if (!itens.length) {
            r.completo.innerHTML = '<div class="detail">Nada encontrado para “' +
              esc(v) + "”.</div>";
            return;
          }
          r.big.textContent = itens[0].titulo;
          r.detail.textContent = "resultado mais seguido · MangaDex";
          r.completo.innerHTML = lista(itens.map(function (m) {
            var status = { ongoing: "em andamento", completed: "completo",
              hiatus: "em pausa", cancelled: "cancelado" }[m.status] ||
              m.status || "";
            return (m.capa ? '<img loading="lazy" alt="" src="' + esc(urlSegura(m.capa)) + '">' : "") +
              '<span class="texto-item">' +
              link("https://mangadex.org/title/" + m.id, m.titulo) +
              '<br><span class="fonte">' + esc(status) +
              (m.ano ? " · " + esc(m.ano) : "") +
              "</span></span>";
          }), true) +
            '<div class="detail">Leitura no site oficial do MangaDex, ' +
            "onde os capítulos são publicados pelos grupos tradutores.</div>";
        }).catch(function () {
          degradado(r, "MangaDex",
            "https://mangadex.org/search?q=" + encodeURIComponent(v),
            "Buscar “" + v + "” no MangaDex");
        });
    });
    return r;
  }

  /* ---------- discografia (MusicBrainz) ---------- */
  function cardDiscografia(g) {
    var r = card(g, "Discografia (MusicBrainz)", false);
    r.big.textContent = "Álbuns de quem?";
    r.detail.textContent = "Discografia oficial pela base aberta MusicBrainz.";
    busca(r, "Artista ou banda — ex.: Legião Urbana", "Buscar", function (v) {
      r.mostrar();
      r.completo.innerHTML = '<div class="detail">buscando no MusicBrainz…</div>';
      ctx.buscarJSON("https://musicbrainz.org/ws/2/release-group/?query=" +
        encodeURIComponent('artist:"' + v + '" AND primarytype:album') +
        "&fmt=json&limit=25", 20000).then(function (d) {
        var albuns = (d["release-groups"] || []).filter(function (a) {
          return !a["secondary-types"] || !a["secondary-types"].length;
        }).sort(function (a, b) {
          return String(a["first-release-date"] || "9999")
            .localeCompare(String(b["first-release-date"] || "9999"));
        });
        if (!albuns.length) {
          r.completo.innerHTML = '<div class="detail">Não achei álbuns de “' + esc(v) +
            "” no MusicBrainz. Confira a grafia do nome.</div>";
          return;
        }
        r.big.textContent = albuns.length + " álbuns";
        r.detail.textContent = "de " + v + ", em ordem de lançamento";
        r.completo.innerHTML = lista(albuns.slice(0, 15).map(function (a) {
          var ano = (a["first-release-date"] || "").slice(0, 4);
          return (ano ? "<strong>" + esc(ano) + "</strong> · " : "") +
            link("https://musicbrainz.org/release-group/" + a.id, a.title);
        })) + '<div class="detail">Base aberta mantida pela comunidade (MusicBrainz); ' +
          "coletâneas e ao vivo ficam de fora desta lista.</div>";
      }).catch(function () {
        r.completo.innerHTML = '<div class="detail">O MusicBrainz está ocupado agora ' +
          "(ele limita consultas em sequência) — tente de novo em alguns segundos, ou " +
          link("https://musicbrainz.org/search?query=" + encodeURIComponent(v) +
            "&type=artist", "busque direto lá") + ".</div>";
      });
    });
    return r;
  }

  /* ---------- podcasts brasileiros (iTunes Search) ---------- */
  function cardPodcasts(g) {
    var r = card(g, "Podcasts para conhecer", true);
    function mostrar(termo, titulo) {
      return ctx.buscarJSON("https://itunes.apple.com/search?term=" +
        encodeURIComponent(termo) + "&media=podcast&country=BR&limit=8", 15000)
        .then(function (d) {
          var itens = d.results || [];
          if (!itens.length) throw new Error("vazio");
          r.big.textContent = itens[0].collectionName;
          r.detail.textContent = titulo + " · catálogo brasileiro";
          r.completo.innerHTML = lista(itens.map(function (p) {
            return (p.artworkUrl100
              ? '<img loading="lazy" alt="" src="' + esc(urlSegura(p.artworkUrl100)) + '">' : "") +
              '<span class="texto-item">' +
              link(p.collectionViewUrl, p.collectionName) +
              '<br><span class="fonte">' + esc(p.artistName || "") +
              (p.primaryGenreName ? " · " + esc(p.primaryGenreName) : "") +
              (p.trackCount ? " · " + esc(p.trackCount) + " episódios" : "") +
              "</span></span>";
          }), true);
        });
    }
    mostrar("brasil história", "Podcasts brasileiros em destaque").catch(function () {
      falha(r, "Não consegui carregar os podcasts agora.",
        "https://podcasts.apple.com/br", "Apple Podcasts Brasil");
    });
    busca(r, "Buscar podcast — ex.: ciência, futebol, true crime", "Buscar",
      function (v) {
        r.mostrar();
        r.completo.innerHTML = '<div class="detail">buscando…</div>';
        mostrar(v, "Resultados para “" + v + "”").catch(function () {
          r.completo.innerHTML = '<div class="detail">Nada encontrado para “' +
            esc(v) + "”.</div>";
        });
      });
    return r;
  }

  /* ---------- cinema em domínio público (Internet Archive) ---------- */
  function cardCinema(g) {
    var r = card(g, "Cinema em domínio público", true);
    r.big.textContent = "Clássicos para assistir de graça";
    r.detail.textContent = "Filmes antigos do Internet Archive, legalmente gratuitos.";
    r.aoExpandir(function () {
      r.completo.innerHTML = '<div class="detail">buscando no Internet Archive…</div>';
      var q = "collection:feature_films AND year:[1900 TO 1959]";
      ctx.buscarJSON("https://archive.org/advancedsearch.php?q=" +
        encodeURIComponent(q) +
        "&fl[]=identifier&fl[]=title&fl[]=year&fl[]=downloads" +
        "&sort[]=downloads+desc&rows=16&output=json", 20000).then(function (d) {
        var docs = (d.response.docs || []).filter(function (f) {
          return !/sex|adult|nude|erotic/i.test(f.title || "");
        }).slice(0, 8);
        if (!docs.length) throw new Error("vazio");
        r.big.textContent = docs[0].title + (docs[0].year ? " (" + docs[0].year + ")" : "");
        r.detail.textContent = "O mais baixado da coleção · Internet Archive";
        r.completo.innerHTML = lista(docs.map(function (f) {
          return '<img loading="lazy" alt="" src="' + esc(urlSegura(
            "https://archive.org/services/img/" + f.identifier)) + '">' +
            '<span class="texto-item">' +
            link("https://archive.org/details/" + f.identifier, f.title) +
            '<br><span class="fonte">' + esc(f.year || "") +
            (f.downloads ? " · " + num(f.downloads) + " downloads" : "") +
            "</span></span>";
        }), true) +
          '<div class="detail">Assistir/baixar na página do Internet Archive ' +
          "(sem streaming pesado aqui dentro). Nem todo filme antigo é domínio " +
          "público em todo país — a coleção é a curadoria do próprio Archive.</div>";
      }).catch(function () {
        r.completo.innerHTML = '<div class="detail">Não consegui carregar agora. ' +
          link("https://archive.org/details/feature_films",
            "Coleção de filmes do Internet Archive") + "</div>";
      });
    });
    return r;
  }

  function montar() {
    var g1 = sub("Tela e jogos");
    cardSeries(g1);
    cardEpic(g1);
    cardSteam(g1);
    cardCinema(g1);
    var g2 = sub("Música e leitura");
    cardDeezer(g2);
    cardPodcasts(g2);
    cardDiscografia(g2);
    cardManga(g2);
    cardDicionario(g2);
    var g3 = sub("Jogos de tabuleiro");
    cardChess(g3);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      AresCatalogo.registrar([
        { titulo: "Séries com episódio hoje", aba: "cultura",
          sinonimos: ["séries", "tv", "episódio", "streaming", "tvmaze"] },
        { titulo: "Grátis na Epic esta semana", aba: "cultura",
          sinonimos: ["epic", "jogos grátis", "game"] },
        { titulo: "Promoções na Steam", aba: "cultura",
          sinonimos: ["steam", "jogos", "promoção", "desconto"] },
        { titulo: "Cinema em domínio público", aba: "cultura",
          sinonimos: ["cinema", "filmes", "clássicos", "internet archive", "grátis"] },
        { titulo: "Música no Deezer", aba: "cultura",
          sinonimos: ["deezer", "música", "prévia", "ouvir"] },
        { titulo: "Podcasts para conhecer", aba: "cultura",
          sinonimos: ["podcast", "ouvir", "áudio"] },
        { titulo: "Discografia (MusicBrainz)", aba: "cultura",
          sinonimos: ["discografia", "álbuns", "banda", "musicbrainz"] },
        { titulo: "Mangá no MangaDex", aba: "cultura",
          sinonimos: ["mangá", "manga", "mangadex", "quadrinhos"] },
        { titulo: "Dicionário e etimologia", aba: "cultura",
          sinonimos: ["dicionário", "significado", "etimologia", "palavra"] },
        { titulo: "Perfil no Chess.com", aba: "cultura",
          sinonimos: ["xadrez", "chess", "rating", "blitz"] }
      ]);
    }
  }
  function iniciar(novoCtx) {
    if (iniciado || !novoCtx || !novoCtx.secao) return;
    iniciado = true; ctx = novoCtx; esc = ctx.esc; urlSegura = ctx.urlSegura;
    montar();
  }
  window.AresExtraLote2Cultura = { iniciar: iniciar };
})();
