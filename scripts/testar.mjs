#!/usr/bin/env node
/* Testes automáticos do Ares — sem dependências próprias.
 *
 * Modos:
 *   node scripts/testar.mjs --sintaxe      sintaxe de todos os JS do painel
 *                                          (arquivos .js; o index.html não
 *                                          tem script inline desde 22/12/2026)
 *                                          e sanidade dos JSON/CSP/peso.
 *   node scripts/testar.mjs --navegador    abre a página servida localmente num
 *                                          Chromium de verdade (Playwright):
 *                                          tela de baixar (modo-site, zero
 *                                          busca de dados), o Hub abrindo
 *                                          sem baixar módulo e os 11 painéis
 *                                          (Hub, Olympus e 8 abas), sem erro.
 *   node scripts/testar.mjs --servir 4173  só serve a pasta (para o Lighthouse
 *                                          do workflow apontar para cá).
 *   node scripts/testar.mjs --lighthouse relatorio.json
 *                                          confere o orçamento de notas do
 *                                          Lighthouse (ver ORCAMENTO abaixo).
 *
 * O Playwright NÃO é dependência do painel: o workflow instala numa pasta
 * temporária fora do repositório e aponta ARES_FERRAMENTAS para ela.
 * Localmente:  npm install --prefix /tmp/ares-ferramentas playwright
 *              /tmp/ares-ferramentas/node_modules/.bin/playwright install chromium
 *              ARES_FERRAMENTAS=/tmp/ares-ferramentas node scripts/testar.mjs --navegador
 * Se já houver um Chromium na máquina, ARES_CHROMIUM_PATH=/caminho/do/chrome
 * dispensa o download do navegador do Playwright.
 */
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const CATEGORIAS = ["hub", "olympus", "agora", "dinheiro", "brasil", "ceu", "espaco",
                    "cultura", "curiosidades", "utilidades"];

let falhas = 0;
function ok(condicao, mensagem) {
  console.log(`${condicao ? "  ok  " : "FALHA "} ${mensagem}`);
  if (!condicao) falhas++;
}
function aviso(mensagem) {
  console.log(` aviso ${mensagem}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::warning::${mensagem}`);
}

/* ------------------------------------------------------------ sintaxe */
function conferirSintaxe(caminho, rotulo) {
  const r = spawnSync(process.execPath, ["--check", caminho],
                      { encoding: "utf8" });
  ok(r.status === 0, `sintaxe: ${rotulo}`);
  if (r.status !== 0) console.log((r.stderr || r.stdout || "").trim());
}

