# 0040. Tronco e pedra não somem aos pedaços, planta só nasce onde vive, e o longe tem um ar só

- Status: Aceito
- Data: 2026-12-26

## Contexto

O Léo mandou prints do iPhone com a casa à beira-mar estragada em três pontos: árvores brotando da areia e do
paredão, pedras e troncos quebrados em quadradinhos, e a serra do outro lado da baía com a estrada torta, faixas
serrilhadas e um corte reto onde o terreno de perto acabava e a malha de longe começava.

As causas eram três. A troca de um modelo pelo seu gêmeo leve furava os dois em blocos, o que nas folhas passa por
folhagem e numa pedra lisa vira xadrez. As plantas eram sorteadas por área, sem olhar o chão. E o terreno de perto,
a costa de longe e as plantas tinham cada um a sua regra de cor e de névoa.

## Decisão

- **Só folha se troca aos poucos.** O tronco toma a forma do gêmeo enquanto as folhas trocam: `forest-models.js`
  guarda em cada vértice o ponto para onde vai (`rest`), e o que o gêmeo não tem, como um cipó, se recolhe para onde
  nasce. Pedra não tem gêmeo. O que sai de cena por estar longe afunda no chão. Vale também na floresta.
- **Planta nasce onde vive.** `rooted`, em `seaside-layout.js`, pede chão verde e pouco íngreme no pé e em volta; só
  a palmeira fica na areia, longe da onda. O tronco se apoia no ponto mais baixo do chão em volta dele. Areia também
  não gruda em paredão: ali é rocha até a água.
- **O longe é pintado por uma regra só.** `coast-paint.js` tem os tons de mato, areia e rocha e o ar entre eles e
  quem olha: azulado, mais denso perto da água e com a distância. Terreno, plantas e costa usam as mesmas funções.
- **A costa passa por baixo do terreno.** Em vez de acabar na borda, desce aos poucos sob ele, e perto da borda o
  terreno usa a pintura de longe. As duas malhas se cruzam sem degrau.
- **A estrada da serra é nivelada.** A altura dela é a média da encosta num trecho longo, a encosta é cortada para
  recebê-la, e as copas de longe são tufos de folhas pintadas em volta de um miolo.

## Alternativas consideradas

- Esmaecer com transparência: pede ordenar e desenhar tudo duas vezes, caro no celular.
- Só engrossar a névoa: esconderia o corte e, junto, a serra e a estrada, que são o fundo da vista.
- Trocar os modelos de uma vez: barato, mas a árvore pula na frente de quem anda.
- Tirar à mão as plantas mal postas: voltariam na próxima mudança do relevo.

## Consequências

Mudar um tom de mato ou de rocha da costa é num lugar só. Um modelo novo com gêmeo leve ganha a passagem sozinho, ao
custo de uma conta por vértice na carga, feita em fatias. As pedras custam alguns milhares de triângulos a mais; as
copas de longe ficaram mais ralas para a cena não passar do que já gastava.

## Revisitar quando

Houver muitas pedras grandes à vista ao mesmo tempo, ou a serra virar lugar que se visita.
