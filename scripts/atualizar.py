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
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

CABECALHO = {"User-Agent": "AresPanel/1.0 (github.com/CrowAres/primeiro-teste)"}


def buscar(url: str, timeout: int = 30) -> bytes:
    pedido = urllib.request.Request(url, headers=CABECALHO)
    with urllib.request.urlopen(pedido, timeout=timeout) as resposta:
        return resposta.read()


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
    brl = taxas["BRL"]
    return {
        "usd": round(brl, 4),
        "eur": round(brl / taxas["EUR"], 4),
        "gbp": round(brl / taxas["GBP"], 4),
    }


# ---------------------------------------------------------------- notícias
def noticias(limite: int = 6) -> list:
    raiz = ET.fromstring(buscar("https://feeds.bbci.co.uk/portuguese/rss.xml"))
    lista = []
    for item in raiz.iter("item"):
        titulo = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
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
    for linha in dados.get("data", []):
        dist_au = float(linha[idx["dist"]])
        lista.append({
            "nome": linha[idx["des"]],
            "quando": linha[idx["cd"]],  # ex.: 2026-Dec-21 09:21 (UTC)
            "distancias_lua": round(dist_au / 0.00257, 1),
            "velocidade_km_s": round(float(linha[idx["v_rel"]]), 1),
        })
    return lista


# ---------------------------------------------------------------- pessoas no espaço
def pessoas_no_espaco() -> dict:
    dados = buscar_json("http://api.open-notify.org/astros.json")
    pessoas = [{"nome": p["name"], "nave": p["craft"]}
               for p in dados.get("people", [])]
    return {"total": dados.get("number", len(pessoas)), "pessoas": pessoas}


# ---------------------------------------------------------------- mega-sena
def megasena() -> dict:
    d = buscar_json("https://loteriascaixa-api.herokuapp.com/api/megasena/latest")
    return {
        "concurso": d.get("concurso"),
        "data": d.get("data"),
        "dezenas": d.get("dezenas", []),
        "acumulou": bool(d.get("acumulou")),
        "proximo_concurso": d.get("proximoConcurso"),
        "data_proximo": d.get("dataProximoConcurso"),
        "premio_estimado": d.get("valorEstimadoProximoConcurso"),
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
        if ppm > 0:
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
    return [{
        "titulo": t.get("title"),
        "artista": (t.get("artist") or {}).get("name"),
        "capa": (t.get("album") or {}).get("cover_small"),
        "previa": t.get("preview"),
        "link": t.get("link"),
    } for t in d.get("data", [])]


# ---------------------------------------------------------------- animes (Jikan)
def animes() -> list:
    d = buscar_json("https://api.jikan.moe/v4/seasons/now?limit=8&sfw=true",
                    timeout=45)
    lista = []
    for a in d.get("data", []):
        imagens = (a.get("images") or {}).get("jpg") or {}
        lista.append({
            "titulo": a.get("title"),
            "nota": a.get("score"),
            "capa": imagens.get("image_url"),
            "link": a.get("url"),
            "episodios": a.get("episodes"),
        })
    return lista


# ---------------------------------------------------------------- Fórmula 1
def formula1() -> dict:
    resultado = {"proxima": None, "lideres": []}
    d = buscar_json("https://api.jolpi.ca/ergast/f1/current/next.json")
    corridas = d["MRData"]["RaceTable"]["Races"]
    if corridas:
        r = corridas[0]
        resultado["proxima"] = {
            "nome": r.get("raceName"),
            "circuito": (r.get("Circuit") or {}).get("circuitName"),
            "cidade": ((r.get("Circuit") or {}).get("Location") or {}).get("locality"),
            "data": r.get("date"),
            "hora_utc": r.get("time"),
        }
    d = buscar_json("https://api.jolpi.ca/ergast/f1/current/driverstandings.json")
    listas = d["MRData"]["StandingsTable"]["StandingsLists"]
    if listas:
        for p in listas[0].get("DriverStandings", [])[:5]:
            piloto = p.get("Driver") or {}
            resultado["lideres"].append({
                "posicao": p.get("position"),
                "piloto": f"{piloto.get('givenName', '')} {piloto.get('familyName', '')}".strip(),
                "pontos": p.get("points"),
                "vitorias": p.get("wins"),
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
