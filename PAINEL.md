# Painel do Cifra

Um painel pessoal que se atualiza sozinho, feito com o Muse.

## O que tem aqui

- `index.html` — a página do painel (hora, data, dólar, euro, libra,
  clima da sua localização e frase do dia). As cotações são buscadas
  ao vivo toda vez que a página abre, então estão sempre atuais.
- `scripts/atualizar.py` — um robô que busca as cotações e grava
  `dados.json`.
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
