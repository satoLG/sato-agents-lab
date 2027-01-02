# Casa à beira-mar da home

Uma casinha rústica num monte à beira do mar: cama, sala, cozinha e o canto do computador antigo, com mangás e
pôsteres. A porta da frente dá no jardim e na estrada, que sobe até a garagem com o carrinho vermelho. A porta
lateral dá na varanda, de onde uma escada desce até a prainha, e dali se nada até bem longe. Descendo,
a estrada entra num túnel e reaparece na serra do outro lado da baía.
É desenho nosso ([ADR 0037](adr/0037-casa-a-beira-mar.md)): não acrescente cenário, personagem, capa ou marca de
obra de ninguém.

As medidas são as do próprio cenário, antes de dobrar (`SCENE_SCALE`, ADR 0036).

## Quem faz o quê

| Arquivo | Papel |
|---|---|
| `static/js/seaside-layout.js` | O mapa em números, sem three.js: casa, móveis, relevo, costa, trilha, estrada, onde se pisa, onde a câmera cabe, onde nasce cada planta |
| `static/js/home-seaside.js` | Monta a cena: terreno, plantas, mar, barco, computador e as interações |
| `static/js/seaside-house.js` | Carrega a casa e a desenha: superfície pintada × cor × luz assada, e o traço |
| `static/js/coast-map.js` | As montanhas em volta da baía e a estrada na encosta, em números |
| `static/js/coast-range.js` | Desenha essa costa: encosta, copas, mureta e lampiões |
| `static/js/coast-paint.js` | Os tons de mato, areia e rocha e o ar da distância, os mesmos para o terreno, as plantas e a costa |
| `static/js/seaside-water.js` | O mar visto de cima: ondas, espuma na areia, transparência no raso |
| `static/js/seaside-foam.js` | O que o robô faz na água: ondas que se abrem, coroa, gotas, espuma, esteira e bolhas |
| `static/js/sea-stir.js` | As ondas e a espuma do robô num desenho pequeno, feito uma vez por quadro |
| `static/js/seaside-deep.js` | O mar visto de baixo: a superfície clara no alto, o fundo até longe, fachos de sol e o que flutua neles |
| `static/js/sea-light.js` | A luz do sol que as ondas juntam em linhas no fundo |
| `static/js/seaside-reef.js` | Corais, pedras, um arco e algas em volta da ilha |
| `static/js/seaside-fish.js` | Peixes, cardumes, tartaruga, raias e águas-vivas |
| `static/js/sea-air.js` | A cor da água entre a câmera e as coisas, a mesma para tudo o que se vê lá embaixo |
| `static/js/seaside-trees.js` | As árvores e moitas da casa: tronco limpo e poucas copas redondas |
| `static/js/leaf-veil.js` | Qual planta tapa o robô e quanto ela afina para ele aparecer |
| `static/js/foliage-touch.js` | O empurrão do robô nas moitas, na grama e nas flores, e o som que isso pede |
| `static/js/waterline.js` | O contorno de cada pedra na superfície, para a espuma do mar e do córrego |
| `static/js/seaside-sky.js` | Céu com as pinceladas da pintura, estrelas e lua |
| `static/js/seaside-clouds.js` | As nuvens: relevos de verdade em volta da baía, com a pincelada da pintura |
| `static/js/seaside-daisies.js` | As margaridas e as flores soltas da campina |
| `static/js/seaside-sound.js` | O que se ouve em cada lugar; o motor é `scenic-sound.js`, o mesmo da floresta |
| `static/js/old-computer.js` | A tela do computador parado e o vapor do café |
| `static/js/crt-glass.js` | O vidro dessa tela: curva, cantos, linhas e reflexo ([ADR 0050](adr/0050-tela-atras-do-vidro-e-manto-que-flutua.md)) |
| `static/js/pixel-font.js` | As letras de pixel do computador, na espera e na história |
| `tools/blender/build-seaside.mjs` | Gera modelos, pinturas e luz com o Blender (`build_seaside.py` e `seaside_*.py`) |
| `tools/painting/cut-clouds.py` | Recorta as nuvens, o relevo delas e a pincelada do céu de `meadow.jpg` |
| `tools/audio/build_seaside_sounds.py` | Gera os sons e o mapa deles (`seaside-sound-map.js`) |
| `tools/seaside-stage.html` | Página de desenvolvimento: a casa sem o robô, com vistas prontas (`?view=cove`, `?night`, `?phone`) |

