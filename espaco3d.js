/* ================================================================
   Ares — Espaço 3D: sistema solar, céu da noite e Terra–Lua–Sol.
   Carregado preguiçosamente só ao abrir a aba Espaço, junto do
   Three.js (three.min.js) e do Astronomy Engine. O catálogo de
   estrelas (estrelas.js) só carrega ao abrir a vista Céu da noite.
   Todas as posições são calculadas no aparelho pelo Astronomy
   Engine; nenhum dado novo é buscado na rede.
   ================================================================ */
(function () {
  "use strict";

  var PLANETAS = [
    { id: "Mercury", nome: "Mercúrio", cor: 0xb0a89c, raio: 0.34,
      trad: "mensageiro: comunicação, mente e trocas" },
    { id: "Venus", nome: "Vênus", cor: 0xe6ddcb, raio: 0.55,
      trad: "amor, beleza e valores" },
    { id: "Earth", nome: "Terra", cor: 0xd7dde2, raio: 0.58,
      trad: "o ponto de vista de quem observa; não entra no mapa" },
    { id: "Mars", nome: "Marte", cor: 0xe11d2e, raio: 0.46,
      trad: "guerra, impulso e desejo — o planeta do nome do Ares" },
    { id: "Jupiter", nome: "Júpiter", cor: 0xd8cfc0, raio: 1.55,
      trad: "expansão, sorte e excesso" },
    { id: "Saturn", nome: "Saturno", cor: 0xcfc4ae, raio: 1.32,
      trad: "tempo, limite e disciplina" },
    { id: "Uranus", nome: "Urano", cor: 0xc9d4d4, raio: 0.9,
      trad: "ruptura e invenção (planeta moderno, sem regência clássica)" },
    { id: "Neptune", nome: "Netuno", cor: 0xb9c4d6, raio: 0.86,
      trad: "sonho e dissolução (planeta moderno, sem regência clássica)" }
  ];
  var SIGNOS = ["Áries", "Touro", "Gêmeos", "Câncer", "Leão", "Virgem",
    "Libra", "Escorpião", "Sagitário", "Capricórnio", "Aquário", "Peixes"];
  var CONST_PT = {
    Aries: "Áries", Taurus: "Touro", Gemini: "Gêmeos", Cancer: "Câncer",
    Leo: "Leão", Virgo: "Virgem", Libra: "Libra", Scorpius: "Escorpião",
    Sagittarius: "Sagitário", Capricornus: "Capricórnio",
    Aquarius: "Aquário", Pisces: "Peixes", Ophiuchus: "Ofiúco",
    Cetus: "Baleia", Orion: "Órion", Auriga: "Cocheiro",
    Perseus: "Perseu", Pegasus: "Pégaso", Andromeda: "Andrômeda",
    Cygnus: "Cisne", Lyra: "Lira", Aquila: "Águia",
    Centaurus: "Centauro", Crux: "Cruzeiro do Sul", Hydra: "Hidra",
    Corvus: "Corvo", Crater: "Taça", Sextans: "Sextante",
    LeoMinor: "Leão Menor", ComaBerenices: "Cabeleira de Berenice",
    Bootes: "Boieiro", CoronaBorealis: "Coroa Boreal",
    Hercules: "Hércules", Serpens: "Serpente", Scutum: "Escudo",
    Sagitta: "Flecha", Delphinus: "Golfinho", Equuleus: "Cavalo Menor",
    PiscesAustrinus: "Peixe Austral", Grus: "Grou", Phoenix: "Fênix",
    Sculptor: "Escultor", Fornax: "Fornalha", Eridanus: "Rio Erídano",
    Lepus: "Lebre", CanisMajor: "Cão Maior", CanisMinor: "Cão Menor",
    Puppis: "Popa", Vela: "Vela", Carina: "Quilha", Pyxis: "Bússola",
    Antlia: "Máquina Pneumática", Circinus: "Compasso",
    TriangulumAustrale: "Triângulo Austral", Norma: "Esquadro",
    Lupus: "Lobo", Ara: "Altar", Telescopium: "Telescópio",
    Indus: "Índio", Pavo: "Pavão", Apus: "Ave-do-Paraíso",
    Musca: "Mosca", Chamaeleon: "Camaleão", Volans: "Peixe Voador",
    Dorado: "Dourado", Reticulum: "Retículo", Horologium: "Relógio",
    Caelum: "Cinzel", Pictor: "Pintor", Columba: "Pomba",
    Microscopium: "Microscópio", Octans: "Oitante",
    Hydrus: "Hidra Macho", Tucana: "Tucano", Triangulum: "Triângulo",
    Aries2: "Áries", Cassiopeia: "Cassiopeia", Cepheus: "Cefeu",
    Draco: "Dragão", UrsaMajor: "Ursa Maior", UrsaMinor: "Ursa Menor",
    Camelopardalis: "Girafa", Lynx: "Lince", Leo2: "Leão",
    CanesVenatici: "Cães de Caça", CoronaAustralis: "Coroa Austral",
    Microscopium2: "Microscópio"
  };
  var KM_UA = 149597870.7;
  var reduzMovimento = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var ctx = null;          /* ponte com o index.html */
  var iniciado = false;
  var vista = "sistema";   /* sistema | ceu | lua */
  var renderer = null, camera = null, webglOk = false;
  var recipiente = null, rotulos = null;
  var cenas = {};          /* vista -> {scene, atualizar(dt), ...} */
  var rafId = null, ultimoQuadro = 0, vigiaId = null;

  /* estado de tempo e câmera por vista */
  var estado = {
    sistema: { data: new Date(), velocidade: 0, az: 0.6, el: 0.85,
               dist: 88, selecionado: "Mars" },
    ceu: { deslocHoras: 0, az: 180, el: 38, fov: 62, pronto: false },
    lua: { data: new Date(), velocidade: 0, az: 0.7, el: 0.62, dist: 36 }
  };

  function $(id) { return document.getElementById(id); }
  function fmt(n, casas) {
    return Number(n).toLocaleString("pt-BR",
      { minimumFractionDigits: casas, maximumFractionDigits: casas });
  }
  function fmtData(d) {
    return d.toLocaleDateString("pt-BR",
      { day: "2-digit", month: "short", year: "numeric" }) + " · " +
      d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  function signoDe(longitude) {
    var lon = ((longitude % 360) + 360) % 360;
    return { nome: SIGNOS[Math.floor(lon / 30)], grau: lon % 30 };
  }
  function constelacaoDe(corpo, data) {
    try {
      var obs = new Astronomy.Observer(0, 0, 0);
      var eq = Astronomy.Equator(corpo, data, obs, true, true);
      var c = Astronomy.Constellation(eq.ra, eq.dec);
      return CONST_PT[c.name.replace(/\s+/g, "")] || c.name;
    } catch (e) { return "—"; }
  }
  function signoConstelacao(corpo, data) {
    var g = Astronomy.GeoVector(corpo, data, true);
    var e = Astronomy.Ecliptic(g);
    var s = signoDe(e.elon);
    return { signo: s.nome, grau: s.grau,
             constelacao: constelacaoDe(corpo, data),
             distTerraUA: Math.hypot(g.x, g.y, g.z) };
  }

  /* rótulo de texto como sprite (sem brilho: só a letra) */
  function rotulo(texto, escala, cor) {
    var fonte = 44;
    var tela = document.createElement("canvas");
    var pincel = tela.getContext("2d");
    pincel.font = "600 " + fonte + "px Georgia, serif";
    var largura = Math.ceil(pincel.measureText(texto).width) + 16;
    tela.width = largura; tela.height = fonte + 18;
    pincel = tela.getContext("2d");
    pincel.font = "600 " + fonte + "px Georgia, serif";
    pincel.fillStyle = cor || "rgba(240,240,240,.92)";
    pincel.textAlign = "center"; pincel.textBaseline = "middle";
    pincel.fillText(texto, largura / 2, tela.height / 2);
    var textura = new THREE.CanvasTexture(tela);
    textura.anisotropy = 4;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial(
      { map: textura, transparent: true, depthTest: false }));
    var alt = escala || 1.6;
    sprite.scale.set(alt * largura / tela.height, alt, 1);
    sprite.renderOrder = 20;
    return sprite;
  }

  /* fundo de estrelas decorativo (determinístico, sem catálogo) */
  function fundoEstrelas(raio, quantidade) {
    var pos = new Float32Array(quantidade * 3);
    var semente = 1234567;
    var aleatorio = function () {
      semente = (semente * 1103515245 + 12345) % 2147483648;
      return semente / 2147483648;
    };
    for (var i = 0; i < quantidade; i++) {
      var u = aleatorio() * 2 - 1, t = aleatorio() * Math.PI * 2;
      var r = Math.sqrt(1 - u * u);
      pos[i * 3] = raio * r * Math.cos(t);
      pos[i * 3 + 1] = raio * u;
      pos[i * 3 + 2] = raio * r * Math.sin(t);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial(
      { color: 0xcfcfcf, size: 1.3, sizeAttenuation: false,
        transparent: true, opacity: 0.55, depthWrite: false }));
  }

  function esfera(raio, cor, fosco, pinturaId) {
    var mat;
    if (pinturaId && fosco) {
      mat = new THREE.MeshStandardMaterial(
        { map: textura(pinturaId), roughness: 0.95, metalness: 0,
          emissive: 0x242424, emissiveMap: textura(pinturaId) });
      if (COM_RELEVO[pinturaId]) {
        mat.bumpMap = textura(pinturaId);
        mat.bumpScale = COM_RELEVO[pinturaId];
      }
    } else if (pinturaId) {
      mat = new THREE.MeshBasicMaterial({ map: textura(pinturaId) });
    } else if (fosco) {
      mat = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.95,
                                             metalness: 0 });
    } else {
      mat = new THREE.MeshBasicMaterial({ color: cor });
    }
    return new THREE.Mesh(new THREE.SphereGeometry(raio, 48, 32), mat);
  }
  function linhaPontos(pontos, cor, opacidade) {
    var geo = new THREE.BufferGeometry().setFromPoints(pontos);
    return new THREE.Line(geo, new THREE.LineBasicMaterial(
      { color: cor, transparent: true, opacity: opacidade }));
  }

  /* ================= pintura procedural dos corpos =================
     Textura fotográfica real pesaria vários MB; em vez disso cada
     corpo é pintado por código em canvas (ruído fbm próprio, sem
     baixar imagem nenhuma), uma vez, e reaproveitado nas 3 vistas. */
  var pinturas = {};        /* id -> canvas */
  var texturasCache = {};   /* id -> THREE.CanvasTexture */
  var tempoPinturaMs = 0;

  function aleatorioDe(semente) {
    var s = semente >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function hashGrade(ix, iy, semente) {
    var n = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^
            Math.imul(semente, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }
  /* ruído de valor periódico em x (sem emenda na volta da esfera);
     a grade de hashes de cada período é calculada uma vez e reusada
     por todos os pixels — é o que mantém a pintura rápida */
  var gradesRuido = new Map();
  function grade(periodoX, periodoY, semente) {
    var chave = periodoX * 1000003 + periodoY * 1009 + semente;
    var g = gradesRuido.get(chave);
    if (!g) {
      g = new Float32Array(periodoX * (periodoY + 2));
      for (var iy = 0; iy < periodoY + 2; iy++) {
        for (var ix = 0; ix < periodoX; ix++) {
          g[iy * periodoX + ix] = hashGrade(ix, iy, semente);
        }
      }
      gradesRuido.set(chave, g);
    }
    return g;
  }
  function ruido(u, v, periodoX, periodoY, semente) {
    var g = grade(periodoX, periodoY, semente);
    var x = u * periodoX, y = v * periodoY;
    var ix = Math.floor(x), iy = Math.floor(y);
    var fx = x - ix, fy = y - iy;
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    var x0 = ((ix % periodoX) + periodoX) % periodoX;
    var x1 = (x0 + 1) % periodoX;
    var linha0 = iy * periodoX, linha1 = (iy + 1) * periodoX;
    var a = g[linha0 + x0], b = g[linha0 + x1];
    var c = g[linha1 + x0], d = g[linha1 + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
  function fbm(u, v, periodoX, periodoY, oitavas, semente) {
    var soma = 0, amp = 0.5, total = 0;
    for (var i = 0; i < oitavas; i++) {
      soma += amp * ruido(u, v, periodoX, periodoY, semente + i * 17);
      total += amp; amp *= 0.5; periodoX *= 2; periodoY *= 2;
    }
    return soma / total;
  }
  function mistura(c1, c2, t) {
    t = Math.max(0, Math.min(1, t));
    return [c1[0] + (c2[0] - c1[0]) * t,
            c1[1] + (c2[1] - c1[1]) * t,
            c1[2] + (c2[2] - c1[2]) * t];
  }
  function faixa(cor, paradas) { /* paradas: [[pos, cor], ...] ordenadas */
    if (cor <= paradas[0][0]) return paradas[0][1];
    for (var i = 1; i < paradas.length; i++) {
      if (cor <= paradas[i][0]) {
        var t = (cor - paradas[i - 1][0]) /
                (paradas[i][0] - paradas[i - 1][0]);
        return mistura(paradas[i - 1][1], paradas[i][1], t);
      }
    }
    return paradas[paradas.length - 1][1];
  }
  function novoCanvas(w, h) {
    var tela = document.createElement("canvas");
    tela.width = w; tela.height = h;
    return tela;
  }
  /* pinta pixel a pixel; fn(u, v) devolve [r, g, b] 0-255 */
  function pintarPixels(w, h, fn) {
    var tela = novoCanvas(w, h);
    var p = tela.getContext("2d");
    var img = p.createImageData(w, h);
    var dados = img.data;
    for (var y = 0; y < h; y++) {
      var v = (y + 0.5) / h;
      for (var x = 0; x < w; x++) {
        var cor = fn((x + 0.5) / w, v);
        var i = (y * w + x) * 4;
        dados[i] = cor[0]; dados[i + 1] = cor[1]; dados[i + 2] = cor[2];
        dados[i + 3] = 255;
      }
    }
    p.putImageData(img, 0, 0);
    return tela;
  }
  /* desenha com volta em x, para não abrir emenda */
  function comVolta(p, w, x, raio, desenhar) {
    var deslocamentos = (x > raio && x < w - raio) ? [0] : [-w, 0, w];
    deslocamentos.forEach(function (dx) {
      p.save(); p.translate(dx, 0); desenhar(); p.restore();
    });
  }
  function crateras(p, w, h, quantidade, semente, forca) {
    var rnd = aleatorioDe(semente);
    for (var i = 0; i < quantidade; i++) {
      var x = rnd() * w, y = h * (0.06 + rnd() * 0.88);
      var r = 1 + Math.pow(rnd(), 2.2) * w * 0.016;
      comVolta(p, w, x, r, function () {
        p.beginPath(); p.arc(x, y, r, 0, Math.PI * 2);
        p.fillStyle = "rgba(30,28,26," + (0.20 * forca) + ")"; p.fill();
        p.beginPath();
        p.arc(x, y, r, Math.PI * 0.9, Math.PI * 1.75);
        p.strokeStyle = "rgba(255,255,255," + (0.34 * forca) + ")";
        p.lineWidth = Math.max(0.7, r * 0.22); p.stroke();
        p.beginPath();
        p.arc(x, y, r * 0.96, Math.PI * -0.15, Math.PI * 0.65);
        p.strokeStyle = "rgba(0,0,0," + (0.30 * forca) + ")";
        p.stroke();
      });
    }
  }
  function manchas(p, w, h, quantidade, semente, cor, alfa, alonga) {
    var rnd = aleatorioDe(semente);
    for (var i = 0; i < quantidade; i++) {
      var x = rnd() * w, y = rnd() * h;
      var rx = w * (0.02 + rnd() * 0.07) * (alonga || 1);
      var ry = rx * (0.16 + rnd() * 0.3);
      comVolta(p, w, x, rx, function () {
        var g = p.createRadialGradient(x, y, 0, x, y, rx);
        g.addColorStop(0, cor.replace("ALFA", alfa * (0.5 + rnd() * 0.5)));
        g.addColorStop(1, cor.replace("ALFA", 0));
        p.fillStyle = g;
        p.save(); p.translate(x, y); p.scale(1, ry / rx);
        p.beginPath(); p.arc(0, 0, rx, 0, Math.PI * 2); p.fill();
        p.restore();
      });
    }
  }
  function calotas(p, w, h, norte, sul, cor) {
    var rnd = aleatorioDe(99);
    [[0, norte], [h, sul]].forEach(function (par) {
      var base = par[0], altura = par[1];
      if (!altura) return;
      p.beginPath();
      p.moveTo(0, base);
      for (var x = 0; x <= w; x += 8) {
        var ondula = fbm(x / w, base ? 0.9 : 0.1, 12, 3, 3, 55);
        var y = base + (base ? -1 : 1) * altura * (0.55 + ondula * 0.8);
        p.lineTo(x, y);
      }
      p.lineTo(w, base); p.closePath();
      p.fillStyle = cor; p.fill();
    });
    void rnd;
  }

  /* continentes em espírito: elipses em (u, v, raioU, raioV) */
  var CONTINENTES = [
    [0.155, 0.30, 0.075, 0.105], [0.205, 0.40, 0.045, 0.055], /* Am. Norte */
    [0.245, 0.63, 0.038, 0.105], [0.225, 0.55, 0.030, 0.045], /* Am. Sul */
    [0.475, 0.27, 0.045, 0.055], [0.520, 0.52, 0.052, 0.115], /* Europa/África */
    [0.545, 0.38, 0.045, 0.045], [0.610, 0.30, 0.110, 0.095], /* Ásia */
    [0.665, 0.47, 0.032, 0.065], [0.745, 0.50, 0.038, 0.055], /* Índia/SE Ásia */
    [0.800, 0.68, 0.042, 0.050], [0.905, 0.32, 0.035, 0.045], /* Austrália/Alasca */
    [0.330, 0.20, 0.030, 0.040]                                /* Groenlândia */
  ];
  function mascaraContinente(u, v) {
    var menor = 81;
    for (var i = 0; i < CONTINENTES.length; i++) {
      var c = CONTINENTES[i];
      var du = Math.abs(u - c[0]); du = Math.min(du, 1 - du);
      var q = (du / c[2]) * (du / c[2]) +
              ((v - c[1]) / c[3]) * ((v - c[1]) / c[3]);
      if (q < menor) menor = q;
    }
    return Math.sqrt(menor);
  }
  /* mares da Lua: (longitude, latitude, raioU, raioV); a face voltada
     para a Terra fica centrada em u=0,25 (direção +z da esfera) */
  var MARES_LUA = [
    [59, 17, 0.020, 0.045], [52, -8, 0.030, 0.075], [31, 8, 0.042, 0.075],
    [18, 28, 0.036, 0.060], [-17, 33, 0.052, 0.085], [-17, -21, 0.034, 0.060],
    [-45, 5, 0.062, 0.150], [-39, -24, 0.024, 0.045], [4, 13, 0.026, 0.040],
    [35, -15, 0.028, 0.050], [-5, 42, 0.030, 0.045], [150, 27, 0.030, 0.055]
  ];

  function pintarCorpo(id) {
    var tela, p;
    if (id === "Mercury") {
      tela = pintarPixels(320, 160, function (u, v) {
        var n = fbm(u, v, 10, 5, 4, 11);
        var m = fbm(u, v, 3, 2, 3, 12);
        var base = faixa(n * 0.72 + m * 0.28,
          [[0, [92, 86, 80]], [0.5, [140, 132, 122]], [1, [178, 168, 156]]]);
        return mistura(base, [118, 104, 92], Math.max(0, m - 0.55) * 0.8);
      });
      crateras(tela.getContext("2d"), 320, 160, 300, 21, 1);
    } else if (id === "Venus") {
      tela = pintarPixels(320, 160, function (u, v) {
        var torce = fbm(u, v, 4, 8, 3, 31);
        var faixaV = 0.5 + 0.5 * Math.sin(
          (v * 5.2 + (torce - 0.5) * 1.5 + u * 0.35) * Math.PI * 2);
        var n = fbm(u, v, 6, 22, 3, 32);
        return faixa(faixaV * 0.55 + n * 0.45,
          [[0, [196, 158, 104]], [0.45, [226, 196, 146]],
           [0.75, [240, 220, 180]], [1, [250, 238, 210]]]);
      });
      p = tela.getContext("2d");
      manchas(p, 320, 160, 22, 33, "rgba(255,246,222,ALFA)", 0.16, 2.6);
      manchas(p, 320, 160, 14, 34, "rgba(176,132,82,ALFA)", 0.13, 2.6);
    } else if (id === "Earth") {
      tela = pintarPixels(384, 192, function (u, v) {
        var n = fbm(u, v, 14, 7, 4, 41);
        var d = mascaraContinente(u, v) + (n - 0.5) * 0.85;
        var lat = Math.abs(v - 0.5) * 2;
        if (d < 1) {
          var relevo = fbm(u, v, 30, 15, 3, 42);
          var verde = faixa(relevo,
            [[0, [52, 92, 54]], [0.55, [86, 124, 66]], [1, [150, 138, 92]]]);
          var deserto = [196, 164, 104];
          var cinturao = Math.exp(-Math.pow((lat - 0.48) / 0.17, 2));
          var cor = mistura(verde, deserto, cinturao * 0.55);
          cor = mistura(cor, [110, 92, 70],
                        Math.max(0, relevo - 0.68) * 1.6);
          if (v < 0.10 || v > 0.93) cor = mistura(cor, [238, 242, 244],
            Math.min(1, (0.10 - Math.min(v, 1 - v)) * 9));
          var costa = Math.max(0, (d - 0.86) / 0.14);
          return mistura(cor, [214, 196, 150], costa * 0.45);
        }
        var prof = Math.min(1, (d - 1) * 1.4);
        var oceano = faixa(fbm(u, v, 8, 4, 4, 43) * 0.6 + prof * 0.4,
          [[0, [38, 96, 138]], [0.5, [24, 68, 112]], [1, [13, 42, 78]]]);
        if (v < 0.045 || v > 0.955) oceano = mistura(oceano,
          [232, 238, 240], 0.85);
        return oceano;
      });
      p = tela.getContext("2d");
      manchas(p, 384, 192, 150, 44, "rgba(255,255,255,ALFA)", 0.15, 2.2);
      manchas(p, 384, 192, 60, 45, "rgba(255,255,255,ALFA)", 0.22, 1.2);
      calotas(p, 384, 192, 12, 20, "rgba(240,244,246,.95)");
    } else if (id === "Mars") {
      tela = pintarPixels(384, 192, function (u, v) {
        var n = fbm(u, v, 12, 6, 4, 51);
        var manchasEscuras = fbm(u, v, 3, 2, 3, 52);
        var base = faixa(n,
          [[0, [146, 58, 34]], [0.45, [190, 82, 44]],
           [0.75, [216, 116, 66]], [1, [232, 152, 96]]]);
        var sul = Math.max(0, v - 0.52);
        base = mistura(base, [96, 46, 34],
          Math.max(0, manchasEscuras - 0.52) * (0.9 + sul * 1.1));
        base = mistura(base, [238, 170, 116],
          Math.max(0, 0.42 - manchasEscuras) * 0.55);
        return base;
      });
      p = tela.getContext("2d");
      /* Valles Marineris: cânion escuro perto do equador */
      p.strokeStyle = "rgba(70,32,24,.55)"; p.lineWidth = 3;
      p.lineCap = "round";
      comVolta(p, 384, 384 * 0.4, 384 * 0.12, function () {
        p.beginPath();
        for (var i = 0; i <= 40; i++) {
          var x = 384 * (0.30 + i / 40 * 0.20);
          var y = 192 * (0.545 + Math.sin(i / 40 * Math.PI) * 0.018 +
                         fbm(i / 40, 0.5, 6, 2, 2, 53) * 0.012);
          if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
        }
        p.stroke();
      });
      /* Olympus Mons: vulcão claro com caldeira */
      comVolta(p, 384, 384 * 0.24, 34, function () {
        var g = p.createRadialGradient(384 * 0.24, 192 * 0.42, 2,
                                       384 * 0.24, 192 * 0.42, 34);
        g.addColorStop(0, "rgba(244,186,138,.85)");
        g.addColorStop(1, "rgba(244,186,138,0)");
        p.fillStyle = g;
        p.beginPath(); p.arc(384 * 0.24, 192 * 0.42, 34, 0, Math.PI * 2);
        p.fill();
        p.beginPath(); p.arc(384 * 0.24, 192 * 0.42, 5, 0, Math.PI * 2);
        p.fillStyle = "rgba(90,40,28,.8)"; p.fill();
      });
      crateras(p, 384, 192, 130, 54, 0.55);
      calotas(p, 384, 192, 16, 9, "rgba(248,244,238,.96)");
    } else if (id === "Jupiter") {
      var bandas = [[0.00, [168, 146, 122]], [0.10, [206, 184, 152]],
        [0.18, [240, 228, 204]], [0.26, [196, 150, 108]],
        [0.34, [246, 236, 214]], [0.42, [214, 172, 128]],
        [0.50, [248, 240, 222]], [0.58, [202, 158, 116]],
        [0.66, [242, 230, 206]], [0.74, [188, 148, 112]],
        [0.84, [226, 204, 172]], [1.00, [164, 140, 116]]];
      tela = pintarPixels(384, 192, function (u, v) {
        var onda = (fbm(u, v, 10, 26, 3, 61) - 0.5) * 0.045;
        var base = faixa(v + onda, bandas);
        var turbilhao = fbm(u, v, 18, 60, 3, 62);
        return mistura(base,
          turbilhao > 0.5 ? [255, 250, 238] : [150, 112, 82],
          Math.abs(turbilhao - 0.5) * 0.38);
      });
      p = tela.getContext("2d");
      manchas(p, 384, 192, 70, 63, "rgba(255,248,232,ALFA)", 0.14, 3);
      manchas(p, 384, 192, 46, 64, "rgba(146,104,72,ALFA)", 0.13, 3);
      /* Grande Mancha Vermelha */
      comVolta(p, 384, 384 * 0.68, 70, function () {
        var x = 384 * 0.68, y = 192 * 0.635;
        var g = p.createRadialGradient(x, y, 4, x, y, 62);
        g.addColorStop(0, "rgba(196,74,48,.96)");
        g.addColorStop(0.62, "rgba(206,96,62,.92)");
        g.addColorStop(0.85, "rgba(232,170,128,.55)");
        g.addColorStop(1, "rgba(232,170,128,0)");
        p.fillStyle = g;
        p.save(); p.translate(x, y); p.scale(1, 0.52);
        p.beginPath(); p.arc(0, 0, 62, 0, Math.PI * 2); p.fill();
        p.restore();
        p.strokeStyle = "rgba(250,240,220,.5)"; p.lineWidth = 3;
        p.beginPath(); p.ellipse(x, y, 66, 36, 0, 0, Math.PI * 2);
        p.stroke();
      });
      /* ovais brancos */
      [[0.30, 0.72], [0.42, 0.75], [0.86, 0.30]].forEach(function (par) {
        comVolta(p, 384, 384 * par[0], 24, function () {
          p.fillStyle = "rgba(252,246,232,.75)";
          p.beginPath();
          p.ellipse(384 * par[0], 192 * par[1], 20, 10, 0, 0, Math.PI * 2);
          p.fill();
        });
      });
    } else if (id === "Saturn") {
      tela = pintarPixels(320, 160, function (u, v) {
        var onda = (fbm(u, v, 8, 20, 3, 71) - 0.5) * 0.03;
        var base = faixa(v + onda,
          [[0, [176, 158, 126]], [0.22, [216, 198, 160]],
           [0.42, [238, 160, 160]], [0.55, [226, 206, 168]],
           [0.72, [240, 228, 200]], [0.88, [210, 190, 152]],
           [1, [172, 152, 120]]]);
        var n = fbm(u, v, 14, 44, 3, 72);
        return mistura(base, [255, 248, 230], Math.abs(n - 0.5) * 0.20);
      });
      manchas(tela.getContext("2d"), 320, 160, 24, 73,
              "rgba(255,250,236,ALFA)", 0.10, 3);
    } else if (id === "Uranus") {
      tela = pintarPixels(160, 96, function (u, v) {
        var base = faixa(v,
          [[0, [148, 196, 196]], [0.4, [172, 216, 212]],
           [0.62, [162, 208, 206]], [1, [140, 190, 160]]]);
        var n = fbm(u, v, 8, 18, 3, 81);
        return mistura(base, [226, 244, 240], Math.abs(n - 0.5) * 0.22);
      });
    } else if (id === "Neptune") {
      tela = pintarPixels(320, 160, function (u, v) {
        var onda = (fbm(u, v, 9, 24, 3, 91) - 0.5) * 0.04;
        var base = faixa(v + onda,
          [[0, [34, 64, 140]], [0.3, [48, 92, 178]],
           [0.52, [66, 118, 202]], [0.72, [44, 84, 166]],
           [1, [30, 56, 124]]]);
        var n = fbm(u, v, 16, 48, 3, 92);
        return mistura(base, [150, 190, 240], Math.abs(n - 0.5) * 0.34);
      });
      p = tela.getContext("2d");
      comVolta(p, 320, 320 * 0.36, 50, function () { /* Grande Mancha Escura */
        var x = 320 * 0.36, y = 160 * 0.40;
        var g = p.createRadialGradient(x, y, 3, x, y, 46);
        g.addColorStop(0, "rgba(18,34,84,.92)");
        g.addColorStop(0.7, "rgba(24,48,108,.75)");
        g.addColorStop(1, "rgba(24,48,108,0)");
        p.fillStyle = g;
        p.save(); p.translate(x, y); p.scale(1, 0.55);
        p.beginPath(); p.arc(0, 0, 46, 0, Math.PI * 2); p.fill();
        p.restore();
      });
      manchas(p, 320, 160, 34, 93, "rgba(240,248,255,ALFA)", 0.22, 3.2);
    } else if (id === "Moon") {
      tela = pintarPixels(384, 192, function (u, v) {
        var n = fbm(u, v, 16, 8, 4, 101);
        var base = faixa(n,
          [[0, [128, 126, 122]], [0.5, [168, 166, 160]],
           [1, [204, 202, 196]]]);
        return base;
      });
      p = tela.getContext("2d");
      MARES_LUA.forEach(function (mar) {
        var x = 384 * (0.25 + mar[0] / 360);
        var y = 192 * (0.5 - mar[1] / 180);
        var rx = 384 * mar[2], ry = 192 * mar[3];
        comVolta(p, 384, x, rx, function () {
          var g = p.createRadialGradient(x, y, 2, x, y, rx);
          g.addColorStop(0, "rgba(74,76,82,.92)");
          g.addColorStop(0.78, "rgba(88,90,96,.82)");
          g.addColorStop(1, "rgba(88,90,96,0)");
          p.fillStyle = g;
          p.save(); p.translate(x, y); p.scale(1, ry / rx);
          p.beginPath(); p.arc(0, 0, rx, 0, Math.PI * 2); p.fill();
          p.restore();
        });
      });
      crateras(p, 384, 192, 420, 102, 0.85);
      /* Tycho e seus raios claros */
      comVolta(p, 384, 384 * (0.25 - 11 / 360), 130, function () {
        var x = 384 * (0.25 - 11 / 360), y = 192 * (0.5 + 43 / 180);
        p.strokeStyle = "rgba(245,245,240,.35)"; p.lineWidth = 1.6;
        var rnd = aleatorioDe(103);
        for (var i = 0; i < 22; i++) {
          var ang = rnd() * Math.PI * 2, comp = 30 + rnd() * 90;
          p.beginPath(); p.moveTo(x, y);
          p.lineTo(x + Math.cos(ang) * comp, y + Math.sin(ang) * comp * 0.6);
          p.stroke();
        }
        p.beginPath(); p.arc(x, y, 6, 0, Math.PI * 2);
        p.fillStyle = "rgba(240,240,236,.95)"; p.fill();
      });
    } else if (id === "Sun") {
      tela = pintarPixels(320, 160, function (u, v) {
        var granulo = fbm(u, v, 42, 21, 2, 111);
        var mancha = fbm(u, v, 5, 3, 3, 112);
        var base = faixa(granulo * 0.75 + mancha * 0.25,
          [[0, [214, 116, 32]], [0.42, [242, 158, 52]],
           [0.72, [252, 196, 92]], [1, [255, 232, 170]]]);
        if (mancha < 0.34) base = mistura(base, [150, 78, 34],
          (0.34 - mancha) * 1.5);
        return base;
      });
    } else {
      tela = pintarPixels(64, 32, function () { return [200, 200, 200]; });
    }
    return tela;
  }
  function pintura(id) {
    if (!pinturas[id]) {
      var t0 = performance.now();
      pinturas[id] = pintarCorpo(id);
      gradesRuido.clear();
      tempoPinturaMs += performance.now() - t0;
    }
    return pinturas[id];
  }
  function textura(id) {
    if (!texturasCache[id]) {
      var t = new THREE.CanvasTexture(pintura(id));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      texturasCache[id] = t;
    }
    return texturasCache[id];
  }
  /* anel de Saturno: faixa radial com divisões (Cassini inclusive) */
  function texturaAnel() {
    if (texturasCache.anel) return texturasCache.anel;
    var w = 1024, tela = novoCanvas(w, 8);
    var p = tela.getContext("2d");
    var img = p.createImageData(w, 8);
    for (var x = 0; x < w; x++) {
      var t = x / w; /* 0 = borda interna, 1 = externa */
      var alfa, cor;
      if (t < 0.06) { alfa = t / 0.06 * 90; cor = [168, 150, 122]; }
      else if (t < 0.42) { /* anel B, o mais brilhante */
        alfa = 235; cor = faixa(t, [[0.06, [196, 176, 142]],
          [0.25, [232, 216, 184]], [0.42, [218, 200, 166]]]);
      } else if (t < 0.50) { alfa = 26; cor = [120, 108, 92]; } /* Cassini */
      else if (t < 0.86) { /* anel A */
        alfa = 205; cor = faixa(t, [[0.5, [224, 208, 176]],
          [0.86, [204, 188, 156]]]);
        if (t > 0.78 && t < 0.795) alfa = 70; /* divisão de Encke */
      } else { alfa = Math.max(0, 150 * (1 - (t - 0.86) / 0.14));
               cor = [190, 174, 146]; }
      var risca = 0.92 + 0.08 * Math.sin(t * 620) *
                  Math.sin(t * 173 + 2);
      for (var y = 0; y < 8; y++) {
        var i = (y * w + x) * 4;
        img.data[i] = cor[0] * risca; img.data[i + 1] = cor[1] * risca;
        img.data[i + 2] = cor[2] * risca; img.data[i + 3] = alfa;
      }
    }
    p.putImageData(img, 0, 0);
    var tex = new THREE.CanvasTexture(tela);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    texturasCache.anel = tex;
    return tex;
  }
  var COM_RELEVO = { Mercury: 0.6, Mars: 0.45, Moon: 0.7, Earth: 0.25 };

  /* ================= A · sistema solar ================= */
  /* distância real (UA) -> raio da cena, escala logarítmica */
  function raioCena(ua) { return 5 + 22 * Math.log10(1 + ua); }
  function posicaoCena(vetor) {
    var d = Math.hypot(vetor.x, vetor.y, vetor.z);
    if (d === 0) return new THREE.Vector3(0, 0, 0);
    var k = raioCena(d) / d;
    /* eclíptica (x, y, z-norte) -> cena (x, cima, -y) */
    return new THREE.Vector3(vetor.x * k, vetor.z * k, -vetor.y * k);
  }

  function construirSistema() {
    var cena = new THREE.Scene();
    cena.add(new THREE.AmbientLight(0xffffff, 0.16));
    var luzSol = new THREE.PointLight(0xffffff, 2.6, 0, 0);
    cena.add(luzSol);
    cena.add(fundoEstrelas(320, 1400));

    var sol = esfera(2.1, 0xffffff, false, "Sun");
    cena.add(sol);
    var rotSol = rotulo("Sol", 2.4);
    rotSol.position.set(0, 4.3, 0);
    cena.add(rotSol);

    var corpos = {};
    PLANETAS.forEach(function (p) {
      /* órbita: posições reais ao longo de um período inteiro */
      var periodo = Astronomy.PlanetOrbitalPeriod(p.id);
      var pontos = [];
      var base = estado.sistema.data.getTime();
      for (var i = 0; i <= 160; i++) {
        var t = new Date(base + (i / 160) * periodo * 864e5);
        pontos.push(posicaoCena(Astronomy.HelioVector(p.id, t)));
      }
      cena.add(linhaPontos(pontos, p.id === "Mars" ? 0xe11d2e : 0x8a8a8a,
                           p.id === "Mars" ? 0.5 : 0.32));

      var grupo = new THREE.Group();
      var bola = esfera(p.raio, p.cor, true, p.id);
      grupo.add(bola);
      if (p.id === "Saturn") {
        var geoAnel = new THREE.RingGeometry(p.raio * 1.45,
                                             p.raio * 2.35, 96, 1);
        var posAnel = geoAnel.attributes.position;
        var uvAnel = geoAnel.attributes.uv;
        for (var vi = 0; vi < posAnel.count; vi++) {
          var vr = Math.hypot(posAnel.getX(vi), posAnel.getY(vi));
          uvAnel.setXY(vi, (vr / p.raio - 1.45) / 0.9, 0.5);
        }
        var anel = new THREE.Mesh(geoAnel,
          new THREE.MeshBasicMaterial({ map: texturaAnel(),
            side: THREE.DoubleSide, transparent: true }));
        anel.rotation.x = Math.PI / 2 - 0.42;
        grupo.add(anel);
      }
      var nome = rotulo(p.nome, p.id === "Mars" ? 2.3 : 2.0,
                        p.id === "Mars" ? "#ff5a66" : undefined);
      nome.position.set(0, p.raio + 1.7, 0);
      grupo.add(nome);
      /* alvo de toque generoso, invisível */
      var alvo = new THREE.Mesh(new THREE.SphereGeometry(
        Math.max(1.7, p.raio * 2.4), 10, 8),
        new THREE.MeshBasicMaterial({ visible: false }));
      alvo.userData.planeta = p.id;
      grupo.add(alvo);
      cena.add(grupo);
      corpos[p.id] = { grupo: grupo, alvo: alvo, dados: p, bola: bola };
    });

    function atualizar(dt) {
      var st = estado.sistema;
      if (st.velocidade && !reduzMovimento) {
        st.data = new Date(st.data.getTime() +
          st.velocidade * dt * 864e5);
        $("e3d-data-sistema").textContent = fmtData(st.data);
      }
      var giros = { Mercury: 58.6, Venus: -243, Earth: 1, Mars: 1.03,
                    Jupiter: 0.41, Saturn: 0.44, Uranus: -0.72,
                    Neptune: 0.67 };
      var inclinacoes = { Earth: 0.41, Mars: 0.44, Saturn: 0.47,
                          Uranus: 1.71, Neptune: 0.49, Jupiter: 0.05 };
      PLANETAS.forEach(function (p) {
        var v = Astronomy.HelioVector(p.id, st.data);
        corpos[p.id].grupo.position.copy(posicaoCena(v));
        corpos[p.id].grupo.rotation.z = inclinacoes[p.id] || 0.03;
        corpos[p.id].bola.rotation.y =
          (st.data.getTime() / 864e5 / giros[p.id]) * Math.PI * 2;
      });
      cameraOrbitando(st, new THREE.Vector3(0, 0, 0));
      if (st.velocidade && Date.now() - (st.ultimaFicha || 0) > 700) {
        st.ultimaFicha = Date.now();
        fichaPlaneta(st.selecionado);
      }
    }
    return { scene: cena, atualizar: atualizar, corpos: corpos };
  }

  function fichaPlaneta(id) {
    var p = PLANETAS.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    estado.sistema.selecionado = id;
    var data = estado.sistema.data;
    function pos2D(vetor) {
      var d = Math.hypot(vetor.x, vetor.y, vetor.z);
      var k = d ? raioCena(d) / d : 0;
      return { x: vetor.x * k, z: -vetor.y * k };
    }
    var helio = Astronomy.HelioVector(id, data);
    var distSol = Math.hypot(helio.x, helio.y, helio.z);
    var html = "<strong>" + p.nome + "</strong> · " + fmtData(data) + "<br>" +
      "Distância do Sol: " + fmt(distSol, 3) + " UA (" +
      fmt(distSol * KM_UA / 1e6, 1) + " milhões de km)";
    if (id !== "Earth") {
      var sc = signoConstelacao(id, data);
      html += "<br>Distância da Terra: " + fmt(sc.distTerraUA, 3) + " UA (" +
        fmt(sc.distTerraUA * KM_UA / 1e6, 1) + " milhões de km)" +
        "<br>Signo tropical: <strong>" + sc.signo + "</strong> (" +
        fmt(sc.grau, 1) + "°) · Constelação real: <strong>" +
        sc.constelacao + "</strong>" +
        "<br><span class=\"e3d-trad\">Na tradição astrológica: " +
        p.trad + ".</span>";
      var pos = ctx && ctx.getPosicao();
      if (pos) {
        try {
          var obs = new Astronomy.Observer(pos.latitude, pos.longitude, 0);
          var agora = new Date();
          var eq = Astronomy.Equator(id, agora, obs, true, true);
          var horiz = Astronomy.Horizon(agora, obs, eq.ra, eq.dec, "normal");
          html += "<br>Agora, da sua localização: " +
            (horiz.altitude > 0
              ? fmt(horiz.altitude, 0) + "° acima do horizonte (azimute " +
                fmt(horiz.azimuth, 0) + "°)"
              : "abaixo do horizonte");
        } catch (e) { /* ficha segue sem isso */ }
      } else {
        html += "<br><span class=\"e3d-trad\">Ative a localização " +
          "(botão no Céu da noite) para saber se está visível daí.</span>";
      }
    } else {
      html += "<br><span class=\"e3d-trad\">Você está aqui. " + p.trad +
        ".</span>";
    }
    $("e3d-ficha").innerHTML = html;
  }

  /* câmera orbitando um centro (sistema e lua) */
  function cameraOrbitando(st, centro) {
    var x = centro.x + st.dist * Math.cos(st.el) * Math.sin(st.az);
    var y = centro.y + st.dist * Math.sin(st.el);
    var z = centro.z + st.dist * Math.cos(st.el) * Math.cos(st.az);
    camera.position.set(x, y, z);
    camera.lookAt(centro);
    if (camera.fov !== 55) { camera.fov = 55; camera.updateProjectionMatrix(); }
  }

  /* ================= B · céu da noite ================= */
  /* RA/Dec (graus, J2000) -> altura/azimute para observador e hora.
     Precessão ignorada (desvio < 0,4°, invisível a olho nu). */
  function altAz(raGraus, decGraus, data, lat, lon) {
    var lst = (Astronomy.SiderealTime(data) * 15 + lon) % 360;
    var ha = ((lst - raGraus + 540) % 360) - 180;
    var haR = ha * Math.PI / 180, decR = decGraus * Math.PI / 180;
    var latR = lat * Math.PI / 180;
    var alt = Math.asin(Math.sin(decR) * Math.sin(latR) +
      Math.cos(decR) * Math.cos(latR) * Math.cos(haR));
    var az = Math.atan2(Math.sin(haR),
      Math.cos(haR) * Math.sin(latR) - Math.tan(decR) * Math.cos(latR));
    return { alt: alt * 180 / Math.PI,
             az: ((az * 180 / Math.PI) + 180 + 360) % 360 };
  }
  function vetorCeu(alt, az, raio) {
    var a = alt * Math.PI / 180, z = az * Math.PI / 180;
    return new THREE.Vector3(raio * Math.cos(a) * Math.sin(z),
                             raio * Math.sin(a),
                             -raio * Math.cos(a) * Math.cos(z));
  }

  function construirCeu() {
    var cena = new THREE.Scene();
    cena.add(new THREE.AmbientLight(0xffffff, 0.14));
    var luzSol = new THREE.DirectionalLight(0xffffff, 2.4);
    cena.add(luzSol); cena.add(luzSol.target);

    var dados = window.ARES_ESTRELAS;
    var RAIO = 100;
    /* estrelas: pontos com tamanho por magnitude */
    var n = dados.estrelas.length;
    var pos = new Float32Array(n * 3);
    var geoEstrelas = new THREE.BufferGeometry();
    geoEstrelas.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    var pontos = new THREE.Points(geoEstrelas, new THREE.PointsMaterial(
      { color: 0xf2f2f2, size: 1.6, sizeAttenuation: false,
        transparent: true, opacity: 0.9, depthWrite: false }));
    cena.add(pontos);
    /* brilho extra só para as mais brilhantes (segunda camada) */
    var brilhantes = dados.estrelas.filter(function (e) { return e[2] <= 2.0; });
    var posB = new Float32Array(brilhantes.length * 3);
    var geoB = new THREE.BufferGeometry();
    geoB.setAttribute("position", new THREE.BufferAttribute(posB, 3));
    cena.add(new THREE.Points(geoB, new THREE.PointsMaterial(
      { color: 0xffffff, size: 3.2, sizeAttenuation: false,
        transparent: true, opacity: 0.95, depthWrite: false })));

    /* linhas das constelações (rank 1 e 2; rank 3 só linhas fracas) */
    var segmentos = [];
    dados.constelacoes.forEach(function (c) {
      c.linhas.forEach(function (linha) {
        for (var i = 0; i + 1 < linha.length; i++) {
          segmentos.push({ a: linha[i], b: linha[i + 1], rank: c.rank });
        }
      });
    });
    var posL = new Float32Array(segmentos.length * 6);
    var geoL = new THREE.BufferGeometry();
    geoL.setAttribute("position", new THREE.BufferAttribute(posL, 3));
    cena.add(new THREE.LineSegments(geoL, new THREE.LineBasicMaterial(
      { color: 0x9a9a9a, transparent: true, opacity: 0.34,
        depthWrite: false })));

    /* nomes das constelações conhecidas */
    var rotulosConst = dados.constelacoes
      .filter(function (c) { return c.rank <= 2; })
      .map(function (c) {
        var r = rotulo(c.nome, 3.4, "rgba(200,200,200,.75)");
        cena.add(r);
        return { sprite: r, ancora: c.ancora };
      });

    /* horizonte, chão e pontos cardeais */
    var circulo = [];
    for (var g = 0; g <= 360; g += 3) circulo.push(vetorCeu(0, g, RAIO));
    cena.add(linhaPontos(circulo, 0xe11d2e, 0.55));
    [30, 60].forEach(function (alt) {
      var c = [];
      for (var g2 = 0; g2 <= 360; g2 += 4) c.push(vetorCeu(alt, g2, RAIO));
      cena.add(linhaPontos(c, 0x666666, 0.22));
    });
    var chao = new THREE.Mesh(new THREE.CircleGeometry(RAIO, 48),
      new THREE.MeshBasicMaterial({ color: 0x070707, transparent: true,
                                    opacity: 0.94, side: THREE.DoubleSide }));
    chao.rotation.x = -Math.PI / 2;
    chao.position.y = -0.4;
    cena.add(chao);
    [["N", 0], ["L", 90], ["S", 180], ["O", 270]].forEach(function (par) {
      var r = rotulo(par[0], 4.2, par[0] === "N" ? "#ff5a66" : undefined);
      r.position.copy(vetorCeu(2.5, par[1], RAIO - 4));
      cena.add(r);
    });

    /* Lua e planetas */
    var lua = esfera(3.4, 0xe8e8e8, true, "Moon");
    cena.add(lua);
    var rotLua = rotulo("Lua", 3.2);
    cena.add(rotLua);
    var sol = esfera(3.0, 0xffffff, false, "Sun");
    cena.add(sol);
    var corposCeu = PLANETAS.filter(function (p) { return p.id !== "Earth"; })
      .map(function (p) {
        var bola = esfera(p.id === "Mars" ? 1.15 : 0.95, p.cor, true, p.id);
        cena.add(bola);
        var nome = rotulo(p.nome, 3.0,
                          p.id === "Mars" ? "#ff5a66" : undefined);
        cena.add(nome);
        return { dados: p, bola: bola, nome: nome };
      });

    var ultimoCalculo = 0;
    function recalcular(data, lat, lon) {
      var i, e, aa, v;
      for (i = 0; i < n; i++) {
        e = dados.estrelas[i];
        aa = altAz(e[0], e[1], data, lat, lon);
        v = vetorCeu(aa.alt, aa.az, RAIO);
        pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      }
      geoEstrelas.attributes.position.needsUpdate = true;
      for (i = 0; i < brilhantes.length; i++) {
        e = brilhantes[i];
        aa = altAz(e[0], e[1], data, lat, lon);
        v = vetorCeu(aa.alt, aa.az, RAIO);
        posB[i * 3] = v.x; posB[i * 3 + 1] = v.y; posB[i * 3 + 2] = v.z;
      }
      geoB.attributes.position.needsUpdate = true;
      for (i = 0; i < segmentos.length; i++) {
        var s = segmentos[i];
        var a1 = altAz(s.a[0], s.a[1], data, lat, lon);
        var a2 = altAz(s.b[0], s.b[1], data, lat, lon);
        var v1 = vetorCeu(a1.alt, a1.az, RAIO - 0.5);
        var v2 = vetorCeu(a2.alt, a2.az, RAIO - 0.5);
        posL.set([v1.x, v1.y, v1.z, v2.x, v2.y, v2.z], i * 6);
      }
      geoL.attributes.position.needsUpdate = true;
      rotulosConst.forEach(function (r) {
        var a3 = altAz(r.ancora[0], r.ancora[1], data, lat, lon);
        r.sprite.visible = a3.alt > 4;
        r.sprite.position.copy(vetorCeu(a3.alt, a3.az, RAIO - 6));
      });
      /* corpos do sistema solar: posição topocêntrica real */
      var obs = new Astronomy.Observer(lat, lon, 0);
      function colocar(corpo, bola, nome, raio) {
        var eq = Astronomy.Equator(corpo, data, obs, true, true);
        var h = Astronomy.Horizon(data, obs, eq.ra, eq.dec, "normal");
        var p = vetorCeu(h.altitude, h.azimuth, raio);
        bola.position.copy(p);
        bola.visible = h.altitude > -2;
        if (nome) {
          nome.position.copy(vetorCeu(h.altitude + 3.2, h.azimuth, raio - 4));
          nome.visible = h.altitude > -2;
        }
        return h;
      }
      colocar("Moon", lua, rotLua, RAIO - 8);
      lua.lookAt(0, 0, 0); /* face conhecida voltada para o observador */
      var hSol = colocar("Sun", sol, null, RAIO - 8);
      luzSol.position.copy(vetorCeu(hSol.altitude, hSol.azimuth, 60));
      corposCeu.forEach(function (c) {
        colocar(c.dados.id, c.bola, c.nome, RAIO - 10);
      });
      ultimoCalculo = Date.now();
    }

    function atualizar() {
      var st = estado.ceu;
      var posicao = ctx && ctx.getPosicao();
      var aviso = $("e3d-ceu-aviso");
      if (!posicao) {
        aviso.hidden = false;
        $("e3d-data-ceu").textContent = "sem localização";
        return;
      }
      aviso.hidden = true;
      var data = new Date(Date.now() + st.deslocHoras * 36e5);
      if (Date.now() - ultimoCalculo > 20000 || st.recalcular) {
        recalcular(data, posicao.latitude, posicao.longitude);
        st.recalcular = false;
        $("e3d-data-ceu").textContent =
          (st.deslocHoras ? fmtData(data) : "agora · " + fmtData(data));
      }
      camera.position.set(0, 0, 0);
      var alvo = vetorCeu(st.el, st.az, 10);
      camera.lookAt(alvo);
      if (camera.fov !== st.fov) {
        camera.fov = st.fov; camera.updateProjectionMatrix();
      }
    }
    return { scene: cena, atualizar: atualizar };
  }

  /* ================= C · Terra–Lua–Sol ================= */
  function nomeFase(faseGraus, fracao) {
    if (faseGraus < 8 || faseGraus > 352) return "Lua nova";
    if (faseGraus < 82) return "Lua crescente";
    if (faseGraus < 98) return "Quarto crescente";
    if (faseGraus < 172) return "Gibosa crescente";
    if (faseGraus < 188) return "Lua cheia";
    if (faseGraus < 262) return "Gibosa minguante";
    if (faseGraus < 278) return "Quarto minguante";
    return "Lua minguante";
  }

  function construirLua() {
    var cena = new THREE.Scene();
    cena.add(new THREE.AmbientLight(0xffffff, 0.30));
    cena.add(fundoEstrelas(320, 900));
    var luzSol = new THREE.DirectionalLight(0xffffff, 2.6);
    cena.add(luzSol); cena.add(luzSol.target);

    var terra = esfera(2.0, 0xd7dde2, true, "Earth");
    terra.rotation.y = 2.35; /* Américas/Atlântico para a câmera */
    cena.add(terra);
    var rotTerra = rotulo("Terra", 1.5);
    rotTerra.position.set(0, 3.5, 0);
    cena.add(rotTerra);
    /* eixo da Terra inclinado, só como referência visual */
    var eixo = linhaPontos([new THREE.Vector3(-0.9, -3, 0),
                            new THREE.Vector3(0.9, 3, 0)], 0x888888, 0.5);
    cena.add(eixo);

    var lua = esfera(0.62, 0xe8e8e8, true, "Moon");
    cena.add(lua);
    var rotLua = rotulo("Lua", 1.4);
    cena.add(rotLua);

    var sol = esfera(2.6, 0xffffff, false, "Sun");
    cena.add(sol);
    var rotSol = rotulo("Sol", 1.6);
    cena.add(rotSol);
    /* raios de luz: linhas fracas do Sol até a Terra */
    var raios = [];
    for (var i = -1; i <= 1; i++) raios.push(i);
    var linhasRaios = raios.map(function () {
      var l = linhaPontos([new THREE.Vector3(), new THREE.Vector3()],
                          0xffffff, 0.16);
      cena.add(l);
      return l;
    });

    /* órbita da Lua: posições reais ao longo de um mês */
    var pontosOrbita = [];
    var base = estado.lua.data.getTime();
    for (var j = 0; j <= 120; j++) {
      var t = new Date(base + (j / 120) * 27.32 * 864e5);
      var g = Astronomy.GeoMoon(t);
      var d = Math.hypot(g.x, g.y, g.z);
      var k = (10.5 * d / 0.00257) / d;
      pontosOrbita.push(new THREE.Vector3(g.x * k, g.z * k, -g.y * k));
    }
    cena.add(linhaPontos(pontosOrbita, 0x9a9a9a, 0.4));

    function atualizar(dt) {
      var st = estado.lua;
      if (st.velocidade && !reduzMovimento) {
        st.data = new Date(st.data.getTime() + st.velocidade * dt * 864e5);
        $("e3d-data-lua").textContent = fmtData(st.data);
        fichaLua();
      }
      var g = Astronomy.GeoMoon(st.data);
      var d = Math.hypot(g.x, g.y, g.z);
      var k = (10.5 * d / 0.00257) / d;
      lua.position.set(g.x * k, g.z * k, -g.y * k);
      lua.lookAt(0, 0, 0); /* travada por maré: mesma face para a Terra */
      rotLua.position.copy(lua.position).y += 1.5;
      /* Sol na direção real, longe (distância artística) */
      var gs = Astronomy.GeoVector("Sun", st.data, true);
      var ds = Math.hypot(gs.x, gs.y, gs.z);
      var dirSol = new THREE.Vector3(gs.x / ds, gs.z / ds, -gs.y / ds);
      sol.position.copy(dirSol).multiplyScalar(30);
      rotSol.position.copy(sol.position).y += 3.6;
      luzSol.position.copy(dirSol).multiplyScalar(60);
      linhasRaios.forEach(function (l, idx) {
        var desvio = new THREE.Vector3(0, (idx - 1) * 4.5, (idx - 1) * 2);
        var geo = l.geometry;
        geo.setFromPoints([
          sol.position.clone().add(desvio),
          desvio.clone().multiplyScalar(0.25)
        ]);
      });
      cameraOrbitando(st, new THREE.Vector3(0, 0, 0));
    }
    return { scene: cena, atualizar: atualizar };
  }

  function fichaLua() {
    var data = estado.lua.data;
    var ilum = Astronomy.Illumination("Moon", data);
    var fase = Astronomy.MoonPhase(data);
    var lib = Astronomy.Libration(data);
    var anterior = Astronomy.SearchMoonPhase(0,
      new Date(data.getTime() - 32 * 864e5), 33);
    var idade = anterior
      ? (data - anterior.date) / 864e5 : fase / 360 * 29.53;
    var cheia = Astronomy.SearchMoonPhase(180, data, 40);
    var nova = Astronomy.SearchMoonPhase(0, data, 40);
    var fmtDia = function (d) {
      return d.toLocaleDateString("pt-BR",
        { day: "2-digit", month: "short" }) + " às " +
        d.toLocaleTimeString("pt-BR",
          { hour: "2-digit", minute: "2-digit" });
    };
    $("e3d-ficha-lua").innerHTML =
      "<strong>" + nomeFase(fase, ilum.phase_fraction) + "</strong> · " +
      fmt(ilum.phase_fraction * 100, 0) + "% iluminada · idade " +
      fmt(idade, 1) + " dias<br>" +
      "Distância da Terra: " + fmt(lib.dist_km, 0) + " km · " +
      "libração " + fmt(lib.elon, 1) + "° / " + fmt(lib.elat, 1) + "°<br>" +
      "Próxima cheia: " + (cheia ? fmtDia(cheia.date) : "—") +
      " · próxima nova: " + (nova ? fmtDia(nova.date) : "—");
    desenharFase2D(fase, ilum.phase_fraction);
  }

  /* miniatura da fase como vista da Terra (hemisfério sul:
     crescente ilumina a esquerda, minguante a direita) */
  function desenharFase2D(faseGraus, fracao) {
    var tela = $("e3d-fase2d");
    if (!tela) return;
    var p = tela.getContext("2d");
    var cx = tela.width / 2, cy = tela.height / 2, r = cx - 3;
    p.clearRect(0, 0, tela.width, tela.height);
    p.beginPath(); p.arc(cx, cy, r, 0, Math.PI * 2);
    p.fillStyle = "#1c1c1c"; p.fill();
    p.strokeStyle = "rgba(255,255,255,.35)"; p.stroke();
    var crescente = faseGraus < 180;
    var k = Math.cos(faseGraus * Math.PI / 180); /* 1 nova, -1 cheia */
    p.beginPath();
    /* metade iluminada: esquerda na crescente (sul), direita na minguante */
    p.arc(cx, cy, r, Math.PI / 2, Math.PI * 1.5, !crescente);
    p.ellipse(cx, cy, Math.abs(k) * r, r, 0,
              Math.PI * 1.5, Math.PI / 2, (k > 0) === crescente);
    p.closePath();
    p.fillStyle = "#f0f0f0"; p.fill();
  }

  /* ================= gestos ================= */
  function ligarGestos(tela) {
    var ponteiros = new Map();
    var ultimo = null, distanciaPinca = 0, inicioToque = 0, moveu = 0;
    tela.style.touchAction = "none";
    tela.addEventListener("pointerdown", function (e) {
      ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ponteiros.size === 1) {
        ultimo = { x: e.clientX, y: e.clientY };
        inicioToque = Date.now(); moveu = 0;
      }
      if (ponteiros.size === 2) {
        var pts = Array.from(ponteiros.values());
        distanciaPinca = Math.hypot(pts[0].x - pts[1].x,
                                    pts[0].y - pts[1].y);
      }
      tela.setPointerCapture(e.pointerId);
    });
    tela.addEventListener("pointermove", function (e) {
      if (!ponteiros.has(e.pointerId)) return;
      ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ponteiros.size === 2) {
        var pts = Array.from(ponteiros.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (distanciaPinca > 0) zoom(distanciaPinca / d);
        distanciaPinca = d;
        moveu = 99;
        return;
      }
      if (!ultimo) return;
      var dx = e.clientX - ultimo.x, dy = e.clientY - ultimo.y;
      ultimo = { x: e.clientX, y: e.clientY };
      moveu += Math.abs(dx) + Math.abs(dy);
      girar(dx, dy);
    });
    function soltar(e) {
      var eraUm = ponteiros.size === 1;
      ponteiros.delete(e.pointerId);
      if (ponteiros.size === 0) {
        if (eraUm && moveu < 7 && Date.now() - inicioToque < 450) {
          tocar(e.clientX, e.clientY);
        }
        ultimo = null;
      }
    }
    tela.addEventListener("pointerup", soltar);
    tela.addEventListener("pointercancel", soltar);
    tela.addEventListener("wheel", function (e) {
      e.preventDefault();
      zoom(e.deltaY > 0 ? 1.12 : 0.89);
    }, { passive: false });
  }
  function girar(dx, dy) {
    if (vista === "ceu") {
      var st = estado.ceu;
      st.az = ((st.az - dx * 0.22) % 360 + 360) % 360;
      st.el = Math.max(-8, Math.min(88, st.el + dy * 0.18));
    } else {
      var s = estado[vista];
      s.az -= dx * 0.006;
      s.el = Math.max(-1.35, Math.min(1.45, s.el + dy * 0.005));
    }
    pedirQuadro();
  }
  function zoom(fator) {
    if (vista === "ceu") {
      estado.ceu.fov = Math.max(28, Math.min(85, estado.ceu.fov * fator));
    } else {
      var s = estado[vista];
      s.dist = Math.max(14, Math.min(170, s.dist * fator));
    }
    pedirQuadro();
  }
  function tocar(x, y) {
    if (vista !== "sistema" || !cenas.sistema) return;
    var caixa = renderer.domElement.getBoundingClientRect();
    var ndc = new THREE.Vector2(
      ((x - caixa.left) / caixa.width) * 2 - 1,
      -((y - caixa.top) / caixa.height) * 2 + 1);
    var raio = new THREE.Raycaster();
    raio.setFromCamera(ndc, camera);
    var alvos = PLANETAS.map(function (p) {
      return cenas.sistema.corpos[p.id].alvo;
    });
    var acertos = raio.intersectObjects(alvos, false);
    if (acertos.length) fichaPlaneta(acertos[0].object.userData.planeta);
  }

  /* ================= laço de renderização ================= */
  function ativo() {
    return webglOk && !document.hidden &&
      ctx && ctx.getAbaAtiva() === "espaco";
  }
  function quadro(agora) {
    rafId = null;
    if (!ativo()) { vigiar(); return; }
    var dt = Math.min(0.1, (agora - ultimoQuadro) / 1000 || 0);
    ultimoQuadro = agora;
    var cena = cenas[vista];
    if (cena) {
      cena.atualizar(dt);
      renderer.render(cena.scene, camera);
    }
    /* continua só se algo se move sozinho; parado, o vigia acorda
       a cada 600 ms (relógio do céu, troca de aba, visibilidade) */
    var st = estado[vista];
    if (vista !== "ceu" && st.velocidade && !reduzMovimento) {
      rafId = requestAnimationFrame(quadro);
    } else {
      vigiar();
    }
  }
  function pedirQuadro() {
    if (rafId == null && webglOk) {
      ultimoQuadro = performance.now();
      rafId = requestAnimationFrame(quadro);
    }
  }
  function vigiar() {
    if (vigiaId != null) return;
    vigiaId = setInterval(function () {
      if (ativo()) {
        clearInterval(vigiaId); vigiaId = null;
        pedirQuadro();
      }
    }, 600);
  }

  function redimensionar() {
    if (!renderer || !recipiente) return;
    var largura = recipiente.clientWidth;
    var altura = recipiente.clientHeight;
    if (!largura || !altura) return;
    renderer.setSize(largura, altura, false);
    camera.aspect = largura / altura;
    camera.updateProjectionMatrix();
    pedirQuadro();
  }

  /* ================= troca de vista ================= */
  function trocarVista(nova) {
    vista = nova;
    document.querySelectorAll(".e3d-aba").forEach(function (b) {
      var ativa = b.dataset.vista === nova;
      b.setAttribute("aria-selected", ativa ? "true" : "false");
      b.classList.toggle("ativa", ativa);
    });
    ["sistema", "ceu", "lua"].forEach(function (v) {
      $("e3d-controles-" + v).hidden = v !== nova;
    });
    $("e3d-ficha").hidden = nova !== "sistema";
    document.querySelector(".e3d-lua-topo").hidden = nova !== "lua";
    if (nova !== "ceu") $("e3d-ceu-aviso").hidden = true;
    if (!webglOk) { desenharFallback(); return; }
    if (nova === "ceu" && !cenas.ceu) {
      $("e3d-data-ceu").textContent = "carregando as estrelas…";
      ctx.carregarBiblioteca("estrelas.js").then(function (ok) {
        if (ok && window.ARES_ESTRELAS) {
          cenas.ceu = construirCeu();
          estado.ceu.pronto = true;
          estado.ceu.recalcular = true;
        } else {
          $("e3d-data-ceu").textContent =
            "não consegui carregar o catálogo de estrelas";
        }
        pedirQuadro();
      });
      return;
    }
    if (nova === "lua" && !cenas.lua) {
      cenas.lua = construirLua();
      fichaLua();
    }
    if (nova === "sistema") fichaPlaneta(estado.sistema.selecionado);
    pedirQuadro();
  }

  /* ================= fallback sem WebGL ================= */
  function desenharFallback() {
    var tela = $("e3d-fallback");
    tela.hidden = false;
    if (recipiente) recipiente.hidden = true;
    var p = tela.getContext("2d");
    var W = tela.width, H = tela.height, cx = W / 2, cy = H / 2;
    p.fillStyle = "#050505"; p.fillRect(0, 0, W, H);
    var escala = Math.min(W, H) / 2 / 40;
    var imgSol = pintura("Sun");
    p.save();
    p.beginPath(); p.arc(cx, cy, 6, 0, Math.PI * 2); p.clip();
    p.drawImage(imgSol, imgSol.width * 0.25, 0, imgSol.width / 2,
                imgSol.height, cx - 6, cy - 6, 12, 12);
    p.restore();
    var data = estado.sistema.data;
    function pos2D(vetor) {
      var d = Math.hypot(vetor.x, vetor.y, vetor.z);
      var k = d ? raioCena(d) / d : 0;
      return { x: vetor.x * k, z: -vetor.y * k };
    }
    PLANETAS.forEach(function (planeta) {
      var periodo = Astronomy.PlanetOrbitalPeriod(planeta.id);
      p.beginPath();
      for (var i = 0; i <= 90; i++) {
        var t = new Date(data.getTime() + (i / 90) * periodo * 864e5);
        var v = pos2D(Astronomy.HelioVector(planeta.id, t));
        var x = cx + v.x * escala, y = cy + v.z * escala;
        if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
      }
      p.strokeStyle = planeta.id === "Mars"
        ? "rgba(225,29,46,.6)" : "rgba(160,160,160,.4)";
      p.stroke();
      var atual = pos2D(Astronomy.HelioVector(planeta.id, data));
      var imgPlaneta = pintura(planeta.id);
      var rPlaneta = Math.max(2.5, planeta.raio * 2.6);
      p.save();
      p.beginPath();
      p.arc(cx + atual.x * escala, cy + atual.z * escala, rPlaneta,
            0, Math.PI * 2);
      p.clip();
      p.drawImage(imgPlaneta, imgPlaneta.width * 0.25, 0,
                  imgPlaneta.width / 2, imgPlaneta.height,
                  cx + atual.x * escala - rPlaneta,
                  cy + atual.z * escala - rPlaneta,
                  rPlaneta * 2, rPlaneta * 2);
      p.restore();
      p.fillStyle = "rgba(240,240,240,.9)";
      p.font = "11px Georgia, serif";
      p.fillText(planeta.nome, cx + atual.x * escala + 5,
                 cy + atual.z * escala - 5);
    });
    $("e3d-ficha").innerHTML =
      "Este aparelho não oferece WebGL, então o 3D vira este desenho " +
      "2D — as posições continuam reais, calculadas para " +
      fmtData(data) + ".";
  }

  /* ================= controles ================= */
  function ligarControles() {
    document.querySelectorAll(".e3d-aba").forEach(function (b) {
      b.addEventListener("click", function () {
        trocarVista(b.dataset.vista);
      });
    });
    document.querySelectorAll("[data-velocidade]").forEach(function (b) {
      b.addEventListener("click", function () {
        var alvo = b.dataset.velocidade.split(":");
        estado[alvo[0]].velocidade = Number(alvo[1]);
        document.querySelectorAll(
          "[data-velocidade^='" + alvo[0] + ":']").forEach(function (x) {
            x.classList.toggle("ativa", x === b);
          });
        pedirQuadro();
      });
    });
    $("e3d-hoje-sistema").addEventListener("click", function () {
      estado.sistema.data = new Date();
      estado.sistema.velocidade = 0;
      $("e3d-data-sistema").textContent = fmtData(estado.sistema.data);
      fichaPlaneta(estado.sistema.selecionado);
      pedirQuadro();
    });
    $("e3d-hoje-lua").addEventListener("click", function () {
      estado.lua.data = new Date();
      estado.lua.velocidade = 0;
      $("e3d-data-lua").textContent = fmtData(estado.lua.data);
      fichaLua();
      pedirQuadro();
    });
    document.querySelectorAll("[data-horas]").forEach(function (b) {
      b.addEventListener("click", function () {
        estado.ceu.deslocHoras = Number(b.dataset.horas);
        estado.ceu.recalcular = true;
        document.querySelectorAll("[data-horas]").forEach(function (x) {
          x.classList.toggle("ativa", x === b);
        });
        pedirQuadro();
      });
    });
    $("e3d-zoom-mais").addEventListener("click", function () { zoom(0.8); });
    $("e3d-zoom-menos").addEventListener("click", function () { zoom(1.25); });
    $("e3d-tela-cheia").addEventListener("click", function () {
      var card = $("card-espaco3d");
      if (document.fullscreenElement) document.exitFullscreen();
      else if (card.requestFullscreen) card.requestFullscreen();
    });
    document.addEventListener("fullscreenchange", function () {
      setTimeout(redimensionar, 60);
    });
    $("e3d-btn-localizacao").addEventListener("click", function () {
      if (ctx && ctx.pedirLocalizacao) ctx.pedirLocalizacao();
    });
    if (reduzMovimento) {
      document.querySelectorAll("[data-velocidade]").forEach(function (b) {
        if (Number(b.dataset.velocidade.split(":")[1]) !== 0) {
          b.disabled = true;
          b.title = "Desativado: seu aparelho pede movimento reduzido";
        }
      });
    }
    document.addEventListener("visibilitychange", pedirQuadro);
    window.addEventListener("resize", redimensionar);
  }

  /* ================= início ================= */
  function iniciar(contexto) {
    if (iniciado) { pedirQuadro(); return; }
    iniciado = true;
    ctx = contexto;
    recipiente = $("e3d-palco");
    ligarControles();
    $("e3d-data-sistema").textContent = fmtData(estado.sistema.data);
    $("e3d-data-lua").textContent = fmtData(estado.lua.data);
    try {
      if (typeof THREE === "undefined") throw new Error("sem three");
      renderer = new THREE.WebGLRenderer({ antialias: true,
                                           alpha: false });
      if (!renderer.getContext()) throw new Error("sem webgl");
      webglOk = true;
    } catch (e) {
      webglOk = false;
    }
    if (!webglOk) {
      desenharFallback();
      fichaLua();
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x050505, 1);
    recipiente.appendChild(renderer.domElement);
    camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    cenas.sistema = construirSistema();
    ligarGestos(renderer.domElement);
    if (window.ResizeObserver) {
      new ResizeObserver(redimensionar).observe(recipiente);
    }
    redimensionar();
    fichaPlaneta(estado.sistema.selecionado);
    pedirQuadro();
  }

  window.AresEspaco3D = {
    iniciar: iniciar,
    atualizarLocalizacao: function () {
      estado.ceu.recalcular = true;
      if (vista === "sistema") fichaPlaneta(estado.sistema.selecionado);
      pedirQuadro();
    },
    aoAbrirEspaco: pedirQuadro,
    tempoPinturaMs: function () { return tempoPinturaMs; }
  };
})();
