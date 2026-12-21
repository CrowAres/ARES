/* ================================================================
   Ares — aba Biblioteca: clássicos gratuitos em domínio público
   de vários acervos (Project Gutenberg, livros antigos
   digitalizados do Internet Archive e Wikisource), para ler
   dentro do próprio app.

   Leve por desenho:
   - este módulo só baixa ao abrir a aba Biblioteca;
   - a entrada mostra categorias + busca, sem baixar catálogo;
   - catálogo paginado via relay do Ares, que consulta as fontes
     em paralelo e guarda cache de borda (busca repetida volta
     na hora); últimas consultas também ficam no aparelho;
   - o texto do livro só baixa ao tocar em "Ler", via relay, e
     fica em cache no aparelho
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
    ["todos", "Todos os idiomas"]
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
        ".bib-fonte{color:var(--vermelho);font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em}",
        ".bib-esqueleto{border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:12px;min-height:210px;background:rgba(255,255,255,.03)}",
        ".bib-acoes{display:flex;gap:8px;margin-top:auto;padding-top:6px}",
        ".bib-acoes button{margin:0;padding:8px 14px;font-size:13px}",
        ".bib-fav{background:transparent;border:1px solid rgba(255,255,255,.3);box-shadow:none;color:var(--suave)}",
        ".bib-fav.marcado{color:var(--vermelho);border-color:var(--vermelho)}",
        ".bib-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}",
        ".bib-barra button{margin:0;padding:8px 14px;font-size:13px}",
        ".bib-barra select{width:auto;flex:1;min-width:150px;padding:9px 10px;font-size:14px}",
        ".bib-progresso{height:6px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;margin-top:14px}",
        ".bib-progresso>div{height:100%;background:var(--vermelho);width:0}",
        /* leitor: o texto do LIVRO mantém serifa de leitura (Cormorant
           21px/1.65) de propósito — é conteúdo de livro, não interface;
           o resto do aplicativo usa a fonte do sistema (--fonte) */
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
      livros: {}, /* id (texto) -> metadados (para ler/favoritar) */
      consulta: 0, /* só a consulta mais nova desenha */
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
          '<div class="detail" style="font-size:15px">Livros gratuitos em ' +
          'domínio público, de vários acervos numa busca só: ' +
          '<a href="https://www.gutenberg.org" target="_blank" rel="noopener" ' +
          'style="color:#fff">Project Gutenberg</a>, livros antigos ' +
          'digitalizados do Internet Archive e o Wikisource — milhões ' +
          'de obras em todos os gêneros e idiomas, para ler aqui ' +
          'dentro. São obras clássicas, não lançamentos: Machado de ' +
          'Assis, Austen, Poe, Verne e companhia. Cada livro mostra ' +
          'de qual acervo veio.</div>' +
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
            'Escolha uma categoria ou busque um livro. O texto só ' +
            'baixa quando você tocar em Ler.</div>' +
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
    /* Metadados vindos do relay já vêm enxutos e com a fonte;
       o formato do Internet Archive só aparece na reserva direta. */
    function normalizar(bruto) {
      if (!bruto || typeof bruto !== "object") return null;
      if (bruto.identifier !== undefined) {
        var m = /([0-9]+)gut$/.exec(String(bruto.identifier));
        if (!m) return null;
        var idIA = Number(m[1]);
        return {
          id: String(idIA), fonte: "gutenberg",
          fonteNome: "Project Gutenberg",
          titulo: String(bruto.title || "").slice(0, 200),
          autores: [].concat(bruto.creator || []).map(function (a) {
            return String(a).replace(/,\s*\d{3,4}.*$/, "").trim();
          }).filter(Boolean).slice(0, 3),
          idiomas: [].concat(bruto.language || []).map(function (l) {
            return { por: "pt", eng: "en", spa: "es", fre: "fr",
                     ger: "de", ita: "it" }[l] || l;
          }).slice(0, 4),
          capa: "https://www.gutenberg.org/cache/epub/" + idIA +
                "/pg" + idIA + ".cover.small.jpg",
          downloads: Number(bruto.downloads) || null
        };
      }
      if (bruto.id === undefined || !bruto.titulo) return null;
      return {
        id: String(bruto.id),
        fonte: bruto.fonte || "gutenberg",
        fonteNome: bruto.fonteNome || "Project Gutenberg",
        titulo: String(bruto.titulo).slice(0, 200),
        autores: (bruto.autores || []).slice(0, 3),
        idiomas: (bruto.idiomas || []).slice(0, 4),
        capa: bruto.capa || null,
        downloads: Number(bruto.downloads) || null
      };
    }

    function buscarComPrazo(url, ms, sinalExterno) {
      var ctrl = new AbortController();
      var t = setTimeout(function () { ctrl.abort(); }, ms);
      if (sinalExterno) {
        if (sinalExterno.aborted) ctrl.abort();
        else sinalExterno.addEventListener("abort", function () { ctrl.abort(); });
      }
      return fetch(url, { signal: ctrl.signal })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        })
        .finally(function () { clearTimeout(t); });
    }

    /* Últimas consultas guardadas no aparelho: repetir uma busca
       ou categoria mostra na hora, sem rede. */
    function chaveConsulta(pagina) {
      return [estado.busca.toLowerCase(), estado.topicoChave || "",
              estado.idiomas, pagina].join("|");
    }
    function cacheCatalogo() { return lerJSON("ares-bib-catalogo", {}); }
    function guardarCatalogo(chave, resultado) {
      var cache = cacheCatalogo();
      cache[chave] = { quando: Date.now(), resultado: resultado };
      var chaves = Object.keys(cache).sort(function (a, b) {
        return cache[b].quando - cache[a].quando;
      });
      chaves.slice(24).forEach(function (c) { delete cache[c]; });
      gravarJSON("ares-bib-catalogo", cache);
    }

    function consultarCatalogo(pagina, sinal) {
      var chave = chaveConsulta(pagina);
      var guardado = cacheCatalogo()[chave];
      if (guardado && Date.now() - guardado.quando < 86400000) {
        return Promise.resolve(guardado.resultado);
      }
      /* Principal: relay consulta Gutenberg + antigos do IA +
         Wikisource em paralelo, com cache de borda. */
      var params = new URLSearchParams();
      if (estado.busca) params.set("busca", estado.busca);
      if (estado.topicoChave) params.set("categoria", estado.topicoChave);
      params.set("idiomas", estado.idiomas);
      params.set("pagina", String(pagina));
      return buscarComPrazo(RELAY + "/catalogo?" + params.toString(), 20000, sinal)
        .then(function (d) {
          var resultado = {
            total: d.total, temMais: !!d.temMais,
            livros: (d.livros || []).map(normalizar).filter(Boolean)
          };
          guardarCatalogo(chave, resultado);
          return resultado;
        })
        .catch(function (e) {
          if (e && e.name === "AbortError") throw e;
          /* Reserva rápida: só Gutenberg direto do IA (sem a antiga
             espera em série pelo Gutendex, que travava a busca). */
          return catalogoReservaIA(pagina, sinal).then(function (resultado) {
            guardarCatalogo(chave, resultado);
            return resultado;
          });
        });
    }

    function catalogoReservaIA(pagina, sinal) {
      var porPagina = 32;
      var partes = ["collection:gutenberg"];
      var mapaIdioma = { pt: ["pt", "por"], en: ["en", "eng"],
                         es: ["es", "spa"], fr: ["fr", "fre"],
                         de: ["de", "ger"], it: ["it", "ita"] };
      if (estado.idiomas !== "todos") {
        var langsIA = [];
        estado.idiomas.split(",").forEach(function (i) {
          (mapaIdioma[i] || []).forEach(function (l) { langsIA.push(l); });
        });
        if (langsIA.length) {
          partes.push("(" + langsIA.map(function (l) {
            return "language:" + l;
          }).join(" OR ") + ")");
        }
      }
      if (estado.assunto) partes.push("subject:(" + estado.assunto + ")");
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
      return buscarComPrazo(
        "https://archive.org/advancedsearch.php?" + paramsIA.toString(),
        20000, sinal).then(function (d) {
          var resp = d && d.response;
          if (!resp || !Array.isArray(resp.docs)) throw new Error("formato");
          return { total: resp.numFound,
                   temMais: pagina * porPagina < resp.numFound,
                   livros: resp.docs.map(normalizar).filter(Boolean) };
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
          ? '<img class="bib-capa" loading="lazy" decoding="async" alt="" src="' +
            esc(ctx.urlSegura(livro.capa)) + '" onerror="this.outerHTML=\'<div class=&quot;bib-semcapa&quot;></div>\'">'
          : '<div class="bib-semcapa">' + esc(livro.titulo) + "</div>") +
        '<div class="bib-fonte">' + esc(livro.fonteNome || "Project Gutenberg") + "</div>" +
        '<div class="bib-titulo">' + esc(livro.titulo) + "</div>" +
        (livro.autores.length
          ? '<div class="bib-autor">' + esc(livro.autores.join(", ")) + "</div>" : "") +
        (meta ? '<div class="bib-meta">' + esc(meta) + "</div>" : "") +
        '<div class="bib-acoes">' +
          '<button type="button" data-ler="' + esc(livro.id) + '">Ler</button>' +
          '<button type="button" class="bib-fav' + (fav ? " marcado" : "") +
            '" data-fav="' + esc(livro.id) + '" aria-label="Favoritar" title="Favoritar">' +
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

    var controleConsulta = null;
    function carregarPagina(pagina, anexar) {
      var minhaConsulta = ++estado.consulta;
      if (controleConsulta) controleConsulta.abort();
      controleConsulta = new AbortController();
      estado.carregando = true;
      if (!anexar) {
        var esqueletos = "";
        for (var i = 0; i < 8; i++) esqueletos += '<div class="bib-esqueleto"></div>';
        elResultado.innerHTML =
          '<div class="detail" style="margin-top:16px">Consultando os acervos…</div>' +
          '<div class="bib-grade">' + esqueletos + "</div>";
      }
      consultarCatalogo(pagina, controleConsulta.signal).then(function (r) {
        if (minhaConsulta !== estado.consulta) return; /* busca velha */
        estado.carregando = false;
        estado.pagina = pagina;
        estado.temMais = r.temMais;
        estado.total = r.total;
        var titulo = estado.busca
          ? "Resultados para \u201c" + estado.busca + "\u201d"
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
            "Tente outro termo ou todos os idiomas.</div>";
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
        elAviso.textContent = "Busca nos acervos do Project Gutenberg, " +
          "Internet Archive (livros antigos digitalizados) e Wikisource. " +
          "Toque em Ler para abrir o livro aqui dentro.";
      }).catch(function (e) {
        if (minhaConsulta !== estado.consulta) return;
        if (e && e.name === "AbortError") return;
        estado.carregando = false;
        elResultado.innerHTML =
          '<div class="detail" style="margin-top:16px">Os catálogos não ' +
          "responderam agora. " +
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
    var temporizadorBusca = null;
    $("bib-busca").addEventListener("input", function () {
      clearTimeout(temporizadorBusca);
      var valor = this.value;
      temporizadorBusca = setTimeout(function () {
        if (valor.trim().length >= 3) $("bib-btn-buscar").click();
      }, 600);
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
      if (ler) { abrirLivro(ler.dataset.ler); return; }
      var fav = e.target.closest("[data-fav]");
      if (fav) alternarFavorito(fav.dataset.fav);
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
    function enderecoTexto(meta) {
      var id = String(meta.id);
      if (meta.fonte === "ia" || id.indexOf("ia:") === 0) {
        return RELAY + "/texto-ia?id=" + encodeURIComponent(id.slice(3));
      }
      if (meta.fonte === "wikisource" || id.indexOf("ws:") === 0) {
        var partes = id.split(":");
        return RELAY + "/texto-wiki?idioma=" + encodeURIComponent(partes[1]) +
          "&titulo=" + encodeURIComponent(partes.slice(2).join(":"));
      }
      return RELAY + "/livro?id=" + encodeURIComponent(id);
    }
    function chaveCacheLivro(meta) {
      return new Request(enderecoTexto(meta));
    }
    function guardarNoCache(meta, textoLivro) {
      if (!("caches" in window)) return Promise.resolve();
      return caches.open(CACHE_LIVROS).then(function (cache) {
        return cache.put(chaveCacheLivro(meta), new Response(textoLivro, {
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
    function lerDoCache(meta) {
      if (!("caches" in window)) return Promise.resolve(null);
      return caches.open(CACHE_LIVROS)
        .then(function (cache) { return cache.match(chaveCacheLivro(meta)); })
        .then(function (r) { return r ? r.text() : null; })
        .catch(function () { return null; });
    }
    function buscarTexto(meta) {
      return lerDoCache(meta).then(function (guardado) {
        if (guardado) return { texto: guardado, doCache: true };
        var buscarParte = function (endereco) {
          var ctrl = new AbortController();
          var t = setTimeout(function () { ctrl.abort(); }, 60000);
          return fetch(endereco, { signal: ctrl.signal })
            .then(function (r) {
              if (!r.ok) throw new Error("HTTP " + r.status);
              return r.text();
            })
            .finally(function () { clearTimeout(t); });
        };
        var baixar = function () {
          if (meta.fonte !== "wikisource" &&
              String(meta.id).indexOf("ws:") !== 0) {
            return buscarParte(enderecoTexto(meta));
          }
          /* obra do Wikisource vem em partes de capítulos */
          var partes = [];
          var passo = function (parte) {
            if (parte > 20) return Promise.resolve(partes.join("\n\n"));
            return buscarParte(enderecoTexto(meta) + "&parte=" + parte)
              .then(function (textoParte) {
                if (!textoParte) return partes.join("\n\n");
                partes.push(textoParte);
                return passo(parte + 1);
              });
          };
          return passo(0);
        };
        return baixar()
          .then(function (textoLivro) {
            guardarNoCache(meta, textoLivro);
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
      buscarTexto(meta).then(function (r) {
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
          '<div class="detail" style="margin-top:16px">Texto de ' +
            esc(l.meta.fonteNome || "Project Gutenberg") +
            " (domínio público)" +
            (l.meta.fonte === "ia"
              ? " — digitalização antiga, o texto pode ter erros de leitura da página" : "") +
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
            return cache.delete(chaveCacheLivro(l.meta));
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

    /* Pré-busca leve em segundo plano (só catálogo, ~poucos KB,
       guardado no aparelho): as categorias mais prováveis já
       abrem na hora. O texto de livro nunca é pré-baixado. */
    setTimeout(function () {
      ["classicos-pt", "ficcao"].forEach(function (chave, i) {
        setTimeout(function () {
          if (estado.consulta > 0) return; /* ele já está usando */
          var salvo = { busca: estado.busca, topicoChave: estado.topicoChave,
                        assunto: estado.assunto, idiomas: estado.idiomas };
          var cat = CATEGORIAS.filter(function (c) { return c[0] === chave; })[0];
          estado.busca = ""; estado.topicoChave = chave;
          estado.assunto = cat ? cat[4] : null;
          if (chave === "classicos-pt") estado.idiomas = "pt";
          consultarCatalogo(1, null).catch(function () {}).finally(function () {
            if (estado.consulta === 0) {
              estado.busca = salvo.busca; estado.topicoChave = salvo.topicoChave;
              estado.assunto = salvo.assunto; estado.idiomas = salvo.idiomas;
            }
          });
        }, i * 1200);
      });
    }, 1800);
  }

  window.AresAbaBiblioteca = { iniciar: iniciar };
})();