O solo e a grama são os da floresta ([cenário da floresta](scenic-environments.md)), que recebe um lugar (`place`).
As árvores têm os mesmos nomes de modelo, mas o desenho é o de `seaside-trees.js`.

## Gerar de novo

`npm run build:seaside`, com `BLENDER_PYTHON` apontando para um Python com o módulo `bpy` e `GLTF_TRANSFORM` para
o executável do gltf-transform. `--only=textures,models,light,ground` faz uma parte só, e em `light` dá
para escolher `--when=day|night`, `--maps=in|out`, `--samples` e `--size`.

Mexeu num modelo (`models`)? Asse as quatro luzes de novo: o lugar de cada face na imagem de luz muda.
Mexeu no relevo ou nas plantas? Asse `ground`. As peças que o jogo usa (tela, halo e os dois botões) ficam no
código, com os nomes que `game-story.js` procura.

As nuvens não passam pelo Blender: `python tools/painting/cut-clouds.py` (Pillow, numpy e scipy) grava `clouds.webp`,
`clouds-relief.webp` e `brush.webp`. Mudou o lugar de um recorte na imagem? Mude também `PIECES`, em `seaside-clouds.js`.

## A campina pintada

O morro a leste da estrada foi feito a partir de uma pintura, `tools/painting/meadow.jpg`. `MEADOW`, no mapa, guarda o
morro e o ponto de vista (`eye`, `turn`, `pitch`, `fov`): dali a cena repete o quadro, e em volta se anda à vontade.
O que compõe esse ângulo: o cume (`crest`), que esconde o mar; a ilha (`ISLET`, em `coast-range.js`), que faz o bosque
à esquerda; as moitas atrás do cume; e as nuvens do quadro (`THERE`, em `seaside-clouds.js`). Mexeu em um deles? Olhe de
novo a partir do `eye`. Nada alto nasce ali: `meadowDistance` mantém o campo aberto
([ADR 0046](adr/0046-nuvem-pintada-com-relevo.md)).

É ali que a home abre. `FRONT`, no mesmo mapa, diz onde o robô fica fora da exploração, para onde olha e em que altura
da tela caem o horizonte e os pés; `tests/seaside.test.mjs` confere que o lugar é plano e que nada tapa a câmera
([ADR 0048](adr/0048-abertura-na-campina-e-chegada-do-ceu.md)).

## Estrada e obstáculos

A pista não é um modelo: `lane`, em `TERRAIN` (`home-seaside.js`), diz a cada vértice do chão a distância até o meio
dela, e `paint` a desenha. As guias, o corrimão e a boca do túnel saem do Blender, nas posições do mapa (`RAIL`,
`ROPE`, `TUNNEL`), que são também as da colisão. Um obstáculo novo leva `top` se dá para passar por cima dele
([ADR 0039](adr/0039-obstaculos-por-altura-e-costa-aberta.md)).

## Plantas, pedras e a costa ao longe

As plantas são poucas e simples ([ADR 0056](adr/0056-so-a-casa-e-um-mar-vivo.md)): cada copa é uma bola lisa de luz e
sombra com folhas só na borda, que se viram para quem olha. O caminho para variar é a forma (`TREES`), não a
quantidade. O teste cobra menos de 30 árvores e menos de 180 moitas.

O robô se esconde na moita: ela fica inteira por um instante e depois afina por igual até ele aparecer, sem corte
([ADR 0057](adr/0057-moita-inteira-e-mar-num-desenho-so.md)). Os tempos estão em `VEIL` (`leaf-veil.js`). Moitas, grama
e flores cedem quando ele passa e voltam balançando; material novo de planta pede `brushed` para mexer junto.

