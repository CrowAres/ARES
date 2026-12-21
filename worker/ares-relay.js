/* Ares — relay próprio (Cloudflare Worker "ares-relay").
   Busca server-side as fontes que o navegador não alcança:
   - GET /avioes?lat=&lon=&raio=  (raio em milhas náuticas)
     Fontes ADS-B gratuitas em cadeia: adsb.lol -> OpenSky -> adsb.fi.
     Devolve { ac: [...] } no formato que o mapa.js já entende.
   - GET /dengue?geocode=XXXXXXX  (código IBGE de 7 dígitos)
     InfoDengue (Fiocruz), devolve a lista semanal enxuta.
   - GET /cotacao?simbolo=PETR4  (ticker B3: 4 letras + 1–2 dígitos)
     Yahoo Finance (sem CORS no navegador) com reserva brapi.dev
     (sem token ela só libera PETR4/MGLU3/VALE3/ITUB4). Cotação
     atrasada, enxuta: { simbolo, nome, preco, variacao_pct, ... }.
   - GET /livros?busca=&topico=&idiomas=pt,en&pagina=1
     Catálogo da Biblioteca: Gutendex (Project Gutenberg) enxuto.
     Tópico sai de lista fechada; busca validada; cache de horas.
   - GET /livro?id=55752  (id numérico do Project Gutenberg)
     Texto puro do livro (gutenberg.org), teto de tamanho,
     cache longo — livro em domínio público não muda.
   - GET /catalogo?busca=&categoria=&idiomas=pt,en|todos&pagina=1
     Busca unificada da Biblioteca, fontes em PARALELO com cache
     de borda: Project Gutenberg (coleção no Internet Archive,
     todos os idiomas quando "todos"), livros antigos digitalizados
     do Internet Archive (só até 1929, com texto OCR, fora do
     empréstimo controlado) e Wikisource (na busca por texto).
     Devolve lista mesclada sem duplicar título+autor óbvio.
   - GET /texto-ia?id=identificador  (item antigo do IA)
     Texto OCR (_djvu.txt) do item, id validado, cache longo.
   - GET /texto-wiki?idioma=pt&titulo=Dom%20Casmurro
     Texto da obra no Wikisource (capítulos reunidos), idioma de
     lista fechada, título validado, cache longo.
   - Lote 5 (relay): /deezer?busca= /epic /steam /mangadex?busca=
     (fontes sem CORS), /letra?artista=&musica= (só trecho curto),
     /receitas?busca=|titulo= (Wikilivros), /anvisa?busca=,
     /ubs?lat=&lon=&raio= (Overpass/OSM), /metro (páginas oficiais
     SP, degrada honesto) e, com chave grátis só em secret do
     Worker (nunca no app): /tmdb?busca=&tipo= (TMDB_KEY),
     /omdb?busca=&ano= (OMDB_KEY), /rawg?busca= (RAWG_KEY),
     /transparencia?tipo=bolsa&ibge=&mesAno=|tipo=emendas&ano=
     (PORTAL_TRANSPARENCIA_KEY) e /shows?cidade=|lat=&lon=
     (TICKETMASTER_KEY). Sem secret: 503 {erro:"aguardando_chave"}.
   (O Boletim Focus é buscado direto do navegador: o Olinda do
   Banco Central tem CORS aberto, mas recusa o fetch deste Worker.)
   Segurança: só GET, só rotas conhecidas, parâmetros validados,
   destinos em lista fechada (nunca proxy aberto), CORS só para a
   origem do Ares, cache curto para não martelar as fontes. */

const ORIGEM_PERMITIDA = "https://crowares.github.io";
const UA = "AresRelay/1.0 (+https://crowares.github.io/ARES/)";

function cabecalhos(origem) {
  const h = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "public, max-age=30",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; sandbox",
    "vary": "Origin",
  };
  if (origem === ORIGEM_PERMITIDA) {
    h["access-control-allow-origin"] = ORIGEM_PERMITIDA;
  }
  return h;
}

function responder(origem, status, corpo, cacheSegundos) {
  const h = cabecalhos(origem);
  if (cacheSegundos !== undefined) {
    h["cache-control"] = "public, max-age=" + cacheSegundos;
  }
  return new Response(JSON.stringify(corpo), { status, headers: h });
}

function numero(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function texto(v, max) {
  if (typeof v !== "string") return undefined;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
  return t || undefined;
}

/* Limite básico por IP dentro do isolate (o cache faz o resto). */
const janelas = new Map();
const ROTAS_CARAS = new Set(["/texto-wiki", "/catalogo", "/livro", "/texto-ia",
  "/ubs", "/tmdb", "/shows", "/transparencia", "/anvisa", "/metro"]);
function dentroDoLimite(ip, caminho) {
  const agora = Date.now();
  const cara = ROTAS_CARAS.has(caminho);
  const chave = (ip || "sem-ip") + (cara ? ":cara" : "");
  let j = janelas.get(chave);
  if (!j || agora - j.inicio > 60000) {
    j = { inicio: agora, n: 0 };
    janelas.set(chave, j);
    if (janelas.size > 5000) janelas.clear();
  }
  j.n += 1;
  return j.n <= (cara ? 12 : 60);
}

async function buscarJSON(url, timeoutMs, ua, cabecalhosExtras) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 9000);
  try {
    const r = await fetch(url, {
      headers: Object.assign(
        { "user-agent": ua || UA, accept: "application/json" },
        cabecalhosExtras || {}),
      signal: ctrl.signal,
      cf: { cacheTtl: 0 },
    });
    if (!r.ok) {
      const erro = new Error("HTTP " + r.status);
      erro.status = r.status;
      throw erro;
    }
    const textoCorpo = await r.text();
    if (textoCorpo.length > 2000000) throw new Error("resposta grande demais");
    return JSON.parse(textoCorpo);
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- aviões ---------- */

function enxugarAviao(a) {
  if (!a || typeof a !== "object") return null;
  const lat = numero(a.lat), lon = numero(a.lon);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const saida = { lat, lon };
  const hex = texto(a.hex, 8); if (hex) saida.hex = hex;
  const voo = texto(a.flight, 12); if (voo) saida.flight = voo;
  const matricula = texto(a.r, 12); if (matricula) saida.r = matricula;
  const tipo = texto(a.t, 8); if (tipo) saida.t = tipo;
  if (a.alt_baro === "ground") saida.alt_baro = "ground";
  else { const alt = numero(a.alt_baro); if (alt !== null) saida.alt_baro = alt; }
  const gs = numero(a.gs); if (gs !== null) saida.gs = gs;
  const rumo = numero(a.track); if (rumo !== null) saida.track = rumo;
  return saida;
}

async function avioesAdsbLol(lat, lon, raio) {
  const d = await buscarJSON(
    "https://api.adsb.lol/v2/point/" + lat + "/" + lon + "/" + raio);
  if (!d || !Array.isArray(d.ac)) throw new Error("formato inesperado");
  return { fonte: "adsb.lol", ac: d.ac.map(enxugarAviao).filter(Boolean).slice(0, 300) };
}

async function avioesOpenSky(lat, lon, raio) {
  const graus = Math.min(3, raio / 60);
  const d = await buscarJSON(
    "https://opensky-network.org/api/states/all?lamin=" + (lat - graus).toFixed(3) +
    "&lomin=" + (lon - graus).toFixed(3) +
    "&lamax=" + (lat + graus).toFixed(3) +
    "&lomax=" + (lon + graus).toFixed(3), 12000);
  if (!d || !Array.isArray(d.states)) throw new Error("formato inesperado");
  const ac = d.states.map((s) => {
    if (!Array.isArray(s)) return null;
    return enxugarAviao({
      hex: s[0], flight: s[1], lon: s[5], lat: s[6],
      alt_baro: numero(s[7]) === null ? undefined : numero(s[7]) / 0.3048,
      gs: numero(s[9]) === null ? undefined : numero(s[9]) / 0.514444,
      track: s[10],
    });
  }).filter(Boolean).slice(0, 300);
  return { fonte: "OpenSky Network", ac };
}

async function avioesAdsbFi(lat, lon, raio) {
  const d = await buscarJSON(
    "https://opendata.adsb.fi/api/v3/lat/" + lat + "/lon/" + lon + "/dist/" + raio);
  if (!d || !Array.isArray(d.ac)) throw new Error("formato inesperado");
  return { fonte: "adsb.fi", ac: d.ac.map(enxugarAviao).filter(Boolean).slice(0, 300) };
}

async function rotaAvioes(url, origem, ctx) {
  const latBruto = numero(url.searchParams.get("lat"));
  const lonBruto = numero(url.searchParams.get("lon"));
  const raioBruto = numero(url.searchParams.get("raio"));
  if (latBruto === null || lonBruto === null ||
      latBruto < -90 || latBruto > 90 || lonBruto < -180 || lonBruto > 180) {
    return responder(origem, 400, { erro: "lat/lon inválidos" }, 0);
  }
  const lat = Math.round(latBruto * 100) / 100;
  const lon = Math.round(lonBruto * 100) / 100;
  const raio = Math.min(250, Math.max(10, Math.round(raioBruto === null ? 100 : raioBruto)));

  const chaveCache = new Request(
    "https://ares-relay.cache/avioes?lat=" + lat + "&lon=" + lon + "&raio=" + raio);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const corpo = await guardado.text();
    return new Response(corpo, { status: 200, headers: cabecalhos(origem) });
  }

  const tentativas = [avioesAdsbLol, avioesOpenSky, avioesAdsbFi];
  for (const tentar of tentativas) {
    try {
      const resultado = await tentar(lat, lon, raio);
      const corpo = JSON.stringify(resultado);
      ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=45" },
      })));
      return new Response(corpo, { status: 200, headers: cabecalhos(origem) });
    } catch (e) { /* próxima fonte */ }
  }
  return responder(origem, 502, { erro: "fontes de aviões indisponíveis agora" }, 0);
}

/* ---------- dengue ---------- */

