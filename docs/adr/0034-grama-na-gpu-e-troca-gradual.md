# 0034. Grama gerada na placa de vídeo e troca gradual de detalhe na floresta

- Status: Aceito; a troca de detalhe foi substituída pelo [0054](0054-coisas-que-se-mexem-e-planta-igual-de-longe.md)
- Data: 2026-12-24

## Contexto

Na floresta nova (ADR 0033) a troca entre o modelo completo e o leve acontecia de uma vez, a cerca
de 10 a 16 m da câmera, e os tufos de grama surgiam a 17 m: bem na frente de quem anda. O Léo também
preferia a grama de lâminas de antes, na cor do chão, e folhas mais leves, no espírito de jogos de
aventura como Breath of the Wild.

## Decisão

- A grama volta a ser procedural (`static/js/forest-grass.js`): dois tapetes de lâminas que acompanham
  a câmera. Cada lâmina lê numa textura a altura e o verde do chão, e usa a mesma função de cor e a
  mesma luz assada do terreno. Nada é recalculado na CPU.
- A troca para a versão leve começa a 21 m (14 m no celular) e leva alguns metros. As duas versões
  aparecem juntas e trocam folha a folha. O sumiço no fim do alcance é igual, já na névoa.
- Copas e arbustos são tufos redondos de folhas soltas, com a luz da bola inteira e não de cada folha.

## Consequências

- Em cena há mais triângulos (até 400 mil no desktop, 270 mil no celular), com o mesmo número de desenhos.
- Numa caminhada medida quadro a quadro, os trechos da tela que mudam por causa da troca caem de 112
  para 7 por passo de 25 cm.
- Um só lugar decide onde há grama: `soilAt`, em `static/js/forest-layout.js`.

## Alternativas consideradas

- Pontilhar a troca pixel a pixel: some no movimento, mas parado vira uma trama de pontos visível.
- Espalhar as lâminas pelo mapa inteiro na CPU: mais memória e tempo de carga para o mesmo resultado.

## Revisitar quando

O celular não segurar 30 quadros por segundo na floresta.
