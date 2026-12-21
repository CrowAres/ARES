/* ================================================================
   Ares — servidor de avisos (Cloudflare Worker "ares-push").
   Arquivo NOVO e separado do ares-relay.js de propósito: push
   guarda assinaturas e roda em cron; o relay continua só leitura.

   Rotas (CORS só para a origem do Ares):
   - GET  /chave-publica  -> { chavePublica } ou 503 se sem chaves
   - POST /assinar        { assinatura, topicos[], local?{lat,lon} }
   - POST /desassinar     { endpoint }
   - GET  /saude          -> { ok, configurado }
   Cron (scheduled): confere os tópicos e envia Web Push de verdade
   (VAPID ES256 + criptografia RFC 8291 aes128gcm, via WebCrypto).
   Tópicos: dolar | chuva | iss | feriado.
   Chuva/ISS usam a localização ARREDONDADA (2 casas) que o app só
   envia se a pessoa ativar esses tópicos. Assinatura morta
   (404/410 do serviço de push) é apagada na hora.

   ---------------------------------------------------------------
   IMPLANTAÇÃO (passo exato para o Cifra; nada disso está feito):
   1) Gerar o par VAPID no computador (a privada NUNCA entra em
      código nem no repositório):
        npx web-push generate-vapid-keys --json
   2) Criar o KV das assinaturas:
        npx wrangler kv namespace create ASSINATURAS
      e colar o id retornado no wrangler.toml (modelo abaixo).
   3) Guardar os segredos:
        npx wrangler secret put VAPID_PUBLIC_KEY
        npx wrangler secret put VAPID_PRIVATE_KEY
        npx wrangler secret put VAPID_SUBJECT   (ex.: mailto:voce@exemplo.com)
   4) Publicar:
        npx wrangler deploy
      O nome do worker precisa ser "ares-push" para o endereço
      https://ares-push.crowares.workers.dev bater com o app
      (senão, ajustar PUSH_URL em extra-lote6-utilidades.js).
   5) Conferir: abrir /saude — "configurado": true.
   6) No app: Utilidades → "Avisos por tópico" → ativar.
      (O sw.js também precisa dos ouvintes push/notificationclick;
      o trecho exato vai no relatório do lote 6.)

   wrangler.toml de referência (criar ao lado deste arquivo):
     name = "ares-push"
     main = "ares-push.js"
     compatibility_date = "2026-12-21"
     [[kv_namespaces]]
     binding = "ASSINATURAS"
     id = "<id do passo 2>"
     [triggers]
     crons = ["0,30 * * * *"]   (a cada 30 minutos)
   ================================================================ */

const ORIGEM_PERMITIDA = "https://crowares.github.io";
const TOPICOS = ["dolar", "chuva", "iss", "feriado"];
const UA = "AresPush/1.0 (+https://crowares.github.io/ARES/)";

/* ---------- utilidades ---------- */
function cabecalhos(origem) {
  const h = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'none'; sandbox",
    "vary": "Origin",
  };
  if (origem === ORIGEM_PERMITIDA) {
    h["access-control-allow-origin"] = ORIGEM_PERMITIDA;
    h["access-control-allow-methods"] = "GET, POST, OPTIONS";
    h["access-control-allow-headers"] = "content-type";
  }
  return h;
}
function responder(origem, status, corpo) {
  return new Response(JSON.stringify(corpo),
    { status, headers: cabecalhos(origem) });
}
function b64urlParaBytes(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bruto = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(bruto.length);
  for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
  return bytes;
}
function bytesParaB64url(bytes) {
  let bruto = "";
  bytes.forEach(b => { bruto += String.fromCharCode(b); });
  return btoa(bruto).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function textoParaB64url(texto) {
  return bytesParaB64url(new TextEncoder().encode(texto));
}
async function chaveDaAssinatura(endpoint) {
  const hash = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(endpoint));
  return "sub:" + bytesParaB64url(new Uint8Array(hash));
}
function configurado(env) {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY &&
    env.ASSINATURAS);
}