async function rotaDengue(url, origem, ctx) {
  const geocode = url.searchParams.get("geocode") || "";
  if (!/^\d{7}$/.test(geocode)) {
    return responder(origem, 400, { erro: "geocode inválido" }, 0);
  }
  const chaveCache = new Request("https://ares-relay.cache/dengue?geocode=" + geocode);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const corpo = await guardado.text();
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=3600";
    return new Response(corpo, { status: 200, headers: h });
  }
  let dados;
  try {
    dados = await buscarJSON(
      "https://info.dengue.mat.br/api/alertcity?geocode=" + geocode +
      "&disease=dengue&format=json", 15000);
  } catch (e) {
    return responder(origem, 502, { erro: "InfoDengue indisponível agora" }, 0);
  }
  if (!Array.isArray(dados) || !dados.length) {
    return responder(origem, 502, { erro: "InfoDengue sem dados para o município" }, 0);
  }
  /* A InfoDengue devolve da semana mais nova para a mais velha;
     ordenamos crescente para o card ler a última como a atual. */
  const ordenado = dados.slice().sort((a, b) =>
    (numero(a && a.data_iniSE) || 0) - (numero(b && b.data_iniSE) || 0));
  const enxuto = ordenado.slice(-8).map((s) => {
    const item = {};
    const nivel = numero(s && s.nivel); if (nivel !== null) item.nivel = nivel;
    const casos = numero(s && s.casos_est); if (casos !== null) item.casos_est = casos;
    const inc = numero(s && s.p_inc100k); if (inc !== null) item.p_inc100k = inc;
    const se = numero(s && s.SE); if (se !== null) item.SE = se;
    const ini = numero(s && s.data_iniSE); if (ini !== null) item.data_iniSE = ini;
    return item;
  }).filter((item) => item.nivel !== undefined);
  if (!enxuto.length) {
    return responder(origem, 502, { erro: "InfoDengue sem dados para o município" }, 0);
  }
  const corpo = JSON.stringify(enxuto);
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" },
  })));
  const h = cabecalhos(origem);
  h["cache-control"] = "public, max-age=3600";
  return new Response(corpo, { status: 200, headers: h });
}

/* ---------- cotação de ação (B3) ---------- */

async function cotacaoYahoo(simbolo) {
  const d = await buscarJSON(
    "https://query1.finance.yahoo.com/v8/finance/chart/" + simbolo +
    ".SA?interval=1d&range=5d", 10000);
  const r = d && d.chart && Array.isArray(d.chart.result) && d.chart.result[0];
  const m = r && r.meta;
  const preco = numero(m && m.regularMarketPrice);
  if (!m || preco === null || preco <= 0) throw new Error("formato inesperado");
  let variacao = numero(m.regularMarketChangePercent);
  if (variacao === null) {
    /* reserva: último fechamento contra o fechamento anterior */
    const fechamentos = (((r.indicators || {}).quote || [])[0] || {}).close;
    if (Array.isArray(fechamentos)) {
      const validos = fechamentos.filter((v) => numero(v) !== null && numero(v) > 0);
      if (validos.length >= 2) {
        variacao = (validos[validos.length - 1] / validos[validos.length - 2] - 1) * 100;
      }
    }
  }
  const horario = numero(m.regularMarketTime);
  return {
    simbolo,
    nome: texto(m.longName, 80) || texto(m.shortName, 80) || simbolo,
    preco,
    variacao_pct: variacao,
    moeda: "BRL",
    horario: horario === null ? null : new Date(horario * 1000).toISOString(),
    fonte: "Yahoo Finance",
  };
}

async function cotacaoBrapi(simbolo) {
  const d = await buscarJSON("https://brapi.dev/api/quote/" + simbolo, 10000);
  const r = d && Array.isArray(d.results) && d.results[0];
  const preco = numero(r && r.regularMarketPrice);
  if (!r || preco === null || preco <= 0) throw new Error("formato inesperado");
  return {
    simbolo,
    nome: texto(r.longName, 80) || simbolo,
    preco,
    variacao_pct: numero(r.regularMarketChangePercent),
    moeda: "BRL",
    horario: texto(r.regularMarketTime, 40) || null,
    fonte: "brapi.dev",
  };
}

async function rotaCotacao(url, origem, ctx) {
  const simbolo = (url.searchParams.get("simbolo") || "").toUpperCase();
  if (!/^[A-Z]{4}[0-9]{1,2}$/.test(simbolo)) {
    return responder(origem, 400, { erro: "simbolo inválido (ex.: PETR4)" }, 0);
  }
  const chaveCache = new Request("https://ares-relay.cache/cotacao?simbolo=" + simbolo);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const corpo = await guardado.text();
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=60";
    return new Response(corpo, { status: 200, headers: h });
  }
  let naoEncontrado = false;
  for (const tentar of [cotacaoYahoo, cotacaoBrapi]) {
    try {
      const resultado = await tentar(simbolo);
      const corpo = JSON.stringify(resultado);
      ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
        headers: { "content-type": "application/json", "cache-control": "public, max-age=120" },
      })));
      const h = cabecalhos(origem);
      h["cache-control"] = "public, max-age=60";
      return new Response(corpo, { status: 200, headers: h });
    } catch (e) {
      if (e && e.status === 404) naoEncontrado = true;
      /* próxima fonte */
    }
  }
  if (naoEncontrado) {
    return responder(origem, 404, { erro: "ticker não encontrado na B3" }, 0);
  }
  return responder(origem, 502, { erro: "cotação indisponível agora" }, 0);
}

/* ---------- biblioteca (Project Gutenberg via Gutendex) ---------- */

/* Categorias da aba Biblioteca -> "topic" do Gutendex (busca nos
   assuntos/estantes). Lista fechada: o app manda a chave, nunca o
   texto livre do tópico. */
const TOPICOS_LIVROS = {
  ficcao: "fiction",
  romance: "romance",
  misterio: "detective and mystery stories",
  "ficcao-cientifica": "science fiction",
  fantasia: "fantasy",
  terror: "horror",
  aventura: "adventure",
  historia: "history",
  filosofia: "philosophy",
  poesia: "poetry",
  teatro: "drama",
  ciencia: "science",
  infantil: "children",
  biografia: "biography",
  classicos: "classic literature",
};
const IDIOMAS_LIVROS = ["pt", "en", "es", "fr", "de", "it"];

function enxugarLivro(l) {
  if (!l || typeof l !== "object") return null;
  const id = numero(l.id);
  const titulo = texto(l.title, 200);
  if (id === null || id < 1 || !titulo) return null;
  const autores = Array.isArray(l.authors)
    ? l.authors.map((a) => texto(a && a.name, 80)).filter(Boolean).slice(0, 3) : [];
  const idiomas = Array.isArray(l.languages)
    ? l.languages.map((i) => texto(i, 5)).filter(Boolean).slice(0, 4) : [];
  const formatos = (l.formats && typeof l.formats === "object") ? l.formats : {};
  let capa = null;
  const capaBruta = formatos["image/jpeg"];
  if (typeof capaBruta === "string" &&
      /^https:\/\/www\.gutenberg\.org\/cache\/epub\/\d+\/pg\d+\.cover\.small\.jpg$/.test(capaBruta)) {
    capa = capaBruta;
  }
  const assuntos = Array.isArray(l.subjects)
    ? l.subjects.map((s) => texto(s, 60)).filter(Boolean).slice(0, 3) : [];
  return {
    id: Math.round(id), titulo, autores, idiomas, capa, assuntos,
    downloads: numero(l.download_count),
  };
}

async function rotaLivros(url, origem, ctx) {
  const buscaBruta = url.searchParams.get("busca") || "";
  const busca = buscaBruta.replace(/[^\p{L}\p{N} .,'-]/gu, "").trim().slice(0, 80);
  const topicoChave = url.searchParams.get("topico") || "";
  if (topicoChave && !TOPICOS_LIVROS[topicoChave]) {
    return responder(origem, 400, { erro: "topico inválido" }, 0);
  }
  const idiomas = (url.searchParams.get("idiomas") || "pt,en").split(",")
    .map((i) => i.trim().toLowerCase()).filter((i) => IDIOMAS_LIVROS.includes(i));
  const paginaBruta = numero(url.searchParams.get("pagina"));
  const pagina = Math.min(500, Math.max(1, Math.round(paginaBruta === null ? 1 : paginaBruta)));

  const chaveCache = new Request("https://ares-relay.cache/livros?busca=" +
    encodeURIComponent(busca.toLowerCase()) + "&topico=" + topicoChave +
    "&idiomas=" + idiomas.join(",") + "&pagina=" + pagina);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const corpo = await guardado.text();
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=3600";
    return new Response(corpo, { status: 200, headers: h });
  }

  const params = new URLSearchParams();
  if (busca) params.set("search", busca);
  if (topicoChave) params.set("topic", TOPICOS_LIVROS[topicoChave]);
  if (idiomas.length) params.set("languages", idiomas.join(","));
  params.set("mime_type", "text/plain");
  params.set("page", String(pagina));

  let dados;
  try {
    /* O Gutendex segura (timeout) o UA padrão do relay; identificação
       compatível e honesta responde na hora — verificado 21/12/2026. */
    dados = await buscarJSON("https://gutendex.com/books/?" + params.toString(), 20000,
      "Mozilla/5.0 (compatible; AresBiblioteca/1.0; +https://crowares.github.io/ARES/)");
  } catch (e) {
    return responder(origem, 502, { erro: "catálogo de livros indisponível agora" }, 0);
  }
  if (!dados || !Array.isArray(dados.results)) {
    return responder(origem, 502, { erro: "catálogo de livros indisponível agora" }, 0);
  }
  const resultado = {
    total: numero(dados.count),
    pagina,
    temMais: typeof dados.next === "string",
    livros: dados.results.map(enxugarLivro).filter(Boolean).slice(0, 32),
  };
  const corpo = JSON.stringify(resultado);
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" },
  })));
  const h = cabecalhos(origem);
  h["cache-control"] = "public, max-age=3600";
  return new Response(corpo, { status: 200, headers: h });
}

