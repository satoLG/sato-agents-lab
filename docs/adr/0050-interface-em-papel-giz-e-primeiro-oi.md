# 0050. A interface é de papel, a abertura é em giz e a conversa começa com um "oi"

- Status: Aceito
- Data: 2026-12-28

## Contexto

Depois do ADR 0049 ainda sobrava vidro (botões, composer, menus, diálogos, HUD). A abertura em SVG completava os traços
de repente quando o carregamento era rápido ou travava a página. A primeira visita mostrava tudo de uma vez, com duas
apresentações e três sugestões, e o celular não tinha como tirar os botões da frente. O Léo pediu um começo limpo.

## Decisão

- **Tudo é papel.** `home-paper.css`, carregada por último, troca o vidro por folhas com grão, borda de lápis e papel
  levemente translúcido. Os ícones vêm de `icons/sketch.svg`, um sprite desenhado à mão que segue o ADR 0011.
- **Abertura em giz num canvas.** Os traços são desenhados um a um, com duração mínima de 3,8 s. Cada quadro avança no
  máximo 34 ms de desenho: se a página travar, o desenho continua de onde parou. Com movimento reduzido ele aparece pronto.
- **Primeira visita só tem o "oi".** Depois que o robô chega aparece um balão ("hey" em inglês). A resposta apresenta o
  Sato Agent e só então surge o resto. Quem já tem conversa salva entra direto. Substitui a apresentação em duas etapas
  e as sugestões iniciais.
- **O menu `/` mostra só o `/mimic`.** Os outros comandos continuam valendo quando digitados.
- **Botões recolhíveis.** Um botão guarda rodapé e cabeçalho; sobra um para trazer tudo de volta (ou `Esc`). No toque,
  recolhido: metade esquerda anda, metade direita olha e um toque curto pula.
- **Reticências na linha de base.** A Klee One centraliza o `…`; esse caractere passa a vir da Nunito.

Substitui do ADR 0049 a abertura em SVG e a saudação como título. O céu, o texto sobre a cena e as fontes continuam.

## Consequências

A primeira visita pede um toque antes de qualquer outra coisa. O "oi" e a resposta ficam na conversa em memória. O
endpoint de sugestões não alimenta mais botões iniciais. A abertura leva pelo menos 3,8 s mesmo em máquina rápida.

## Alternativas consideradas

- Rive: o arquivo `.riv` é criado no editor da Rive e precisa de um runtime a mais no repositório (ADR 0006). Um canvas
  pequeno e próprio entrega o traço de giz e o controle quadro a quadro.
- Animar os paths SVG: não dá a textura de giz e continuava preso ao relógio real.

## Revisitar quando

Houver desenhos feitos num editor de animação, ou visitantes abandonarem a página antes do "oi".
