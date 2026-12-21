#!/usr/bin/env python3
"""Busca dados públicos e grava dados.json para o painel Ares.

Roda sozinho todo dia pelo GitHub Actions
(.github/workflows/atualizar.yml). Sem chave de API, sem custo.

Cada fonte tem try/except próprio: se uma cair, as outras continuam
e o card correspondente no site mostra uma mensagem graciosa.
"""
import csv
import io
import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

CABECALHO = {"User-Agent": "AresPanel/1.0 (github.com/CrowAres/ares)"}


TETO_RESPOSTA = 2_000_000  # 2 MB: nenhuma fonte legítima passa disso


def buscar(url: str, timeout: int = 30) -> bytes:
    pedido = urllib.request.Request(url, headers=CABECALHO)
    with urllib.request.urlopen(pedido, timeout=timeout) as resposta:
        dados = resposta.read(TETO_RESPOSTA + 1)
    if len(dados) > TETO_RESPOSTA:
        raise ValueError(f"resposta grande demais de {url}")
    return dados


# ------------------------------------------------- validação do que entra
# O que o robô grava vai para a página de todo mundo: validar tipo,
# tamanho e domínio aqui é a primeira camada contra dado envenenado.
def texto(valor, maximo: int = 200):
    if not isinstance(valor, str):
        return None
    valor = valor.strip()
    return valor[:maximo] if valor else None


def numero(valor, minimo=None, maximo=None):
    try:
        n = float(valor)
    except (TypeError, ValueError):
        return None
    if minimo is not None and n < minimo:
        return None
    if maximo is not None and n > maximo:
        return None
    return n


def inteiro(valor, minimo=None, maximo=None):
    n = numero(valor, minimo, maximo)
    return int(n) if n is not None else None


def link_https(valor, dominios: tuple):
    """Só aceita https de domínio esperado (ou subdomínio dele)."""
    if not isinstance(valor, str) or len(valor) > 500:
        return None
    try:
        partes = urllib.parse.urlparse(valor.strip())
    except ValueError:
        return None
    if partes.scheme != "https" or not partes.hostname:
        return None
    host = partes.hostname.lower()
    if any(host == d or host.endswith("." + d) for d in dominios):
        return valor.strip()
    return None


def buscar_json(url: str, timeout: int = 30):
    return json.loads(buscar(url, timeout).decode("utf-8", "replace"))


def tentar(nome, funcao, padrao=None):
    """Executa uma fonte isolada; falha vira aviso, nunca derruba o robô."""
    try:
        return funcao()
    except Exception as erro:
        print(f"aviso: {nome} falhou ({erro})")
        return padrao


# ---------------------------------------------------------------- cotações
def cotacoes():
    dados = buscar_json(
        "https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP")
    taxas = dados["rates"]
    brl = numero(taxas.get("BRL"), 0.01, 1000)
    eur = numero(taxas.get("EUR"), 0.01, 1000)
    gbp = numero(taxas.get("GBP"), 0.01, 1000)
    if not (brl and eur and gbp):
        raise ValueError("cotações fora do formato esperado")
    return {
        "usd": round(brl, 4),
        "eur": round(brl / eur, 4),
        "gbp": round(brl / gbp, 4),
    }


# ---------------------------------------------------------------- notícias
def noticias(limite: int = 6) -> list:
    raiz = ET.fromstring(buscar("https://feeds.bbci.co.uk/portuguese/rss.xml"))
    lista = []
    for item in raiz.iter("item"):
        titulo = texto(item.findtext("title"), 300)
        link = link_https(item.findtext("link"), ("bbc.com", "bbci.co.uk"))
        if titulo and link:
            lista.append({"titulo": titulo, "link": link, "fonte": "BBC Brasil"})
        if len(lista) >= limite:
            break
    return lista


# ---------------------------------------------------------------- asteroides
def asteroides() -> list:
    """Próximas aproximações da Terra (NASA/JPL CAD, sem chave)."""
    hoje = datetime.now(timezone.utc).date()
    fim = hoje + timedelta(days=60)
    url = ("https://ssd-api.jpl.nasa.gov/cad.api?dist-max=0.05"
           f"&date-min={hoje.isoformat()}&date-max={fim.isoformat()}"
           "&sort=date&limit=8")
    dados = buscar_json(url)
    campos = dados.get("fields", [])
    idx = {nome: i for i, nome in enumerate(campos)}
    lista = []
    for linha in dados.get("data", [])[:8]:
        dist_au = numero(linha[idx["dist"]], 0, 1)
        vel = numero(linha[idx["v_rel"]], 0, 200)
        nome = texto(linha[idx["des"]], 60)
        quando = texto(linha[idx["cd"]], 30)
        if None in (dist_au, vel, nome, quando):
            continue
        if not re.fullmatch(r"\d{4}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}", quando):
            continue
        lista.append({
            "nome": nome,
            "quando": quando,  # ex.: 2026-Dec-21 09:21 (UTC)
            "distancias_lua": round(dist_au / 0.00257, 1),
            "velocidade_km_s": round(vel, 1),
        })
    return lista


# ---------------------------------------------------------------- pessoas no espaço
def pessoas_no_espaco() -> dict:
    # A fonte nem sempre responde em HTTPS; tenta o seguro primeiro e
    # só cai para HTTP validando o formato com rigor (só nomes curtos).
    try:
        dados = buscar_json("https://api.open-notify.org/astros.json", timeout=10)
    except Exception:
        dados = buscar_json("http://api.open-notify.org/astros.json", timeout=15)
    pessoas = []
    for p in (dados.get("people") or [])[:50]:
        if not isinstance(p, dict):
            continue
        nome, nave = texto(p.get("name"), 80), texto(p.get("craft"), 40)
        if nome and nave:
            pessoas.append({"nome": nome, "nave": nave})
    if not pessoas:
        raise ValueError("lista de pessoas vazia ou fora do formato")
    return {"total": len(pessoas), "pessoas": pessoas}


# ---------------------------------------------------------------- mega-sena
def megasena() -> dict:
    d = buscar_json("https://loteriascaixa-api.herokuapp.com/api/megasena/latest")
    dezenas = [inteiro(n, 1, 60) for n in (d.get("dezenas") or [])]
    if len(dezenas) != 6 or None in dezenas:
        raise ValueError("dezenas fora do formato esperado")
    return {
        "concurso": inteiro(d.get("concurso"), 1, 100000),
        "data": texto(d.get("data"), 20),
        "dezenas": dezenas,
        "acumulou": bool(d.get("acumulou")),
        "proximo_concurso": inteiro(d.get("proximoConcurso"), 1, 100000),
        "data_proximo": texto(d.get("dataProximoConcurso"), 20),
        "premio_estimado": numero(d.get("valorEstimadoProximoConcurso"), 0, 10**12),
    }


# ---------------------------------------------------------------- CO2 (NOAA)
def co2() -> dict:
    texto = buscar(
        "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_mm_mlo.csv"
    ).decode("utf-8", "replace")
    linhas = [l for l in texto.splitlines() if l and not l.startswith("#")]
    registros = []
    for linha in csv.reader(io.StringIO("\n".join(linhas))):
        # ano, mês, decimal, média ppm, média dessazonalizada, dias, desvio, incerteza
        try:
            ano, mes, ppm = int(linha[0]), int(linha[1]), float(linha[3])
        except (ValueError, IndexError):
            continue
        if 300 < ppm < 600:
            registros.append((ano, mes, ppm))
    if not registros:
        raise ValueError("CSV da NOAA sem registros válidos")
    ano, mes, ppm = registros[-1]
    dez_anos = [r for r in registros if r[0] == ano - 10 and r[1] == mes]
    return {
        "ppm": round(ppm, 2),
        "ano": ano,
        "mes": mes,
        "ppm_10_anos_atras": round(dez_anos[0][2], 2) if dez_anos else None,
    }


# ---------------------------------------------------------------- músicas (Deezer)
def musicas() -> list:
    d = buscar_json("https://api.deezer.com/chart/0/tracks?limit=8")
    lista = []
    for t in (d.get("data") or [])[:8]:
        titulo = texto(t.get("title"), 150)
        if not titulo:
            continue
        lista.append({
            "titulo": titulo,
            "artista": texto((t.get("artist") or {}).get("name"), 100),
            "capa": link_https((t.get("album") or {}).get("cover_small"),
                                ("dzcdn.net", "deezer.com")),
            "previa": link_https(t.get("preview"), ("dzcdn.net", "deezer.com")),
            "link": link_https(t.get("link"), ("deezer.com",)),
        })
    return lista


# ---------------------------------------------------------------- animes (Jikan)
def animes() -> list:
    d = buscar_json("https://api.jikan.moe/v4/seasons/now?limit=8&sfw=true",
                    timeout=45)
    lista = []
    for a in (d.get("data") or [])[:8]:
        titulo = texto(a.get("title"), 150)
        if not titulo:
            continue
        imagens = (a.get("images") or {}).get("jpg") or {}
        lista.append({
            "titulo": titulo,
            "nota": numero(a.get("score"), 0, 10),
            "capa": link_https(imagens.get("image_url"), ("myanimelist.net",)),
            "link": link_https(a.get("url"), ("myanimelist.net",)),
            "episodios": inteiro(a.get("episodes"), 0, 10000),
        })
    return lista


# ---------------------------------------------------------------- Fórmula 1
def formula1() -> dict:
    resultado = {"proxima": None, "lideres": []}
    d = buscar_json("https://api.jolpi.ca/ergast/f1/current/next.json")
    corridas = d["MRData"]["RaceTable"]["Races"]
    if corridas:
        r = corridas[0]
        data = texto(r.get("date"), 10)
        if data and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data):
            data = None
        hora = texto(r.get("time"), 12)
        if hora and not re.fullmatch(r"\d{2}:\d{2}:\d{2}Z", hora):
            hora = None
        resultado["proxima"] = {
            "nome": texto(r.get("raceName"), 100),
            "circuito": texto((r.get("Circuit") or {}).get("circuitName"), 100),
            "cidade": texto(((r.get("Circuit") or {}).get("Location") or {}).get("locality"), 60),
            "data": data,
            "hora_utc": hora,
        }
    d = buscar_json("https://api.jolpi.ca/ergast/f1/current/driverstandings.json")
    listas = d["MRData"]["StandingsTable"]["StandingsLists"]
    if listas:
        for p in listas[0].get("DriverStandings", [])[:5]:
            piloto = p.get("Driver") or {}
            nome = texto(
                f"{piloto.get('givenName', '')} {piloto.get('familyName', '')}", 80)
            posicao = inteiro(p.get("position"), 1, 30)
            if not nome or posicao is None:
                continue
            resultado["lideres"].append({
                "posicao": posicao,
                "piloto": nome,
                "pontos": inteiro(p.get("points"), 0, 10000),
                "vitorias": inteiro(p.get("wins"), 0, 100),
            })
    return resultado



