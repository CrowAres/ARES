/* ================================================================
   Ares — Lote 6 (grandes), aba Utilidades: offline honesto,
   avisos por tópico (Web Push), notas locais, notas de voz,
   registro de gastos e modo leitura com voz pt-BR.
   Contrato: window.AresExtraLote6Utilidades = { iniciar(ctx) }.
   Prévia: título + resumo fora; pesado em .completo
   [data-previa="oculto"], inicializado só ao expandir e pausado
   ao recolher (gravação, áudio e leitura em voz param).
   Privacidade: notas/voz/gastos vivem só no IndexedDB deste
   aparelho; microfone e permissão de notificação só no clique.
   Push: o servidor é o worker/ares-push.js (separado). Sem ele
   implantado e sem chaves VAPID, o card diz isso com todas as
   letras — nada de botão fingindo funcionar.
   CSP: connect-src precisa de https://ares-push.crowares.workers.dev
   e media-src precisa de blob: (tocar a nota de voz gravada).
   ================================================================ */
(function () {
  "use strict";
  if (window.AresExtraLote6Utilidades) return;
  var ABA = "utilidades";
  var ctx = null, iniciado = false, catalogo = [];
  var esc = function (s) { return String(s == null ? "" : s); };
  var urlSegura = function () { return "#"; };
  var PUSH_URL = "https://ares-push.crowares.workers.dev";

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function sub(titulo) {
    var g = el("div", "grid");
    ctx.secao.appendChild(el("h2", "sub", esc(titulo)));
    ctx.secao.appendChild(g);
    return g;
  }
  /* Card no padrão prévia: resumo visível; .completo oculto só
     inicializa na 1ª expansão (aoExpandir) e pausa ao recolher. */
  function card(g, rotulo, resumo, largo, sinonimos, aoExpandir, aoRecolher) {
    var s = el("section", "card" + (largo ? " wide" : ""));
    s.innerHTML = '<div class="label">' + esc(rotulo) + "</div>" +
      '<div class="big" style="font-size:24px">' + esc(resumo) + "</div>" +
      '<div class="detail"></div>' +
      '<div class="completo" data-previa="oculto" hidden></div>';
    g.appendChild(s);
    var r = { card: s, big: s.querySelector(".big"),
      detail: s.querySelector(".detail"),
      completo: s.querySelector(".completo"), _feito: false };
    function expandir() {
      r.completo.hidden = false;
      if (!r._feito) {
        r._feito = true;
        try { var p = aoExpandir && aoExpandir(r); if (p && p.catch) p.catch(function () {}); }
        catch (e) { /* card falha sozinho */ }
      }
    }
    function recolher() {
      r.completo.hidden = true;
      try { if (aoRecolher) aoRecolher(r); } catch (e) {}
    }
    if (window.AresPrevia && typeof window.AresPrevia.registrar === "function") {
      try {
        window.AresPrevia.registrar(s, { aoExpandir: expandir, aoRecolher: recolher });
      } catch (e) { botaoLocal(); }
    } else botaoLocal();
    function botaoLocal() {
      var b = el("button", "secundario", "Abrir");
      b.type = "button"; b.style.marginLeft = "0";
      b.addEventListener("click", function () {
        if (r.completo.hidden) { expandir(); b.textContent = "Recolher"; }
        else { recolher(); b.textContent = "Abrir"; }
      });
      s.appendChild(b);
    }
    catalogo.push({ titulo: rotulo, aba: ABA, sinonimos: sinonimos || "" });
    return r;
  }
  function credito(txt) {
    return '<div class="detail" style="color:#8a8a8a;font-size:12px">' +
      esc(txt) + "</div>";
  }
  function lista(itens) {
    return '<ul class="lista">' + itens.map(function (i) {
      return "<li>" + i + "</li>"; }).join("") + "</ul>";
  }
  function botao(txt, fn, secundario) {
    var b = el("button", secundario ? "secundario" : null, esc(txt));
    b.type = "button";
    if (secundario) b.style.marginLeft = "0";
    b.addEventListener("click", fn);
    return b;
  }
  function num(v, casas) {
    if (v == null || !isFinite(v)) return "—";
    return Number(v).toLocaleString("pt-BR",
      { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 });
  }
  function brl(v) {
    if (ctx.brl) { try { return ctx.brl(v); } catch (e) {} }
    return "R$ " + num(v, 2);
  }
  function quando(ts) {
    var d = new Date(ts);
    if (isNaN(d)) return "";
    return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit",
      year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function idade(ts) {
    var s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + " min atrás";
    if (s < 86400) return Math.round(s / 3600) + " h atrás";
    return Math.round(s / 86400) + " dia(s) atrás";
  }
  function tamanho(bytes) {
    if (!isFinite(bytes)) return "—";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return num(bytes / 1024, 0) + " KB";
    return num(bytes / 1048576, 1) + " MB";
  }

  /* ---------- IndexedDB mínimo (notas, voz, gastos) ---------- */
  var promessaDb = null;
  function db() {
    if (!promessaDb) {
      promessaDb = new Promise(function (resolve, reject) {
        if (!window.indexedDB) { reject(new Error("sem IndexedDB")); return; }
        var req = indexedDB.open("ares-lote6", 1);
        req.onupgradeneeded = function () {
          var d = req.result;
          ["notas", "voz", "gastos"].forEach(function (nome) {
            if (!d.objectStoreNames.contains(nome))
              d.createObjectStore(nome, { keyPath: "id", autoIncrement: true });
          });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error); };
      });
    }
    return promessaDb;
  }
  function loja(nome, modo, fn) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction(nome, modo);
        var req = fn(tx.objectStore(nome));
        tx.oncomplete = function () { resolve(req && req.result); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }
  function listar(nome) {
    return loja(nome, "readonly", function (s) { return s.getAll(); })
      .then(function (itens) {
        return (itens || []).sort(function (a, b) { return b.criadoEm - a.criadoEm; });
      });
  }
  function gravar(nome, item) {
    return loja(nome, "readwrite", function (s) { return s.put(item); });
  }
  function apagar(nome, id) {
    return loja(nome, "readwrite", function (s) { return s.delete(id); });
  }
  function baixarArquivo(nome, conteudo, tipo) {
    var url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    var a = el("a"); a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ================================================================
     1) Offline completo e honesto
     ================================================================ */
  var CACHE_OFFLINE = "ares-offline";
  var TETO_BYTES = 25 * 1024 * 1024;
  /* Módulos e dados que cabem no teto. Fora de propósito: three.min.js,
     maplibre-gl.js e estrelas.js (pesados; o 3D/mapa só funciona
     offline se já tiver sido aberto com rede, pois o sw.js guarda
     o que foi baixado). Isso é dito no card, sem letra miúda. */
  var PARA_BAIXAR = ["index.html", "dados.json", "manifest.webmanifest",
    "astronomy.browser.min.js", "qrcode.min.js", "catalogo-busca.js",
    "aba-agora.js", "aba-dinheiro.js", "aba-brasil.js", "aba-ceu.js",
    "aba-espaco.js", "aba-cultura.js", "aba-biblioteca.js",
    "aba-curiosidades.js", "aba-utilidades.js",
    "extra-lote2-agora.js", "extra-lote2-brasil.js", "extra-lote2-ceu.js",
    "extra-lote2-cultura.js", "extra-lote2-curiosidades.js",
    "extra-lote2-dinheiro.js", "extra-lote2-espaco.js",
    "extra-lote3-cultura.js", "extra-lote3-dinheiro.js",
    "extra-lote3-utilidades.js",
    "extra-lote4-agora.js", "extra-lote4-brasil.js", "extra-lote4-ceu.js",
    "extra-lote4-cultura.js", "extra-lote4-dinheiro.js",
    "extra-lote4-espaco.js",
    "extra-lote6-brasil.js", "extra-lote6-ceu.js",
    "extra-lote6-curiosidades.js", "extra-lote6-utilidades.js",
    "cripto-vivo.js", "epic.js", "icon-192.png", "icon-512.png"];

  function inventarioCache() {
    if (!window.caches) return Promise.resolve(null);
    return caches.keys().then(function (nomes) {
      return Promise.all(nomes.map(function (nome) {
        return caches.open(nome).then(function (cache) {
          return cache.keys().then(function (pedidos) {
            return Promise.all(pedidos.map(function (p) {
              return cache.match(p).then(function (resp) {
                if (!resp) return { url: p.url, bytes: 0 };
                return resp.clone().blob().then(function (b) {
                  return { url: p.url, bytes: b.size };
                }).catch(function () { return { url: p.url, bytes: 0 }; });
              });
            })).then(function (itens) {
              return { nome: nome, itens: itens,
                bytes: itens.reduce(function (s, i) { return s + i.bytes; }, 0) };
            });
          });
        });
      }));
    });
  }

  function montarOffline(g) {
    var r = card(g, "Ares sem internet (offline)", "Veja o que já está guardado",
      true, "offline sem internet cache baixar salvar dados",
      function () { atualizar(); });
    r.detail.textContent = "O que está guardado neste aparelho, a idade dos dados e o botão para baixar tudo de uma vez.";
    function atualizar() {
      r.completo.innerHTML = '<div class="detail">Conferindo o que está guardado…</div>';
      var promRobo = ctx.buscarRobo
        ? Promise.resolve().then(function () { return ctx.buscarRobo(); }).catch(function () { return null; })
        : Promise.resolve(null);
      Promise.all([inventarioCache(), promRobo]).then(function (res) {
        var cachesInfo = res[0], robo = res[1];
        var html = "";
        if (robo && robo.atualizado_em) {
          var ts = new Date(robo.atualizado_em).getTime();
          html += '<div class="detail"><strong>Dados do robô:</strong> de ' +
            esc(quando(ts)) + " (" + esc(idade(ts)) + "). Offline, é essa cópia que aparece.</div>";
        } else {
          html += '<div class="detail"><strong>Dados do robô:</strong> não consegui ler a data agora (sem rede e sem cópia guardada?).</div>';
        }
        if (!cachesInfo) {
          html += '<div class="detail">Este navegador não expõe o Cache Storage aqui — sem inventário para mostrar.</div>';
        } else if (!cachesInfo.length) {
          html += '<div class="detail">Nada guardado ainda. Use o botão abaixo com internet.</div>';
        } else {
          html += lista(cachesInfo.map(function (c) {
            return "<strong>" + esc(c.nome) + "</strong>: " + c.itens.length +
              " arquivo(s), " + tamanho(c.bytes);
          }));
          var total = cachesInfo.reduce(function (s, c) { return s + c.bytes; }, 0);
          html += '<div class="detail">Total guardado: <strong>' + tamanho(total) + "</strong>.</div>";
        }
        html += '<div class="detail">Honestidade: cards ao vivo (cotação, clima, ônibus…) ' +
          "continuam precisando de rede — offline eles mostram o último dado guardado ou avisam. " +
          "O 3D e o mapa (arquivos pesados) só abrem offline se já tiverem sido abertos com internet antes.</div>";
        r.completo.innerHTML = html;
        var progresso = el("div", "detail");
        var btnBaixar = botao("Baixar para usar offline", function () {
          baixarOffline(progresso, btnBaixar, atualizar);
        });
        var btnLimpar = botao("Limpar o que foi baixado", function () {
          if (!window.caches) return;
          if (!window.confirm("Apagar a cópia offline baixada por este card? Notas, voz e gastos não são apagados.")) return;
          caches.delete(CACHE_OFFLINE).then(atualizar);
        }, true);
        r.completo.appendChild(btnBaixar);
        r.completo.appendChild(btnLimpar);
        r.completo.appendChild(progresso);
        if (navigator.storage && navigator.storage.estimate) {
          navigator.storage.estimate().then(function (est) {
            if (est && isFinite(est.usage))
              progresso.textContent = "O Ares ocupa " + tamanho(est.usage) +
                " neste aparelho (cache + notas + voz + gastos).";
          }).catch(function () {});
        }
      });
    }
    function baixarOffline(progresso, btn, aoTerminar) {
      if (!window.caches) { progresso.textContent = "Cache Storage indisponível neste navegador."; return; }
      btn.disabled = true;
      var feitos = 0, bytes = 0, falhas = [];
      caches.open(CACHE_OFFLINE).then(function (cache) {
        var fila = PARA_BAIXAR.slice();
        function proximo() {
          if (!fila.length || bytes > TETO_BYTES) {
            btn.disabled = false;
            progresso.textContent = "Pronto: " + feitos + " arquivo(s), " + tamanho(bytes) +
              (bytes > TETO_BYTES ? " (parei no teto de " + tamanho(TETO_BYTES) + ")" : "") +
              (falhas.length ? ". Não baixaram: " + falhas.join(", ") + "." : ".");
            aoTerminar();
            return;
          }
          var arquivo = fila.shift();
          progresso.textContent = "Baixando " + (feitos + 1) + " de " +
            PARA_BAIXAR.length + ": " + arquivo + "…";
          fetch(arquivo, { cache: "no-store" }).then(function (resp) {
            if (!resp.ok) throw new Error("HTTP " + resp.status);
            return resp.clone().blob().then(function (b) {
              bytes += b.size;
              return cache.put(arquivo, resp);
            });
          }).then(function () { feitos++; proximo(); })
            .catch(function () { falhas.push(arquivo); proximo(); });
        }
        proximo();
      });
    }
    return r;
  }

  /* ================================================================
     2) Avisos por tópico (Web Push)
     ================================================================ */
  var TOPICOS = [
    ["dolar", "Dólar mexeu (variação forte no dia)"],
    ["chuva", "Chuva forte prevista perto de você"],
    ["iss", "Estação Espacial passando por perto"],
    ["feriado", "Véspera de feriado nacional"]];
  function topicosSalvos() {
    try { return JSON.parse(localStorage.getItem("ares-push-topicos") || "[]"); }
    catch (e) { return []; }
  }
  function montarPush(g) {
    var r = card(g, "Avisos por tópico (notificação)", "Preparado — aguardando ativação",
      true, "notificacao push aviso alerta dolar chuva iss feriado",
      function () { preparar(); });
    r.detail.textContent = "Dólar, chuva, Estação Espacial e feriado — só os tópicos que você ligar. A permissão só é pedida no clique.";
    function preparar() {
      var salvos = topicosSalvos();
      var html = '<div class="detail">Escolha os tópicos:</div>';
      r.completo.innerHTML = html;
      var caixas = {};
      TOPICOS.forEach(function (t) {
        var rotulo = el("label", "detail");
        rotulo.style.display = "block";
        var caixa = el("input"); caixa.type = "checkbox";
        caixa.checked = salvos.indexOf(t[0]) >= 0;
        caixas[t[0]] = caixa;
        rotulo.appendChild(caixa);
        rotulo.appendChild(document.createTextNode(" " + t[1]));
        r.completo.appendChild(rotulo);
      });
      var estado = el("div", "detail", "Conferindo se o servidor de avisos já está no ar…");
      var btnAssinar = botao("Ativar avisos neste aparelho", function () {
        assinar(caixas, estado);
      });
      var btnDesligar = botao("Desligar avisos", function () { desassinar(estado); }, true);
      r.completo.appendChild(btnAssinar);
      r.completo.appendChild(btnDesligar);
      r.completo.appendChild(estado);
      r.completo.appendChild(el("div", "detail",
        "Chuva e Estação Espacial usam sua localização arredondada (2 casas, ~1 km), " +
        "enviada ao servidor de avisos só se você ativar. Sem ativar, nada sai do aparelho."));
      /* Sonda honesta: sem worker implantado/chaves, diz que falta ativar. */
      Promise.resolve().then(function () {
        return fetch(PUSH_URL + "/chave-publica");
      }).then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.json();
      }).then(function (d) {
        if (d && d.chavePublica) {
          r.big.textContent = "Servidor de avisos no ar";
          estado.textContent = "Servidor no ar. Escolha os tópicos e toque em Ativar.";
        } else throw new Error("sem chave");
      }).catch(function () {
        r.big.textContent = "Preparado — aguardando ativação";
        estado.textContent = "O servidor de avisos (worker ares-push) ainda não foi " +
          "implantado com as chaves VAPID, então nenhum aviso sai daqui por enquanto. " +
          "O passo exato está no relatório do lote 6 para o Cifra.";
      });
    }
    function escolhidos(caixas) {
      return TOPICOS.map(function (t) { return t[0]; })
        .filter(function (id) { return caixas[id].checked; });
    }
    function chaveParaBytes(base64url) {
      var pad = "=".repeat((4 - base64url.length % 4) % 4);
      var b64 = (base64url + pad).replace(/-/g, "+").replace(/_/g, "/");
      var bruto = atob(b64);
      var bytes = new Uint8Array(bruto.length);
      for (var i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i);
      return bytes;
    }
    function assinar(caixas, estado) {
      var topicos = escolhidos(caixas);
      if (!topicos.length) { estado.textContent = "Ligue pelo menos um tópico."; return; }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) ||
          !("Notification" in window)) {
        estado.textContent = "Este navegador não suporta Web Push aqui (no iPhone, precisa do app instalado).";
        return;
      }
      estado.textContent = "Pedindo permissão…";
      /* Permissão só aqui, no clique. */
      Notification.requestPermission().then(function (permissao) {
        if (permissao !== "granted") {
          estado.textContent = "Permissão negada — nenhum aviso será enviado. Dá para mudar nas configurações do navegador.";
          return null;
        }
        return fetch(PUSH_URL + "/chave-publica").then(function (resp) {
          if (!resp.ok) throw new Error("servidor de avisos fora do ar");
          return resp.json();
        });
      }).then(function (d) {
        if (!d) return null;
        if (!d.chavePublica) throw new Error("servidor sem chave pública");
        return navigator.serviceWorker.ready.then(function (reg) {
          return reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: chaveParaBytes(d.chavePublica)
          });
        });
      }).then(function (assinatura) {
        if (!assinatura) return;
        var pos = null;
        try { pos = ctx.getPosicao && ctx.getPosicao(); } catch (e) {}
        var corpo = { assinatura: assinatura.toJSON(), topicos: topicos };
        if (pos && isFinite(pos.latitude) && isFinite(pos.longitude) &&
            (topicos.indexOf("chuva") >= 0 || topicos.indexOf("iss") >= 0)) {
          corpo.local = { lat: Math.round(pos.latitude * 100) / 100,
            lon: Math.round(pos.longitude * 100) / 100 };
        }
        return fetch(PUSH_URL + "/assinar", { method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(corpo) }).then(function (resp) {
          if (!resp.ok) throw new Error("servidor recusou a assinatura");
          try { localStorage.setItem("ares-push-topicos", JSON.stringify(topicos)); } catch (e) {}
          r.big.textContent = "Avisos ativados";
          estado.textContent = "Pronto: avisos de " + topicos.join(", ") +
            " neste aparelho. Para mudar os tópicos, ajuste e toque em Ativar de novo.";
        });
      }).catch(function (e) {
        estado.textContent = "Não deu para ativar: " + (e && e.message ? e.message : "erro") +
          ". Se o servidor ainda não foi implantado, é isso — aguardando ativação.";
      });
    }
    function desassinar(estado) {
      if (!("serviceWorker" in navigator)) return;
      navigator.serviceWorker.ready.then(function (reg) {
        return reg.pushManager.getSubscription();
      }).then(function (assinatura) {
        if (!assinatura) { estado.textContent = "Nenhuma assinatura ativa neste aparelho."; return; }
        var endpoint = assinatura.endpoint;
        return assinatura.unsubscribe().then(function () {
          return fetch(PUSH_URL + "/desassinar", { method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ endpoint: endpoint }) }).catch(function () {});
        }).then(function () {
          r.big.textContent = "Avisos desligados";
          estado.textContent = "Assinatura removida deste aparelho e do servidor (se ele estiver no ar).";
        });
      }).catch(function () { estado.textContent = "Não consegui desligar agora."; });
    }
    return r;
  }

  /* ================================================================
     3) Notas locais (IndexedDB, sem checklist)
     ================================================================ */
  function montarNotas(g) {
    var r = card(g, "Notas locais", "Só neste aparelho",
      true, "nota notas anotacao bloco texto",
      function () { preparar(); });
    r.detail.textContent = "Anotações guardadas no próprio aparelho — nada vai para servidor nenhum.";
    function preparar() {
      r.completo.innerHTML =
        '<div class="linha-busca"><input type="text" placeholder="Buscar nas notas" aria-label="Buscar nas notas"></div>' +
        '<div data-lista></div>';
      var busca = r.completo.querySelector("input");
      var caixaLista = r.completo.querySelector("[data-lista]");
      var titulo = el("input"); titulo.type = "text";
      titulo.placeholder = "Título da nota"; titulo.setAttribute("aria-label", "Título da nota");
      titulo.style.width = "100%";
      var texto = el("textarea"); texto.rows = 5;
      texto.placeholder = "Escreva a nota…"; texto.setAttribute("aria-label", "Texto da nota");
      texto.style.width = "100%";
      var editando = null;
      var btnSalvar = botao("Salvar nota", function () {
        if (!titulo.value.trim() && !texto.value.trim()) return;
        var item = editando || { criadoEm: Date.now() };
        item.titulo = titulo.value.trim() || "Sem título";
        item.texto = texto.value;
        item.atualizadoEm = Date.now();
        gravar("notas", item).then(function () {
          editando = null; titulo.value = ""; texto.value = "";
          btnSalvar.textContent = "Salvar nota"; mostrar();
        });
      });
      var btnExportar = botao("Exportar todas (.txt)", function () {
        listar("notas").then(function (notas) {
          var txt = notas.map(function (n) {
            return n.titulo + "\n" + quando(n.criadoEm) + "\n\n" + n.texto;
          }).join("\n\n———\n\n");
          baixarArquivo("notas-ares.txt", txt || "Nenhuma nota.", "text/plain;charset=utf-8");
        });
      }, true);
      r.completo.appendChild(titulo);
      r.completo.appendChild(texto);
      r.completo.appendChild(btnSalvar);
      r.completo.appendChild(btnExportar);
      busca.addEventListener("input", mostrar);
      function mostrar() {
        listar("notas").then(function (notas) {
          r.big.textContent = notas.length + (notas.length === 1 ? " nota guardada" : " notas guardadas");
          var termo = busca.value.trim().toLowerCase();
          var visiveis = notas.filter(function (n) {
            return !termo || (n.titulo + " " + n.texto).toLowerCase().indexOf(termo) >= 0;
          });
          caixaLista.innerHTML = "";
          if (!visiveis.length) {
            caixaLista.appendChild(el("div", "detail",
              notas.length ? "Nenhuma nota com esse termo." : "Nenhuma nota ainda — escreva a primeira abaixo."));
            return;
          }
          visiveis.forEach(function (n) {
            var bloco = el("div");
            bloco.innerHTML = "<strong>" + esc(n.titulo) + "</strong>" +
              '<div class="detail">' + esc(quando(n.criadoEm)) + "</div>" +
              '<div class="detail" style="white-space:pre-wrap">' + esc(n.texto) + "</div>";
            bloco.appendChild(botao("Editar", function () {
              editando = n; titulo.value = n.titulo; texto.value = n.texto;
              btnSalvar.textContent = "Salvar alteração"; titulo.focus();
            }, true));
            bloco.appendChild(botao("Apagar", function () {
              if (window.confirm("Apagar a nota “" + n.titulo + "”?"))
                apagar("notas", n.id).then(mostrar);
            }, true));
            caixaLista.appendChild(bloco);
          });
        }).catch(function () {
          caixaLista.innerHTML = '<div class="detail">IndexedDB indisponível neste navegador.</div>';
        });
      }
      mostrar();
    }
    return r;
  }

  /* ================================================================
     4) Notas de voz locais (MediaRecorder + IndexedDB)
     ================================================================ */
  function montarVoz(g) {
    var gravador = null, fluxo = null, pedacos = [], inicio = 0, relogio = null;
    var tocando = null;
    var r = card(g, "Notas de voz", "Grava e guarda no aparelho",
      true, "voz audio gravacao microfone recado",
      function () { preparar(); },
      function () { pararGravacao(true); if (tocando) { tocando.pause(); tocando = null; } });
    r.detail.textContent = "O microfone só liga no clique em Gravar, e o áudio fica só neste aparelho.";
    function preparar() {
      r.completo.innerHTML = '<div data-lista></div>';
      var caixaLista = r.completo.querySelector("[data-lista]");
      var estado = el("div", "detail");
      var btnGravar = botao("● Gravar", function () {
        if (gravador) pararGravacao(false);
        else comecar();
      });
      r.completo.insertBefore(btnGravar, caixaLista);
      r.completo.insertBefore(estado, caixaLista);
      function comecar() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia ||
            !window.MediaRecorder) {
          estado.textContent = "Este navegador não grava áudio aqui.";
          return;
        }
        /* Microfone só neste clique. */
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          fluxo = stream; pedacos = [];
          gravador = new MediaRecorder(stream);
          gravador.ondataavailable = function (e) { if (e.data.size) pedacos.push(e.data); };
          gravador.onstop = function () {
            var duracao = Math.round((Date.now() - inicio) / 1000);
            var blob = new Blob(pedacos, { type: gravador.mimeType || "audio/webm" });
            gravador = null;
            if (fluxo) { fluxo.getTracks().forEach(function (t) { t.stop(); }); fluxo = null; }
            btnGravar.textContent = "● Gravar";
            estado.textContent = "";
            if (blob.size > 0 && duracao >= 1) {
              gravar("voz", { criadoEm: Date.now(), duracao: duracao,
                tipo: blob.type, audio: blob }).then(mostrar);
            }
          };
          inicio = Date.now();
          gravador.start();
          btnGravar.textContent = "■ Parar e guardar";
          relogio = setInterval(function () {
            var s = Math.round((Date.now() - inicio) / 1000);
            estado.textContent = "Gravando… " + Math.floor(s / 60) + ":" +
              ("0" + s % 60).slice(-2) + " (máx. 5 min)";
            if (s >= 300) pararGravacao(false);
          }, 500);
        }).catch(function () {
          estado.textContent = "Microfone negado ou indisponível — nada foi gravado.";
        });
      }
      function mostrar() {
        listar("voz").then(function (notas) {
          r.big.textContent = notas.length + (notas.length === 1 ? " nota de voz" : " notas de voz");
          caixaLista.innerHTML = notas.length ? "" :
            '<div class="detail">Nenhuma gravação ainda.</div>';
          notas.forEach(function (n) {
            var bloco = el("div");
            bloco.innerHTML = '<div class="detail">' + esc(quando(n.criadoEm)) +
              " · " + n.duracao + "s · " + tamanho(n.audio ? n.audio.size : 0) + "</div>";
            var audio = el("audio");
            audio.controls = true; audio.preload = "none";
            audio.src = URL.createObjectURL(n.audio);
            audio.addEventListener("play", function () { tocando = audio; });
            bloco.appendChild(audio);
            bloco.appendChild(botao("Apagar", function () {
              if (window.confirm("Apagar esta nota de voz?")) {
                URL.revokeObjectURL(audio.src);
                apagar("voz", n.id).then(mostrar);
              }
            }, true));
            caixaLista.appendChild(bloco);
          });
        }).catch(function () {
          caixaLista.innerHTML = '<div class="detail">IndexedDB indisponível neste navegador.</div>';
        });
      }
      r._mostrarVoz = mostrar;
      mostrar();
    }
    function pararGravacao(silencioso) {
      if (relogio) { clearInterval(relogio); relogio = null; }
      if (gravador && gravador.state !== "inactive") {
        if (silencioso) pedacos = []; /* recolher descarta a gravação em curso */
        try { gravador.stop(); } catch (e) {}
      }
    }
    return r;
  }

  /* ================================================================
     5) Registro de gastos local + CSV (sem metas)
     ================================================================ */
  function montarGastos(g) {
    var r = card(g, "Registro de gastos", "Anote e exporte em CSV",
      true, "gasto gastos despesa dinheiro csv planilha",
      function () { preparar(); });
    r.detail.textContent = "Registro simples, só neste aparelho, com exportação para planilha. Sem metas, sem cobrança.";
    function preparar() {
      r.completo.innerHTML = '<div data-resumo></div><div data-lista></div>';
      var resumo = r.completo.querySelector("[data-resumo]");
      var caixaLista = r.completo.querySelector("[data-lista]");
      var desc = el("input"); desc.type = "text"; desc.placeholder = "Descrição — ex.: mercado";
      desc.setAttribute("aria-label", "Descrição do gasto");
      var valor = el("input"); valor.type = "number"; valor.step = "0.01"; valor.min = "0";
      valor.placeholder = "Valor (R$)"; valor.setAttribute("aria-label", "Valor em reais");
      var categoria = el("select"); categoria.setAttribute("aria-label", "Categoria");
      ["Mercado", "Transporte", "Moradia", "Saúde", "Lazer", "Trabalho", "Outros"]
        .forEach(function (c) {
          var o = el("option", null, esc(c)); o.value = c; categoria.appendChild(o);
        });
      var data = el("input"); data.type = "date";
      data.value = new Date().toISOString().slice(0, 10);
      data.setAttribute("aria-label", "Data do gasto");
      var linha = el("div", "linha-busca");
      linha.appendChild(desc); linha.appendChild(valor);
      r.completo.insertBefore(linha, resumo);
      var linha2 = el("div", "linha-busca");
      linha2.appendChild(categoria); linha2.appendChild(data);
      r.completo.insertBefore(linha2, resumo);
      var btnAdd = botao("Adicionar gasto", function () {
        var v = parseFloat(String(valor.value).replace(",", "."));
        if (!desc.value.trim() || !isFinite(v) || v <= 0) return;
        gravar("gastos", { criadoEm: Date.now(), descricao: desc.value.trim(),
          valor: Math.round(v * 100) / 100, categoria: categoria.value,
          data: data.value || new Date().toISOString().slice(0, 10) })
          .then(function () { desc.value = ""; valor.value = ""; mostrar(); });
      });
      var btnCsv = botao("Exportar CSV", function () {
        listar("gastos").then(function (gastos) {
          function celula(s) {
            s = String(s == null ? "" : s);
            return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          }
          var linhas = ["data;descricao;categoria;valor"].concat(
            gastos.slice().sort(function (a, b) { return a.data < b.data ? -1 : 1; })
              .map(function (x) {
                return [x.data, celula(x.descricao), celula(x.categoria),
                  String(x.valor.toFixed(2)).replace(".", ",")].join(";");
              }));
          baixarArquivo("gastos-ares.csv", "﻿" + linhas.join("\r\n"),
            "text/csv;charset=utf-8");
        });
      }, true);
      r.completo.insertBefore(btnAdd, resumo);
      r.completo.insertBefore(btnCsv, resumo);
      function mostrar() {
        listar("gastos").then(function (gastos) {
          var mes = new Date().toISOString().slice(0, 7);
          var doMes = gastos.filter(function (x) { return x.data.slice(0, 7) === mes; });
          var totalMes = doMes.reduce(function (s, x) { return s + x.valor; }, 0);
          r.big.textContent = brl(totalMes) + " neste mês";
          var porCategoria = {};
          doMes.forEach(function (x) {
            porCategoria[x.categoria] = (porCategoria[x.categoria] || 0) + x.valor;
          });
          resumo.innerHTML = doMes.length
            ? lista(Object.keys(porCategoria).sort(function (a, b) {
                return porCategoria[b] - porCategoria[a];
              }).map(function (c) {
                return esc(c) + ": <strong>" + esc(brl(porCategoria[c])) + "</strong>";
              }))
            : '<div class="detail">Nenhum gasto neste mês ainda.</div>';
          caixaLista.innerHTML = "";
          gastos.slice(0, 30).forEach(function (x) {
            var bloco = el("div", "detail");
            bloco.innerHTML = esc(x.data.split("-").reverse().join("/")) + " · " +
              esc(x.descricao) + " (" + esc(x.categoria) + ") — <strong>" +
              esc(brl(x.valor)) + "</strong> ";
            bloco.appendChild(botao("Apagar", function () {
              apagar("gastos", x.id).then(mostrar);
            }, true));
            caixaLista.appendChild(bloco);
          });
          if (gastos.length > 30)
            caixaLista.appendChild(el("div", "detail",
              "Mostrando os 30 mais recentes de " + gastos.length + " — o CSV traz todos."));
        }).catch(function () {
          resumo.innerHTML = '<div class="detail">IndexedDB indisponível neste navegador.</div>';
        });
      }
      mostrar();
    }
    return r;
  }

  /* ================================================================
     6) Modo leitura + ouvir texto (pt-BR)
     ================================================================ */
  function montarLeitura(g) {
    var tamanhoFonte = 18;
    var r = card(g, "Leitura e ouvir texto", "Cole um texto ou ouça um card",
      true, "leitura ler ouvir voz texto acessibilidade",
      function () { preparar(); },
      function () { if (window.speechSynthesis) speechSynthesis.cancel(); });
    r.detail.textContent = "Texto grande para ler sem esforço, ou a voz do aparelho lendo em português.";
    function preparar() {
      r.completo.innerHTML = "";
      var area = el("textarea"); area.rows = 6;
      area.placeholder = "Cole ou escreva o texto aqui…";
      area.setAttribute("aria-label", "Texto para ler ou ouvir");
      area.style.width = "100%";
      var leitura = el("div");
      leitura.style.cssText = "font-size:" + tamanhoFonte + "px;line-height:1.65;" +
        "white-space:pre-wrap;margin-top:10px";
      var estado = el("div", "detail");
      function sincronizar() { leitura.textContent = area.value; }
      area.addEventListener("input", sincronizar);
      var btnMenor = botao("A−", function () {
        tamanhoFonte = Math.max(14, tamanhoFonte - 2);
        leitura.style.fontSize = tamanhoFonte + "px";
      }, true);
      var btnMaior = botao("A+", function () {
        tamanhoFonte = Math.min(34, tamanhoFonte + 2);
        leitura.style.fontSize = tamanhoFonte + "px";
      }, true);
      var velocidade = el("select");
      velocidade.setAttribute("aria-label", "Velocidade da voz");
      [["0.8", "Devagar"], ["1", "Normal"], ["1.3", "Rápida"]].forEach(function (v) {
        var o = el("option", null, esc(v[1])); o.value = v[0];
        if (v[0] === "1") o.selected = true;
        velocidade.appendChild(o);
      });
      function vozPtBr() {
        if (!window.speechSynthesis) return null;
        var vozes = speechSynthesis.getVoices();
        return vozes.filter(function (v) { return /^pt[-_]BR/i.test(v.lang); })[0] ||
          vozes.filter(function (v) { return /^pt/i.test(v.lang); })[0] || null;
      }
      function falar(texto) {
        if (!window.speechSynthesis) {
          estado.textContent = "Este navegador não tem leitura em voz aqui.";
          return;
        }
        texto = String(texto || "").trim();
        if (!texto) { estado.textContent = "Nada para ler ainda."; return; }
        speechSynthesis.cancel();
        /* Pedaços de ~200 caracteres: alguns aparelhos cortam textos longos. */
        var pedacos = texto.match(/[^.!?\n]+[.!?\n]*/g) || [texto];
        var fila = [];
        pedacos.forEach(function (p) {
          while (p.length > 220) { fila.push(p.slice(0, 220)); p = p.slice(220); }
          if (p.trim()) fila.push(p);
        });
        var voz = vozPtBr();
        fila.forEach(function (p, i) {
          var fala = new SpeechSynthesisUtterance(p);
          fala.lang = "pt-BR";
          fala.rate = parseFloat(velocidade.value) || 1;
          if (voz) fala.voice = voz;
          if (i === fila.length - 1)
            fala.onend = function () { estado.textContent = "Leitura terminada."; };
          speechSynthesis.speak(fala);
        });
        estado.textContent = "Lendo em voz alta" +
          (voz ? " (" + voz.name + ")" : " (voz padrão do aparelho)") + "…";
      }
      var btnOuvir = botao("▶ Ouvir o texto", function () { falar(area.value); });
      var btnPausar = botao("Pausar/continuar", function () {
        if (!window.speechSynthesis) return;
        if (speechSynthesis.paused) speechSynthesis.resume();
        else speechSynthesis.pause();
      }, true);
      var btnParar = botao("Parar", function () {
        if (window.speechSynthesis) speechSynthesis.cancel();
        estado.textContent = "";
      }, true);
      /* Ouvir um card já aberto na página. */
      var seletorCard = el("select");
      seletorCard.setAttribute("aria-label", "Escolher um card para ouvir");
      var btnOuvirCard = botao("Ouvir este card", function () {
        var alvo = document.querySelectorAll(".categoria .card")[+seletorCard.value];
        if (!alvo) return;
        var clone = alvo.cloneNode(true);
        clone.querySelectorAll("button, input, select, textarea").forEach(function (n) { n.remove(); });
        falar(clone.textContent.replace(/\s+/g, " "));
      }, true);
      function preencherCards() {
        var cards = document.querySelectorAll(".categoria .card");
        seletorCard.innerHTML = "";
        cards.forEach(function (c, i) {
          var rotulo = c.querySelector(".label");
          var o = el("option", null, esc(rotulo ? rotulo.textContent.trim() : "Card " + (i + 1)));
          o.value = i;
          seletorCard.appendChild(o);
        });
      }
      preencherCards();
      r.completo.appendChild(area);
      [btnMenor, btnMaior, btnOuvir, btnPausar, btnParar].forEach(function (b) {
        r.completo.appendChild(b);
      });
      r.completo.appendChild(velocidade);
      var linhaCard = el("div", "linha-busca");
      linhaCard.appendChild(seletorCard);
      linhaCard.appendChild(btnOuvirCard);
      r.completo.appendChild(linhaCard);
      r.completo.appendChild(estado);
      r.completo.appendChild(leitura);
      r.completo.appendChild(el("div", "detail",
        "A lista de cards é a dos já carregados na página; abra a aba do card antes, se ele não aparecer."));
    }
    return r;
  }

  function iniciar(contexto) {
    if (iniciado || !contexto || !contexto.secao) return;
    iniciado = true;
    ctx = contexto;
    esc = ctx.esc || esc;
    urlSegura = ctx.urlSegura || urlSegura;
    var g = sub("Seu aparelho, suas coisas");
    montarOffline(g);
    montarPush(g);
    montarNotas(g);
    montarVoz(g);
    montarGastos(g);
    montarLeitura(g);
    if (window.AresCatalogo && AresCatalogo.registrar) {
      try { AresCatalogo.registrar(catalogo); } catch (e) {}
    } else if (ctx.catalogo && ctx.catalogo.registrar) {
      try { ctx.catalogo.registrar(catalogo); } catch (e) {}
    }
  }
  window.AresExtraLote6Utilidades = { iniciar: iniciar };
})();
