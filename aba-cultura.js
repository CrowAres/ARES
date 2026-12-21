/* ================================================================
   Ares — aba Cultura, expansão "50 ideias" (ideias 33 a 39):
     33 Livro do dia ......... Gutendex (catálogo do Project Gutenberg)
     34 Busca de livros ...... Open Library (só busca ao interagir)
     35 Jogos grátis ......... FreeToGame (CORS aberto; robô de reserva)
     36 Pokémon do dia ....... PokéAPI (número determinístico pela data)
     37 Puzzle de xadrez ..... Lichess (tabuleiro a partir do FEN)
     38 Carta de Magic do dia  Scryfall (busca determinística pela data)
     39 Receita do dia ....... TheMealDB (categoria determinística)

   Contrato (igual às outras abas da expansão):
     window.AresAbaCultura = { iniciar(ctx) }
     ctx = { esc, urlSegura, brl, buscarJSON(url, ms),
             buscarRobo(), carregarBiblioteca, getPosicao,
             pedirLocalizacao, aoLocalizar(cb), secao }
   As subseções e cards são anexados em ctx.secao usando só as
   classes que já existem no index.html (h3.sub, div.grid,
   section.card[.wide], div.label, div.big, div.detail, ul.lista,
   div.campos, button.secundario). IDs com prefixo ex-.
   Paleta preto/branco/vermelho discreto, sem brilho (glow).

   Segurança: todo texto/URL vindo da rede passa por esc() e
   urlSegura(), inclusive imagens. Nenhuma chave paga ou secreta:
   TheMealDB usa a chave de teste pública "1" da própria API.
   Cada card falha sozinho, com aviso, link da fonte e botão de
   tentar de novo. "Do dia" é determinístico pela data local:
   o mesmo item o dia todo, sem depender de sorteio.
   ================================================================ */
