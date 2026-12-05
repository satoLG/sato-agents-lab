# 0022. Agentes ajustáveis sem código, dentro do papel

- Status: Aceito
- Data: 2026-12-04
- Complementa: [0014](0014-time-de-agentes-com-papeis.md) (papéis do time) e
  [0020](0020-lider-delega-ao-time-com-limites.md) (nomes usados nas delegações)

## Contexto
Nome, descrição e instruções de cada agente estavam no código (`kanbagent_team.AGENTS` e os prompts dos
workers). Para o Sato pedir "critério sempre com teste automatizado" ao Mapeador ou trocar o modelo do
chat do Planejador era preciso um PR. Plataformas de times de agentes deixam editar o agente na tela.

## Decisão
- Tabela `agent_settings` guarda, por agente, só o que difere do padrão (JSON). `kanbagent_team.agent()`
  junta os dois; o código continua sendo o padrão e a lista de campos permitidos (`editable`).
- Editável: nome (vira @menção; o padrão continua valendo), cargo, frase curta, resumo, cor, "faz", "não
  faz", instruções (até 2000 caracteres) e, para os agentes Claude, o modelo do chat.
- As instruções entram no fim de todos os prompts do agente: chat e a tarefa da etapa (proposta, plano,
  cada tarefa da execução, revisão do PR), com o aviso de que não vencem as regras do pedido.
- Fora de alcance: motor, perfil do Hermes, etapa, permissões, limites e o modelo da execução. O
  Vendedor só muda a aparência: ele é a persona pública da home.
- A leitura dos ajustes é só leitura e com cache curto, porque acontece dentro de transações de escrita
  do chat (ler pelo `_connection` esperaria o próprio lock).

## Consequências
- Ajustes de foco e estilo não pedem PR e valem a partir da próxima mensagem ou pedido.
- Instruções são texto para o modelo: podem ser ignoradas, e uma instrução ruim piora a saída do agente.
  As regras que importam (quem aprova, quem move, o que executa) continuam no servidor.
- Os evals medem o agente com os ajustes que estiverem salvos; mudar instruções muda o resultado.

## Alternativas consideradas
- Editar o SOUL/perfil do Hermes pela página: mexe em arquivos do servidor e vale também fora do
  kanbagent (Telegram); fica para o item de provedores.
- Agentes novos criados na tela: os workers chamam papéis fixos; um agente sem etapa só conversaria.

## Revisitar quando
O Sato quiser agentes novos com etapa própria, ou instruções que precisem de versão e comparação (evals
por versão de instrução).