/* ---------- validação da assinatura ---------- */
function validarAssinatura(corpo) {
  if (!corpo || typeof corpo !== "object") return null;
  const a = corpo.assinatura;
  if (!a || typeof a.endpoint !== "string" || a.endpoint.length > 1000)
    return null;
  let url;
  try { url = new URL(a.endpoint); } catch (e) { return null; }
  if (url.protocol !== "https:") return null;
  const chaves = a.keys || {};
  if (typeof chaves.p256dh !== "string" || typeof chaves.auth !== "string")
    return null;
  try {
    if (b64urlParaBytes(chaves.p256dh).length !== 65) return null;
    if (b64urlParaBytes(chaves.auth).length !== 16) return null;
  } catch (e) { return null; }
  const topicos = Array.isArray(corpo.topicos)
    ? corpo.topicos.filter(t => TOPICOS.includes(t)) : [];
  if (!topicos.length) return null;
  let local = null;
  if (corpo.local && isFinite(corpo.local.lat) && isFinite(corpo.local.lon) &&
      Math.abs(corpo.local.lat) <= 90 && Math.abs(corpo.local.lon) <= 180) {
    /* arredonda de novo no servidor: nunca guardar precisão maior */
    local = { lat: Math.round(corpo.local.lat * 100) / 100,
              lon: Math.round(corpo.local.lon * 100) / 100 };
  }
  if ((topicos.includes("chuva") || topicos.includes("iss")) && !local) {
    /* sem localização, esses tópicos simplesmente não disparam */
  }
  return { assinatura: { endpoint: a.endpoint,
             keys: { p256dh: chaves.p256dh, auth: chaves.auth } },
           topicos, local, criadoEm: Date.now() };
}

/* ---------- Web Push: VAPID + RFC 8291 ---------- */
async function importarChavePrivada(env) {
  const publica = b64urlParaBytes(env.VAPID_PUBLIC_KEY);
  if (publica.length !== 65 || publica[0] !== 4)
    throw new Error("VAPID_PUBLIC_KEY inválida (esperado ponto P-256 de 65 bytes)");
  const jwk = { kty: "EC", crv: "P-256",
    x: bytesParaB64url(publica.slice(1, 33)),
    y: bytesParaB64url(publica.slice(33, 65)),
    d: env.VAPID_PRIVATE_KEY };
  return crypto.subtle.importKey("jwk", jwk,
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
async function jwtVapid(env, endpoint) {
  const aud = new URL(endpoint).origin;
  const cab = textoParaB64url(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const corpo = textoParaB64url(JSON.stringify({
    aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: env.VAPID_SUBJECT || "mailto:ares@crowares.github.io" }));
  const dados = cab + "." + corpo;
  const chave = await importarChavePrivada(env);
  const assinatura = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, chave,
    new TextEncoder().encode(dados));
  return dados + "." + bytesParaB64url(new Uint8Array(assinatura));
}
async function hmac(chaveBytes, dadosBytes) {
  const chave = await crypto.subtle.importKey("raw", chaveBytes,
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", chave, dadosBytes));
}
function juntar(...partes) {
  const total = partes.reduce((s, p) => s + p.length, 0);
  const saida = new Uint8Array(total);
  let pos = 0;
  partes.forEach(p => { saida.set(p, pos); pos += p.length; });
  return saida;
}
async function criptografar(assinatura, textoPlano) {
  const uaPublica = b64urlParaBytes(assinatura.keys.p256dh);
  const segredoAuth = b64urlParaBytes(assinatura.keys.auth);
  const par = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublica = new Uint8Array(
    await crypto.subtle.exportKey("raw", par.publicKey));
  const uaChave = await crypto.subtle.importKey("raw", uaPublica,
    { name: "ECDH", namedCurve: "P-256" }, false, []);
  const segredoEcdh = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "ECDH", public: uaChave }, par.privateKey, 256));
  const cod = new TextEncoder();
  const prkChave = await hmac(segredoAuth, segredoEcdh);
  const ikm = await hmac(prkChave, juntar(
    cod.encode("WebPush: info\0"), uaPublica, asPublica, new Uint8Array([1])));
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(sal, ikm);
  const cek = (await hmac(prk, juntar(
    cod.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, juntar(
    cod.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const claro = juntar(cod.encode(textoPlano), new Uint8Array([2]));
  const chaveAes = await crypto.subtle.importKey("raw", cek,
    { name: "AES-GCM" }, false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce, tagLength: 128 }, chaveAes, claro));
  const cabecalho = new Uint8Array(16 + 4 + 1 + 65);
  cabecalho.set(sal, 0);
  new DataView(cabecalho.buffer).setUint32(16, 4096); /* record size */
  cabecalho[20] = 65;
  cabecalho.set(asPublica, 21);
  return juntar(cabecalho, cifrado);
}
async function enviarPush(env, registro, aviso) {
  const corpo = JSON.stringify({ titulo: aviso.titulo, texto: aviso.texto,
    url: aviso.url || "https://crowares.github.io/ARES/",
    topico: aviso.topico });
  const cifrado = await criptografar(registro.assinatura, corpo);
  const jwt = await jwtVapid(env, registro.assinatura.endpoint);
  const resp = await fetch(registro.assinatura.endpoint, {
    method: "POST",
    headers: {
      "authorization": "vapid t=" + jwt + ", k=" + env.VAPID_PUBLIC_KEY,
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      "ttl": "86400",
      "urgency": "normal",
      "topic": aviso.topico,
    },
    body: cifrado,
  });
  if (resp.status === 404 || resp.status === 410) {
    await env.ASSINATURAS.delete(
      await chaveDaAssinatura(registro.assinatura.endpoint));
    return "removida";
  }
  return resp.ok || resp.status === 201 ? "enviado" : "falhou:" + resp.status;
}

/* ---------- assinaturas no KV ---------- */
async function todasAssinaturas(env) {
  const registros = [];
  let cursor;
  do {
    const pagina = await env.ASSINATURAS.list({ prefix: "sub:", cursor });
    for (const chave of pagina.keys) {
      const valor = await env.ASSINATURAS.get(chave.name, "json");
      if (valor && valor.assinatura) registros.push(valor);
    }
    cursor = pagina.list_complete ? undefined : pagina.cursor;
  } while (cursor);
  return registros;
}
async function jaEnviado(env, chave, ttlSegundos) {
  const marca = "envio:" + chave;
  if (await env.ASSINATURAS.get(marca)) return true;
  await env.ASSINATURAS.put(marca, "1", { expirationTtl: ttlSegundos });
  return false;
}
function distanciaKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2);
  const b = Math.sin((lon2 - lon1) * rad / 2);
  const h = a * a + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * b * b;
  return 12742 * Math.asin(Math.sqrt(h));
}
async function buscarJson(url) {
  const resp = await fetch(url, { headers: { "user-agent": UA } });
  if (!resp.ok) throw new Error("HTTP " + resp.status + " em " + url);
  return resp.json();
}
function hojeBrasilia() {
  return new Date().toLocaleDateString("en-CA",
    { timeZone: "America/Sao_Paulo" }); /* AAAA-MM-DD */
}

