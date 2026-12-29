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
| `static/js/seaside-water.js` | O mar: ondas, espuma na areia, transparência no raso |
| `static/js/waterline.js` | O contorno de cada pedra na superfície, para a espuma do mar e do córrego |
| `static/js/seaside-sky.js` | Céu com as pinceladas da pintura, estrelas e lua |
| `static/js/seaside-clouds.js` | As nuvens: relevos de verdade em volta da baía, com a pincelada da pintura |
| `static/js/seaside-daisies.js` | As margaridas da campina |
| `static/js/seaside-sound.js` | O que se ouve em cada lugar; o motor é `scenic-sound.js`, o mesmo da floresta |
| `static/js/old-computer.js` | A tela do computador parado e o vapor do café |
| `static/js/crt-glass.js` | O vidro dessa tela: curva, cantos, linhas e reflexo ([ADR 0050](adr/0050-tela-atras-do-vidro-e-manto-que-flutua.md)) |
| `static/js/pixel-font.js` | As letras de pixel do computador, na espera e na história |
| `tools/blender/build-seaside.mjs` | Gera modelos, pinturas e luz com o Blender (`build_seaside.py` e `seaside_*.py`) |
| `tools/painting/cut-clouds.py` | Recorta as nuvens, o relevo delas e a pincelada do céu de `meadow.jpg` |
| `tools/audio/build_seaside_sounds.py` | Gera os sons e o mapa deles (`seaside-sound-map.js`) |
| `tools/seaside-stage.html` | Página de desenvolvimento: a casa sem o robô, com vistas prontas (`?view=cove`, `?night`, `?phone`) |

O solo, a grama, as folhas e as ondinhas sob o robô são os da floresta
([cenário da floresta](scenic-environments.md)), que recebe um lugar (`place`).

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

Uma planta posta no mapa só nasce se `rooted` aceita o lugar: verde e pouco íngreme, com a palmeira também na areia.
Mudou o relevo? As que perderam o chão somem sozinhas. A cor da costa e a névoa saem de `coast-paint.js`; não crie um
tom à parte num dos lados, ou a emenda entre o terreno e a serra volta a aparecer
([ADR 0040](adr/0040-nada-aos-pedacos-e-um-so-ar.md)).

## Dia e noite

As luzes são assadas duas vezes: de dia o sol entra pelas janelas e portas; de noite há luar, as lâmpadas da casa
e o monitor. `sceneNight.uNight` mistura as duas. O alfa do vértice marca o que brilha sozinho à noite.

## Verificação

`node --test tests/seaside.test.mjs` anda pelo mapa: do tapete se chega a todos os cômodos, à estrada, à prainha e
ao mar, sem degrau que o robô não vença; nada tapa a vista da janela; nenhuma planta nasce na rocha
nem em paredão; a câmera fica dentro da casa e atravessa as
portas sem salto; o computador está onde o jogo espera; os arquivos cabem no orçamento e cada som está no lugar.
`tests/browser/scenic-nature.spec.cjs` compila os shaders de verdade.
