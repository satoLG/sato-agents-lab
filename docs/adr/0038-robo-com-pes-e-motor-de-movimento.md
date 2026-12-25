# 0038. O robô anda com pés próprios, movido por um motor de aventura 3D

- Status: Aceito
- Data: 2026-12-24

## Contexto

O robô deslizava a uma velocidade só, sem pernas, embora os cenários já tocassem som de passos. O Léo pediu que ele
ganhasse dois pés soltos do corpo, como os braços, e uma movimentação de jogo de aventura: andar e correr conforme a
força no controle, pulo, pulo duplo, dash e um ataque em todas as cenas, o corpo acompanhando as viradas e, na água
funda, os pés girando como hélices.

## Decisão

- A simulação é um módulo puro, `static/js/robot-motor.js`: recebe o que o controle pede e o que o cenário diz do
  chão, e devolve o que aconteceu (pulo, pouso, dash, golpe). Roda em passos de no máximo 1/90 s, igual em telas de
  60 e 144 Hz, e é testada no Node (`tests/robot-motor.test.mjs`).
- Quem move o robô não anima os pés. `companion-feet.js` lê para onde a raiz foi desde o último quadro e dá os
  passos a partir disso, então os jogos, a volta para casa e o portal ganharam pés sem mudar nada.
- O corpo responde por molas (`robot-body.js`): inclina, amassa, estica, gira. Nada disso afeta a colisão.
- Cada cenário passa a dizer mais três coisas de um ponto do mapa: `waterDepth`, `headroom` (teto) e `dust` (a cor do
  que o passo levanta). Até cerca de 30 cm de água (nos metros do cenário) ele anda no fundo; daí em diante, flutua.
- Um obstáculo pode ter `top`: quem está embaixo contorna, quem está em cima pisa (cama, banco da janela, sofá,
  carro, barco, pedras e troncos caídos).
- Poeira, respingos, anéis, rastro e sombra saem de um conjunto fixo de malhas reaproveitadas (`robot-fx.js`).

## Alternativas consideradas

- Motor de física pronto: pesado para uma cápsula e um chão que já é uma função, e tiraria o controle fino do pulo.
- Animações modeladas no Blender: os membros são soltos e a velocidade é contínua; passos calculados assentam no
  relevo e na escada sem deslizar.
- Colisão com a altura de todos os móveis: a maioria tem objetos em cima; só recebe `top` onde dá para ficar de pé.

## Revisitar quando

O robô precisar de plataformas que se mexem, de paredes escaláveis ou de inimigos fora do teste de combate.
