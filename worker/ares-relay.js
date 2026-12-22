/* Ares — relay próprio (Cloudflare Worker "ares-relay").
   Busca server-side as fontes que o navegador não alcança:
   - GET /avioes?lat=&lon=&raio=  (raio em milhas náuticas)
     Fontes ADS-B gratuitas em cadeia: adsb.lol -> OpenSky -> adsb.fi.
     Devolve { ac: [...] } no formato que o mapa.js já entende.
   - GET /dengue?geocode=XXXXXXX  (código IBGE de 7 dígitos)
     InfoDengue (Fiocruz), devolve a lista semanal enxuta.
   - GET /nasa-foto  foto do dia da NASA (APOD), cache de 6h
   - GET /epic       metadados da câmera EPIC/DSCOVR, cache de 30min
     (a chave da NASA fica só aqui no servidor — DEMO_KEY com cache
     longo consome quase nada da cota compartilhada; se um dia houver
     chave própria, basta o secret NASA_API_KEY neste Worker)
   - GET /cotacao?simbolo=PETR4  (ticker B3: 4 letras + 1–2 dígitos)
     Yahoo Finance (sem CORS no navegador) com reserva brapi.dev
     (sem token ela só libera PETR4/MGLU3/VALE3/ITUB4). Cotação
     atrasada, enxuta: { simbolo, nome, preco, variacao_pct, ... }.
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
const ROTAS_CARAS = new Set([]); /* nenhuma rota cara no enxugamento */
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

/* ---------- NASA (APOD + EPIC) ---------- */

function chaveNasa(env) {
  return (env && env.NASA_API_KEY) || "DEMO_KEY";
}

async function rotaNasaFoto(origem, ctx, env) {
  const chaveCache = new Request("https://ares-relay.cache/nasa-foto");
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=3600";
    return new Response(await guardado.text(), { status: 200, headers: h });
  }
  let d;
  try {
    d = await buscarJSON(
      "https://api.nasa.gov/planetary/apod?api_key=" +
      encodeURIComponent(chaveNasa(env)), 15000);
  } catch (e) {
    return responder(origem, 502, { erro: "NASA indisponível agora" }, 0);
  }
  const titulo = texto(d && d.title, 200);
  let urlFoto = null;
  try {
    const u = new URL(d && d.url);
    if (u.protocol === "https:" &&
        (u.hostname === "nasa.gov" || u.hostname.endsWith(".nasa.gov"))) {
      urlFoto = u.href;
    }
  } catch (e) { /* url inválida cai no 502 abaixo */ }
  if (!titulo || !urlFoto || d.media_type !== "image") {
    return responder(origem, 502, { erro: "foto do dia indisponível" }, 0);
  }
  const corpo = JSON.stringify({
    title: titulo, url: urlFoto, media_type: "image",
    copyright: texto(d.copyright, 120) || null,
  });
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=21600" },
  })));
  const h = cabecalhos(origem);
  h["cache-control"] = "public, max-age=3600";
  return new Response(corpo, { status: 200, headers: h });
}

async function rotaEpic(origem, ctx, env) {
  const chaveCache = new Request("https://ares-relay.cache/epic");
  const cache = caches.default;
  const guardado = await cache.match(chaveCache);
  if (guardado) {
    const h = cabecalhos(origem);
    h["cache-control"] = "public, max-age=900";
    return new Response(await guardado.text(), { status: 200, headers: h });
  }
  let d;
  try {
    d = await buscarJSON(
      "https://api.nasa.gov/EPIC/api/natural?api_key=" +
      encodeURIComponent(chaveNasa(env)), 15000);
  } catch (e) {
    return responder(origem, 502, { erro: "NASA EPIC indisponível agora" }, 0);
  }
  if (!Array.isArray(d)) {
    return responder(origem, 502, { erro: "NASA EPIC sem dados" }, 0);
  }
  const enxuto = d.slice(0, 30).map((item) => {
    if (!item || typeof item.image !== "string" ||
        !/^epic_[A-Za-z0-9_]{1,60}$/.test(item.image) ||
        typeof item.date !== "string" ||
        !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(item.date)) return null;
    const saida = { image: item.image, date: item.date };
    const c = item.centroid_coordinates;
    const lat = numero(c && c.lat), lon = numero(c && c.lon);
    if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      saida.centroid_coordinates = { lat, lon };
    }
    const legenda = texto(item.caption, 300);
    if (legenda) saida.caption = legenda;
    return saida;
  }).filter(Boolean);
  if (!enxuto.length) {
    return responder(origem, 502, { erro: "NASA EPIC sem foto válida" }, 0);
  }
  const corpo = JSON.stringify(enxuto);
  ctx.waitUntil(cache.put(chaveCache, new Response(corpo, {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=1800" },
  })));
  const h = cabecalhos(origem);
  h["cache-control"] = "public, max-age=900";
  return new Response(corpo, { status: 200, headers: h });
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
    if (url.pathname === "/nasa-foto") return rotaNasaFoto(origem, ctx, env);
    if (url.pathname === "/epic") return rotaEpic(origem, ctx, env);
    if (url.pathname === "/") {
      return responder(origem, 200, {
        servico: "ares-relay",
        rotas: ["/avioes", "/dengue", "/cotacao", "/nasa-foto", "/epic"],
      }, 0);
    }
    return responder(origem, 404, { erro: "rota desconhecida" }, 0);
  },
};
