/* Ares — aplicativo (só roda dentro do app instalado; na tela de
   baixar este arquivo nem é buscado — quem chama é o porta.js).
   Extraído do index.html em 22/12/2026 (Engenheiro). */
/* Segurança: o conteúdo (e todas as chamadas de API) só inicia dentro
   do app instalado. Na tela de baixar, nada é buscado. */
if (document.documentElement.classList.contains("modo-app")) {
/* Bibliotecas embutidas no próprio repositório (sem CDN de terceiros):
   Astronomy Engine 2.1.19 e QRCode.js 1.0.0. Carregam só na aba que usa
   (Espaço e Utilidades), via carregarBiblioteca() abaixo. */
const $ = id => document.getElementById(id);
/* esc(): neutraliza HTML vindo de fora. urlSegura(): só http/https. */
const esc = s => String(s ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const urlSegura = u => {
  try {
    const x = new URL(String(u ?? ""), location.href);
    return (x.protocol === "http:" || x.protocol === "https:") ? x.href : "#";
  } catch (e) { return "#"; }
};
const brl = v => v == null || isNaN(v) ? "—" :
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const taxas = { BRL: 1, USD: null, EUR: null, GBP: null };

/* ================================================================
   Abas com carregamento preguiçoso: cada categoria registra seus
   inicializadores com registrar(); eles só rodam na primeira
   abertura da aba. Trocar de aba e voltar não refaz nenhuma busca.
   ================================================================ */
let abaAtiva = "hub";
const categoriasAbertas = new Set();
const inicializadores = {};
function registrar(categoria, fn) {
  (inicializadores[categoria] = inicializadores[categoria] || []).push(fn);
}
const bibliotecas = {};
function carregarBiblioteca(src) {
  if (!bibliotecas[src]) {
    bibliotecas[src] = new Promise(resolve => {
      const el = document.createElement("script");
      el.src = src; el.async = false;
      el.onload = () => resolve(true);
      el.onerror = () => resolve(false);
      document.head.appendChild(el);
    });
  }
  return bibliotecas[src];
}
/* Posição salva de visita anterior (arredondada, só neste aparelho):
   apenas lida aqui, sem buscar nada nem pedir localização. Os cards
   de localização carregam quando a aba deles é aberta. */
let posicaoAtual = null;
try {
  const salva = JSON.parse(localStorage.getItem("ares-posicao") || "null");
  if (salva && isFinite(salva.lat) && isFinite(salva.lon)) {
    posicaoAtual = { latitude: Math.round(salva.lat * 100) / 100,
                     longitude: Math.round(salva.lon * 100) / 100 };
  }
} catch (e) { /* sem armazenamento, sem problema */ }
function aplicarLocalizacao(categoria) {
  if (!posicaoAtual) return;
  const { latitude, longitude } = posicaoAtual;
  if (categoria === "ceu") {
    carregarUvChuva(latitude, longitude);
    
  } else if (categoria === "espaco") {
    carregarBiblioteca("astronomy.browser.min.js")
      .then(() => carregarPlanetas(latitude, longitude));
    if (window.AresEspaco3D) window.AresEspaco3D.atualizarLocalizacao();
  } else if (categoria === "brasil") {
    carregarDengue(latitude, longitude);
  }
  if (window.AresMapa) window.AresMapa.atualizarLocalizacao(latitude, longitude);
}
let desenharRelogioMundial = null;
function pausarVivos(exceto) {
  if (exceto !== "dinheiro" && window.AresCriptoVivo) window.AresCriptoVivo.pausar();
  if (exceto !== "ceu" && window.AresMapa) window.AresMapa.pausar("radar");
  if (exceto !== "curiosidades" && window.AresMapa) window.AresMapa.pausar("avioes");
  if (exceto !== "espaco" && window.AresEpic) window.AresEpic.pausar();
}
function abrirAba(categoria) {
  const primeiraVez = !categoriasAbertas.has(categoria);
  /* Umami: só o nome da aba, nada pessoal. */
  try { if (window.umami) window.umami.track("aba-" + categoria); } catch (e) {}
  pausarVivos(categoria);
  abaAtiva = categoria;
  document.querySelectorAll(".aba").forEach(botao => {
    const ativa = botao.dataset.categoria === categoria;
    botao.setAttribute("aria-selected", ativa ? "true" : "false");
    botao.tabIndex = ativa ? 0 : -1;
  });
  document.querySelectorAll(".categoria").forEach(secao => {
    secao.hidden = secao.dataset.categoria !== categoria;
  });
  /* hub: nome da aba atual na barra inferior + estado do botão Olympus */
  const botaoAtual = document.querySelector('.aba[data-categoria="' + categoria + '"]');
  const indicador = document.getElementById("hub-atual");
  if (indicador && botaoAtual) indicador.textContent = botaoAtual.dataset.nome || categoria;
  const inicio = document.getElementById("hub-inicio");
  if (inicio) {
    const noOlympus = categoria === "olympus";
    inicio.classList.toggle("ativo", noOlympus);
    /* já na aba Olympus, o mesmo botão volta ao Hub (alternância) */
    inicio.setAttribute("aria-label",
      noOlympus ? "Voltar ao Hub" : "Abrir a aba Olympus");
    if (noOlympus) inicio.setAttribute("aria-current", "page");
    else inicio.removeAttribute("aria-current");
  }
  if (primeiraVez) {
    categoriasAbertas.add(categoria);
    (inicializadores[categoria] || []).forEach(fn => {
      try {
        const r = fn();
        if (r && r.catch) r.catch(() => { /* cada card falha sozinho */ });
      } catch (e) { /* idem */ }
    });
    /* cards de localização de outras abas (planetas, dengue) só
       carregam agora que a aba deles foi aberta */
    if (categoria === "brasil" || categoria === "espaco") aplicarLocalizacao(categoria);
  } else if (categoria === "agora") {
    relogio();
  } else if (categoria === "utilidades" && desenharRelogioMundial) {
    desenharRelogioMundial();
  } else if (categoria === "espaco") {
    /* ISS retoma no próximo ciclo, sem refazer a busca ao voltar */
    agendarIss(10000);
    if (window.AresEspaco3D) window.AresEspaco3D.aoAbrirEspaco();
    if (window.AresEpic) window.AresEpic.retomar();
  } else if (categoria === "dinheiro") {
    if (window.AresCriptoVivo) window.AresCriptoVivo.retomar();
  } else if (categoria === "ceu") {
    if (window.AresMapa) window.AresMapa.retomar("radar");
  } else if (categoria === "curiosidades") {
    if (window.AresMapa) window.AresMapa.retomar("avioes");
  }
}
/* ---------- hub: gaveta de abas ----------
   Abre pela barra inferior, fecha ao escolher, no fundo, no Fechar
   ou com Esc; o foco entra na gaveta e volta para quem abriu. */
const hubGaveta = document.getElementById("hub-gaveta");
const hubFundo = document.getElementById("hub-fundo");
const hubAbrir = document.getElementById("hub-abrir");
let hubQuemAbriu = null;
function hubEstaAberta() { return hubGaveta && !hubGaveta.hidden; }
function abrirHub() {
  if (!hubGaveta || hubEstaAberta()) return;
  hubQuemAbriu = document.activeElement;
  hubGaveta.hidden = false;
  hubFundo.hidden = false;
  requestAnimationFrame(() => {
    hubGaveta.classList.add("aberta");
    hubFundo.classList.add("visivel");
  });
  hubAbrir.setAttribute("aria-expanded", "true");
  const atual = hubGaveta.querySelector('.aba[aria-selected="true"]');
  (atual || document.getElementById("hub-fechar")).focus();
}
function fecharHub(devolverFoco = true) {
  if (!hubGaveta || !hubEstaAberta()) return;
  hubGaveta.classList.remove("aberta");
  hubFundo.classList.remove("visivel");
  hubAbrir.setAttribute("aria-expanded", "false");
  const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(() => { hubGaveta.hidden = true; hubFundo.hidden = true; },
             reduz ? 0 : 300);
  if (devolverFoco) (hubQuemAbriu && hubQuemAbriu.focus ? hubQuemAbriu : hubAbrir).focus();
}
if (hubAbrir) hubAbrir.addEventListener("click", abrirHub);
const hubFechar = document.getElementById("hub-fechar");
if (hubFechar) hubFechar.addEventListener("click", () => fecharHub());
if (hubFundo) hubFundo.addEventListener("click", () => fecharHub());
const hubInicio = document.getElementById("hub-inicio");
if (hubInicio) hubInicio.addEventListener("click", () => {
  fecharHub(false);
  abrirAba(abaAtiva === "olympus" ? "hub" : "olympus");
  window.scrollTo({ top: 0, behavior: "smooth" });
});
document.addEventListener("keydown", evento => {
  if (evento.key === "Escape" && hubEstaAberta()) {
    evento.preventDefault();
    fecharHub();
  }
});
if (hubGaveta) hubGaveta.addEventListener("keydown", evento => {
  if (evento.key !== "Tab") return;
  /* foco preso na gaveta enquanto ela está aberta */
  const focaveis = Array.from(
    hubGaveta.querySelectorAll("button:not([disabled])"))
    .filter(el => el.tabIndex >= 0);
  if (!focaveis.length) return;
  const primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
  if (evento.shiftKey && document.activeElement === primeiro) {
    evento.preventDefault(); ultimo.focus();
  } else if (!evento.shiftKey && document.activeElement === ultimo) {
    evento.preventDefault(); primeiro.focus();
  }
});
document.querySelectorAll(".aba").forEach(botao => {
  botao.addEventListener("click", () => {
    abrirAba(botao.dataset.categoria);
    fecharHub(false);
    hubAbrir.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
});
document.querySelector(".abas").addEventListener("keydown", evento => {
  const botoes = Array.from(document.querySelectorAll(".aba"));
  const atual = botoes.indexOf(document.activeElement);
  if (atual < 0) return;
  let alvo = null;
  if (evento.key === "ArrowRight") alvo = botoes[(atual + 1) % botoes.length];
  else if (evento.key === "ArrowLeft") alvo = botoes[(atual - 1 + botoes.length) % botoes.length];
  else if (evento.key === "ArrowDown") alvo = botoes[Math.min(atual + 3, botoes.length - 1)];
  else if (evento.key === "ArrowUp") alvo = botoes[Math.max(atual - 3, 0)];
  else if (evento.key === "Home") alvo = botoes[0];
  else if (evento.key === "End") alvo = botoes[botoes.length - 1];
  if (alvo && alvo !== botoes[atual]) {
    evento.preventDefault(); alvo.focus(); abrirAba(alvo.dataset.categoria);
  }
});

/* ---------- relógio e frase ---------- */
function relogio() {
  const agora = new Date();
  $("hora").textContent = agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const t = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("data").textContent = t.charAt(0).toUpperCase() + t.slice(1);
}
let relogioTimer = null;
registrar("agora", () => {
  relogio();
  if (!relogioTimer) {
    relogioTimer = setInterval(() => { if (abaAtiva === "agora") relogio(); }, 30000);
  }
});

const frases = [
  "Comece onde você está. Use o que você tem. Faça o que você pode.",
  "Disciplina é escolher entre o que você quer agora e o que você quer de verdade.",
  "Pequenos progressos todos os dias viram grandes resultados.",
  "Quem tem um porquê enfrenta quase qualquer como.",
  "A melhor hora de começar foi ontem. A segunda melhor é agora.",
  "Não conte os dias. Faça os dias contarem.",
  "Feito é melhor que perfeito — mas feito com capricho é melhor ainda."
];
const diaDoAno = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 864e5);
registrar("curiosidades", () => {
  $("frase").textContent = frases[diaDoAno % frases.length];
});

/* ---------- lua (calculada no aparelho) ---------- */
registrar("agora", function lua() {
  const sinodico = 29.53058867;
  const referencia = Date.UTC(2000, 0, 6, 18, 14) / 864e5; // lua nova conhecida
  const idade = ((Date.now() / 864e5 - referencia) % sinodico + sinodico) % sinodico;
  const fases = [
    [1.85, "Lua nova"], [5.54, "Lua crescente"], [9.23, "Quarto crescente"],
    [12.92, "Gibosa crescente"], [16.61, "Lua cheia"], [20.30, "Gibosa minguante"],
    [23.99, "Quarto minguante"], [27.68, "Lua minguante"], [29.54, "Lua nova"]
  ];
  const fase = fases.find(f => idade < f[0])[1];
  const iluminacao = Math.round((1 - Math.cos(2 * Math.PI * idade / sinodico)) / 2 * 100);
  const diasCheia = Math.round((14.77 - idade + sinodico) % sinodico);
  $("lua").textContent = fase;
  /* fase desenhada: disco claro + sombra eliptica conforme a idade
     (hemisferio sul: crescente ilumina a esquerda) */
  const fracao = idade / sinodico, r = 26, cx = 31;
  const rx = Math.abs(Math.cos(2 * Math.PI * fracao)) * r;
  const crescente = fracao < 0.5;
  const sombraLado = crescente ? 1 : -1;
  const elipseCheia = (crescente && fracao > 0.25) || (!crescente && fracao < 0.75);
  $("lua-desenho").innerHTML =
    '<circle cx="31" cy="31" r="' + r + '" fill="rgba(255,255,255,.14)"/>' +
    '<path d="M31 ' + (31 - r) + ' A' + r + ' ' + r + ' 0 0 ' +
      (crescente ? 0 : 1) + ' 31 ' + (31 + r) + ' Z" fill="#f4f4f4"/>' +
    '<ellipse cx="31" cy="31" rx="' + rx.toFixed(1) + '" ry="' + r +
      '" fill="' + (elipseCheia ? "#f4f4f4" : "rgba(20,20,20,.92)") + '"/>' +
    '<circle cx="31" cy="31" r="' + r + '" fill="none" ' +
      'stroke="rgba(255,255,255,.35)"/>';
  $("lua-detalhe").textContent = iluminacao + "% iluminada · próxima lua cheia em " +
    (diasCheia === 0 ? "hoje" : diasCheia + (diasCheia === 1 ? " dia" : " dias"));
});

/* ---------- feriados ---------- */
registrar("agora", async () => {
  try {
    const ano = new Date().getFullYear();
    let lista = await (await fetch("https://brasilapi.com.br/api/feriados/v1/" + ano)).json();
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    let proximo = lista.map(f => ({ ...f, d: new Date(f.date + "T12:00:00") })).find(f => f.d >= hoje);
    if (!proximo) {
      lista = await (await fetch("https://brasilapi.com.br/api/feriados/v1/" + (ano + 1))).json();
      proximo = { ...lista[0], d: new Date(lista[0].date + "T12:00:00") };
    }
    const alvo = new Date(proximo.d); alvo.setHours(0, 0, 0, 0);
    const dias = Math.round((alvo - hoje) / 864e5);
    $("feriado").textContent = proximo.name;
    const destaque = $("feriado-dias");
    destaque.hidden = false;
    destaque.innerHTML = dias === 0 ? "<b>Hoje</b>"
      : dias === 1 ? "<b>Amanhã</b>"
      : "<b>" + dias + "</b> dias restantes";
    $("feriado-detalhe").textContent =
      proximo.d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  } catch (e) { $("feriado-detalhe").textContent = "Não consegui buscar os feriados agora."; }
});

/* ---------- cotações, conversor e gráfico ---------- */
function mostrarCotacoes(c) {
  taxas.USD = c.usd; taxas.EUR = c.eur; taxas.GBP = c.gbp;
  $("usd").textContent = brl(c.usd);
  $("eur").textContent = brl(c.eur);
  converter();
}
function converter() {
  const valor = parseFloat($("conv-valor").value);
  const de = taxas[$("conv-de").value], para = taxas[$("conv-para").value];
  if (isNaN(valor) || !de || !para) { $("conv-resultado").textContent = "—"; return; }
  const resultado = valor * de / para;
  $("conv-resultado").textContent = resultado.toLocaleString("pt-BR",
    { style: "currency", currency: $("conv-para").value });
}
registrar("dinheiro", () => {
  ["conv-valor", "conv-de", "conv-para"].forEach(id => $(id).addEventListener("input", converter));
});

let noticiasDoRobo = null;
/* dados.json (robô diário): buscado uma única vez, compartilhado entre
   as abas que usam (Dinheiro, Brasil, Céu e clima, Espaço, Cultura) e
   só quando a primeira delas é aberta. A aba Agora não usa o robô. */
let promessaRobo = null;
function buscarRobo() {
  if (!promessaRobo) {
    promessaRobo = (async () => {
      try {
        const robo = await (await fetch("dados.json", { cache: "no-store" })).json();
        if (robo.noticias && robo.noticias.length) noticiasDoRobo = robo.noticias;
        return robo;
      } catch (e) { return null; /* segue ao vivo */ }
    })();
  }
  return promessaRobo;
}
registrar("dinheiro", async () => {
  const robo = await buscarRobo();
  if (robo && robo.cotacoes) mostrarCotacoes(robo.cotacoes);
  try {
    const d = await (await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP")).json();
    mostrarCotacoes({ usd: d.rates.BRL, eur: d.rates.BRL / d.rates.EUR, gbp: d.rates.BRL / d.rates.GBP });
  } catch (e) { /* mantém os dados do robô */ }
});

/* ---------- cripto ---------- */
registrar("dinheiro", async () => {
  try {
    const d = await (await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin" +
      "&vs_currencies=brl&include_24hr_change=true")).json();
    const mostrar = (id, varId, moeda) => {
      $(id).textContent = brl(moeda.brl);
      const v = moeda.brl_24h_change;
      $(varId).innerHTML = '<span class="' + (v >= 0 ? "up" : "down") + '">' +
        (v >= 0 ? "▲ " : "▼ ") + Math.abs(v).toFixed(2).replace(".", ",") + "%</span> nas últimas 24h";
    };
    mostrar("btc", "btc-var", d.bitcoin);
  } catch (e) {
    $("btc-var").textContent = "cotação indisponível agora";
  }
});

/* ---------- clima, previsão, sol e ar ---------- */
const descricoesClima = {
  0: "céu limpo", 1: "quase limpo", 2: "parcialmente nublado", 3: "nublado",
  45: "neblina", 48: "neblina", 51: "garoa fraca", 53: "garoa", 55: "garoa forte",
  61: "chuva fraca", 63: "chuva", 65: "chuva forte", 71: "neve fraca", 73: "neve", 75: "neve forte",
  80: "pancadas de chuva", 81: "pancadas de chuva", 82: "pancadas fortes",
  95: "tempestade", 96: "tempestade com granizo", 99: "tempestade com granizo"
};
/* Coordenadas sempre arredondadas (~1 km) antes de sair do aparelho. */
const arredondarPos = (lat, lon) => ({
  latitude: Math.round(lat * 100) / 100,
  longitude: Math.round(lon * 100) / 100
});
async function carregarClima(latitude, longitude) {
  const detalhe = $("clima-detalhe");
    try {
      const url = "https://api.open-meteo.com/v1/forecast?latitude=" + latitude + "&longitude=" + longitude +
        "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m" +
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=7";
      const d = await (await fetch(url)).json();
      const a = d.current;
      $("clima").textContent = Math.round(a.temperature_2m) + "°C";
      const iconeClima = a.weather_code >= 95 ? "alerta"
        : a.weather_code >= 51 ? "chuva"
        : a.weather_code === 0 ? "sol" : "nuvem";
      $("clima-icone").innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
        '<use href="#i-' + iconeClima + '"/></svg>';
      detalhe.textContent = (descricoesClima[a.weather_code] || "tempo variável") +
        " · umidade " + Math.round(a.relative_humidity_2m) + "% · vento " + Math.round(a.wind_speed_10m) + " km/h";
      const minSemana = Math.min(...d.daily.temperature_2m_min);
      const maxSemana = Math.max(...d.daily.temperature_2m_max);
      const amplitude = Math.max(1, maxSemana - minSemana);
      $("previsao").innerHTML = d.daily.time.map((data, i) => {
        const dia = new Date(data + "T12:00:00");
        const nome = i === 0 ? "Hoje" : dia.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
        const tmin = d.daily.temperature_2m_min[i], tmax = d.daily.temperature_2m_max[i];
        const esquerda = ((tmin - minSemana) / amplitude * 100).toFixed(1);
        const largura = Math.max(8, (tmax - tmin) / amplitude * 100).toFixed(1);
        return '<div class="dia"><div class="nome">' + nome + '</div><div class="temp">' +
          Math.round(tmin) + "° / " + Math.round(tmax) +
          '°</div><div class="faixa-temp" aria-hidden="true"><i style="left:' +
          esquerda + "%;width:" + largura + '%"></i></div>' +
          '<div class="cond">' + (descricoesClima[d.daily.weather_code[i]] || "") + "</div></div>";
      }).join("");
      const nascer = new Date(d.daily.sunrise[0]), por = new Date(d.daily.sunset[0]);
      const horaFmt = x => x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      $("sol").textContent = horaFmt(nascer) + " → " + horaFmt(por);
      const agora = new Date();
      if (agora < por) {
        const min = Math.round((por - agora) / 6e4);
        $("sol-detalhe").textContent = "O sol se põe em " +
          (min >= 60 ? Math.floor(min / 60) + "h" + String(min % 60).padStart(2, "0") : min + " min") + ".";
      } else {
        $("sol-detalhe").textContent = "O sol já se pôs hoje. Amanhã nasce às " +
          horaFmt(new Date(d.daily.sunrise[1])) + ".";
      }
    } catch (e) { detalhe.textContent = "Não consegui buscar o clima agora."; }
    try {
      const ar = await (await fetch("https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" +
        latitude + "&longitude=" + longitude + "&current=us_aqi,pm2_5")).json();
      const aqi = Math.round(ar.current.us_aqi);
      const nivel = aqi <= 50 ? "bom" : aqi <= 100 ? "moderado" : aqi <= 150 ? "ruim para sensíveis" :
        aqi <= 200 ? "ruim" : "muito ruim";
      $("ar").textContent = aqi + " · " + nivel;
      const barraAr = $("ar-barra");
      barraAr.style.width = Math.min(100, aqi / 3) + "%";
      barraAr.classList.toggle("alerta", aqi > 100);
      $("ar-detalhe").textContent = "Índice de qualidade do ar (AQI) · partículas finas PM2.5: " +
        Math.round(ar.current.pm2_5) + " µg/m³";
    } catch (e) { $("ar-detalhe").textContent = "Não consegui medir o ar agora."; }
}
window.__aresCarregarClima = carregarClima;
registrar("ceu", () => {
$("btn-clima").addEventListener("click", () => {
  const detalhe = $("clima-detalhe");
  if (!navigator.geolocation) { detalhe.textContent = "Este aparelho não oferece localização."; return; }
  detalhe.textContent = "Buscando sua localização…";
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } = arredondarPos(pos.coords.latitude, pos.coords.longitude);
    carregarClima(latitude, longitude);
  }, () => { detalhe.textContent = "Localização não permitida. O resto do painel funciona normalmente."; });
});
});

