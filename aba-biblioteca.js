/* ================================================================
   Ares — aba Biblioteca: clássicos gratuitos em domínio público
   (Project Gutenberg), para ler dentro do próprio app.

   Leve por desenho:
   - este módulo só baixa ao abrir a aba Biblioteca;
   - a entrada mostra categorias + busca, sem baixar catálogo;
   - catálogo paginado (32 por página) via Gutendex direto do
     navegador (CORS aberto), com o relay do Ares de reserva;
   - o texto do livro só baixa ao tocar em "Ler", via relay
     (gutenberg.org não tem CORS), e fica em cache no aparelho
     (máx. 5 livros) para reler offline;
   - progresso e favoritos só no aparelho (localStorage).

   Contrato (igual às outras abas):
     window.AresAbaBiblioteca = { iniciar(ctx) }
   Segurança: título/autor/texto do livro são dado externo —
   tudo passa por esc() e o texto é renderizado como texto,
   nunca como HTML. Crédito do Project Gutenberg visível.
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaBiblioteca) return;

  var iniciado = false;
  var RELAY = "https://ares-relay.crowares.workers.dev";
  var CACHE_LIVROS = "ares-livros-v1";
  var MAX_LIVROS_CACHE = 5;

  /* [chave, nome, topic do Gutendex, idioma forçado, assunto no
     Internet Archive] — catálogo principal é a coleção Gutenberg
     do Internet Archive (rápido, CORS aberto); Gutendex é reserva
     (oscila muito, verificado em 21/12/2026). */
  var CATEGORIAS = [
    ["classicos-pt", "Clássicos em português", null, "pt", null],
    ["ficcao", "Ficção", "fiction", null, "fiction"],
    ["romance", "Romance", "romance", null, "love stories"],
    ["misterio", "Mistério e detetive", "detective and mystery stories", null, "detective"],
    ["ficcao-cientifica", "Ficção científica", "science fiction", null, "science fiction"],
    ["fantasia", "Fantasia", "fantasy", null, "fantasy"],
    ["terror", "Terror", "horror", null, "horror OR ghost OR gothic"],
    ["aventura", "Aventura", "adventure", null, "adventure"],
    ["historia", "História", "history", null, "history"],
    ["filosofia", "Filosofia", "philosophy", null, "philosophy"],
    ["poesia", "Poesia", "poetry", null, "poetry OR poems"],
    ["teatro", "Teatro", "drama", null, "drama OR plays"],
    ["ciencia", "Ciência", "science", null, "science"],
    ["infantil", "Infantil e juvenil", "children", null, "children OR juvenile"],
    ["biografia", "Biografias", "biography", null, "biography"],
    ["classicos", "Clássicos universais", "classic literature", null, null]
  ];
  var IDIOMAS = [
    ["pt,en", "Português + Inglês"],
    ["pt", "Só português"],
    ["en", "Só inglês"],
    ["pt,en,es,fr,de,it", "Todos"]
  ];
  var NOME_IDIOMA = { pt: "Português", en: "Inglês", es: "Espanhol",
                      fr: "Francês", de: "Alemão", it: "Italiano" };

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;
    var esc = ctx.esc;
    var secao = ctx.secao;

    /* ---------- estilo próprio (uma vez) ---------- */
    if (!document.getElementById("bib-estilo")) {
      var estilo = document.createElement("style");
      estilo.id = "bib-estilo";
      estilo.textContent = [
        ".bib-cats{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}",
        ".bib-cat{margin:0;background:transparent;border:1px solid rgba(255,255,255,.28);box-shadow:none;padding:8px 14px;font-size:13px;font-weight:600}",
        ".bib-cat:hover{border-color:var(--vermelho);filter:none;box-shadow:none}",
        ".bib-cat.ativa{background:var(--vermelho);border-color:var(--vermelho);color:#fff}",
        ".bib-idiomas{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;align-items:center}",
        ".bib-idiomas .rotulo{color:var(--suave);font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.1em}",
        ".bib-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-top:16px}",
        ".bib-livro{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.10);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:6px;min-width:0}",
        ".bib-capa{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:9px;border:1px solid var(--borda);background:#141414;display:block}",
        ".bib-semcapa{width:100%;aspect-ratio:2/3;border-radius:9px;border:1px solid var(--borda);background:linear-gradient(160deg,#1b1b1b,#0a0a0a);display:grid;place-items:center;text-align:center;padding:12px;font-family:Cinzel,Georgia,serif;font-size:14px;line-height:1.5;color:#e8e8e8}",
        ".bib-titulo{font-weight:700;font-size:14px;line-height:1.4;color:#fff;overflow-wrap:anywhere}",
        ".bib-autor{color:var(--suave);font-size:12.5px;line-height:1.4;overflow-wrap:anywhere}",
        ".bib-meta{color:var(--apagado);font-size:11.5px;line-height:1.4}",
        ".bib-acoes{display:flex;gap:8px;margin-top:auto;padding-top:6px}",
        ".bib-acoes button{margin:0;padding:8px 14px;font-size:13px}",
        ".bib-fav{background:transparent;border:1px solid rgba(255,255,255,.3);box-shadow:none;color:var(--suave)}",
        ".bib-fav.marcado{color:var(--vermelho);border-color:var(--vermelho)}",
        ".bib-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}",
        ".bib-barra button{margin:0;padding:8px 14px;font-size:13px}",
        ".bib-barra select{width:auto;flex:1;min-width:150px;padding:9px 10px;font-size:14px}",
        ".bib-progresso{height:6px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:14px}",
        ".bib-progresso>div{height:100%;background:var(--vermelho);width:0}",
        ".bib-texto{font-family:'Cormorant Garamond',Georgia,serif;font-size:21px;line-height:1.65;color:#f2ede4;margin-top:18px;overflow-wrap:break-word}",
        ".bib-texto p{margin:0 0 1em;text-align:justify;hyphens:auto}",
        ".bib-texto .bib-cap{font-family:Cinzel,Georgia,serif;font-size:17px;letter-spacing:.12em;text-transform:uppercase;text-align:center;color:#fff;margin:1.6em 0 1.1em}",
        ".bib-nav{display:flex;gap:10px;align-items:center;justify-content:space-between;margin-top:20px;flex-wrap:wrap}",
        ".bib-nav button{margin:0}",
        ".bib-nav .onde{color:var(--suave);font-size:13px;font-variant-numeric:tabular-nums}",
        "@media(max-width:560px){.bib-grade{grid-template-columns:repeat(auto-fill,minmax(128px,1fr))}.bib-texto{font-size:20px}}"
      ].join("\n");
      document.head.appendChild(estilo);
    }

    /* ---------- estado ---------- */
    var estado = {
      busca: "", topico: null, topicoChave: null, assunto: null, idiomas: "pt,en",
      pagina: 0, temMais: false, total: null, carregando: false,
      livros: {}, /* id -> metadados (para ler/favoritar) */
      leitor: null /* { meta, paginas, capitulos, paginaAtual, fonte } */
    };

    /* ---------- armazenamento local ---------- */
    function lerJSON(chave, padrao) {
      try {
        var v = JSON.parse(localStorage.getItem(chave) || "null");
        return v === null ? padrao : v;
      } catch (e) { return padrao; }
    }
    function gravarJSON(chave, valor) {
      try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) {}
    }
    function progresso() { return lerJSON("ares-bib-progresso", {}); }
    function favoritos() { return lerJSON("ares-bib-favoritos", {}); }
    var fonteTexto = Math.min(28, Math.max(16,
      Number(lerJSON("ares-bib-fonte", 21)) || 21));

    /* ---------- esqueleto ---------- */
    var raiz = document.createElement("div");
    raiz.innerHTML =
      '<div id="bib-lista">' +
        '<div class="card wide">' +
          '<div class="label">Biblioteca do Ares</div>' +
          '<div class="detail" style="font-size:15px">Clássicos gratuitos em ' +
          'domínio público — dezenas de milhares de livros do ' +
          '<a href="https://www.gutenberg.org" target="_blank" rel="noopener" ' +
          'style="color:#fff">Project Gutenberg</a>, em todos os gêneros, ' +
          'para ler aqui dentro. São obras clássicas, não lançamentos: ' +
          'Machado de Assis, Austen, Poe, Verne e companhia.</div>' +
          '<div class="linha-busca">' +
            '<input id="bib-busca" type="search" placeholder="Buscar por título ou autor… ' +
            '(ex.: Dom Casmurro, Machado, Frankenstein)" aria-label="Buscar livro">' +
            '<button id="bib-btn-buscar" type="button">Buscar</button>' +
          '</div>' +
          '<div class="bib-idiomas"><span class="rotulo">Idioma</span>' +
            IDIOMAS.map(function (par) {
              return '<button type="button" class="bib-cat bib-idioma' +
                (par[0] === estado.idiomas ? " ativa" : "") +
                '" data-idiomas="' + esc(par[0]) + '">' + esc(par[1]) + "</button>";
            }).join("") +
          '</div>' +
          '<div class="bib-cats" id="bib-cats">' +
            CATEGORIAS.map(function (c) {
              return '<button type="button" class="bib-cat" data-cat="' +
                esc(c[0]) + '">' + esc(c[1]) + "</button>";
            }).join("") +
          '</div>' +
          '<div class="detail" id="bib-aviso" style="margin-top:12px">' +
            'Escolha uma categoria ou busque um livro. Nada é baixado ' +
            'antes disso — e o texto só baixa quando você tocar em Ler.</div>' +
        '</div>' +
        '<div id="bib-continuar"></div>' +
        '<div id="bib-favoritos"></div>' +
        '<div id="bib-resultado"></div>' +
      '</div>' +
      '<div id="bib-leitor" hidden></div>';
    secao.appendChild(raiz);

    var $ = function (id) { return raiz.querySelector("#" + id); };
    var elLista = $("bib-lista"), elLeitor = $("bib-leitor");
    var elResultado = $("bib-resultado"), elAviso = $("bib-aviso");

    /* ---------- catálogo ---------- */
    function normalizar(bruto) {
      if (!bruto || typeof bruto !== "object") return null;
      /* formato do Gutendex direto (o IA também tem title, mas
         vem com identifier — tratado abaixo) */
      if (bruto.title !== undefined && bruto.identifier === undefined) {
        var formatos = bruto.formats || {};
        var capa = formatos["image/jpeg"] || null;
        if (capa && !/^https:\/\/www\.gutenberg\.org\//.test(capa)) capa = null;
        return {
          id: Number(bruto.id), titulo: String(bruto.title || "").slice(0, 200),
          autores: (bruto.authors || []).map(function (a) { return a && a.name; })
            .filter(Boolean).slice(0, 3),
          idiomas: (bruto.languages || []).slice(0, 4),
          capa: capa, downloads: Number(bruto.download_count) || null
        };
      }
      /* formato do Internet Archive (coleção Gutenberg): o id
         numérico do livro sai do identificador "...55752gut" */
      if (bruto.identifier !== undefined) {
        var m = /([0-9]+)gut$/.exec(String(bruto.identifier));
        if (!m) return null;
        var idIA = Number(m[1]);
        var criadores = [].concat(bruto.creator || []).map(function (a) {
          return String(a).replace(/,\s*\d{3,4}.*$/, "").trim();
        }).filter(Boolean).slice(0, 3);
        var langs = [].concat(bruto.language || []).map(function (l) {
          return { por: "pt", eng: "en", spa: "es", fre: "fr",
                   ger: "de", ita: "it" }[l] || l;
        }).slice(0, 4);
        return {
          id: idIA, titulo: String(bruto.title || "").slice(0, 200),
          autores: criadores, idiomas: langs,
          capa: "https://www.gutenberg.org/cache/epub/" + idIA +
                "/pg" + idIA + ".cover.small.jpg",
          downloads: Number(bruto.downloads) || null
        };
      }
      /* formato enxuto do relay */
      return {
        id: Number(bruto.id), titulo: String(bruto.titulo || "").slice(0, 200),
        autores: bruto.autores || [], idiomas: bruto.idiomas || [],
        capa: bruto.capa || null, downloads: bruto.downloads || null
      };
    }

    function buscarComPrazo(url, ms) {
      var ctrl = new AbortController();
      var t = setTimeout(function () { ctrl.abort(); }, ms);
      return fetch(url, { signal: ctrl.signal })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        })
        .finally(function () { clearTimeout(t); });
    }

    function consultarCatalogo(pagina) {
      var porPagina = 32;
      /* --- principal: coleção Gutenberg no Internet Archive --- */
      var partes = ["collection:gutenberg"];
      /* a coleção mistura códigos curtos (pt) e longos (por) */
      var mapaIdioma = { pt: ["pt", "por"], en: ["en", "eng"],
                         es: ["es", "spa"], fr: ["fr", "fre"],
                         de: ["de", "ger"], it: ["it", "ita"] };
      var langsIA = [];
      estado.idiomas.split(",").forEach(function (i) {
        (mapaIdioma[i] || []).forEach(function (l) { langsIA.push(l); });
      });
      if (langsIA.length) {
        partes.push("(" + langsIA.map(function (l) {
          return "language:" + l;
        }).join(" OR ") + ")");
      }
      if (estado.assunto) {
        partes.push("subject:(" + estado.assunto + ")");
      }
      if (estado.busca) {
        var termo = estado.busca.replace(/["()]/g, " ").trim();
        partes.push('(title:("' + termo + '") OR creator:("' + termo +
                    '") OR title:(' + termo + "))");
      }
      var paramsIA = new URLSearchParams();
      paramsIA.set("q", partes.join(" AND "));
      ["identifier", "title", "creator", "language", "downloads"]
        .forEach(function (f) { paramsIA.append("fl[]", f); });
      paramsIA.set("rows", String(porPagina));
      paramsIA.set("start", String((pagina - 1) * porPagina));
      paramsIA.append("sort[]", "downloads desc");
      paramsIA.set("output", "json");
      var viaIA = "https://archive.org/advancedsearch.php?" + paramsIA.toString();

      /* --- reservas: Gutendex direto e relay --- */
      var params = new URLSearchParams();
      if (estado.busca) params.set("search", estado.busca);
      if (estado.topico) params.set("topic", estado.topico);
      if (estado.idiomas) params.set("languages", estado.idiomas);
      params.set("mime_type", "text/plain");
      params.set("page", String(pagina));
      var direta = "https://gutendex.com/books/?" + params.toString();

      var paramsRelay = new URLSearchParams();
      if (estado.busca) paramsRelay.set("busca", estado.busca);
      if (estado.topicoChave && estado.topicoChave !== "classicos-pt") {
        paramsRelay.set("topico", estado.topicoChave);
      }
      paramsRelay.set("idiomas", estado.idiomas);
      paramsRelay.set("pagina", String(pagina));
      var viaRelay = RELAY + "/livros?" + paramsRelay.toString();

      return buscarComPrazo(viaIA, 20000).then(function (d) {
        var resp = d && d.response;
        if (!resp || !Array.isArray(resp.docs)) throw new Error("formato");
        var livros = resp.docs.map(normalizar).filter(Boolean);
        if (!livros.length && pagina === 1) throw new Error("vazio");
        return { total: resp.numFound,
                 temMais: pagina * porPagina < resp.numFound,
                 livros: livros };
      }).catch(function () {
        return buscarComPrazo(direta, 20000).then(function (d) {
          return { total: d.count, temMais: !!d.next,
                   livros: (d.results || []).map(normalizar).filter(Boolean) };
        });
      }).catch(function () {
        return buscarComPrazo(viaRelay, 25000).then(function (d) {
          return { total: d.total, temMais: !!d.temMais,
                   livros: (d.livros || []).map(normalizar).filter(Boolean) };
        });
      });
    }

    function cartaoLivro(livro, extra) {
      estado.livros[livro.id] = livro;
      var fav = !!favoritos()[livro.id];
      var idiomas = livro.idiomas.map(function (i) {
        return NOME_IDIOMA[i] || i.toUpperCase();
      }).join(" · ");
      var meta = [idiomas,
        livro.downloads ? livro.downloads.toLocaleString("pt-BR") + " leituras" : null,
        extra || null].filter(Boolean).join(" · ");
      return '<div class="bib-livro">' +
        (livro.capa
          ? '<img class="bib-capa" loading="lazy" alt="" src="' +
            esc(ctx.urlSegura(livro.capa)) + '">'
          : '<div class="bib-semcapa">' + esc(livro.titulo) + "</div>") +
        '<div class="bib-titulo">' + esc(livro.titulo) + "</div>" +
        (livro.autores.length
          ? '<div class="bib-autor">' + esc(livro.autores.join(", ")) + "</div>" : "") +
        (meta ? '<div class="bib-meta">' + esc(meta) + "</div>" : "") +
        '<div class="bib-acoes">' +
          '<button type="button" data-ler="' + livro.id + '">Ler</button>' +
          '<button type="button" class="bib-fav' + (fav ? " marcado" : "") +
            '" data-fav="' + livro.id + '" aria-label="Favoritar" title="Favoritar">' +
            (fav ? "♥" : "♡") + "</button>" +
        "</div></div>";
    }

    function desenharPrateleiras() {
      var prog = progresso(), favs = favoritos();
      var lendo = Object.keys(prog).map(function (id) { return prog[id]; })
        .filter(function (p) { return p && p.meta && p.percentual < 100; })
        .sort(function (a, b) { return (b.atualizado || 0) - (a.atualizado || 0); })
        .slice(0, 8);
      $("bib-continuar").innerHTML = lendo.length
        ? '<h3 class="sub">Continuar lendo</h3><div class="bib-grade">' +
          lendo.map(function (p) {
            return cartaoLivro(p.meta, Math.round(p.percentual) + "% lido");
          }).join("") + "</div>"
        : "";
      var listaFav = Object.keys(favs).map(function (id) { return favs[id]; })
        .filter(Boolean).slice(0, 24);
      $("bib-favoritos").innerHTML = listaFav.length
        ? '<h3 class="sub">Favoritos</h3><div class="bib-grade">' +
          listaFav.map(function (m) { return cartaoLivro(m); }).join("") + "</div>"
        : "";
    }

    function carregarPagina(pagina, anexar) {
      if (estado.carregando) return;
      estado.carregando = true;
      if (!anexar) {
        elResultado.innerHTML = '<div class="detail" style="margin-top:16px">' +
          "Consultando o acervo…</div>";
      }
      consultarCatalogo(pagina).then(function (r) {
        estado.carregando = false;
        estado.pagina = pagina;
        estado.temMais = r.temMais;
        estado.total = r.total;
        var titulo = estado.busca
          ? "Resultados para “" + estado.busca + "”"
          : (CATEGORIAS.filter(function (c) {
              return c[0] === estado.topicoChave;
            })[0] || [null, "Acervo"])[1];
        var cabeca = '<h3 class="sub">' + esc(titulo) +
          (r.total != null
            ? " · " + Number(r.total).toLocaleString("pt-BR") + " livros" : "") +
          "</h3>";
        if (!anexar && !r.livros.length) {
          elResultado.innerHTML = cabeca +
            '<div class="detail">Nenhum livro encontrado com esses filtros. ' +
            "Tente outro termo ou inclua o inglês.</div>";
          return;
        }
        var grade = r.livros.map(function (l) { return cartaoLivro(l); }).join("");
        if (anexar) {
          var g = elResultado.querySelector(".bib-grade");
          if (g) g.insertAdjacentHTML("beforeend", grade);
        } else {
          elResultado.innerHTML = cabeca + '<div class="bib-grade">' + grade + "</div>";
        }
        var velho = elResultado.querySelector("#bib-mais");
        if (velho) velho.remove();
        if (estado.temMais) {
          elResultado.insertAdjacentHTML("beforeend",
            '<button type="button" id="bib-mais" class="secundario" ' +
            'style="margin:18px 0 0">Carregar mais livros</button>');
          $("bib-mais").addEventListener("click", function () {
            this.textContent = "Carregando…";
            carregarPagina(estado.pagina + 1, true);
          });
        }
        elAviso.textContent = "Acervo do Project Gutenberg (catálogo do Internet Archive). " +
          "Toque em Ler para abrir o livro aqui dentro.";
      }).catch(function () {
        estado.carregando = false;
        elResultado.innerHTML =
          '<div class="detail" style="margin-top:16px">O catálogo não ' +
          "respondeu agora. " +
          '<button type="button" class="secundario" id="bib-repetir">Tentar de novo</button></div>';
        var b = $("bib-repetir");
        if (b) b.addEventListener("click", function () { carregarPagina(pagina, anexar); });
      });
    }

    function novaConsulta() {
      estado.pagina = 0;
      carregarPagina(1, false);
    }

    /* ---------- interações da lista ---------- */
    $("bib-btn-buscar").addEventListener("click", function () {
      estado.busca = $("bib-busca").value.trim().slice(0, 80);
      estado.topico = null; estado.topicoChave = null; estado.assunto = null;
      marcarCategoria(null);
      if (estado.busca) novaConsulta();
    });
    $("bib-busca").addEventListener("keydown", function (e) {
      if (e.key === "Enter") $("bib-btn-buscar").click();
    });
    function marcarCategoria(chave) {
      raiz.querySelectorAll("#bib-cats .bib-cat").forEach(function (b) {
        b.classList.toggle("ativa", b.dataset.cat === chave);
      });
    }
    $("bib-cats").addEventListener("click", function (e) {
      var botao = e.target.closest("[data-cat]");
      if (!botao) return;
      var cat = CATEGORIAS.filter(function (c) {
        return c[0] === botao.dataset.cat;
      })[0];
      if (!cat) return;
      estado.busca = ""; $("bib-busca").value = "";
      estado.topicoChave = cat[0];
      estado.topico = cat[2];
      estado.assunto = cat[4] || null;
      if (cat[3]) { /* clássicos em português força o idioma */
        estado.idiomas = cat[3];
        raiz.querySelectorAll(".bib-idioma").forEach(function (b) {
          b.classList.toggle("ativa", b.dataset.idiomas === "pt");
        });
      }
      marcarCategoria(cat[0]);
      novaConsulta();
    });
    raiz.querySelectorAll(".bib-idioma").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.idiomas = b.dataset.idiomas;
        raiz.querySelectorAll(".bib-idioma").forEach(function (x) {
          x.classList.toggle("ativa", x === b);
        });
        if (estado.busca || estado.topicoChave) novaConsulta();
      });
    });
    raiz.addEventListener("click", function (e) {
      var ler = e.target.closest("[data-ler]");
      if (ler) { abrirLivro(Number(ler.dataset.ler)); return; }
      var fav = e.target.closest("[data-fav]");
      if (fav) alternarFavorito(Number(fav.dataset.fav));
    });

    function alternarFavorito(id) {
      var favs = favoritos();
      if (favs[id]) delete favs[id];
      else if (estado.livros[id]) favs[id] = estado.livros[id];
      gravarJSON("ares-bib-favoritos", favs);
      desenharPrateleiras();
      raiz.querySelectorAll('[data-fav="' + id + '"]').forEach(function (b) {
        var marcado = !!favs[id];
        b.classList.toggle("marcado", marcado);
        b.textContent = marcado ? "♥" : "♡";
      });
      if (estado.leitor && estado.leitor.meta.id === id) desenharLeitor();
    }

    /* ---------- texto do livro ---------- */
    function chaveCacheLivro(id) {
      return new Request(RELAY + "/livro?id=" + id);
    }
    function guardarNoCache(id, textoLivro) {
      if (!("caches" in window)) return Promise.resolve();
      return caches.open(CACHE_LIVROS).then(function (cache) {
        return cache.put(chaveCacheLivro(id), new Response(textoLivro, {
          headers: { "content-type": "text/plain; charset=utf-8" }
        })).then(function () { return cache.keys(); })
          .then(function (chaves) {
            /* teto: mantém só os últimos livros abertos */
            var excesso = chaves.length - MAX_LIVROS_CACHE;
            var apagar = [];
            for (var i = 0; i < excesso; i++) apagar.push(cache.delete(chaves[i]));
            return Promise.all(apagar);
          });
      }).catch(function () {});
    }
    function lerDoCache(id) {
      if (!("caches" in window)) return Promise.resolve(null);
      return caches.open(CACHE_LIVROS)
        .then(function (cache) { return cache.match(chaveCacheLivro(id)); })
        .then(function (r) { return r ? r.text() : null; })
        .catch(function () { return null; });
    }
    function buscarTexto(id) {
      return lerDoCache(id).then(function (guardado) {
        if (guardado) return { texto: guardado, doCache: true };
        var ctrl = new AbortController();
        var t = setTimeout(function () { ctrl.abort(); }, 40000);
        return fetch(RELAY + "/livro?id=" + id, { signal: ctrl.signal })
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.text();
          })
          .finally(function () { clearTimeout(t); })
          .then(function (textoLivro) {
            guardarNoCache(id, textoLivro);
            return { texto: textoLivro, doCache: false };
          });
      });
    }

    /* Limpa o invólucro do Gutenberg e quebra em capítulos/páginas. */
    function prepararLivro(bruto) {
      var textoLivro = String(bruto || "").replace(/\r\n?/g, "\n");
      var ini = textoLivro.search(/\*\*\* START OF (THE|THIS) PROJECT GUTENBERG/);
      if (ini >= 0) {
        var fimLinha = textoLivro.indexOf("\n", ini);
        textoLivro = textoLivro.slice(fimLinha + 1);
      }
      var fim = textoLivro.search(/\*\*\* END OF (THE|THIS) PROJECT GUTENBERG/);
      if (fim >= 0) textoLivro = textoLivro.slice(0, fim);
      textoLivro = textoLivro.trim();

      var blocos = textoLivro.split(/\n[ \t]*\n+/).map(function (b) {
        return b.trim();
      }).filter(Boolean);

      var padraoCap = /^(cap[ií]tulo|chapter|parte|part|livro|book|canto|ato|act|se[cç][aã]o|section)\b[^\n]{0,60}$/i;
      var padraoNumeral = /^([IVXLCDM]{1,7}|\d{1,3})[.)]?$/;
      var capitulos = [{ titulo: "Início", paragrafos: [] }];
      blocos.forEach(function (bloco) {
        var linhas = bloco.split("\n").map(function (l) { return l.trim(); })
          .filter(Boolean);
        var primeira = linhas[0] || "";
        var ehCapitulo = linhas.length <= 2 && primeira.length <= 70 &&
          (padraoCap.test(primeira) || padraoNumeral.test(primeira));
        if (ehCapitulo && capitulos[capitulos.length - 1].paragrafos.length > 2) {
          capitulos.push({ titulo: linhas.join(" — ").slice(0, 80), paragrafos: [] });
          return;
        }
        /* junta linhas quebradas do arquivo de texto; versos curtos
           e recuados mantêm a quebra */
        var verso = linhas.length > 2 &&
          linhas.every(function (l) { return l.length < 62; });
        capitulos[capitulos.length - 1].paragrafos.push(
          verso ? linhas.join("\n") : linhas.join(" "));
      });
      capitulos = capitulos.filter(function (c) { return c.paragrafos.length; });
      if (!capitulos.length) capitulos = [{ titulo: "Livro", paragrafos: [textoLivro] }];

      /* páginas de ~4.500 caracteres, sem partir parágrafo */
      var paginas = [];
      capitulos.forEach(function (cap, ci) {
        var atual = [], tamanho = 0;
        cap.paragrafos.forEach(function (p, pi) {
          if (tamanho > 0 && tamanho + p.length > 4500) {
            paginas.push({ capitulo: ci, paragrafos: atual });
            atual = []; tamanho = 0;
          }
          atual.push(pi === 0 ? { cap: cap.titulo, texto: p } : { texto: p });
          tamanho += p.length;
        });
        if (atual.length) paginas.push({ capitulo: ci, paragrafos: atual });
      });
      return { capitulos: capitulos, paginas: paginas };
    }

    /* ---------- leitor ---------- */
    function abrirLivro(id) {
      var meta = estado.livros[id] || favoritos()[id] ||
        (progresso()[id] || {}).meta;
      if (!meta) return;
      elLista.hidden = true;
      elLeitor.hidden = false;
      elLeitor.innerHTML = '<div class="card wide"><div class="label">Biblioteca</div>' +
        '<div class="detail" style="margin-top:10px">Baixando “' +
        esc(meta.titulo) + "”…</div></div>";
      window.scrollTo({ top: 0 });
      buscarTexto(id).then(function (r) {
        var preparado = prepararLivro(r.texto);
        var salvo = progresso()[id];
        var pagina = salvo && salvo.totalPaginas === preparado.paginas.length
          ? Math.min(salvo.pagina || 0, preparado.paginas.length - 1) : 0;
        estado.leitor = {
          meta: meta, paginas: preparado.paginas,
          capitulos: preparado.capitulos, paginaAtual: pagina,
          doCache: r.doCache, tamanho: r.texto.length
        };
        desenharLeitor();
      }).catch(function () {
        elLeitor.innerHTML = '<div class="card wide"><div class="label">Biblioteca</div>' +
          '<div class="detail" style="margin-top:10px">Não consegui baixar o ' +
          "texto deste livro agora. Verifique a conexão e tente de novo.</div>" +
          '<div class="bib-barra" style="margin-top:14px">' +
          '<button type="button" id="bib-voltar">← Voltar</button>' +
          '<button type="button" class="secundario" id="bib-repetir-livro">Tentar de novo</button>' +
          "</div></div>";
        $("bib-voltar").addEventListener("click", fecharLeitor);
        $("bib-repetir-livro").addEventListener("click", function () { abrirLivro(id); });
      });
    }

    function salvarProgresso() {
      var l = estado.leitor;
      if (!l) return;
      var prog = progresso();
      prog[l.meta.id] = {
        meta: l.meta, pagina: l.paginaAtual,
        totalPaginas: l.paginas.length,
        percentual: l.paginas.length > 1
          ? (l.paginaAtual / (l.paginas.length - 1)) * 100 : 100,
        atualizado: Date.now()
      };
      gravarJSON("ares-bib-progresso", prog);
    }

    function desenharLeitor() {
      var l = estado.leitor;
      if (!l) return;
      var pagina = l.paginas[l.paginaAtual];
      var total = l.paginas.length;
      var pct = total > 1 ? Math.round((l.paginaAtual / (total - 1)) * 100) : 100;
      var fav = !!favoritos()[l.meta.id];
      var opcoesCap = l.capitulos.map(function (c, i) {
        return '<option value="' + i + '"' +
          (i === pagina.capitulo ? " selected" : "") + ">" +
          esc(c.titulo) + "</option>";
      }).join("");
      var corpo = pagina.paragrafos.map(function (p) {
        return (p.cap ? '<div class="bib-cap">' + esc(p.cap) + "</div>" : "") +
          "<p>" + esc(p.texto).replace(/\n/g, "<br>") + "</p>";
      }).join("");
      elLeitor.innerHTML =
        '<div class="card wide">' +
          '<div class="bib-barra">' +
            '<button type="button" id="bib-voltar">← Biblioteca</button>' +
            '<button type="button" class="secundario" id="bib-fonte-menos" aria-label="Diminuir fonte">A−</button>' +
            '<button type="button" class="secundario" id="bib-fonte-mais" aria-label="Aumentar fonte">A+</button>' +
            '<button type="button" class="bib-fav' + (fav ? " marcado" : "") +
              '" id="bib-fav-leitor" aria-label="Favoritar">' + (fav ? "♥" : "♡") + "</button>" +
          "</div>" +
          '<div class="big" style="font-size:24px;line-height:1.3;margin-top:16px">' +
            esc(l.meta.titulo) + "</div>" +
          (l.meta.autores.length
            ? '<div class="detail">' + esc(l.meta.autores.join(", ")) + "</div>" : "") +
          '<div class="bib-barra" style="margin-top:12px">' +
            '<select id="bib-capitulos" aria-label="Capítulos">' + opcoesCap + "</select>" +
          "</div>" +
          '<div class="bib-progresso"><div style="width:' + pct + '%"></div></div>' +
          '<div class="bib-texto" id="bib-texto" style="font-size:' + fonteTexto + 'px">' +
            corpo + "</div>" +
          '<div class="bib-nav">' +
            '<button type="button" class="secundario" id="bib-anterior"' +
              (l.paginaAtual === 0 ? " disabled" : "") + ">← Anterior</button>" +
            '<span class="onde">Página ' + (l.paginaAtual + 1) + " de " + total +
              " · " + pct + "%</span>" +
            '<button type="button" id="bib-proxima"' +
              (l.paginaAtual >= total - 1 ? " disabled" : "") + ">Próxima →</button>" +
          "</div>" +
          '<div class="detail" style="margin-top:16px">Texto do ' +
            '<a href="https://www.gutenberg.org/ebooks/' + l.meta.id +
            '" target="_blank" rel="noopener" style="color:#fff">Project Gutenberg</a>' +
            " (domínio público)" +
            (l.doCache ? " · lendo da cópia guardada neste aparelho" : "") +
            '. <button type="button" class="apagar" id="bib-remover-cache">' +
            "remover cópia offline</button></div>" +
        "</div>";
      salvarProgresso();

      $("bib-voltar").addEventListener("click", fecharLeitor);
      $("bib-anterior").addEventListener("click", function () { virarPagina(-1); });
      $("bib-proxima").addEventListener("click", function () { virarPagina(1); });
      $("bib-fav-leitor").addEventListener("click", function () {
        alternarFavorito(l.meta.id);
      });
      $("bib-fonte-menos").addEventListener("click", function () { mudarFonte(-1); });
      $("bib-fonte-mais").addEventListener("click", function () { mudarFonte(1); });
      $("bib-capitulos").addEventListener("change", function () {
        var alvo = Number(this.value);
        var indice = l.paginas.findIndex(function (p) { return p.capitulo === alvo; });
        if (indice >= 0) { l.paginaAtual = indice; desenharLeitor(); rolarTopoLeitor(); }
      });
      $("bib-remover-cache").addEventListener("click", function () {
        if ("caches" in window) {
          caches.open(CACHE_LIVROS).then(function (cache) {
            return cache.delete(chaveCacheLivro(l.meta.id));
          }).catch(function () {});
        }
        this.textContent = "cópia removida";
        this.disabled = true;
      });
    }
    function rolarTopoLeitor() {
      var y = elLeitor.getBoundingClientRect().top + window.scrollY - 12;
      window.scrollTo({ top: Math.max(0, y) });
    }
    function virarPagina(delta) {
      var l = estado.leitor;
      if (!l) return;
      l.paginaAtual = Math.min(l.paginas.length - 1,
        Math.max(0, l.paginaAtual + delta));
      desenharLeitor();
      rolarTopoLeitor();
    }
    function mudarFonte(delta) {
      fonteTexto = Math.min(28, Math.max(16, fonteTexto + delta));
      gravarJSON("ares-bib-fonte", fonteTexto);
      var t = $("bib-texto");
      if (t) t.style.fontSize = fonteTexto + "px";
    }
    function fecharLeitor() {
      estado.leitor = null;
      elLeitor.hidden = true;
      elLeitor.innerHTML = "";
      elLista.hidden = false;
      desenharPrateleiras();
    }

    desenharPrateleiras();
  }

  window.AresAbaBiblioteca = { iniciar: iniciar };
})();
