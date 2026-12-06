# 0026. O Revisor revê o veredito do card na conversa

- Status: Aceito
- Data: 2026-12-06
- Complementa: [0019](0019-ideias-nascem-no-chat-e-quadro-por-projeto.md) (ação do agente por bloco na
  resposta) e [0025](0025-agentes-enxergam-o-quadro-no-chat.md) (os agentes enxergam o quadro)

## Contexto
O veredito que vale no card é o resultado do último pedido de revisão (`agent_jobs`, tipo
`revisao_codigo`): é o que o card mostra ("pode aprovar" / "pede ajustes") e o que o Reprovar leva de volta
para a execução. No card 7, o Sato discutiu a revisão com o Revisor no chat, o Revisor concluiu que os 4
pontos não bloqueavam (C1–C4 ok) e reescreveu o veredito como APROVAR, mas só na conversa. O card seguiu
"pede ajustes", e o Revisor disse que não tinha como mudar: só lê o quadro.

## Decisão
- Só o Revisor, no chat (DM ou grupo do card), pode terminar a resposta com
  `<novo_veredito card="N">VEREDITO: APROVAR|AJUSTAR …</novo_veredito>`. O worker do chat valida e grava;
  o modelo não ganha ferramenta de escrita, como no `<novo_card>` do Mapeador.
- Regras: card em Revisão de código, sem agente trabalhando nele; no grupo, só o card do grupo; o texto
  começa com a linha do veredito; APROVAR exige `ok` em todo critério não visual (a mesma regra da
  revisão automática, `kanbagent_review.enforce`).
- Gravar = um pedido `revisao_codigo` concluído com o texto novo (passa a ser o veredito do card) e um
  comentário do Revisor na linha do tempo com a nota "revisto no chat". O veredito anterior continua no
  histórico. O texto também vai como comentário no PR (cópia; se falhar, o card já vale e o chat avisa).
- O bloco vira a confirmação (ou o motivo da recusa) na mensagem. Aprovar a entrega e o merge continuam
  sendo do Sato, pelo botão do card.

## Consequências
- O Sato discute a revisão, o Revisor muda de ideia e o card reflete isso sem rodar a revisão de novo.
- O modelo pode errar o formato; a recusa fica visível e nada muda no card.
- Mais um caminho que escreve no quadro a partir do chat; fica restrito a um agente, uma etapa e um campo.

## Alternativas consideradas
- Dar ao perfil Hermes do Revisor uma ferramenta de escrita na API: amplia o que o modelo pode fazer
  sozinho e não serve aos agentes Claude do chat.
- Rodar a revisão automática de novo com a conversa no prompt: caro, lento e pode chegar a outra
  conclusão que a combinada.

## Revisitar quando
Outros agentes precisarem corrigir o próprio produto pelo chat (o Mapeador a proposta, o Planejador o
plano): aí um mecanismo comum de "ação pelo chat" por papel.
