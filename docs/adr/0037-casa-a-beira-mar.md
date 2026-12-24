# 0037. Uma casa à beira-mar no lugar do quarto, no mundo da floresta

- Status: Aceito
- Data: 2026-12-24

## Contexto

O Léo pediu para trocar o quarto por uma casa inteira, rústica e aconchegante, num monte à beira-mar: dá para
sair pela porta, ver o mar do alto, descer até uma prainha e entrar um pouco na água. Do quarto ficam só o
computador com o jogo e a xícara de café. A imagem precisa parecer pintada à mão e do mesmo universo da
floresta. O site é público, então a casa tem que ser desenho nosso, sem copiar cenário, personagem ou marca de
nenhuma obra; os pôsteres e os mangás também são inventados.

## Decisão

- Um mapa só em funções puras, `static/js/seaside-layout.js`, como na floresta (ADR 0033): o navegador, o
  Blender e os testes leem o mesmo arquivo.
- A casa, o jardim, o carro e o barco são modelados por scripts (`tools/blender/seaside_*.py`) e chegam em
  cinco malhas. A cor vem de uma lista de superfícies pintadas (`surfaces.webp`) que se repetem, vezes a cor do
  vértice, vezes a luz. Um fio escuro em volta das formas (a casca virada do avesso) dá o traço.
- A luz inteira da casa é assada no Cycles, dentro e fora, de dia e de noite, em quatro imagens que o tema
  mistura. A luz do gramado e da areia é uma imagem vista de cima, como na floresta.
- O morro usa os solos, a grama e as plantas da floresta. `forest-materials.js` passa a receber o lugar
  (`place`): luz, relevo, solos, nível da água e cor do gramado.
- O mar é um disco até o horizonte com um shader próprio, que lê a profundidade do mapa: raso e transparente na
  areia, com espuma que sobe e desce, e a cor do céu ao longe. Sem reflexo nem passada extra.
- A câmera não atravessa a casa: `cameraRoom` dá as paredes e a inclinação do telhado, e `cameraBlock` diz
  quanto da vista está livre para quem está do lado de fora.
- O som posicionado da floresta (ADR 0035) vira um motor comum (`scenic-sound.js`); cada cenário traz a sua
  partitura.

## Consequências

- Substitui os ADRs 0030 e 0031: saem do repositório o `room.glb`, os scripts dele e o quarto montado em código.
- Mexer nos modelos reorganiza a segunda UV, então as quatro imagens de luz precisam ser assadas de novo
  (`npm run build:seaside`, uns vinte minutos num processador de 4 núcleos).
- Nada na casa reage a luz nova; o robô é iluminado por duas luzes próprias.
- Sem o arquivo do modelo o cenário não abre: não há mais versão em código para cair de volta.

## Alternativas consideradas

- Luz em tempo real com sombras: reage ao robô, mas pesa no celular e não tem a luz que rebate nas paredes.
- Uma textura única com cor e luz por cômodo: mais simples no shader, mas com a mesma nitidez pediria imagens
  várias vezes maiores.
- Um cenário a mais, mantendo o quarto: o pedido foi trocar, e o jogo só precisa de um computador.

## Revisitar quando

O Léo quiser abrir mais lugares (o barco, a cidade na estrada), ou outro objeto da casa precisar se mexer.
