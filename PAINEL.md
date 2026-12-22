# Ares

Um painel pessoal que se atualiza sozinho, feito com o Muse.
Quem abre o link no navegador vê só a tela de baixar; o conteúdo
completo aparece dentro do aplicativo instalado (PWA).

## O que tem aqui

- `index.html` — a estrutura da página do Ares (categorias Agora,
  Dinheiro, Brasil, Céu e clima, Espaço, Cultura, Curiosidades ao vivo
  e Utilidades), sem script nem estilo embutidos: `estilo.css` é o
  visual, `inicio.js` decide app/site e pede as fontes só na tela de
  baixar, `porta.js` cuida da tela de baixar e só busca o `app.js`
  dentro do app instalado. Quase tudo é buscado ao vivo quando o app
  abre. Proteções: dados de fora são "limpos" antes de aparecer
  (anti-XSS), links só http/https, política de segurança (CSP) com
  lista fechada de serviços e sem `'unsafe-inline'` de script/estilo,
  e nada de dados é buscado na tela de baixar. A foto da NASA e a
  câmera EPIC vêm pelo relay próprio (`worker/ares-relay.js`, rotas
  `/nasa-foto` e `/epic`, com cache) — nenhuma chave de API no
  aparelho.
- `astronomy.browser.min.js` (Astronomy Engine 2.1.19) e
  `qrcode.min.js` (QRCode.js 1.0.0) — bibliotecas embutidas no
  próprio repositório, sem depender de CDN de terceiros.
- `logo.png` / `logo-suave.png` — a logo; `icon-192.png`/`icon-512.png`
  são os ícones do app instalável (PWA), gerados da mesma arte.
- `manifest.webmanifest` + `sw.js` — fazem o Ares instalável como app
  e capaz de abrir offline com os últimos dados salvos. O service
  worker só guarda respostas OK e trata fontes como "rede primeiro".
- `scripts/atualizar.py` — o robô diário: cotações, manchetes,
  asteroides, pessoas no espaço, Mega-Sena, CO2, músicas, animes e
  Fórmula 1. Cada fonte falha sozinha sem derrubar as outras, e tudo
  que entra é validado (tipo, tamanho e domínio dos links) antes de
  gravar.
- `dados.json` — o resultado da última atualização do robô.
- `.github/workflows/atualizar.yml` — o agendamento do robô (abaixo).

## Robô diário: atualizar o arquivo do agendamento

O robô já está ligado. A versão nova do arquivo
`.github/workflows/atualizar.yml` (nesta pasta) traz três melhorias de
segurança: a ação de checkout fixada pelo código completo do commit
(ninguém troca o que roda), limite de 10 minutos por execução e trava
contra duas execuções ao mesmo tempo. O Muse não consegue instalar
esse arquivo pela conexão, então a troca é manual, uma vez só:

1. Abra o repositório no GitHub e entre em
   `.github/workflows/atualizar.yml`.
2. Clique no lápis (editar), apague tudo e cole o conteúdo novo
   inteiro (peça ao Muse para mostrar o arquivo, se precisar).
3. Clique em **Commit changes** para salvar.
4. Para testar: aba **Actions** → **Atualizar painel** →
   **Run workflow**. Se terminar verde, está tudo certo.

## Segurança da conta do GitHub (manual, uma vez só)

A conta do GitHub é a chave-mestra do Ares: quem entrar nela pode
trocar o site inteiro. Estas configurações só o dono da conta pode
fazer; levam poucos minutos no total:

1. **Verificação em duas etapas (2FA) ou passkey** — o item mais
   importante. Foto de perfil (canto superior direito) → **Settings**
   → **Password and authentication** → **Enable two-factor
   authentication** (ou **Add a passkey**). Guarde os códigos de
   recuperação fora do celular (papel ou gerenciador de senhas).
2. **E-mail de commit privado** — **Settings** → **Emails** → marque
   **Keep my email addresses private** e **Block command line pushes
   that expose my email**. Assim seu e-mail pessoal não aparece no
   histórico público.
3. **Alertas de segredo e dependências** — no repositório:
   **Settings** → **Advanced Security** (ou **Code security**) →
   ligue **Secret scanning**, **Push protection** e **Dependabot
   alerts**; em **Dependabot** ative também as atualizações de
   versão para `github-actions`.
4. **Proteger a branch principal sem quebrar o robô** — no
   repositório: **Settings** → **Branches** → **Add branch ruleset**
   (ou regra clássica) para `main`, ligando só **Block force pushes**
   e **Restrict deletions**. Não exija pull request/revisão: isso
   quebraria o robô, que grava o `dados.json` direto.
5. **Revisar sessões e aplicativos autorizados** — **Settings** →
   **Sessions** (encerre o que não reconhecer) e **Applications**
   (revogue o que não usa mais; confira se a conexão do Muse está
   restrita a este repositório).
6. **Permissão padrão do Actions somente leitura** — no repositório:
   **Settings** → **Actions** → **General** → **Workflow permissions**
   → **Read repository contents permission**. O robô continua
   funcionando porque o arquivo dele pede a permissão de escrita
   explicitamente.

Regra de ouro: nunca coloque nada privado no painel (notas, endereços,
senhas, chaves). O site é público por desenho; a tela de baixar é a
vitrine, não um cofre.
