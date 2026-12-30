# 0054. Coisas que se mexem na casa, planta igual de longe e câmera que não entra em nada

- Status: Aceito; substitui a troca de modelo por distância do [0034](0034-grama-na-gpu-e-troca-gradual.md) e a troca das folhas do [0044](0044-folha-toma-a-forma-do-gemeo.md)
- Data: 2026-12-30

## Contexto

O dono andou pela casa à beira-mar no iPhone e viu a mesma família de defeitos em vários cantos: madeira dentro de
madeira, pedras do caminho umas nas outras, cortina por cima da prateleira, pé enterrado no estofado e câmera dentro do
morro. Também queria tocar nas coisas: portas, cortinas, roupa no varal e caixa de correio. E as plantas cresciam,
encolhiam e sumiam conforme ele chegava perto, mesmo com a troca gradual dos ADRs 0034 e 0044.

## Decisão

- **O que se mexe é peça separada.** Portas, bandeira, tampa e carta da caixa de correio saem do Blender como malhas
  próprias, fora da luz assada das paredes. `home-props.js` guarda o estado e a mola de cada uma; `home-touch.js` liga
  isso ao botão de mão que já existia. A porta da frente também abre empurrada pelo robô; a da praia só pela mão.
- **Tecido é uma malha de pontos na CPU.** `home-cloth.js` simula cortina e varal com poucas centenas de pontos. A
  cortina corre numa vara acima da janela e para de ser calculada quando assenta. O varal segue o vento e o robô.
- **Uma planta tem um modelo só, a qualquer distância.** O modelo leve quase não economizava, porque as plantas são uma
  parte pequena do que a cena desenha. Só o navegador que desenha por software usa o leve, sempre. No fim do alcance, já
  na névoa, a planta recolhe para o chão.
- **A câmera pergunta antes de ir.** `camera-guard.js` vale para conversa, passeio e a volta entre os dois. Ele procura o
  lugar mais perto do pedido que fique acima do chão, abaixo do teto e fora dos objetos.
- **O pé segue o que está desenhado.** `scene-solid.js` lê os triângulos da casa e das pedras uma vez e responde duas
  perguntas: a que altura está a superfície sob o pé e se há algo num cubo de 12,5 cm. A sombra se deita na mesma
  superfície. As pedras grandes viraram três degraus redondos para o robô, em vez de um cilindro.

## Consequências

Desenhar as plantas inteiras custa algumas dezenas de milhares de triângulos a mais, compensados pela casa mais leve. A
leitura dos triângulos acontece durante o carregamento, em fatias, e as pedras só quando alguém chega perto. Quem criar
um objeto que se mexe precisa dizer o obstáculo, o som e a posição do toque. Desempenho no iPhone ainda não medido.

## Alternativas consideradas

- Troca ainda mais lenta entre os modelos: continua visível, porque as folhas dos dois não coincidem.
- Tecido na GPU: mais rápido com muitos panos, mas exige textura de estado e leitura de volta para o obstáculo.
- Afastar a câmera por raio contra as malhas: caro com 160 mil triângulos no celular e falha quando ela já está dentro.

## Revisitar quando

O iPhone cair abaixo de 30 quadros por segundo no jardim, ou outro cenário passar de uma dezena de tecidos.