/* ---------- tópicos (cron) ---------- */
async function topicoDolar(env, assinaturas) {
  const alvo = assinaturas.filter(r => r.topicos.includes("dolar"));
  if (!alvo.length) return;
  const d = await buscarJson(
    "https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL");
  const atual = d && d.rates && d.rates.BRL;
  if (!isFinite(atual)) return;
  const anterior = Number(await env.ASSINATURAS.get("estado:dolar"));
  await env.ASSINATURAS.put("estado:dolar", String(atual));
  if (!isFinite(anterior) || anterior <= 0) return; /* 1ª vez: só registra */
  const variacao = (atual - anterior) / anterior * 100;
  if (Math.abs(variacao) < 1) return;
  if (await jaEnviado(env, "dolar:" + hojeBrasilia(), 86400)) return;
  const aviso = { topico: "dolar",
    titulo: "Dólar " + (variacao > 0 ? "subiu" : "caiu") + " " +
      Math.abs(variacao).toFixed(1).replace(".", ",") + "%",
    texto: "Agora R$ " + atual.toFixed(2).replace(".", ",") +
      " (referência do dia). Toque para abrir o Ares." };
  for (const r of alvo) await enviarPush(env, r, aviso).catch(() => {});
}
async function topicoChuva(env, assinaturas) {
  const alvo = assinaturas.filter(r => r.topicos.includes("chuva") && r.local);
  const porLocal = new Map();
  alvo.forEach(r => {
    const chave = r.local.lat + "," + r.local.lon;
    if (!porLocal.has(chave)) porLocal.set(chave, []);
    porLocal.get(chave).push(r);
  });
  for (const [chave, registros] of porLocal) {
    const [lat, lon] = chave.split(",");
    let d;
    try {
      d = await buscarJson("https://api.open-meteo.com/v1/forecast?latitude=" +
        lat + "&longitude=" + lon +
        "&daily=precipitation_sum,precipitation_probability_max" +
        "&timezone=America%2FSao_Paulo&forecast_days=2");
    } catch (e) { continue; }
    const soma = d.daily && d.daily.precipitation_sum;
    const prob = d.daily && d.daily.precipitation_probability_max;
    if (!soma || !prob) continue;
    /* hoje e amanhã: chuva forte = >= 20 mm ou chance >= 80% com >= 10 mm */
    const forte = soma.some((mm, i) => mm >= 20 || (prob[i] >= 80 && mm >= 10));
    if (!forte) continue;
    if (await jaEnviado(env, "chuva:" + chave + ":" + hojeBrasilia(), 86400))
      continue;
    const aviso = { topico: "chuva", titulo: "Chuva forte prevista perto de você",
      texto: "Previsão de até " + Math.max(...soma).toFixed(0) +
        " mm nas próximas 48 h (Open-Meteo). Toque para ver o clima no Ares." };
    for (const r of registros) await enviarPush(env, r, aviso).catch(() => {});
  }
}
async function topicoIss(env, assinaturas) {
  const alvo = assinaturas.filter(r => r.topicos.includes("iss") && r.local);
  if (!alvo.length) return;
  const d = await buscarJson("https://api.wheretheiss.at/v1/satellites/25544");
  if (!isFinite(d.latitude) || !isFinite(d.longitude)) return;
  for (const r of alvo) {
    const dist = distanciaKm(r.local.lat, r.local.lon, d.latitude, d.longitude);
    if (dist > 1200) continue;
    const chave = await chaveDaAssinatura(r.assinatura.endpoint);
    if (await jaEnviado(env, "iss:" + chave, 5400)) continue; /* 90 min */
    await enviarPush(env, r, { topico: "iss",
      titulo: "Estação Espacial passando por perto",
      texto: "A ISS está a cerca de " + Math.round(dist) +
        " km de você agora, a " + Math.round(d.altitude || 420) +
        " km de altura. Se o céu estiver limpo e escuro, dá para ver a olho nu." })
      .catch(() => {});
  }
}
async function topicoFeriado(env, assinaturas) {
  const alvo = assinaturas.filter(r => r.topicos.includes("feriado"));
  if (!alvo.length) return;
  const amanha = new Date(Date.now() + 86400000);
  const ano = amanha.getUTCFullYear();
  const feriados = await buscarJson(
    "https://brasilapi.com.br/api/feriados/v1/" + ano);
  const alvoData = amanha.toISOString().slice(0, 10);
  const feriado = (feriados || []).find(f => f.date === alvoData);
  if (!feriado) return;
  if (await jaEnviado(env, "feriado:" + alvoData, 172800)) return;
  const aviso = { topico: "feriado",
    titulo: "Amanhã é feriado: " + feriado.name,
    texto: "Feriado nacional amanhã (" +
      alvoData.split("-").reverse().join("/") + "). Toque para abrir o Ares." };
  for (const r of alvo) await enviarPush(env, r, aviso).catch(() => {});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origem = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: cabecalhos(origem) });
    if (url.pathname === "/saude" && request.method === "GET")
      return responder(origem, 200, { ok: true, configurado: configurado(env) });
    if (url.pathname === "/chave-publica" && request.method === "GET") {
      if (!configurado(env))
        return responder(origem, 503,
          { erro: "servidor de avisos aguardando ativação (chaves VAPID/KV)" });
      return responder(origem, 200, { chavePublica: env.VAPID_PUBLIC_KEY });
    }
    if (url.pathname === "/assinar" && request.method === "POST") {
      if (!configurado(env))
        return responder(origem, 503,
          { erro: "servidor de avisos aguardando ativação (chaves VAPID/KV)" });
      let corpo;
      try { corpo = await request.json(); }
      catch (e) { return responder(origem, 400, { erro: "JSON inválido" }); }
      const registro = validarAssinatura(corpo);
      if (!registro)
        return responder(origem, 400, { erro: "assinatura ou tópicos inválidos" });
      await env.ASSINATURAS.put(
        await chaveDaAssinatura(registro.assinatura.endpoint),
        JSON.stringify(registro));
      return responder(origem, 200, { ok: true, topicos: registro.topicos });
    }
    if (url.pathname === "/desassinar" && request.method === "POST") {
      let corpo;
      try { corpo = await request.json(); }
      catch (e) { return responder(origem, 400, { erro: "JSON inválido" }); }
      if (corpo && typeof corpo.endpoint === "string" && env.ASSINATURAS)
        await env.ASSINATURAS.delete(await chaveDaAssinatura(corpo.endpoint));
      return responder(origem, 200, { ok: true });
    }
    return responder(origem, 404, { erro: "rota desconhecida" });
  },

  async scheduled(evento, env, ctx) {
    if (!configurado(env)) return;
    const assinaturas = await todasAssinaturas(env);
    if (!assinaturas.length) return;
    /* cada tópico falha sozinho, sem derrubar os outros */
    const tarefas = [topicoDolar, topicoChuva, topicoIss, topicoFeriado]
      .map(fn => fn(env, assinaturas).catch(() => {}));
    ctx.waitUntil(Promise.all(tarefas));
  },
};