async function rotaLivro(url, origem, ctx) {
  const idBruto = url.searchParams.get("id") || "";
  if (!/^\d{1,7}$/.test(idBruto)) {
    return responder(origem, 400, { erro: "id inválido" }, 0);
  }
  const id = String(parseInt(idBruto, 10));
  const chaveCache = new Request("https://ares-relay.cache/livro?id=" + id);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const corpo = await guardado.text();
    const h = cabecalhos(origem);
    h["content-type"] = "text/plain; charset=utf-8";
    h["cache-control"] = "public, max-age=604800";
    return new Response(corpo, { status: 200, headers: h });
  }
  /* Destinos fechados, montados só do id numérico validado. */
  const enderecos = [
    "https://www.gutenberg.org/files/" + id + "/" + id + "-0.txt",
    "https://www.gutenberg.org/cache/epub/" + id + "/pg" + id + ".txt",
  ];
  for (const endereco of enderecos) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25000);
      let r;
      try {
        r = await fetch(endereco, {
          headers: { "user-agent": UA, accept: "text/plain" },
          signal: ctrl.signal,
        });
      } finally { clearTimeout(timer); }
      if (!r.ok) continue;
      const corpo = await r.text();
      if (!corpo || corpo.length > 6000000) continue;
      ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
        headers: { "content-type": "text/plain; charset=utf-8",
                   "cache-control": "public, max-age=2592000" },
      })));
      const h = cabecalhos(origem);
      h["content-type"] = "text/plain; charset=utf-8";
      h["cache-control"] = "public, max-age=604800";
      return new Response(corpo, { status: 200, headers: h });
    } catch (e) { /* próximo endereço */ }
  }
  return responder(origem, 502, { erro: "texto do livro indisponível agora" }, 0);
}

/* ---------- biblioteca unificada (várias fontes) ---------- */

/* Categoria da aba -> assunto no Internet Archive (lista fechada). */
const ASSUNTOS_CATALOGO = {
  ficcao: "fiction",
  romance: "love stories",
  misterio: "detective",
  "ficcao-cientifica": "science fiction",
  fantasia: "fantasy",
  terror: "horror OR ghost OR gothic",
  aventura: "adventure",
  historia: "history",
  filosofia: "philosophy",
  poesia: "poetry OR poems",
  teatro: "drama OR plays",
  ciencia: "science",
  infantil: "children OR juvenile",
  biografia: "biography",
};
const CODIGOS_IDIOMA_IA = {
  pt: ["pt", "por"], en: ["en", "eng"], es: ["es", "spa"],
  fr: ["fr", "fre"], de: ["de", "ger"], it: ["it", "ita"],
};
const NOME_CURTO_IDIOMA = {
  por: "pt", eng: "en", spa: "es", fre: "fr", ger: "de", ita: "it",
};

function filtroIdiomasIA(idiomas) {
  if (!idiomas.length) return null; /* "todos": sem filtro */
  const codigos = [];
  idiomas.forEach((i) => (CODIGOS_IDIOMA_IA[i] || []).forEach((c) => codigos.push(c)));
  return "(" + codigos.map((c) => "language:" + c).join(" OR ") + ")";
}

function consultaIA(partes, linhas, inicio) {
  const params = new URLSearchParams();
  params.set("q", partes.join(" AND "));
  ["identifier", "title", "creator", "language", "downloads", "date"]
    .forEach((f) => params.append("fl[]", f));
  params.set("rows", String(linhas));
  params.set("start", String(inicio));
  params.append("sort[]", "downloads desc");
  params.set("output", "json");
  return buscarJSON("https://archive.org/advancedsearch.php?" + params.toString(), 12000);
}

function autoresIA(bruto) {
  return [].concat(bruto || []).map((a) =>
    texto(String(a).replace(/,\s*\d{3,4}.*$/, ""), 80)).filter(Boolean).slice(0, 3);
}
function idiomasIA(bruto) {
  return [].concat(bruto || []).map((l) => {
    const c = String(l).toLowerCase();
    return NOME_CURTO_IDIOMA[c] || c;
  }).filter((l) => /^[a-z]{2,3}$/.test(l)).slice(0, 4);
}

async function catalogoGutenberg(busca, categoria, idiomas, pagina) {
  const partes = ["collection:gutenberg"];
  const filtro = filtroIdiomasIA(idiomas);
  if (filtro) partes.push(filtro);
  if (categoria === "classicos-pt") partes.push("(language:pt OR language:por)");
  else if (ASSUNTOS_CATALOGO[categoria]) {
    partes.push("subject:(" + ASSUNTOS_CATALOGO[categoria] + ")");
  }
  if (busca) {
    const termo = busca.replace(/["()]/g, " ").trim();
    partes.push('(title:("' + termo + '") OR creator:("' + termo +
                '") OR title:(' + termo + "))");
  }
  const linhas = 16;
  const d = await consultaIA(partes, linhas, (pagina - 1) * linhas);
  const resp = d && d.response;
  if (!resp || !Array.isArray(resp.docs)) throw new Error("formato");
  const livros = resp.docs.map((doc) => {
    const m = /([0-9]+)gut$/.exec(String(doc.identifier || ""));
    const titulo = texto(doc.title, 200);
    if (!m || !titulo) return null;
    const id = Number(m[1]);
    return {
      id: String(id), fonte: "gutenberg", fonteNome: "Project Gutenberg",
      titulo, autores: autoresIA(doc.creator), idiomas: idiomasIA(doc.language),
      capa: "https://www.gutenberg.org/cache/epub/" + id + "/pg" + id + ".cover.small.jpg",
      downloads: numero(doc.downloads),
    };
  }).filter(Boolean);
  return { total: numero(resp.numFound), temMais: pagina * linhas < resp.numFound, livros };
}

async function catalogoAntigos(busca, categoria, idiomas, pagina) {
  /* Só digitalizações de bibliotecas (coleções curadas), até
     1929 (domínio público), com texto OCR baixável. Nada de
     acervo aberto sem filtro: ele mistura livro moderno pirata
     e edição moderna de obra antiga — verificado em 21/12/2026. */
  const partes = [
    "collection:(americana OR canadiana OR europeanlibraries " +
      "OR universallibrary OR cdl)",
    "mediatype:texts", "format:(DjVuTXT)", "date:[1400 TO 1929]",
    "-collection:inlibrary", "-collection:lendinglibrary",
    "-collection:gutenberg",
  ];
  const filtro = filtroIdiomasIA(idiomas);
  if (filtro) partes.push(filtro);
  if (categoria === "classicos-pt") partes.push("(language:pt OR language:por)");
  else if (ASSUNTOS_CATALOGO[categoria]) {
    partes.push("subject:(" + ASSUNTOS_CATALOGO[categoria] + ")");
  }
  if (busca) {
    const termo = busca.replace(/["()]/g, " ").trim();
    partes.push('(title:("' + termo + '") OR creator:("' + termo +
                '") OR title:(' + termo + "))");
  }
  const linhas = 12;
  const d = await consultaIA(partes, linhas, (pagina - 1) * linhas);
  const resp = d && d.response;
  if (!resp || !Array.isArray(resp.docs)) throw new Error("formato");
  const livros = resp.docs.map((doc) => {
    const identificador = String(doc.identifier || "");
    const titulo = texto(doc.title, 200);
    if (!/^[A-Za-z0-9._-]{1,100}$/.test(identificador) || !titulo) return null;
    const ano = numero(String(doc.date || "").slice(0, 4));
    return {
      id: "ia:" + identificador, fonte: "ia",
      fonteNome: "Internet Archive · digitalizado" + (ano ? " (" + ano + ")" : ""),
      titulo, autores: autoresIA(doc.creator), idiomas: idiomasIA(doc.language),
      capa: "https://archive.org/services/img/" + identificador,
      downloads: numero(doc.downloads),
    };
  }).filter(Boolean);
  return { total: numero(resp.numFound), temMais: pagina * linhas < resp.numFound, livros };
}

async function catalogoWikisource(busca, idiomas) {
  /* Só na busca por texto; no máximo 2 Wikisources por consulta
     para não atrasar (pt primeiro, depois o outro idioma pedido). */
  const ordem = ["pt", "en", "es", "fr", "de", "it"];
  const escolhidos = (idiomas.length ? ordem.filter((i) => idiomas.includes(i)) : ["pt", "en"])
    .slice(0, 2);
  const porWiki = await Promise.all(escolhidos.map(async (idioma) => {
    const params = new URLSearchParams({
      action: "query", list: "search", srsearch: busca,
      srnamespace: "0", srlimit: "20", format: "json",
    });
    const d = await buscarJSON(
      "https://" + idioma + ".wikisource.org/w/api.php?" + params.toString(),
      9000, "AresBiblioteca/1.0 (+https://crowares.github.io/ARES/)");
    const achados = (d && d.query && d.query.search) || [];
    const vistos = new Set();
    const livros = [];
    const normBusca = busca.toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const palavras = normBusca.split(/\s+/).filter((w) => w.length > 2);
    for (const item of achados) {
      /* capítulo vira a obra: "Dom Casmurro/I" -> "Dom Casmurro" */
      const titulo = texto(String(item.title || "").split("/")[0], 200);
      if (!titulo || vistos.has(titulo.toLowerCase())) continue;
      /* fora o ruído: o título precisa conter a busca */
      const normTitulo = titulo.toLowerCase().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (palavras.length && !palavras.every((w) => normTitulo.includes(w))) continue;
      vistos.add(titulo.toLowerCase());
      livros.push({
        id: "ws:" + idioma + ":" + titulo, fonte: "wikisource",
        fonteNome: "Wikisource", titulo, autores: [],
        idiomas: [idioma], capa: null, downloads: null,
      });
      if (livros.length >= 6) break;
    }
    return livros;
  }).map((p) => p.catch(() => [])));
  return { total: null, temMais: false, livros: porWiki.flat() };
}

function chaveDedupe(livro) {
  const norm = (s) => String(s || "").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const titulo = norm(livro.titulo).replace(/^(o|a|os|as|the|le|la|el|der|die|das) /, "");
  const autor = norm((livro.autores || [])[0] || "").split(" ").pop() || "";
  return titulo + "|" + autor;
}

async function rotaCatalogo(url, origem, ctx) {
  const busca = (url.searchParams.get("busca") || "")
    .replace(/[^\p{L}\p{N} .,'-]/gu, "").trim().slice(0, 80);
  const categoria = url.searchParams.get("categoria") || "";
  if (categoria && categoria !== "classicos" && categoria !== "classicos-pt" &&
      !ASSUNTOS_CATALOGO[categoria]) {
    return responder(origem, 400, { erro: "categoria inválida" }, 0);
  }
  const idiomasBrutos = (url.searchParams.get("idiomas") || "pt,en").toLowerCase();
  const idiomas = idiomasBrutos === "todos" ? []
    : idiomasBrutos.split(",").map((i) => i.trim())
        .filter((i) => IDIOMAS_LIVROS.includes(i));
  const paginaBruta = numero(url.searchParams.get("pagina"));
  const pagina = Math.min(500, Math.max(1,
    Math.round(paginaBruta === null ? 1 : paginaBruta)));

  const chaveCache = new Request("https://ares-relay.cache/catalogo-v2?busca=" +
    encodeURIComponent(busca.toLowerCase()) + "&categoria=" + categoria +
    "&idiomas=" + (idiomas.length ? idiomas.join(",") : "todos") +
    "&pagina=" + pagina);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const corpo = await guardado.text();
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=3600";
    return new Response(corpo, { status: 200, headers: h });
  }

  /* Fontes em paralelo: o tempo é o da mais lenta, não a soma —
     e uma fonte fora do ar não derruba as outras. */
  const tarefas = [
    catalogoGutenberg(busca, categoria, idiomas, pagina),
    catalogoAntigos(busca, categoria, idiomas, pagina),
  ];
  if (busca && pagina === 1) tarefas.push(catalogoWikisource(busca, idiomas));
  const resultados = await Promise.all(
    tarefas.map((p) => p.catch(() => null)));
  const validos = resultados.filter(Boolean);
  if (!validos.length) {
    return responder(origem, 502, { erro: "catálogos indisponíveis agora" }, 0);
  }
  /* Mescla intercalando as fontes (Gutenberg primeiro pela
     qualidade do texto), sem duplicar título+autor óbvio. */
  const vistos = new Set();
  const titulosVistos = new Set();
  const livros = [];
  const maior = Math.max.apply(null, validos.map((r) => r.livros.length));
  for (let i = 0; i < maior; i++) {
    for (const r of validos) {
      const livro = r.livros[i];
      if (!livro) continue;
      const chave = chaveDedupe(livro);
      const soTitulo = chave.split("|")[0];
      if (vistos.has(chave)) continue;
      /* Wikisource não traz autor: mesmo título já visto = duplicado */
      if (!(livro.autores || []).length && titulosVistos.has(soTitulo)) continue;
      vistos.add(chave);
      titulosVistos.add(soTitulo);
      livros.push(livro);
    }
  }
  const resultado = {
    total: validos.reduce((soma, r) => soma + (r.total || 0), 0) || null,
    pagina,
    temMais: validos.some((r) => r.temMais),
    livros: livros.slice(0, 36),
  };
  const corpo = JSON.stringify(resultado);
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" },
  })));
  const h = cabecalhos(origem);
  h["cache-control"] = "public, max-age=3600";
  return new Response(corpo, { status: 200, headers: h });
}

async function textoRemoto(endereco, teto, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 25000);
  try {
    const r = await fetch(endereco, {
      headers: { "user-agent": UA, accept: "text/plain, application/json" },
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const corpo = await r.text();
    if (!corpo || corpo.length > teto) throw new Error("tamanho");
    return corpo;
  } finally { clearTimeout(timer); }
}

function responderTexto(origem, corpo) {
  const h = cabecalhos(origem);
  h["content-type"] = "text/plain; charset=utf-8";
  h["cache-control"] = "public, max-age=604800";
  return new Response(corpo, { status: 200, headers: h });
}

async function rotaTextoIA(url, origem, ctx) {
  const id = url.searchParams.get("id") || "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(id) || id.includes("..")) {
    return responder(origem, 400, { erro: "id inválido" }, 0);
  }
  const chaveCache = new Request("https://ares-relay.cache/texto-ia?id=" + id);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) return responderTexto(origem, await guardado.text());
  let corpo;
  try {
    corpo = await textoRemoto(
      "https://archive.org/download/" + id + "/" + id + "_djvu.txt", 6000000);
  } catch (e) {
    /* Nem todo item nomeia o texto como o identificador:
       procura o *_djvu.txt na lista de arquivos do item. */
    try {
      const meta = await buscarJSON(
        "https://archive.org/metadata/" + id, 12000);
      const arquivo = ((meta && meta.files) || [])
        .map((f) => f && f.name)
        .find((nome) => typeof nome === "string" && nome.endsWith("_djvu.txt"));
      if (!arquivo) throw new Error("sem texto");
      corpo = await textoRemoto(
        "https://archive.org/download/" + id + "/" +
        encodeURIComponent(arquivo), 6000000);
    } catch (e2) {
      return responder(origem, 502, { erro: "texto digitalizado indisponível agora" }, 0);
    }
  }
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "text/plain; charset=utf-8",
               "cache-control": "public, max-age=2592000" },
  })));
  return responderTexto(origem, corpo);
}

