/* ================================================================
   Ares — Mapa: radar de chuva (RainViewer) e aviões ao vivo.
   Módulo preguiçoso: o coordenador só carrega este arquivo ao abrir
   a aba Céu e clima ou Curiosidades ao vivo; ele, por sua vez, só
   então baixa o MapLibre GL JS local (maplibre-gl.js/.css, mesma
   pasta, sem CDN). Nada aqui pede geolocalização: recebe lat/lon
   já arredondados de quem chama (e arredonda de novo, por defesa).
   Base: OpenFreeMap (estilo "dark" recolorido para preto/cinza,
   acento vermelho pontual, sem glow).
   API: window.AresMapa = { iniciarRadar, iniciarAvioes, pausar,
   retomar, destruir, atualizarLocalizacao, estado } — ver o
   cabeçalho de cada função. Atualizações só com a instância ativa
   E o documento visível E o elemento visível na página.
   ================================================================ */
(function () {
  "use strict";

  /* ---------- constantes e listas de permissão ---------- */
  var ESTILO_URL = "https://tiles.openfreemap.org/styles/dark";
  var HOSTS_MAPA = ["tiles.openfreemap.org", "tilecache.rainviewer.com"];
  var RAIN_MANIFESTO = "https://api.rainviewer.com/public/weather-maps.json";
  var RAIN_HOST = "https://tilecache.rainviewer.com";
  var CENTRO_BRASIL = [-52.0, -14.2]; /* [lon, lat] sem localização salva */
  var VERMELHO = "#e11d2e";
  var reduzMovimento = !!(window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* Pasta deste script, para achar maplibre-gl.js/.css ao lado dele
     (funciona no GitHub Pages e em teste local). */
  var BASE = (function () {
    var s = document.currentScript;
    if (s && s.src) return s.src.replace(/[^/]*$/, "");
    return "";
  })();

  /* ---------- utilidades ---------- */
  function num(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function limitar(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function arred2(v) { return Math.round(v * 100) / 100; }
  function textoSeguro(v, max) {
    if (typeof v !== "string") return "";
    return v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max || 40);
  }
  function coordsValidas(lat, lon) {
    lat = num(lat); lon = num(lon);
    if (lat === null || lon === null) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat: arred2(lat), lon: arred2(lon) };
  }
  function urlPermitida(u, hosts) {
    try {
      var url = new URL(u, window.location.href);
      if (url.protocol !== "https:" && url.origin !== window.location.origin) return false;
      return hosts.indexOf(url.hostname) !== -1 ||
        url.origin === window.location.origin;
    } catch (e) { return false; }
  }
  function buscarJSON(url, timeoutMs, sinalExterno) {
    return new Promise(function (resolve, reject) {
      var ctrl = ("AbortController" in window) ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || 12000);
      var aoAbortar = function () { if (ctrl) ctrl.abort(); };
      if (sinalExterno) {
        if (sinalExterno.aborted) { clearTimeout(timer); reject(new Error("abortado")); return; }
        sinalExterno.addEventListener("abort", aoAbortar);
      }
      fetch(url, { signal: ctrl ? ctrl.signal : undefined, credentials: "omit",
                   referrerPolicy: "no-referrer" })
        .then(function (r) {
          if (!r.ok) { var e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
          return r.json();
        })
        .then(resolve, reject)
        .then(function () {
          clearTimeout(timer);
          if (sinalExterno) sinalExterno.removeEventListener("abort", aoAbortar);
        });
    });
  }
  function horaFmt(ms, comSegundos) {
    try {
      return new Date(ms).toLocaleTimeString("pt-BR",
        comSegundos ? { hour: "2-digit", minute: "2-digit", second: "2-digit" }
                    : { hour: "2-digit", minute: "2-digit" });
    } catch (e) { return ""; }
  }
  function distanciaKm(lat1, lon1, lat2, lon2) {
    var rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  /* ---------- carregamento preguiçoso do MapLibre local ---------- */
  var promessaLib = null;
  function carregarLib() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    if (promessaLib) return promessaLib;
    promessaLib = new Promise(function (resolve, reject) {
      var css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = BASE + "maplibre-gl.css";
      document.head.appendChild(css);
      var js = document.createElement("script");
      js.src = BASE + "maplibre-gl.js";
      js.onload = function () {
        if (window.maplibregl) resolve(window.maplibregl);
        else reject(new Error("MapLibre não expôs window.maplibregl"));
      };
      js.onerror = function () {
        promessaLib = null;
        reject(new Error("não foi possível carregar maplibre-gl.js local"));
      };
      document.head.appendChild(js);
    });
    return promessaLib;
  }

  /* ---------- estilo OpenFreeMap recolorido preto/cinza ---------- */
  function cinzaDe(cor) {
    /* hex/rgb/hsl -> cinza pela luminância, comprimido p/ faixa escura */
    var r = null, g = null, b = null, m;
    if ((m = /^#([0-9a-f]{3,8})$/i.exec(cor))) {
      var h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split("").map(function (c) { return c + c; }).join("");
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    } else if ((m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(cor))) {
      r = +m[1]; g = +m[2]; b = +m[3];
    } else if ((m = /^hsla?\(\s*[\d.]+[ ,]+([\d.]+)%[ ,]+([\d.]+)%/.exec(cor))) {
      var l = +m[2] * 2.55; r = g = b = l;
    }
    if (r === null || !isFinite(r + g + b)) return cor;
    var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    var v = Math.round(limitar(6 + lum * 0.82, 6, 215));
    var hex = v.toString(16); if (hex.length < 2) hex = "0" + hex;
    return "#" + hex + hex + hex;
  }
  function recolorirValor(v) {
    if (typeof v === "string") {
      return /^(#|rgb|hsl)/.test(v) ? cinzaDe(v) : v;
    }
    if (Array.isArray(v)) return v.map(recolorirValor);
    return v;
  }
  function prepararEstilo(estilo) {
    if (!estilo || !Array.isArray(estilo.layers) || !estilo.sources) return null;
    /* Só fontes/glifos/sprites do próprio OpenFreeMap. */
    if (estilo.glyphs && !urlPermitida(estilo.glyphs.replace("{fontstack}", "x").replace("{range}", "0-255"), HOSTS_MAPA)) delete estilo.glyphs;
    if (estilo.sprite && !urlPermitida(estilo.sprite, HOSTS_MAPA)) delete estilo.sprite;
    Object.keys(estilo.sources).forEach(function (nome) {
      var f = estilo.sources[nome];
      var urls = [];
      if (f && f.url) urls.push(f.url);
      if (f && Array.isArray(f.tiles)) urls = urls.concat(f.tiles);
      var ok = urls.length && urls.every(function (u) {
        return urlPermitida(String(u).replace(/\{[zxy]\}/g, "0"), HOSTS_MAPA);
      });
      if (!ok) delete estilo.sources[nome];
    });
    estilo.layers = estilo.layers.filter(function (camada) {
      return camada && typeof camada.id === "string" &&
        (!camada.source || estilo.sources[camada.source]);
    });
    estilo.layers.forEach(function (camada) {
      var id = camada.id;
      camada.paint = camada.paint || {};
      Object.keys(camada.paint).forEach(function (prop) {
        if (/color/.test(prop)) camada.paint[prop] = recolorirValor(camada.paint[prop]);
      });
      /* Ajustes finos: fundo preto, água quase preta, rótulos claros
         com halo preto, rodovias principais em vermelho escuro
         (único acento), prédios discretos. Sem glow em nada. */
      if (camada.type === "background") camada.paint["background-color"] = "#050505";
      if (/^water/.test(id) && camada.type === "fill") camada.paint["fill-color"] = "#0a0c0e";
      if (/building/.test(id)) {
        if (camada.paint["fill-color"] !== undefined) camada.paint["fill-color"] = "#141414";
        if (camada.paint["fill-extrusion-color"] !== undefined) camada.paint["fill-extrusion-color"] = "#141414";
      }
      if (/motorway/.test(id) && /inner|subtle/.test(id) && camada.type === "line") {
        camada.paint["line-color"] = "#57111b";
      }
      if (camada.type === "symbol") {
        camada.paint["text-color"] = "#cfcfcf";
        camada.paint["text-halo-color"] = "#000000";
        camada.paint["text-halo-width"] = 1;
      }
      if (/boundary|admin/.test(id) && camada.type === "line") camada.paint["line-color"] = "#3d3d3d";
    });
    return estilo;
  }
  function estiloReserva() {
    /* Sem rede p/ o estilo: fundo escuro e as camadas de dados por
       cima — falha graciosa, nunca tela quebrada. */
    return { version: 8, sources: {}, layers: [
      { id: "fundo", type: "background", paint: { "background-color": "#050505" } }
    ] };
  }
  var promessaEstilo = null;
  function carregarEstilo() {
    if (!promessaEstilo) {
      promessaEstilo = buscarJSON(ESTILO_URL, 15000)
        .then(function (e) { return prepararEstilo(e) || estiloReserva(); })
        .catch(function () { promessaEstilo = null; return estiloReserva(); });
    }
    return promessaEstilo;
  }

  /* ---------- instâncias ---------- */
  var instancias = { radar: null, avioes: null };
  var localizacao = null; /* última lat/lon recebida (arredondada) */

  function elementoVisivel(inst) {
    return !!(inst.el && inst.el.getClientRects && inst.el.getClientRects().length);
  }
  function podeAtualizar(inst) {
    return inst.ativo && !document.hidden && elementoVisivel(inst);
  }
  function definirStatus(inst, texto) {
    inst.statusTexto = texto;
    if (inst.statusEl) inst.statusEl.textContent = texto;
    if (inst.opcoes.aoEstado) {
      try { inst.opcoes.aoEstado(texto, inst.tipo); } catch (e) { /* callback do chamador */ }
    }
  }

  var cssProprioInjetado = false;
  function injetarCssProprio() {
    if (cssProprioInjetado) return;
    cssProprioInjetado = true;
    var estilo = document.createElement("style");
    estilo.textContent =
      ".ares-mapa .maplibregl-map .maplibregl-ctrl-attrib{background-color:rgba(0,0,0,.82);color:#bdbdbd;" +
      "font-size:10.5px;padding:2px 7px}" +
      ".ares-mapa .maplibregl-ctrl-attrib a{color:#e8e8e8}" +
      ".ares-mapa .maplibregl-map .maplibregl-ctrl-group{background-color:#111;border:1px solid #333}" +
      ".ares-mapa .maplibregl-ctrl-group button{filter:invert(1)}" +
      ".ares-mapa .maplibregl-popup-content{background:#111;color:#eee;" +
      "border:1px solid #333;border-radius:10px}" +
      ".ares-mapa .maplibregl-popup-close-button{color:#eee}";
    document.head.appendChild(estilo);
  }

  function montarEstrutura(inst) {
    injetarCssProprio();
    var el = inst.el;
    el.textContent = "";
    el.classList.add("ares-mapa");
    if (!el.style.height && !el.clientHeight) el.style.height = (inst.opcoes.altura || 360) + "px";
    if (!el.style.position) el.style.position = "relative";
    el.style.background = "#050505";
    el.style.overflow = "hidden";
    el.style.borderRadius = el.style.borderRadius || "14px";

    var palco = document.createElement("div");
    palco.style.cssText = "position:absolute;inset:0;";
    el.appendChild(palco);
    inst.palco = palco;

    var barra = document.createElement("div");
    barra.setAttribute("role", "status");
    barra.style.cssText =
      "position:absolute;left:8px;top:8px;z-index:3;max-width:calc(100% - 64px);" +
      "background:rgba(0,0,0,.78);color:#e8e8e8;border:1px solid #333;" +
      "border-radius:10px;padding:6px 10px;font-size:12.5px;line-height:1.45;" +
      "pointer-events:none;";
    el.appendChild(barra);
    inst.statusEl = barra;
  }

  function criarMapa(inst, maplibregl, estilo) {
    var centro = localizacao ? [localizacao.lon, localizacao.lat] : CENTRO_BRASIL;
    var zoom = num(inst.opcoes.zoom) ||
      (localizacao ? (inst.tipo === "radar" ? 7 : 8) : 4);
    var mapa = new maplibregl.Map({
      container: inst.palco,
      style: estilo,
      center: centro,
      zoom: limitar(zoom, 2, 15),
      minZoom: 2,
      maxZoom: 15,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      /* Só domínios conhecidos entram no mapa. */
      transformRequest: function (url) {
        if (urlPermitida(url, HOSTS_MAPA)) return { url: url };
        return { url: "data:," };
      }
    });
    mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    /* Crédito da base vem automático do TileJSON do OpenFreeMap
       ("OpenFreeMap © OpenMapTiles Data from OpenStreetMap"); o do
       RainViewer entra pela atribuição da fonte do radar. */
    mapa.addControl(new maplibregl.AttributionControl({ compact: false }),
      "bottom-right");
    mapa.on("error", function () { /* tile falho não derruba o cartão */ });
    inst.mapa = mapa;
    return mapa;
  }

  function camadaDeRotulos(mapa) {
    var camadas = (mapa.getStyle() && mapa.getStyle().layers) || [];
    for (var i = 0; i < camadas.length; i++) {
      if (camadas[i].type === "symbol") return camadas[i].id;
    }
    return undefined;
  }

  function desenharCentro(inst) {
    var mapa = inst.mapa;
    if (!mapa || !localizacao) return;
    var dados = { type: "FeatureCollection", features: [{
      type: "Feature", geometry: { type: "Point",
        coordinates: [localizacao.lon, localizacao.lat] }, properties: {}
    }] };
    if (mapa.getSource("ares-centro")) {
      mapa.getSource("ares-centro").setData(dados);
      return;
    }
    mapa.addSource("ares-centro", { type: "geojson", data: dados });
    mapa.addLayer({ id: "ares-centro-anel", type: "circle", source: "ares-centro",
      paint: { "circle-radius": 9, "circle-color": "rgba(0,0,0,0)",
               "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
    mapa.addLayer({ id: "ares-centro-ponto", type: "circle", source: "ares-centro",
      paint: { "circle-radius": 4.5, "circle-color": VERMELHO,
               "circle-stroke-color": "#000000", "circle-stroke-width": 1 } });
  }

  /* ================= RADAR (RainViewer) =================
     Grátis p/ uso pessoal/educacional, sem chave. Limites atuais do
     plano gratuito: só quadros passados (~2 h, a cada 10 min), zoom
     nativo até 7 (acima disso a imagem estica), um esquema de cor,
     sem nowcast/satélite, crédito visível obrigatório. */
  function validarManifesto(d) {
    if (!d || d.host !== RAIN_HOST || !d.radar) return null;
    function quadros(lista, rotulo) {
      if (!Array.isArray(lista)) return [];
      return lista.filter(function (q) {
        return q && isFinite(num(q.time)) &&
          typeof q.path === "string" && /^\/v2\/radar\/[A-Za-z0-9_-]+$/.test(q.path);
      }).map(function (q) {
        return { tempo: num(q.time) * 1000, path: q.path, rotulo: rotulo };
      });
    }
    var todos = quadros(d.radar.past, "passado").concat(quadros(d.radar.nowcast, "previsão"));
    todos.sort(function (a, b) { return a.tempo - b.tempo; });
    return todos.length ? todos.slice(-13) : null;
  }

  function aplicarQuadrosRadar(inst, quadros) {
    var mapa = inst.mapa;
    var antes = camadaDeRotulos(mapa);
    /* Remove quadros antigos que saíram da janela. */
    (inst.quadros || []).forEach(function (q) {
      if (!quadros.some(function (n) { return n.path === q.path; })) {
        if (mapa.getLayer("ares-radar-" + q.path)) mapa.removeLayer("ares-radar-" + q.path);
        if (mapa.getSource("ares-radar-" + q.path)) mapa.removeSource("ares-radar-" + q.path);
      }
    });
    quadros.forEach(function (q) {
      var id = "ares-radar-" + q.path;
      if (!mapa.getSource(id)) {
        mapa.addSource(id, { type: "raster", tileSize: 256, maxzoom: 7,
          tiles: [RAIN_HOST + q.path + "/256/{z}/{x}/{y}/2/1_1.png"],
          attribution: '<a href="https://www.rainviewer.com/" target="_blank" ' +
            'rel="noopener">Weather data by RainViewer</a>'  });
      }
      if (!mapa.getLayer(id)) {
        mapa.addLayer({ id: id, type: "raster", source: id,
          paint: { "raster-opacity": 0, "raster-fade-duration": 0 } }, antes);
      }
    });
    inst.quadros = quadros;
    inst.quadroAtual = quadros.length - 1;
    mostrarQuadroRadar(inst, inst.quadroAtual);
  }

  function mostrarQuadroRadar(inst, indice) {
    if (!inst.mapa || !inst.quadros || !inst.quadros.length) return;
    inst.quadroAtual = ((indice % inst.quadros.length) + inst.quadros.length) % inst.quadros.length;
    inst.quadros.forEach(function (q, i) {
      var id = "ares-radar-" + q.path;
      if (inst.mapa.getLayer(id)) {
        inst.mapa.setPaintProperty(id, "raster-opacity",
          i === inst.quadroAtual ? 0.78 : 0);
      }
    });
    var q = inst.quadros[inst.quadroAtual];
    var idadeMin = Math.max(0, Math.round((Date.now() - q.tempo) / 60000));
    definirStatus(inst,
      "Radar de chuva " + horaFmt(q.tempo) +
      (q.rotulo === "previsão" ? " (previsão)" :
        idadeMin <= 1 ? " (agora)" : " (há " + idadeMin + " min)") +
      " · quadro " + (inst.quadroAtual + 1) + "/" + inst.quadros.length +
      (reduzMovimento ? " · animação desligada (movimento reduzido)" : "") +
      " · Weather data by RainViewer");
  }

  function buscarRadar(inst) {
    if (!podeAtualizar(inst) || inst.buscando) return Promise.resolve();
    inst.buscando = true;
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    inst.ctrlBusca = ctrl;
    return buscarJSON(RAIN_MANIFESTO, 12000, ctrl && ctrl.signal)
      .then(function (d) {
        var quadros = validarManifesto(d);
        if (!quadros) throw new Error("manifesto inesperado");
        inst.ultimaBusca = Date.now();
        inst.falhas = 0;
        if (inst.mapaCarregado) aplicarQuadrosRadar(inst, quadros);
        else inst.quadrosPendentes = quadros;
      })
      .catch(function (e) {
        if (e && e.message === "abortado") return;
        inst.falhas = (inst.falhas || 0) + 1;
        if (!inst.quadros) {
          definirStatus(inst, "Radar indisponível agora — o mapa continua " +
            "funcionando e tenta de novo em alguns minutos. " +
            "Weather data by RainViewer");
        }
      })
      .then(function () { inst.buscando = false; });
  }

  function ligarTimersRadar(inst) {
    desligarTimers(inst);
    if (!inst.ativo) return;
    if (!reduzMovimento) {
      inst.timerAnim = setInterval(function () {
        if (!podeAtualizar(inst) || !inst.quadros) return;
        /* Segura o quadro mais recente por mais tempo. */
        var ultimo = inst.quadroAtual === inst.quadros.length - 1;
        if (ultimo && !inst.segurouUltimo) { inst.segurouUltimo = true; return; }
        inst.segurouUltimo = false;
        mostrarQuadroRadar(inst, inst.quadroAtual + 1);
      }, 750);
    }
    inst.timerBusca = setInterval(function () {
      if (!podeAtualizar(inst)) return;
      var idade = Date.now() - (inst.ultimaBusca || 0);
      if (idade > (inst.falhas ? 3 * 60000 : 5 * 60000)) buscarRadar(inst);
    }, 30000);
  }

  /* ================= AVIÕES =================
     airplanes.live passou a exigir chave (403 sem chave, verificado
     em 21/12/2026) e adsb.fi/adsb.lol/OpenSky não mandam CORS — ou
     seja, hoje nenhuma fonte gratuita responde direto ao navegador.
     A cadeia abaixo tenta todas (se alguma abrir CORS/chave cair,
     passa a funcionar sozinha), aceita uma URL de relay própria em
     opcoes.fonteAvioes e, se tudo falhar, mostra o mapa com aviso
     gracioso e tenta de novo com espera crescente. */
  function fontesAvioes(inst) {
    var lat = localizacao.lat, lon = localizacao.lon, raio = inst.raioNm;
    var lista = [];
    var custom = textoSeguro(inst.opcoes.fonteAvioes, 300);
    if (custom && urlPermitida(custom.replace(/\{lat\}|\{lon\}|\{raio\}/g, "0"),
        ["api.airplanes.live", "opendata.adsb.fi", "api.adsb.lol", "opensky-network.org",
         "ares-relay.crowares.workers.dev"])) {
      lista.push({ nome: "relay do Ares", intervalo: 30000, tipo: "v2",
        url: custom.replace("{lat}", lat).replace("{lon}", lon).replace("{raio}", raio) });
    }
    lista.push(
      { nome: "airplanes.live", intervalo: 20000, tipo: "v2",
        url: "https://api.airplanes.live/v2/point/" + lat + "/" + lon + "/" + raio },
      { nome: "adsb.fi", intervalo: 20000, tipo: "v2",
        url: "https://opendata.adsb.fi/api/v3/lat/" + lat + "/lon/" + lon + "/dist/" + raio },
      { nome: "adsb.lol", intervalo: 30000, tipo: "v2",
        url: "https://api.adsb.lol/v2/point/" + lat + "/" + lon + "/" + raio },
      { nome: "OpenSky Network", intervalo: 60000, tipo: "opensky",
        url: "https://opensky-network.org/api/states/all?lamin=" + (lat - 1.5).toFixed(2) +
             "&lomin=" + (lon - 1.5).toFixed(2) + "&lamax=" + (lat + 1.5).toFixed(2) +
             "&lomax=" + (lon + 1.5).toFixed(2) }
    );
    return lista;
  }

  function normalizarAviao(a) {
    if (!a) return null;
    var lat = num(a.lat), lon = num(a.lon);
    if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    var altPes = num(a.alt_baro);
    return {
      lat: lat, lon: lon,
      voo: textoSeguro(a.flight, 12) || textoSeguro(a.r, 12) || textoSeguro(a.hex, 8) || "sem identificação",
      tipo: textoSeguro(a.t, 8),
      matricula: textoSeguro(a.r, 12),
      altM: a.alt_baro === "ground" ? 0 : (altPes === null ? null : Math.round(altPes * 0.3048)),
      velKmh: num(a.gs) === null ? null : Math.round(num(a.gs) * 1.852),
      rumo: num(a.track),
      distKm: distanciaKm(localizacao.lat, localizacao.lon, lat, lon)
    };
  }
  function extrairAvioes(fonte, d) {
    var lista = [];
    if (fonte.tipo === "opensky") {
      if (!d || !Array.isArray(d.states)) return null;
      lista = d.states.map(function (s) {
        if (!Array.isArray(s)) return null;
        return normalizarAviao({ hex: s[0], flight: s[1], lon: s[5], lat: s[6],
          alt_baro: num(s[7]) === null ? null : num(s[7]) / 0.3048,
          gs: num(s[9]) === null ? null : num(s[9]) / 0.514444, track: s[10] });
      });
    } else {
      if (!d || !Array.isArray(d.ac)) return null;
      lista = d.ac.map(normalizarAviao);
    }
    return lista.filter(Boolean)
      .filter(function (a) { return a.distKm <= instRaioKmAtual; })
      .sort(function (a, b) { return a.distKm - b.distKm; })
      .slice(0, 300);
  }
  var instRaioKmAtual = 200;

  function iconeAviao(mapa) {
    if (mapa.hasImage("ares-aviao")) return;
    var c = document.createElement("canvas");
    c.width = c.height = 48;
    var x = c.getContext("2d");
    x.translate(24, 24);
    x.fillStyle = "#ffffff";
    x.strokeStyle = "#000000";
    x.lineWidth = 2;
    /* Silhueta simples de avião apontando p/ cima (norte). */
    x.beginPath();
    x.moveTo(0, -18); x.lineTo(3, -6); x.lineTo(17, 4); x.lineTo(17, 8);
    x.lineTo(3, 4); x.lineTo(3, 12); x.lineTo(8, 16); x.lineTo(8, 19);
    x.lineTo(0, 17); x.lineTo(-8, 19); x.lineTo(-8, 16); x.lineTo(-3, 12);
    x.lineTo(-3, 4); x.lineTo(-17, 8); x.lineTo(-17, 4); x.lineTo(-3, -6);
    x.closePath(); x.fill(); x.stroke();
    x.fillStyle = VERMELHO;
    x.beginPath(); x.arc(0, -4, 2.6, 0, Math.PI * 2); x.fill();
    mapa.addImage("ares-aviao", x.getImageData(0, 0, 48, 48), { pixelRatio: 2 });
  }

  function desenharAvioes(inst, avioes) {
    var mapa = inst.mapa;
    inst.avioes = avioes;
    var dados = { type: "FeatureCollection", features: avioes.map(function (a) {
      return { type: "Feature",
        geometry: { type: "Point", coordinates: [a.lon, a.lat] },
        properties: { voo: a.voo, tipo: a.tipo, matricula: a.matricula,
          altM: a.altM, velKmh: a.velKmh, rumo: a.rumo === null ? 0 : a.rumo,
          distKm: Math.round(a.distKm) } };
    }) };
    if (mapa.getSource("ares-avioes")) {
      mapa.getSource("ares-avioes").setData(dados);
    } else {
      iconeAviao(mapa);
      mapa.addSource("ares-avioes", { type: "geojson", data: dados });
      mapa.addLayer({ id: "ares-avioes-pontos", type: "circle", source: "ares-avioes",
        paint: { "circle-radius": 3, "circle-color": VERMELHO,
                 "circle-stroke-color": "#000000", "circle-stroke-width": 1 } });
      mapa.addLayer({ id: "ares-avioes-icones", type: "symbol", source: "ares-avioes",
        layout: { "icon-image": "ares-aviao", "icon-size": 0.85,
          "icon-rotate": ["get", "rumo"], "icon-rotation-alignment": "map",
          "icon-allow-overlap": true, "icon-ignore-placement": true } });
      mapa.on("click", "ares-avioes-icones", function (ev) {
        var f = ev.features && ev.features[0];
        if (!f) return;
        var p = f.properties || {};
        var caixa = document.createElement("div");
        caixa.style.cssText = "color:#eee;font-size:13px;line-height:1.5;min-width:150px";
        var titulo = document.createElement("strong");
        titulo.textContent = textoSeguro(p.voo, 16) || "Avião";
        caixa.appendChild(titulo);
        var linhas = [];
        if (p.tipo) linhas.push("Modelo: " + textoSeguro(p.tipo, 8));
        if (p.matricula) linhas.push("Matrícula: " + textoSeguro(p.matricula, 12));
        if (num(p.altM) !== null) linhas.push("Altitude: " + Math.round(num(p.altM)).toLocaleString("pt-BR") + " m");
        if (num(p.velKmh) !== null) linhas.push("Velocidade: " + Math.round(num(p.velKmh)) + " km/h");
        if (num(p.distKm) !== null) linhas.push("Distância: " + Math.round(num(p.distKm)) + " km");
        linhas.forEach(function (linha) {
          var div = document.createElement("div");
          div.textContent = linha;
          caixa.appendChild(div);
        });
        new window.maplibregl.Popup({ closeButton: true, maxWidth: "240px" })
          .setLngLat(f.geometry.coordinates.slice())
          .setDOMContent(caixa)
          .addTo(mapa);
      });
      mapa.on("mouseenter", "ares-avioes-icones", function () { mapa.getCanvas().style.cursor = "pointer"; });
      mapa.on("mouseleave", "ares-avioes-icones", function () { mapa.getCanvas().style.cursor = ""; });
    }
    /* Lista opcional do coordenador (ul.lista etc.), só textContent. */
    var listaEl = inst.opcoes.listaEl;
    if (listaEl && listaEl.nodeType === 1) {
      listaEl.textContent = "";
      if (!avioes.length) {
        var li0 = document.createElement("li");
        li0.textContent = "Nenhum avião detectado neste raio agora.";
        listaEl.appendChild(li0);
      }
      avioes.slice(0, 8).forEach(function (a) {
        var li = document.createElement("li");
        li.textContent = a.voo + (a.tipo ? " · " + a.tipo : "") +
          (a.altM === null ? "" : " · " + a.altM.toLocaleString("pt-BR") + " m") +
          (a.velKmh === null ? "" : " · " + a.velKmh + " km/h") +
          " · a " + Math.round(a.distKm) + " km";
        listaEl.appendChild(li);
      });
    }
  }

  function buscarAvioes(inst) {
    if (!podeAtualizar(inst) || inst.buscando || !localizacao) return Promise.resolve();
    inst.buscando = true;
    instRaioKmAtual = inst.raioNm * 1.852;
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    inst.ctrlBusca = ctrl;
    var fontes = fontesAvioes(inst);
    /* Fonte que já respondeu: só ela nas próximas buscas. */
    if (inst.fonteOk) {
      fontes = fontes.filter(function (f) { return f.nome === inst.fonteOk; });
      if (!fontes.length) fontes = fontesAvioes(inst);
    }
    var tentativas = [];
    function tentar(i) {
      if (i >= fontes.length) return Promise.reject(new Error("todas as fontes falharam"));
      var fonte = fontes[i];
      return buscarJSON(fonte.url, 9000, ctrl && ctrl.signal)
        .then(function (d) {
          var avioes = extrairAvioes(fonte, d);
          if (!avioes) throw new Error("resposta inesperada");
          return { fonte: fonte, avioes: avioes };
        })
        .catch(function (e) {
          if (e && e.message === "abortado") throw e;
          tentativas.push(fonte.nome + (e && e.status ? " HTTP " + e.status : " sem resposta/CORS"));
          return tentar(i + 1);
        });
    }
    return tentar(0)
      .then(function (r) {
        inst.fonteOk = r.fonte.nome;
        inst.intervaloAtual = r.fonte.intervalo;
        inst.ultimaBusca = Date.now();
        inst.falhas = 0;
        if (inst.mapaCarregado) desenharAvioes(inst, r.avioes);
        else inst.avioesPendentes = r.avioes;
        definirStatus(inst,
          r.avioes.length + (r.avioes.length === 1 ? " avião" : " aviões") +
          " num raio de " + Math.round(inst.raioNm * 1.852) + " km · fonte " +
          r.fonte.nome + " · atualizado às " + horaFmt(Date.now(), true) +
          " · toque num avião para detalhes");
      })
      .catch(function (e) {
        if (e && e.message === "abortado") return;
        inst.fonteOk = null;
        inst.falhas = (inst.falhas || 0) + 1;
        definirStatus(inst,
          "Aviões ao vivo indisponíveis no navegador agora: a fonte " +
          "gratuita (airplanes.live) passou a exigir chave e as " +
          "alternativas não liberam acesso direto (CORS). O mapa " +
          "continua funcionando; nova tentativa em alguns minutos.");
        if (inst.opcoes.listaEl && inst.opcoes.listaEl.nodeType === 1 &&
            !inst.avioes) {
          inst.opcoes.listaEl.textContent = "";
          var li = document.createElement("li");
          li.textContent = "Sem dados de aviões no momento (fonte gratuita " +
            "exigindo chave). Tentativas: " + tentativas.join("; ") + ".";
          inst.opcoes.listaEl.appendChild(li);
        }
      })
      .then(function () { inst.buscando = false; });
  }

  function ligarTimersAvioes(inst) {
    desligarTimers(inst);
    if (!inst.ativo) return;
    inst.timerBusca = setInterval(function () {
      if (!podeAtualizar(inst)) return;
      var espera = inst.falhas
        ? Math.min(5 * 60000, 30000 * Math.pow(2, inst.falhas - 1))
        : (inst.intervaloAtual || 20000);
      if (Date.now() - (inst.ultimaTentativa || 0) >= espera) {
        inst.ultimaTentativa = Date.now();
        buscarAvioes(inst);
      }
    }, 5000);
  }

  /* ---------- ciclo de vida comum ---------- */
  function desligarTimers(inst) {
    if (inst.timerAnim) clearInterval(inst.timerAnim);
    if (inst.timerBusca) clearInterval(inst.timerBusca);
    inst.timerAnim = inst.timerBusca = null;
  }
  function pararBusca(inst) {
    if (inst.ctrlBusca) { try { inst.ctrlBusca.abort(); } catch (e) {} inst.ctrlBusca = null; }
    inst.buscando = false;
  }

  function iniciar(tipo, el, opcoes) {
    opcoes = opcoes || {};
    if (!el || el.nodeType !== 1) return Promise.resolve(null);
    var coords = coordsValidas(
      opcoes.lat !== undefined ? opcoes.lat : opcoes.latitude,
      opcoes.lon !== undefined ? opcoes.lon : opcoes.longitude);
    if (coords) localizacao = coords;

    var existente = instancias[tipo];
    if (existente && existente.el === el && existente.mapa) {
      existente.opcoes = opcoes;
      retomar(tipo);
      if (coords) atualizarLocalizacao(coords.lat, coords.lon);
      return Promise.resolve(existente);
    }
    if (existente) destruir(tipo);

    var inst = instancias[tipo] = {
      tipo: tipo, el: el, opcoes: opcoes, ativo: true,
      mapa: null, mapaCarregado: false, quadros: null, avioes: null,
      raioNm: limitar(num(opcoes.raioNm) || 60, 10, 250),
      falhas: 0, ultimaBusca: 0, ultimaTentativa: 0, buscando: false
    };
    montarEstrutura(inst);
    definirStatus(inst, tipo === "radar"
      ? "Carregando o mapa e o radar de chuva… Weather data by RainViewer"
      : "Carregando o mapa e os aviões ao vivo…");
    if (!localizacao) {
      definirStatus(inst, "Sem localização salva — mostrando o Brasil. " +
        "Permita a localização no cartão do clima para ver a sua região.");
    }

    return Promise.all([carregarLib(), carregarEstilo()])
      .then(function (r) {
        if (instancias[tipo] !== inst) return null; /* destruída no caminho */
        var mapa = criarMapa(inst, r[0], r[1]);
        mapa.on("load", function () {
          inst.mapaCarregado = true;
          desenharCentro(inst);
          if (tipo === "radar" && inst.quadrosPendentes) {
            aplicarQuadrosRadar(inst, inst.quadrosPendentes);
            inst.quadrosPendentes = null;
          }
          if (tipo === "avioes" && inst.avioesPendentes) {
            desenharAvioes(inst, inst.avioesPendentes);
            inst.avioesPendentes = null;
          }
          mapa.resize();
        });
        if (tipo === "radar") { ligarTimersRadar(inst); buscarRadar(inst); }
        else {
          ligarTimersAvioes(inst);
          inst.ultimaTentativa = Date.now();
          buscarAvioes(inst);
        }
        return inst;
      })
      .catch(function () {
        definirStatus(inst, "Não foi possível carregar o mapa agora. " +
          "Verifique a conexão e abra a aba de novo.");
        return null;
      });
  }

  /* pausar()/retomar(): sem argumento valem para os dois mapas;
     com "radar" ou "avioes", só para aquele. O coordenador chama
     pausar ao sair da aba e retomar (ou iniciar de novo) ao voltar.
     Documento oculto também pausa buscas/animação sozinho. */
  function pausar(tipo) {
    ["radar", "avioes"].forEach(function (t) {
      if (tipo && tipo !== t) return;
      var inst = instancias[t];
      if (!inst) return;
      inst.ativo = false;
      desligarTimers(inst);
      pararBusca(inst);
      if (inst.mapa) inst.mapa.stop();
    });
  }
  function retomar(tipo) {
    ["radar", "avioes"].forEach(function (t) {
      if (tipo && tipo !== t) return;
      var inst = instancias[t];
      if (!inst || inst.ativo) return;
      inst.ativo = true;
      if (inst.mapa) inst.mapa.resize();
      if (t === "radar") {
        ligarTimersRadar(inst);
        if (Date.now() - (inst.ultimaBusca || 0) > 5 * 60000) buscarRadar(inst);
        else if (inst.quadros) mostrarQuadroRadar(inst, inst.quadroAtual);
      } else {
        ligarTimersAvioes(inst);
        inst.ultimaTentativa = Date.now();
        buscarAvioes(inst);
      }
    });
  }
  function destruir(tipo) {
    ["radar", "avioes"].forEach(function (t) {
      if (tipo && tipo !== t) return;
      var inst = instancias[t];
      if (!inst) return;
      inst.ativo = false;
      desligarTimers(inst);
      pararBusca(inst);
      if (inst.mapa) { try { inst.mapa.remove(); } catch (e) {} }
      if (inst.el) inst.el.textContent = "";
      instancias[t] = null;
    });
  }
  function atualizarLocalizacao(lat, lon) {
    var coords = coordsValidas(lat, lon);
    if (!coords) return;
    localizacao = coords;
    ["radar", "avioes"].forEach(function (t) {
      var inst = instancias[t];
      if (!inst || !inst.mapa) return;
      var zoomAlvo = t === "radar" ? 7 : 8;
      if (reduzMovimento || !inst.ativo) {
        inst.mapa.jumpTo({ center: [coords.lon, coords.lat],
          zoom: Math.max(inst.mapa.getZoom(), zoomAlvo) });
      } else {
        inst.mapa.flyTo({ center: [coords.lon, coords.lat],
          zoom: Math.max(inst.mapa.getZoom(), zoomAlvo), duration: 900 });
      }
      if (inst.mapaCarregado) desenharCentro(inst);
      if (t === "avioes" && inst.ativo) {
        inst.fonteOk = inst.fonteOk; /* mantém a fonte, muda o ponto */
        inst.ultimaTentativa = Date.now();
        buscarAvioes(inst);
      }
    });
  }

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      ["radar", "avioes"].forEach(function (t) {
        var inst = instancias[t];
        if (inst) { desligarTimers(inst); pararBusca(inst); }
      });
    } else {
      ["radar", "avioes"].forEach(function (t) {
        var inst = instancias[t];
        if (!inst || !inst.ativo) return;
        if (inst.mapa) inst.mapa.resize();
        if (t === "radar") {
          ligarTimersRadar(inst);
          if (Date.now() - (inst.ultimaBusca || 0) > 5 * 60000) buscarRadar(inst);
        } else {
          ligarTimersAvioes(inst);
          inst.ultimaTentativa = Date.now();
          buscarAvioes(inst);
        }
      });
    }
  });

  /* ================= API pública =================
     iniciarRadar(el, opcoes) / iniciarAvioes(el, opcoes)
       el: elemento vazio do cartão (altura via CSS ou opcoes.altura,
           padrão 360px). opcoes: { lat, lon } já arredondados
           (ou latitude/longitude), zoom, altura,
           aoEstado(texto, tipo) p/ espelhar o status fora do mapa,
           listaEl (só aviões: ul p/ os 8 mais próximos),
           raioNm (só aviões, padrão 60, máx. 250),
           fonteAvioes (só aviões: URL de relay próprio com
           {lat}/{lon}/{raio}, resposta no formato v2 {ac:[...]}).
       Devolve Promise<instância|null>; chamar de novo no mesmo el
       só retoma/atualiza. Sem lat/lon: centro no Brasil.
     pausar(tipo?) / retomar(tipo?) / destruir(tipo?)
       tipo: "radar" | "avioes" | omitido = os dois.
     atualizarLocalizacao(lat, lon): recentra os mapas abertos.
     estado(): resumo p/ depuração. */
  window.AresMapa = {
    iniciarRadar: function (el, opcoes) { return iniciar("radar", el, opcoes); },
    iniciarAvioes: function (el, opcoes) { return iniciar("avioes", el, opcoes); },
    pausar: pausar,
    retomar: retomar,
    destruir: destruir,
    atualizarLocalizacao: atualizarLocalizacao,
    estado: function () {
      var resumo = { localizacao: localizacao };
      ["radar", "avioes"].forEach(function (t) {
        var inst = instancias[t];
        resumo[t] = inst ? {
          ativo: inst.ativo, mapaCarregado: !!inst.mapaCarregado,
          status: inst.statusTexto || "",
          quadros: inst.quadros ? inst.quadros.length : 0,
          avioes: inst.avioes ? inst.avioes.length : 0,
          fonteOk: inst.fonteOk || null, falhas: inst.falhas || 0
        } : null;
      });
      return resumo;
    }
  };
})();