/* ---------- notícias ---------- */
function mostrarNoticias(lista) {
  $("noticias").innerHTML = lista.slice(0, 6).map(n =>
    '<li><a href="' + esc(urlSegura(n.link)) + '" target="_blank" rel="noopener">' + esc(n.titulo) + "</a>" +
    (n.fonte ? ' <span class="fonte">· ' + esc(n.fonte) + "</span>" : "") + "</li>").join("");
}
async function carregarNoticias() {
  if (noticiasDoRobo) { mostrarNoticias(noticiasDoRobo); return; }
  try {
    const url = "https://api.gdeltproject.org/api/v2/doc/doc?query=" +
      encodeURIComponent("sourcecountry:BR sourcelang:por") +
      "&mode=ArtList&format=json&maxrecords=6&sort=datedesc";
    const d = await (await fetch(url)).json();
    const lista = (d.articles || []).map(a => ({ titulo: a.title, link: a.url, fonte: a.domain }));
    if (!lista.length) throw new Error("sem manchetes");
    mostrarNoticias(lista);
  } catch (e) {
    if (noticiasDoRobo) mostrarNoticias(noticiasDoRobo);
    else $("noticias").innerHTML =
      '<li class="detail">As manchetes chegam com a atualização do robô, todo dia às 9h.</li>';
  }
}

