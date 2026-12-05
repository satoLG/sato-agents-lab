# 0023. Motor e reserva configuráveis por agente

- Status: Aceito
- Data: 2026-12-04
- Complementa: [0022](0022-agentes-ajustaveis-sem-codigo.md) (ajustes sem código) e
  [0014](0014-time-de-agentes-com-papeis.md) (papéis do time)

## Contexto
O motor de cada agente estava no código: Líder, Mapeador e Revisor no Hermes (OpenRouter grátis),
Planejador e Programador no Claude. Quando o provedor batia limite ou caía, a mensagem falhava e o Sato
mandava de novo. O Sato quer trocar o provedor mantendo o agente (nome, papel, instruções) e escolher,
por agente, se ele troca sozinho para uma reserva.

## Decisão
- Motor é uma string: `hermes` (perfil do agente com o modelo do perfil), `hermes:dono/modelo` (mesmo
  perfil, `hermes -m`) ou `claude:haiku|sonnet|opus` (Claude Code sem ferramentas). Fica em
  `agent_settings` com `reserva` (liga/desliga) e `motor_reserva`.
- `kanbagent_team.engines(slug)` devolve a ordem de tentativa: principal e, se ligada, a reserva.
- Chat: `kanbagent_chat.answer` tenta cada motor; falha = código diferente de 0, exceção ou resposta
  vazia. Grava `motor` e `aviso` na mensagem; o chat mostra "pela reserva".
- Proposta e revisão: `kanbagent_hermes.run_chain` faz o mesmo só com motores Hermes, porque a etapa
  precisa das ferramentas e skills do perfil. Por isso Mapeador e Revisor só aceitam motores Hermes.
- Execução (plano e tarefas) continua no Claude Code com o modelo escolhido pelo plano: trocar o motor
  do Planejador/Programador muda só o chat deles. O Vendedor (persona da home) não troca.
- O id de modelo é validado (`dono/modelo[:variante]`, até 100 caracteres) e vai como argumento, sem
  shell.

## Consequências
- Limite ou queda do provedor principal não derruba a conversa de quem tem reserva; a troca fica visível.
- Uma tentativa a mais custa tempo (o principal pode esgotar o tempo antes) e, em modelo pago, dinheiro.
- Há duas camadas de reserva no Hermes: `fallback_providers` do perfil e a reserva do kanbagent.
- Os evals medem o motor salvo; trocar motor muda o resultado.

## Alternativas consideradas
- Reserva global para o time: mais simples, mas o Sato quer decidir por agente.
- Claude como motor do Mapeador/Revisor: perderia as ferramentas do perfil na proposta e na revisão.
- Trocar o modelo da execução: o plano já escolhe o modelo por tarefa (regra de custo do Planejador).

## Revisitar quando
O Claude Code ganhar as ferramentas que a proposta e a revisão usam, ou a reserva precisar de regra por
tipo de erro (só limite, não erro de prompt).