# ------------------------------------------------- expansão "50 ideias"
# Fontes novas, mesmo padrão: try/except próprio via tentar() no main,
# validação de tudo que entra, sem chave paga/secreta.

TETO_FLUXO = 30_000_000  # CSVs grandes (ANP/INPE) lidos em fluxo, sem guardar


def linhas_fluxo(url: str, teto: int = TETO_FLUXO, timeout: int = 60):
    """Gera linhas de um CSV grande sem carregá-lo inteiro na memória.

    Só para ANP/INPE, cujos arquivos legítimos passam do teto de 2 MB
    de buscar(): aqui o teto é maior, mas continua existindo e nada é
    acumulado além dos agregados que cada fonte calcula.
    """
    pedido = urllib.request.Request(url, headers=CABECALHO)
    total = 0
    resto = b""
    with urllib.request.urlopen(pedido, timeout=timeout) as resposta:
        while True:
            pedaco = resposta.read(65536)
            if not pedaco:
                break
            total += len(pedaco)
            if total > teto:
                raise ValueError(f"resposta grande demais de {url}")
            resto += pedaco
            while b"\n" in resto:
                linha, resto = resto.split(b"\n", 1)
                yield linha.decode("utf-8-sig", "replace").rstrip("\r")
    if resto:
        yield resto.decode("utf-8-sig", "replace").rstrip("\r")


# ---------------------------------------------------------------- palavra do dia
def _definicao_limpa(xml: str):
    """Primeira definição do XML do Dicionário Aberto, sem marcações."""
    achado = re.search(r"<def>(.*?)</def>", xml or "", re.S)
    if not achado:
        return None
    bruto = re.sub(r"<[^>]+>", " ", achado.group(1))
    linhas = [l.strip(" _") for l in bruto.splitlines() if l.strip(" _")]
    if not linhas:
        return None
    definicao = re.sub(r"\s+", " ", linhas[0].replace("_", "")).strip()
    # descarta remissões secas ("Cf. ...", "V. ...") e definições vazias
    if len(definicao) < 15 or definicao.startswith(("Cf.", "V.", "Vid.")):
        return None
    return texto(definicao, 280)


def palavra_dia() -> dict:
    """Palavra aleatória do dia (Dicionário Aberto, sem chave)."""
    for _ in range(4):  # algumas palavras vêm sem definição aproveitável
        sorteio = buscar_json("https://api.dicionario-aberto.net/random")
        palavra = texto(sorteio.get("word"), 60)
        if not palavra or not re.fullmatch(r"[\wÀ-ÿ' -]+", palavra):
            continue
        entradas = buscar_json(
            "https://api.dicionario-aberto.net/word/"
            + urllib.parse.quote(palavra))
        if not isinstance(entradas, list) or not entradas:
            continue
        definicao = _definicao_limpa(entradas[0].get("xml", ""))
        if definicao:
            return {"palavra": palavra, "definicao": definicao,
                    "fonte": "Dicionário Aberto"}
    raise ValueError("nenhuma palavra com definição aproveitável")


# ---------------------------------------------------------------- bolsas
# Stooq passou a exigir verificação JavaScript (404/desafio anti-robô) e a
# brapi exige token; o gráfico público do Yahoo responde sem chave.
INDICES = [("Ibovespa", "^BVSP"), ("S&P 500", "^GSPC"),
           ("Nasdaq", "^IXIC"), ("Dow Jones", "^DJI"),
           ("Euro Stoxx 50", "^STOXX50E")]


def bolsas() -> list:
    lista = []
    for nome, simbolo in INDICES:
        try:
            d = buscar_json(
                "https://query1.finance.yahoo.com/v8/finance/chart/"
                + urllib.parse.quote(simbolo) + "?interval=1d&range=5d")
            resultado = d["chart"]["result"][0]
            meta = resultado["meta"]
            fechamentos = [numero(c, 0.01, 10**7) for c in
                           resultado["indicators"]["quote"][0]["close"]]
            fechamentos = [c for c in fechamentos if c is not None]
            valor = numero(meta.get("regularMarketPrice"), 0.01, 10**7)
            if valor is None or len(fechamentos) < 2:
                continue
            anterior = fechamentos[-2]
            quando = inteiro(meta.get("regularMarketTime"), 0, 4102444800)
            lista.append({
                "nome": nome,
                "simbolo": simbolo,
                "valor": round(valor, 2),
                "variacao_pct": round((valor / anterior - 1) * 100, 2),
                "data": (datetime.fromtimestamp(quando, timezone.utc)
                         .date().isoformat() if quando else None),
            })
        except Exception as erro:
            print(f"aviso: bolsa {simbolo} falhou ({erro})")
    if not lista:
        raise ValueError("nenhum índice respondeu")
    return lista


# ---------------------------------------------------------------- combustíveis (ANP)
def _preco_anp(bruto):
    """'6,49' ou '6.49' -> float; qualquer outra coisa -> None."""
    if not isinstance(bruto, str):
        return None
    bruto = bruto.strip()
    if "," in bruto:
        bruto = bruto.replace(".", "").replace(",", ".")
    return numero(bruto, 0.5, 30)


def _media_anp(arquivo: str, produtos: dict, agregados: dict) -> None:
    """Soma preços por (produto, data de coleta) em fluxo."""
    url = ("https://www.gov.br/anp/pt-br/centrais-de-conteudo/dados-abertos/"
           f"arquivos/shpc/qus/ultimas-4-semanas-{arquivo}.csv")
    leitor = csv.DictReader(linhas_fluxo(url), delimiter=";")
    for linha in leitor:
        chave = produtos.get((linha.get("Produto") or "").strip())
        if not chave:
            continue
        preco = _preco_anp(linha.get("Valor de Venda"))
        try:
            coleta = datetime.strptime(
                (linha.get("Data da Coleta") or "").strip(),
                "%d/%m/%Y").date()
        except ValueError:
            continue
        if preco is None:
            continue
        soma, qtd = agregados.get((chave, coleta), (0.0, 0))
        agregados[(chave, coleta)] = (soma + preco, qtd + 1)


def combustiveis() -> dict:
    """Média nacional da última semana de coleta da ANP (por posto).

    Os arquivos das últimas 4 semanas têm ~8 MB cada: leitura em fluxo
    com teto próprio, agregando só soma/contagem por produto e dia.
    Diesel = S10, o padrão atual dos postos.
    """
    agregados = {}
    _media_anp("gasolina-etanol",
               {"GASOLINA": "gasolina", "ETANOL": "etanol"}, agregados)
    _media_anp("diesel-gnv", {"DIESEL S10": "diesel"}, agregados)
    if not agregados:
        raise ValueError("ANP sem preços aproveitáveis")
    ultima = max(coleta for _, coleta in agregados)
    janela = ultima - timedelta(days=6)  # semana de coleta (seg–sex)
    inicio = min(coleta for _, coleta in agregados if coleta >= janela)
    resultado = {}
    for chave in ("gasolina", "etanol", "diesel"):
        soma = sum(s for (p, c), (s, _) in agregados.items()
                   if p == chave and janela <= c <= ultima)
        qtd = sum(n for (p, c), (_, n) in agregados.items()
                  if p == chave and inicio <= c <= ultima)
        if qtd < 100:
            raise ValueError(f"ANP: amostra pequena para {chave} ({qtd})")
        resultado[chave] = {"preco": round(soma / qtd, 3)}
    resultado["data"] = (f"{inicio.strftime('%d/%m/%Y')} a "
                         f"{ultima.strftime('%d/%m/%Y')}")
    resultado["fonte"] = ("ANP — Levantamento de Preços de Combustíveis "
                          "(média nacional da semana; diesel S10)")
    return resultado



# ---------------------------------------------------------------- loterias
LOTERIAS = {"lotofacil": (15, 25), "quina": (5, 80), "timemania": (7, 80)}


def _loteria(nome: str, qtd_dezenas: int, teto_dezena: int) -> dict:
    d = buscar_json(
        f"https://loteriascaixa-api.herokuapp.com/api/{nome}/latest")
    dezenas = [inteiro(n, 1, teto_dezena) for n in (d.get("dezenas") or [])]
    if len(dezenas) != qtd_dezenas or None in dezenas \
            or len(set(dezenas)) != qtd_dezenas:
        raise ValueError(f"{nome}: dezenas fora do formato esperado")
    resultado = {
        "concurso": inteiro(d.get("concurso"), 1, 100000),
        "data": texto(d.get("data"), 20),
        "dezenas": dezenas,
        "premio_proximo": numero(
            d.get("valorEstimadoProximoConcurso"), 0, 10**12),
    }
    if nome == "timemania":
        resultado["time"] = texto(d.get("timeCoracao"), 60)
    return resultado


def loterias() -> dict:
    resultado = {}
    for nome, (qtd, teto) in LOTERIAS.items():
        resultado[nome] = tentar(
            nome, lambda n=nome, q=qtd, t=teto: _loteria(n, q, t))
    if all(v is None for v in resultado.values()):
        raise ValueError("nenhuma loteria respondeu")
    return resultado


# ---------------------------------------------------------------- alertas INMET
def alertas_inmet() -> list:
    d = buscar_json("https://apiprevmet3.inmet.gov.br/avisos/ativos",
                    timeout=45)
    avisos = []
    for grupo in ("hoje", "futuro"):
        for a in (d.get(grupo) or []):
            if not isinstance(a, dict):
                continue
            titulo = texto(a.get("descricao"), 120)
            inicio, fim = texto(a.get("inicio"), 20), texto(a.get("fim"), 20)
            padrao = r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}"
            if not titulo or not inicio or not fim \
                    or not re.fullmatch(padrao, inicio) \
                    or not re.fullmatch(padrao, fim):
                continue
            avisos.append((inteiro(a.get("id_severidade"), 0, 99) or 99,
                           inicio, {
                               "titulo": titulo,
                               "severidade": texto(a.get("severidade"), 60),
                               "inicio": inicio,
                               "fim": fim,
                               "regioes": texto(a.get("estados"), 200),
                           }))
    avisos.sort(key=lambda item: (item[0], item[1]))
    return [aviso for _, _, aviso in avisos[:10]]