/* ---------- estação espacial ---------- */
let issFalhas = 0, issTimer = null;
async function iss() {
  if (document.hidden || abaAtiva !== "espaco") { agendarIss(10000); return; }
  try {
    const d = await (await fetch("https://api.wheretheiss.at/v1/satellites/25544")).json();
    const ponto = $("ponto-iss");
    ponto.style.display = "block";
    ponto.style.left = ((d.longitude + 180) / 360 * 100) + "%";
    ponto.style.top = ((90 - d.latitude) / 180 * 100) + "%";
    $("iss-detalhe").textContent = "Agora sobre latitude " + d.latitude.toFixed(1) + "°, longitude " +
      d.longitude.toFixed(1) + "° · " + Math.round(d.altitude) + " km de altura · voando a " +
      Math.round(d.velocity).toLocaleString("pt-BR") + " km/h.";
    issFalhas = 0;
    agendarIss(10000);
  } catch (e) {
    $("iss-detalhe").textContent = "Não consegui localizar a estação agora.";
    issFalhas++;
    agendarIss(Math.min(60000, 10000 * Math.pow(2, issFalhas)));
  }
}
function agendarIss(ms) {
  clearTimeout(issTimer);
  issTimer = setTimeout(iss, ms);
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && abaAtiva === "espaco") { clearTimeout(issTimer); iss(); }
});
registrar("espaco", () => {
  carregarBiblioteca("astronomy.browser.min.js");
  iss();
});

