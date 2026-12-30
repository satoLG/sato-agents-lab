# 0044. Folha toma a forma da versão leve, e luz não mexe no recorte do robô

- Status: Aceito; a troca das folhas foi substituída pelo [0054](0054-coisas-que-se-mexem-e-planta-igual-de-longe.md)
- Data: 2026-12-27

## Contexto
No celular, andando pela floresta, dava para ver folhas aparecendo e sumindo ao longe. Desde a ADR 0040 o tronco toma a
forma do gêmeo leve, mas as folhas ainda trocavam por sorteio: pedaços de um modelo apagavam enquanto pedaços do outro
acendiam, e cada um piscava de uma vez.

No visual de anime (ADR 0042), o robô perdia o contorno em alguns trechos, às vezes só em metade do corpo. O traço sai do
alfa da imagem da cena, onde cada peça do robô tem um número. Os raios de sol são retângulos de luz somada, e a soma
também subia o alfa: dentro do retângulo o número se perdia.

## Decisão
- **Folha também toma a forma do gêmeo.** `leavesOn` em `forest-models.js` leva cada folha até a mais próxima do gêmeo
  com o mesmo desenho, e toda folha do gêmeo recebe ao menos uma. No fim da passagem os dois modelos coincidem, e só
  então um entra no lugar do outro. Folha sem par se recolhe para onde nasce. Nada é apagado no caminho.
- **Quem sai de cena por estar longe** afunda no chão com as folhas se recolhendo, sem sorteio.
- **Luz só soma cor.** `lightOnly` em `home-environments.js` faz todo material aditivo de um cenário deixar o alfa em paz.

## Consequências
Durante a passagem se desenha um modelo, e não dois: a cena da floresta gasta um pouco menos. Em troca, cada vértice de
folha dos modelos de perto guarda também o destino (posição, normal e cor). O modelo leve de uma planta nova precisa usar
os mesmos desenhos de folha do modelo de perto; um desenho que só exista no leve apareceria de uma vez.

## Alternativas consideradas
Encolher cada folha até o talo em vez de apagar: pior nas folhas grandes, que cresciam e sumiam à vista.
Levar a troca para mais longe: passa do limite de triângulos do celular.

## Revisitar quando
Um modelo leve deixar de ter os mesmos desenhos de folha, ou um efeito de luz fora dos cenários apagar o contorno.
