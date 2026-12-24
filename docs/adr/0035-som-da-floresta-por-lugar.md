# 0035. Som da floresta mixado no navegador, cada fonte no seu lugar

- Status: Aceito
- Data: 2026-12-24

## Contexto

A floresta tinha um só laço de ambiente, quase inaudível e igual em todo lugar. O Léo pediu um som
completo: água, plantas, fogo e o robô interagindo com a cena.

## Decisão

- `static/js/forest-sound.js` mistura os sons com Web Audio a partir de onde o robô está. O volume, o
  lado e o abafado de cada fonte são contas sobre o mapa (`forest-layout.js`), sem áudio, e por isso
  têm teste.
- Os sons contínuos são gravações em domínio público, refeitas como laços sem emenda por um script; os
  curtos são sintetizados pelo mesmo script. Tudo em MP3, que todos os navegadores decodificam.
- O script grava um pouco do próprio laço nas duas pontas do arquivo, porque o MP3 borra as bordas; o
  navegador repete só o miolo.
- Todo som da home passa por um de dois canais, efeitos ou ambiente, e os dois pelo volume geral. O que a
  mata faz sozinha é ambiente; o que o robô provoca é efeito, com eco próprio, para silenciar um sem
  mexer no outro.
- Os arquivos são buscados quando a floresta abre e soltos quando ela fecha.

## Consequências

- São 1,9 MB de som, no lugar de 1,5 MB do laço antigo; de dia os grilos nem são buscados.
- Mudar o rio, a cachoeira ou a fogueira de lugar no mapa move o som junto.
- Um som novo entra no script e no mapa gerado (`forest-sound-map.js`), não à mão.

## Alternativas consideradas

- `PannerNode` com HRTF: mais espacial em fone, mas caro no celular e estranho em alto-falante.
- Sintetizar tudo ao vivo: arquivos menores, mas água e fogo soam artificiais e gastam CPU.
- Um laço por região com transição entre eles: simples, mas o robô não ouviria a curva do rio chegar.

## Revisitar quando

Outro cenário precisar de som posicionado, ou a memória dos sons pesar em celulares.