/* ---------- terremotos ---------- */
registrar("curiosidades", async () => {
  try {
    const d = await (await fetch(
      "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson")).json();
    const lista = d.features.slice(0, 5);
    $("terremotos").innerHTML = lista.length ? lista.map(f => {
      const p = f.properties;
      const quando = new Date(p.time).toLocaleString("pt-BR",
        { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      return '<li><a href="' + esc(urlSegura(p.url)) + '" target="_blank" rel="noopener">Magnitude ' +
        Number(p.mag).toFixed(1).replace(".", ",") + " — " + esc(p.place) + '</a> <span class="fonte">· ' + quando + "</span></li>";
    }).join("") : '<li class="detail">Nenhum terremoto forte nas últimas 24h.</li>';
  } catch (e) { $("terremotos").innerHTML = '<li class="detail">Não consegui buscar os registros agora.</li>'; }
});

/* ---------- foto da NASA ---------- */
registrar("espaco", async () => {
  const mostrarFoto = (titulo, url, credito) => {
    if (urlSegura(url) === "#") throw new Error("url inválida");
    $("nasa-titulo").textContent = titulo;
    $("nasa-foto").src = urlSegura(url);
    $("nasa-foto").style.display = "block";
    $("nasa-detalhe").textContent = credito;
  };
  try {
    const d = await (await fetch("https://ares-relay.crowares.workers.dev/nasa-foto")).json();
    if (!d.url || d.media_type !== "image") throw new Error("sem foto");
    mostrarFoto(d.title, d.url,
      (d.copyright ? "© " + d.copyright.replace(/\n/g, " ") + " · NASA" : "NASA"));
    return;
  } catch (e) { /* cai para o acervo da NASA */ }
  try {
    const temas = ["nebula", "galaxy", "aurora earth", "full moon", "mars surface", "saturn rings", "supernova"];
    const tema = temas[diaDoAno % temas.length];
    const d = await (await fetch("https://images-api.nasa.gov/search?q=" +
      encodeURIComponent(tema) + "&media_type=image&page_size=20")).json();
    const itens = d.collection.items.filter(i => i.links && i.links[0] && i.data && i.data[0]);
    if (!itens.length) throw new Error("acervo vazio");
    const item = itens[diaDoAno % itens.length];
    mostrarFoto(item.data[0].title, item.links[0].href,
      "NASA");
  } catch (e) { $("nasa-titulo").textContent = "A foto de hoje não carregou — tente mais tarde."; }
});

/* ---------- foguetes ---------- */
registrar("espaco", async () => {
  try {
    const d = await (await fetch(
      "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=3&mode=list")).json();
    $("foguetes").innerHTML = d.results.map(l => {
      const quando = new Date(l.net);
      const dias = Math.ceil((quando - Date.now()) / 864e5);
      return "<li><strong>" + esc(l.name) + '</strong> <span class="fonte">· ' +
        quando.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) +
        (dias > 0 ? " · em " + dias + (dias === 1 ? " dia" : " dias") : " · hoje!") + "</span></li>";
    }).join("");
  } catch (e) { $("foguetes").innerHTML = '<li class="detail">Não consegui buscar os lançamentos agora.</li>'; }
});

/* ================================================================
   Expansão: 30 novidades. Cada card falha sozinho, sem quebrar
   o resto da página. Sem nenhuma chave de API no código.
   ================================================================ */
const pct = (v, casas = 2) => Number(v).toFixed(casas).replace(".", ",") + "%";
const numBR = v => Number(v).toLocaleString("pt-BR");

async function buscarJSON(url, ms = 12000) {
  const controle = new AbortController();
  const relogioLimite = setTimeout(() => controle.abort(), ms);
  try {
    const r = await fetch(url, { signal: controle.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally { clearTimeout(relogioLimite); }
}
const falhou = (id, msg) => { const el = $(id); if (el) el.textContent = msg; };

/* ---------- Selic e IPCA (Banco Central) ---------- */
let selicAtual = null;
registrar("dinheiro", async () => {
  const serie = n => buscarJSON(
    "https://api.bcb.gov.br/dados/serie/bcdata.sgs." + n + "/dados/ultimos/13?formato=json");
  try {
    const [selic, ipca] = await Promise.all([serie(432), serie(433)]);
    selicAtual = parseFloat(selic[selic.length - 1].valor);
    $("selic").textContent = pct(selicAtual) + " a.a.";
    const ultimos12 = ipca.slice(-12).reduce((acc, m) => acc * (1 + parseFloat(m.valor) / 100), 1);
    $("ipca").textContent = pct((ultimos12 - 1) * 100);
    $("ipca-detalhe").textContent = "inflação acumulada em 12 meses · último mês: " +
      pct(parseFloat(ipca[ipca.length - 1].valor)) + " · Banco Central";
  } catch (e) {
    ["selic", "ipca"].forEach(id => { $(id).textContent = "—"; });
    falhou("selic-detalhe", "Banco Central indisponível agora.");
  }
});

/* ---------- cards que vêm do robô (dados.json) ---------- */
function renderizarRobo(robo, categoria) {
  if (!robo) return;
  // 12 · Mega-Sena (Brasil)
  if (categoria === "brasil") try {
    const m = robo.megasena;
    if (!m) throw new Error("sem dados");
    $("mega-dezenas").innerHTML = m.dezenas.map(n =>
      '<span class="dezena">' + esc(n) + "</span>").join("");
    $("mega-detalhe").innerHTML = "Concurso " + m.concurso + " · " + esc(m.data) +
      (m.acumulou ? ' · <strong style="color:#e11d2e">acumulou!</strong>' : " · saiu ganhador") +
      "<br>Próximo sorteio: " + esc(m.data_proximo || "a definir") +
      (m.premio_estimado ? " · prêmio estimado de " + brl(m.premio_estimado) : "");
  } catch (e) { falhou("mega-detalhe", "Resultado indisponível agora — chega com o robô das 9h."); }
  // 3 · asteroides (Espaço)
  if (categoria === "espaco") try {
    const lista = robo.asteroides || [];
    if (!lista.length) throw new Error("sem dados");
    const meses = { Jan: "jan", Feb: "fev", Mar: "mar", Apr: "abr", May: "mai", Jun: "jun",
      Jul: "jul", Aug: "ago", Sep: "set", Oct: "out", Nov: "nov", Dec: "dez" };
    $("asteroides").innerHTML = lista.slice(0, 5).map(a => {
      const partes = String(a.quando).match(/(\d{4})-([A-Za-z]{3})-(\d{2})\s+(\d{2}:\d{2})/);
      const q = partes ? partes[3] + " de " + (meses[partes[2]] || partes[2]) + " de " +
        partes[1] + " · " + partes[4] + " UTC" : a.quando;
      return "<li><strong>" + esc(a.nome) + "</strong> · " + esc(q) +
        ' <span class="fonte">· passa a ' + String(a.distancias_lua).replace(".", ",") +
        " distâncias da Lua, a " + String(a.velocidade_km_s).replace(".", ",") + " km/s</span></li>";
    }).join("");
  } catch (e) { $("asteroides").innerHTML = '<li class="detail">Dados chegam com o robô das 9h.</li>'; }
  // 5 · pessoas no espaço (Espaço)
  if (categoria === "espaco") try {
    const p = robo.pessoas_espaco;
    if (!p) throw new Error("sem dados");
    $("pessoas-espaco").textContent = p.total + " pessoas";
    $("pessoas-detalhe").textContent = p.pessoas.map(x => x.nome + " (" + x.nave + ")").join(" · ");
  } catch (e) { falhou("pessoas-detalhe", "Lista chega com o robô das 9h."); }
  // 20 · CO2 (Céu e clima)
  if (categoria === "ceu") try {
    const c = robo.co2;
    if (!c) throw new Error("sem dados");
    $("co2").textContent = String(c.ppm).replace(".", ",") + " ppm";
    const nomeMes = new Date(c.ano, c.mes - 1).toLocaleDateString("pt-BR", { month: "long" });
    $("co2-detalhe").textContent = "em " + nomeMes + " de " + c.ano +
      (c.ppm_10_anos_atras ? " · há 10 anos era " +
        String(c.ppm_10_anos_atras).replace(".", ",") + " ppm" : "") + " · NOAA";
  } catch (e) { falhou("co2-detalhe", "Dado chega com o robô das 9h · NOAA"); }
  // 25 · músicas (Cultura)
  if (categoria === "cultura") try {
    const lista = robo.musicas || [];
    if (!lista.length) throw new Error("sem dados");
    $("musicas").innerHTML = lista.map((m, i) =>
      "<li>" + (m.capa ? '<img src="' + esc(urlSegura(m.capa)) + '" alt="">' : "") +
      '<span class="texto-item"><a href="' + esc(urlSegura(m.link)) + '" target="_blank" rel="noopener">' +
      (i + 1) + ". " + esc(m.titulo) + '</a> <span class="fonte">· ' + esc(m.artista) + "</span></span>" +
      (m.previa ? '<audio controls preload="none" src="' + esc(urlSegura(m.previa)) + '"></audio>' : "") +
      "</li>").join("");
  } catch (e) { $("musicas").innerHTML = '<li class="detail">Ranking chega com o robô das 9h.</li>'; }
  // 23 · animes (Cultura; robô, ou direto no navegador se vazio)
  if (categoria === "cultura") {
    const listaAnimes = robo.animes || [];
    if (listaAnimes.length) mostrarAnimes(listaAnimes);
    else animesDireto();
  }
  // 15 · Fórmula 1 (Brasil)
  if (categoria === "brasil") try {
    const f = robo.formula1;
    if (!f) throw new Error("sem dados");
    if (f.proxima) {
      const quando = new Date(f.proxima.data + "T" + (f.proxima.hora_utc || "12:00:00Z"));
      const dias = Math.ceil((quando - Date.now()) / 864e5);
      $("f1-proxima").textContent = f.proxima.nome;
      $("f1-detalhe").innerHTML = esc(f.proxima.circuito || "") +
        (f.proxima.cidade ? " · " + esc(f.proxima.cidade) : "") + "<br>" +
        quando.toLocaleString("pt-BR", { day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" }) +
        (dias > 0 ? " · faltam " + dias + (dias === 1 ? " dia" : " dias") : " · é hoje!");
    } else {
      $("f1-proxima").textContent = "Entre temporadas";
      $("f1-detalhe").textContent = "Sem corrida marcada no momento.";
    }
    if (f.lideres && f.lideres.length) {
      $("f1-detalhe").innerHTML += "<br><br><strong>Líderes do campeonato</strong><br>" +
        f.lideres.map(l => l.posicao + "º " + esc(l.piloto) + " · " + l.pontos + " pts").join("<br>");
    }
  } catch (e) { falhou("f1-detalhe", "Dados chegam com o robô das 9h."); }
}
function mostrarAnimes(lista) {
  $("animes").innerHTML = lista.slice(0, 8).map(a =>
    "<li>" + (a.capa ? '<img src="' + esc(urlSegura(a.capa)) + '" alt="">' : "") +
    '<span class="texto-item"><a href="' + esc(urlSegura(a.link)) + '" target="_blank" rel="noopener">' +
    esc(a.titulo) + "</a>" +
    (a.nota ? ' <span class="fonte">· nota ' + String(a.nota).replace(".", ",") + "</span>" : "") +
    "</span></li>").join("");
}
async function animesDireto() {
  try {
    const d = await buscarJSON("https://api.jikan.moe/v4/seasons/now?limit=8&sfw=true", 20000);
    mostrarAnimes(d.data.map(a => ({
      titulo: a.title, nota: a.score, link: a.url,
      capa: a.images && a.images.jpg && a.images.jpg.image_url
    })));
  } catch (e) {
    $("animes").innerHTML = '<li class="detail">A fonte de animes está fora do ar agora — o robô tenta de novo às 9h.</li>';
  }
}

/* Cards do robô: cada aba renderiza os seus na primeira abertura,
   reaproveitando a mesma busca única de dados.json. */
registrar("brasil", async () => {
  const robo = await buscarRobo();
  if (robo) renderizarRobo(robo, "brasil");
  carregarNoticias();
});
registrar("ceu", async () => {
  const robo = await buscarRobo();
  if (robo) renderizarRobo(robo, "ceu");
});
registrar("espaco", async () => {
  const robo = await buscarRobo();
  if (robo) renderizarRobo(robo, "espaco");
});
registrar("cultura", async () => {
  const robo = await buscarRobo();
  if (robo) renderizarRobo(robo, "cultura");
});

/* ---------- 13 · futebol de hoje (ESPN, não oficial) ---------- */
registrar("brasil", async () => {
  const ligas = [["bra.1", "Brasileirão"], ["eng.1", "Premier League"],
    ["esp.1", "La Liga"], ["uefa.champions", "Champions League"]];
  const hoje = new Date();
  const carimbo = hoje.getFullYear() + String(hoje.getMonth() + 1).padStart(2, "0") +
    String(hoje.getDate()).padStart(2, "0");
  const jogos = [];
  await Promise.all(ligas.map(async ([codigo, nome]) => {
    try {
      const d = await buscarJSON("https://site.api.espn.com/apis/site/v2/sports/soccer/" +
        codigo + "/scoreboard?dates=" + carimbo, 10000);
      (d.events || []).forEach(e => {
        const comp = (e.competitions || [])[0] || {};
        const times = comp.competitors || [];
        const casa = times.find(t => t.homeAway === "home") || times[0] || {};
        const fora = times.find(t => t.homeAway === "away") || times[1] || {};
        const estado = e.status && e.status.type && e.status.type.state;
        const relogioJogo = e.status && e.status.displayClock;
        let placar = "";
        if (estado === "in") placar = casa.score + " × " + fora.score + " · " + relogioJogo;
        else if (estado === "post") placar = casa.score + " × " + fora.score + " · fim";
        else placar = new Date(e.date).toLocaleTimeString("pt-BR",
          { hour: "2-digit", minute: "2-digit" });
        jogos.push({ quando: new Date(e.date), texto:
          "<strong>" + esc(casa.team && casa.team.shortDisplayName || "?") + " × " +
          esc(fora.team && fora.team.shortDisplayName || "?") + "</strong>",
          detalhe: nome + " · " + placar, aoVivo: estado === "in" });
      });
    } catch (e) { /* liga fora do ar não derruba as outras */ }
  }));
  if (!jogos.length) {
    $("futebol").innerHTML = '<li class="detail">Nenhum jogo hoje nas ligas acompanhadas.</li>';
    return;
  }
  jogos.sort((a, b) => a.quando - b.quando);
  $("futebol").innerHTML = jogos.slice(0, 12).map(j =>
    "<li>" + j.texto + ' <span class="fonte">· ' + esc(j.detalhe) + "</span>" +
    (j.aoVivo ? ' <span style="color:#e11d2e;font-weight:700">● ao vivo</span>' : "") + "</li>").join("");
});

/* ---------- 16 · consulta de CEP ---------- */
async function consultarCep() {
  const cep = $("cep-input").value.replace(/\D/g, "");
  if (cep.length !== 8) {
    $("cep-resultado").textContent = "Digite um CEP com 8 números — ex.: 01310-100.";
    return;
  }
  $("cep-resultado").textContent = "buscando…";
  try {
    const d = await buscarJSON("https://viacep.com.br/ws/" + cep + "/json/");
    if (d.erro) throw new Error("não encontrado");
    $("cep-resultado").innerHTML = "<strong>" + esc(d.logradouro || "—") + "</strong>" +
      (d.complemento ? " (" + esc(d.complemento) + ")" : "") + "<br>" +
      esc(d.bairro) + " · " + esc(d.localidade) + "/" + esc(d.uf) +
      (d.ddd ? ' <span class="fonte">· DDD ' + esc(d.ddd) + "</span>" : "");
  } catch (e) {
    $("cep-resultado").textContent = "CEP não encontrado ou serviço fora do ar. Confira os números.";
  }
}
registrar("brasil", () => {
  $("btn-cep").addEventListener("click", consultarCep);
  $("cep-input").addEventListener("keydown", e => { if (e.key === "Enter") consultarCep(); });
});


/* ---------- 6 · próximos eclipses ---------- */
registrar("espaco", function eclipses() {
  const lista = [
    ["2027-02-06", "Eclipse solar anular", "parcial no sul do Brasil"],
    ["2027-02-20", "Eclipse lunar penumbral", "visível das Américas"],
    ["2027-08-02", "Eclipse solar total", "não visível do Brasil"],
    ["2027-08-17", "Eclipse lunar penumbral", "visível em parte das Américas"],
    ["2028-01-12", "Eclipse lunar parcial", "visível das Américas"],
    ["2028-01-26", "Eclipse solar anular", "visível em parte da América do Sul"],
    ["2028-07-06", "Eclipse lunar parcial", "visível das Américas"]
  ];
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const proximos = lista
    .map(([data, nome, vis]) => ({ d: new Date(data + "T12:00:00"), nome, vis }))
    .filter(e => e.d >= hoje).slice(0, 3);
  $("eclipses").innerHTML = proximos.map(e => {
    const dias = Math.round((new Date(e.d).setHours(0, 0, 0, 0) - hoje) / 864e5);
    return "<strong>" + e.nome + "</strong><br>" +
      e.d.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) +
      " · faltam " + dias + " dias · " + e.vis;
  }).join("<br><br>");
});

/* ---------- 21 · neste dia na história ---------- */
registrar("cultura", async () => {
  const hoje = new Date();
  const caminho = String(hoje.getMonth() + 1).padStart(2, "0") + "/" +
    String(hoje.getDate()).padStart(2, "0");
  const tentar = lang => buscarJSON(
    "https://api.wikimedia.org/feed/v1/wikipedia/" + lang + "/onthisday/events/" + caminho);
  try {
    let d, idioma = "pt";
    try { d = await tentar("pt"); if (!d.events || d.events.length < 3) throw new Error("poucos"); }
    catch (e) { d = await tentar("en"); idioma = "en"; }
    const eventos = d.events.slice().sort(() => 0.5 - Math.random()).slice(0, 3)
      .sort((a, b) => (a.year || 0) - (b.year || 0));
    $("historia").innerHTML = eventos.map(ev => {
      const pagina = ev.pages && ev.pages[0];
      const link = pagina && pagina.content_urls && pagina.content_urls.desktop.page;
      return "<li><strong>" + (parseInt(ev.year, 10) || "") + "</strong> · " +
        (link ? '<a href="' + esc(urlSegura(link)) + '" target="_blank" rel="noopener">' + esc(ev.text) + "</a>"
              : esc(ev.text)) + "</li>";
    }).join("") + (idioma === "en"
      ? '<li class="detail">Fatos em inglês hoje — a Wikipédia em português tinha poucos para esta data.</li>' : "");
  } catch (e) {
    $("historia").innerHTML = '<li class="detail">Não consegui buscar os fatos de hoje.</li>';
  }
});

/* ---------- 24 · séries estreando hoje (TVMaze) ---------- */
registrar("cultura", async () => {
  try {
    const hoje = new Date().toISOString().slice(0, 10);
    const d = await buscarJSON("https://api.tvmaze.com/schedule/web?date=" + hoje, 15000);
    const comNota = d.filter(e => e._embedded && e._embedded.show)
      .sort((a, b) => ((b._embedded.show.rating || {}).average || 0) -
                      ((a._embedded.show.rating || {}).average || 0))
      .slice(0, 8);
    if (!comNota.length) throw new Error("sem estreias");
    $("series").innerHTML = comNota.map(e => {
      const show = e._embedded.show;
      const capa = show.image && show.image.medium;
      return "<li>" + (capa ? '<img src="' + esc(urlSegura(capa)) + '" alt="">' : "") +
        '<span class="texto-item"><a href="' + esc(urlSegura(show.url)) +
        '" target="_blank" rel="noopener">' + esc(show.name) + "</a>" +
        ' <span class="fonte">· T' + parseInt(e.season, 10) + "E" + parseInt(e.number, 10) +
        ((show.rating || {}).average ? " · nota " + Number(show.rating.average) : "") +
        (show.webChannel ? " · " + esc(show.webChannel.name) : "") + "</span></span></li>";
    }).join("");
  } catch (e) {
    $("series").innerHTML = '<li class="detail">Não consegui buscar as estreias de hoje.</li>';
  }
});

/* ---------- 27 · relógio mundial ---------- */
registrar("utilidades", function relogioMundial() {
  const cidades = [["Nova York", "America/New_York"], ["Londres", "Europe/London"],
    ["Lisboa", "Europe/Lisbon"], ["Tóquio", "Asia/Tokyo"], ["Sydney", "Australia/Sydney"],
    ["Los Angeles", "America/Los_Angeles"]];
  const desenhar = () => {
    $("relogio-mundial").innerHTML = cidades.map(([nome, fuso]) =>
      '<div class="dia"><div class="nome">' + nome + '</div><div class="temp">' +
      new Date().toLocaleTimeString("pt-BR",
        { hour: "2-digit", minute: "2-digit", timeZone: fuso }) +
      '</div><div class="cond">' +
      new Date().toLocaleDateString("pt-BR", { weekday: "short", timeZone: fuso }).replace(".", "") +
      "</div></div>").join("");
  };
  desenharRelogioMundial = desenhar;
  desenhar();
  setInterval(() => { if (abaAtiva === "utilidades") desenhar(); }, 30000);
});

/* ---------- 28 · contagem regressiva pessoal ---------- */
registrar("utilidades", function contagemPessoal() {
  const CHAVE = "ares-contagens";
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || []; }
                      catch (e) { return []; } };
  const salvar = lista => localStorage.setItem(CHAVE, JSON.stringify(lista));
  function desenhar() {
    const lista = ler().sort((a, b) => a.data.localeCompare(b.data));
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    $("cont-lista").innerHTML = lista.length ? lista.map((c, i) => {
      const alvo = new Date(c.data + "T12:00:00");
      const dias = Math.round((new Date(alvo).setHours(0, 0, 0, 0) - hoje) / 864e5);
      const texto = dias > 0 ? "faltam " + dias + (dias === 1 ? " dia" : " dias")
        : dias === 0 ? "é hoje!" : "foi há " + Math.abs(dias) + (dias === -1 ? " dia" : " dias");
      return '<li><span class="linha-dado"><strong>' + esc(c.nome) +
        '</strong><span class="dias-pill">' + texto + "</span></span>" +
        ' <span class="fonte">· ' +
        alvo.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) +
        '</span><button type="button" class="apagar" data-apagar="' + i +
        '" title="Apagar esta contagem">✕</button></li>';
    }).join("") : '<li class="detail">Nenhuma contagem ainda. Crie a primeira acima — fica salva só neste aparelho.</li>';
    document.querySelectorAll("[data-apagar]").forEach(btn =>
      btn.addEventListener("click", () => {
        const atual = ler().sort((a, b) => a.data.localeCompare(b.data));
        atual.splice(parseInt(btn.dataset.apagar, 10), 1);
        salvar(atual); desenhar();
      }));
  }
  $("btn-contagem").addEventListener("click", () => {
    const nome = $("cont-nome").value.trim();
    const data = $("cont-data").value;
    if (!nome || !data) return;
    const lista = ler(); lista.push({ nome, data }); salvar(lista);
    $("cont-nome").value = ""; $("cont-data").value = "";
    desenhar();
  });
  desenhar();
});

/* ---------- 29 · QR Code e senha forte ---------- */
registrar("utilidades", () => {
carregarBiblioteca("qrcode.min.js");
$("btn-qr").addEventListener("click", () => {
  const texto = $("qr-texto").value.trim();
  if (!texto) { $("qr-detalhe").textContent = "Digite um texto ou link primeiro."; return; }
  if (typeof QRCode === "undefined") {
    $("qr-detalhe").textContent = "A biblioteca do QR não carregou — recarregue a página.";
    return;
  }
  $("qr-box").innerHTML = "";
  try {
    new QRCode($("qr-box"), { text: texto, width: 180, height: 180,
      colorDark: "#050505", colorLight: "#ffffff" });
    $("qr-detalhe").textContent = "Pronto.";
  } catch (e) { $("qr-detalhe").textContent = "Texto longo demais para um QR Code."; }
});
$("btn-senha").addEventListener("click", () => {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*+-=?";
  const bytes = new Uint32Array(16);
  crypto.getRandomValues(bytes);
  $("senha-resultado").textContent =
    Array.from(bytes, b => alfabeto[b % alfabeto.length]).join("");
  $("senha-detalhe").textContent = "Não fica salva.";
});
$("btn-copiar-senha").addEventListener("click", async () => {
  const senha = $("senha-resultado").textContent;
  if (!senha || senha === "—") { $("senha-detalhe").textContent = "Gere uma senha primeiro."; return; }
  try { await navigator.clipboard.writeText(senha);
        $("senha-detalhe").textContent = "Senha copiada. Guarde-a bem."; }
  catch (e) { $("senha-detalhe").textContent = "Não consegui copiar — selecione a senha e copie na mão."; }
});
});

/* ---------- cards que usam a localização (junto do clima) ---------- */
function direcaoCardeal(azimute) {
  const dirs = ["norte", "nordeste", "leste", "sudeste", "sul", "sudoeste", "oeste", "noroeste"];
  return dirs[Math.round(((azimute % 360) + 360) % 360 / 45) % 8];
}

/* 1 · planetas visíveis esta noite (Astronomy Engine, cálculo local) */
function carregarPlanetas(lat, lon) {
  try {
    if (typeof Astronomy === "undefined") throw new Error("biblioteca não carregou");
    const observador = new Astronomy.Observer(lat, lon, 0);
    const agora = new Date();
    const planetas = [["Mercury", "Mercúrio"], ["Venus", "Vênus"], ["Mars", "Marte"],
      ["Jupiter", "Júpiter"], ["Saturn", "Saturno"]];
    const horaFmt = d => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    $("planetas").innerHTML = planetas.map(([corpo, nome]) => {
      const eq = Astronomy.Equator(corpo, agora, observador, true, true);
      const horiz = Astronomy.Horizon(agora, observador, eq.ra, eq.dec, "normal");
      if (horiz.altitude > 0) {
        return "<li><strong>" + nome + "</strong> · visível agora, olhando para " +
          direcaoCardeal(horiz.azimuth) + ' <span class="fonte">· ' +
          Math.round(horiz.altitude) + "° acima do horizonte</span></li>";
      }
      const nasce = Astronomy.SearchRiseSet(corpo, observador, +1, agora, 1);
      return "<li><strong>" + nome + "</strong> · abaixo do horizonte agora" +
        (nasce ? ' <span class="fonte">· nasce às ' + horaFmt(nasce.date) + "</span>" : "") + "</li>";
    }).join("");
  } catch (e) {
    $("planetas").innerHTML =
      '<li class="detail">Não consegui calcular os planetas agora — recarregue a página.</li>';
  }
}

/* 17 + 18 · índice UV e chuva nas próximas 12 horas (Open-Meteo) */
async function carregarUvChuva(lat, lon) {
  try {
    const d = await buscarJSON("https://api.open-meteo.com/v1/forecast?latitude=" + lat +
      "&longitude=" + lon + "&current=uv_index" +
      "&hourly=precipitation_probability,uv_index&forecast_days=2&timezone=auto");
    const uv = d.current.uv_index;
    const nivelUv = uv < 3 ? "baixo" : uv < 6 ? "moderado" : uv < 8 ? "alto" :
      uv < 11 ? "muito alto" : "extremo";
    $("uv").textContent = String(Math.round(uv * 10) / 10).replace(".", ",") + " · " + nivelUv;
    const barraUv = $("uv-barra");
    barraUv.style.width = Math.min(100, uv / 11 * 100) + "%";
    barraUv.classList.toggle("alerta", uv >= 6);
    const picoUv = Math.max(...d.hourly.uv_index.slice(0, 24));
    $("uv-detalhe").textContent = "Pico de hoje: " +
      String(Math.round(picoUv * 10) / 10).replace(".", ",") +
      (picoUv >= 6 ? " — use protetor solar no meio do dia." : ".");
    // chuva: próximas 12 horas a partir da hora atual
    const agora = new Date();
    let inicio = d.hourly.time.findIndex(t => new Date(t) >= new Date(agora).setMinutes(0, 0, 0));
    if (inicio < 0) inicio = 0;
    const horas = d.hourly.time.slice(inicio, inicio + 12);
    const chances = d.hourly.precipitation_probability.slice(inicio, inicio + 12)
      .map(v => v == null ? 0 : v);
    const largura = 600 / 12;
    $("grafico-chuva").innerHTML =
      '<line x1="0" y1="104" x2="600" y2="104" stroke="rgba(128,128,128,.4)"/>' +
      chances.map((c, i) => {
        const altura = Math.max(2, c / 100 * 88);
        const hora = new Date(horas[i]).getHours();
        return '<rect x="' + (i * largura + 7) + '" y="' + (104 - altura) + '" width="' +
          (largura - 14) + '" height="' + altura + '" rx="4" fill="' +
          (c >= 60 ? "#e11d2e" : "rgba(150,150,150,.75)") + '"/>' +
          (c >= 10 ? '<text x="' + (i * largura + largura / 2) + '" y="' +
            (98 - altura) + '" text-anchor="middle" font-size="13" ' +
            'fill="currentColor">' + c + '%</text>' : "") +
          '<text x="' + (i * largura + largura / 2) + '" y="124" ' +
            'text-anchor="middle" font-size="12.5" fill="rgba(150,150,150,.95)">' +
            hora + "h</text>";
      }).join("");
    const pior = Math.max(...chances);
    const horaPior = new Date(horas[chances.indexOf(pior)]);
    $("chuva-detalhe").textContent = pior < 20
      ? "Máximo de " + pior + "% nas próximas 12 horas."
      : "Maior chance: " + pior + "% às " +
        horaPior.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) +
        ". Vermelho = 60% ou mais.";
  } catch (e) {
    falhou("uv-detalhe", "Não consegui medir o UV agora.");
    falhou("chuva-detalhe", "Não consegui buscar a previsão de chuva agora.");
  }
}

/* 14 · alerta de dengue na cidade (InfoDengue/Fiocruz) */
async function carregarDengue(lat, lon) {
  const linkInfo = '<a href="https://info.dengue.mat.br/" target="_blank" rel="noopener" ' +
    'style="color:#a8a8a8">info.dengue.mat.br</a>';
  try {
    const lugar = await buscarJSON("https://nominatim.openstreetmap.org/reverse?lat=" + lat +
      "&lon=" + lon + "&format=json&zoom=10&accept-language=pt-BR", 15000);
    const cidade = lugar.address && (lugar.address.municipality || lugar.address.city ||
      lugar.address.town || lugar.address.village);
    const uf = lugar.address && lugar.address["ISO3166-2-lvl4"] &&
      lugar.address["ISO3166-2-lvl4"].replace("BR-", "");
    if (!cidade || !uf) throw new Error("cidade não identificada");
    const municipios = await buscarJSON(
      "https://brasilapi.com.br/api/ibge/municipios/v1/" + uf, 15000);
    const normalizar = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const achado = municipios.find(m => normalizar(m.nome) === normalizar(cidade));
    if (!achado) throw new Error("município não encontrado");
    /* Relay próprio na Cloudflare (a InfoDengue não libera CORS);
       se o relay falhar, tenta direto e, por fim, o aviso com link. */
    let dados;
    try {
      dados = await buscarJSON(
        "https://ares-relay.crowares.workers.dev/dengue?geocode=" + achado.codigo_ibge, 20000);
    } catch (eRelay) {
      dados = await buscarJSON(
        "https://info.dengue.mat.br/api/alertcity?geocode=" + achado.codigo_ibge +
        "&disease=dengue&format=json", 20000);
    }
    const ultimo = dados[dados.length - 1];
    const niveis = { 1: "verde · baixo", 2: "amarelo · atenção",
      3: "laranja · alerta", 4: "vermelho · epidemia" };
    $("dengue").textContent = niveis[ultimo.nivel] || "nível " + parseInt(ultimo.nivel, 10);
    if (ultimo.nivel >= 3) $("dengue").style.color = "#e11d2e";
    $("dengue-detalhe").innerHTML = esc(cidade) + "/" + esc(uf) + " · cerca de " +
      numBR(Math.round(Number(ultimo.casos_est) || 0)) + " casos estimados na semana · " +
      "incidência de " + String(Math.round((Number(ultimo.p_inc100k) || 0) * 10) / 10).replace(".", ",") +
      " por 100 mil habitantes. Fonte: InfoDengue (Fiocruz).";
  } catch (e) {
    $("dengue").textContent = "—";
    $("dengue-detalhe").innerHTML = "Não consegui consultar o alerta da sua cidade agora. " +
      "Veja direto em " + linkInfo + " (InfoDengue/Fiocruz).";
  }
}

/* dispara os cards de localização junto do botão do clima e lembra
   a posição (só neste aparelho) para já carregar na próxima visita */
const ouvintesLocalizacao = [];
function dispararCardsLocalizacao(latitude, longitude) {
  posicaoAtual = { latitude, longitude };
  ouvintesLocalizacao.forEach(cb => { try { cb({ latitude, longitude }); } catch (e) {} });
  /* só as abas já abertas carregam agora; as outras usam a posição
     guardada quando forem abertas pela primeira vez */
  ["ceu", "espaco", "brasil", "curiosidades"].forEach(categoria => {
    if (categoriasAbertas.has(categoria)) aplicarLocalizacao(categoria);
  });
}
registrar("ceu", () => {
$("btn-clima").addEventListener("click", () => {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } = arredondarPos(pos.coords.latitude, pos.coords.longitude);
    try {
      localStorage.setItem("ares-posicao", JSON.stringify({ lat: latitude, lon: longitude }));
    } catch (e) { /* sem armazenamento, sem problema */ }
    dispararCardsLocalizacao(latitude, longitude);
  }, () => { /* localização negada: cards ficam no aviso padrão */ });
});
});
/* Posição salva: ao abrir Céu e clima, carrega os cards com ela, SEM
   pedir localização de novo. Localização fresca só no botão. */
