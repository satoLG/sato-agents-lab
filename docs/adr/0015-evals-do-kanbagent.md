# 0015. Evals do kanbagent: tarefas de PRs antigos, testes escondidos e banco separado

- Status: Aceito
- Data: 2026-11-30

## Contexto
O time de agentes (ADR 0014) muda toda semana: prompts, rubrica de níveis, escada de tentativas,
teto de gasto. Hoje não há como saber se uma mudança melhorou ou piorou o agente. A impressão vem do
último card que deu certo, e o resultado de um modelo não é determinístico: o mesmo card pode passar
hoje e falhar amanhã. Os testes de `tests/` checam o código do site, não a capacidade do agente.

## Decisão
- **Tarefas vêm de PRs mergeados** do próprio repositório: começa no commit antes do merge, o
  enunciado é a proposta com critérios de aceite, e o juiz são os **testes do PR**, escondidos do
  agente (método do SWE-bench).
- **O juiz é determinístico:** os testes escondidos rodam numa cópia limpa. LLM juiz só onde teste não
  alcança, e calibrado contra notas do Sato antes de valer.
- **Mesmo código de produção:** o harness chama `kanbagent_exec.execute` com um `EvalSandbox` que herda
  o `Sandbox` real e troca só `prepare` (checkout do `base_commit`) e `publish` (não publica, julga).
- **Banco separado:** o eval usa um `KANBAGENT_DB_PATH` próprio. Card de eval nunca aparece no quadro
  nem dispara o Revisor ou o sync com o GitHub.
- **Repetição e ruído:** cada tarefa roda N vezes (padrão 3). Uma mudança só conta como melhora se
  passar do piso de ruído medido com o baseline rodado duas vezes, comparando tarefa a tarefa.
- **Ajuste x guardada:** ~25% das tarefas ficam guardadas e só rodam para confirmar uma melhora.
- **Ajuste é humano:** o eval aponta, o Sato decide a alavanca. Sem otimização automática de prompt.
- **Teto de gasto:** `KANBAGENT_EVAL_BUDGET_USD` interrompe a rodada.

## Consequências
- Mudança no agente passa a ter número: taxa de sucesso, custo, tempo e escalonamentos.
- Cada rodada custa de verdade (tarefas × repetições). Rodar só em mudança do agente, não em todo PR.
- Tarefas antigas envelhecem: se o repositório mudar muito, o `base_commit` antigo ainda funciona, mas
  deixa de representar o código atual. Renovar as tarefas de tempos em tempos.
- O conjunto é pequeno (dezenas), então só diferenças grandes são confiáveis.

## Alternativas consideradas
- **Só TDD, o agente gera os próprios testes:** o agente corrige a própria prova (teste espelho, teste
  fraco, mexer no teste em vez do código). Útil dentro do card, inválido como juiz.
- **Benchmark público (SWE-bench):** mede o modelo em repositórios dos outros, não o nosso pipeline,
  nossa rubrica e nosso repositório.
- **Ferramenta pronta (promptfoo, Braintrust, LangSmith):** o difícil aqui é o sandbox e o juiz por
  testes, que já temos. Um script e um JSONL bastam; reavaliar se precisar de painel colaborativo.

## Revisitar quando
- O conjunto passar de ~100 tarefas ou o custo por rodada pesar.
- Entrar um repositório além do sato-agents-lab nos cards de forma frequente.
- O LLM juiz passar a decidir mais que os testes.
