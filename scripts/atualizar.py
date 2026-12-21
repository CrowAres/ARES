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
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

CABECALHO = {"User-Agent": "AresPanel/1.0 (github.com/CrowAres/primeiro-teste)"}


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


def main() -> None:
    saida = {
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
        "fonte": ("Frankfurter (cotações) + BBC Brasil (manchetes) + "
                  "NASA/JPL (asteroides) + Open Notify (pessoas no espaço) + "
                  "Mega-Sena (API pública) + NOAA (CO2) + Deezer (músicas) + "
                  "Jikan (animes) + Jolpica-F1 (Fórmula 1)"),
        "cotacoes": tentar("cotações", cotacoes),
        "noticias": tentar("notícias", noticias, []),
        "asteroides": tentar("asteroides", asteroides, []),
        "pessoas_espaco": tentar("pessoas no espaço", pessoas_no_espaco),
        "megasena": tentar("mega-sena", megasena),
        "co2": tentar("CO2", co2),
        "musicas": tentar("músicas", musicas, []),
        "animes": tentar("animes", animes, []),
        "formula1": tentar("fórmula 1", formula1),
    }

    destino = Path(__file__).resolve().parent.parent / "dados.json"
    destino.write_text(
        json.dumps(saida, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    resumo = {k: (len(v) if isinstance(v, list) else type(v).__name__)
              for k, v in saida.items()}
    print(f"dados.json atualizado: {resumo}")


if __name__ == "__main__":
    main()
