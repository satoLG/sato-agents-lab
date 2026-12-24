# Floresta da home

Uma clareira de mata atlântica: cabana de galhos e palha, fogueira com lagartos no espeto e o
toco do tiro ao alvo. Dali uma trilha acompanha um córrego transparente, cruza a água por
pedras e termina na praia de uma cachoeira. Só a home usa este cenário.

## Quem faz o quê

| Arquivo | Papel |
|---|---|
| `static/js/forest-layout.js` | O mapa em números, sem three.js: água, trilha, relevo, onde se pisa, onde nasce cada planta |
| `static/js/home-forest.js` | Monta a cena: terreno, modelos, raios de sol, interações |
| `static/js/forest-materials.js` | Chão, madeira, pedra e folhas: texturas, luz assada, vento, brilho da água no leito |
| `static/js/forest-water.js` | Córrego, cachoeira e respingos |
| `static/js/forest-fire.js` | Brasas, línguas de fogo e fagulhas |
| `static/js/forest-planting.js` | Desenha só as plantas que aparecem; a troca para a versão leve acontece aos poucos, folha a folha |
| `static/js/forest-grass.js` | A grama: lâminas geradas na placa de vídeo, só onde o chão é verde e na cor dele |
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

## Luz

O sol que passa pelo dossel é assado no Cycles numa imagem vista de cima: no vermelho o sol, no
verde o céu e no azul o sol só com a sombra das copas, usado no que fica de pé para não receber
a própria sombra. De noite a mesma imagem vira luar e a fogueira ilumina a clareira.

## Desempenho

- A mata tem cerca de 2300 plantas e pedras; a cada quadro são desenhadas as que estão na câmera, em
  até 110 desenhos.
- Entre a versão completa e a leve há alguns metros em que as duas aparecem e trocam de lugar folha
  a folha; no fim do alcance a planta some do mesmo jeito, já dentro da névoa.
- Celular recebe texturas pela metade, menos grama e troca para a versão leve mais perto. Sem placa de vídeo
  (testes no CI), só as versões leves.
- O vento, a água e o fogo rodam na placa de vídeo, com um relógio só. Com movimento reduzido ele para.
- A floresta é montada em pedaços de poucos milissegundos (`static/js/in-slices.js`), as texturas
  sobem uma camada por quadro e os shaders compilam fora da página, para que carregá-la em segundo
  plano não trave o que está na tela.
- O ritmo é o da home: 30 quadros por segundo parado, 60 andando ou jogando (72 em tela de 144 Hz).

Medido num notebook com placa dedicada, 1920×869: 3,3 ms de CPU por quadro, na clareira, na
travessia e na cachoeira, sempre no ritmo pedido.

## Verificação

`node --test tests/scene-nature.test.mjs` anda pelo mapa: a água fica acima do leito, a trilha
está livre da clareira à cachoeira, só se cruza o córrego pelas pedras, as árvores não nascem na
água e nada cobre os alvos. `tests/browser/scenic-nature.spec.cjs` compila os shaders de verdade e
confere a água transparente, o número de desenhos e o movimento reduzido.
