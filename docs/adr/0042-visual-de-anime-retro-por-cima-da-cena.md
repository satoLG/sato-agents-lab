# 0042. O visual de anime retrô é uma camada por cima da cena, e uma escolha

- Status: Aceito; a parte da escolha foi substituída pelo [ADR 0047](0047-anime-retro-e-o-unico-visual.md)
- Data: 2026-12-27

## Contexto

O Léo pediu para a home poder ter cara de anime antigo, pintado em celuloide e filmado em película, como o jogo
Orbitals explica no blog da Unreal: personagem em tons chapados com contorno a tinta e poucos desenhos por segundo,
cenário pintado à mão, e tudo passando pelo mesmo filme.

A home já tem quatro cenários, travessia por fenda, chegada, exploração e três jogos, e roda em celular. Refazer cada
modelo nesse estilo dobraria o que existe. No primeiro protótipo, simular o robô a 12 quadros por segundo fez o pano
e o olhar tremerem.

## Decisão

- **É uma escolha, e o padrão não muda.** Configurações > Visual tem "Original" e "Anime retrô". A escolha fica no
  aparelho (`localStorage`). O módulo `static/js/anime-look.js` só é baixado por quem escolhe.
- **Uma camada só, para todos os cenários.** A cena é desenhada como sempre, numa textura em vez da tela. Dali saem
  a pintura (pinceladas que juntam o detalhe fino e ficam presas ao cenário, não à tela), a tinta do contorno, o
  brilho e a película (grão, cor, vinheta). Cenário novo ganha o visual sem trabalho extra.
- **O robô troca de material, não de modelo.** Um tom claro e um de sombra, com três luzes: dia, lâmpada e luar. Cada
  parte dele escreve um número na transparência da textura, e o contorno sai onde o número muda.
- **Segura-se o desenho, não a simulação.** Pano, olhar e passos seguem a cada quadro; o que se mostra é o mesmo
  desenho por 1/12 s, levado junto com o robô. Os pés ficam de fora, para não escorregar. Na chegada, na travessia e
  nos jogos nada é segurado.
- **Celular tem versão leve.** Teto de 1,5 milhão de pixels em vez de 2,4, menos amostras por pincelada, uma passada
  a menos de brilho e suavização de bordas 2x.
- **Se não der, volta sozinho.** Módulo que não carrega ou shader recusado pela placa devolve o visual original, desmarca
  a opção e avisa nas configurações.

## Alternativas consideradas

- Só um filtro por cima da imagem pronta: barato, mas o robô continuaria com sombra suave de 3D e sem contorno.
- Contorno com uma casca invertida em volta do robô: dobra os triângulos e falha no pano rasgado.
- Pintar os traços nos modelos pelo Blender: fica melhor de perto e continua possível, como um passo seguinte.
- Trocar o visual da casa toda para anime: tira de quem prefere o atual e cobra o custo de todo mundo.

## Consequências

Tudo que é desenhado passa por `draw()`, em `home-scene.js`; efeito novo na tela entra ali. Material novo no robô
precisa ser `MeshStandardMaterial` para ganhar o tom chapado. O detalhe fino fica um pouco menos nítido, de propósito.
O custo medido está na tabela de orçamentos; num celular de verdade ainda não foi medido, e a redução automática de
resolução da cena vale aqui também.

## Revisitar quando

Um celular comum não segurar 30 quadros por segundo com o visual ligado, ou a maioria preferir o anime como padrão.