/* HTML do Wikisource -> texto puro (navegação fora, entidades
   decodificadas). O app renderiza como texto, nunca como HTML. */
function htmlParaTexto(html) {
  let t = String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<div class="ws-noexport"[\s\S]*?<\/div>\s*<\/div>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const entidades = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'",
                      nbsp: " ", mdash: "—", ndash: "–", hellip: "…" };
  t = t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X"
        ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000
        ? String.fromCodePoint(n) : " ";
    }
    return entidades[e.toLowerCase()] || " ";
  });
  return t.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function valorRomano(s) {
  const valores = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const atual = valores[s[i]], proximo = valores[s[i + 1]] || 0;
    total += atual < proximo ? -atual : atual;
  }
  return total;
}
function ordemCapitulo(titulo) {
  const resto = titulo.split("/").slice(1).join("/");
  if (/^\d+$/.test(resto)) return Number(resto);
  if (/^[IVXLCDM]+$/.test(resto)) return valorRomano(resto);
  return 10000; /* prólogo/parte nomeada: mantém ordem alfabética depois */
}

async function paginaWikisource(idioma, titulo) {
  const params = new URLSearchParams({
    action: "parse", page: titulo, prop: "text",
    format: "json", disabletoc: "1", redirects: "1",
  });
  const d = await buscarJSON(
    "https://" + idioma + ".wikisource.org/w/api.php?" + params.toString(),
    15000, "AresBiblioteca/1.0 (+https://crowares.github.io/ARES/)");
  const html = d && d.parse && d.parse.text && d.parse.text["*"];
  if (typeof html !== "string") throw new Error("formato");
  return htmlParaTexto(html);
}

async function rotaTextoWiki(url, origem, ctx) {
  const idioma = (url.searchParams.get("idioma") || "").toLowerCase();
  const titulo = (url.searchParams.get("titulo") || "")
    .replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 160);
  if (!IDIOMAS_LIVROS.includes(idioma) || !titulo ||
      /[<>[\]{}|#]/.test(titulo)) {
    return responder(origem, 400, { erro: "idioma/titulo inválidos" }, 0);
  }
  /* Obra com muitos capítulos vem em partes de 40: o plano
     gratuito do Worker limita subrequisições por chamada.
     O app pede parte=0,1,2… até vir vazio. */
  const parteBruta = numero(url.searchParams.get("parte"));
  const parte = Math.min(20, Math.max(0,
    Math.round(parteBruta === null ? 0 : parteBruta)));
  const chaveCache = new Request("https://ares-relay.cache/texto-wiki-v4?idioma=" +
    idioma + "&titulo=" + encodeURIComponent(titulo) + "&parte=" + parte);
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) return responderTexto(origem, await guardado.text());

  try {
    /* Capítulos são subpáginas "Obra/I", "Obra/II"…; obra de
       página única não tem subpágina e é lida direto. */
    const params = new URLSearchParams({
      action: "query", list: "allpages", apprefix: titulo + "/",
      apnamespace: "0", aplimit: "300", format: "json",
    });
    const d = await buscarJSON(
      "https://" + idioma + ".wikisource.org/w/api.php?" + params.toString(),
      12000, "AresBiblioteca/1.0 (+https://crowares.github.io/ARES/)");
    let capitulos = ((d && d.query && d.query.allpages) || [])
      .map((p) => p.title).filter(Boolean)
      .filter((t) => t.split("/").length === 2)
      .filter((t) => !/versão para impressão|print version|version imprimable/i.test(t));
    capitulos.sort((a, b) =>
      ordemCapitulo(a) - ordemCapitulo(b) || a.localeCompare(b));
    capitulos = capitulos.slice(parte * 40, parte * 40 + 40);

    let corpo;
    let falhas = 0;
    if (!capitulos.length && parte > 0) {
      return responderTexto(origem, ""); /* fim da obra */
    }
    if (!capitulos.length) {
      corpo = await paginaWikisource(idioma, titulo);
    } else {
      const partes = [];
      for (let i = 0; i < capitulos.length; i += 4) {
        const lote = capitulos.slice(i, i + 4);
        const textos = await Promise.all(lote.map(async (cap) => {
          try { return await paginaWikisource(idioma, cap); }
          catch (e) {
            try { return await paginaWikisource(idioma, cap); }
            catch (e2) { falhas += 1; return ""; }
          }
        }));
        lote.forEach((cap, j) => {
          if (textos[j]) {
            partes.push("Capítulo " + cap.split("/")[1] + "\n\n" + textos[j]);
          }
        });
        if (partes.join("\n\n").length > 5500000) break;
      }
      corpo = partes.join("\n\n");
    }
    if (corpo === undefined || corpo.length > 6000000) throw new Error("tamanho");
    /* obra incompleta não entra no cache longo: tenta de novo depois */
    if (capitulos.length && falhas > capitulos.length / 4) {
      return responderTexto(origem, corpo);
    }
    ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
      headers: { "content-type": "text/plain; charset=utf-8",
                 "cache-control": "public, max-age=2592000" },
    })));
    return responderTexto(origem, corpo);
  } catch (e) {
    return responder(origem, 502, { erro: "texto do Wikisource indisponível agora" }, 0);
  }
}