(function () {
  "use strict";
  if (window.AresAbaCultura) return;

  var iniciado = false;

  function iniciar(ctx) {
    if (iniciado || !ctx || !ctx.secao) return;
    iniciado = true;

    var esc = ctx.esc;
    var urlSegura = ctx.urlSegura;
    var buscarJSON = ctx.buscarJSON;
    var secao = ctx.secao;

    /* ---------- utilidades ---------- */

    function dois(n) { return (n < 10 ? "0" : "") + n; }

    function hojeISO() {
      var d = new Date();
      return d.getFullYear() + "-" + dois(d.getMonth() + 1) + "-" + dois(d.getDate());
    }

    /* Semente estável do dia (FNV-1a sobre data + sal): cada card
       sorteia o "seu" item, mas o mesmo o dia inteiro. */
    function semente(sal) {
      var s = hojeISO() + "|" + sal;
      var h = 2166136261;
      for (var i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }

    /* Cache do dia (localStorage): poupa rede ao reabrir o app e
       fixa o item quando a fonte só oferece sorteio. */
    function lerCache(chave) {
      try {
        var bruto = JSON.parse(localStorage.getItem(chave) || "null");
        if (bruto && bruto.data === hojeISO() && bruto.item) return bruto.item;
      } catch (e) { /* sem armazenamento, sem problema */ }
      return null;
    }
    function gravarCache(chave, item) {
      try {
        localStorage.setItem(chave, JSON.stringify({ data: hojeISO(), item: item }));
      } catch (e) { /* idem */ }
    }

    function linkHTML(url, texto) {
      var u = urlSegura(url);
      if (u === "#") return esc(texto);
      return '<a href="' + esc(u) + '" target="_blank" rel="noopener" ' +
        'style="color:#a8a8a8">' + esc(texto) + "</a>";
    }

    function imgHTML(url, alt, estilo) {
      var u = urlSegura(url);
      if (u === "#") return "";
      return '<img src="' + esc(u) + '" alt="' + esc(alt) + '" loading="lazy" ' +
        'style="' + estilo + '">';
    }

    var ESTILO_CAPA = "width:110px;max-width:40%;border-radius:10px;float:left;" +
      "margin:4px 14px 8px 0;border:1px solid rgba(255,255,255,.18);background:#111";
    var ESTILO_FOTO = "width:100%;max-height:280px;object-fit:cover;border-radius:14px;" +
      "margin-top:12px;display:block;border:1px solid rgba(255,255,255,.18);background:#111";

    function subsecao(titulo) {
      var h = document.createElement("h3");
      h.className = "sub";
      h.textContent = titulo;
      var grid = document.createElement("div");
      grid.className = "grid";
      secao.appendChild(h);
      secao.appendChild(grid);
      return grid;
    }

    /* Cria o card e devolve o corpo (div) onde o conteúdo entra. */
    function criarCard(grid, rotulo, idCorpo, largo) {
      var card = document.createElement("section");
      card.className = "card" + (largo ? " wide" : "");
      card.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
        '<div id="' + idCorpo + '"><div class="detail">buscando…</div></div>';
      grid.appendChild(card);
      return card.querySelector("#" + idCorpo);
    }

    /* Falha graciosa: aviso + link da fonte + tentar de novo. */
    function mostrarErro(corpo, mensagem, urlFonte, textoFonte, tentarDeNovo) {
      corpo.innerHTML = '<div class="detail">' + esc(mensagem) + " " +
        linkHTML(urlFonte, textoFonte) + "</div>" +
        '<button type="button" class="secundario" style="margin-left:0">Tentar de novo</button>';
      var botao = corpo.querySelector("button");
      if (botao && tentarDeNovo) botao.addEventListener("click", tentarDeNovo);
    }

    function dataBR(iso) {
      var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
      if (!m) return "";
      return m[3] + "/" + m[2] + "/" + m[1];
    }

    /* ============================================================
       33 · Livro do dia — Gutendex
       CORS aberto (Access-Control-Allow-Origin: * no código do
       projeto), mas o serviço é instável/lento: timeout folgado,
       cache do dia e, se falhar, aviso + link do Gutenberg.
       Determinístico: página dos mais populares + posição, ambos
       derivados da data.
       ============================================================ */
    function desenharLivro(corpo, livro) {
      var autores = (livro.autores || []).map(function (a) {
        var anos = "";
        if (a.nascimento || a.morte) {
          anos = " (" + (a.nascimento || "?") + "–" + (a.morte || "?") + ")";
        }
        return a.nome + anos;
      }).join("; ");
      var html = imgHTML(livro.capa, "Capa de " + livro.titulo, ESTILO_CAPA) +
        '<div class="big" style="font-size:22px;line-height:1.3">' + esc(livro.titulo) + "</div>" +
        (autores ? '<div class="detail">' + esc(autores) + "</div>" : "") +
        (livro.assuntos && livro.assuntos.length
          ? '<div class="detail">' + esc(livro.assuntos.slice(0, 3).join(" · ")) + "</div>" : "") +
        '<div class="detail" style="clear:both">Clássico em domínio público, título no ' +
        "idioma original" +
        (livro.idiomas && livro.idiomas.length
          ? " (" + esc(livro.idiomas.join(", ").toUpperCase()) + ")" : "") +
        (livro.baixados ? " · " + Number(livro.baixados).toLocaleString("pt-BR") +
          " downloads no Gutenberg" : "") + ".</div>" +
        '<div class="detail">' + linkHTML(livro.link, "Ver no Project Gutenberg") +
        (livro.lerOnline ? " · " + linkHTML(livro.lerOnline, "Ler online") : "") + "</div>" +
        (livro.reserva
          ? '<div class="detail">O Gutendex não respondeu agora; este clássico ' +
            "veio da lista embutida do Ares (mesmo livro o dia todo).</div>" : "") +
        '<div class="detail">Fonte: ' + linkHTML("https://gutendex.com", "Gutendex") +
        " / Project Gutenberg.</div>";
      corpo.innerHTML = html;
    }

    /* Reserva embutida (IDs conferidos no gutenberg.org em
       21/12/2026): se o Gutendex estiver fora do ar, o card mostra
       um clássico desta lista, determinístico pela data, em vez de
       só um aviso. Inclui Machado e Eça em português. */
    var CLASSICOS_RESERVA = [
      [55752, "Dom Casmurro", "Machado de Assis", "pt"],
      [54829, "Memórias Póstumas de Brás Cubas", "Machado de Assis", "pt"],
      [40409, "Os Maias", "Eça de Queirós", "pt"],
      [84, "Frankenstein", "Mary Shelley", "en"],
      [1342, "Pride and Prejudice", "Jane Austen", "en"],
      [11, "Alice's Adventures in Wonderland", "Lewis Carroll", "en"],
      [1661, "The Adventures of Sherlock Holmes", "Arthur Conan Doyle", "en"],
      [2701, "Moby Dick", "Herman Melville", "en"],
      [98, "A Tale of Two Cities", "Charles Dickens", "en"],
      [345, "Dracula", "Bram Stoker", "en"],
      [174, "The Picture of Dorian Gray", "Oscar Wilde", "en"],
      [1232, "The Prince", "Niccolò Machiavelli", "en"],
      [5200, "Metamorphosis", "Franz Kafka", "en"],
      [1400, "Great Expectations", "Charles Dickens", "en"],
      [46, "A Christmas Carol", "Charles Dickens", "en"],
      [76, "Adventures of Huckleberry Finn", "Mark Twain", "en"],
      [74, "The Adventures of Tom Sawyer", "Mark Twain", "en"],
      [2591, "Grimms' Fairy Tales", "Jacob e Wilhelm Grimm", "en"],
      [4300, "Ulysses", "James Joyce", "en"],
      [1952, "The Yellow Wallpaper", "Charlotte Perkins Gilman", "en"],
      [2554, "Crime and Punishment", "Fyodor Dostoyevsky", "en"],
      [2600, "War and Peace", "Leo Tolstoy", "en"],
      [1184, "The Count of Monte Cristo", "Alexandre Dumas", "en"]
    ];

    function livroReserva() {
      var item = CLASSICOS_RESERVA[semente("livro-reserva") % CLASSICOS_RESERVA.length];
      return {
        titulo: item[1],
        autores: [{ nome: item[2] }],
        assuntos: [],
        idiomas: [item[3]],
        baixados: 0,
        capa: "https://www.gutenberg.org/cache/epub/" + item[0] +
          "/pg" + item[0] + ".cover.medium.jpg",
        lerOnline: "https://www.gutenberg.org/files/" + item[0] +
          "/" + item[0] + "-h/" + item[0] + "-h.htm",
        link: "https://www.gutenberg.org/ebooks/" + item[0],
        reserva: true
      };
    }

    function carregarLivroDoDia(corpo) {
      var cache = lerCache("ares-ex-livro-dia");
      if (cache) { desenharLivro(corpo, cache); return; }
      corpo.innerHTML = '<div class="detail">buscando o clássico de hoje…</div>';
      var pagina = (semente("livro-pagina") % 25) + 1;
      buscarJSON("https://gutendex.com/books/?sort=popular&page=" + pagina, 15000)
        .then(function (d) {
          var lista = (d && d.results) || [];
          if (!lista.length) throw new Error("vazio");
          var b = lista[semente("livro-item") % lista.length];
          var formatos = b.formats || {};
          var lerOnline = "";
          Object.keys(formatos).forEach(function (k) {
            if (!lerOnline && k.indexOf("text/html") === 0) lerOnline = formatos[k];
          });
          var id = parseInt(b.id, 10);
          var livro = {
            titulo: String(b.title || "Sem título"),
            autores: (b.authors || []).map(function (a) {
              return { nome: String(a.name || ""), nascimento: a.birth_year, morte: a.death_year };
            }),
            assuntos: (b.subjects || []).map(String),
            idiomas: (b.languages || []).map(String),
            baixados: b.download_count || 0,
            capa: formatos["image/jpeg"] || "",
            lerOnline: lerOnline,
            link: isFinite(id) ? "https://www.gutenberg.org/ebooks/" + id
                               : "https://www.gutenberg.org"
          };
          gravarCache("ares-ex-livro-dia", livro);
          desenharLivro(corpo, livro);
        })
        .catch(function () {
          var reserva = livroReserva();
          gravarCache("ares-ex-livro-dia", reserva);
          desenharLivro(corpo, reserva);
        });
    }

    /* ============================================================
       34 · Busca de livros — Open Library
       Só busca quando a pessoa digita e confirma (botão ou Enter).
       Capa montada a partir do cover_i numérico validado; link a
       partir da chave /works/OL...W validada.
       ============================================================ */
    function montarBuscaLivros(corpo) {
      corpo.innerHTML =
        '<div class="campos"><label>Título ou autor' +
        '<input id="ex-busca-livros-texto" type="search" ' +
        'placeholder="Ex.: Dom Casmurro, Clarice Lispector…"></label></div>' +
        '<button type="button" id="ex-busca-livros-botao">Buscar</button>' +
        '<div id="ex-busca-livros-resultado">' +
        '<div class="detail">Catálogo da Open Library (Internet Archive), ' +
        "com capas e ano da primeira edição.</div></div>";
      var entrada = corpo.querySelector("#ex-busca-livros-texto");
      var botao = corpo.querySelector("#ex-busca-livros-botao");
      var resultado = corpo.querySelector("#ex-busca-livros-resultado");
      var buscando = false;

      function buscar() {
        var termo = entrada.value.trim();
        if (!termo) {
          resultado.innerHTML = '<div class="detail">Digite um título ou autor para buscar.</div>';
          return;
        }
        if (buscando) return;
        buscando = true;
        resultado.innerHTML = '<div class="detail">buscando na Open Library…</div>';
        var url = "https://openlibrary.org/search.json?q=" + encodeURIComponent(termo) +
          "&limit=8&fields=title,author_name,first_publish_year,cover_i,key";
        buscarJSON(url, 20000).then(function (d) {
          buscando = false;
          var docs = (d && d.docs) || [];
          if (!docs.length) {
            resultado.innerHTML = '<div class="detail">Nada encontrado para “' +
              esc(termo) + "”. Tente outro título ou autor.</div>";
            return;
          }
          var itens = docs.map(function (doc) {
            var capaId = parseInt(doc.cover_i, 10);
            var capa = isFinite(capaId) && capaId > 0
              ? "https://covers.openlibrary.org/b/id/" + capaId + "-M.jpg" : "";
            var chave = /^\/works\/OL\d+W$/.test(String(doc.key || "")) ? doc.key : "";
            var link = chave ? "https://openlibrary.org" + chave : "https://openlibrary.org";
            var autores = (doc.author_name || []).slice(0, 3).join(", ");
            var ano = doc.first_publish_year ? " · " + doc.first_publish_year : "";
            return "<li>" + imgHTML(capa, "", "") +
              '<span class="texto-item"><a href="' + esc(urlSegura(link)) +
              '" target="_blank" rel="noopener">' + esc(doc.title || "Sem título") + "</a>" +
              (autores || ano
                ? '<div class="fonte">' + esc(autores) + esc(ano) + "</div>" : "") +
              "</span></li>";
          }).join("");
          resultado.innerHTML = '<ul class="lista com-capa">' + itens + "</ul>" +
            '<div class="detail">Fonte: ' +
            linkHTML("https://openlibrary.org", "Open Library") + ".</div>";
        }).catch(function () {
          buscando = false;
          resultado.innerHTML = '<div class="detail">A busca falhou agora. ' +
            linkHTML("https://openlibrary.org", "Abrir a Open Library") + "</div>";
        });
      }

      botao.addEventListener("click", buscar);
      entrada.addEventListener("keydown", function (e) {
        if (e.key === "Enter") buscar();
      });
    }

    /* ============================================================
       35 · Jogos grátis — FreeToGame
       Verificado em 21/12/2026: a API responde com
       Access-Control-Allow-Origin: *, então busca direto. Se um
       dia falhar, usa o campo do robô dados.jogos_gratis
       ([{titulo, plataforma, capa, link, descricao}]); se nem isso
       houver, aviso + link. Mostra os 6 lançamentos mais recentes.
       ============================================================ */
    function desenharJogos(corpo, jogos, origem) {
      var itens = jogos.slice(0, 6).map(function (j) {
        var meta = [j.plataforma, j.genero, dataBR(j.lancamento)]
          .filter(Boolean).join(" · ");
        return "<li>" + imgHTML(j.capa, "", "") +
          '<span class="texto-item"><a href="' + esc(urlSegura(j.link)) +
          '" target="_blank" rel="noopener">' + esc(j.titulo) + "</a>" +
          (meta ? '<div class="fonte">' + esc(meta) + "</div>" : "") +
          (j.descricao ? '<div class="fonte">' + esc(j.descricao) + "</div>" : "") +
          "</span></li>";
      }).join("");
      corpo.innerHTML = '<ul class="lista com-capa">' + itens + "</ul>" +
        '<div class="detail">Descrições em inglês. Fonte: ' +
        linkHTML("https://www.freetogame.com", "FreeToGame") +
        (origem === "robo" ? " (via robô diário)" : "") + ".</div>";
    }

    function carregarJogos(corpo) {
      var cache = lerCache("ares-ex-jogos-dia");
      if (cache && cache.length) { desenharJogos(corpo, cache, "cache"); return; }
      corpo.innerHTML = '<div class="detail">buscando jogos grátis recentes…</div>';
      buscarJSON("https://www.freetogame.com/api/games?sort-by=release-date", 20000)
        .then(function (lista) {
          if (!Array.isArray(lista) || !lista.length) throw new Error("vazio");
          var jogos = lista.slice(0, 6).map(function (g) {
            return {
              titulo: String(g.title || "Sem título"),
              plataforma: String(g.platform || ""),
              genero: String(g.genre || ""),
              lancamento: String(g.release_date || ""),
              capa: String(g.thumbnail || ""),
              link: String(g.freetogame_profile_url || g.game_url || "https://www.freetogame.com"),
              descricao: String(g.short_description || "")
            };
          });
          gravarCache("ares-ex-jogos-dia", jogos);
          desenharJogos(corpo, jogos, "api");
        })
        .catch(function () {
          /* Reserva: campo do robô diário. */
          var promessa = ctx.buscarRobo ? ctx.buscarRobo() : Promise.resolve(null);
          promessa.then(function (robo) {
            var doRobo = robo && Array.isArray(robo.jogos_gratis) ? robo.jogos_gratis : null;
            if (doRobo && doRobo.length) {
              desenharJogos(corpo, doRobo.map(function (j) {
                return {
                  titulo: String(j.titulo || "Sem título"),
                  plataforma: String(j.plataforma || ""),
                  genero: "",
                  lancamento: "",
                  capa: String(j.capa || ""),
                  link: String(j.link || "https://www.freetogame.com"),
                  descricao: String(j.descricao || "")
                };
              }), "robo");
            } else {
              mostrarErro(corpo,
                "Não deu para buscar os jogos grátis agora. A lista completa fica em:",
                "https://www.freetogame.com", "FreeToGame",
                function () { carregarJogos(corpo); });
            }
          }).catch(function () {
            mostrarErro(corpo,
              "Não deu para buscar os jogos grátis agora. A lista completa fica em:",
              "https://www.freetogame.com", "FreeToGame",
              function () { carregarJogos(corpo); });
          });
        });
    }

    /* ============================================================
       36 · Pokémon do dia — PokéAPI
       Número determinístico 1–1025 pela data. A PokéAPI não tem
       nomes em português (conferido), então o nome vai rotulado em
       inglês; os tipos são traduzidos aqui (nomes oficiais PT-BR).
       Arte oficial vem de raw.githubusercontent.com (img-src https:
       já cobre; connect-src precisa de https://pokeapi.co).
       ============================================================ */
    var TIPOS_PT = {
      normal: "Normal", fire: "Fogo", water: "Água", electric: "Elétrico",
      grass: "Planta", ice: "Gelo", fighting: "Lutador", poison: "Veneno",
      ground: "Terra", flying: "Voador", psychic: "Psíquico", bug: "Inseto",
      rock: "Pedra", ghost: "Fantasma", dragon: "Dragão", dark: "Sombrio",
      steel: "Aço", fairy: "Fada"
    };

    function carregarPokemon(corpo) {
      var numero = (semente("pokemon") % 1025) + 1;
      corpo.innerHTML = '<div class="detail">buscando o Pokémon nº ' + numero + "…</div>";
      buscarJSON("https://pokeapi.co/api/v2/pokemon/" + numero, 20000)
        .then(function (p) {
          var nome = String(p.name || "").replace(/-/g, " ");
          nome = nome.charAt(0).toUpperCase() + nome.slice(1);
          var tipos = (p.types || []).map(function (t) {
            var en = t && t.type ? String(t.type.name || "") : "";
            return TIPOS_PT[en] || en;
          }).filter(Boolean).join(" · ");
          var arte = "";
          try {
            arte = p.sprites.other["official-artwork"].front_default || "";
          } catch (e) { arte = ""; }
          if (!arte && p.sprites) arte = p.sprites.front_default || "";
          var altura = p.height ? (p.height / 10).toLocaleString("pt-BR",
            { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " m" : "";
          var peso = p.weight ? (p.weight / 10).toLocaleString("pt-BR",
            { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " kg" : "";
          var habilidades = (p.abilities || []).map(function (a) {
            return a && a.ability ? String(a.ability.name || "").replace(/-/g, " ") : "";
          }).filter(Boolean).join(", ");
          corpo.innerHTML =
            imgHTML(arte, "Arte oficial de " + nome,
              "width:170px;max-width:60%;display:block;margin:6px auto 4px;background:transparent") +
            '<div class="big" style="font-size:24px;text-align:center">' + esc(nome) +
            ' <span style="color:#a8a8a8;font-size:16px">nº ' + numero + "</span></div>" +
            (tipos ? '<div class="detail" style="text-align:center">Tipo: ' +
              esc(tipos) + "</div>" : "") +
            '<div class="detail" style="text-align:center">' +
            esc([altura && "Altura " + altura, peso && "Peso " + peso]
              .filter(Boolean).join(" · ")) + "</div>" +
            (habilidades ? '<div class="detail">Habilidades (em inglês): ' +
              esc(habilidades) + "</div>" : "") +
            '<div class="detail">Nome em inglês — a PokéAPI não tem português; ' +
            "tipos traduzidos. Fonte: " +
            linkHTML("https://pokeapi.co", "PokéAPI") +
            ". Pokémon é marca da Nintendo / Creatures / GAME FREAK.</div>";
        })
        .catch(function () {
          mostrarErro(corpo, "Não deu para buscar o Pokémon de hoje.",
            "https://pokeapi.co", "PokéAPI",
            function () { carregarPokemon(corpo); });
        });
    }

    /* ============================================================
       37 · Puzzle de xadrez diário — Lichess
       A API devolve puzzle.fen (posição inicial, já com o último
       lance do oponente aplicado), puzzle.solution em UCI
       (ex.: "g3e4") e os temas. O tabuleiro é desenhado com peças
       Unicode a partir do FEN, virado para o lado que joga.
       "Revelar solução" traduz os lances (peça, captura, promoção)
       simulando a posição. Crédito ao Lichess, projeto aberto.
       ============================================================ */
    var PECAS = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
    var PECAS_PT = { k: "Rei", q: "Dama", r: "Torre", b: "Bispo", n: "Cavalo", p: "Peão" };
    var TEMAS_PT = {
      mate: "mate", mateIn1: "mate em 1", mateIn2: "mate em 2",
      mateIn3: "mate em 3", mateIn4: "mate em 4", mateIn5: "mate em 5",
      short: "curto", long: "longo", veryLong: "muito longo",
      endgame: "final", middlegame: "meio-jogo", opening: "abertura",
      fork: "garfo", pin: "cravada", skewer: "espeto",
      discoveredAttack: "ataque descoberto", discoveredCheck: "xeque descoberto",
      doubleCheck: "xeque duplo", sacrifice: "sacrifício",
      hangingPiece: "peça pendurada", trappedPiece: "peça presa",
      attraction: "atração", deflection: "desvio", clearance: "liberação",
      interference: "interferência", zugzwang: "zugzwang",
      promotion: "promoção", underPromotion: "subpromoção",
      enPassant: "en passant", castling: "roque",
      advancedPawn: "peão avançado", backRankMate: "mate na última fileira",
      smotheredMate: "mate sufocado", cornerMate: "mate no canto",
      defensiveMove: "lance defensivo", quietMove: "lance quieto",
      crushing: "esmagador", advantage: "vantagem", equality: "igualdade",
      oneMove: "um lance", capturingDefender: "capturar o defensor",
      exposedKing: "rei exposto", kingsideAttack: "ataque na ala do rei",
      queensideAttack: "ataque na ala da dama"
    };

    /* FEN -> { casas: [64] com letra da peça ou "", vez: "w"|"b" }.
       Índice 0 = a8, 63 = h1 (ordem de leitura do FEN). */
    function lerFen(fen) {
      var partes = String(fen || "").trim().split(/\s+/);
      var fileiras = (partes[0] || "").split("/");
      if (fileiras.length !== 8) return null;
      var casas = [];
      for (var f = 0; f < 8; f++) {
        var linha = fileiras[f];
        for (var i = 0; i < linha.length; i++) {
          var c = linha.charAt(i);
          if (/[1-8]/.test(c)) {
            for (var k = 0; k < Number(c); k++) casas.push("");
          } else if (/[kqrbnpKQRBNP]/.test(c)) {
            casas.push(c);
          } else {
            return null;
          }
        }
        if (casas.length !== (f + 1) * 8) return null;
      }
      return { casas: casas, vez: partes[1] === "b" ? "b" : "w" };
    }

    function nomeCasa(idx) {
      return "abcdefgh".charAt(idx % 8) + (8 - Math.floor(idx / 8));
    }
    function indiceCasa(nome) {
      var col = "abcdefgh".indexOf(nome.charAt(0));
      var fil = 8 - Number(nome.charAt(1));
      if (col < 0 || fil < 0 || fil > 7) return -1;
      return fil * 8 + col;
    }

    function desenharTabuleiro(pos) {
      /* Virado para o lado que joga: brancas embaixo se vez = w. */
      var ordem = [];
      var f, c;
      if (pos.vez === "w") {
        for (f = 0; f < 8; f++) for (c = 0; c < 8; c++) ordem.push(f * 8 + c);
      } else {
        for (f = 7; f >= 0; f--) for (c = 7; c >= 0; c--) ordem.push(f * 8 + c);
      }
      var html = '<div role="img" aria-label="Tabuleiro do puzzle de xadrez de hoje" ' +
        'style="display:grid;grid-template-columns:repeat(8,1fr);max-width:340px;' +
        'margin:12px auto;border:1px solid rgba(255,255,255,.3);border-radius:8px;overflow:hidden">';
      ordem.forEach(function (idx) {
        var clara = (Math.floor(idx / 8) + (idx % 8)) % 2 === 0;
        var peca = pos.casas[idx];
        var branca = peca && peca === peca.toUpperCase();
        var glifo = peca ? PECAS[peca.toLowerCase()] : "";
        var titulo = nomeCasa(idx) + (peca
          ? ": " + PECAS_PT[peca.toLowerCase()] + (branca ? " branco" : " preto") : "");
        html += '<div title="' + esc(titulo) + '" style="aspect-ratio:1;display:grid;' +
          "place-items:center;font-size:clamp(20px,6vw,32px);line-height:1;background:" +
          (clara ? "#d9d9d9" : "#6e6e6e") + ";color:" + (branca ? "#ffffff" : "#0a0a0a") +
          (branca ? ";-webkit-text-stroke:1.2px #111" : "") + '">' + glifo + "</div>";
      });
      return html + "</div>";
    }

    /* Traduz a solução UCI simulando a posição (captura, roque,
       en passant e promoção incluídos). */
    function traduzirSolucao(pos, solucao) {
      var casas = pos.casas.slice();
      var vez = pos.vez;
      var textos = [];
      (solucao || []).forEach(function (uci) {
        var m = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(String(uci || ""));
        if (!m) { textos.push(String(uci)); return; }
        var de = indiceCasa(m[1]), para = indiceCasa(m[2]);
        var peca = casas[de] || "";
        var tipo = peca.toLowerCase();
        var captura = !!casas[para];
        var enPassant = tipo === "p" && !captura && (de % 8) !== (para % 8);
        if (enPassant) captura = true;
        var roque = tipo === "k" && Math.abs((para % 8) - (de % 8)) === 2;
        var texto;
        if (roque) {
          texto = (para % 8) === 6 ? "Roque pequeno (O-O)" : "Roque grande (O-O-O)";
        } else {
          texto = (PECAS_PT[tipo] || "Peça") + " " + m[1] +
            (captura ? " captura em " : " → ") + m[2];
          if (enPassant) texto += " (en passant)";
          if (m[3]) texto += ", promovendo a " + (PECAS_PT[m[3]] || m[3]);
        }
        textos.push((vez === "w" ? "Brancas: " : "Pretas: ") + texto);
        /* aplica o lance */
        casas[para] = m[3]
          ? (peca === peca.toUpperCase() ? m[3].toUpperCase() : m[3])
          : peca;
        casas[de] = "";
        if (enPassant) casas[Math.floor(de / 8) * 8 + (para % 8)] = "";
        if (roque) {
          var fil = Math.floor(de / 8) * 8;
          if ((para % 8) === 6) { casas[fil + 5] = casas[fil + 7]; casas[fil + 7] = ""; }
          else { casas[fil + 3] = casas[fil + 0]; casas[fil + 0] = ""; }
        }
        vez = vez === "w" ? "b" : "w";
      });
      return textos;
    }

    function carregarXadrez(corpo) {
      corpo.innerHTML = '<div class="detail">buscando o puzzle de hoje no Lichess…</div>';
      buscarJSON("https://lichess.org/api/puzzle/daily", 20000)
        .then(function (d) {
          var puzzle = (d && d.puzzle) || {};
          var pos = lerFen(puzzle.fen);
          var id = /^[A-Za-z0-9]+$/.test(String(puzzle.id || "")) ? puzzle.id : "";
          var linkPuzzle = id ? "https://lichess.org/training/" + id
                              : "https://lichess.org/training";
          if (!pos) {
            /* Sem posição utilizável: aviso + link direto do puzzle. */
            corpo.innerHTML = '<div class="detail">O puzzle de hoje está no Lichess: ' +
              linkHTML(linkPuzzle, "resolver no Lichess") + ".</div>" +
              '<div class="detail">Fonte: ' + linkHTML("https://lichess.org", "Lichess") +
              " (projeto aberto e gratuito).</div>";
            return;
          }
          var temas = (puzzle.themes || []).map(function (t) {
            return TEMAS_PT[t] || String(t);
          }).join(" · ");
          var lances = traduzirSolucao(pos, puzzle.solution);
          corpo.innerHTML =
            '<div class="detail" style="text-align:center">Sua vez: <strong>' +
            (pos.vez === "w" ? "brancas" : "pretas") + "</strong>" +
            (puzzle.rating ? " · dificuldade " + esc(puzzle.rating) : "") + "</div>" +
            desenharTabuleiro(pos) +
            (temas ? '<div class="detail">Temas: ' + esc(temas) + "</div>" : "") +
            '<button type="button" class="secundario" id="ex-xadrez-revelar" ' +
            'style="margin-left:0">Revelar solução</button>' +
            '<div id="ex-xadrez-solucao"></div>' +
            '<div class="detail">' + linkHTML(linkPuzzle, "Resolver jogando no Lichess") +
            " · Fonte: " + linkHTML("https://lichess.org", "Lichess") +
            " (projeto aberto e gratuito).</div>";
          var botao = corpo.querySelector("#ex-xadrez-revelar");
          var caixa = corpo.querySelector("#ex-xadrez-solucao");
          botao.addEventListener("click", function () {
            if (caixa.innerHTML) {
              caixa.innerHTML = "";
              botao.textContent = "Revelar solução";
            } else {
              caixa.innerHTML = '<ul class="lista">' + lances.map(function (t, i) {
                return "<li>" + (i + 1) + ". " + esc(t) + "</li>";
              }).join("") + "</ul>";
              botao.textContent = "Esconder solução";
            }
          });
        })
        .catch(function () {
          mostrarErro(corpo, "Não deu para buscar o puzzle de hoje.",
            "https://lichess.org/training", "Puzzles do Lichess",
            function () { carregarXadrez(corpo); });
        });
    }

    /* ============================================================
       38 · Carta de Magic do dia — Scryfall
       Determinística: índice global pela data sobre a busca
       game:paper ordenada por lançamento (175 por página). Se a
       busca falhar, cai para /cards/random com cache do dia.
       ============================================================ */
    function resumirCarta(c) {
      var face = (c.card_faces && c.card_faces[0]) || {};
      var imagem = (c.image_uris && c.image_uris.normal) ||
        (face.image_uris && face.image_uris.normal) || "";
      var texto = String(c.oracle_text || face.oracle_text || "");
      if (texto.length > 320) texto = texto.slice(0, 317) + "…";
      return {
        nome: String(c.name || "Sem nome"),
        tipo: String(c.type_line || face.type_line || ""),
        custo: String(c.mana_cost || face.mana_cost || ""),
        texto: texto,
        raridade: String(c.rarity || ""),
        colecao: String(c.set_name || ""),
        precoUsd: c.prices && c.prices.usd ? String(c.prices.usd) : "",
        imagem: imagem,
        link: String(c.scryfall_uri || "https://scryfall.com")
      };
    }

    function desenharCarta(corpo, carta) {
      var raridades = { common: "comum", uncommon: "incomum", rare: "rara",
        mythic: "mítica", special: "especial", bonus: "bônus" };
      corpo.innerHTML =
        imgHTML(carta.imagem, "Carta " + carta.nome,
          "width:220px;max-width:75%;display:block;margin:10px auto;border-radius:12px;" +
          "border:1px solid rgba(255,255,255,.18);background:#111") +
        '<div class="big" style="font-size:22px;text-align:center">' + esc(carta.nome) + "</div>" +
        (carta.tipo ? '<div class="detail" style="text-align:center">' + esc(carta.tipo) +
          (carta.custo ? " · " + esc(carta.custo) : "") + "</div>" : "") +
        (carta.texto ? '<div class="detail">' + esc(carta.texto) + "</div>" : "") +
        '<div class="detail">' +
        esc([carta.colecao,
             raridades[carta.raridade] || carta.raridade,
             carta.precoUsd ? "US$ " + carta.precoUsd.replace(".", ",") : ""]
            .filter(Boolean).join(" · ")) + "</div>" +
        '<div class="detail">Texto da carta em inglês. ' +
        linkHTML(carta.link, "Ver no Scryfall") + "</div>" +
        '<div class="detail">Dados e imagem: ' +
        linkHTML("https://scryfall.com", "Scryfall") +
        ". Magic: The Gathering é marca da Wizards of the Coast; " +
        "conteúdo de fã, sem endosso oficial.</div>";
    }

    function carregarCarta(corpo) {
      var cache = lerCache("ares-ex-magic-dia");
      if (cache) { desenharCarta(corpo, cache); return; }
      corpo.innerHTML = '<div class="detail">embaralhando o grimório de hoje…</div>';
      var base = "https://api.scryfall.com/cards/search?q=game%3Apaper" +
        "&unique=cards&order=released&dir=asc&page=";
      buscarJSON(base + "1", 20000).then(function (d1) {
        var total = Number(d1 && d1.total_cards) || 0;
        var porPagina = ((d1 && d1.data) || []).length || 175;
        if (!total) throw new Error("vazio");
        var indice = semente("magic") % total;
        var pagina = Math.floor(indice / porPagina) + 1;
        var posicao = indice % porPagina;
        var promessa = pagina === 1 ? Promise.resolve(d1)
                                     : buscarJSON(base + pagina, 20000);
        return promessa.then(function (d) {
          var carta = ((d && d.data) || [])[posicao] ||
            ((d && d.data) || [])[0];
          if (!carta) throw new Error("vazio");
          var resumo = resumirCarta(carta);
          gravarCache("ares-ex-magic-dia", resumo);
          desenharCarta(corpo, resumo);
        });
      }).catch(function () {
        /* Reserva: carta aleatória, fixada pelo cache do dia. */
        buscarJSON("https://api.scryfall.com/cards/random", 20000)
          .then(function (c) {
            var resumo = resumirCarta(c);
            gravarCache("ares-ex-magic-dia", resumo);
            desenharCarta(corpo, resumo);
          })
          .catch(function () {
            mostrarErro(corpo, "Não deu para buscar a carta de hoje.",
              "https://scryfall.com", "Scryfall",
              function () { carregarCarta(corpo); });
          });
      });
    }

    /* ============================================================
       39 · Receita do dia — TheMealDB (chave de teste pública "1")
       Determinística sem baixar lista gigante: categoria pela data
       -> lista enxuta da categoria -> receita completa pelo id.
       Se falhar, random.php com cache do dia. Em inglês, rotulado.
       ============================================================ */
    var CATEGORIAS_RECEITA = ["Beef", "Breakfast", "Chicken", "Dessert",
      "Goat", "Lamb", "Miscellaneous", "Pasta", "Pork", "Seafood",
      "Side", "Starter", "Vegan", "Vegetarian"];

    function resumirReceita(m) {
      var ingredientes = [];
      for (var i = 1; i <= 20; i++) {
        var nome = String(m["strIngredient" + i] || "").trim();
        var medida = String(m["strMeasure" + i] || "").trim();
        if (nome) ingredientes.push(medida ? medida + " " + nome : nome);
      }
      return {
        nome: String(m.strMeal || "Sem nome"),
        categoria: String(m.strCategory || ""),
        origem: String(m.strArea || m.strCountry || ""),
        foto: String(m.strMealThumb || ""),
        ingredientes: ingredientes,
        video: String(m.strYoutube || ""),
        fonte: String(m.strSource || "")
      };
    }

    function desenharReceita(corpo, receita) {
      var mostrados = receita.ingredientes.slice(0, 8);
      var resto = receita.ingredientes.length - mostrados.length;
      corpo.innerHTML =
        imgHTML(receita.foto, "Foto de " + receita.nome, ESTILO_FOTO) +
        '<div class="big" style="font-size:22px;line-height:1.3">' +
        esc(receita.nome) + "</div>" +
        '<div class="detail">' +
        esc([receita.categoria, receita.origem].filter(Boolean).join(" · ")) +
        " (em inglês)</div>" +
        (mostrados.length
          ? '<ul class="lista">' + mostrados.map(function (ing) {
              return "<li>" + esc(ing) + "</li>";
            }).join("") + "</ul>" +
            (resto > 0 ? '<div class="detail">…e mais ' + resto +
              " ingrediente" + (resto > 1 ? "s" : "") + " na receita completa.</div>" : "")
          : "") +
        '<div class="detail">' +
        (receita.video ? linkHTML(receita.video, "Vídeo do preparo") + " · " : "") +
        (receita.fonte ? linkHTML(receita.fonte, "Receita completa") + " · " : "") +
        "Fonte: " + linkHTML("https://www.themealdb.com", "TheMealDB") + ".</div>";
    }

    function carregarReceita(corpo) {
      var cache = lerCache("ares-ex-receita-dia");
      if (cache) { desenharReceita(corpo, cache); return; }
      corpo.innerHTML = '<div class="detail">escolhendo a receita de hoje…</div>';
      var categoria = CATEGORIAS_RECEITA[semente("receita-categoria") %
        CATEGORIAS_RECEITA.length];
      var api = "https://www.themealdb.com/api/json/v1/1/";
      buscarJSON(api + "filter.php?c=" + encodeURIComponent(categoria), 20000)
        .then(function (d) {
          var lista = (d && d.meals) || [];
          if (!lista.length) throw new Error("vazio");
          var escolhida = lista[semente("receita-item") % lista.length];
          var id = parseInt(escolhida.idMeal, 10);
          if (!isFinite(id)) throw new Error("sem id");
          return buscarJSON(api + "lookup.php?i=" + id, 20000);
        })
        .then(function (d) {
          var refeicao = d && d.meals && d.meals[0];
          if (!refeicao) throw new Error("vazio");
          var resumo = resumirReceita(refeicao);
          gravarCache("ares-ex-receita-dia", resumo);
          desenharReceita(corpo, resumo);
        })
        .catch(function () {
          /* Reserva: receita aleatória, fixada pelo cache do dia. */
          buscarJSON(api + "random.php", 20000)
            .then(function (d) {
              var refeicao = d && d.meals && d.meals[0];
              if (!refeicao) throw new Error("vazio");
              var resumo = resumirReceita(refeicao);
              gravarCache("ares-ex-receita-dia", resumo);
              desenharReceita(corpo, resumo);
            })
            .catch(function () {
              mostrarErro(corpo, "Não deu para buscar a receita de hoje.",
                "https://www.themealdb.com", "TheMealDB",
                function () { carregarReceita(corpo); });
            });
        });
    }

    /* ---------- montagem ---------- */
    var gridLivros = subsecao("Livros");
    carregarLivroDoDia(criarCard(gridLivros, "Livro do dia", "ex-livro-dia-corpo", false));
    montarBuscaLivros(criarCard(gridLivros, "Buscar livros", "ex-busca-livros-corpo", true));

    var gridJogar = subsecao("Jogar e comer");
    carregarJogos(criarCard(gridJogar, "Jogos grátis — lançamentos recentes",
      "ex-jogos-corpo", true));
    carregarPokemon(criarCard(gridJogar, "Pokémon do dia", "ex-pokemon-corpo", false));
    carregarXadrez(criarCard(gridJogar, "Puzzle de xadrez do dia", "ex-xadrez-corpo", false));
    carregarCarta(criarCard(gridJogar, "Carta de Magic do dia", "ex-magic-corpo", false));
    carregarReceita(criarCard(gridJogar, "Receita do dia", "ex-receita-corpo", false));
  }

  window.AresAbaCultura = { iniciar: iniciar };
})();
