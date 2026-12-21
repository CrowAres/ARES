#!/usr/bin/env node
/* Testes automáticos do Ares — sem dependências próprias.
 *
 * Modos:
 *   node scripts/testar.mjs --sintaxe      sintaxe de todos os JS do painel
 *                                          (arquivos .js + scripts inline do
 *                                          index.html) e sanidade dos JSON.
 *   node scripts/testar.mjs --navegador    abre a página servida localmente num
 *                                          Chromium de verdade (Playwright):
 *                                          tela de baixar (modo-site, zero
 *                                          busca de dados), o hub Olympus
 *                                          abrindo sem baixar módulo e as
 *                                          10 abas no modo-app, sem erro.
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

const RAIZ = dirname(dirname(fileURLToPath(import.meta.url)));
const CATEGORIAS = ["olympus", "agora", "dinheiro", "brasil", "ceu", "espaco",
                    "cultura", "biblioteca", "curiosidades", "utilidades"];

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
  ok(indice >= 3, `scripts inline encontrados no index.html (${indice})`);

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
  ok(html.includes('id="hub-admin"') &&
     html.includes('href="https://olympus-admin.crowares.workers.dev/"') &&
     html.includes('target="_blank" rel="noopener noreferrer"'),
     "porta do admin: link para o Worker privado, aba nova, noopener");
  ok(!/connect-src[^"]*olympus-admin/.test(html),
     "porta do admin não busca nada: domínio fora do connect-src da CSP");
  ok(!html.includes('id="hub-conversa"') && !html.includes("Em breve"),
     "placeholders antigos do hub saíram (sem promessa vazia)");

  /* fonte das palavras do aplicativo: pilha do sistema (--fonte).
     Cinzel/Cormorant só na tela de baixar (#porta, design aprovado) —
     a logo ARES é imagem; o leitor de livros mora em aba-biblioteca.js. */
  ok(html.includes("--fonte: system-ui, -apple-system") &&
     html.includes("font-family: var(--fonte);"),
     "aplicativo usa a fonte do sistema (--fonte)");
  const cssAplicativo = html.split("/* porta de entrada")[0];
  ok(!/font-family:\s*(Cinzel|"Cormorant|Inter)/.test(cssAplicativo),
     "hub/abas/cards sem Cinzel, Cormorant ou Inter (só --fonte)");

  const dados = JSON.parse(readFileSync(join(RAIZ, "dados.json"), "utf8"));
  for (const chave of ["atualizado_em", "cotacoes", "noticias", "asteroides",
                       "pessoas_espaco", "megasena", "co2", "musicas",
                       "animes", "formula1", "palavra_dia", "bolsas", "combustiveis",
                       "loterias", "alertas_inmet", "queimadas", "satelites",
                       "exoplaneta", "cometas", "vulcoes", "populacao",
                       "jogos_gratis"]) {
    ok(chave in dados, `dados.json tem a chave "${chave}"`);
  }
  const manifesto = JSON.parse(
    readFileSync(join(RAIZ, "manifest.webmanifest"), "utf8"));
  ok(manifesto.display === "standalone" && Array.isArray(manifesto.icons) &&
     manifesto.icons.length >= 2,
     "manifest.webmanifest: display standalone e ícones presentes");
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
    for (const proibido of ["/dados.json", "/astronomy.browser.min.js",
                            "/qrcode.min.js", "/three.min.js",
                            "/estrelas.js", "/espaco3d.js", "/aba-agora.js",
                            "/aba-dinheiro.js", "/aba-brasil.js", "/aba-ceu.js",
                            "/aba-espaco.js", "/aba-cultura.js",
                            "/aba-biblioteca.js", "/aba-curiosidades.js",
                            "/aba-utilidades.js"]) {
      ok(!buscados.includes(proibido),
         `modo-site não busca ${proibido.slice(1)}`);
    }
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

    /* ---- 2) modo-app: app instalado, as 9 abas ---- */
    console.log("== Navegador: app instalado (modo-app), hub e as 10 abas ==");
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

    /* hub Olympus é a tela inicial e não baixa módulo nenhum */
    ok(await paginaApp.locator("#painel-olympus").isVisible(),
       "hub Olympus visível ao abrir o app");
    ok((await paginaApp.locator("#hub-atual").innerText()).toLowerCase().includes("olympus"),
       "indicador da barra inferior mostra Olympus");
    const modulosNaAbertura = pedidos.filter(p => p.startsWith("/aba-"));
    ok(modulosNaAbertura.length === 0 && !pedidos.includes("/dados.json"),
       "abrir no hub não baixa módulo de aba nem dados.json" +
       (modulosNaAbertura.length ? ` — baixou: ${modulosNaAbertura.join(", ")}` : ""));

    /* porta da área admin: link visível para o Worker privado, em aba
       nova, e abrir o hub NÃO fala com esse domínio (só o clique leva) */
    const portaAdmin = paginaApp.locator("#hub-admin .admin-entrar");
    ok(await portaAdmin.isVisible() &&
       (await portaAdmin.getAttribute("href")) ===
         "https://olympus-admin.crowares.workers.dev/" &&
       (await portaAdmin.getAttribute("target")) === "_blank" &&
       ((await portaAdmin.getAttribute("rel")) || "").includes("noopener"),
       "porta do admin visível no hub: Worker privado, aba nova, noopener");
    ok(!vigiaApp.pedidos.some(u => u.includes("olympus-admin")),
       "abrir o hub não busca nada no domínio do admin");
    const fonteHub = await paginaApp.evaluate(() =>
      getComputedStyle(document.querySelector(".olympus-nome")).fontFamily);
    ok(fonteHub.includes("system-ui") && !/Cinzel|Inter/.test(fonteHub),
       `hub na fonte do sistema (${fonteHub.split(",")[0]})`);

    for (const categoria of CATEGORIAS) {
      if (categoria !== "olympus") {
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

    /* voltar ao hub pelo botão Olympus da barra inferior */
    await paginaApp.locator("#hub-inicio").click();
    await paginaApp.waitForTimeout(400);
    ok(await paginaApp.locator("#painel-olympus").isVisible(),
       "botão Olympus da barra volta ao hub");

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
