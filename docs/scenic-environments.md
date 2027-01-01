# Floresta da home

Uma clareira de mata atlântica com o acampamento de um sobrevivente: um abrigo de galhos coberto
de folhas grandes, com cama de samambaia, fogueira com lagartos no espeto e um arco de galho
encostado no toco. Dali uma trilha acompanha um córrego transparente, cruza a água por pedras e
termina na praia de uma cachoeira. Atrás da queda há uma gruta com a ruína de um pequeno templo.
O solo, a grama e o motor de som também servem à [casa à beira-mar](casa-a-beira-mar.md).

**A floresta está guardada.** A home mostra só a casa à beira-mar, e a floresta vai ser ligada a ela depois
([ADR 0056](adr/0056-so-a-casa-e-um-mar-vivo.md)). Nada foi apagado: o código, os modelos, os sons e os testes seguem
aqui. Para vê-la, abra `tools/forest-stage.html` ou, na home, rode no console
`document.dispatchEvent(new CustomEvent('home:scenario',{detail:'forest'}))`.

Os cenários aparecem com o dobro do tamanho em volta do robô (`SCENE_SCALE`, ADR 0036). As medidas
deste documento e do código de cada cenário são as do próprio cenário, antes de dobrar.

O tiro ao alvo está guardado: `RANGE_OPEN`, em `home-forest.js`, traz o jogo de volta. Com ele
fechado, o toco e o arco são só cenário.

## Quem faz o quê

| Arquivo | Papel |
|---|---|
| `static/js/forest-layout.js` | O mapa em números, sem three.js: água, trilha, relevo, onde se pisa, onde nasce cada planta |
| `static/js/home-forest.js` | Monta a cena: terreno, modelos, raios de sol, interações |
| `static/js/forest-materials.js` | Chão, madeira, pedra e folhas: texturas, luz assada, vento, brilho da água no leito |
| `static/js/forest-water.js` | Córrego, ondinhas sob o robô, cachoeira e névoa |
| `static/js/forest-sound.js` | O que se ouve de onde o robô está e o que ele faz soar; quem toca é `scenic-sound.js` |
| `static/js/scenic-terrain.js`, `static/js/forest-models.js` | O terreno em malha e o carregador das plantas, comuns aos dois cenários |
| `static/js/forest-fire.js` | Brasas, línguas de fogo e fagulhas |
| `static/js/forest-planting.js` | Desenha só as plantas que aparecem, com o mesmo modelo a qualquer distância |
| `static/js/forest-grass.js` | A grama: lâminas geradas na placa de vídeo, só onde o chão é verde e na cor dele |
| `tools/audio/build_forest_sounds.py` | Gera os sons e o mapa deles (`forest-sound-map.js`) |
| `tools/blender/build-forest.mjs` | Gera modelos, texturas e luz com o Blender |
| `tools/forest-stage.html` | Página de desenvolvimento: a floresta sem o robô, com vistas prontas (`?view=falls`, `?night`, `?phone`) |

## Gerar de novo

`npm run build:forest`, com `BLENDER_PYTHON` apontando para um Python com o módulo `bpy` e
`GLTF_TRANSFORM` para o executável do gltf-transform. `--only=textures,leaves,models,light` faz uma parte só.
Mexeu no relevo ou no lugar das plantas em `forest-layout.js`? Asse a luz de novo com `--only=light`.

## Origem e licença