function testeSintaxe() {
  console.log("== Sintaxe dos JavaScripts do painel ==");
  const jsDaRaiz = readdirSync(RAIZ).filter(n => n.endsWith(".js")).sort();
  ok(jsDaRaiz.length >= 5, `arquivos .js na raiz (${jsDaRaiz.join(", ")})`);
  for (const nome of jsDaRaiz) conferirSintaxe(join(RAIZ, nome), nome);
  for (const nome of readdirSync(join(RAIZ, "scripts"))
                       .filter(n => n.endsWith(".mjs")).sort()) {
    conferirSintaxe(join(RAIZ, "scripts", nome), `scripts/${nome}`);
  }

  /* scripts inline do index.html: extrai cada <script> sem src para um
     arquivo temporário, preservando o número das linhas com quebras
     iniciais, para o erro apontar a linha certa do index.html. */
  const html = readFileSync(join(RAIZ, "index.html"), "utf8");
  const pastaTmp = mkdtempSync(join(tmpdir(), "ares-inline-"));
  const padrao = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, indice = 0;
  while ((m = padrao.exec(html)) !== null) {
    indice++;
    const linhaInicial = html.slice(0, m.index).split("\n").length;
    const arquivo = join(pastaTmp, `inline-${indice}.js`);
    writeFileSync(arquivo, "\n".repeat(linhaInicial) + m[1]);
    conferirSintaxe(arquivo,
      `index.html script inline nº ${indice} (a partir da linha ${linhaInicial})`);
  }
  ok(indice === 0,
     `index.html sem script inline (${indice}): CSP sem 'unsafe-inline'`);
  const estilo = readFileSync(join(RAIZ, "estilo.css"), "utf8");
  const inicio = readFileSync(join(RAIZ, "inicio.js"), "utf8");
  const porta = readFileSync(join(RAIZ, "porta.js"), "utf8");
  const aplicativo = readFileSync(join(RAIZ, "app.js"), "utf8");
  ok(html.includes('href="estilo.css"') && html.includes('src="inicio.js"') &&
     html.includes('src="porta.js"') && !html.includes('src="app.js"') &&
     porta.includes('"app.js"'),
     "estilo/inicio/porta são arquivos; app.js só é buscado no modo-app");
  ok(!/script-src[^";]*'unsafe-inline'/.test(html) &&
     !/style-src(?!-attr)[^";]*'unsafe-inline'/.test(html),
     "CSP: script-src e style-src sem 'unsafe-inline'");
  ok(!html.includes("family=Cinzel") && inicio.includes("family=Cinzel:wght@500") &&
     inicio.includes("if (!app)"),
     "fontes da porta só no modo-site e só nos pesos usados");
  ok((estilo.match(/data:image\/webp;base64/g) || []).length === 1 &&
     !html.includes("data:image/png;base64"),
     "logo embutida uma única vez (WebP no estilo.css)");
  /* todo host buscado pelos módulos tem de estar no connect-src:
     host fora da CSP = card quebrado ao vivo (achado 22/12/2026:
     16 hosts de aba fora da lista). Links/imagens ficam de fora. */
  const cspConnect = (html.match(/connect-src ([^;]+);/) || [])[1] || "";
  const naoConnect = new Set([
    "alertas2.inmet.gov.br", "covers.openlibrary.org",
    "epic.gsfc.nasa.gov", "scryfall.com", "www.camara.leg.br",
    "www.gutenberg.org", "www.rainviewer.com", "www25.senado.leg.br",
    "volcano.si.edu", "fonts.googleapis.com", "fonts.gstatic.com",
    "cloud.umami.is", "js.sentry-cdn.com", "browser.sentry-cdn.com",
    "olympus-admin.crowares.workers.dev", "crowares.github.io",
    "github.com", "ares-relay.cache",
  ]);
  const hostsBuscados = new Set();
  for (const nome of readdirSync(RAIZ).filter(n =>
       /^(aba-|app\.js|epic\.js|mapa\.js|cripto-vivo\.js|espaco3d\.js)/.test(n))) {
    const codigo = readFileSync(join(RAIZ, nome), "utf8");
    for (const m of codigo.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/g)) {
      if (!naoConnect.has(m[1])) hostsBuscados.add(m[1]);
    }
  }
  const foraDaCsp = [...hostsBuscados].filter(h =>
    !cspConnect.includes("https://" + h) &&
    !cspConnect.includes("wss://" + h));
  ok(foraDaCsp.length === 0,
     "todo host buscado está no connect-src da CSP" +
     (foraDaCsp.length ? ` — fora: ${foraDaCsp.join(", ")}` : ""));
  ok(!aplicativo.includes("DEMO_KEY") &&
     !readFileSync(join(RAIZ, "epic.js"), "utf8").includes("DEMO_KEY") &&
     aplicativo.includes("ares-relay.crowares.workers.dev/nasa-foto"),
     "sem chave NASA no aparelho: APOD/EPIC pelo relay com cache");

  console.log("== Estrutura mínima e JSON ==");
  for (const categoria of CATEGORIAS) {
    ok(html.includes(`id="aba-${categoria}"`) &&
       html.includes(`id="painel-${categoria}"`),
       `aba e painel existem: ${categoria}`);
  }
  ok(html.includes('id="porta"') && html.includes('id="btn-baixar"'),
     "tela de baixar existe (#porta e #btn-baixar)");

  /* porta da área admin: só o link para o Worker privado, em aba nova
     (no app instalado a mesma janela trocaria o Ares pelo admin).
     Nada é buscado daqui: o domínio NÃO entra na CSP/connect-src. */
  ok(html.includes('id="olympus-admin"') &&
     html.includes('href="https://olympus-admin.crowares.workers.dev/"') &&
     html.includes('target="_blank" rel="noopener noreferrer"'),
     "porta do admin (na aba Olympus): link p/ Worker privado, aba nova, noopener");
  ok(!html.includes('id="hub-admin"') && !html.includes("aba-principal") &&
     html.split("olympus-admin.crowares.workers.dev").length === 2 &&
     aplicativo.includes('abrirAba("hub")'),
     "Hub abre o app; Olympus é aba comum na gaveta, porta sem duplicar");
  ok(!/connect-src[^"]*olympus-admin/.test(html),
     "porta do admin não busca nada: domínio fora do connect-src da CSP");
  ok(!html.includes('id="hub-conversa"') && !html.includes("Em breve"),
     "placeholders antigos do hub saíram (sem promessa vazia)");

  /* fonte das palavras do aplicativo: pilha do sistema (--fonte).
     Cinzel/Cormorant só na tela de baixar (#porta, design aprovado) —
     a logo ARES é imagem. */
  ok(estilo.includes("--fonte: system-ui, -apple-system") &&
     estilo.includes("font-family: var(--fonte);"),
     "aplicativo usa a fonte do sistema (--fonte)");
  const cssAplicativo = estilo.split("/* porta de entrada")[0];
  ok(!/font-family:\s*(Cinzel|"Cormorant|Inter)/.test(cssAplicativo),
     "hub/abas/cards sem Cinzel, Cormorant ou Inter (só --fonte)");

  const dados = JSON.parse(readFileSync(join(RAIZ, "dados.json"), "utf8"));
  for (const chave of ["atualizado_em", "cotacoes", "noticias", "asteroides",
                       "megasena", "musicas",
                       "animes", "palavra_dia", "bolsas", "combustiveis",
                       "alertas_inmet", "populacao",
                       "jogos_gratis"]) {
    ok(chave in dados, `dados.json tem a chave "${chave}"`);
  }
  const manifesto = JSON.parse(
    readFileSync(join(RAIZ, "manifest.webmanifest"), "utf8"));
  ok(manifesto.display === "standalone" && Array.isArray(manifesto.icons) &&
     manifesto.icons.length >= 2,
     "manifest.webmanifest: display standalone e ícones presentes");
  const atalhos = (manifesto.shortcuts || []).map(a => a.url).join(" ");
  ok(atalhos.includes("atalho=busca") && atalhos.includes("atalho=qr") &&
     !atalhos.includes("biblioteca"),
     "manifest: atalhos do ícone (busca, QR; sem Biblioteca)");
  ok(manifesto.icons.every(i => i.src.startsWith("data:image/webp")),
     "manifest: ícones em WebP data URI (binário não sobe pelo conector)");
  const icone192 = manifesto.icons.find(i =>
    i.sizes === "192x192" && i.purpose === "any");
  ok((manifesto.shortcuts || []).every(a =>
       a.icons && a.icons[0] && a.icons[0].src === icone192.src),
     "manifest: atalhos usam o ícone atual do app (não arte antiga)");

  /* lote 1: busca preguiçosa, prévia, favoritos, ajustes, extras */
  ok(html.includes('id="hub-busca"') && html.includes('id="busca-entrada"') &&
     html.includes('id="hub-favoritos"') && html.includes('id="hub-ajustes"') &&
     html.includes('id="ajuste-fonte"') && html.includes("data-tema-opcao"),
     "hub tem busca, Meus cards e ajustes");
  ok(aplicativo.includes("window.AresPrevia") &&
     aplicativo.includes("window.AresCatalogo") &&
     aplicativo.includes('carregarBiblioteca("catalogo-busca.js")') &&
     !html.includes('src="catalogo-busca.js"'),
     "prévia/catálogo expostos; catálogo só baixa ao abrir a busca");
  ok(!html.includes("extra-lote") && !html.includes("aba-biblioteca") &&
     !html.includes('data-categoria="biblioteca"'),
     "sem módulos dos lotes da tarde nem aba Biblioteca (enxugamento)");
  /* catálogo da busca: existe, parseia e cobre os cards atuais.
     Só o essencial que ficou (54 cards). */
  const janelaCatalogo = {};
  new Function("window",
    readFileSync(join(RAIZ, "catalogo-busca.js"), "utf8"))(janelaCatalogo);
  const catalogo = janelaCatalogo.AresCatalogoBase || [];
  ok(catalogo.length === 54 &&
     catalogo.every(e => Array.isArray(e) && e[0] && e[1]),
     `catalogo-busca.js: ${catalogo.length} cards indexados`);

  /* orçamentos de peso (gzip): abertura leve no Galaxy, módulo de
     aba/extra enxuto, dados do robô sob controle */
  console.log("== Orçamentos de peso (gzip) ==");
  const pesoGzip = nome => gzipSync(readFileSync(join(RAIZ, nome))).length;
  /* abertura da tela de baixar: HTML + estilo + inicio + porta
     (app.js NÃO entra: só baixa dentro do app instalado) */
  const abertura = pesoGzip("index.html") + pesoGzip("estilo.css") +
    pesoGzip("inicio.js") + pesoGzip("porta.js");
  ok(abertura <= 35 * 1024,
     `abertura da porta gzip: ${abertura} bytes (≤ ${35 * 1024})`);
  const pesoApp = pesoGzip("app.js");
  ok(pesoApp <= 40 * 1024, `app.js gzip: ${pesoApp} bytes (≤ ${40 * 1024})`);
  const pesoManifesto = pesoGzip("manifest.webmanifest");
  ok(pesoManifesto <= 16 * 1024,
     `manifest gzip: ${pesoManifesto} bytes (≤ ${16 * 1024})`);
  for (const nome of readdirSync(RAIZ)
         .filter(n => /^(aba|extra)-.*\.js$/.test(n)).sort()) {
    const peso = pesoGzip(nome);
    ok(peso <= 40 * 1024, `${nome} gzip: ${peso} bytes (≤ ${40 * 1024})`);
  }
  const pesoDados = pesoGzip("dados.json");
  console.log(`  dados.json gzip: ${pesoDados} bytes (teto ${200 * 1024})`);
  ok(pesoDados <= 200 * 1024,
     `dados.json gzip sob o teto: ${pesoDados} bytes`);
  console.log(`  catalogo-busca.js gzip: ${pesoGzip("catalogo-busca.js")} bytes (preguiçoso)`);
}

/* ------------------------------------------------------ servidor local */
const TIPOS = { ".html": "text/html; charset=utf-8",
                ".js": "text/javascript; charset=utf-8",
                ".mjs": "text/javascript; charset=utf-8",
                ".json": "application/json; charset=utf-8",
                ".webmanifest": "application/manifest+json; charset=utf-8",
                ".png": "image/png", ".jpg": "image/jpeg",
                ".svg": "image/svg+xml", ".css": "text/css; charset=utf-8" };

function servir(porta) {
  const pedidos = []; /* caminho de cada pedido, para contar buscas */
  const servidor = createServer((pedido, resposta) => {
    const caminhoUrl = decodeURIComponent(
      new URL(pedido.url, "http://127.0.0.1").pathname);
    pedidos.push(caminhoUrl);
    const relativo = caminhoUrl === "/" ? "index.html"
                                        : caminhoUrl.replace(/^\//, "");
    const arquivo = normalize(join(RAIZ, relativo));
    if (!arquivo.startsWith(RAIZ) || !existsSync(arquivo)) {
      resposta.writeHead(404).end("não encontrado");
      return;
    }
    resposta.writeHead(200, {
      "Content-Type": TIPOS[extname(arquivo)] || "application/octet-stream",
      "Cache-Control": "no-store",
    }).end(readFileSync(arquivo));
  });
  return new Promise(resolve => {
    servidor.listen(porta, "127.0.0.1", () => resolve({
      servidor, pedidos,
      url: `http://127.0.0.1:${servidor.address().port}/`,
    }));
  });
}

/* ---------------------------------------------------------- navegador */
async function importarPlaywright() {
  try {
    return await import("playwright");
  } catch { /* segue para a pasta de ferramentas */ }
  const pasta = process.env.ARES_FERRAMENTAS || "/tmp/ares-ferramentas";
  const entrada = join(pasta, "node_modules", "playwright", "index.mjs");
  if (!existsSync(entrada)) {
    throw new Error(
      "Playwright não encontrado. Instale fora do repositório:\n" +
      "  npm install --prefix /tmp/ares-ferramentas playwright@1.66.1\n" +
      "  /tmp/ares-ferramentas/node_modules/.bin/playwright install chromium\n" +
      "e rode com ARES_FERRAMENTAS=/tmp/ares-ferramentas");
  }
  return import(pathToFileURL(entrada).href);
}

function vigiar(pagina, rotulo) {
  const vigia = { errosJs: [], errosConsole: [], pedidos: [] };
  pagina.on("pageerror", erro => vigia.errosJs.push(String(erro)));
  pagina.on("console", msg => {
    /* "Failed to load resource" é rede (fonte/API fora do ar ou cortada
       de propósito no teste), não erro de código: não conta. */
    if (msg.type() === "error" &&
        !msg.text().startsWith("Failed to load resource")) {
      vigia.errosConsole.push(msg.text());
    }
  });
  pagina.on("request", pedido => vigia.pedidos.push(pedido.url()));
  vigia.conferir = () => {
    ok(vigia.errosJs.length === 0,
       `${rotulo}: nenhum erro de JavaScript` +
       (vigia.errosJs.length ? ` — ${vigia.errosJs.join(" | ")}` : ""));
  };
  return vigia;
}

async function testeNavegador() {
  const { chromium } = await importarPlaywright();
  const { servidor, pedidos, url } = await servir(0);
  const navegador = await chromium.launch({
    args: ["--no-sandbox"],
    ...(process.env.ARES_CHROMIUM_PATH
        ? { executablePath: process.env.ARES_CHROMIUM_PATH } : {}),
  });
  try {
    /* ---- 1) modo-site: no navegador, só a tela de baixar ---- */
    console.log("== Navegador: tela de baixar (modo-site) ==");
    /* serviceWorkers bloqueado de propósito: o service worker pré-guarda
       dados.json e bibliotecas no cache ao instalar (comportamento
       conhecido e desejado para o app abrir offline). Bloqueando, o que
       se mede aqui é o que a PÁGINA busca — que tem de ser nada de dados. */
    const contextoSite = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      locale: "pt-BR", timezoneId: "America/Sao_Paulo",
      serviceWorkers: "block",
    });
    const paginaSite = await contextoSite.newPage();
    const vigiaSite = vigiar(paginaSite, "modo-site");
    pedidos.length = 0;
    await paginaSite.goto(url, { waitUntil: "load" });
    await paginaSite.waitForTimeout(1500);

    ok(await paginaSite.evaluate(() =>
         document.documentElement.classList.contains("modo-site")),
       "html está em modo-site");
    ok(await paginaSite.locator("#porta").isVisible(),
       "tela de baixar (#porta) visível");
    ok(!(await paginaSite.locator(".wrap").isVisible()),
       "conteúdo do painel (.wrap) escondido");
    ok(!(await paginaSite.locator(".hub-barra").isVisible()),
       "barra do hub escondida na tela de baixar");
    ok((await paginaSite.locator("#porta .chamada").innerText())
         .toLowerCase().includes("vive no aplicativo"),
       "frase da porta presente");
    ok(await paginaSite.locator("#btn-baixar").isVisible(),
       "botão Baixar visível");

    const buscados = pedidos.slice();
    console.log(`  pedidos ao servidor local: ${buscados.join(", ")}`);
    for (const proibido of ["/app.js", "/dados.json", "/astronomy.browser.min.js",
                            "/qrcode.min.js", "/three.min.js",
                            "/estrelas.js", "/espaco3d.js", "/aba-agora.js",
                            "/aba-dinheiro.js", "/aba-brasil.js", "/aba-ceu.js",
                            "/aba-espaco.js", "/aba-cultura.js",
                            "/aba-biblioteca.js", "/aba-curiosidades.js",
                            "/aba-utilidades.js", "/catalogo-busca.js"]) {
      ok(!buscados.includes(proibido),
         `modo-site não busca ${proibido.slice(1)}`);
    }
    ok(!buscados.some(p => p.startsWith("/extra-")),
       "modo-site não busca módulo extra nenhum");
    const externos = vigiaSite.pedidos
      .map(u => new URL(u))
      .filter(u => u.hostname !== "127.0.0.1")
      .map(u => u.hostname);
    /* Externos permitidos na porta, lista fechada e consciente:
       Google Fonts (tipografia), Umami (contagem de visitas sem
       cookies, decisão do dono) e Sentry (só erro; o bundle e o
       envio só acontecem se um erro ocorrer). Qualquer outro host
       aqui é regressão: a tela de baixar não busca dados do painel. */
    const externosPermitidos = new Set([
      "fonts.googleapis.com", "fonts.gstatic.com",
      "cloud.umami.is", "gateway.umami.is",
      "js.sentry-cdn.com", "browser.sentry-cdn.com",
      "o4512640332201984.ingest.us.sentry.io",
    ]);
    const externosInesperados = [...new Set(externos)].filter(
      h => !externosPermitidos.has(h));
    ok(externosInesperados.length === 0,
       "modo-site só fala com fontes, Umami e Sentry lá fora" +
       (externosInesperados.length
          ? ` — inesperado: ${externosInesperados.join(", ")}` : ""));

    await paginaSite.locator("#btn-baixar").click();
    await paginaSite.waitForTimeout(300);
    ok((await paginaSite.locator("#porta-aviso").innerText()).length > 0,
       "clicar em Baixar sem convite de instalação mostra o aviso");
    vigiaSite.conferir();
    ok(vigiaSite.errosConsole.length === 0,
       "modo-site: nenhum erro de console" +
       (vigiaSite.errosConsole.length
          ? ` — ${vigiaSite.errosConsole.join(" | ")}` : ""));
    await contextoSite.close();

    /* ---- 2) modo-app: app instalado, Hub + Olympus + 8 abas ---- */
    console.log("== Navegador: app instalado (modo-app), Hub e os 10 painéis ==");
    const contextoApp = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      locale: "pt-BR", timezoneId: "America/Sao_Paulo",
      serviceWorkers: "block",
    });
    /* Simula o app instalado: o painel decide pelo matchMedia de
       display-mode; aqui só essas consultas respondem "sim", todo o
       resto (movimento reduzido etc.) continua sendo o de verdade. */
    await contextoApp.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = consulta =>
        consulta.includes("display-mode")
          ? { matches: consulta.includes("standalone"), media: consulta,
              addEventListener() {}, removeEventListener() {},
              addListener() {}, removeListener() {} }
          : original(consulta);
    });
    /* Rede externa cortada: o teste tem de passar offline e igual sempre.
       Cada card trata a própria falha; o que se confere é que nenhuma
       aba quebra o JavaScript. */
    let externosCortados = 0;
    await contextoApp.route("**/*", rota => {
      if (new URL(rota.request().url()).hostname === "127.0.0.1") {
        rota.continue();
      } else {
        externosCortados++;
        rota.abort();
      }
    });
    const paginaApp = await contextoApp.newPage();
    const vigiaApp = vigiar(paginaApp, "modo-app");
    pedidos.length = 0;
    await paginaApp.goto(url, { waitUntil: "load" });
    await paginaApp.waitForTimeout(1000);

    ok(await paginaApp.evaluate(() =>
         document.documentElement.classList.contains("modo-app")),
       "html está em modo-app");
    ok(!(await paginaApp.locator("#porta").isVisible()),
       "tela de baixar escondida no app");
    ok(await paginaApp.locator(".wrap").isVisible(),
       "conteúdo do painel visível no app");

    /* Hub é a tela grande inicial e não baixa módulo nenhum */
    ok(await paginaApp.locator("#painel-hub").isVisible() &&
       !(await paginaApp.locator("#painel-olympus").isVisible()),
       "Hub visível ao abrir o app; aba Olympus escondida");
    ok(pedidos.includes("/app.js") &&
       !vigiaApp.pedidos.some(u => u.includes("fonts.googleapis.com")),
       "modo-app busca app.js e NÃO busca as fontes da tela de baixar");
    ok((await paginaApp.locator("#hub-atual").innerText()).trim().toLowerCase() === "hub",
       "indicador da barra inferior mostra Hub");
    const modulosNaAbertura = pedidos.filter(p =>
      p.startsWith("/aba-") || p.startsWith("/extra-") ||
      p === "/catalogo-busca.js");
    ok(modulosNaAbertura.length === 0 && !pedidos.includes("/dados.json"),
       "abrir no hub não baixa módulo de aba/extra, catálogo nem dados.json" +
       (modulosNaAbertura.length ? ` — baixou: ${modulosNaAbertura.join(", ")}` : ""));

    /* porta da área admin mora na aba Olympus (botão inferior esquerdo),
       não no Hub; abrir o app NÃO fala com esse domínio */
    ok(!(await paginaApp.locator("#olympus-admin").isVisible()),
       "porta do admin não aparece no Hub");
    await paginaApp.locator("#hub-inicio").click();
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#painel-olympus").isVisible() &&
       (await paginaApp.locator("#hub-atual").innerText()).trim().toLowerCase() === "olympus" &&
       (await paginaApp.locator("#hub-inicio").getAttribute("aria-label")) ===
         "Voltar ao Hub",
       "botão ⛧ Olympus abre a aba Olympus; indicador e aria-label acompanham");
    const portaAdmin = paginaApp.locator("#olympus-admin .admin-entrar");
    ok(await portaAdmin.isVisible() &&
       (await portaAdmin.getAttribute("href")) ===
         "https://olympus-admin.crowares.workers.dev/" &&
       (await portaAdmin.getAttribute("target")) === "_blank" &&
       ((await portaAdmin.getAttribute("rel")) || "").includes("noopener"),
       "porta do admin visível na aba Olympus: Worker privado, aba nova, noopener");
    ok(!vigiaApp.pedidos.some(u => u.includes("olympus-admin")),
       "abrir o app não busca nada no domínio do admin");
    await paginaApp.locator("#hub-inicio").click();
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#painel-hub").isVisible() &&
       (await paginaApp.locator("#hub-inicio").getAttribute("aria-label")) ===
         "Abrir a aba Olympus",
       "já no Olympus, o botão esquerdo volta ao Hub");
    const fonteHub = await paginaApp.evaluate(() =>
      getComputedStyle(document.querySelector(".hero-nome")).fontFamily);
    ok(fonteHub.includes("system-ui") && !/Cinzel|Inter/.test(fonteHub),
       `hub na fonte do sistema (${fonteHub.split(",")[0]})`);

    for (const categoria of CATEGORIAS) {
      if (categoria !== "hub") {
        /* navegação pelo hub: abre a gaveta e escolhe a aba */
        await paginaApp.locator("#hub-abrir").click();
        await paginaApp.waitForTimeout(350);
        ok(await paginaApp.locator("#hub-gaveta").isVisible() &&
           (await paginaApp.locator("#hub-abrir")
              .getAttribute("aria-expanded")) === "true",
           `gaveta do hub abre antes de ir para ${categoria}`);
        await paginaApp.locator(`#aba-${categoria}`).click();
        /* Espaço pinta os planetas e segura a thread: espera a gaveta
           sumir de verdade, com folga, em vez de tempo fixo */
        const fechou = await paginaApp.locator("#hub-gaveta")
          .waitFor({ state: "hidden", timeout: 8000 })
          .then(() => true, () => false);
        ok(fechou, `gaveta fecha ao escolher ${categoria}`);
      }
      /* Espaço carrega three.js + cena 3D: dá mais tempo para assentar. */
      await paginaApp.waitForTimeout(categoria === "espaco" ? 3000 : 700);
      const estado = await paginaApp.evaluate(cat => ({
        selecionada: document.getElementById(`aba-${cat}`)
                       .getAttribute("aria-selected"),
        painelVisivel: !document.getElementById(`painel-${cat}`).hidden,
        outrosEscondidos: [...document.querySelectorAll(".categoria")]
          .filter(s => s.dataset.categoria !== cat)
          .every(s => s.hidden),
      }), categoria);
      ok(estado.selecionada === "true" && estado.painelVisivel &&
         estado.outrosEscondidos,
         `aba ${categoria}: selecionada, painel visível, demais escondidos`);
      if (vigiaApp.errosJs.length) break;
    }

    /* voltar para uma aba já aberta não refaz a busca do robô */
    const buscasDados = pedidos.filter(p => p === "/dados.json").length;
    ok(buscasDados === 1,
       `dados.json buscado uma única vez no passeio pelas abas (${buscasDados})`);
    await paginaApp.locator("#hub-abrir").click();
    await paginaApp.waitForTimeout(350);
    await paginaApp.locator("#aba-agora").click();
    await paginaApp.waitForTimeout(500);
    ok(pedidos.filter(p => p === "/dados.json").length === buscasDados,
       "voltar à aba Agora não busca dados.json de novo");
    ok((await paginaApp.locator("#hub-atual").innerText()).toLowerCase().includes("agora"),
       "indicador da barra inferior mostra a aba atual (Agora)");

    /* teclado: seta direita anda de aba dentro da gaveta; Esc fecha
       e devolve o foco ao botão que abriu */
    await paginaApp.locator("#hub-abrir").click();
    await paginaApp.waitForTimeout(350);
    await paginaApp.locator("#aba-agora").focus();
    await paginaApp.keyboard.press("ArrowRight");
    await paginaApp.waitForTimeout(300);
    ok(await paginaApp.evaluate(() =>
         document.getElementById("aba-dinheiro")
           .getAttribute("aria-selected") === "true"),
       "seta direita no teclado troca de aba");
    await paginaApp.keyboard.press("Escape");
    await paginaApp.waitForTimeout(450);
    ok(!(await paginaApp.locator("#hub-gaveta").isVisible()) &&
       (await paginaApp.locator("#hub-abrir")
          .getAttribute("aria-expanded")) === "false" &&
       await paginaApp.evaluate(() =>
         document.activeElement && document.activeElement.id === "hub-abrir"),
       "Esc fecha a gaveta e devolve o foco ao botão Abas");

    /* botão esquerdo: de outra aba vai ao Olympus; de novo, volta ao Hub */
    await paginaApp.locator("#hub-inicio").click();
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#painel-olympus").isVisible(),
       "botão ⛧ Olympus da barra abre a aba Olympus");
    await paginaApp.locator("#hub-inicio").click();
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#painel-hub").isVisible(),
       "segundo toque no botão esquerdo volta ao Hub");

    /* ---- lote 1: busca, prévia/expansão, favoritos, ajustes ---- */
    console.log("== Navegador: lote 1 (busca, prévias, favoritos, ajustes) ==");
    const infoCard = (aba, titulo) => paginaApp.evaluate(([a, t]) => {
      const secao = document.querySelector(
        `.categoria[data-categoria="${a}"]`);
      const card = [...secao.querySelectorAll(".card")].find(c => {
        const rotulo = c.querySelector(
          ":scope > .card-topo > .label, :scope > .label");
        return rotulo && rotulo.textContent.trim() === t;
      });
      if (!card) return null;
      const alternar = card.querySelector(".card-alternar");
      return {
        recolhivel: card.classList.contains("recolhivel"),
        expandido: card.classList.contains("expandido"),
        destacado: card.classList.contains("destacado"),
        aria: alternar ? alternar.getAttribute("aria-expanded") : null,
        estrela: !!card.querySelector(".card-estrela"),
      };
    }, [aba, titulo]);
    const clicarNoCard = (aba, titulo, seletor) =>
      paginaApp.evaluate(([a, t, sel]) => {
        const secao = document.querySelector(
          `.categoria[data-categoria="${a}"]`);
        const card = [...secao.querySelectorAll(".card")].find(c => {
          const rotulo = c.querySelector(
            ":scope > .card-topo > .label, :scope > .label");
          return rotulo && rotulo.textContent.trim() === t;
        });
        const alvo = card && card.querySelector(sel);
        if (alvo) alvo.click();
        return !!alvo;
      }, [aba, titulo, seletor]);
    const irParaAba = async categoria => {
      await paginaApp.locator("#hub-abrir").click();
      await paginaApp.waitForTimeout(350);
      await paginaApp.locator(`#aba-${categoria}`).click();
      await paginaApp.locator("#hub-gaveta")
        .waitFor({ state: "hidden", timeout: 8000 }).catch(() => {});
      await paginaApp.waitForTimeout(600);
    };

    ok(await paginaApp.locator("#hub-favoritos").isVisible() &&
       await paginaApp.locator("#hub-ajustes").isVisible() &&
       await paginaApp.locator("#hub-busca").isVisible(),
       "hub mostra Meus cards, ajustes e botão de busca");
    ok(!pedidos.includes("/catalogo-busca.js"),
       "catálogo de busca não baixou antes de abrir a busca");

    /* busca: abre, baixa o catálogo, acha sem acento, navega e expande */
    await paginaApp.locator("#hub-busca").click();
    await paginaApp.waitForTimeout(500);
    ok(await paginaApp.locator("#busca-caixa").isVisible() &&
       pedidos.includes("/catalogo-busca.js"),
       "abrir a busca baixa o catálogo preguiçoso");
    await paginaApp.locator("#busca-entrada").fill("conversor rapido");
    await paginaApp.waitForTimeout(300);
    const primeiroResultado = paginaApp.locator(".busca-item").first();
    ok((await primeiroResultado.innerText()).includes("Conversor rápido"),
       "busca por 'conversor rapido' (sem acento) acha o Conversor rápido");
    await primeiroResultado.click();
    await paginaApp.waitForTimeout(900);
    let info = await infoCard("dinheiro", "Conversor rápido");
    ok(await paginaApp.locator("#painel-dinheiro").isVisible() &&
       info && info.expandido && info.aria === "true" &&
       await paginaApp.locator("#conv-valor").isVisible(),
       "resultado da busca navega à aba e abre o card expandido");

    /* prévia em Dinheiro: recolhe (controles somem), teclado expande */
    await clicarNoCard("dinheiro", "Conversor rápido", ".card-alternar");
    await paginaApp.waitForTimeout(400);
    info = await infoCard("dinheiro", "Conversor rápido");
    ok(info && !info.expandido && info.aria === "false" &&
       !(await paginaApp.locator("#conv-valor").isVisible()) &&
       await paginaApp.locator("#conv-resultado").isVisible(),
       "prévia recolhida: controles somem, resultado continua visível");
    await paginaApp.evaluate(() => {
      const secao = document.querySelector(
        '.categoria[data-categoria="dinheiro"]');
      const card = [...secao.querySelectorAll(".card")].find(c =>
        c.querySelector(":scope > .card-topo > .label")
          .textContent.trim() === "Conversor rápido");
      card.querySelector(".card-alternar").focus();
    });
    await paginaApp.keyboard.press("Enter");
    await paginaApp.waitForTimeout(400);
    info = await infoCard("dinheiro", "Conversor rápido");
    ok(info && info.expandido && info.aria === "true",
       "teclado (Enter no botão) expande o card");

    /* favoritos: estrela fixa, hub lista, reordena, chip navega */
    await clicarNoCard("dinheiro", "Bitcoin", ".card-estrela");
    await clicarNoCard("dinheiro", "Euro", ".card-estrela");
    await irParaAba("hub");
    let ordemFav = await paginaApp.locator(".fav-ir").allInnerTexts();
    ok(ordemFav.length === 2 && ordemFav[0].includes("Bitcoin") &&
       ordemFav[1].includes("Euro"),
       "Meus cards lista os favoritos na ordem fixada");
    await paginaApp.locator('.fav-mini[data-acao="descer"]').first().click();
    await paginaApp.waitForTimeout(300);
    ordemFav = await paginaApp.locator(".fav-ir").allInnerTexts();
    ok(ordemFav[0].includes("Euro") && ordemFav[1].includes("Bitcoin"),
       "botão descer reordena os favoritos");
    await paginaApp.locator(".fav-ir", { hasText: "Bitcoin" }).click();
    await paginaApp.waitForTimeout(900);
    info = await infoCard("dinheiro", "Bitcoin");
    ok(await paginaApp.locator("#painel-dinheiro").isVisible() &&
       info && info.destacado && info.estrela,
       "chip de favorito navega à aba e destaca o card");

    /* prévia em Brasil (ferramenta), Cultura (lista) e Utilidades (QR) */
    await irParaAba("brasil");
    info = await infoCard("brasil", "Consulta de CEP");
    ok(info && info.recolhivel && !info.expandido &&
       !(await paginaApp.locator("#cep-input").isVisible()),
       "Brasil: Consulta de CEP nasce em prévia, campo escondido");
    await clicarNoCard("brasil", "Consulta de CEP", ".card-alternar");
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#cep-input").isVisible(),
       "Brasil: expandir mostra o campo de CEP");
    await irParaAba("cultura");
    info = await infoCard("cultura", "Animes da temporada");
    ok(info && info.recolhivel && !info.expandido,
       "Cultura: Animes nasce em prévia (lista cortada)");
    await clicarNoCard("cultura", "Animes da temporada", ".card-alternar");
    await paginaApp.waitForTimeout(400);
    info = await infoCard("cultura", "Animes da temporada");
    ok(info && info.expandido, "Cultura: expandir abre a lista completa");
    await irParaAba("utilidades");
    info = await infoCard("utilidades", "Gerador de QR Code");
    ok(info && info.recolhivel && !info.expandido &&
       !(await paginaApp.locator("#qr-texto").isVisible()),
       "Utilidades: QR nasce em prévia com botão Abrir");
    await clicarNoCard("utilidades", "Gerador de QR Code", ".card-alternar");
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#qr-texto").isVisible(),
       "Utilidades: Abrir mostra a ferramenta de QR");

    /* enxugamento: nenhum módulo extra/Biblioteca é pedido */
    const extrasPedidos = pedidos.filter(p => p.startsWith("/extra-") ||
      p === "/aba-biblioteca.js");
    ok(extrasPedidos.length === 0,
       `nenhum módulo dos lotes/Biblioteca pedido (${extrasPedidos.length})`);

    /* ajustes: tema, fonte, movimento, alvos — e persistência */
    await irParaAba("hub");
    await paginaApp.locator('[data-tema-opcao="claro"]').click();
    await paginaApp.evaluate(() => {
      const faixa = document.getElementById("ajuste-fonte");
      faixa.value = "120";
      faixa.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await paginaApp.locator("#ajuste-movimento").check();
    await paginaApp.locator("#ajuste-alvos").check();
    const estadoAjustes = await paginaApp.evaluate(() => ({
      tema: document.documentElement.dataset.tema,
      escala: document.documentElement.style.getPropertyValue("--escala"),
      semMovimento: document.documentElement.classList.contains("sem-movimento"),
      alvos: document.documentElement.classList.contains("alvos-grandes"),
      salvo: JSON.parse(localStorage.getItem("ares-ajustes") || "{}"),
    }));
    ok(estadoAjustes.tema === "claro" && estadoAjustes.escala === "1.2" &&
       estadoAjustes.semMovimento && estadoAjustes.alvos &&
       estadoAjustes.salvo.tema === "claro" && estadoAjustes.salvo.fonte === 120,
       "ajustes aplicam (tema claro, fonte 120%, movimento, alvos) e salvam");
    await paginaApp.locator('[data-tema-opcao="escuro"]').click();
    await paginaApp.locator("#ajuste-movimento").uncheck();
    await paginaApp.locator("#ajuste-alvos").uncheck();

    /* atalhos do ícone: ?atalho=qr e ?atalho=busca */
    const paginaAtalho = await contextoApp.newPage();
    await paginaAtalho.goto(url + "?atalho=qr", { waitUntil: "load" });
    const atalhoQr = await paginaAtalho.waitForFunction(() => {
      const painel = document.getElementById("painel-utilidades");
      const card = [...painel.querySelectorAll(".card")].find(c => {
        const rotulo = c.querySelector(
          ":scope > .card-topo > .label, :scope > .label");
        return rotulo && rotulo.textContent.trim() === "Gerador de QR Code";
      });
      return !painel.hidden && card && card.classList.contains("expandido");
    }, null, { timeout: 8000 }).then(() => true, () => false);
    ok(atalhoQr, "atalho ?atalho=qr abre Utilidades com o QR expandido");
    await paginaAtalho.goto(url + "?atalho=busca", { waitUntil: "load" });
    await paginaAtalho.waitForTimeout(700);
    ok(await paginaAtalho.locator("#busca-caixa").isVisible(),
       "atalho ?atalho=busca abre a busca");
    await paginaAtalho.close();

    console.log(`  pedidos externos cortados de propósito: ${externosCortados}`);
    vigiaApp.conferir();
    if (vigiaApp.errosConsole.length) {
      aviso(`modo-app: erros de console (não derrubam o teste): ` +
            vigiaApp.errosConsole.slice(0, 5).join(" | "));
    }
    await contextoApp.close();
  } finally {
    await navegador.close();
    servidor.close();
  }
}

