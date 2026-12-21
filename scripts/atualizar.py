#!/usr/bin/env python3
"""Busca cotações públicas e grava dados.json.

Roda sozinho todo dia pelo GitHub Actions
(.github/workflows/atualizar.yml). Sem chave de API, sem custo.
"""
import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

URL = "https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL,EUR,GBP"


def main() -> None:
    with urllib.request.urlopen(URL, timeout=30) as resposta:
        dados = json.load(resposta)

    taxas = dados["rates"]
    brl = taxas["BRL"]
    saida = {
        "atualizado_em": datetime.now(timezone.utc).isoformat(),
        "fonte": "Frankfurter (taxas de referência)",
        "cotacoes": {
            "usd": round(brl, 4),
            "eur": round(brl / taxas["EUR"], 4),
            "gbp": round(brl / taxas["GBP"], 4),
        },
    }

    destino = Path(__file__).resolve().parent.parent / "dados.json"
    destino.write_text(
        json.dumps(saida, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"dados.json atualizado: {saida}")


if __name__ == "__main__":
    main()