Os modelos, as folhas e as cascas são nossos, desenhados pelos scripts acima. A única fotografia
é a base da serrapilheira, [Forest Floor](https://polyhaven.com/a/forest_floor) do Poly Haven
(CC0), que já estava no repositório.

A grama segue a ideia do `Grass.js` do [folio-2025](https://github.com/brunosimon/folio-2025), de Bruno
Simon (MIT, licença em `static/vendor/FOLIO-2025-LICENSE.txt`). As copas em tufos redondos partem da
mesma referência, com folhas e modelos nossos.

## Grama

`soilAt`, no mapa, diz quanto de cada ponto é terra, seixo, grama ou pedra. O chão pinta com isso
e a grama lê a mesma conta numa textura, então não nasce lâmina na trilha, na água nem na
fogueira. As lâminas usam a cor (`meadow`, em `forest-materials.js`), a inclinação e a luz do chão.
São dois tapetes que andam com a câmera, um denso e curto e um ralo e longo; com a distância a
lâmina afunda no chão da mesma cor, por isso não se vê onde a grama acaba.
Com `tuft`, que a casa usa, cada lâmina de perto vira um tufo de três que se abrem do meio para fora, e a grama fica fofa.

## Água, gruta e robô

- `walkable` e `walkHeight`, no mapa, deixam o robô ir pelo córrego e pelo poço: ele flutua a 10 cm da
  água (`HOVER`). `visit`, chamado a cada quadro pela cena, guarda os últimos oito lugares por onde ele
  passou, e o material do córrego desenha os anéis e a sombra dele.
- A queda são duas folhas de água, uma na frente da outra, com dobras que descem mais rápido quanto
  mais caem; a névoa é um só desenho, feito na placa de vídeo.
- `CAVE` descreve a gruta. A pedra se abre logo depois da entrada para caber a câmera
  (`cameraRoom`), que fica do lado de fora até o robô chegar perto do templo.
- Dentro da gruta a imagem de luz não vale (ela é a luz do morro em cima): `caveLight`, em
  `forest-materials.js`, dá a claridade da entrada e um facho de sol que entra por um buraco no teto.

## Som

- `home-forest.js` diz a cada quadro onde o robô está, para onde a câmera olha e quanta folhagem ele
  encosta (`hearing`); a cena passa isso a `home-audio.js`, que só carrega os sons com a floresta aberta.
- Os sons contínuos têm lugar: o córrego vem da curva mais próxima, a cachoeira é um murmúrio no
  acampamento e um estrondo no poço, o fogo fica na fogueira. O lado segue a câmera.
- De dia há vento nas copas, sabiá, bem-te-vi, saíras e araponga; de noite, grilos, coruja, urutau e sapos.
- O robô soa conforme o chão: grama, folhas secas, seixos, água (com respingo ao entrar), folhagem que
  ele roça e a queda batendo no capuz. Na gruta tudo isso tem eco, com goteiras.
- Fora da exploração o conjunto fica mais baixo, atrás da conversa.
- `python tools/audio/build_forest_sounds.py PASTA_DAS_GRAVACOES` refaz os arquivos (numpy e ffmpeg).
  Origem e licenças em `static/audio/forest/README.md`.

## Luz

O sol que passa pelo dossel é assado no Cycles numa imagem vista de cima: no vermelho o sol, no
verde o céu e no azul o sol só com a sombra das copas, usado no que fica de pé para não receber
a própria sombra. De noite a mesma imagem vira luar e a fogueira ilumina a clareira.

## Desempenho

- A mata tem cerca de 2300 plantas e pedras; a cada quadro são desenhadas as que estão na câmera, em
  até 110 desenhos.
- Planta e pedra têm um modelo só, de perto e de longe
  ([ADR 0054](adr/0054-coisas-que-se-mexem-e-planta-igual-de-longe.md)). No fim do alcance a planta some, já dentro da
  névoa: as folhas recolhem até o talo e o tronco afunda no chão.
- Celular recebe texturas pela metade e menos grama. Sem placa de vídeo
  (testes no CI), só as versões leves.
- O vento, a água e o fogo rodam na placa de vídeo, com um relógio só. Com movimento reduzido ele para.
- A floresta é montada em pedaços de poucos milissegundos (`static/js/in-slices.js`), as texturas
  sobem uma camada por quadro e os shaders compilam fora da página, para que carregá-la em segundo
  plano não trave o que está na tela.
- O visual de anime retrô pinta por cima da cena pronta e não muda nada na mata
  ([ADR 0042](adr/0042-visual-de-anime-retro-por-cima-da-cena.md)).
- O ritmo é o da home: 30 quadros por segundo parado, 60 andando ou jogando (72 em tela de 144 Hz).

Medido num notebook com placa dedicada, 1920×869: 3,3 ms de CPU por quadro, na clareira, na
travessia e na cachoeira, sempre no ritmo pedido.

## Verificação

`node --test tests/scene-nature.test.mjs` anda pelo mapa: a água fica acima do leito, a trilha
está livre da clareira à cachoeira, o robô flutua no córrego e chega ao templo com lugar para a
câmera, as árvores não nascem na água e nada cobre os alvos.
`tests/forest-sound.test.mjs` anda até a gruta ouvindo: cada som no seu lugar, sem saltos nem repetidos. `tests/browser/scenic-nature.spec.cjs` compila os shaders de verdade e
confere a água transparente, o número de desenhos e o movimento reduzido.