# ---------------------------------------------------------------- queimadas (INPE)
UF_POR_ESTADO = {
    "ACRE": "AC", "ALAGOAS": "AL", "AMAPÁ": "AP", "AMAZONAS": "AM",
    "BAHIA": "BA", "CEARÁ": "CE", "DISTRITO FEDERAL": "DF",
    "ESPÍRITO SANTO": "ES", "GOIÁS": "GO", "MARANHÃO": "MA",
    "MATO GROSSO": "MT", "MATO GROSSO DO SUL": "MS", "MINAS GERAIS": "MG",
    "PARÁ": "PA", "PARAÍBA": "PB", "PARANÁ": "PR", "PERNAMBUCO": "PE",
    "PIAUÍ": "PI", "RIO DE JANEIRO": "RJ", "RIO GRANDE DO NORTE": "RN",
    "RIO GRANDE DO SUL": "RS", "RONDÔNIA": "RO", "RORAIMA": "RR",
    "SANTA CATARINA": "SC", "SÃO PAULO": "SP", "SERGIPE": "SE",
    "TOCANTINS": "TO",
}


def _focos_do_dia(dia: date) -> dict:
    url = ("https://dataserver-coids.inpe.br/queimadas/queimadas/focos/"
           f"csv/diario/Brasil/focos_diario_br_{dia.strftime('%Y%m%d')}.csv")
    por_uf = {}
    total = 0
    for linha in csv.DictReader(linhas_fluxo(url)):
        uf = UF_POR_ESTADO.get((linha.get("estado") or "").strip().upper())
        if not uf:
            continue
        por_uf[uf] = por_uf.get(uf, 0) + 1
        total += 1
    if total == 0:
        raise ValueError("arquivo do INPE sem focos")
    return {
        "focos": total,
        "data": dia.isoformat(),
        "por_estado": [{"uf": uf, "focos": n} for uf, n in
                       sorted(por_uf.items(), key=lambda kv: -kv[1])],
    }


def queimadas() -> dict:
    """Focos de calor de ontem (INPE); se o arquivo ainda não saiu,
    usa o de anteontem — o campo data diz qual dia é."""
    hoje = datetime.now(timezone.utc).date()
    ultimo_erro = None
    for atraso in (1, 2):
        try:
            return _focos_do_dia(hoje - timedelta(days=atraso))
        except Exception as erro:
            ultimo_erro = erro
    raise ultimo_erro


# ---------------------------------------------------------------- satélites (TLE)
def _tle_valida(linha1: str, linha2: str) -> bool:
    if len(linha1) != 69 or len(linha2) != 69:
        return False
    if not linha1.startswith("1 ") or not linha2.startswith("2 "):
        return False
    if linha1[2:7] != linha2[2:7]:  # mesmo número de catálogo
        return False
    for linha in (linha1, linha2):  # checksum: dígitos + '-' módulo 10
        soma = sum(int(c) if c.isdigit() else 1 if c == "-" else 0
                   for c in linha[:68])
        if not linha[68].isdigit() or soma % 10 != int(linha[68]):
            return False
    return True


def _ler_tles(bruto: str) -> list:
    linhas = [l.rstrip() for l in bruto.splitlines() if l.strip()]
    tles = []
    for i in range(len(linhas) - 2):
        nome = texto(linhas[i], 60)
        if nome and _tle_valida(linhas[i + 1], linhas[i + 2]):
            tles.append({"nome": nome, "linha1": linhas[i + 1],
                         "linha2": linhas[i + 2]})
    return tles


def satelites() -> dict:
    """TLEs para o card calcular passagens: estações + brilhantes.

    Fonte principal CelesTrak; se ela cair (respondeu 503 nos testes),
    cai para a lista pública da AMSAT, que traz a ISS e satélites de
    radioamador — o campo fonte diz qual foi usada.
    """
    escolhidos, vistos, fonte = [], set(), None

    def acrescentar(tles, filtro=lambda t: True, teto=12):
        for tle in tles:
            catalogo = tle["linha1"][2:7]
            if catalogo not in vistos and filtro(tle) \
                    and len(escolhidos) < teto:
                vistos.add(catalogo)
                escolhidos.append(tle)

    try:
        estacoes = _ler_tles(buscar(
            "https://celestrak.org/NORAD/elements/gp.php"
            "?GROUP=stations&FORMAT=tle").decode("utf-8", "replace"))
        acrescentar(estacoes, teto=8)  # deixa lugar p/ Starlink brilhantes
        if len(escolhidos) < 12:
            brilhantes = _ler_tles(buscar(
                "https://celestrak.org/NORAD/elements/gp.php"
                "?GROUP=visual&FORMAT=tle").decode("utf-8", "replace"))
            acrescentar(brilhantes,
                        lambda t: t["nome"].upper().startswith("STARLINK"))
            acrescentar(brilhantes)
            acrescentar(estacoes)
        fonte = "CelesTrak"
    except Exception as erro:
        print(f"aviso: CelesTrak falhou ({erro}); tentando AMSAT")
        escolhidos, vistos = [], set()
        amsat = _ler_tles(buscar(
            "https://www.amsat.org/tle/current/nasabare.txt"
        ).decode("utf-8", "replace"))
        acrescentar(amsat, lambda t: t["nome"].upper().startswith(
            ("ISS", "CSS")))
        acrescentar(amsat)
        fonte = "AMSAT (CelesTrak indisponível)"
    if not escolhidos:
        raise ValueError("nenhum TLE válido")
    return {"tle": escolhidos,
            "atualizado": datetime.now(timezone.utc).isoformat(),
            "fonte": fonte}


# ---------------------------------------------------------------- exoplaneta do dia
METODOS = {"Transit": "Trânsito", "Radial Velocity": "Velocidade radial",
           "Imaging": "Imagem direta",
           "Microlensing": "Microlente gravitacional",
           "Eclipse Timing Variations": "Variações de eclipse",
           "Pulsar Timing": "Cronometragem de pulsar",
           "Astrometry": "Astrometria",
           "Disk Kinematics": "Cinemática de disco",
           "Orbital Brightness Modulation": "Modulação de brilho orbital",
           "Pulsation Timing Variations": "Variações de pulsação"}


def exoplaneta() -> dict:
    """Um exoplaneta confirmado por dia (NASA Exoplanet Archive, TAP).

    Busca os confirmados com dados completos (~120 KB), ordena por nome
    e escolhe pelo dia — o mesmo planeta o dia inteiro, outro amanhã.
    massa/raio em massas/raios da Terra.
    """
    consulta = (
        "select pl_name,hostname,sy_dist,disc_year,discoverymethod,"
        "pl_bmasse,pl_rade from ps where default_flag=1 "
        "and sy_dist is not null and pl_bmasse is not null "
        "and pl_rade is not null and disc_year is not null")
    url = ("https://exoplanetarchive.ipac.caltech.edu/TAP/sync?"
           + urllib.parse.urlencode({"query": consulta, "format": "csv"}))
    bruto = buscar(url, timeout=60).decode("utf-8", "replace")
    planetas = []
    for linha in csv.DictReader(io.StringIO(bruto)):
        nome = texto(linha.get("pl_name"), 60)
        distancia_pc = numero(linha.get("sy_dist"), 0.1, 100000)
        ano = inteiro(linha.get("disc_year"), 1980, 2100)
        massa = numero(linha.get("pl_bmasse"), 0.001, 100000)
        raio = numero(linha.get("pl_rade"), 0.01, 1000)
        if None in (nome, distancia_pc, ano, massa, raio):
            continue
        metodo = texto(linha.get("discoverymethod"), 60)
        planetas.append({
            "nome": nome,
            "estrela": texto(linha.get("hostname"), 60),
            "distancia_anos_luz": round(distancia_pc * 3.26156, 1),
            "ano_descoberta": ano,
            "metodo": METODOS.get(metodo, metodo),
            "massa": f"{round(massa, 2):g} massas da Terra".replace(".", ","),
            "raio": f"{round(raio, 2):g} raios da Terra".replace(".", ","),
        })
    if not planetas:
        raise ValueError("arquivo de exoplanetas sem registros completos")
    planetas.sort(key=lambda p: p["nome"])
    hoje = datetime.now(timezone.utc).date()
    return planetas[hoje.toordinal() % len(planetas)]


# ---------------------------------------------------------------- cometas (JPL)
def cometas() -> list:
    """Cometas com periélio nos próximos ~180 dias (JPL SBDB)."""
    agora = datetime.now(timezone.utc)
    jd = agora.timestamp() / 86400 + 2440587.5
    restricao = json.dumps({"AND": [f"tp|RG|{jd:.1f}|{jd + 180:.1f}"]})
    url = ("https://ssd-api.jpl.nasa.gov/sbdb_query.api?"
           + urllib.parse.urlencode({
               "fields": "full_name,tp,q", "sb-kind": "c",
               "sb-cdata": restricao, "limit": "50"}))
    d = buscar_json(url)
    campos = d.get("fields", [])
    idx = {nome: i for i, nome in enumerate(campos)}
    lista = []
    for linha in d.get("data", []):
        nome = texto(linha[idx["full_name"]], 60)
        tp = numero(linha[idx["tp"]], jd - 1, jd + 181)
        distancia = numero(linha[idx["q"]], 0, 100)
        if None in (nome, tp, distancia):
            continue
        perihelio = datetime.fromtimestamp(
            (tp - 2440587.5) * 86400, timezone.utc).date()
        lista.append((tp, {"nome": nome,
                           "perihelio": perihelio.isoformat(),
                           "distancia_au": round(distancia, 3)}))
    lista.sort(key=lambda item: item[0])
    return [cometa for _, cometa in lista[:8]]


# ---------------------------------------------------------------- vulcões (Smithsonian GVP)
def _wfs_gvp(camada: str, filtro: str, campos: str) -> list:
    url = ("https://webservices.volcano.si.edu/geoserver/GVP-VOTW/ows?"
           + urllib.parse.urlencode({
               "service": "WFS", "version": "1.0.0",
               "request": "GetFeature", "typeName": f"GVP-VOTW:{camada}",
               "outputFormat": "application/json", "maxFeatures": "500",
               "CQL_FILTER": filtro, "propertyName": campos}))
    d = buscar_json(url, timeout=45)
    return [f.get("properties") or {} for f in d.get("features") or []]