/* ---------- lote 5: relay com chave grátis + fontes sem CORS ----------
   Rotas fechadas, parâmetros validados, destinos em lista fechada,
   resposta enxuta e cache de borda. Chave de API só em secret do
   Worker (env.*); sem secret, 503 {erro:"aguardando_chave", ...}
   para o card traduzir — nunca chave no app, nunca proxy aberto. */

function erroPublico(status, mensagem, extra) {
  const e = new Error(mensagem);
  e.statusPublico = status;
  e.extra = extra || {};
  return e;
}
/* busca de texto livre: só letras/números e pontuação inofensiva */
function buscaValidada(url, nome, max) {
  const bruta = url.searchParams.get(nome) || "";
  const limpa = bruta.replace(/[^\p{L}\p{N} .,'&+():!-]/gu, "")
    .replace(/\s+/g, " ").trim().slice(0, max || 80);
  return limpa || null;
}
function urlHttps(v, max) {
  if (typeof v !== "string" || v.length > (max || 300)) return null;
  return /^https:\/\/[a-z0-9.-]+\//i.test(v) ? v : null;
}
/* cache de borda genérico: produzir() devolve o objeto enxuto ou
   lança erroPublico (400/404/503) / erro comum (vira 502). Erro
   nunca entra no cache. */
async function rotaComCache(origem, ctx, chave, ttlBorda, ttlCliente, produzir) {
  const cache = caches.default;
  const chaveCache = new Request(chave);
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=" + ttlCliente;
    return new Response(await guardado.text(), { status: 200, headers: h });
  }
  let resultado;
  try {
    resultado = await produzir();
  } catch (e) {
    if (e && e.statusPublico) {
      return responder(origem, e.statusPublico,
        Object.assign({ erro: e.message }, e.extra), 0);
    }
    return responder(origem, 502, { erro: "fonte indisponível agora" }, 0);
  }
  const corpo = JSON.stringify(resultado);
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "application/json",
               "cache-control": "public, max-age=" + ttlBorda },
  })));
  const h = cabecalhos(origem);
  h["cache-control"] = "public, max-age=" + ttlCliente;
  return new Response(corpo, { status: 200, headers: h });
}
const cacheChave = (rota, params) =>
  "https://ares-relay.cache/lote5" + rota + "?" +
  new URLSearchParams(params).toString();

/* ----- Deezer / Epic / Steam / MangaDex (sem CORS no navegador) ----- */

async function rotaDeezer(url, origem, ctx) {
  const busca = buscaValidada(url, "busca");
  if (!busca) return responder(origem, 400, { erro: "busca inválida" }, 0);
  return rotaComCache(origem, ctx,
    cacheChave("/deezer", { busca: busca.toLowerCase() }), 3600, 900,
    async () => {
      const d = await buscarJSON("https://api.deezer.com/search?q=" +
        encodeURIComponent(busca) + "&limit=6", 12000);
      if (!d || !Array.isArray(d.data)) throw new Error("formato");
      return { faixas: d.data.slice(0, 6).map((f) => ({
        titulo: texto(f && f.title, 120),
        artista: texto(f && f.artist && f.artist.name, 80),
        album: texto(f && f.album && f.album.title, 120),
        capa: urlHttps(f && f.album && f.album.cover_small),
        link: urlHttps(f && f.link),
        previa: urlHttps(f && f.preview),
        duracao: numero(f && f.duration),
      })).filter((f) => f.titulo) };
    });
}

async function rotaEpic(url, origem, ctx) {
  return rotaComCache(origem, ctx, cacheChave("/epic", {}), 3600, 900,
    async () => {
      const d = await buscarJSON(
        "https://store-site-backend-static.ak.epicgames.com" +
        "/freeGamesPromotions?locale=pt-BR&country=BR&allowCountries=BR",
        15000);
      const elementos = d && d.data && d.data.Catalog &&
        d.data.Catalog.searchStore && d.data.Catalog.searchStore.elements;
      if (!Array.isArray(elementos)) throw new Error("formato");
      const jogos = [];
      for (const e of elementos) {
        const grupos = ((e && e.promotions &&
          e.promotions.promotionalOffers) || [])
          .concat((e && e.promotions &&
            e.promotions.upcomingPromotionalOffers) || []);
        let oferta = null;
        for (const g of grupos) {
          for (const o of (g && g.promotionalOffers) || []) {
            if (o && o.discountSetting &&
                o.discountSetting.discountPercentage === 0) oferta = o;
          }
        }
        if (!oferta) continue;
        const slugBruto = (e.catalogNs && e.catalogNs.mappings &&
          e.catalogNs.mappings[0] && e.catalogNs.mappings[0].pageSlug) ||
          e.productSlug || "";
        const slug = /^[a-z0-9][a-z0-9/_-]{0,120}$/i.test(slugBruto)
          ? slugBruto : null;
        jogos.push({
          titulo: texto(e.title, 120),
          slug,
          comeca: texto(oferta.startDate, 40),
          termina: texto(oferta.endDate, 40),
        });
      }
      return { jogos: jogos.filter((j) => j.titulo).slice(0, 8) };
    });
}

async function rotaSteam(url, origem, ctx) {
  return rotaComCache(origem, ctx, cacheChave("/steam", {}), 1800, 600,
    async () => {
      const d = await buscarJSON(
        "https://store.steampowered.com/api/featuredcategories/" +
        "?cc=br&l=portuguese", 15000);
      const itens = d && d.specials && d.specials.items;
      if (!Array.isArray(itens) || !itens.length) throw new Error("formato");
      return { jogos: itens.slice(0, 8).map((j) => ({
        id: numero(j && j.id),
        nome: texto(j && j.name, 120),
        desconto: numero(j && j.discount_percent),
        precoFinal: numero(j && j.final_price),
        precoOriginal: numero(j && j.original_price),
        imagem: urlHttps(j && j.small_capsule_image),
      })).filter((j) => j.id && j.nome) };
    });
}

async function rotaMangadex(url, origem, ctx) {
  const busca = buscaValidada(url, "busca");
  if (!busca) return responder(origem, 400, { erro: "busca inválida" }, 0);
  return rotaComCache(origem, ctx,
    cacheChave("/mangadex", { busca: busca.toLowerCase() }), 21600, 3600,
    async () => {
      const params = new URLSearchParams({
        title: busca, limit: "6",
        "availableTranslatedLanguage[]": "pt-br",
        "order[followedCount]": "desc",
      });
      params.append("includes[]", "cover_art");
      const d = await buscarJSON(
        "https://api.mangadex.org/manga?" + params.toString(), 15000);
      if (!d || !Array.isArray(d.data)) throw new Error("formato");
      return { mangas: d.data.slice(0, 6).map((m) => {
        const id = /^[0-9a-f-]{36}$/i.test(String(m && m.id || ""))
          ? m.id : null;
        const t = (m && m.attributes && m.attributes.title) || {};
        const titulo = texto(t["pt-br"] || t.en || t["ja-ro"] ||
          t[Object.keys(t)[0]], 160);
        const capaRel = ((m && m.relationships) || [])
          .find((rel) => rel && rel.type === "cover_art");
        const arquivo = capaRel && capaRel.attributes &&
          capaRel.attributes.fileName;
        const capa = id && /^[A-Za-z0-9._-]{1,120}$/.test(String(arquivo || ""))
          ? "https://uploads.mangadex.org/covers/" + id + "/" +
            arquivo + ".256.jpg" : null;
        return {
          id, titulo, capa,
          status: texto(m && m.attributes && m.attributes.status, 20),
          ano: numero(m && m.attributes && m.attributes.year),
        };
      }).filter((m) => m.id && m.titulo) };
    });
}

/* ----- com chave grátis (secret do Worker) ----- */

