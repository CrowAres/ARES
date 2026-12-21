/* Catálogo de busca do Ares — arquivo preguiçoso: só baixa quando a
   busca é aberta pela primeira vez (ver abrirBusca no index.html).
   Formato de cada entrada: [título do card, aba, sinônimos].
   O título tem de ser EXATAMENTE o texto do .label do card, porque a
   navegação encontra o card por esse texto. Módulos extra registram os
   cards deles em tempo de execução com
   window.AresCatalogo.registrar([{ titulo, aba, sinonimos }])
   — não precisam editar este arquivo. */
window.AresCatalogoBase = [
 [
  "Hora",
  "agora",
  "relogio agora data hoje"
 ],
 [
  "Próximo feriado",
  "agora",
  "feriados folga calendario"
 ],
 [
  "Lua hoje",
  "agora",
  "lua fase cheia nova crescente minguante"
 ],
 [
  "Estação do ano",
  "agora",
  "verao inverno outono primavera solsticio equinocio"
 ],
 [
  "Ano em progresso",
  "agora",
  "ano porcentagem dias"
 ],
 [
  "Lua detalhada — distância da Terra",
  "agora",
  "lua distancia km"
 ],
 [
  "Palavra do dia",
  "agora",
  "dicionario vocabulario"
 ],
 [
  "Aniversários de hoje",
  "agora",
  "famosos nasceram"
 ],
 [
  "Dólar",
  "dinheiro",
  "dolar usd cambio moeda americana"
 ],
 [
  "Euro",
  "dinheiro",
  "eur cambio moeda"
 ],
 [
  "Libra",
  "dinheiro",
  "gbp cambio moeda inglesa"
 ],
 [
  "Dólar nos últimos 30 dias",
  "dinheiro",
  "dolar grafico historico usd"
 ],
 [
  "Bitcoin",
  "dinheiro",
  "btc cripto criptomoeda"
 ],
 [
  "Ethereum",
  "dinheiro",
  "eth cripto criptomoeda"
 ],
 [
  "Medo e Ganância · cripto",
  "dinheiro",
  "fear greed humor mercado"
 ],
 [
  "Cripto ao vivo — segundo a segundo",
  "dinheiro",
  "btc eth preco tempo real websocket"
 ],
 [
  "Top 10 criptos",
  "dinheiro",
  "ranking criptomoedas market cap"
 ],
 [
  "Selic",
  "dinheiro",
  "juros taxa basica banco central"
 ],
 [
  "IPCA",
  "dinheiro",
  "inflacao precos"
 ],
 [
  "CDI",
  "dinheiro",
  "juros investimento renda fixa"
 ],
 [
  "Ouro",
  "dinheiro",
  "metal grama xau"
 ],
 [
  "Prata",
  "dinheiro",
  "metal grama xag"
 ],
 [
  "Conversor rápido",
  "dinheiro",
  "converter moeda cambio real dolar euro"
 ],
 [
  "Simulador de juros compostos",
  "dinheiro",
  "investimento poupanca guardar rendimento"
 ],
 [
  "Ibovespa e bolsas do mundo",
  "dinheiro",
  "bolsa acoes indice b3 nasdaq sp500"
 ],
 [
  "Ações favoritas",
  "dinheiro",
  "bolsa b3 papeis cotacao"
 ],
 [
  "Boletim Focus · o que o mercado espera",
  "dinheiro",
  "expectativas inflacao selic pib"
 ],
 [
  "Poupança x CDI",
  "dinheiro",
  "investimento rendimento comparar"
 ],
 [
  "Salário mínimo no tempo",
  "dinheiro",
  "salario historico reajuste"
 ],
 [
  "Combustíveis · preço médio nacional",
  "dinheiro",
  "gasolina etanol diesel preco"
 ],
 [
  "Tabela FIPE · quanto vale o carro",
  "dinheiro",
  "carro veiculo preco fipe"
 ],
 [
  "Mega-Sena",
  "brasil",
  "loteria sorteio dezenas caixa"
 ],
 [
  "Futebol de hoje",
  "brasil",
  "jogos partidas brasileirao placar"
 ],
 [
  "Fórmula 1",
  "brasil",
  "f1 corrida gp automobilismo"
 ],
 [
  "Alerta de dengue",
  "brasil",
  "dengue mosquito saude aedes"
 ],
 [
  "Consulta de CEP",
  "brasil",
  "cep endereco rua bairro correios"
 ],
 [
  "Manchetes do Brasil",
  "brasil",
  "noticias jornal manchetes"
 ],
 [
  "Consulta de CNPJ",
  "brasil",
  "cnpj empresa receita"
 ],
 [
  "De onde é este DDD?",
  "brasil",
  "ddd telefone area cidade"
 ],
 [
  "Dias úteis restantes",
  "brasil",
  "dias uteis ano trabalho"
 ],
 [
  "Bancos e Pix — códigos",
  "brasil",
  "banco pix codigo ispb transferencia"
 ],
 [
  "Câmara dos Deputados — proposições recentes",
  "brasil",
  "deputados congresso leis projetos"
 ],
 [
  "Senado — matérias recentes",
  "brasil",
  "senadores congresso leis"
 ],
 [
  "Sua cidade em números",
  "brasil",
  "cidade municipio populacao ibge"
 ],
 [
  "Lotofácil",
  "brasil",
  "loteria sorteio caixa"
 ],
 [
  "Quina",
  "brasil",
  "loteria sorteio caixa"
 ],
 [
  "Timemania",
  "brasil",
  "loteria sorteio caixa"
 ],
 [
  "Clima onde você está",
  "ceu",
  "tempo temperatura previsao chuva"
 ],
 [
  "Sol hoje",
  "ceu",
  "nascer por do sol amanhecer entardecer"
 ],
 [
  "Índice UV",
  "ceu",
  "ultravioleta sol protetor"
 ],
 [
  "Qualidade do ar",
  "ceu",
  "poluicao aqi ar"
 ],
 [
  "Chuva nas próximas 12 horas",
  "ceu",
  "chuva previsao grafico"
 ],
 [
  "Radar de chuva — a chuva está chegando?",
  "ceu",
  "radar mapa chuva tempestade"
 ],
 [
  "Bichos e plantas perto de você",
  "ceu",
  "especies animais natureza inaturalist"
 ],
 [
  "CO₂ do planeta",
  "ceu",
  "co2 carbono clima atmosfera"
 ],
 [
  "Mar e ondas",
  "ceu",
  "praia mar onda mare surf"
 ],
 [
  "Rios e cheia",
  "ceu",
  "rio enchente inundacao nivel"
 ],
 [
  "Alertas INMET",
  "ceu",
  "alerta tempo tempestade inmet"
 ],
 [
  "Queimadas no Brasil",
  "ceu",
  "fogo incendio fumaca"
 ],
 [
  "Neste dia, o clima",
  "ceu",
  "clima historico temperatura recorde"
 ],
 [
  "Calor e conforto",
  "ceu",
  "sensacao termica umidade conforto"
 ],
 [
  "Chance de arco-íris",
  "ceu",
  "arco iris chuva sol"
 ],
 [
  "Espaço em 3D — posições reais, calculadas no aparelho",
  "espaco",
  "sistema solar planetas 3d ceu noite lua"
 ],
 [
  "Planetas visíveis esta noite",
  "espaco",
  "planetas noite venus marte jupiter saturno"
 ],
 [
  "Tempestade solar",
  "espaco",
  "kp aurora geomagnetica sol"
 ],
 [
  "Próxima chuva de meteoros",
  "espaco",
  "meteoros estrela cadente"
 ],
 [
  "Próximos eclipses",
  "espaco",
  "eclipse solar lunar"
 ],
 [
  "Estação Espacial Internacional — onde ela está agora",
  "espaco",
  "iss estacao espacial orbita"
 ],
 [
  "Pessoas no espaço agora",
  "espaco",
  "astronautas orbita iss"
 ],
 [
  "Asteroides passando perto da Terra",
  "espaco",
  "asteroide meteoro nasa"
 ],
 [
  "Próximos lançamentos de foguete",
  "espaco",
  "foguete lancamento spacex nasa"
 ],
 [
  "Terra vista de longe — foto mais recente do planeta inteiro",
  "espaco",
  "terra foto epic nasa planeta"
 ],
 [
  "Foto do espaço do dia — NASA",
  "espaco",
  "apod nasa astronomia foto"
 ],
 [
  "Satélites passando",
  "espaco",
  "satelite orbita passagem"
 ],
 [
  "Aurora agora",
  "espaco",
  "aurora boreal kp"
 ],
 [
  "Exoplaneta do dia",
  "espaco",
  "exoplaneta planeta estrela"
 ],
 [
  "Cometas da vez",
  "espaco",
  "cometa cauda"
 ],
 [
  "Notícias do espaço",
  "espaco",
  "espaco noticias nasa foguete"
 ],
 [
  "Neste dia na história",
  "cultura",
  "historia fatos hoje aniversario"
 ],
 [
  "Obra de arte do dia",
  "cultura",
  "arte pintura museu quadro"
 ],
 [
  "Animes da temporada",
  "cultura",
  "anime temporada episodios"
 ],
 [
  "Séries estreando hoje",
  "cultura",
  "series tv estreias episodios"
 ],
 [
  "Top músicas do momento",
  "cultura",
  "musica ranking hits spotify"
 ],
 [
  "Tecnologia · Hacker News",
  "cultura",
  "tecnologia programacao noticias hn"
 ],
 [
  "Livro do dia",
  "cultura",
  "livro leitura literatura"
 ],
 [
  "Buscar livros",
  "cultura",
  "livros biblioteca openlibrary"
 ],
 [
  "Jogos grátis — lançamentos recentes",
  "cultura",
  "games jogos gratis pc"
 ],
 [
  "Pokémon do dia",
  "cultura",
  "pokemon pokedex"
 ],
 [
  "Puzzle de xadrez do dia",
  "cultura",
  "xadrez lichess puzzle"
 ],
 [
  "Carta de Magic do dia",
  "cultura",
  "magic mtg carta scryfall"
 ],
 [
  "Receita do dia",
  "cultura",
  "receita comida culinaria prato"
 ],
 [
  "Biblioteca do Ares",
  "biblioteca",
  "livros ler biblioteca gutenberg dom casmurro machado"
 ],
 [
  "Aviões sobre você — ao vivo",
  "curiosidades",
  "avioes voos mapa trafego aereo"
 ],
 [
  "Terremotos recentes no mundo",
  "curiosidades",
  "terremoto sismo magnitude"
 ],
 [
  "Frase do dia",
  "curiosidades",
  "frase citacao pensamento"
 ],
 [
  "Vulcões em atividade",
  "curiosidades",
  "vulcao erupcao lava"
 ],
 [
  "População do mundo — ao vivo",
  "curiosidades",
  "populacao mundial habitantes contador"
 ],
 [
  "Quiz rápido (em inglês)",
  "curiosidades",
  "quiz perguntas trivia jogo"
 ],
 [
  "Fato inútil do dia (em inglês)",
  "curiosidades",
  "curiosidade fato inutil"
 ],
 [
  "Relógio mundial",
  "utilidades",
  "hora mundo fuso horario cidades"
 ],
 [
  "Minha contagem regressiva",
  "utilidades",
  "contagem regressiva data aniversario viagem"
 ],
 [
  "Gerador de QR Code",
  "utilidades",
  "qr code codigo gerar"
 ],
 [
  "Senha forte",
  "utilidades",
  "senha gerar seguranca"
 ],
 [
  "Instalar o Ares como app",
  "utilidades",
  "instalar aplicativo pwa tela inicial"
 ],
 [
  "Conversor de unidades",
  "utilidades",
  "converter unidades km milhas kg temperatura"
 ],
 [
  "Calculadora de desconto",
  "utilidades",
  "desconto preco promocao porcentagem"
 ],
 [
  "Gorjeta e divisão da conta",
  "utilidades",
  "gorjeta dividir conta restaurante"
 ],
 [
  "Idade exata",
  "utilidades",
  "idade nascimento anos"
 ],
 [
  "Validador de CPF e CNPJ",
  "utilidades",
  "cpf cnpj validar documento"
 ],
 [
  "Tradutor rápido",
  "utilidades",
  "traduzir traducao ingles portugues"
 ],
 [
  "Contador de texto",
  "utilidades",
  "contar palavras caracteres texto"
 ]
];