registrar("ceu", () => {
  if (posicaoAtual) {
    window.__aresCarregarClima(posicaoAtual.latitude, posicaoAtual.longitude);
    dispararCardsLocalizacao(posicaoAtual.latitude, posicaoAtual.longitude);
  }
});


/* ---------- espaço 3D (sistema solar, céu da noite, lua) ----------
   Three.js + cena só carregam ao abrir a aba Espaço; o catálogo de
   estrelas, só ao abrir a vista Céu da noite. Nada busca na rede. */
function pedirLocalizacaoAres() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } =
      arredondarPos(pos.coords.latitude, pos.coords.longitude);
    try {
      localStorage.setItem("ares-posicao",
        JSON.stringify({ lat: latitude, lon: longitude }));
    } catch (e) { /* sem armazenamento, sem problema */ }
    dispararCardsLocalizacao(latitude, longitude);
    if (window.AresEspaco3D) window.AresEspaco3D.atualizarLocalizacao();
  }, () => { /* negada: o céu mostra o aviso, o resto funciona */ });
}
registrar("espaco", async () => {
  const ok = await Promise.all([
    carregarBiblioteca("astronomy.browser.min.js"),
    carregarBiblioteca("three.min.js")
  ]);
  await carregarBiblioteca("espaco3d.js");
  if (window.AresEspaco3D) {
    window.AresEspaco3D.iniciar({
      carregarBiblioteca,
      getPosicao: () => posicaoAtual,
      getAbaAtiva: () => abaAtiva,
      pedirLocalizacao: pedirLocalizacaoAres
    });
  }
});

