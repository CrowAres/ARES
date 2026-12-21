# Ares

Um painel pessoal que se atualiza sozinho, feito com o Muse.

## O que tem aqui

- `index.html` — a página do Ares, organizada em categorias (Agora,
  Dinheiro, Brasil, Céu e clima, Espaço, Cultura, Curiosidades ao vivo
  e Utilidades). Quase tudo é buscado ao vivo quando a página abre.
- `logo.png` — a logo do cabeçalho; `icon-192.png`/`icon-512.png` são
  os ícones do app instalável (PWA), gerados da mesma arte.
- `manifest.webmanifest` + `sw.js` — fazem o Ares instalável como app
  e capaz de abrir offline com os últimos dados salvos.
- `scripts/atualizar.py` — o robô diário: cotações, manchetes,
  asteroides, pessoas no espaço, Mega-Sena, CO2, músicas, animes e
  Fórmula 1. Cada fonte falha sozinha sem derrubar as outras.
- `dados.json` — o resultado da última atualização do robô.

## Robô diário (opcional, pendente)

O GitHub não deixa o Muse instalar o agendamento automático
(GitHub Actions) por esta conexão. Para ligar o robô que roda todo
dia às 09:00 (horário de Brasília), o dono do repositório cria o
arquivo `.github/workflows/atualizar.yml` com este conteúdo:

```yaml
name: Atualizar painel
on:
  schedule:
    - cron: "0 12 * * *"
  workflow_dispatch:
permissions:
  contents: write
jobs:
  atualizar:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Buscar cotações e gravar dados.json
        run: python3 scripts/atualizar.py
      - name: Salvar no repositório se algo mudou
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add dados.json
          if git diff --cached --quiet; then
            echo "Nada mudou hoje."
          else
            git commit -m "Atualiza dados do painel automaticamente"
            git push
          fi
```

## Como ver o painel

Este repositório é privado, então o GitHub não publica a página
automaticamente no plano gratuito. Para publicar de graça no
GitHub Pages, basta criar um repositório público e copiar estes
arquivos para lá — ou pedir ao Muse para cuidar disso.

Enquanto isso, abrir o `index.html` em qualquer navegador já
mostra o painel funcionando.