/* LOTES-2-6: cards novos indexados para a busca achar antes de abrir a aba */
window.AresCatalogoBase.push(...[["Qualidade do ar e UV", "agora", ""], ["Obra de arte do dia", "agora", ""], ["Hoje na história", "agora", ""], ["CEP → endereço", "brasil", ""], ["Domínio .br está livre?", "brasil", ""], ["Rastrear encomenda", "brasil", ""], ["Emprego no Brasil", "brasil", ""], ["Seu nome no Brasil", "brasil", ""], ["Quiz do Brasil", "brasil", ""], ["Terremotos no mundo (24h)", "ceu", ""], ["Natureza perto de você", "ceu", ""], ["Temperatura do mar", "ceu", ""], ["Altitude e gravidade local", "ceu", ""], ["Solo e evapotranspiração", "ceu", ""], ["Fósseis perto de você", "ceu", ""], ["Séries com episódio hoje", "cultura", ""], ["Grátis na Epic esta semana", "cultura", ""], ["Promoções na Steam", "cultura", ""], ["Cinema em domínio público", "cultura", ""], ["Música no Deezer", "cultura", ""], ["Podcasts para conhecer", "cultura", ""], ["Discografia (MusicBrainz)", "cultura", ""], ["Mangá no MangaDex", "cultura", ""], ["Dicionário e etimologia", "cultura", ""], ["Perfil no Chess.com", "cultura", ""], ["Piada do momento", "curiosidades", ""], ["Quiz: bandeiras e capitais", "curiosidades", ""], ["O que tem nesse produto?", "curiosidades", ""], ["Drink do dia", "curiosidades", ""], ["Reajuste de aluguel", "dinheiro", ""], ["Conferir Pix copia-e-cola", "dinheiro", ""], ["Conferir boleto", "dinheiro", ""], ["Conferir Renavam", "dinheiro", ""], ["Corretora registrada na CVM?", "dinheiro", ""], ["O Sol hoje, em detalhe", "espaco", ""], ["Planetas visíveis", "espaco", ""], ["Próximos eclipses", "espaco", ""], ["Chuvas de meteoros", "espaco", ""], ["Conjunções próximas", "espaco", ""], ["Arquivo de fotos da NASA", "espaco", ""], ["Marte pelos rovers", "espaco", ""], ["Clima espacial (índice Kp)", "espaco", ""], ["Sudoku do dia", "cultura", ""], ["Forca", "cultura", ""], ["Termo do dia", "cultura", ""], ["Mini palavras cruzadas", "cultura", ""], ["Jogo da velha contra a IA", "cultura", ""], ["Jogo da memória", "cultura", ""], ["Campo minado", "cultura", ""], ["2048", "cultura", ""], ["Cobrinha", "cultura", ""], ["Blackjack", "cultura", ""], ["Paciência", "cultura", ""], ["Horóscopo do dia · tradição", "cultura", ""], ["Numerologia · tradição", "cultura", ""], ["Tarô · tradição", "cultura", ""], ["Financiamento · SAC x Price", "dinheiro", ""], ["Juros compostos com aportes", "dinheiro", ""], ["Salário líquido estimado", "dinheiro", ""], ["Custo por km e da viagem", "dinheiro", ""], ["Imposto de Renda anual · simulador", "dinheiro", ""], ["INSS · calendário de pagamento e teto", "dinheiro", ""], ["Gerador de senhas", "utilidades", ""], ["Cronômetro e temporizador", "utilidades", ""], ["Lanterna de tela", "utilidades", ""], ["Nível e inclinômetro", "utilidades", ""], ["Bússola", "utilidades", ""], ["Conversor de unidades completo", "utilidades", ""], ["Desconto, margem e regra de três", "utilidades", ""], ["Calculadora de datas", "utilidades", ""], ["Constantes e fórmulas", "utilidades", ""], ["Tabela periódica interativa", "utilidades", ""], ["Simulações PhET em português", "utilidades", ""], ["Medidas e substituições de cozinha", "utilidades", ""], ["Frase do dia em outro idioma e conjugador", "utilidades", ""], ["Compartilhar", "utilidades", ""], ["Meus dados no aparelho", "utilidades", ""], ["Leitor de QR, Pix e boleto", "utilidades", ""]]);