/* ---------- conexões ao vivo (módulos preguiçosos) ----------
   Mapa/radar/aviões, cripto ao vivo e Terra EPIC só baixam o código
   ao abrir a aba de cada um; fora da aba, pausam (sem rede/bateria). */
registrar("dinheiro", async () => {
  if (await carregarBiblioteca("cripto-vivo.js") && window.AresCriptoVivo) {
    window.AresCriptoVivo.iniciar({
      recipiente: $("cripto-vivo"),
      cambioUsdBrl: () => taxas.USD
    });
  } else {
    $("cripto-vivo").innerHTML = '<div class="detail">Fluxo ao vivo indisponível agora — os cards acima seguem valendo.</div>';
  }
});
registrar("ceu", async () => {
  if (await carregarBiblioteca("mapa.js") && window.AresMapa) {
    const p = posicaoAtual || {};
    window.AresMapa.iniciarRadar($("mapa-radar"),
      { lat: p.latitude, lon: p.longitude });
  }
});
registrar("curiosidades", async () => {
  if (await carregarBiblioteca("mapa.js") && window.AresMapa) {
    const p = posicaoAtual || {};
    window.AresMapa.iniciarAvioes($("mapa-avioes"),
      { lat: p.latitude, lon: p.longitude, listaEl: $("avioes-lista"),
        fonteAvioes: "https://ares-relay.crowares.workers.dev/avioes?lat={lat}&lon={lon}&raio={raio}" });
  }
});
registrar("espaco", async () => {
  if (await carregarBiblioteca("epic.js") && window.AresEpic) {
    window.AresEpic.iniciar({ recipiente: $("terra-epic") });
  } else {
    $("terra-epic").innerHTML = '<div class="detail">Foto da Terra indisponível agora.</div>';
  }
});


/* ================================================================
   LOTE 1 — fundação: prévia/expansão, favoritos, busca, ajustes,
   atalhos e módulos extra. CONTRATO PARA MÓDULOS NOVOS:
   1) Card = .card com filho .label (título) em ctx.secao. Só isso
      entra no sistema: observador injeta estrela + botão Ver/Abrir
      e recolhe em prévia. Visível na prévia: .label, todo .big
      (dado principal, nunca atrás do clique), .dezenas, .medidor,
      .selo/.badge, 1º .detail (resumo, 2 linhas) e ul.lista
      (cortada no 1º item). O resto só expandido. Forçar com
      data-previa="visivel|oculto" num filho; no card:
      "aberto" (nasce expandido), "nao" (fora do sistema, sem
      estrela), data-resumo="texto" (resumo sem .big/.detail).
      Card sem nada a esconder não ganha botão.
   2) Rede/conteúdo pesado SÓ ao expandir:
      AresPrevia.registrar(cardEl, { aoExpandir(card){...},
        umaVez: true, aoRecolher(card){} })  // umaVez/aoRecolher opcionais
      Sem umaVez, aoExpandir roda em toda expansão; se o card já
      estiver expandido ao registrar, roda na hora. Também
      AresPrevia.expandir|recolher|alternar(cardElOuTitulo, aba).
      Busca/favorito expandem ao navegar. No ctx: ctx.previa.
   3) Busca: AresCatalogo.registrar([{ titulo: "texto exato do
      .label", aba: ctx.categoria, sinonimos: "palavras prováveis" }])
      (ctx.catalogo). Sem registrar, só aparece após abrir a aba.
   ================================================================ */
const NOMES_ABAS = { agora: "Agora", dinheiro: "Dinheiro", brasil: "Brasil",
  ceu: "Céu e clima", espaco: "Espaço", cultura: "Cultura", curiosidades: "Curiosidades ao vivo",
  utilidades: "Utilidades", hub: "Hub", olympus: "Olympus" };
/* icone de cada card: traco fino, branco, vermelho so no detalhe.
   O desenho mora uma vez so no sprite de simbolos do HTML. */
const ICONES_CARD = [
  [/^hora$/, "relogio"], [/feriado|dias uteis/, "calendario"],
  [/lua/, "lua"], [/palavra/, "livro"], [/aniversario/, "bolo"],
  [/dolar|euro/, "moeda"], [/bitcoin/, "bitcoin"],
  [/cripto ao vivo/, "pulso"], [/selic|ipca/, "porcento"],
  [/conversor rapido/, "setas"], [/bolsas/, "barras"],
  [/acoes/, "grafico"], [/combustiveis/, "bomba"],
  [/mega-sena/, "bolinhas"], [/futebol/, "futebol"],
  [/dengue/, "escudo"], [/cep/, "pin"], [/manchetes/, "jornal"],
  [/cnpj/, "predio"], [/clima/, "nuvem"], [/sol hoje/, "sol"],
  [/uv/, "sol"], [/qualidade do ar/, "vento"], [/chuva nas/, "chuva"],
  [/radar/, "radar"], [/alertas/, "alerta"], [/espaco em 3d/, "planeta"],
  [/planetas/, "planeta"], [/eclipses/, "eclipse"],
  [/estacao espacial/, "satelite"], [/asteroides/, "asteroide"],
  [/lancamentos/, "foguete"], [/terra vista/, "globo"],
  [/foto do espaco/, "camera"], [/historia/, "historia"],
  [/animes|series/, "tv"], [/musicas/, "musica"], [/jogos/, "controle"],
  [/receita/, "talheres"], [/avioes/, "aviao"], [/terremotos/, "atividade"],
  [/frase/, "aspas"], [/populacao/, "pessoas"],
  [/relogio mundial/, "globo"], [/contagem/, "ampulheta"],
  [/qr code/, "qr"], [/senha/, "cadeado"], [/unidades/, "regua"],
  [/desconto/, "porcento"], [/tradutor/, "globo"]
];
const ICONES_ABA = { agora: "relogio", dinheiro: "moeda", brasil: "pin",
  ceu: "nuvem", espaco: "planeta", cultura: "livro",
  curiosidades: "atividade", utilidades: "ajustes" };
function iconeHTML(titulo, aba) {
  const t = normalizarTexto(titulo);
  const achado = ICONES_CARD.find(([re]) => re.test(t));
  const id = achado ? achado[1] : (ICONES_ABA[aba] || "ajustes");
  return '<span class="card-icone" aria-hidden="true">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    '<use href="#i-' + id + '"/></svg></span>';
}
const normalizarTexto = s => String(s ?? "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function lerLocal(chave, padrao) {
  try {
    const v = JSON.parse(localStorage.getItem(chave) || "null");
    return v === null || v === undefined ? padrao : v;
  } catch (e) { return padrao; }
}
function gravarLocal(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch (e) {}
}

/* ---------- ajustes: tema, fonte, movimento, alvos ---------- */
let ajustes = Object.assign({
  tema: "escuro", fonte: 100, alvos: false,
  movimento: window.matchMedia("(prefers-reduced-motion: reduce)").matches
}, lerLocal("ares-ajustes", {}));
if (!["escuro", "claro", "contraste", "sepia"].includes(ajustes.tema))
  ajustes.tema = "escuro";
