# 0045. A janela de ver através só abre quando o robô está quase todo tapado

- Status: Aceito, menos para a folhagem da casa ([0057](0057-moita-inteira-e-mar-num-desenho-so.md)) e as paredes dela ([0058](0058-camera-de-distancia-fixa-que-abre-a-casa.md))
- Data: 2026-12-27

## Contexto
Andando pelos cenários, o que fica entre a câmera e o robô se abria num círculo em volta dele. A regra olhava só se a peça
estava na frente, então abria também o que mal o escondia: a fogueira ficava com um buraco nas chamas e um tronco fino
aparecia cortado. A janela existe para parede, tronco largo e moita, que fazem o robô sumir.

## Decisão
- **Mede-se quanto do robô está tapado.** `createCover`, em `see-through.js`, desenha o cenário mais uma vez, só o recorte
  que o robô ocupa na tela e só até a distância dele, em 12 por 20 pontos: branco onde algo o esconde. A leitura volta
  sem esperar a placa de vídeo.
- **Abre com 82% tapado e fecha abaixo de 60%.** Entre os dois fica como está, para não abrir e fechar na beira de um
  tronco. A abertura e o fechamento levam 0,22 s; com movimento reduzido, são de uma vez.
- **Luz e chama não contam nem se abrem.** Fogo, raios de sol e grama têm `staysWhole`.
- **Nada desenha na tela fora do quadro.** A tela não guarda o quadro anterior, então um desenho avulso, mesmo de um ponto,
  mostrava a tela sem o robô até o quadro seguinte. Era o que fazia o robô piscar no fundo sem cenário, enquanto os
  outros cenários carregavam. Em `home-scene.js`, quem precisa desenhar espera a vez em `myTurn`.

## Consequências
Vale para todos os cenários, sem lista de peças que abrem. Bem atrás da fogueira as chamas cobrem o robô quase todo, e ele
some por um instante: foi a escolha feita. A medida custa um desenho a mais do recorte, no máximo cinco vezes por
segundo, e só quando o robô ou a câmera se mexem.

## Alternativas consideradas
Abrir só a parte acima da cintura: a fogueira ainda ficava furada.
Marcar à mão as peças que abrem: esquece peça nova, e um tronco largo de longe não tapa nada.
Raios do robô até a câmera no processador: caro contra as folhas e sem saber do recorte delas.

## Revisitar quando
O robô sumir com frequência atrás de algo que não conta, ou a medida pesar em celular.
