# 0030. Móveis do quarto modelados no Blender, em glTF

- Status: Substituído por 0037
- Data: 2026-12-17

## Contexto

O quarto da home era todo montado em código, com caixas, cilindros e esferas e texturas de
64 px. Dá para mexer rápido, mas não dá para chegar no acabamento que o Léo quer: quinas
arredondadas, madeira e tecido com textura de verdade e um clima aconchegante, como nos quartos
de referência (cabana de troncos com luz quente, quarto praiano). Arredondar primitivas no
código não resolve; o caminho é modelar.

## Decisão

Os móveis do quarto são modelados no Blender e chegam ao site como um único glTF binário,
`static/models/room/room.glb`:

- Cada objeto de topo com o nome de uma parte do quarto (`bed`, `desk`, `rug`...; lista em
  `tools/blender/room_parts.json`) substitui as peças que `home-room.js` monta para essa parte.
  Outros nomes entram como enfeites a mais.
- O que os jogos e o dia e a noite comandam continua no código: a tela do computador, os dois
  botões, a cúpula do abajur, o céu da janela, a luz do sol e as lâmpadas do varal. O modelo deixa
  espaço para eles.
- Sem o arquivo, ou se ele falhar, o quarto é o montado em código. Dá para trocar uma parte por
  vez.
- O carregador (GLTFLoader com o decodificador meshopt) é empacotado em
  `static/vendor/gltf-loader.module.js` por `npm run build:three`, usando o mesmo three.js
  vendorizado (ADR 0006). Não há Draco, que exigiria arquivos wasm.
- As texturas do modelo não passam pelo encolhimento para 64 px dos outros cenários.

## Consequências

- Modelar exige o Blender, com os scripts de `tools/blender/` para montar o gabarito no lugar
  certo e exportar com os nomes e o orçamento conferidos (`docs/quarto-blender.md`).
- O modelo pesa no celular: até 60 mil triângulos, 3 MB e texturas de até 1024 px. Os assets são
  servidos com `no-store`, então o arquivo é baixado de novo a cada visita ao quarto.
- O teste `tests/room-models.test.mjs` garante que a lista de partes e o código andam juntos.

## Alternativas consideradas

- Arredondar as primitivas no código — não chega no acabamento pedido e deixa cada móvel caro de
  ajustar.
- Um arquivo por móvel — mais pedidos e mais chances de um faltar; um arquivo só é carregado e
  conferido de uma vez.

## Revisitar quando

O modelo passar do orçamento no celular, ou os outros cenários também ganharem modelos.
