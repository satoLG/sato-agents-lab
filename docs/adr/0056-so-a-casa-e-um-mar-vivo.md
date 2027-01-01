# 0056. Só a casa à beira-mar na home, com um mar em que se boia e mergulha, e plantas mais simples

- Status: Aceito
- Data: 2027-01-01

## Contexto

A home oferecia quatro cenários, e o cuidado se dividia entre eles. O Léo pediu que a casa à beira-mar seja o único, com
a floresta guardada para ser ligada a ela depois. Pediu também plantas mais artísticas, mais simples e em menor número,
grama fofa, e um mar de verdade: o robô boia, navega como um barquinho, mergulha e encontra vida perto da ilha e mar
aberto ao longe. Antes, na água funda, ele só deslizava a uma altura fixa, e não havia nada embaixo da superfície.

## Decisão

- **Um cenário na página.** A escolha saiu das configurações. Floresta, laboratório e Desenhos seguem inteiros no código
  e nos testes, atrás do evento `home:scenario`, e a home só baixa a casa. Os Desenhos ainda cobrem a falta de 3D.
- **A água empurra pelo que está submerso.** O motor recebe a altura da superfície, com as ondas, e o fundo. O mesmo
  motor serve à floresta: sem essas medidas, vale a regra antiga.
- **Mergulhar tem três portas:** tecla, botão que só aparece em água funda e o golpe depois do pulo duplo.
- **As ondas do robô mexem a própria malha do mar**, com a conta do shader repetida em JavaScript para ele boiar nelas.
- **O recife é gerado no navegador**, a partir de poucas formas, e colado numa malha por trecho da costa. Só é
  desenhado debaixo d'água; nessa hora o que está acima não é.
- **A luz no fundo sai das ondas.** Os raios do sol entortam na superfície que se vê e caem na altura real do chão; o
  desenho pronto que se repetia saiu do mar e ficou só no córrego da floresta.
- **Cada copa é uma bola lisa com folhas só na borda.** São 21 árvores e cerca de 130 moitas, com desenho próprio; as
  folhagens da floresta continuam as dela.

## Consequências

A home baixa menos coisa depois de abrir. Jogos do laboratório e da floresta ficam fora do alcance do visitante, e a
história perde a opção "Defender o lab". O sol e a sombra do chão foram assados de novo; mudar o lugar de uma planta
continua pedindo `ground`. Debaixo d'água o celular recebe menos corais e peixes.

## Alternativas consideradas

- Apagar os outros cenários: a floresta volta, e o laboratório tem um jogo pronto.
- Simular a água em partículas ou numa grade: caro no celular, e a onda que importa é a do robô.
- Modelar o recife no Blender: mais um arquivo para baixar, sem ganho visível atrás da cor da água.
- Manter as árvores da floresta com menos folhas: pareciam ralas, não simples.

## Revisitar quando

A floresta for ligada à casa, ou quando o laboratório voltar por outro caminho.