/* --------------------------------------------------------- Lighthouse */
/* Orçamento pensado para NÃO quebrar por métrica instável:
   - performance oscila com a máquina do runner: só falha abaixo de 50
     (regressão catastrófica), avisa abaixo de 80;
   - acessibilidade e boas práticas são estáveis e são promessa do
     painel: falham abaixo de 85 / 75, avisam abaixo de 95 / 90;
   - SEO é só aviso, sempre: o Ares é noindex de propósito (o conteúdo
     vive no app instalado), então a nota de SEO nasce baixa por decisão,
     não por defeito.
   A nota medida é a da tela de baixar, que é o que um visitante (e o
   Lighthouse, sem app instalado) enxerga. */
const ORCAMENTO = {
  performance:       { falhaAbaixoDe: 0.50, avisaAbaixoDe: 0.80 },
  accessibility:     { falhaAbaixoDe: 0.85, avisaAbaixoDe: 0.95 },
  "best-practices":  { falhaAbaixoDe: 0.75, avisaAbaixoDe: 0.90 },
  seo:               { falhaAbaixoDe: 0.00, avisaAbaixoDe: 1.01 },
};

function testeLighthouse(arquivo) {
  console.log("== Lighthouse: orçamento de notas ==");
  if (!arquivo || !existsSync(arquivo)) {
    aviso("relatório do Lighthouse não foi gerado; orçamento não conferido " +
          "(falha suave: instabilidade da ferramenta não derruba o teste)");
    return;
  }
  const relatorio = JSON.parse(readFileSync(arquivo, "utf8"));
  for (const [categoria, limites] of Object.entries(ORCAMENTO)) {
    const nota = relatorio.categories?.[categoria]?.score;
    if (typeof nota !== "number") {
      aviso(`Lighthouse sem nota de ${categoria}; categoria ignorada`);
      continue;
    }
    const pontos = Math.round(nota * 100);
    if (nota < limites.falhaAbaixoDe) {
      ok(false, `Lighthouse ${categoria}: ${pontos} ` +
                `(mínimo ${Math.round(limites.falhaAbaixoDe * 100)})`);
    } else if (nota < limites.avisaAbaixoDe) {
      aviso(categoria === "seo"
        ? `Lighthouse seo: ${pontos} (só aviso: o Ares é noindex de propósito)`
        : `Lighthouse ${categoria}: ${pontos} ` +
          `(meta ${Math.round(limites.avisaAbaixoDe * 100)})`);
    } else {
      ok(true, `Lighthouse ${categoria}: ${pontos}`);
    }
  }
}

/* ---------------------------------------------------------------- main */
const modo = process.argv[2] || "--sintaxe";
try {
  if (modo === "--sintaxe") testeSintaxe();
  else if (modo === "--navegador") await testeNavegador();
  else if (modo === "--lighthouse") testeLighthouse(process.argv[3]);
  else if (modo === "--servir") {
    const { url } = await servir(Number(process.argv[3] || 4173));
    console.log(`servindo o Ares em ${url} (Ctrl+C para parar)`);
    await new Promise(() => {}); /* fica no ar até ser encerrado */
  } else {
    console.error(`modo desconhecido: ${modo}`);
    process.exit(2);
  }
} catch (erro) {
  console.error(`ERRO: ${erro.message || erro}`);
  process.exit(1);
}
if (falhas) {
  console.log(`\n${falhas} conferência(s) falharam.`);
  process.exit(1);
}
console.log("\nTudo certo.");
