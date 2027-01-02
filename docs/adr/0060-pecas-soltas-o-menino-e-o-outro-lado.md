# 0060. Peças soltas, o menino da praia e o outro lado do túnel vêm em módulos que só sabem se desenhar

- Status: Aceito
- Data: 2027-01-02
- Completa a [0037](0037-casa-a-beira-mar.md): nem toda luz vem mais do Blender

## Contexto

A casa ganhou almofadas e livros que se pegam, um jogo de vôlei com um robô menor, um santuário atrás da porta do túnel
e um lugar novo do outro lado dele. A física, o jogo e a travessia são feitos por outra pessoa, ao mesmo tempo. Quem joga
usa iPhone: nada disso pode pesar na casa, que já está no limite.

## Decisão

- **Cada coisa é um módulo que só sabe se desenhar.** Ele devolve a raiz, os corpos que barram (`colliders`) e os pontos de
  interesse (`points`). Quem manda é a lógica, de fora. A assinatura completa fica no cabeçalho de cada arquivo:

  | Arquivo | Cria | Devolve, além disso |
  |---|---|---|
  | `props-casa.js` | `createCushion`, `createBook`, `thingsFor` | meia medida, massa, quique, `squash`, sombra |
  | `quadra-volei.js` | `createCourt` | bola, rede que balança, linhas da quadra |
  | `npc-crianca.js` | `createKid` | `pose`, `step`, o instante em que a mão toca a bola |
  | `santuario.js` | `createSanctuary` | portas, velas, chão, teto e por onde se anda |
  | `mirante.js` | `createHomeOverlook` | o mesmo contrato de qualquer cenário |

- **Forma no navegador, com a tinta da casa.** As peças novas são montadas em JavaScript (`house-shapes.js`) e pintadas com
  os mesmos desenhos, contornos e tons da casa (`loadPaint`, em `seaside-house.js`). Não há modelo nem imagem nova a baixar.
- **O santuário faz parte da casa.** A luz das velas é calculada uma vez, por ponto da forma, e só a chama se mexe. Ele só é
  desenhado com a porta aberta ou com alguém lá dentro.
- **O outro lado é um cenário à parte** (`overlook`), carregado quando alguém está para atravessar. A sombra das árvores é
  calculada no navegador a partir de onde elas estão (`lightSteps`, em `mirante-layout.js`), em vez de vir do Blender.
- **A cidade é um desenho só**, sem textura: as janelas são feitas na placa de vídeo e acendem à noite. Ninguém chega lá:
  a estrada é barrada, e `walkable` acaba nas barreiras.
- **A passagem preta é igual dos dois lados** (`PASSAGE` e `blackPassage`, em `santuario.js`), para a troca de cenário não
  aparecer.
- **O menino e o carro são nossos.** O menino é um robô da mesma família, com roupa de praia. O carro é o da casa, com
  ferrugem e mato, sem marca.

## Como ligar

- Casa: `home-seaside.js` cria as peças; `home-things.js` carrega e arremessa almofadas e livros, `home-volley.js` conduz o
  menino e a bola ([0059](0059-fisica-propria-para-coisas-soltas-e-volei.md)).
- Túnel: depois de `sanctuary.setOpen(1)`, junte `walkable`, `groundHeight`, `ceiling` e `colliders` do santuário aos da casa,
  e tire a barra que fecha o túnel em `seasideObstacles`.
- Outro lado: em `createMiniEnvironment`, um `kind` novo que chame `createHomeOverlook(root, art)`, com o mesmo `look` da
  casa (`room`). Chega-se em `points.inside`, no escuro, e sai-se por `points.arch`.

## Consequências

Em tela de celular, numa placa simples, um quadro do lado de lá leva de 16 a 23 ms, perto do que a casa já leva. O santuário
não custa nada com a porta fechada. A luz do lado de lá é menos fina que a assada no Blender.

## Alternativas consideradas

- Modelar tudo no Blender: mais downloads, e cada mudança de lugar pediria assar a luz de novo.
- Pôr o outro lado dentro do cenário da casa: a mata nova pesaria mesmo para quem nunca entra no túnel.
- Fazer a cidade como pintura de fundo: barata, mas ficaria parada ao descer a estrada.

## Revisitar quando

O lado de lá crescer a ponto de a cidade ser visitada, ou a memória do iPhone não aguentar os dois cenários carregados.
