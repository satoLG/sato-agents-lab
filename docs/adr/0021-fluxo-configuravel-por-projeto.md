# 0021. Fluxo configurável por projeto: gatilho → agentes → aprovação

- Status: Aceito
- Data: 2026-12-04
- Complementa: [0019](0019-ideias-nascem-no-chat-e-quadro-por-projeto.md) (quadro por projeto) e
  [0013](0013-proposta-aprovada-e-a-spec.md) (a proposta aprovada é a spec)

## Contexto
O caminho do card era fixo e cada passo esperava o Sato arrastar o card, inclusive os que não são
decisão: pedir a proposta logo depois de contar a ideia ao Mapeador e começar a execução logo depois
de aprovar. Plataformas de agentes deixam montar o fluxo (gatilho, quem age, onde se aprova). O
kanbagent precisa disso sem abrir mão das duas decisões que são do Sato.

## Decisão
- Fluxo por projeto em `project_flows`, com opções nomeadas (`FLOW_OPTIONS`), não um editor de passos
  livre: `auto_propor` (card criado → proposta) e `auto_executar` (proposta aprovada → execução, se há
  repositório).
- Aprovar a proposta e aprovar o merge continuam do Sato e não aparecem como opção; pedir uma opção
  desconhecida é erro.
- O passo automático é dado pelo Líder (`hermes`), na mesma transação do gatilho, e abre o pedido ao
  agente como se o Sato tivesse arrastado. O sync com o GitHub não dispara passos; voltar para Ideia
  não repropõe.
- A página Projetos mostra o fluxo como linha do tempo, com interruptores nos passos automáticos e
  cadeados nas aprovações.

## Consequências
- Com o fluxo ligado, o Sato conversa com o Mapeador e a próxima ação dele é aprovar a proposta.
- Execução automática gasta Claude sem um clique a mais depois da aprovação; o Sato liga por projeto.
- Opções novas (rotinas agendadas, revisão extra) entram como colunas novas, com teste.

## Alternativas consideradas
- Editor de fluxo com passos livres (n8n-like): flexível, mas deixaria remover as aprovações do Sato e
  pede um motor de fluxo que o kanbagent não precisa para dois atalhos.
- Configuração global: projetos diferentes pedem ritmos diferentes (um repositório de teste pode
  executar sozinho, o site não).

## Revisitar quando
Aparecer um terceiro passo automático pedido pelo Sato, ou gatilhos que não são mudança de etapa
(agenda, evento do GitHub).
