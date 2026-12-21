# Painel do Cifra

Um painel pessoal que se atualiza sozinho, feito com o Muse.

## O que tem aqui

- `index.html` — a página do painel (hora, data, dólar, euro, libra,
  clima da sua localização e frase do dia). As cotações são buscadas
  ao vivo quando a página abre.
- `scripts/atualizar.py` — o robô que busca as cotações e grava
  `dados.json`.
- `.github/workflows/atualizar.yml` — agenda o robô para rodar todo
  dia às 09:00 (horário de Brasília), de graça, no GitHub Actions.
- `dados.json` — o resultado da última atualização automática.

## Como ver o painel

Este repositório é privado, então o GitHub não publica a página
automaticamente no plano gratuito. Para publicar de graça no
GitHub Pages, basta criar um repositório público e copiar estes
arquivos para lá — ou pedir ao Muse para cuidar disso.

Enquanto isso, abrir o `index.html` em qualquer navegador já
mostra o painel funcionando.