async function rotaTmdb(url, origem, ctx, env) {
  const busca = buscaValidada(url, "busca");
  const tipo = url.searchParams.get("tipo") || "multi";
  if (!busca || !["multi", "movie", "tv"].includes(tipo)) {
    return responder(origem, 400, { erro: "busca/tipo inválidos" }, 0);
  }
  const chave = env && env.TMDB_KEY;
  if (!chave) {
    return responder(origem, 503, { erro: "aguardando_chave",
      servico: "tmdb", secret: "TMDB_KEY",
      linkCadastro: "https://www.themoviedb.org/settings/api" }, 0);
  }
  /* TMDB aceita chave v3 (api_key) ou token v4 (Bearer, JWT) */
  const ehToken = String(chave).split(".").length === 3;
  const cab = ehToken ? { authorization: "Bearer " + chave } : null;
  const chaveParam = ehToken ? "" : "&api_key=" + encodeURIComponent(chave);
  const base = "https://api.themoviedb.org/3";
  return rotaComCache(origem, ctx,
    cacheChave("/tmdb", { busca: busca.toLowerCase(), tipo }), 43200, 3600,
    async () => {
      const d = await buscarJSON(base + "/search/" + tipo +
        "?language=pt-BR&include_adult=false&query=" +
        encodeURIComponent(busca) + chaveParam, 15000, null, cab);
      if (!d || !Array.isArray(d.results)) throw new Error("formato");
      const itens = d.results
        .filter((i) => tipo !== "multi" ||
          i.media_type === "movie" || i.media_type === "tv")
        .slice(0, 5);
      const resultados = await Promise.all(itens.map(async (i) => {
        const tipoItem = tipo === "multi" ? i.media_type : tipo;
        const id = numero(i.id);
        let provedores = null;
        if (id) {
          try {
            const p = await buscarJSON(base + "/" + tipoItem + "/" + id +
              "/watch/providers?" + chaveParam.slice(1), 12000, null, cab);
            const br = p && p.results && p.results.BR;
            if (br) {
              const nomes = (lista) => (Array.isArray(lista) ? lista : [])
                .map((x) => texto(x && x.provider_name, 60))
                .filter(Boolean).slice(0, 10);
              provedores = {
                assinatura: nomes(br.flatrate),
                aluguel: nomes(br.rent),
                compra: nomes(br.buy),
                link: urlHttps(br.link),
              };
            }
          } catch (e) { /* sem provedores: ficha segue sem eles */ }
        }
        const poster = typeof i.poster_path === "string" &&
          /^\/[A-Za-z0-9._-]+$/.test(i.poster_path)
          ? "https://image.tmdb.org/t/p/w185" + i.poster_path : null;
        return {
          id, tipo: tipoItem,
          titulo: texto(i.title || i.name, 160),
          ano: texto(String(i.release_date || i.first_air_date || "")
            .slice(0, 4), 4),
          nota: numero(i.vote_average),
          sinopse: texto(i.overview, 400),
          poster, provedoresBR: provedores,
        };
      }));
      return { resultados: resultados.filter((r) => r.titulo) };
    });
}

async function rotaOmdb(url, origem, ctx, env) {
  const busca = buscaValidada(url, "busca");
  const ano = url.searchParams.get("ano") || "";
  const idImdb = url.searchParams.get("id") || "";
  if ((!busca && !/^tt\d{5,10}$/.test(idImdb)) ||
      (ano && !/^(19|20)\d{2}$/.test(ano))) {
    return responder(origem, 400, { erro: "busca/ano inválidos" }, 0);
  }
  const chave = env && env.OMDB_KEY;
  if (!chave) {
    return responder(origem, 503, { erro: "aguardando_chave",
      servico: "omdb", secret: "OMDB_KEY",
      linkCadastro: "https://www.omdbapi.com/apikey.aspx" }, 0);
  }
  return rotaComCache(origem, ctx,
    cacheChave("/omdb", { busca: (busca || idImdb).toLowerCase(), ano }),
    86400, 3600,
    async () => {
      const params = new URLSearchParams({
        apikey: chave, plot: "short", r: "json",
      });
      if (idImdb) params.set("i", idImdb); else params.set("t", busca);
      if (ano) params.set("y", ano);
      const d = await buscarJSON(
        "https://www.omdbapi.com/?" + params.toString(), 15000);
      if (!d || d.Response === "False") {
        throw erroPublico(404, "título não encontrado no OMDb");
      }
      return {
        titulo: texto(d.Title, 160), ano: texto(d.Year, 12),
        tipo: texto(d.Type, 20), genero: texto(d.Genre, 120),
        diretor: texto(d.Director, 120), elenco: texto(d.Actors, 200),
        sinopse: texto(d.Plot, 500),
        poster: urlHttps(d.Poster),
        imdb: /^tt\d{5,10}$/.test(String(d.imdbID || "")) ? d.imdbID : null,
        notas: (Array.isArray(d.Ratings) ? d.Ratings : []).map((n) => ({
          fonte: texto(n && n.Source, 60), valor: texto(n && n.Value, 30),
        })).filter((n) => n.fonte && n.valor).slice(0, 4),
      };
    });
}

async function rotaRawg(url, origem, ctx, env) {
  const busca = buscaValidada(url, "busca");
  if (!busca) return responder(origem, 400, { erro: "busca inválida" }, 0);
  const chave = env && env.RAWG_KEY;
  if (!chave) {
    return responder(origem, 503, { erro: "aguardando_chave",
      servico: "rawg", secret: "RAWG_KEY",
      linkCadastro: "https://rawg.io/apidocs" }, 0);
  }
  return rotaComCache(origem, ctx,
    cacheChave("/rawg", { busca: busca.toLowerCase() }), 43200, 3600,
    async () => {
      const params = new URLSearchParams({
        key: chave, search: busca, page_size: "6",
      });
      const d = await buscarJSON(
        "https://api.rawg.io/api/games?" + params.toString(), 15000);
      if (!d || !Array.isArray(d.results)) throw new Error("formato");
      return { jogos: d.results.slice(0, 6).map((j) => ({
        nome: texto(j && j.name, 140),
        lancamento: texto(j && j.released, 12),
        nota: numero(j && j.rating),
        metacritic: numero(j && j.metacritic),
        imagem: urlHttps(j && j.background_image),
        slug: /^[a-z0-9][a-z0-9-]{0,100}$/.test(String(j && j.slug || ""))
          ? j.slug : null,
        plataformas: ((j && j.platforms) || [])
          .map((p) => texto(p && p.platform && p.platform.name, 40))
          .filter(Boolean).slice(0, 6),
        generos: ((j && j.genres) || [])
          .map((g) => texto(g && g.name, 40)).filter(Boolean).slice(0, 4),
      })).filter((j) => j.nome) };
    });
}

async function rotaTransparencia(url, origem, ctx, env) {
  const tipo = url.searchParams.get("tipo") || "bolsa";
  const ibge = url.searchParams.get("ibge") || "";
  const mesAno = url.searchParams.get("mesAno") || "";
  const ano = url.searchParams.get("ano") || "";
  if (!["bolsa", "emendas"].includes(tipo) ||
      (tipo === "bolsa" && !/^\d{7}$/.test(ibge)) ||
      (mesAno && !/^(19|20)\d{2}(0[1-9]|1[0-2])$/.test(mesAno)) ||
      (tipo === "emendas" && ano && !/^(19|20)\d{2}$/.test(ano))) {
    return responder(origem, 400, { erro: "parâmetros inválidos" }, 0);
  }
  const chave = env && env.PORTAL_TRANSPARENCIA_KEY;
  if (!chave) {
    return responder(origem, 503, { erro: "aguardando_chave",
      servico: "portal-transparencia", secret: "PORTAL_TRANSPARENCIA_KEY",
      linkCadastro: "https://portaldatransparencia.gov.br/api-de-dados" }, 0);
  }
  const cab = { "chave-api-dados": chave };
  const base = "https://api.portaldatransparencia.gov.br/api-de-dados";
  /* Bolsa Família tem defasagem: sem mesAno, tenta 3 meses atrás
     e recua até achar dado (no máximo 4 tentativas). */
  const meses = [];
  if (mesAno) meses.push(mesAno);
  else {
    const agora = new Date();
    for (let recuo = 3; recuo <= 6; recuo++) {
      const d = new Date(Date.UTC(agora.getUTCFullYear(),
        agora.getUTCMonth() - recuo, 1));
      meses.push(String(d.getUTCFullYear()) +
        String(d.getUTCMonth() + 1).padStart(2, "0"));
    }
  }
  const anoFinal = ano || String(new Date().getUTCFullYear());
  return rotaComCache(origem, ctx,
    cacheChave("/transparencia",
      { tipo, ibge, mesAno: mesAno || meses[0], ano: anoFinal }),
    21600, 3600,
    async () => {
      if (tipo === "emendas") {
        const d = await buscarJSON(base +
          "/emendas-parlamentares?ano=" + anoFinal + "&pagina=1",
          20000, null, cab);
        if (!Array.isArray(d)) throw new Error("formato");
        const itens = d.slice(0, 10).map((e) => ({
          autor: texto(e && e.autor, 100),
          numero: texto(e && e.numeroEmenda, 30),
          tipo: texto(e && e.tipoEmenda, 80),
          localidade: texto(e && e.localidadeDoGasto, 80),
          funcao: texto(e && e.funcao, 60),
          valorEmpenhado: numero(String(e && e.valorEmpenhado || "")
            .replace(/\./g, "").replace(",", ".")),
          valorPago: numero(String(e && e.valorPago || "")
            .replace(/\./g, "").replace(",", ".")),
        })).filter((e) => e.autor || e.numero);
        return { tipo, ano: anoFinal, itens,
          aviso: "Primeira página da API oficial (a lista completa " +
            "tem milhares de emendas); valores como publicados." };
      }
      for (const mes of meses) {
        let d = null;
        for (const caminho of ["/novo-bolsa-familia-por-municipio",
                               "/bolsa-familia-por-municipio"]) {
          try {
            d = await buscarJSON(base + caminho + "?mesAno=" + mes +
              "&codigoIbge=" + ibge + "&pagina=1", 20000, null, cab);
            if (Array.isArray(d) && d.length) break;
          } catch (e) { d = null; }
        }
        if (Array.isArray(d) && d.length) {
          const item = d[0] || {};
          const mun = item.municipio || {};
          const numeroDe = (chaves) => {
            for (const k of chaves) {
              const v = numero(item[k]);
              if (v !== null) return v;
            }
            return null;
          };
          return {
            tipo, mesAno: mes,
            municipio: texto(mun.nomeIBGE || mun.nome, 80),
            uf: texto(mun.uf && mun.uf.sigla, 2),
            referencia: texto(item.dataReferencia, 20),
            valor: numeroDe(["valor", "valorSaque", "valorTotal"]),
            beneficiados: numeroDe(["quantidadeBeneficiados",
              "quantidadeFamiliasBeneficiadas", "quantidadeBeneficiarios"]),
          };
        }
      }
      throw erroPublico(404,
        "sem dado de Bolsa Família para esse município nos meses recentes");
    });
}

