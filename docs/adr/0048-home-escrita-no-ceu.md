# 0048. A home é escrita no céu, com abertura em traço

- Status: Aceito
- Data: 2026-12-27

## Contexto

A home usava balões de vidro escuro para os dois lados da conversa, presos sobre a cabeça do robô, recolhidos sozinhos
depois de alguns segundos. O Léo pediu um visual mais minimalista e elegante, na linha dos materiais do Studio Ghibli:
desenho de poucos traços na abertura, céu de fundo, e a resposta do robô escrita direto sobre ele.

## Decisão

- **Só quem pergunta tem balão.** A pergunta fica num balão creme à direita; a resposta é texto direto sobre a cena,
  com sombra suave para se ler em qualquer fundo. Vale na home e no histórico.
- **A conversa mora no alto da tela**, numa coluna fixa, e não segue a cabeça do robô. Antes da primeira pergunta a
  saudação é o título da página.
- **Não se recolhe sozinha.** O recolhimento por tempo sai; tocar no fundo continua dobrando a conversa.
- **Abertura em traço.** O robô encapuzado desenhado em SVG se completa conforme o carregamento, no lugar da bola de
  pontos. Com movimento reduzido o desenho aparece pronto.
- **Fontes no repositório.** Klee One (texto) e Shippori Mincho (títulos), recortadas para latim e o pouco de japonês
  usado, com a licença OFL ao lado. Nada de CDN.
- **Uma folha por cima.** Tudo fica em `home-sky.css`, carregada por último e restrita à home.

## Alternativas consideradas

- Balões com fotinho do robô: foi a primeira prévia, e o Léo achou estranho com o céu ao fundo.
- Painéis de mangá: testados em conceito e deixados de lado por pesarem na tela.
- Reescrever as folhas anteriores: mudaria também jogos e telas que não entraram no pedido.

## Consequências

Perguntas e respostas longas ocupam o céu, limitadas a cinco linhas com "Ver mais". O contraste do texto depende da
cena atrás dele. As folhas antigas ainda têm regras que a nova sobrepõe.

## Revisitar quando

Um cenário novo não der leitura ao texto, ou as folhas antigas forem unificadas.
