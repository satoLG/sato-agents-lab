# 0027. O Mapeador reescreve a proposta e o Planejador combina o plano pelo chat

- Status: Aceito
- Data: 2026-12-06
- Estende: [0026](0026-revisor-reve-o-veredito-no-chat.md) (o Revisor revê o veredito no chat) aos outros
  agentes que produzem algo no card

## Contexto
Com o ADR 0026 o Revisor grava no card o veredito combinado com o Sato. O Mapeador e o Planejador tinham o
mesmo problema: combinavam na conversa uma proposta ou um plano diferente, mas o card não mudava. O plano
nem existia como dado: o worker de execução planejava e executava no mesmo pedido, e só o resumo ia para a
linha do tempo.

## Decisão
Mesmo mecanismo do 0026: o agente termina a resposta com um bloco, o worker do chat valida e grava, o
modelo não ganha ferramenta de escrita. O bloco vira a confirmação ou o motivo da recusa.

- **Mapeador** — `<nova_proposta card="N">proposta inteira</nova_proposta>`. Só antes da aprovação (Ideia,
  Proposta, Em revisão) e sem agente trabalhando no card; precisa de critérios de aceite (C1, C2…). Grava a
  proposta, guarda a anterior num comentário da linha do tempo (a proposta não tinha histórico) e manda o
  card para Em revisão, onde o Sato aprova. Spec aprovada não muda pelo chat.
- **Planejador** — `<novo_plano card="N">{JSON do PLAN.json}</novo_plano>`. Só com a spec aprovada (Fila
  de execução, Em execução parado, Revisão de código). Valida como a execução valida (`parse_plan`: até 12
  tarefas, arte sempre opus; `plan_gaps`: todo critério e a ADR pedida cobertos). Fica em `card_plans` e
  num comentário. A próxima execução usa esse plano em vez de chamar o planejador; ele só é marcado como
  usado quando as tarefas passam, então uma execução que falha não o perde. Um plano novo substitui o
  pendente.
- Nos dois casos, quem move o card para executar, aprova e faz merge continua sendo o Sato.

## Consequências
- O Sato combina a proposta ou o plano conversando e o quadro reflete na hora; a proposta passa a ter
  histórico de versões reescritas no chat.
- O Planejador do chat não vê o repositório: as instruções das tarefas são mais rasas que as do planejador
  da execução, e "check" vazio é comum. O Programador lê o repositório em cada tarefa e a escada de níveis
  e o teto de gasto continuam valendo.
- Uma execução com plano combinado não ganha o "planeje só o que falta" de uma reprovação: o plano
  combinado é o que vale.

## Alternativas consideradas
- Passar o plano do chat como orientação para o planejador da execução: mantém a leitura do repositório,
  mas o resultado pode sair diferente do combinado com o Sato.
- Dar a esses agentes ferramenta de escrita na API do kanbagent: amplia o que o modelo faz sozinho e não
  serve aos agentes Claude do chat, que rodam sem ferramentas.

## Revisitar quando
Planos combinados no chat falharem mais que os do planejador da execução (aí o chat vira orientação), ou o
Programador também precisar agir pelo chat.
