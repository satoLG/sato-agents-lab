# 0061. Conversa e escolha acontecem dentro da cena, no balão de quem fala

- Status: Aceito
- Data: 2027-01-02
- Continua a [0055](0055-cada-fala-sai-de-quem-fala.md): o mesmo balão serve a qualquer um que fale na cena

## Contexto

A casa ganhou um robô criança que chama para o vôlei, uma passagem escura que leva a outro lugar e objetos que se pegam e
se arremessam. Tudo isso pede respostas do visitante, quase sempre num iPhone, com o polegar. Uma janela de diálogo comum
tiraria a pessoa da cena, e cada módulo fazer o seu balão daria vários desenhos diferentes para a mesma coisa.

## Decisão

- **Um balão para todos** (`scene-talk.js`). É o de contorno único da casa, com a perninha saindo de quem fala. Papel
  creme para gente; escuro, flutuando, para a passagem, que não tem corpo.
- **A resposta fica escrita no balão**, em botões de papel de pelo menos 48 px. Com uma pergunta aberta, os botões de andar
  e agir saem da frente. Vale toque, mouse e teclado (setas, E, números; Esc desiste).
- **A pergunta que tira a pessoa do lugar não empurra resposta**: "Sim" e "Não" têm o mesmo peso e o foco começa no "Não".
  Um toque logo após o balão abrir não conta, porque costuma ser o mesmo que o abriu.
- **O placar fica no alto, no lugar do nome do site** (`volley-hud.js`): rebatidas seguidas, recorde da visita e um X para
  sair. O recorde vive só na aba aberta e só é festejado a partir de três rebatidas.
- **O botão da mão mostra o que vai acontecer**: mão sobre o objeto para pegar, mão com seta para arremessar, bola para
  rebater, balão para conversar, arco para a passagem. Com algo nas mãos ou a bola em jogo, ele fica cheio. Rebater vale no
  encostar do dedo, sem esperar soltar.
- **A travessia escurece numa camada por cima de tudo** (`scene-dark.js`), que também segura os toques enquanto existe.
- Os módulos só cuidam da tela. Onde está quem fala, as regras do jogo e a troca de lugar são da cena.

## Consequências

Um novo personagem só precisa dizer onde está a cabeça e o que perguntar. Em troca, uma pessoa fala por vez: uma
pergunta nova cancela a anterior, e uma fala solta é ignorada enquanto há pergunta. Com o telefone deitado, o botão da mão
foi para junto dos outros, porque no meio cobria quem estava na cena.

## Alternativas consideradas

- Janela de diálogo no centro: simples, mas sai da cena e esconde quem está falando.
- Escolhas numa barra embaixo: briga com o manche e com a conversa, e separa a pergunta da resposta.
- Guardar o recorde para sempre: pediria conta ou dado guardado por uma brincadeira curta.

## Revisitar quando

Duas pessoas precisarem falar ao mesmo tempo, ou uma conversa precisar de mais de três escolhas.
