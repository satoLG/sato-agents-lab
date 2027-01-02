# 0059. Coisas soltas e vôlei com física própria, sem motor de física

- Status: Aceito
- Data: 2027-01-02

## Contexto

O robô atravessava o computador, o encosto da cadeira, os corais e outras coisas. A casa passa a ter objetos para pegar,
arremessar e empurrar, e a praia, um jogo de vôlei contra um robô criança.

## Decisão

- **Tudo que parece sólido é sólido.** A lista sai do desenho: móveis, encostos e bichos em `seaside-layout.js`, recife em
  `seaside-reef.js`, cada um com altura (`top`) e, se for um arco, a base. Plantas altas, roupa no varal e luz seguem
  atravessáveis.
- **Coisas soltas são caixas num módulo puro** (`loose-body.js`), com passo fixo de 1/120 s: queda, quique, atrito,
  empurrão e arremesso. Usam os mesmos obstáculos do robô. O que se perde volta à casa quando o robô está longe.
- **O vôlei é regra, não simulação** (`volley.js`): a bola segue um arco calculado para cair num ponto marcado na areia. Quem
  estiver perto rebate. O ritmo sobe com a contagem. Quem conta é o placar da [0061](0061-conversa-e-escolha-dentro-da-cena.md).
- **Joga-se no próprio modo de exploração**, com os mesmos botões. A conversa usa o balão da 0061; as peças são as da
  [0060](0060-pecas-soltas-o-menino-e-o-outro-lado.md).

## Consequências

Nenhuma biblioteca nova. Objetos não se empilham com precisão nem giram em todos os eixos ao cair. As regras são testadas em
Node, sem tela. A quadra aplaina um trecho da praia ao lado e tira as moitas dele.

## Alternativas consideradas

- Rapier ou cannon-es: resolvem pilhas e juntas, mas pesam no celular por nove objetos pequenos.
- Bola com física livre: qualquer toque torto a joga longe, e a partida vira corrida atrás dela.

## Revisitar quando

Houver pilhas, cordas ou veículos, ou muitos objetos soltos ao mesmo tempo.