async function rotaShows(url, origem, ctx, env) {
  const cidade = buscaValidada(url, "cidade", 60);
  const lat = numero(url.searchParams.get("lat"));
  const lon = numero(url.searchParams.get("lon"));
  const raioBruto = numero(url.searchParams.get("raioKm"));
  const temPos = lat !== null && lon !== null &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
  if (!cidade && !temPos) {
    return responder(origem, 400, { erro: "cidade ou lat/lon inválidos" }, 0);
  }
  const chave = env && env.TICKETMASTER_KEY;
  if (!chave) {
    return responder(origem, 503, { erro: "aguardando_chave",
      servico: "ticketmaster", secret: "TICKETMASTER_KEY",
      linkCadastro: "https://developer.ticketmaster.com/" }, 0);
  }
  const raio = Math.min(200, Math.max(10,
    Math.round(raioBruto === null ? 50 : raioBruto)));
  const latR = temPos ? Math.round(lat * 100) / 100 : null;
  const lonR = temPos ? Math.round(lon * 100) / 100 : null;
  return rotaComCache(origem, ctx,
    cacheChave("/shows", { cidade: (cidade || "").toLowerCase(),
      lat: latR || "", lon: lonR || "", raio }), 21600, 1800,
    async () => {
      const params = new URLSearchParams({
        apikey: chave, classificationName: "music", countryCode: "BR",
        size: "10", sort: "date,asc",
      });
      if (cidade) params.set("city", cidade);
      else {
        params.set("latlong", latR + "," + lonR);
        params.set("radius", String(raio));
        params.set("unit", "km");
      }
      const d = await buscarJSON(
        "https://app.ticketmaster.com/discovery/v2/events.json?" +
        params.toString(), 15000);
      const eventos = (d && d._embedded && d._embedded.events) || [];
      return { eventos: eventos.slice(0, 10).map((e) => {
        const local = e && e._embedded && e._embedded.venues &&
          e._embedded.venues[0];
        const imagem = ((e && e.images) || [])
          .map((i) => urlHttps(i && i.url)).find(Boolean) || null;
        return {
          nome: texto(e && e.name, 160),
          data: texto(e && e.dates && e.dates.start &&
            e.dates.start.localDate, 12),
          hora: texto(e && e.dates && e.dates.start &&
            e.dates.start.localTime, 10),
          local: texto(local && local.name, 100),
          cidade: texto(local && local.city && local.city.name, 60),
          link: urlHttps(e && e.url),
          imagem,
        };
      }).filter((e) => e.nome) };
    });
}

/* ----- ANVISA / UBS (Overpass) / metrô SP / letra / receitas ----- */

async function rotaAnvisa(url, origem, ctx) {
  const busca = buscaValidada(url, "busca", 60);
  if (!busca) return responder(origem, 400, { erro: "busca inválida" }, 0);
  return rotaComCache(origem, ctx,
    cacheChave("/anvisa", { busca: busca.toLowerCase() }), 86400, 3600,
    async () => {
      /* API pública da consulta de medicamentos (acesso "Guest").
         O WAF do gov.br às vezes bloqueia IPs de nuvem: nesse caso
         502 honesto e o card mostra o link oficial. */
      const d = await buscarJSON(
        "https://consultas.anvisa.gov.br/api/consulta/medicamentos" +
        "?count=10&page=1&filter%5BnomeProduto%5D=" +
        encodeURIComponent(busca), 20000,
        "Mozilla/5.0 (compatible; AresRelay/1.0; " +
        "+https://crowares.github.io/ARES/)",
        { authorization: "Guest" });
      const conteudo = d && (d.content || d.dados || d);
      if (!Array.isArray(conteudo)) throw new Error("formato");
      return {
        total: numero(d && d.totalElements),
        medicamentos: conteudo.slice(0, 10).map((m) => ({
          nome: texto(m && (m.nomeProduto || m.nome), 140),
          empresa: texto(m && (m.razaoSocial || m.empresa), 120),
          registro: texto(m && (m.numeroRegistro || m.registro), 40),
          situacao: texto(m && (m.situacaoRegistro || m.situacao), 60),
          principioAtivo: texto(m && m.principioAtivo, 120),
        })).filter((m) => m.nome),
      };
    });
}

function distanciaM(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
    Math.sin((lon2 - lon1) * rad / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(a)));
}

async function rotaUbs(url, origem, ctx) {
  const latBruto = numero(url.searchParams.get("lat"));
  const lonBruto = numero(url.searchParams.get("lon"));
  const raioBruto = numero(url.searchParams.get("raio"));
  if (latBruto === null || lonBruto === null ||
      latBruto < -90 || latBruto > 90 || lonBruto < -180 || lonBruto > 180) {
    return responder(origem, 400, { erro: "lat/lon inválidos" }, 0);
  }
  /* posição arredondada (~1 km): privacidade e cache compartilhado;
     distância é aproximada e o card avisa. */
  const lat = Math.round(latBruto * 100) / 100;
  const lon = Math.round(lonBruto * 100) / 100;
  const raio = Math.min(10000, Math.max(1000,
    Math.round(raioBruto === null ? 5000 : raioBruto)));
  return rotaComCache(origem, ctx,
    cacheChave("/ubs", { lat, lon, raio }), 86400, 3600,
    async () => {
      const consulta = "[out:json][timeout:25];(" +
        'node["amenity"~"^(hospital|clinic|doctors)$"](around:' +
        raio + "," + lat + "," + lon + ");" +
        'way["amenity"~"^(hospital|clinic)$"](around:' +
        raio + "," + lat + "," + lon + "););out center 40;";
      /* espelhos em paralelo: vale o primeiro que responder bem
         (o principal costuma recusar IP de nuvem em horário de pico) */
      const espelhos = ["https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
        "https://overpass.nchc.org.tw/api/interpreter",
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter"];
      const tentarEspelho = async (espelho) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 25000);
        let r;
        try {
          r = await fetch(espelho, {
            method: "POST",
            headers: { "user-agent": UA,
              "content-type": "application/x-www-form-urlencoded" },
            body: "data=" + encodeURIComponent(consulta),
            signal: ctrl.signal,
          });
        } finally { clearTimeout(timer); }
        if (!r.ok) throw new Error("HTTP " + r.status);
        const corpo = await r.text();
        if (corpo.length > 1000000) throw new Error("grande");
        const dados = JSON.parse(corpo);
        if (!dados || !Array.isArray(dados.elements)) {
          throw new Error("formato");
        }
        return dados;
      };
      let dados = null;
      try {
        dados = await Promise.any(espelhos.map(tentarEspelho));
      } catch (e) { dados = null; }
      if (!dados) {
        /* Reserva: Nominatim (OSM) com caixa ao redor do ponto.
           Cache de 24h na borda respeita a política de uso dele. */
        const dLat = raio / 111000;
        const dLon = raio / (111000 *
          Math.max(0.2, Math.cos(lat * Math.PI / 180)));
        const caixa = (lon - dLon).toFixed(4) + "," +
          (lat + dLat).toFixed(4) + "," + (lon + dLon).toFixed(4) +
          "," + (lat - dLat).toFixed(4);
        const termos = ["UBS", "hospital", "clínica"];
        const buscas = await Promise.all(termos.map(async (termo) => {
          try {
            const r = await buscarJSON(
              "https://nominatim.openstreetmap.org/search?q=" +
              encodeURIComponent(termo) +
              "&format=jsonv2&limit=10&bounded=1&viewbox=" + caixa,
              15000);
            return Array.isArray(r) ? r : [];
          } catch (e) { return []; }
        }));
        const vistos = new Set();
        const locaisNom = buscas.flat().map((i) => {
          const pLat = numero(i && i.lat), pLon = numero(i && i.lon);
          const nome = texto(i && i.name, 120);
          const chave = String(i && i.osm_type) + ":" +
            String(i && i.osm_id);
          if (!nome || pLat === null || pLon === null ||
              vistos.has(chave)) return null;
          if (i.category !== "amenity" ||
              !["hospital", "clinic", "doctors"].includes(i.type)) {
            return null;
          }
          vistos.add(chave);
          return {
            nome, tipo: texto(i.type, 20),
            distanciaM: distanciaM(lat, lon, pLat, pLon),
            lat: Math.round(pLat * 10000) / 10000,
            lon: Math.round(pLon * 10000) / 10000,
            endereco: texto(String(i.display_name || "")
              .split(",").slice(1, 4).join(",").trim(), 140),
            telefone: null,
          };
        }).filter(Boolean)
          .filter((l) => l.distanciaM <= raio * 1.3)
          .sort((a, b) => a.distanciaM - b.distanciaM).slice(0, 12);
        if (!locaisNom.length) throw new Error("sem locais por perto");
        return { locais: locaisNom, raioM: raio, fonte: "OpenStreetMap (Nominatim)",
          aviso: "Dados do OpenStreetMap (colaborativo): pode faltar " +
            "UBS ou haver dado velho; confirme antes de ir." };
      }
      const locais = dados.elements.map((e) => {
        const tags = (e && e.tags) || {};
        const pLat = numero(e && (e.lat !== undefined ? e.lat :
          e.center && e.center.lat));
        const pLon = numero(e && (e.lon !== undefined ? e.lon :
          e.center && e.center.lon));
        const nome = texto(tags.name, 120);
        if (!nome || pLat === null || pLon === null) return null;
        const rua = [tags["addr:street"], tags["addr:housenumber"]]
          .filter(Boolean).join(", ");
        return {
          nome,
          tipo: texto(tags.amenity, 20),
          distanciaM: distanciaM(lat, lon, pLat, pLon),
          lat: Math.round(pLat * 10000) / 10000,
          lon: Math.round(pLon * 10000) / 10000,
          endereco: texto(rua, 140),
          telefone: texto(tags.phone || tags["contact:phone"], 40),
        };
      }).filter(Boolean)
        .sort((a, b) => a.distanciaM - b.distanciaM).slice(0, 12);
      return { locais, raioM: raio,
        aviso: "Dados do OpenStreetMap (colaborativo): pode faltar " +
          "UBS ou haver dado velho; confirme antes de ir." };
    });
}

