#!/usr/bin/env python3
"""Busca cotações e manchetes públicas e grava dados.json.

Roda sozinho todo dia pelo GitHub Actions
(.github/workflows/atualizar.yml). Sem chave de API, sem custo.
"""
import json
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

URL_COTACOES = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP"
URL_NOTICIAS = "https://feeds.bbci.co.uk/portuguese/rss.xml"
CABECALHO = {"User-Agent": "PainelDoCifra/1.0 (github.com/CrowAres/primeiro-teste)"}


def buscar_json(url: str) -> dict:
    pedido = urllib.request.Request(url, headers=CABECALHO)
    with urllib.request.urlopen(pedido, timeout=30) as resposta:
        return json.load(resposta)


def buscar_noticias(limite: int = 6) -> list:
    """Manchetes da BBC Brasil via RSS. Se falhar, devolve lista vazia."""
    try:
        pedido = urllib.request.Request(URL_NOTICIAS, headers=CABECALHO)
        with urllib.request.urlopen(pedido, timeout=30) as resposta:
            raiz = ET.fromstring(resposta.read())
        noticias = []
        for item in raiz.iter("item"):
            titulo = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            if titulo and link:
                noticias.append({"titulo": titulo, "link": link, "fonte": "BBC Brasil"})
            if len(noticias) >= limite:
                break
        return noticias
    except Exception as erro:  # notícias são um bônus, nunca derrubam o robô
        print(f"aviso: não consegui buscar notícias ({erro})")
        return []


def main() -> None:
    dados = buscar_json(URL_COTACOES)
    taxas = dados["rates"]
    brl = taxas["BRL"]
    saida = {
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
        "fonte": "Frankfurter (taxas de referência) + BBC Brasil (manchetes)",
        "cotacoes": {
            "usd": round(brl, 4),
            "eur": round(brl / taxas["EUR"], 4),
            "gbp": round(brl / taxas["GBP"], 4),
        },
        "noticias": buscar_noticias(),
    }

    destino = Path(__file__).resolve().parent.parent / "dados.json"
    destino.write_text(
        json.dumps(saida, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"dados.json atualizado: {saida}")


if __name__ == "__main__":
    main()