def vulcoes() -> list:
    """Erupções confirmadas mais recentes do catálogo GVP (WFS).

    O site volcano.si.edu bloqueia robôs (403); o serviço WFS oficial
    webservices.volcano.si.edu responde sem chave. nivel = VEI.
    """
    ano = datetime.now(timezone.utc).year
    erupcoes = _wfs_gvp(
        "Smithsonian_VOTW_Holocene_Eruptions", f"StartDateYear>={ano - 1}",
        "Volcano_Number,Volcano_Name,ExplosivityIndexMax,StartDateYear,"
        "StartDateMonth,StartDateDay")
    paises = {}
    try:
        for v in _wfs_gvp(
                "Smithsonian_VOTW_Holocene_Volcanoes",
                f"Last_Eruption_Year>={ano - 1}",
                "Volcano_Number,Volcano_Name,Country,Last_Eruption_Year"):
            paises[v.get("Volcano_Number")] = texto(v.get("Country"), 60)
    except Exception as erro:
        print(f"aviso: países dos vulcões falharam ({erro})")
    lista = []
    for e in erupcoes:
        nome = texto(e.get("Volcano_Name"), 60)
        ano_e = inteiro(e.get("StartDateYear"), 1900, ano + 1)
        mes = inteiro(e.get("StartDateMonth"), 1, 12)
        dia = inteiro(e.get("StartDateDay"), 1, 31)
        if not nome or ano_e is None:
            continue
        data = (f"{ano_e:04d}-{mes:02d}-{dia:02d}" if mes and dia
                else f"{ano_e:04d}")
        lista.append(((ano_e, mes or 0, dia or 0), {
            "nome": nome,
            "pais": paises.get(e.get("Volcano_Number")),
            "data": data,
            "nivel": inteiro(e.get("ExplosivityIndexMax"), 0, 8),
        }))
    lista.sort(key=lambda item: item[0], reverse=True)
    return [vulcao for _, vulcao in lista[:8]]


# ---------------------------------------------------------------- população mundial
def populacao() -> dict:
    """Estimativa ONU (WPP 2024): base de 1º/jul/2026 e crescimento
    líquido médio (~69 milhões/ano ≈ 2,2 por segundo). Sem scraping:
    o card extrapola a partir da base com esses dois números."""
    return {
        "base": 8300678396,
        "data_base": "2026-07-01",
        "crescimento_por_segundo": 2.19,
        "fonte": "estimativa ONU (World Population Prospects 2024)",
    }


# ---------------------------------------------------------------- jogos grátis
def jogos_gratis() -> list:
    d = buscar_json(
        "https://www.freetogame.com/api/games?sort-by=release-date")
    lista = []
    for jogo in (d if isinstance(d, list) else [])[:40]:
        if not isinstance(jogo, dict):
            continue
        titulo = texto(jogo.get("title"), 120)
        link = link_https(jogo.get("game_url"), ("freetogame.com",))
        if not titulo or not link:
            continue
        lista.append({
            "titulo": titulo,
            "plataforma": texto(jogo.get("platform"), 60),
            "capa": link_https(jogo.get("thumbnail"), ("freetogame.com",)),
            "link": link,
            "descricao": texto(jogo.get("short_description"), 200),
        })
        if len(lista) >= 8:
            break
    return lista

# ------------------------------------------------- expansão lote 4 (robô)
# Fontes novas, mesmo padrão: função independente, validação, teto,
# falha isolada via tentar() no main. Tabelas curadas estão rotuladas
# como curadas no campo fonte/nota — nunca disfarçadas de dado ao vivo.

def _com_retry(funcao, tentativas=3):
    """Fontes gov.br/NASA fecham a conexão às vezes; tenta de novo."""
    ultimo_erro = None
    for tentativa in range(tentativas):
        try:
            return funcao()
        except Exception as erro:
            ultimo_erro = erro
            if tentativa < tentativas - 1:
                time.sleep(2 * (tentativa + 1))
    raise ultimo_erro


def _hoje_br():
    """Data em Brasília (UTC-3, sem horário de verão desde 2019)."""
    return (datetime.now(timezone.utc) - timedelta(hours=3)).date()


def _br_numero(bruto, minimo=None, maximo=None):
    """'1.018,49' / '18,85' / ',00' -> float validado (ou None)."""
    if isinstance(bruto, (int, float)):
        return numero(bruto, minimo, maximo)
    if not isinstance(bruto, str):
        return None
    bruto = bruto.strip().strip('"')
    if not bruto:
        return None
    if "," in bruto:
        bruto = bruto.replace(".", "").replace(",", ".")
        if bruto.startswith("."):
            bruto = "0" + bruto
    return numero(bruto, minimo, maximo)


# ---------------------------------------------------------------- bandeira tarifária (ANEEL)
def bandeira_tarifaria() -> dict:
    """Bandeira do mês + adicional p/ estimar a conta de luz.

    CSV oficial de acionamento da ANEEL (dados abertos). O adicional
    vem em R$/MWh; por 100 kWh é o valor dividido por 10 (ex.: 18,85
    na amarela = R$ 1,885 a cada 100 kWh). A tarifa base varia por
    distribuidora — o card soma só o adicional da bandeira.
    """
    url = ("https://dadosabertos.aneel.gov.br/dataset/"
           "7f43a020-6dc5-44b8-80b4-d97eaa94436c/resource/"
           "0591b8f6-fe54-437b-b72b-1aa2efd46e42/download/"
           "bandeira-tarifaria-acionamento.csv")
    linhas = _com_retry(lambda: list(linhas_fluxo(url, teto=5_000_000)))
    leitor = csv.DictReader(io.StringIO("\n".join(linhas)), delimiter=";")
    registros = []
    for linha in leitor:
        competencia = texto(linha.get("DatCompetencia"), 10)
        nome = texto(linha.get("NomBandeiraAcionada"), 40)
        if not competencia or not nome \
                or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", competencia):
            continue
        adicional = _br_numero(linha.get("VlrAdicionalBandeira"), 0, 500)
        registros.append({"competencia": competencia[:7], "bandeira": nome,
                          "adicional_mwh": adicional})
    if not registros:
        raise ValueError("ANEEL sem registros de bandeira")
    registros.sort(key=lambda r: r["competencia"])
    mes_atual = _hoje_br().strftime("%Y-%m")
    ate_agora = [r for r in registros if r["competencia"] <= mes_atual]
    atual = ate_agora[-1] if ate_agora else registros[-1]
    adicional_100 = (round(atual["adicional_mwh"] / 10, 3)
                     if atual["adicional_mwh"] is not None else None)
    return {
        "competencia": atual["competencia"],
        "bandeira": atual["bandeira"],
        "adicional_por_100kwh": adicional_100,
        "exemplos_extra": (
            {str(kwh): round(adicional_100 * kwh / 100, 2)
             for kwh in (100, 200, 300)} if adicional_100 is not None
            else None),
        "historico": ate_agora[-6:],
        "fonte": "ANEEL — dados abertos, bandeiras tarifárias (acionamento)",
        "nota": ("Adicional da bandeira sobre o consumo; a tarifa base "
                 "varia por distribuidora e impostos locais."),
    }


# ---------------------------------------------------------------- lançamentos (Launch Library 2)
def lancamentos() -> list:
    """Próximos lançamentos orbitais (The Space Devs, sem chave).

    A API de produção limita robôs (429); cai para o ambiente dev da
    mesma base, que costuma responder — a fonte vai em cada item.
    """
    ultimo_erro = None
    for base, fonte in (("https://ll.thespacedevs.com", "Launch Library 2"),
                        ("https://lldev.thespacedevs.com",
                         "Launch Library 2 (ambiente dev)")):
        try:
            d = buscar_json(base + "/2.2.0/launch/upcoming/?limit=10",
                            timeout=30)
            lista = []
            for item in (d.get("results") or [])[:10]:
                nome = texto(item.get("name"), 140)
                quando = texto(item.get("net"), 30)
                if not nome or not quando \
                        or not re.fullmatch(
                            r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", quando):
                    continue
                momento = datetime.strptime(
                    quando, "%Y-%m-%dT%H:%M:%SZ").replace(
                        tzinfo=timezone.utc)
                if momento < datetime.now(timezone.utc) - timedelta(hours=2):
                    continue  # já lançou; "upcoming" às vezes atrasa
                lista.append({
                    "nome": nome,
                    "quando_utc": quando,
                    "empresa": texto(
                        (item.get("launch_service_provider") or {})
                        .get("name"), 80),
                    "foguete": texto(
                        ((item.get("rocket") or {}).get("configuration")
                         or {}).get("name"), 60),
                    "local": texto(
                        ((item.get("pad") or {}).get("location") or {})
                        .get("name"), 100),
                    "status": texto((item.get("status") or {}).get("name"),
                                    60),
                    "missao": texto(
                        (item.get("mission") or {}).get("description"), 220),
                    "fonte": fonte,
                })
            if lista:
                return lista[:6]
            raise ValueError("lista de lançamentos vazia")
        except Exception as erro:
            ultimo_erro = erro
    raise ultimo_erro


# ---------------------------------------------------------------- APOD (NASA)
def apod() -> dict:
    """Foto astronômica do dia (NASA APOD, DEMO_KEY — instável)."""
    d = _com_retry(lambda: buscar_json(
        "https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY",
        timeout=30), tentativas=2)
    titulo = texto(d.get("title"), 160)
    data = texto(d.get("date"), 10)
    if not titulo or not data \
            or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data):
        raise ValueError("APOD fora do formato esperado")
    tipo = texto(d.get("media_type"), 10)
    return {
        "titulo": titulo,
        "data": data,
        "tipo": tipo if tipo in ("image", "video") else None,
        "url": link_https(d.get("url"),
                          ("nasa.gov", "youtube.com", "vimeo.com")),
        "explicacao": texto(d.get("explanation"), 500),
        "credito": texto(d.get("copyright"), 80),
        "fonte": "NASA — Astronomy Picture of the Day",
    }


# ---------------------------------------------------------------- Tesouro Direto (Tesouro Transparente)
def tesouro_direto() -> dict:
    """Taxas mais recentes dos títulos (CSV oficial, ~15 MB em fluxo).

    Guarda só as linhas da maior Data Base encontrada; nada de série
    histórica no dados.json.
    """
    url = ("https://www.tesourotransparente.gov.br/ckan/dataset/"
           "df56aa42-484a-4a59-8184-7676580c81e3/resource/"
           "796d2059-14e9-44e3-80c9-2d9e30b405c1/download/"
           "precotaxatesourodireto.csv")
    melhor_data, titulos = None, []
    for linha in csv.DictReader(linhas_fluxo(url), delimiter=";"):
        bruto = (linha.get("Data Base") or "").strip()
        achado = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", bruto)
        if not achado:
            continue
        data_base = (int(achado.group(3)), int(achado.group(2)),
                     int(achado.group(1)))
        if melhor_data is None or data_base > melhor_data:
            melhor_data, titulos = data_base, []
        if data_base != melhor_data:
            continue
        tipo = texto(linha.get("Tipo Titulo"), 70)
        vencimento = texto(linha.get("Data Vencimento"), 10)
        taxa_compra = _br_numero(linha.get("Taxa Compra Manha"), -5, 60)
        if not tipo or taxa_compra is None or not vencimento \
                or not re.fullmatch(r"\d{2}/\d{2}/\d{4}", vencimento):
            continue
        titulos.append({
            "titulo": tipo,
            "vencimento": vencimento,
            "taxa_compra_pct": round(taxa_compra, 2),
            "taxa_venda_pct": (round(v, 2) if (v := _br_numero(
                linha.get("Taxa Venda Manha"), -5, 60)) is not None
                else None),
            "preco_compra": _br_numero(linha.get("PU Compra Manha"),
                                       1, 1_000_000),
        })
    hoje = _hoje_br()
    vigentes = []
    for t in titulos:
        dia, mes, ano = (int(p) for p in t["vencimento"].split("/"))
        if date(ano, mes, dia) >= hoje:
            vigentes.append(t)
    if not vigentes:
        raise ValueError("Tesouro Direto sem títulos vigentes")
    prioridade = ("Selic", "IPCA+", "Prefixado", "Educa+", "Renda+")
    vigentes.sort(key=lambda t: (
        next((i for i, termo in enumerate(prioridade)
              if termo in t["titulo"]), len(prioridade)),
        t["titulo"], t["vencimento"][6:] + t["vencimento"][3:5]))
    return {
        "data_base": "%04d-%02d-%02d" % melhor_data,
        "titulos": vigentes[:14],
        "fonte": "Tesouro Transparente — taxas dos títulos do Tesouro Direto",
        "nota": ("Taxa de compra da manhã do dia-base; rentabilidade "
                 "passada não garante a futura."),
    }