ajustes.fonte = Math.min(130, Math.max(90, Number(ajustes.fonte) || 100));
function movimentoReduzido() {
  return !!ajustes.movimento ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function aplicarAjustes() {
  const raiz = document.documentElement;
  raiz.dataset.tema = ajustes.tema;
  raiz.style.setProperty("--escala", ajustes.fonte / 100);
  raiz.classList.toggle("sem-movimento", !!ajustes.movimento);
  raiz.classList.toggle("alvos-grandes", !!ajustes.alvos);
  document.querySelectorAll("[data-tema-opcao]").forEach(b =>
    b.setAttribute("aria-pressed",
      String(b.dataset.temaOpcao === ajustes.tema)));
  const fonte = $("ajuste-fonte");
  if (fonte && Number(fonte.value) !== ajustes.fonte) fonte.value = ajustes.fonte;
  const valor = $("ajuste-fonte-valor");
  if (valor) valor.textContent = ajustes.fonte + "%";
  const mov = $("ajuste-movimento");
  if (mov) mov.checked = !!ajustes.movimento;
  const alv = $("ajuste-alvos");
  if (alv) alv.checked = !!ajustes.alvos;
  gravarLocal("ares-ajustes", ajustes);
}
document.querySelectorAll("[data-tema-opcao]").forEach(b =>
  b.addEventListener("click", () => {
    ajustes.tema = b.dataset.temaOpcao; aplicarAjustes();
  }));
if ($("ajuste-fonte")) $("ajuste-fonte").addEventListener("input", e => {
  ajustes.fonte = Number(e.target.value); aplicarAjustes();
});
if ($("ajuste-movimento"))
  $("ajuste-movimento").addEventListener("change", e => {
    ajustes.movimento = e.target.checked; aplicarAjustes();
  });
if ($("ajuste-alvos")) $("ajuste-alvos").addEventListener("change", e => {
  ajustes.alvos = e.target.checked; aplicarAjustes();
});
aplicarAjustes();

/* ---------- favoritos ("Meus cards" no hub) ---------- */
let favoritos = lerLocal("ares-favoritos", []);
if (!Array.isArray(favoritos)) favoritos = [];
favoritos = favoritos.filter(f => f && f.titulo && f.aba);
function ehFavorito(titulo, aba) {
  return favoritos.some(f => f.titulo === titulo && f.aba === aba);
}
function alternarFavorito(titulo, aba) {
  if (ehFavorito(titulo, aba))
    favoritos = favoritos.filter(f => !(f.titulo === titulo && f.aba === aba));
  else favoritos.push({ titulo, aba });
  gravarLocal("ares-favoritos", favoritos);
  renderizarFavoritos();
  atualizarEstrelas();
}
function atualizarEstrelas(uma) {
  (uma ? [uma] : document.querySelectorAll(".card-estrela")).forEach(b => {
    const marcado = ehFavorito(b.dataset.titulo, b.dataset.aba);
    b.classList.toggle("marcada", marcado);
    const simbolo = marcado ? "★" : "☆";
    if (b.textContent !== simbolo) b.textContent = simbolo;
    b.setAttribute("aria-pressed", String(marcado));
    b.setAttribute("aria-label",
      (marcado ? "Desfavoritar " : "Favoritar ") + b.dataset.titulo);
  });
}
function renderizarFavoritos() {
  const lista = $("fav-lista"), vazio = $("fav-vazio");
  if (!lista) return;
  if (vazio) vazio.hidden = favoritos.length > 0;
  lista.innerHTML = favoritos.map((f, i) =>
    '<div class="fav-item">' +
    '<button type="button" class="fav-ir" data-acao="ir" data-idx="' + i + '">' +
      iconeHTML(f.titulo, f.aba) + "<span>" + esc(f.titulo) +
      "<small>" + esc(NOMES_ABAS[f.aba] || f.aba) + "</small></span></button>" +
    '<button type="button" class="fav-mini" data-acao="subir" data-idx="' + i +
      '" aria-label="Subir ' + esc(f.titulo) + '"' + (i === 0 ? " disabled" : "") + ">↑</button>" +
    '<button type="button" class="fav-mini" data-acao="descer" data-idx="' + i +
      '" aria-label="Descer ' + esc(f.titulo) + '"' +
      (i === favoritos.length - 1 ? " disabled" : "") + ">↓</button>" +
    '<button type="button" class="fav-mini" data-acao="remover" data-idx="' + i +
      '" aria-label="Remover ' + esc(f.titulo) + ' dos favoritos">✕</button>' +
    "</div>").join("");
}
if ($("fav-lista")) $("fav-lista").addEventListener("click", e => {
  const b = e.target.closest("button[data-acao]");
  if (!b || b.disabled) return;
  const i = Number(b.dataset.idx), fav = favoritos[i];
  if (!fav) return;
  if (b.dataset.acao === "ir") irParaCard(fav.titulo, fav.aba);
  else if (b.dataset.acao === "remover") alternarFavorito(fav.titulo, fav.aba);
  else {
    const j = b.dataset.acao === "subir" ? i - 1 : i + 1;
    if (j < 0 || j >= favoritos.length) return;
    [favoritos[i], favoritos[j]] = [favoritos[j], favoritos[i]];
    gravarLocal("ares-favoritos", favoritos);
    renderizarFavoritos();
  }
});
renderizarFavoritos();

/* ---------- prévia/expansão genérica dos cards ---------- */
const previaCallbacks = new WeakMap();
let previaSessao = {};
try { previaSessao = JSON.parse(sessionStorage.getItem("ares-previas") || "{}"); }
catch (e) { previaSessao = {}; }
function tituloDoCard(card) {
  const rotulo = card.querySelector(":scope > .card-topo > .label, :scope > .label");
  return rotulo ? rotulo.textContent.trim() : "";
}
function abaDoCard(card) {
  const secao = card.closest(".categoria");
  return secao ? secao.dataset.categoria : "";
}
function atualizarBotaoPrevia(card) {
  const botao = card.querySelector(":scope > .card-topo > .card-alternar");
  if (!botao) return;
  const expandido = card.classList.contains("expandido");
  const interativo = !!card.querySelector(
    "input, select, textarea, canvas, .mapa-vivo, #e3d-palco");
  const texto = expandido ? "Fechar" : (interativo ? "Abrir" : "Ver");
  if (botao.dataset.texto !== texto) {
    botao.dataset.texto = texto;
    botao.innerHTML = texto + ' <span aria-hidden="true">▾</span>';
  }
  botao.setAttribute("aria-expanded", String(expandido));
  botao.setAttribute("aria-label",
    (expandido ? "Recolher " : "Expandir ") + tituloDoCard(card));
}
function processarCard(card) {
  if (!card || card.dataset.previa === "nao") return;
  const secao = card.closest(".categoria");
  if (!secao || ["hub", "olympus"].includes(secao.dataset.categoria)) return;
  if (card.closest("#bib-leitor")) return; /* leitor sempre aberto */
  const rotulo = card.querySelector(":scope > .label") ||
                 card.querySelector(":scope > .card-topo > .label");
  if (!rotulo || !rotulo.textContent.trim()) return;
  const titulo = rotulo.textContent.trim(), aba = secao.dataset.categoria;
  let topo = card.querySelector(":scope > .card-topo");
  if (!topo) {
    topo = document.createElement("div");
    topo.className = "card-topo";
    card.insertBefore(topo, card.firstChild);
    topo.appendChild(rotulo);
    const estrela = document.createElement("button");
    estrela.type = "button"; estrela.className = "card-estrela";
    topo.appendChild(estrela);
    const alternar = document.createElement("button");
    alternar.type = "button"; alternar.className = "card-alternar";
    topo.appendChild(alternar);
  }
  if (!topo.querySelector(".card-icone"))
    topo.insertAdjacentHTML("afterbegin", iconeHTML(titulo, aba));
  const estrela = topo.querySelector(".card-estrela");
  estrela.dataset.titulo = titulo; estrela.dataset.aba = aba;
  /* candidatos: filhos do card ou do corpo único dele */
  let candidatos = [...card.children].filter(el => el !== topo &&
    !el.classList.contains("previa-auto"));
  const diretoEssencial = candidatos.some(el =>
    el.matches(".big, .detail, .dezenas, ul.lista"));
  if (!diretoEssencial && candidatos.length === 1 &&
      candidatos[0].children.length > 1)
    candidatos = [...candidatos[0].children];
  let viuDetail = false, temOculto = false, temResumo = false;
  candidatos.forEach(el => {
    el.classList.remove("so-expandido", "previa-resumo", "previa-lista");
    let visivel;
    if (el.dataset && el.dataset.previa === "visivel") visivel = true;
    else if (el.dataset && el.dataset.previa === "oculto") visivel = false;
    else if (el.matches(".big, .dezenas, .medidor, .selo, .badge"))
      visivel = true;
    else if (el.matches(".detail") && !viuDetail) {
      visivel = true; viuDetail = true; el.classList.add("previa-resumo");
    } else if (el.matches("ul.lista")) {
      visivel = true; el.classList.add("previa-lista");
    } else visivel = false;
    if (visivel) temResumo = true;
    else { el.classList.add("so-expandido"); temOculto = true; }
  });
  let auto = card.querySelector(":scope > .previa-auto");
  if (!temResumo && temOculto) {
    if (!auto) {
      auto = document.createElement("div");
      auto.className = "detail previa-auto";
      topo.after(auto);
    }
    const texto = card.dataset.resumo ||
      "Toque em Abrir.";
    if (auto.textContent !== texto) auto.textContent = texto;
  } else if (auto) auto.remove();
  const recolhivel = temOculto ||
    !!card.querySelector("ul.lista.previa-lista");
  card.classList.toggle("recolhivel", recolhivel);
  const alternar = topo.querySelector(".card-alternar");
  if (alternar) alternar.hidden = !recolhivel;
  if (recolhivel && !card.dataset.previaEstado) {
    card.dataset.previaEstado = "1";
    const guardado = previaSessao[aba + "|" + titulo];
    card.classList.toggle("expandido",
      guardado !== undefined ? !!guardado : card.dataset.previa === "aberto");
  }
  atualizarBotaoPrevia(card);
  atualizarEstrelas(estrela);
}
function definirExpandido(card, expandir, forcar) {
  if (!card || !card.classList.contains("recolhivel")) return;
  if (card.classList.contains("expandido") === expandir && !forcar) {
    atualizarBotaoPrevia(card); return;
  }
  const alturaAntes = card.offsetHeight;
  card.classList.toggle("expandido", expandir);
  atualizarBotaoPrevia(card);
  previaSessao[abaDoCard(card) + "|" + tituloDoCard(card)] = expandir ? 1 : 0;
  try { sessionStorage.setItem("ares-previas", JSON.stringify(previaSessao)); }
  catch (e) {}
  const cb = previaCallbacks.get(card);
  if (expandir) {
    if (cb && cb.aoExpandir && (!cb.umaVez || !cb.jaExpandiu)) {
      cb.jaExpandiu = true;
      try {
        const r = cb.aoExpandir(card);
        if (r && r.catch) r.catch(() => {});
      } catch (e) { /* card falha sozinho */ }
    }
    /* mapa/3D/gráfico que nasceram recolhidos recalculam o tamanho */
    requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
  } else if (cb && cb.aoRecolher) {
    try { cb.aoRecolher(card); } catch (e) {}
  }
  if (!movimentoReduzido() && card.animate && alturaAntes) {
    const alturaDepois = card.offsetHeight;
    if (alturaAntes !== alturaDepois)
      card.animate([{ height: alturaAntes + "px" },
                    { height: alturaDepois + "px" }],
                   { duration: 230, easing: "ease-out" });
  }
}
function encontrarCard(titulo, aba) {
  const secao = document.querySelector(
    '.categoria[data-categoria="' + aba + '"]');
  if (!secao) return null;
  const alvo = normalizarTexto(titulo);
  const cards = [...secao.querySelectorAll(".card")];
  return cards.find(c => normalizarTexto(tituloDoCard(c)) === alvo) ||
         cards.find(c => normalizarTexto(tituloDoCard(c)).startsWith(alvo)) ||
         cards.find(c => normalizarTexto(tituloDoCard(c)).includes(alvo)) ||
         null;
}
window.AresPrevia = {
  registrar(card, opcoes) {
    if (!card) return card;
    opcoes = opcoes || {};
    const anterior = previaCallbacks.get(card) || {};
    previaCallbacks.set(card, Object.assign({}, anterior, opcoes,
      { jaExpandiu: anterior.jaExpandiu }));
    if (opcoes.aberto) card.dataset.previa = "aberto";
    processarCard(card);
    if (card.classList.contains("expandido"))
      definirExpandido(card, true, true);
    return card;
  },
  expandir(alvo, aba) {
    const card = typeof alvo === "string" ? encontrarCard(alvo, aba) : alvo;
    if (card) { processarCard(card); definirExpandido(card, true); }
    return card;
  },
  recolher(alvo, aba) {
    const card = typeof alvo === "string" ? encontrarCard(alvo, aba) : alvo;
    if (card) { processarCard(card); definirExpandido(card, false); }
    return card;
  },
  alternar(alvo, aba) {
    const card = typeof alvo === "string" ? encontrarCard(alvo, aba) : alvo;
    if (card) {
      processarCard(card);
      definirExpandido(card, !card.classList.contains("expandido"));
    }
    return card;
  }
};
/* clique: estrela não expande; cabeçalho/botão alterna; tocar na
   prévia recolhida expande. Botão de verdade: Enter/Espaço ok. */
document.querySelector(".wrap").addEventListener("click", e => {
  const estrela = e.target.closest(".card-estrela");
  if (estrela) {
    e.stopPropagation();
    alternarFavorito(estrela.dataset.titulo, estrela.dataset.aba);
    return;
  }
  const alternar = e.target.closest(".card-alternar");
  if (alternar) {
    const card = alternar.closest(".card");
    definirExpandido(card, !card.classList.contains("expandido"));
    return;
  }
  const topo = e.target.closest(".card-topo");
  if (topo) {
    const card = topo.closest(".card");
    if (card.classList.contains("recolhivel"))
      definirExpandido(card, !card.classList.contains("expandido"));
    return;
  }
  const card = e.target.closest(".card.recolhivel:not(.expandido)");
  if (card && !e.target.closest("a, button, input, select, textarea, label"))
    definirExpandido(card, true);
});
/* Enxugamento (21/12/2026): só o essencial de cada aba fica.
   Cards fora da lista são removidos ao nascer; o código deles
   continua nos módulos (arquivado/reversível), só não aparece
   nem entra na busca. Lista completa em arquivo-lotes/. */
const CARDS_FORA = new Set(["Ano em progresso", "Aurora agora", "Bancos e Pix — códigos", "Bichos e plantas perto de você", "Boletim Focus · o que o mercado espera", "Buscar livros", "CDI", "CO₂ do planeta", "Calor e conforto", "Carta de Magic do dia", "Chance de arco-íris", "Cometas da vez", "Contador de texto", "Câmara dos Deputados — proposições recentes", "De onde é este DDD?", "Dólar nos últimos 30 dias", "Estação do ano", "Ethereum", "Exoplaneta do dia", "Fato inútil do dia (em inglês)", "Fórmula 1", "Gorjeta e divisão da conta", "Idade exata", "Instalar o Ares como app", "Libra", "Livro do dia", "Lotofácil", "Lua detalhada — distância da Terra", "Mar e ondas", "Medo e Ganância · cripto", "Neste dia, o clima", "Notícias do espaço", "Obra de arte do dia", "Ouro", "Pessoas no espaço agora", "Pokémon do dia", "Poupança x CDI", "Prata", "Próxima chuva de meteoros", "Puzzle de xadrez do dia", "Queimadas no Brasil", "Quina", "Quiz rápido (em inglês)", "Rios e cheia", "Salário mínimo no tempo", "Satélites passando", "Senado — matérias recentes", "Simulador de juros compostos", "Sua cidade em números", "Tabela FIPE · quanto vale o carro", "Tecnologia · Hacker News", "Tempestade solar", "Timemania", "Top 10 criptos", "Validador de CPF e CNPJ", "Vulcões em atividade"]);
function podarCard(card) {
  if (card && CARDS_FORA.has(tituloDoCard(card))) { card.remove(); return true; }
  return false;
}
let podaAgendada = false;
function limparSubsecoesVazias() {
  if (podaAgendada) return; podaAgendada = true;
  setTimeout(() => { podaAgendada = false;
    document.querySelectorAll(".categoria .card").forEach(podarCard);
    document.querySelectorAll(".categoria h3.sub").forEach(h => {
      const grade = h.nextElementSibling;
      const vazia = !grade || !grade.querySelector(".card");
      h.hidden = vazia; if (grade) grade.hidden = vazia;
    });
  }, 60);
}
/* cards que nascem depois entram no sistema sozinhos */
const previaFila = new Set();
let previaAgendado = false;
function agendarProcessamento(card) {
  if (!card || podarCard(card)) { limparSubsecoesVazias(); return; }
  previaFila.add(card);
  if (previaAgendado) return;
  previaAgendado = true;
  requestAnimationFrame(() => {
    previaAgendado = false;
    const lote = [...previaFila];
    previaFila.clear();
    lote.forEach(c => { try { processarCard(c); } catch (e) {} });
  });
}
new MutationObserver(mutacoes => {
  for (const m of mutacoes) for (const no of m.addedNodes) {
    if (no.nodeType !== 1) continue;
    if (no.classList && no.classList.contains("card"))
      agendarProcessamento(no);
    if (no.querySelectorAll)
      no.querySelectorAll(".card").forEach(agendarProcessamento);
    const pai = no.closest ? no.closest(".card") : null;
    if (pai) agendarProcessamento(pai);
  }
}).observe(document.querySelector(".wrap"), { childList: true, subtree: true });
document.querySelectorAll(".categoria .card").forEach(c => {
  if (!podarCard(c)) processarCard(c);
});
limparSubsecoesVazias();

/* ---------- navegação até um card (busca, favorito, atalho) ---------- */
function irParaCard(titulo, aba) {
  abrirAba(aba);
  let tentativas = 0;
  const procurar = () => {
    const card = encontrarCard(titulo, aba);
    if (card) {
      processarCard(card);
      definirExpandido(card, true);
      card.classList.add("destacado");
      card.scrollIntoView({ block: "center",
        behavior: movimentoReduzido() ? "auto" : "smooth" });
      setTimeout(() => card.classList.remove("destacado"), 2600);
      return;
    }
    /* módulo da aba (e extras) ainda carregando: tenta por ~6s */
    if (++tentativas < 40) setTimeout(procurar, 150);
  };
  setTimeout(procurar, 60);
}

/* ---------- busca dentro do app (catálogo preguiçoso) ---------- */
const catalogoExtras = [];
let buscaAberta = false, buscaCatalogoTentado = false, quemAbriuBusca = null;
window.AresCatalogo = {
  registrar(entradas) {
    if (!Array.isArray(entradas)) return;
    entradas.forEach(e => {
      if (!e || !e.titulo || !e.aba) return;
      const item = { titulo: String(e.titulo), aba: String(e.aba),
                     sinonimos: String(e.sinonimos || "") };
      if (!catalogoExtras.some(x => x.aba === item.aba &&
          normalizarTexto(x.titulo) === normalizarTexto(item.titulo)))
        catalogoExtras.push(item);
    });
    if (buscaAberta) renderizarBusca();
  }
};
function entradasBusca() {
  let base;
  if (Array.isArray(window.AresCatalogoBase))
    base = window.AresCatalogoBase.map(e =>
      ({ titulo: e[0], aba: e[1], sinonimos: e[2] || "" }));
  else /* catálogo falhou: usa os cards que já estão na página */
    base = [...document.querySelectorAll(".categoria .card")]
      .map(c => ({ titulo: tituloDoCard(c), aba: abaDoCard(c), sinonimos: "" }))
      .filter(e => e.titulo && !["hub", "olympus"].includes(e.aba));
  const vistos = new Set(), todas = [];
  [...base, ...catalogoExtras].forEach(e => {
    const chave = e.aba + "|" + normalizarTexto(e.titulo);
    if (!vistos.has(chave)) { vistos.add(chave); todas.push(e); }
  });
  return todas;
}
function renderizarBusca() {
  const entrada = $("busca-entrada"), caixa = $("busca-resultados"),
        conta = $("busca-conta");
  if (!entrada || !caixa) return;
  const consulta = normalizarTexto(entrada.value);
  const termos = consulta.split(/\s+/).filter(Boolean);
  const achados = entradasBusca().map(e => {
    const titulo = normalizarTexto(e.titulo);
    const texto = titulo + " " + normalizarTexto(e.sinonimos) + " " +
                  normalizarTexto(NOMES_ABAS[e.aba] || e.aba);
    if (!termos.every(t => texto.includes(t))) return null;
    const pontos = !consulta ? 0
      : titulo.startsWith(consulta) ? 0
      : titulo.includes(consulta) ? 1 : 2;
    return { e, pontos };
  }).filter(Boolean)
    .sort((a, b) => a.pontos - b.pontos ||
                    a.e.titulo.localeCompare(b.e.titulo, "pt-BR"));
  conta.textContent = achados.length === 0
    ? "Nenhum card com esse nome. Tente outra palavra."
    : achados.length + (achados.length === 1 ? " card" : " cards") +
      (achados.length > 40 ? " — mostrando os 40 primeiros" : "");
  caixa.innerHTML = achados.slice(0, 40).map(({ e }) =>
    '<button type="button" class="busca-item" data-titulo="' + esc(e.titulo) +
    '" data-aba="' + esc(e.aba) + '">' + iconeHTML(e.titulo, e.aba) +
    "<span>" + esc(e.titulo) +
    "<small>" + esc(NOMES_ABAS[e.aba] || e.aba) + "</small></span></button>").join("");
}
async function abrirBusca() {
  quemAbriuBusca = document.activeElement;
  buscaAberta = true;
  $("busca-fundo").hidden = false;
  $("busca-caixa").hidden = false;
  renderizarBusca();
  $("busca-entrada").focus();
  if (!buscaCatalogoTentado) {
    buscaCatalogoTentado = true;
    await carregarBiblioteca("catalogo-busca.js");
    if (buscaAberta) renderizarBusca();
  }
}
function fecharBusca(devolverFoco = true) {
  buscaAberta = false;
  $("busca-fundo").hidden = true;
  $("busca-caixa").hidden = true;
  if (devolverFoco && quemAbriuBusca && quemAbriuBusca.focus)
    quemAbriuBusca.focus();
}
if ($("hub-busca")) $("hub-busca").addEventListener("click", abrirBusca);
if ($("hub-busca-abrir"))
  $("hub-busca-abrir").addEventListener("click", abrirBusca);
if ($("hub-ajustes-ir")) $("hub-ajustes-ir").addEventListener("click", () =>
  $("hub-ajustes").scrollIntoView({ block: "start",
    behavior: movimentoReduzido() ? "auto" : "smooth" }));
if ($("busca-fechar"))
  $("busca-fechar").addEventListener("click", () => fecharBusca());
if ($("busca-fundo"))
  $("busca-fundo").addEventListener("click", () => fecharBusca());
if ($("busca-entrada")) {
  $("busca-entrada").addEventListener("input", renderizarBusca);
  $("busca-entrada").addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); fecharBusca(); }
    else if (e.key === "Enter" || e.key === "ArrowDown") {
      const primeiro = $("busca-resultados").querySelector(".busca-item");
      if (primeiro) {
        e.preventDefault();
        if (e.key === "Enter") primeiro.click(); else primeiro.focus();
      }
    }
  });
}
if ($("busca-resultados")) {
  $("busca-resultados").addEventListener("click", e => {
    const item = e.target.closest(".busca-item");
    if (!item) return;
    fecharBusca(false);
    irParaCard(item.dataset.titulo, item.dataset.aba);
  });
  $("busca-resultados").addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); fecharBusca(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const itens = [...$("busca-resultados").querySelectorAll(".busca-item")];
    const i = itens.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const alvo = e.key === "ArrowDown"
      ? itens[Math.min(i + 1, itens.length - 1)]
      : (i === 0 ? $("busca-entrada") : itens[i - 1]);
    alvo.focus();
  });
}

