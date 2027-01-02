# 0058. A câmera mantém a distância e a casa se abre para ela

- Status: Aceito
- Data: 2027-01-02
- Substitui em parte a [0045](0045-janela-so-para-quem-tapa-o-robo-todo.md): as paredes da casa não abrem mais janela redonda

## Contexto

A câmera era puxada para perto sempre que uma parede entrava na frente. Ao passar pela porta da casa ela ia de 9,6 m para
0,95 m e voltava em um instante. O zoom escolhido pelo visitante não valia dentro de casa.

## Decisão

- **A distância é do visitante.** Roda e pinça mudam; porta e parede da casa, não (`camera-arm.js`).
- **Na casa, o que está entre a câmera e o robô sai do desenho** (`see-through.js`): com ele dentro, a parede e o telhado do
  lado da câmera; com ele fora, as paredes que o escondem. A troca é gradual e espera 0,45 s antes de desfazer.
- **As vigas só deitam a câmera**, sem aproximar. O que fica a menos de 1,1 m da lente não é desenhado.
- **Em sala fechada sem corte** (templo, gruta) a câmera ainda cede à parede na hora, mas espera 0,35 s para voltar, devagar,
  e antes sobe e gira para o lado com mais espaço.
- **Um jogo a pé pode pedir o enquadramento** (`navigation.lead`): lado, altura, distância e ponto olhado. O visitante que
  gira a câmera continua mandando por 2 s.

## Consequências

Numa simulação a 5 m/s, a distância ficou em 9,60 m na porta da frente, na da varanda, rente à parede e cruzando a sala. A
casa aparece cortada, como casa de boneca, quando o robô está dentro. Cenário novo que queira o mesmo efeito declara `cut`.

## Alternativas consideradas

- Esfera no lugar do raio, com volta amortecida: o solavanco fica mais macio, mas a câmera ainda chega perto na porta.
- Câmera fixa por cômodo: muda o controle no meio do passo.
- Manter a janela redonda: deixa a borda da parede recortada na frente do robô.

## Revisitar quando

Houver uma construção com andares, ou uma sala fechada em que a câmera ainda balance.
