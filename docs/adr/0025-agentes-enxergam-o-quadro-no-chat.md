# 0025. Os agentes enxergam o quadro no chat, cada um pelo seu papel

- Status: Aceito
- Data: 2026-12-06
- Complementa: [0014](0014-time-de-agentes-com-papeis.md) (papéis do time) e
  [0020](0020-lider-delega-ao-time-com-limites.md) (o Líder delega)

## Contexto
O prompt do chat do time levava o papel do agente, as últimas 12 mensagens da conversa e os cards citados
com `#N`. Nada do quadro. O Revisor revisou o card 7 às 06:11 ("VEREDITO: AJUSTAR") e às 12:26, na DM,
respondeu "ainda não fiz nenhuma revisão neste chat". O Sato pergunta sobre o que acabou de acontecer e
o agente não sabe. Os agentes Hermes até têm `kanbagent.sh card N`, mas precisam saber o número; os
Claude do chat não têm ferramenta nenhuma.

## Decisão
O worker do chat monta, a cada resposta, um retrato do quadro a partir do banco (`kanbagent_board.py`, sem
chamar modelo) e põe no prompt como dado:
- **Líder:** o processo todo. Cards por etapa em cada projeto, cards em andamento com de quem é a vez
  (revisão feita = vez do Sato) e os últimos 12 acontecimentos de todos os quadros.
- **Mapeador, Planejador, Programador, Revisor:** o próprio trabalho. A última ação por inteiro (a revisão,
  o plano, o PR; do Mapeador, a proposta do card), até 8 cards em que agiram com o que os outros fizeram
  depois, e os cards que estão na etapa deles agora em qualquer projeto, onde podem começar.
- **Todos:** se o Sato cita um projeto pelo slug ou nome (palavra inteira), o quadro desse projeto. Card
  citado com `#N` passa a levar também os últimos 6 acontecimentos.
- O Vendedor fica de fora: fala com visitantes e não conhece o quadro.

Eventos antigos com autor `hermes`/`claude` (antes dos papéis) contam para o papel pelo tipo: veredito é do
Revisor, plano é do Planejador, PR é do Programador, proposta é do Mapeador. Falha ao montar o retrato
nunca derruba a resposta: o prompt sai sem ele.

## Consequências
- "Me explica sua última revisão" e "o que rolou no sato-agents-lab?" funcionam sem o Sato citar card.
- Quando o Líder delega, o agente pedido já recebe o próprio trabalho no prompt.
- O prompt cresce ~2–5 mil caracteres por resposta (limites fixos por seção). O quadro é pessoal, poucos
  cards; a leitura é de no máximo 400 eventos.
- Continua leitura só: o retrato não dá ao agente nenhum poder de mover card.

## Alternativas consideradas
- Dar ferramenta de leitura do quadro a todos os agentes: os Claude do chat rodam sem ferramentas de
  propósito (custo e risco); e o agente teria de lembrar de chamar.
- Memória do agente (o perfil Hermes guarda o que fez): depende do modelo anotar, e o Claude não tem.

## Revisitar quando
O quadro passar de centenas de cards ativos (aí resumir por projeto ou paginar), ou o prompt ficar caro
demais nos motores pagos.
