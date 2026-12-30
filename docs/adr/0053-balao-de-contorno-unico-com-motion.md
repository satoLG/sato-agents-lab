# 0053. O balão de fala é um contorno só, com a perninha, animado com Motion

- Status: Aceito
- Data: 2026-12-30

## Contexto

O balão do "oi" era uma `div` com um triângulo de CSS embaixo. A perninha não se juntava ao corpo, só saía por baixo e
não acompanhava o robô quando a câmera ou a tela mudavam. O Léo pediu um balão inteiriço, com a perninha vindo de
qualquer lado e abrindo com animação de verdade.

## Decisão

- **Corpo e perninha são um único caminho SVG** (`static/js/speech-balloon.js`): um contorno, um preenchimento de papel
  e uma sombra. A perninha começa na direção da própria borda, então não há emenda para esconder.
- **O balão escolhe o lado** em que cabe sem cobrir a cabeça nem sair da tela, e a ponta termina na cabeça de quem fala.
  Tudo é recalculado quando o robô, a câmera, o texto ou a tela mudam.
- **Motion (motion.dev, MIT) anima abrir, fechar e apertar.** Uma gota sai do robô puxando a perninha e se enche; ao
  fechar, volta para ele. Só `animateValue` é empacotado, em `static/vendor/motion.module.js`, por
  `npm run build:motion`, sem CDN (ADR 0006).
- **Movimento reduzido** abre e fecha na hora.
- **Todo balão com perninha usa este componente.** Hoje só o "oi" tem. As respostas do robô seguem sem balão (ADR 0049).

## Consequências

São cerca de 13 KB a mais comprimidos. A área que o balão precisa deixar livre é o `padding` da camada dele. Atualizar
o Motion pede rodar o script de novo.

## Alternativas consideradas

- Triângulo de CSS melhor alinhado: continua sendo duas peças, com emenda na borda e na sombra.
- Imagem pronta de balão: não estica com o texto nem muda a perninha de lado.
- Animar só com CSS: não interpola um contorno cuja quantidade de pontos muda.

## Revisitar quando

Um balão precisar apontar para mais de uma pessoa, ou o navegador ganhar um recurso nativo que faça o mesmo.