/* ---------- atalhos do ícone (?atalho=busca|qr) ---------- */
function tratarAtalho() {
  try {
    const atalho = new URLSearchParams(location.search).get("atalho");
    if (!atalho) return;
    history.replaceState(null, "", location.pathname + location.hash);
    if (atalho === "busca") abrirBusca();
    else if (atalho === "qr" || atalho === "utilidades")
      irParaCard("Gerador de QR Code", "utilidades");
    else if (NOMES_ABAS[atalho]) abrirAba(atalho);
  } catch (e) { /* atalho é bônus */ }
}

/* ---------- expansão das 50 ideias (módulos por aba) ----------
   Cada aba-*.js só baixa ao abrir a aba dele e anexa seus cards
   na seção; abrir o app (hub) não carrega módulo nenhum. */
function ctxAba(categoria) {
  return {
    categoria, esc, urlSegura, brl, buscarJSON, buscarRobo,
    carregarBiblioteca, previa: window.AresPrevia,
    catalogo: window.AresCatalogo,
    getPosicao: () => posicaoAtual,
    pedirLocalizacao: pedirLocalizacaoAres,
    aoLocalizar: cb => { ouvintesLocalizacao.push(cb); },
    secao: document.querySelector('.categoria[data-categoria="' + categoria + '"]')
  };
}
[["agora", "aba-agora.js", "AresAbaAgora"],
 ["dinheiro", "aba-dinheiro.js", "AresAbaDinheiro"],
 ["brasil", "aba-brasil.js", "AresAbaBrasil"],
 ["ceu", "aba-ceu.js", "AresAbaCeu"],
 ["espaco", "aba-espaco.js", "AresAbaEspaco"],
 ["cultura", "aba-cultura.js", "AresAbaCultura"],
 ["curiosidades", "aba-curiosidades.js", "AresAbaCuriosidades"],
 ["utilidades", "aba-utilidades.js", "AresAbaUtilidades"]
].forEach(([categoria, arquivo, global]) => {
  registrar(categoria, async () => {
    try {
      if (await carregarBiblioteca(arquivo) && window[global]) {
        const r = window[global].iniciar(ctxAba(categoria));
        if (r && r.catch) r.catch(() => { /* módulo falha sozinho */ });
      }
    } catch (e) { /* módulo falha sozinho */ }
  });
});

/* abre sempre no Hub, sem baixar módulo nenhum; cada aba
   (Olympus incluída) só carrega quando aberta */
abrirAba("hub");
tratarAtalho();
} /* fim do modo-app */