async function rotaMetro(url, origem, ctx) {
  return rotaComCache(origem, ctx, cacheChave("/metro", {}), 300, 120,
    async () => {
      /* Não há API pública oficial de status: lemos as páginas
         oficiais e extraímos só frases de status reconhecíveis.
         Sem frase reconhecível, linhas=[] e o card mostra os
         links oficiais (degradação honesta, sem inventar). */
      const fontes = [
        { nome: "Metrô SP", url: "https://www.metro.sp.gov.br/sua-viagem/" },
        { nome: "CPTM", url: "https://www.cptm.sp.gov.br/" },
        { nome: "ViaMobilidade/Motiva",
          url: "https://trilhos.motiva.com.br/" },
      ];
      const paginas = await Promise.all(fontes.map(async (f) => {
        try {
          const html = await textoRemoto(f.url, 800000, 15000);
          return { nome: f.nome, texto: htmlParaTexto(html) };
        } catch (e) { return { nome: f.nome, texto: "" }; }
      }));
      const situacoes = "operação normal|operando normalmente|" +
        "velocidade reduzida|paralisada|interrompida|suspensa|" +
        "circulação parcial|maior tempo de parada";
      const re = new RegExp("(Linha\\s*\\d{1,2}\\s*[-–]?\\s*" +
        "[A-Za-zÀ-ÿ]{3,20})[^.\\n]{0,90}?(" + situacoes + ")", "gi");
      const vistas = new Set();
      const linhas = [];
      for (const pagina of paginas) {
        let m;
        while ((m = re.exec(pagina.texto)) !== null && linhas.length < 20) {
          const linha = texto(m[1].replace(/\s+/g, " "), 40);
          const situacao = texto(m[2], 60);
          const chave = (linha + "|" + situacao).toLowerCase();
          if (!linha || vistas.has(chave)) continue;
          vistas.add(chave);
          linhas.push({ linha, situacao, fonte: pagina.nome });
        }
      }
      return {
        linhas,
        atualizadoEm: new Date().toISOString(),
        aviso: linhas.length ? null :
          "As páginas oficiais não expõem o status em texto legível " +
          "agora; confira direto nas fontes oficiais.",
        links: {
          metro: "https://www.metro.sp.gov.br/sua-viagem/",
          cptm: "https://www.cptm.sp.gov.br/",
          viaMobilidade: "https://trilhos.motiva.com.br/",
        },
      };
    });
}

async function rotaLetra(url, origem, ctx) {
  const artista = buscaValidada(url, "artista", 60);
  const musica = buscaValidada(url, "musica", 80);
  if (!artista || !musica) {
    return responder(origem, 400, { erro: "artista/musica inválidos" }, 0);
  }
  return rotaComCache(origem, ctx,
    cacheChave("/letra", { artista: artista.toLowerCase(),
      musica: musica.toLowerCase() }), 604800, 86400,
    async () => {
      let d;
      try {
        d = await buscarJSON("https://api.lyrics.ovh/v1/" +
          encodeURIComponent(artista) + "/" +
          encodeURIComponent(musica), 15000);
      } catch (e) {
        if (e && e.status === 404) {
          throw erroPublico(404, "letra não encontrada");
        }
        throw e;
      }
      const letra = typeof (d && d.lyrics) === "string" ? d.lyrics : "";
      if (!letra.trim()) throw erroPublico(404, "letra não encontrada");
      /* Direitos autorais: NUNCA a letra inteira — só um trecho
         curto (até 4 versos / 280 caracteres) + link para buscar. */
      const versos = letra.split(/\r?\n/).map((v) => v.trim())
        .filter(Boolean).slice(0, 4);
      let trecho = versos.join("\n");
      if (trecho.length > 280) trecho = trecho.slice(0, 280).trim() + "…";
      return {
        artista, musica, trecho,
        linkBusca: "https://genius.com/search?q=" +
          encodeURIComponent(artista + " " + musica),
        aviso: "Trecho curto para identificar a música; a letra " +
          "completa fica nas fontes licenciadas.",
      };
    });
}

async function rotaReceitas(url, origem, ctx) {
  const busca = buscaValidada(url, "busca", 60);
  const titulo = (url.searchParams.get("titulo") || "")
    .replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 160);
  const uaWiki = "AresReceitas/1.0 (+https://crowares.github.io/ARES/)";
  if (titulo) {
    if (!/^Livro de receitas\/[^\s<>\[\]{}|#][^<>\[\]{}|#]*$/.test(titulo)) {
      return responder(origem, 400, { erro: "titulo inválido" }, 0);
    }
    return rotaComCache(origem, ctx,
      cacheChave("/receita", { titulo: titulo.toLowerCase() }),
      604800, 86400,
      async () => {
        const params = new URLSearchParams({
          action: "query", prop: "extracts", explaintext: "1",
          format: "json", titles: titulo,
        });
        const d = await buscarJSON("https://pt.wikibooks.org/w/api.php?" +
          params.toString(), 15000, uaWiki);
        const paginas = d && d.query && d.query.pages;
        const pagina = paginas && paginas[Object.keys(paginas)[0]];
        const extrato = pagina && typeof pagina.extract === "string"
          ? pagina.extract.trim() : "";
        if (!extrato) throw erroPublico(404, "receita não encontrada");
        return {
          titulo,
          nome: titulo.replace(/^Livro de receitas\//, ""),
          texto: extrato.slice(0, 8000),
          link: "https://pt.wikibooks.org/wiki/" +
            encodeURIComponent(titulo.replace(/ /g, "_")),
        };
      });
  }
  if (!busca) return responder(origem, 400, { erro: "busca inválida" }, 0);
  return rotaComCache(origem, ctx,
    cacheChave("/receitas", { busca: busca.toLowerCase() }), 86400, 3600,
    async () => {
      const params = new URLSearchParams({
        action: "query", list: "search",
        srsearch: "Livro de receitas " + busca,
        srnamespace: "0", srlimit: "20", format: "json",
      });
      const d = await buscarJSON("https://pt.wikibooks.org/w/api.php?" +
        params.toString(), 15000, uaWiki);
      const achados = (d && d.query && d.query.search) || [];
      const receitas = achados
        .filter((i) => String(i && i.title || "")
          .startsWith("Livro de receitas/"))
        .slice(0, 8)
        .map((i) => ({
          titulo: texto(i.title, 160),
          nome: texto(String(i.title).replace(/^Livro de receitas\//, ""),
            140),
          trecho: texto(htmlParaTexto(i.snippet || ""), 220),
          link: "https://pt.wikibooks.org/wiki/" +
            encodeURIComponent(String(i.title).replace(/ /g, "_")),
        }))
        .filter((r) => r.titulo && r.nome);
      return { receitas };
    });
}

/* ---------- entrada ---------- */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origem = request.headers.get("Origin");

    if (request.method === "OPTIONS") {
      if (origem !== ORIGEM_PERMITIDA) {
        return responder(origem, 403, { erro: "origem não permitida" }, 0);
      }
      const h = cabecalhos(origem);
      h["access-control-allow-methods"] = "GET, OPTIONS";
      h["access-control-allow-headers"] = "content-type";
      h["access-control-max-age"] = "86400";
      return new Response(null, { status: 204, headers: h });
    }
    if (request.method !== "GET") {
      return responder(origem, 405, { erro: "só GET" }, 0);
    }
    if (origem !== null && origem !== ORIGEM_PERMITIDA) {
      return responder(origem, 403, { erro: "origem não permitida" }, 0);
    }
    if (!dentroDoLimite(request.headers.get("CF-Connecting-IP"), url.pathname)) {
      return responder(origem, 429, { erro: "muitas consultas; tente em instantes" }, 0);
    }
    if (url.pathname === "/avioes") return rotaAvioes(url, origem, ctx);
    if (url.pathname === "/dengue") return rotaDengue(url, origem, ctx);
    if (url.pathname === "/cotacao") return rotaCotacao(url, origem, ctx);
    if (url.pathname === "/livros") return rotaLivros(url, origem, ctx);
    if (url.pathname === "/livro") return rotaLivro(url, origem, ctx);
    if (url.pathname === "/catalogo") return rotaCatalogo(url, origem, ctx);
    if (url.pathname === "/texto-ia") return rotaTextoIA(url, origem, ctx);
    if (url.pathname === "/texto-wiki") return rotaTextoWiki(url, origem, ctx);
    if (url.pathname === "/deezer") return rotaDeezer(url, origem, ctx);
    if (url.pathname === "/epic") return rotaEpic(url, origem, ctx);
    if (url.pathname === "/steam") return rotaSteam(url, origem, ctx);
    if (url.pathname === "/mangadex") return rotaMangadex(url, origem, ctx);
    if (url.pathname === "/tmdb") return rotaTmdb(url, origem, ctx, env);
    if (url.pathname === "/omdb") return rotaOmdb(url, origem, ctx, env);
    if (url.pathname === "/rawg") return rotaRawg(url, origem, ctx, env);
    if (url.pathname === "/transparencia") return rotaTransparencia(url, origem, ctx, env);
    if (url.pathname === "/shows") return rotaShows(url, origem, ctx, env);
    if (url.pathname === "/anvisa") return rotaAnvisa(url, origem, ctx);
    if (url.pathname === "/ubs") return rotaUbs(url, origem, ctx);
    if (url.pathname === "/metro") return rotaMetro(url, origem, ctx);
    if (url.pathname === "/letra") return rotaLetra(url, origem, ctx);
    if (url.pathname === "/receitas") return rotaReceitas(url, origem, ctx);
    if (url.pathname === "/") {
      return responder(origem, 200, {
        servico: "ares-relay",
        rotas: ["/avioes", "/dengue", "/cotacao", "/livros", "/livro",
                "/catalogo", "/texto-ia", "/texto-wiki", "/deezer",
                "/epic", "/steam", "/mangadex", "/tmdb", "/omdb",
                "/rawg", "/transparencia", "/shows", "/anvisa", "/ubs",
                "/metro", "/letra", "/receitas"],
      }, 0);
    }
    return responder(origem, 404, { erro: "rota desconhecida" }, 0);
  },
};
