# 0039. O que barra o robô é a altura das coisas, e a costa segue até o horizonte

- Status: Aceito
- Data: 2026-12-25

## Contexto

O Léo testou no iPhone e achou os cenários cheios de limites que não se veem: cercas e arbustos baixos que o pulo
não vencia, o mar que acabava a poucos metros da areia. Também viu a pista da estrada cortada em zigue-zague, com
manchas pretas, parecendo entrar na água; espuma em volta de pedras inteiras debaixo d'água; e pediu que os dois
pés fossem as pás de uma hélice só.

## Decisão

- **Obstáculos têm altura.** `robot-motor.js` conhece três formas (roda, caixa e trilho, este para cercas, cordas e
  corrimãos) e cada uma pode ter `top`. No ar, o robô passa por cima do que ficou abaixo dos pés, com 55 cm de folga,
  e pode pousar em cima. Sem `top`, é parede. Encosta íngreme demais segura quem sobe a pé, não quem cai nela.
- **Limite só onde há algo à vista.** `walkable` deixou de seguir trilhas: na casa barram a serra e o portão do túnel;
  na floresta, o barranco em volta e os troncos. O mar vai até 120 m da casa (`SEA_REACH`), já longe de tudo.
- **A estrada é pintada no chão.** Era uma folha colada sobre o terreno, que a atravessava entre um vértice e outro, e
  a sombra assada debaixo dela virava mancha. Agora o terreno leva a distância até o meio da pista em cada vértice
  (`lane`) e o shader do solo a pinta, com malha de 50 cm ali.
- **A costa é um mapa só.** `coast-map.js` dá, em funções puras, as montanhas em volta da baía e a estrada na encosta;
  o terreno perto da casa e a malha de longe (`coast-range.js`) leem a mesma altura. A estrada da casa entra num túnel
  e reaparece do outro lado, com mureta e, de noite, lampiões.
- **A espuma vem do contorno real.** `waterline.js` corta o modelo de cada pedra na altura da maré baixa e da alta e
  guarda a distância até esse contorno num mapa. Pedra que não chega à superfície não tem corte, então não tem espuma.
  Mar e córrego usam o mesmo mapa.
- **Uma hélice.** Na água funda e no pulo duplo os dois pés ficam de costas um para o outro em volta do centro do
  corpo, inclinados como pás. A partida recua um pouco e a parada passa do ponto e volta, por molas.

## Alternativas consideradas

- Levantar mais a pista sobre o terreno: esconderia o zigue-zague de perto e ela pareceria flutuar.
- Afinar o terreno inteiro: resolveria a pista com muitas vezes mais triângulos.
- Montanhas numa imagem de fundo: baratas, mas paradas; com o mar aberto, dá para nadar até elas.
- Espuma pela profundidade da tela: contorno exato, mas pede uma passada extra de imagem, cara no celular.

## Revisitar quando

A estrada ou a serra virarem lugares que se visita, ou houver outra coisa boiando que precise de espuma.
