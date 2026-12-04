# 0020. O Líder delega ao time no chat, com limites

- Status: Aceito
- Data: 2026-12-04
- Complementa: [0014](0014-time-de-agentes-com-papeis.md) (papéis do time) e
  [0019](0019-ideias-nascem-no-chat-e-quadro-por-projeto.md) (ação do agente por bloco na resposta)

## Contexto
No chat do time, o Líder só dizia "fale com o Planejador": o Sato tinha de abrir outra conversa, repetir
o contexto e voltar. Plataformas de time de agentes deixam um agente coordenador passar o pedido adiante.
O risco é conhecido: agentes chamando agentes sem fim, gastando modelo sem o Sato ver.

## Decisão
- Só o Líder delega, terminando a resposta com `<delegar para="slug">pedido</delegar>`. O servidor (worker
  do chat) valida e grava; o modelo não ganha ferramenta nem acesso à API, como no bloco do Mapeador.
- O agente pedido responde na mesma conversa em que o Sato está (DM do Líder ou grupo do card), com o
  pedido no prompt. Quando todos respondem ou falham, o Líder fecha a rodada para o Sato.
- Limites: só para `requisitos`, `planejador`, `programador` e `revisor`; até 2 por resposta; uma rodada (o
  fechamento não delega); 20 pedidos em 24 h. O excesso vira aviso visível na mensagem do Líder.
- Os pedidos não mexem no quadro: mover card, aprovar e fazer merge continuam sendo do Sato.

## Consequências
- O Sato pergunta uma vez e recebe a resposta do time junta, vendo cada mensagem no chat.
- Cada pedido é uma chamada de modelo (Claude para Planejador e Programador); o teto diário segura o custo.
- `agent_messages` ganha `origem`, `tipo` e `pedido` (adicionadas sozinhas em bancos antigos).

## Alternativas consideradas
- Encadear sem limite (o agente pedido também delega): mais poderoso, mas sem garantia de parar.
- Delegar abrindo a DM do agente: espalha a conversa e o Sato perde o fio.

## Revisitar quando
O teto diário for atingido com frequência, ou o Sato quiser que o pedido mova o card (aí entra aprovação
explícita, item de fluxos configuráveis).
