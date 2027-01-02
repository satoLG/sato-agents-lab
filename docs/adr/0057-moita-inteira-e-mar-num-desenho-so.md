# 0057. A moita afina inteira, sem corte, e as ondas do robô cabem num desenho só

- Status: Aceito
- Data: 2027-01-01
- Substitui em parte a [0045](0045-janela-so-para-quem-tapa-o-robo-todo.md): a folhagem da casa não abre mais janela

## Contexto

No iPhone, a janela redonda da 0045 cortava a moita ao meio, com folhas partidas e o oco à mostra. No mar, recife e peixes
sumiam de uma vez a certa distância, a espuma do impacto acabava de repente, faltavam pedaços do fundo, e cada onda do
robô deixava o quadro mais pesado: cada ponto do mar refazia a conta de todos os respingos, várias vezes.

## Decisão

- **O robô pode se esconder.** A moita que o cobre fica inteira por 0,85 s e depois afina por igual, até 30%. Ela volta
  quando ele sai. A conta é feita no processador, com as bolas de que cada planta é feita (`leaf-veil.js`).
- **Planta que afina sai do desenho das outras** e vai em duas passadas: só a silhueta, depois a cor. Assim não se vê folha
  através de folha. As folhas coladas na câmera se fecham, porque enchiam a tela à toa.
- **Parede e tronco seguem a 0045.** A floresta guardada também.
- **A passagem do robô empurra as plantas** em seis pontos, que voltam como mola (`foliage-touch.js`).
- **As ondas do robô são calculadas uma vez por quadro** num desenho pequeno (`sea-stir.js`): altura, inclinação e espuma.
  O mar e a luz do fundo só leem o resultado, então muitas ondas custam o mesmo que uma.
- **A água fecha antes de algo deixar de ser desenhado.** Tudo no fundo ganha a cor da água com a distância
  (`sea-air.js`) e só sai do desenho quando já é só essa cor.

## Consequências

Numa placa simples, na tela de um celular, o quadro com ondas caiu de 34,7 para cerca de 23,5 ms. A moita afinada na
frente da câmera custa o mesmo que a janela antiga. O recife e o fundo perto da câmera agora também são desenhados com ela
fora da água.

## Alternativas consideradas

- Pontilhar a moita: barato, mas vira chuvisco e continua parecendo defeito.
- Só suavizar a borda da janela: o corte no meio das folhas continuaria.
- Menos respingos ao mesmo tempo: a espuma sumiria ainda mais cedo.

## Revisitar quando

A floresta for ligada à casa, ou se moitas na frente da câmera pesarem num celular de verdade.
