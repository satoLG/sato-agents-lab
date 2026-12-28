# 0046. A pintura é um lugar do cenário: nuvem com relevo e um ponto de vista

- Status: Aceito
- Data: 2026-12-27

## Contexto
A abertura do site usa uma pintura: um campo verde e uma nuvem enorme. O pedido é que ela seja um lugar em que se anda,
num canto da casa à beira-mar, e que continue parecendo pintada à mão. As nuvens de antes eram faixas coladas no céu:
não mudavam quando se andava e não tinham pincelada.

## Decisão
- **O quadro é um ponto de vista no mapa.** `MEADOW`, em `seaside-layout.js`, define um morro a leste da estrada e de onde
  ele é olhado. Dali, morro, bosque ao longe e nuvem ficam onde a pintura os tem.
- **A nuvem é uma malha com a pintura por cima.** Cada ponto anda na direção de quem olha do `eye`, tanto quanto o relevo
  manda. Desse ponto ela é o quadro, pincelada por pincelada; ao andar, um gomo passa na frente do outro.
- **A mesma pincelada em tudo.** Céu, nuvens e tons do mato saem de `tools/painting/meadow.jpg`. As outras nuvens em volta
  da baía são recortes da mesma pintura.
- **As nuvens são desenhadas logo depois do céu**, no fundo da profundidade, cada uma numa fatia só dela. A terra as cobre
  sem ordenar nada, e duas nuvens que se cruzam não se misturam.
- **A textura não vai em `map`**, porque `home-environments.js` transforma esse campo em pixels grandes.

## Consequências
O antigo gerador de nuvens do Blender saiu. A península ganhou um morro, então o mapa de luz do chão ficou mais largo.
A composição só fecha perto do `eye`: do resto do morro se vê o mar, que a pintura esconde.

## Alternativas consideradas
Pintura num plano ao fundo: não muda ao andar, que é o que denuncia o cenário falso.
Nuvem de volume calculada na placa de vídeo: cara no celular e sem pincelada.
Um cenário novo só para a campina: mais um carregamento, e o pedido era um canto do que já existe.

## Revisitar quando
A pintura da abertura mudar, ou a pessoa puder voar para perto das nuvens.