Uma planta posta no mapa só nasce se `rooted` aceita o lugar: verde e pouco íngreme, com a palmeira também na areia.
Mudou o relevo? As que perderam o chão somem sozinhas. A cor da costa e a névoa saem de `coast-paint.js`; não crie um
tom à parte num dos lados, ou a emenda entre o terreno e a serra volta a aparecer
([ADR 0040](adr/0040-nada-aos-pedacos-e-um-so-ar.md)).

## O mar

A superfície é a mesma conta para o desenho e para o robô: `waterLevel`, no mapa, e `SEA_LEVEL_GLSL`, no shader. Mexeu
numa onda? Mude as duas.

- **Boiar:** em água aberta o robô é empurrado para cima conforme o que está submerso (`draught`, no mapa). Ele afunda
  ao cair, volta e balança. Em água rasa ele anda no fundo.
- **Barquinho:** andando na água funda ele se inclina para a frente, meio mergulhado, com os pés como hélice.
- **Mergulhar:** só onde há `MOVE.dive` metros de água. Com `C`, com `E` ou com o botão que aparece na tela; segurar
  continua descendo. Embaixo ele olha para a frente e a hélice segue girando; `Espaço` sobe; parado por 2 s, a água o
  traz de volta.
- **Golpe para baixo:** pulo duplo e ataque. Na água funda vai até o fundo; no raso só espirra; em terra bate no chão.
- **Manto molhado:** escurece até onde a água chegou e seca aos poucos (`companion-cloak.js`).

As linhas de luz no fundo não são uma textura. A cada quadro, `sea-light.js` solta uma malha de raios na superfície em
volta da câmera; cada raio entorta na inclinação da onda naquele ponto e cai na altura real do chão. Onde os raios se
juntam, a linha acende; onde se espalham, o chão escurece. Por isso o raso tem malha miúda e suave, o fundo tem linhas
largas, e a onda do robô ou do barco também mexe nelas. A ondulação é `CHOP_GLSL`, a mesma que se vê na superfície, por
cima e por baixo, e os fachos de sol leem o mesmo mapa. Mudou a onda? A luz acompanha sozinha.

As regras estão em `robot-motor.js`. Um cenário liga tudo isso ao informar `waterLevel`, `bed` e `draught`; sem eles, como
no córrego da floresta, o robô só desliza por cima.

O recife fica na plataforma rasa em volta da ilha e rareia conforme o fundo desce; depois é areia e mar aberto, onde
cruzam a tartaruga, as raias e as águas-vivas. De dentro e de fora da água, tudo ganha a cor dela com a distância, e um
trecho só deixa de ser desenhado quando já é só essa cor (`sea-air.js`). Algo novo no fundo precisa usar a mesma conta, ou
some de repente. Com a câmera embaixo d'água, o que fica acima da superfície não é desenhado.

## Dia e noite

As luzes são assadas duas vezes: de dia o sol entra pelas janelas e portas; de noite há luar, as lâmpadas da casa
e o monitor. `sceneNight.uNight` mistura as duas. O alfa do vértice marca o que brilha sozinho à noite.

## Verificação

`node --test tests/seaside.test.mjs` anda pelo mapa: do tapete se chega a todos os cômodos, à estrada, à prainha e
ao mar, sem degrau que o robô não vença; nada tapa a vista da janela; nenhuma planta nasce na rocha
nem em paredão; a câmera fica dentro da casa e atravessa as
portas sem salto; o computador está onde o jogo espera; os arquivos cabem no orçamento e cada som está no lugar.
`node --test tests/open-sea.test.mjs` cai, boia, navega, mergulha e dá o golpe no mar de verdade, e confere onde o recife
nasce, quanto ele pesa, os peixes e as ondas.
`node --test tests/foliage.test.mjs` confere quando a moita afina e volta, e o balanço das plantas.
`node --test tests/sea-light.test.mjs` confere como o raio entra na água e que a luz se junta mais quanto mais fundo.
`tests/browser/scenic-nature.spec.cjs` compila os shaders de verdade.
