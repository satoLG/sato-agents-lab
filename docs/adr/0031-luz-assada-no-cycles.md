# 0031. Luz da mesa assada no Cycles, em texturas de dia e de noite

- Status: Substituído por 0037
- Data: 2026-12-22

## Contexto

O quarto do ADR 0030 tem a forma certa, mas a luz ainda é a do site: um hemisfério e três luzes
direcionais que nada bloqueia, mais a oclusão de ambiente assada nas cores dos vértices. Não há
sombra de contato (a xícara não assenta no pires, o gabinete não pousa na mesa), nem luz que
rebate de uma peça na outra. O Léo quer o acabamento de portfólios como o do Henry Heffernan e
dos exemplos de lightmap do three.js: luz calculada por ray tracing no Blender e gravada na
textura, deixando para o three.js só o que precisa mudar.

## Decisão

- As peças de `BAKED` em `tools/blender/build_room_furniture.py` (hoje a mesa, o computador e o
  cafezinho) ganham uma UV própria e têm a luz assada no Cycles por `tools/blender/bake_lighting.py`.
  As outras seguem com a oclusão nos vértices.
- O bake usa as luzes do site nas mesmas unidades (sol de força S = luz direcional de intensidade
  S; ponto de P W = intensidade P / 4π). Paredes, piso e teto deixam essas luzes passar, como no
  site; os móveis bloqueiam e rebatem. Assim as peças assadas ficam no brilho das vizinhas e
  ganham sombras macias, de contato e luz rebatida.
- São dois estados: dia (as luzes do dia e a janela) e noite (luar, abajur, a tela do monitor e
  o varal). Cada atlas é um material `baked-*` no `room.glb`: a textura de dia como cor base e a de
  noite como emissiva, numa UV só, guardando metade da luz (`BAKE_SCALE`) em WebP de 1024 px.
- No site, `bakedFinish` (em `home-room.js`) troca esse material por um sem iluminação que mistura
  as duas texturas por `sceneNight.uNight`. As luzes do site e a tinta da noite não mexem nele.
- Continuam no código, por serem comandados pelos jogos ou pelo tema: a tela, o halo dela, os dois
  botões e agora o vapor do café.
- Sem KTX2: ele exigiria o transcoder em wasm, que o ADR 0030 evita.

## Consequências

- O site gasta menos com essas peças (sem luz em tempo real), mas baixa quatro texturas a mais
  (dois atlas, dia e noite; uns 200 KB no total).
- Mexer numa peça assada exige refazer o bake: `npm run build:room-furniture` passa a levar uns
  20 minutos num processador de 4 núcleos. `BAKE_SAMPLES` baixo serve para uma prévia rápida.
- Se o site mudar as luzes do quarto, as constantes `DAY` e `NIGHT` de `bake_lighting.py` precisam
  mudar junto, ou as peças assadas destoam das vizinhas.
- Uma cena assada não reage a luz nova: um objeto que se mexa perto não faz sombra nela.

## Alternativas consideradas

- Lightmap separado (cor por textura repetida × luz na segunda UV) — guarda o veio da madeira mais
  nítido, mas pede dois conjuntos de UV e um material por cor; no tamanho em que a mesa aparece, a
  textura completa já tem detalhe suficiente.
- Assar a luz real do quarto (só a janela e as lâmpadas, com as paredes bloqueando) — mais fiel,
  mas as peças assadas ficariam bem mais escuras ou mais claras que o resto, que ainda usa as luzes
  do site.
- Um atlas de 2048 px — um desenho só, mas quatro vezes a memória de vídeo de um de 1024 no celular.

## Revisitar quando

Outras partes do quarto (cama, paredes) entrarem no bake, ou o site passar a usar outras luzes.
