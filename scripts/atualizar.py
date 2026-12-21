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
                  "(jogos grátis)"),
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