# ---------------------------------------------------------------- cesta básica (DIEESE/Conab)
CAPITAIS_CESTA = [
    "São Paulo", "Rio de Janeiro", "Florianópolis", "Cuiabá",
    "Porto Alegre", "Campo Grande", "Curitiba", "Vitória", "Goiânia",
    "Belo Horizonte", "Palmas", "Fortaleza", "Brasília", "Belém",
    "Manaus", "Macapá", "Porto Velho", "Boa Vista", "Rio Branco",
    "São Luís", "Teresina", "Recife", "Salvador", "João Pessoa",
    "Maceió", "Natal", "Aracaju",
]


def _texto_html(bruto: str) -> str:
    import html as _html
    sem = re.sub(r"<(style|script).*?</\1>", " ", bruto, flags=re.S | re.I)
    sem = re.sub(r"<[^>]+>", " ", sem)
    return re.sub(r"\s+", " ", _html.unescape(sem))


def cesta_basica() -> dict:
    """Cesta básica nas 27 capitais (DIEESE/Conab, página mensal).

    Tenta o mês anterior e o retrasado (a divulgação sai no mês
    seguinte); a tabela é a página N do relatório — procura a que
    contém 'TABELA 1' e os valores por capital.
    """
    hoje = _hoje_br()
    ultimo_erro = None
    for atraso in (1, 2):
        ano, mes = hoje.year, hoje.month - atraso
        while mes < 1:
            mes += 12
            ano -= 1
        for pagina in (4, 3, 5, 2):
            url = ("https://www.dieese.org.br/analisecestabasica/"
                   f"{ano}/{ano}{mes:02d}cestabasica/{pagina}.html")
            try:
                corpo = buscar(url, timeout=30).decode("utf-8", "replace")
            except Exception as erro:
                ultimo_erro = erro
                continue
            texto_pagina = _texto_html(corpo)
            if "cesta básica em 27 capitais" not in texto_pagina:
                continue
            capitais = []
            for capital in CAPITAIS_CESTA:
                achado = re.search(
                    re.escape(capital) +
                    r"\s+([\d.]+,\d{2})\s+(-?[\d,]+)\s", texto_pagina)
                if not achado:
                    continue
                valor = _br_numero(achado.group(1), 100, 5000)
                variacao = _br_numero(achado.group(2), -50, 50)
                if valor is not None:
                    capitais.append({"capital": capital, "valor": valor,
                                     "variacao_mes_pct": variacao})
            if len(capitais) < 20:
                continue
            capitais.sort(key=lambda c: -c["valor"])
            necessario = re.search(
                r"salário mínimo necessário.*?R\$\s*([\d.]+,\d{2})",
                texto_pagina)
            return {
                "referencia": f"{ano}-{mes:02d}",
                "capitais": capitais,
                "media": round(sum(c["valor"] for c in capitais)
                               / len(capitais), 2),
                "mais_cara": capitais[0],
                "mais_barata": capitais[-1],
                "salario_minimo_necessario": (
                    _br_numero(necessario.group(1), 1000, 30000)
                    if necessario else None),
                "fonte": ("DIEESE/Conab — Pesquisa Nacional da Cesta "
                          "Básica de Alimentos (27 capitais)"),
            }
    raise ultimo_erro or ValueError("DIEESE sem tabela aproveitável")


# ---------------------------------------------------------------- botijão de gás (ANP)
def botijao_gas() -> dict:
    """Preço médio do GLP 13 kg na última semana de coleta (ANP)."""
    url = ("https://www.gov.br/anp/pt-br/centrais-de-conteudo/"
           "dados-abertos/arquivos/shpc/qus/ultimas-4-semanas-glp.csv")
    agregados = {}   # (região ou "BR", data) -> [soma, qtd, min, max]
    for linha in csv.DictReader(linhas_fluxo(url), delimiter=";"):
        if (linha.get("Produto") or "").strip() != "GLP":
            continue
        preco = _br_numero(linha.get("Valor de Venda"), 30, 300)
        try:
            coleta = datetime.strptime(
                (linha.get("Data da Coleta") or "").strip(),
                "%d/%m/%Y").date()
        except ValueError:
            continue
        if preco is None:
            continue
        for regiao in ("BR", texto(linha.get("Regiao - Sigla"), 2) or "?"):
            atual = agregados.get((regiao, coleta))
            if atual is None:
                agregados[(regiao, coleta)] = [preco, 1, preco, preco]
            else:
                atual[0] += preco
                atual[1] += 1
                atual[2] = min(atual[2], preco)
                atual[3] = max(atual[3], preco)
    if not agregados:
        raise ValueError("ANP sem preços de GLP")
    ultima = max(coleta for _, coleta in agregados)
    janela = ultima - timedelta(days=6)
    inicio = min(c for _, c in agregados if c >= janela)

    def resumo(regiao):
        soma = sum(v[0] for (r, c), v in agregados.items()
                   if r == regiao and janela <= c <= ultima)
        qtd = sum(v[1] for (r, c), v in agregados.items()
                  if r == regiao and janela <= c <= ultima)
        if qtd < 30:
            return None
        return {"preco_medio": round(soma / qtd, 2), "amostra": qtd}

    nacional = resumo("BR")
    if not nacional or nacional["amostra"] < 100:
        raise ValueError("ANP: amostra pequena de GLP")
    precos = [v for (r, c), v in agregados.items()
              if r == "BR" and janela <= c <= ultima]
    nacional["menor"] = min(v[2] for v in precos)
    nacional["maior"] = max(v[3] for v in precos)
    nacional["por_regiao"] = [
        {"regiao": r, **resumo(r)} for r in ("N", "NE", "CO", "SE", "S")
        if resumo(r)]
    nacional["data"] = (f"{inicio.strftime('%d/%m/%Y')} a "
                        f"{ultima.strftime('%d/%m/%Y')}")
    nacional["fonte"] = ("ANP — Levantamento de Preços (GLP 13 kg, "
                         "média nacional da semana)")
    return nacional


# ---------------------------------------------------------------- reservatórios (ONS)
def reservatorios() -> dict:
    """Energia armazenada (EAR) por subsistema + maiores reservatórios.

    CSV diário do ONS do ano corrente (~6 MB em fluxo); fica só o
    último dia, agregado pelo subsistema próprio (sem dupla contagem
    de jusante).
    """
    ano = _hoje_br().year
    url = ("https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/"
           f"ear_reservatorio_di/EAR_DIARIO_RESERVATORIOS_{ano}.csv")
    ultimo_dia, linhas_dia = None, []
    for linha in csv.DictReader(linhas_fluxo(url), delimiter=";"):
        dia = texto(linha.get("ear_data"), 10)
        if not dia or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", dia):
            continue
        if ultimo_dia is None or dia > ultimo_dia:
            ultimo_dia, linhas_dia = dia, []
        if dia == ultimo_dia:
            linhas_dia.append(linha)
    if not linhas_dia:
        raise ValueError("ONS sem dados de reservatórios")
    por_subsistema, principais = {}, []
    for linha in linhas_dia:
        ear = numero(linha.get("ear_reservatorio_subsistema_proprio_mwmes"),
                     0, 10**7)
        maximo = numero(
            linha.get("earmax_reservatorio_subsistema_proprio_mwmes"),
            0, 10**7)
        subsistema = texto(linha.get("nom_subsistema"), 30)
        if ear is None or not maximo or not subsistema:
            continue
        soma, teto = por_subsistema.get(subsistema, (0.0, 0.0))
        por_subsistema[subsistema] = (soma + ear, teto + maximo)
        nome = texto(linha.get("nom_reservatorio"), 50)
        percentual = numero(linha.get("ear_reservatorio_percentual"),
                            0, 100)
        if nome and percentual is not None and maximo > 0:
            principais.append((maximo, {
                "nome": nome.title(), "subsistema": subsistema.title(),
                "percentual": round(percentual, 1)}))
    if not por_subsistema:
        raise ValueError("ONS sem agregados por subsistema")
    subsistemas = [{"nome": nome.title(),
                    "percentual": round(100 * soma / teto, 1)}
                   for nome, (soma, teto) in sorted(por_subsistema.items())
                   if teto > 0]
    total = (100 * sum(s for s, _ in por_subsistema.values())
             / sum(t for _, t in por_subsistema.values()))
    principais.sort(key=lambda item: -item[0])
    return {
        "data": ultimo_dia,
        "sin_percentual": round(total, 1),
        "subsistemas": subsistemas,
        "principais": [p for _, p in principais[:8]],
        "fonte": "ONS — energia armazenada diária por reservatório (EAR)",
        "nota": "Percentual da capacidade máxima de armazenamento.",
    }


# ---------------------------------------------------------------- tabelas curadas (rotuladas)
def enem_sisu_prouni() -> dict:
    """Cronograma típico ENEM/SISU/ProUni (curado; conferir edital)."""
    return {
        "etapas": [
            {"programa": "ENEM", "quando": "inscrições em maio/junho",
             "detalhe": "isenção da taxa costuma vir antes, em abril"},
            {"programa": "ENEM", "quando": "provas em dois domingos de novembro",
             "detalhe": "resultado em janeiro do ano seguinte"},
            {"programa": "SISU", "quando": "janeiro (e junho, 2ª edição)",
             "detalhe": "usa a nota do ENEM p/ vagas em universidades públicas"},
            {"programa": "ProUni", "quando": "janeiro/fevereiro (e junho/julho)",
             "detalhe": "bolsas em faculdades privadas p/ baixa renda"},
            {"programa": "FIES", "quando": "fevereiro/março (e julho/agosto)",
             "detalhe": "financiamento estudantil com nota do ENEM"},
        ],
        "fonte": "Tabela curada a partir do calendário típico MEC/INEP",
        "nota": "Datas exatas só no edital de cada ano — confira antes de se inscrever.",
    }


