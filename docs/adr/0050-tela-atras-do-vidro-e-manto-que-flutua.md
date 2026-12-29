# 0050. A tela do computador é impressa por cima do filtro, atrás de um vidro, e o manto cai aberto

- Status: Aceito; muda a queda do manto do [0032](0032-manto-do-robo-simulado-no-navegador.md) e abre uma exceção no [0042](0042-visual-de-anime-retro-por-cima-da-cena.md)
- Data: 2026-12-28

## Contexto

O Léo apontou quatro coisas na cena: o manto da chegada caía embolado, atravessava a si mesmo e assentava torto; a tela
do computador do minigame não parecia estar atrás de um vidro; à noite saía luz pela borda dela; e as letras do jogo
ficavam borradas com o visual de anime retrô, que devia continuar igual no resto da cena.

## Decisão

- **A tela é desenhada de novo depois do filme.** `anime-look.js` aplica o visual ao quadro inteiro, como antes, e no
  fim desenha só o vidro da tela por cima, no tamanho real do canvas. A profundidade da cena diz onde é a tela que se
  vê, então o que passa na frente continua na frente, e o desenho para antes do contorno do robô. A cor é a do filme, sem
  pincel, sem separação de cores e quase sem grão. Um portal ou a bola de energia, que são transparentes e não entram
  na profundidade, apagam essa camada em 1/4 s.
- **Cada pixel do jogo tem borda nítida em qualquer distância** (`glassPixels` em `crt-glass.js`), e de longe a imagem
  cai para cópias menores, sem cintilar. A textura continua com 288×216: o borrão vinha do filtro, não dela.
- **O vidro é um shader só**, usado na cena e na camada final: superfície curva, cantos arredondados, uma linha escura
  a cada duas linhas da imagem (some antes de virar ruído), brilho leve em volta do que é claro, reflexo de janela de
  dia e do lampião à noite. Nada se mexe nele.
- **O halo em volta da tela sai.** Era um plano de luz somada, 2,4 vezes maior que a tela, com um buraco no meio. De
  frente cobria a carcaça; de lado o buraco saía do lugar e a borda acendia. A luz que a tela joga nos botões e no
  robô é outra (`PointLight`) e fica.
- **O manto cai numa forma que não se dobra.** O ar o segura de leve num manto que só abre ou fecha em volta do próprio
  eixo: desce em pregas, abre, flutua e é vestido. O tecido continua simulado e sem teste contra si mesmo.

## Alternativas consideradas

- Máscara para as passadas do filtro pularem a tela: no celular o quadro é menor que o canvas, e a tela continuaria
  borrada na ampliação.
- Só aumentar a textura: não muda nada, o filtro vem depois dela.
- Colisão do tecido contra ele mesmo: segura parte dos cruzamentos e custa caro demais por quadro num celular.

## Consequências

- Uma passada a mais, do tamanho da tela do computador, e só no cenário da casa.
- A tela fica mais nítida que o resto da cena, de propósito: é a única coisa ali que se lê.
- Uma peça transparente nova na frente da tela precisa apagar essa camada, como o portal.
- O manto vestido ainda pode se atravessar em movimentos bruscos, como no 0032.

## Revisitar quando

Outra coisa da cena precisar ser lida através do filtro, ou a camada pesar no celular.