def vacinas() -> dict:
    """Calendário básico do PNI por faixa + campanhas (curado)."""
    return {
        "faixas": [
            {"faixa": "Ao nascer", "vacinas": "BCG e hepatite B"},
            {"faixa": "2, 4 e 6 meses",
             "vacinas": "pentavalente, VIP (pólio), pneumocócica, rotavírus"},
            {"faixa": "9 e 12 meses",
             "vacinas": "febre amarela (9m); tríplice viral e reforços (12m)"},
            {"faixa": "15 meses a 4 anos",
             "vacinas": "DTP, VOP, hepatite A, varicela e reforços"},
            {"faixa": "9 a 14 anos", "vacinas": "HPV e meningocócica ACWY"},
            {"faixa": "Adultos",
             "vacinas": "dT a cada 10 anos, hepatite B, tríplice viral"},
            {"faixa": "Gestantes",
             "vacinas": "dTpa, hepatite B e influenza"},
            {"faixa": "60 anos ou mais",
             "vacinas": "influenza anual, covid-19 e pneumocócica (grupos)"},
        ],
        "campanhas": [
            "Influenza: todo ano, geralmente no outono",
            "Multivacinação infantil: geralmente no 2º semestre",
            "Covid-19: reforços conforme calendário do Ministério da Saúde",
        ],
        "fonte": "Tabela curada do Calendário Nacional de Vacinação (PNI/MS)",
        "nota": "Resumo — o posto de saúde confirma o que falta na sua caderneta.",
    }


def farmacia_popular() -> dict:
    """Itens principais da Farmácia Popular, p/ busca no card (curado)."""
    itens = [
        ("Losartana", "pressão alta"), ("Atenolol", "pressão alta"),
        ("Captopril", "pressão alta"), ("Enalapril", "pressão alta"),
        ("Propranolol", "pressão alta"),
        ("Hidroclorotiazida", "pressão alta"),
        ("Anlodipino", "pressão alta"), ("Metformina", "diabetes"),
        ("Glibenclamida", "diabetes"), ("Insulina humana", "diabetes"),
        ("Sinvastatina", "colesterol"), ("AAS (ácido acetilsalicílico)",
         "coração"), ("Salbutamol (bombinha)", "asma"),
        ("Beclometasona (inalação)", "asma"),
        ("Ipratrópio", "asma"), ("Fraldas geriátricas", "incontinência"),
        ("Absorventes higiênicos", "dignidade menstrual"),
        ("Anticoncepcionais", "saúde da mulher"),
        ("Alendronato", "osteoporose"), ("Levodopa + carbidopa",
         "Parkinson"), ("Timolol (colírio)", "glaucoma"),
        ("Dapagliflozina", "diabetes/coração"),
    ]
    return {
        "itens": [{"nome": nome, "uso": uso} for nome, uso in itens],
        "fonte": "Lista curada resumida do programa Farmácia Popular (MS)",
        "nota": ("Leve receita válida e documento com CPF a uma farmácia "
                 "credenciada; a lista oficial completa muda por portaria."),
    }


SAFRA_MESES = {
    1: ("soja (início), milho 1ª safra, uva, manga",
        "milho safrinha (início), feijão das águas"),
    2: ("soja (pico), milho 1ª safra, arroz",
        "milho safrinha (pico), algodão"),
    3: ("soja, arroz, feijão das águas, cana (início no Centro-Sul)",
        "algodão, feijão da seca (início)"),
    4: ("soja (fim), cana-de-açúcar, laranja (início)",
        "trigo (Sul), feijão da seca"),
    5: ("café (início), cana, milho safrinha (início), laranja",
        "trigo, feijão de inverno (irrigado)"),
    6: ("café, cana, milho safrinha, algodão (início)",
        "feijão de inverno, hortaliças de inverno"),
    7: ("milho safrinha (pico), algodão, café, cana",
        "trigo (fim), morango"),
    8: ("algodão, cana, laranja, café (fim)",
        "soja (preparo; plantio a partir de setembro)"),
    9: ("cana, laranja, trigo (início no Sul)",
        "soja (início, após o vazio sanitário), milho 1ª safra"),
    10: ("trigo, cana (fim no Centro-Sul), feijão",
         "soja (pico), milho 1ª safra, arroz"),
    11: ("trigo (fim), feijão, uva (Vale do São Francisco)",
         "soja, milho, algodão (início)"),
    12: ("laranja (fim), feijão, manga",
         "soja (fim), milho 1ª safra, algodão"),
}


def safra_mes() -> dict:
    """Safra do mês: colheita e plantio típicos (curado, varia por região)."""
    mes = _hoje_br().month
    colheita, plantio = SAFRA_MESES[mes]
    nomes = ["janeiro", "fevereiro", "março", "abril", "maio", "junho",
             "julho", "agosto", "setembro", "outubro", "novembro",
             "dezembro"]
    return {
        "mes": nomes[mes - 1],
        "colheita": colheita,
        "plantio": plantio,
        "fonte": "Tabela curada de calendário agrícola brasileiro (Conab/MAPA)",
        "nota": "Calendário típico nacional — o clima e a região mudam as datas.",
    }


# ---------------------------------------------------------------- XKCD do dia
def xkcd() -> dict:
    d = buscar_json("https://xkcd.com/info.0.json")
    numero_tira = inteiro(d.get("num"), 1, 100000)
    titulo = texto(d.get("safe_title") or d.get("title"), 140)
    if numero_tira is None or not titulo:
        raise ValueError("XKCD fora do formato esperado")
    return {
        "numero": numero_tira,
        "titulo": titulo,
        "data": "%04d-%02d-%02d" % (
            inteiro(d.get("year"), 2000, 2100) or 0,
            inteiro(d.get("month"), 1, 12) or 0,
            inteiro(d.get("day"), 1, 31) or 0),
        "imagem": link_https(d.get("img"), ("xkcd.com",)),
        "texto_alternativo": texto(d.get("alt"), 300),
        "link": f"https://xkcd.com/{numero_tira}/",
        "fonte": "xkcd.com (tira mais recente)",
    }


# ---------------------------------------------------------------- marés (Open-Meteo Marine)
CAPITAIS_COSTEIRAS = [
    ("Belém (PA)", -1.46, -48.49), ("Fortaleza (CE)", -3.72, -38.51),
    ("Recife (PE)", -8.05, -34.88), ("Salvador (BA)", -12.97, -38.51),
    ("Rio de Janeiro (RJ)", -22.91, -43.17), ("Santos (SP)", -23.96, -46.33),
    ("Florianópolis (SC)", -27.60, -48.55),
]


def mares() -> list:
    """Próximas marés altas/baixas em capitais costeiras.

    Nível do mar horário do Open-Meteo Marine; alta/baixa = extremo
    local da curva. Estimativa de modelo — para navegação, vale a
    tábua oficial da Marinha (DHN).
    """
    agora = (datetime.now(timezone.utc) - timedelta(hours=3)).replace(tzinfo=None)
    resultado = []
    for nome, lat, lon in CAPITAIS_COSTEIRAS:
        try:
            d = buscar_json(
                "https://marine-api.open-meteo.com/v1/marine?"
                + urllib.parse.urlencode({
                    "latitude": lat, "longitude": lon,
                    "hourly": "sea_level_height_msl",
                    "forecast_days": 3,
                    "timezone": "America/Sao_Paulo"}), timeout=30)
            tempos = (d.get("hourly") or {}).get("time") or []
            niveis = (d.get("hourly") or {}).get(
                "sea_level_height_msl") or []
            eventos = []
            for i in range(1, min(len(tempos), len(niveis)) - 1):
                antes, atual, depois = niveis[i - 1], niveis[i], niveis[i + 1]
                if None in (antes, atual, depois):
                    continue
                # proeminência mínima evita "maré" de ruído do modelo
                tipo = ("alta" if atual - antes > 0.02
                        and atual - depois > 0.02 else
                        "baixa" if antes - atual > 0.02
                        and depois - atual > 0.02 else None)
                if not tipo:
                    continue
                quando = texto(tempos[i], 16)
                if not quando or not re.fullmatch(
                        r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", quando):
                    continue
                momento = datetime.strptime(quando, "%Y-%m-%dT%H:%M")
                if momento < agora - timedelta(hours=1):
                    continue
                nivel = numero(atual, -5, 10)
                if nivel is None:
                    continue
                if eventos:
                    anterior = datetime.strptime(
                        eventos[-1]["quando"], "%Y-%m-%dT%H:%M")
                    if (momento - anterior).total_seconds() < 3 * 3600:
                        continue
                    if eventos[-1]["tipo"] == tipo:
                        continue  # maré alterna alta/baixa
                eventos.append({"tipo": tipo, "quando": quando,
                                "nivel_m": round(nivel, 2)})
            if eventos:
                resultado.append({"local": nome, "eventos": eventos[:4]})
        except Exception as erro:
            print(f"aviso: marés {nome} falharam ({erro})")
    if not resultado:
        raise ValueError("nenhuma capital costeira respondeu")
    return resultado


# ---------------------------------------------------------------- espécie do dia (iNaturalist)
def especie_dia() -> dict:
    """Uma observação recente de espécie no Brasil, escolhida pelo dia."""
    d = buscar_json(
        "https://api.inaturalist.org/v1/observations?"
        + urllib.parse.urlencode({
            "place_id": 6878, "quality_grade": "research",
            "photos": "true", "per_page": 30,
            "order_by": "observed_on", "order": "desc",
            "locale": "pt-BR"}), timeout=30)
    candidatas = []
    for obs in d.get("results") or []:
        taxon = obs.get("taxon") or {}
        cientifico = texto(taxon.get("name"), 80)
        fotos = obs.get("photos") or []
        foto = link_https((fotos[0] or {}).get("url") if fotos else None,
                          ("inaturalist.org", "amazonaws.com"))
        if not cientifico or not foto:
            continue
        candidatas.append({
            "nome_popular": texto(taxon.get("preferred_common_name"), 80),
            "nome_cientifico": cientifico,
            "foto": foto.replace("/square.", "/medium."),
            "local": texto(obs.get("place_guess"), 100),
            "observada_em": texto(obs.get("observed_on"), 10),
            "link": link_https(obs.get("uri"), ("inaturalist.org",)),
        })
    if not candidatas:
        raise ValueError("iNaturalist sem observações aproveitáveis")
    com_popular = [c for c in candidatas if c["nome_popular"]]
    base = com_popular or candidatas
    escolhida = base[_hoje_br().toordinal() % len(base)]
    escolhida["fonte"] = ("iNaturalist — observação recente no Brasil "
                          "(grau de pesquisa)")
    return escolhida


def especies_ameacadas() -> dict:
    """Resumo das espécies ameaçadas do Brasil (curado, ICMBio/MMA)."""
    return {
        "categorias": [
            {"sigla": "CR", "nome": "Criticamente em perigo",
             "detalhe": "risco extremamente alto de extinção na natureza"},
            {"sigla": "EN", "nome": "Em perigo",
             "detalhe": "risco muito alto de extinção na natureza"},
            {"sigla": "VU", "nome": "Vulnerável",
             "detalhe": "risco alto de extinção na natureza"},
        ],
        "exemplos": [
            {"nome": "Ararinha-azul", "categoria": "CR"},
            {"nome": "Mico-leão-dourado", "categoria": "EN"},
            {"nome": "Boto-cor-de-rosa", "categoria": "EN"},
            {"nome": "Peixe-boi-marinho", "categoria": "EN"},
            {"nome": "Onça-pintada", "categoria": "VU"},
            {"nome": "Arara-azul-grande", "categoria": "VU"},
            {"nome": "Tamanduá-bandeira", "categoria": "VU"},
            {"nome": "Lobo-guará", "categoria": "VU"},
        ],
        "fonte": ("Resumo curado das listas oficiais de espécies "
                  "ameaçadas (ICMBio/MMA)"),
        "nota": ("Categorias da lista nacional; a lista completa tem "
                 "milhares de espécies e muda por portaria."),
    }


# ---------------------------------------------------------------- gelo marinho (NSIDC)
def _gelo_polo(polo: str) -> dict:
    url = (f"https://noaadata.apps.nsidc.org/NOAA/G02135/{polo}/daily/"
           f"data/{polo[0].upper()}_seaice_extent_daily_v4.0.csv")
    ultimo, ano_atras = None, {}
    for linha in linhas_fluxo(url, teto=10_000_000):
        partes = [p.strip() for p in linha.split(",")]
        if len(partes) < 4:
            continue
        ano = inteiro(partes[0], 1978, 2100)
        mes = inteiro(partes[1], 1, 12)
        dia = inteiro(partes[2], 1, 31)
        extensao = numero(partes[3], 0, 30)
        if None in (ano, mes, dia, extensao):
            continue
        ultimo = (ano, mes, dia, extensao)
        ano_atras[(ano, mes, dia)] = extensao
    if not ultimo:
        raise ValueError(f"NSIDC {polo} sem dados")
    ano, mes, dia, extensao = ultimo
    anterior = ano_atras.get((ano - 1, mes, dia))
    return {
        "data": f"{ano:04d}-{mes:02d}-{dia:02d}",
        "extensao_milhoes_km2": round(extensao, 2),
        "mesmo_dia_ano_anterior": (round(anterior, 2)
                                   if anterior is not None else None),
        "variacao_milhoes_km2": (round(extensao - anterior, 2)
                                 if anterior is not None else None),
    }


def gelo_marinho() -> dict:
    return {
        "artico": tentar("gelo ártico", lambda: _gelo_polo("north")),
        "antartica": tentar("gelo antártico", lambda: _gelo_polo("south")),
        "fonte": "NSIDC — extensão diária do gelo marinho (Sea Ice Index)",
    }


# ---------------------------------------------------------------- Oscar e bilheteria (Wikidata)
def _sparql(consulta: str) -> list:
    d = buscar_json("https://query.wikidata.org/sparql?"
                    + urllib.parse.urlencode(
                        {"query": consulta, "format": "json"}), timeout=45)
    return (d.get("results") or {}).get("bindings") or []


def oscar_bilheteria() -> dict:
    """Últimos vencedores de Melhor Filme + maiores bilheterias."""
    vencedores_por_filme = {}
    for item in _sparql(
            "SELECT ?filmeLabel ?ano ?bilheteria WHERE {"
            " ?filme wdt:P31 wd:Q11424; p:P166 ?premio."
            " ?premio ps:P166 wd:Q102427; pq:P585 ?quando."
            " BIND(YEAR(?quando) AS ?ano)"
            " OPTIONAL { ?filme wdt:P2142 ?bilheteria }"
            " SERVICE wikibase:label { bd:serviceParam"
            " wikibase:language 'pt,en'. } }"
            " ORDER BY DESC(?ano) LIMIT 60"):
        titulo = texto((item.get("filmeLabel") or {}).get("value"), 120)
        ano = inteiro((item.get("ano") or {}).get("value"), 1920, 2100)
        # vencedores recentes às vezes vêm sem rótulo pt/en no Wikidata
        titulo = {"Q123185887": "Anora",
                  "Q108839994": "Oppenheimer"}.get(titulo, titulo)
        if not titulo or ano is None or re.fullmatch(r"Q\d+", titulo):
            continue
        bilheteria = numero((item.get("bilheteria") or {}).get("value"),
                            0, 10**11)
        atual = vencedores_por_filme.get(titulo)
        if atual is None or (bilheteria or 0) > (atual["bilheteria_usd"] or 0):
            vencedores_por_filme[titulo] = {
                "filme": titulo, "ano_premio": ano,
                "bilheteria_usd": bilheteria}
    vencedores = sorted(vencedores_por_filme.values(),
                        key=lambda f: -f["ano_premio"])[:8]
    maiores, vistos = [], set()
    try:
        for item in _sparql(
                "SELECT ?filmeLabel ?ano ?bilheteria WHERE {"
                " ?filme wdt:P31 wd:Q11424; wdt:P2142 ?bilheteria;"
                " wdt:P577 ?data. BIND(YEAR(?data) AS ?ano)"
                " SERVICE wikibase:label { bd:serviceParam"
                " wikibase:language 'pt,en'. } }"
                " ORDER BY DESC(?bilheteria) LIMIT 30"):
            titulo = texto((item.get("filmeLabel") or {}).get("value"), 120)
            bilheteria = numero(
                (item.get("bilheteria") or {}).get("value"), 0, 10**11)
            if not titulo or bilheteria is None or titulo in vistos:
                continue
            vistos.add(titulo)
            maiores.append({
                "filme": titulo,
                "ano": inteiro((item.get("ano") or {}).get("value"),
                               1900, 2100),
                "bilheteria_usd": bilheteria})
            if len(maiores) >= 6:
                break
    except Exception as erro:
        print(f"aviso: bilheterias Wikidata falharam ({erro})")
    if not vencedores and not maiores:
        raise ValueError("Wikidata sem filmes aproveitáveis")
    return {"oscar_melhor_filme": vencedores,
            "maiores_bilheterias": maiores,
            "fonte": "Wikidata (Oscar de Melhor Filme e bilheteria mundial)"}


# ---------------------------------------------------------------- concursos (Querido Diário)
def concursos() -> list:
    """Editais de concurso recentes em diários oficiais municipais."""
    d = _com_retry(lambda: buscar_json(
        "https://api.queridodiario.ok.org.br/gazettes?"
        + urllib.parse.urlencode({
            "querystring": '"concurso público"', "size": 6,
            "sort_by": "descending_date", "excerpt_size": 220}),
        timeout=30), tentativas=2)
    lista = []
    for item in d.get("gazettes") or []:
        data = texto(item.get("date"), 10)
        municipio = texto(item.get("territory_name"), 80)
        if not data or not municipio \
                or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", data):
            continue
        trechos = item.get("excerpts") or []
        trecho = texto(re.sub(r"<[^>]+>", " ", trechos[0]), 240) \
            if trechos else None
        lista.append({
            "data": data, "municipio": municipio,
            "uf": texto(item.get("state_code"), 2),
            "trecho": trecho,
            "link": link_https(item.get("url"),
                               ("queridodiario.ok.org.br",)),
        })
        if len(lista) >= 6:
            break
    if not lista:
        raise ValueError("Querido Diário sem resultados aproveitáveis")
    return lista


# ---------------------------------------------------------------- licitações (PNCP)
def licitacoes() -> list:
    """Pregões eletrônicos publicados nos últimos dias (PNCP)."""
    hoje = _hoje_br()
    d = _com_retry(lambda: buscar_json(
        "https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao?"
        + urllib.parse.urlencode({
            "dataInicial": (hoje - timedelta(days=7)).strftime("%Y%m%d"),
            "dataFinal": hoje.strftime("%Y%m%d"),
            "codigoModalidadeContratacao": 6,
            "pagina": 1, "tamanhoPagina": 10}), timeout=45),
        tentativas=3)
    lista = []
    for item in d.get("data") or []:
        objeto = texto(item.get("objetoCompra"), 200)
        orgao = texto((item.get("orgaoEntidade") or {}).get("razaoSocial"),
                      100)
        if not objeto or not orgao:
            continue
        lista.append({
            "objeto": objeto,
            "orgao": orgao,
            "uf": texto((item.get("unidadeOrgao") or {}).get("ufSigla"), 2),
            "valor_estimado": (v if (v := numero(
                item.get("valorTotalEstimado"), 0, 10**12)) else None),
            "encerramento": texto(item.get("dataEncerramentoProposta"), 19),
            "publicado_em": texto(item.get("dataPublicacaoPncp"), 19),
        })
        if len(lista) >= 8:
            break
    if not lista:
        raise ValueError("PNCP sem licitações aproveitáveis")
    return lista


# ---------------------------------------------------------------- contas de prefeituras (SICONFI)
CAPITAIS_SICONFI = [
    ("São Paulo (SP)", 3550308), ("Rio de Janeiro (RJ)", 3304557),
    ("Brasília (DF)", 5300108), ("Salvador (BA)", 2927408),
    ("Fortaleza (CE)", 2304400),
]


def _contas_capital(codigo_ibge: int, preferencia=None):
    hoje = _hoje_br()
    tentativas = [(hoje.year, range(6, 0, -1)),
                  (hoje.year - 1, (6, 5))]
    if preferencia:  # bimestre já achado em outra capital: tenta 1º
        tentativas.insert(0, (preferencia[0], (preferencia[1],)))
    for ano, periodos in tentativas:
        for periodo in periodos:
            try:
                d = buscar_json(
                    "https://apidatalake.tesouro.gov.br/ords/siconfi/tt/"
                    "rreo?" + urllib.parse.urlencode({
                        "an_exercicio": ano, "nr_periodo": periodo,
                        "co_tipo_demonstrativo": "RREO",
                        "no_anexo": "RREO-Anexo 01",
                        "id_ente": codigo_ibge}), timeout=30)
            except Exception:
                continue
            receitas = despesas = None
            for item in d.get("items") or []:
                valor = numero(item.get("valor"), 0, 10**13)
                if valor is None:
                    continue
                if item.get("cod_conta") == \
                        "ReceitasExcetoIntraOrcamentarias" \
                        and item.get("coluna") == "Até o Bimestre (c)":
                    receitas = valor
                if item.get("cod_conta") == \
                        "DespesasExcetoIntraOrcamentarias" \
                        and item.get("coluna") == \
                        "DESPESAS LIQUIDADAS ATÉ O BIMESTRE (h)":
                    despesas = valor
            if receitas is not None and despesas is not None:
                return {"ano": ano, "bimestre": periodo,
                        "receitas_ate_bimestre": receitas,
                        "despesas_liquidadas_ate_bimestre": despesas}
    return None


def contas_prefeitura() -> dict:
    """Receitas x despesas liquidadas das maiores capitais (SICONFI).

    Sem código IBGE salvo do usuário no robô, o resumo é das maiores
    capitais; cada uma com o bimestre mais recente que ela publicou.
    """
    capitais, preferencia = [], None
    for nome, codigo in CAPITAIS_SICONFI:
        contas = tentar(
            f"SICONFI {nome}",
            lambda c=codigo, pref=preferencia: _contas_capital(c, pref))
        if contas:
            preferencia = (contas["ano"], contas["bimestre"])
            capitais.append({"capital": nome, "codigo_ibge": codigo,
                             **contas})
    if not capitais:
        raise ValueError("SICONFI sem capitais aproveitáveis")
    return {
        "capitais": capitais,
        "fonte": "SICONFI/Tesouro Nacional — RREO Anexo 01 (balanço orçamentário)",
        "nota": ("Receitas realizadas e despesas liquidadas acumuladas "
                 "até o bimestre indicado, por capital."),
    }


def seguranca() -> dict:
    """Série resumida de homicídios no Brasil (curado, Atlas)."""
    return {
        "serie": [
            {"ano": 2017, "taxa_100mil": 31.8},
            {"ano": 2019, "taxa_100mil": 21.7},
            {"ano": 2023, "taxa_100mil": 21.2},
        ],
        "homicidios_2023": 45747,
        "fonte": ("Resumo curado do Atlas da Violência 2025 "
                  "(Ipea/Fórum Brasileiro de Segurança Pública)"),
        "nota": ("Taxa nacional; a do seu município pode ser bem "
                 "diferente — o Atlas traz o recorte por cidade."),
    }


def pedagios_acidentes() -> dict:
    """Acidentes nas rodovias federais (PRF) + pedágios ANTT (curado)."""
    return {
        "prf": [
            {"ano": 2024, "sinistros": 73201, "mortes": 6163,
             "feridos": 84587},
            {"ano": 2025, "sinistros": 72483, "mortes": 6044,
             "feridos": 83483},
        ],
        "pedagios": ("Nas rodovias federais concedidas, a tarifa de "
                     "pedágio varia por praça e categoria do veículo; "
                     "a ANTT publica as tarifas vigentes de cada "
                     "concessão."),
        "fonte": ("Resumo curado do balanço estatístico da PRF; "
                  "pedágios: ANTT"),
        "nota": "Sinistros só nas rodovias federais fiscalizadas pela PRF.",
    }


def ncm_importacao() -> dict:
    """NCM e custo de importação: impostos típicos (curado, resumido)."""
    return {
        "impostos": [
            {"nome": "Imposto de Importação (II)",
             "aliquota": "0% a 35% conforme o NCM (média perto de 11%)"},
            {"nome": "IPI", "aliquota": "varia por produto (0% a 30%+)"},
            {"nome": "PIS/Cofins-Importação",
             "aliquota": "2,1% + 9,65% (regra geral)"},
            {"nome": "ICMS", "aliquota": "17% a 20% conforme o estado"},
            {"nome": "Taxa Siscomex",
             "aliquota": "valor fixo por declaração de importação"},
            {"nome": "AFRMM (marítimo)",
             "aliquota": "8% sobre o frete internacional"},
        ],
        "exemplos_ncm": [
            {"capitulo": "85", "produto": "eletrônicos e celulares",
             "ii_tipico": "até 16%"},
            {"capitulo": "84", "produto": "máquinas e computadores",
             "ii_tipico": "0% a 14%"},
            {"capitulo": "87", "produto": "veículos e peças",
             "ii_tipico": "até 35%"},
            {"capitulo": "61/62", "produto": "roupas e vestuário",
             "ii_tipico": "até 35%"},
            {"capitulo": "33", "produto": "cosméticos e perfumes",
             "ii_tipico": "até 16%"},
            {"capitulo": "95", "produto": "brinquedos e jogos",
             "ii_tipico": "até 20%"},
        ],
        "compras_internacionais": (
            "Em compras de até US$ 50 pelo Remessa Conforme, o imposto "
            "de importação é de 20%, mais o ICMS do estado."),
        "fonte": "Tabela curada resumida (TIPI/Receita Federal)",
        "nota": ("Estimativa: a alíquota exata depende do NCM de 8 "
                 "dígitos do produto — confira na TIPI antes de importar."),
    }


# ---------------------------------------------------------------- foto do dia (Picsum)
def foto_dia() -> dict:
    """Foto do dia do Lorem Picsum, escolhida deterministicamente."""
    base = _hoje_br().toordinal()
    for tentativa in range(6):
        foto_id = (base + tentativa) % 1084
        try:
            d = buscar_json(f"https://picsum.photos/id/{foto_id}/info",
                            timeout=20)
        except Exception:
            continue
        autor = texto(d.get("author"), 80)
        if not autor:
            continue
        return {
            "id": foto_id,
            "autor": autor,
            "imagem": f"https://picsum.photos/id/{foto_id}/800/500",
            "pagina": link_https(d.get("url"), ("unsplash.com",)),
            "fonte": "Lorem Picsum (foto do Unsplash)",
        }
    raise ValueError("Picsum sem foto aproveitável")


def main() -> None:
    comeco = time.monotonic()
    saida = {
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
        "fonte": ("Frankfurter (cotações) + BBC Brasil (manchetes) + "
                  "NASA/JPL (asteroides) + Open Notify (pessoas no espaço) + "
                  "Mega-Sena (API pública) + NOAA (CO2) + Deezer (músicas) + "
                  "Jikan (animes) + Jolpica-F1 (Fórmula 1) + "
                  "Dicionário Aberto (palavra do dia) + Yahoo Finance "
                  "(bolsas) + ANP (combustíveis) + loterias (API pública) + "
                  "INMET (alertas) + INPE (queimadas) + CelesTrak/AMSAT "
                  "(satélites) + NASA Exoplanet Archive (exoplaneta) + "
                  "NASA/JPL SBDB (cometas) + Smithsonian GVP (vulcões) + "
                  "ONU WPP 2024 (população, estimativa) + FreeToGame "
                  "(jogos grátis) + ANEEL (bandeira) + Launch Library 2 "
                  "(lançamentos) + NASA APOD + Tesouro Transparente "
                  "(Tesouro Direto) + DIEESE/Conab (cesta básica) + ANP "
                  "(botijão) + ONS (reservatórios) + XKCD + Open-Meteo "
                  "Marine (marés) + iNaturalist (espécie do dia) + NSIDC "
                  "(gelo) + Wikidata (Oscar/bilheteria) + Querido Diário "
                  "(concursos) + PNCP (licitações) + SICONFI (prefeituras) "
                  "+ Picsum (foto do dia) + tabelas curadas rotuladas "
                  "(ENEM/vacinas/Farmácia Popular/safra/espécies "
                  "ameaçadas/segurança/PRF/NCM)"),
        "cotacoes": tentar("cotações", cotacoes),
        "noticias": tentar("notícias", noticias, []),
        "asteroides": tentar("asteroides", asteroides, []),
        "pessoas_espaco": tentar("pessoas no espaço", pessoas_no_espaco),
        "megasena": tentar("mega-sena", megasena),
        "co2": tentar("CO2", co2),
        "musicas": tentar("músicas", musicas, []),
        "animes": tentar("animes", animes, []),
        "formula1": tentar("fórmula 1", formula1),
        "palavra_dia": tentar("palavra do dia", palavra_dia),
        "bolsas": tentar("bolsas", bolsas, []),
        "combustiveis": tentar("combustíveis", combustiveis),
        "loterias": tentar("loterias", loterias),
        "alertas_inmet": tentar("alertas INMET", alertas_inmet),
        "queimadas": tentar("queimadas", queimadas),
        "satelites": tentar("satélites", satelites),
        "exoplaneta": tentar("exoplaneta", exoplaneta),
        "cometas": tentar("cometas", cometas, []),
        "vulcoes": tentar("vulcões", vulcoes, []),
        "populacao": tentar("população", populacao),
        "jogos_gratis": tentar("jogos grátis", jogos_gratis, []),
        "bandeira_tarifaria": tentar("bandeira tarifária",
                                     bandeira_tarifaria),
        "lancamentos": tentar("lançamentos", lancamentos, []),
        "apod": tentar("APOD", apod),
        "tesouro_direto": tentar("Tesouro Direto", tesouro_direto),
        "cesta_basica": tentar("cesta básica", cesta_basica),
        "botijao_gas": tentar("botijão de gás", botijao_gas),
        "reservatorios": tentar("reservatórios", reservatorios),
        "enem_sisu_prouni": tentar("ENEM/SISU/ProUni", enem_sisu_prouni),
        "vacinas": tentar("vacinas", vacinas),
        "farmacia_popular": tentar("Farmácia Popular", farmacia_popular),
        "safra_mes": tentar("safra do mês", safra_mes),
        "xkcd": tentar("XKCD", xkcd),
        "mares": tentar("marés", mares, []),
        "especie_dia": tentar("espécie do dia", especie_dia),
        "especies_ameacadas": tentar("espécies ameaçadas",
                                     especies_ameacadas),
        "gelo_marinho": tentar("gelo marinho", gelo_marinho),
        "oscar_bilheteria": tentar("Oscar/bilheteria", oscar_bilheteria),
        "concursos": tentar("concursos", concursos, []),
        "licitacoes": tentar("licitações", licitacoes, []),
        "contas_prefeitura": tentar("contas prefeitura",
                                    contas_prefeitura),
        "seguranca": tentar("segurança", seguranca),
        "pedagios_acidentes": tentar("pedágios/acidentes",
                                     pedagios_acidentes),
        "ncm_importacao": tentar("NCM/importação", ncm_importacao),
        "foto_dia": tentar("foto do dia", foto_dia),
    }

    destino = Path(__file__).resolve().parent.parent / "dados.json"
    destino.write_text(
        json.dumps(saida, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    resumo = {k: (len(v) if isinstance(v, list) else type(v).__name__)
              for k, v in saida.items()}
    print(f"dados.json atualizado em {time.monotonic() - comeco:.1f}s: "
          f"{resumo}")


if __name__ == "__main__":
    main()
