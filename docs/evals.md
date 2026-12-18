# Evals do kanbagent

> Evals da persona do chat da home (outro alvo, mesma página `/kanbagent/evals`): [evals-persona.md](evals-persona.md).

Como medir se o time de agentes do kanbagent (Planejador + Programador com a escada de níveis +
Revisor) **resolve tarefas bem, barato e rápido**, e saber se uma mudança nele melhorou ou piorou.
Decisão e limites em [ADR 0015](adr/0015-evals-do-kanbagent.md).

## Testes x evals

| | Testes (`tests/`) | Evals (`evals/`) |
|---|---|---|
| O que é testado | O **código** do site | O **agente** que escreve código |
| Pergunta | "Essa função está certa?" | "O pipeline resolve tarefas? A que custo?" |
| Roda quando | Todo PR | PR que mexe em prompt, modelo, roteamento ou regra do agente |
| Resultado | passou / falhou | taxa de sucesso, custo, tempo, escalonamentos |

O TDD continua valendo dentro de cada card (o Programador escreve e roda testes). O eval julga o
agente com **testes que ele nunca viu**.

## Os quatro papéis

| Papel | Quem | Por quê |
|---|---|---|
| Avaliado | `kanbagent_exec.execute` (Planejador + Programador), depois o Revisor | É o sistema que queremos melhorar |
| Autor das tarefas | Sato, com um agente de contexto zerado que garimpa PRs antigos | Quem faz a prova não pode ser quem faz o exame |
| Juiz | Script: testes escondidos (determinístico); LLM juiz só onde teste não alcança, calibrado | Juiz que varia vira ruído |
| Quem ajusta | Sato, com a análise de erro | Ajuste automático decora a prova (overfitting) |

## De onde vêm as tarefas: PRs já mergeados

Mesmo método do SWE-bench, com o histórico do próprio repositório:

1. Escolhe um PR mergeado que adicionou ou mudou testes.
2. `base_commit` = o commit antes do merge. O agente começa dali.
3. O enunciado é a issue/descrição do PR, reescrito como proposta com critérios de aceite (ADR 0013),
   **sem** citar os testes.
4. Os **testes escondidos** são os arquivos de teste do PR, no estado do merge. O agente não os vê:
   no `base_commit` eles não existem ou estão na versão antiga.
5. Passou nos testes escondidos = resolveu.

Formato (`evals/tasks/<id>/task.yaml`):

```yaml
id: pr-119-clamp
source_pr: 119
repo: satoLG/sato-agents-lab
base_commit: <sha antes do merge>
merge_commit: <sha do merge>   # de onde o juiz copia os testes escondidos
split: ajuste          # ajuste | guardada
titulo: frase curta do card
proposta: |
  ... texto da proposta com **Critérios de aceite** ...
hidden_tests:          # copiados do commit de merge na hora de julgar
  - tests/clamp.test.mjs
grade: node --test tests/clamp.test.mjs
```

## Como uma rodada funciona

```
para cada tarefa, N vezes (padrão 3):
  1. cria um card num banco SÓ de eval (KANBAGENT_DB_PATH separado), já aprovado, com a proposta
  2. EvalSandbox prepara o repo em base_commit (sem push, sem PR, sem GitHub)
  3. roda execute() de verdade: plano, tarefas, escada free→haiku→sonnet→opus
  4. julga: copia os hidden_tests do merge por cima e roda `grade` numa cópia limpa
  5. grava uma linha em evals/results/<rótulo>.jsonl
```

Cada linha: tarefa, repetição, passou, custo US$, tempo, níveis usados por tarefa, escalonamentos,
motivo da falha (plano, tarefa, checagem final, teto de gasto) e o caminho do log.

O `EvalSandbox` herda o `Sandbox` real e troca só `prepare` (checkout do `base_commit`) e `publish`
(não publica, julga). Assim o eval mede o mesmo código que roda em produção.

### Rodando

```
python -m hermes_dashboard.kanbagent_eval validate                 # grade falha no base_commit e passa no merge
python -m hermes_dashboard.kanbagent_eval run --label baseline-1 [--tasks id,id] [--split ajuste] [--repeat 3]
python -m hermes_dashboard.kanbagent_eval report baseline-1        # por tarefa x/3; taxa, custo, tempo, escalonamento
```

O código está em `hermes_dashboard/kanbagent_eval.py`. O `EvalSandbox` monta o repositório do agente só com a
história até o `base_commit` (o commit de merge e os seguintes não entram, então nem `git log --all` mostra os
testes). O juiz clona o trabalho do agente numa pasta limpa, copia os `hidden_tests` com
`git show <merge_commit>:<caminho>` e roda o `grade` como o usuário `agent`, com timeout de 15 min. O `publish`
devolve `https://github.com/<repo>/pull/0` (o card exige link do GitHub; esse PR não existe). Os logs ficam em
`~/.hermes/logs/kanbagent-evals/<rótulo>/`, os resultados em `evals/results/` (fora do git, ver o README de lá) e
o banco em `~/.hermes/kanbagent-evals.sqlite3` (`KANBAGENT_EVAL_DB_PATH` troca). O teto da rodada também limita
o teto do card durante a execução, e rodar de novo com o mesmo rótulo soma o que já foi gasto.

## Não determinismo: quando dá para dizer que melhorou

1. **Repetir:** cada tarefa roda 3 vezes. Tarefa que passa 2 de 3 é instável, e isso já é sinal.
2. **Medir o ruído:** a primeira coisa é rodar o baseline **duas vezes** sem mudar nada. A diferença
   entre as duas é o piso de ruído.
3. **Comparar pareado:** versão velha e nova nas mesmas tarefas, tarefa por tarefa (quais viraram,
   quais quebraram), não só a média.
4. **Só vale o que passa do ruído.** O relatório mostra a diferença e o intervalo de confiança
   (bootstrap por tarefa); com 20 tarefas, só diferença grande e repetida conta.

## Separação ajuste x guardada

- **Ajuste** (~75%): onde se faz a análise de erro e se testam mudanças.
- **Guardada** (~25%): só roda para confirmar uma melhora antes de aceitar. Se melhorou no ajuste e
  não na guardada, foi decoreba.

## Quando falha: análise de erro

O eval não bloqueia um card do dia a dia; ele é o placar do sistema. Uma falha vira uma de duas coisas:

- **Regressão:** a mudança no agente baixou o placar além do ruído. A mudança não entra.
- **Tarefa que falha sempre:** lê o log e classifica a causa:

| Causa | Alavanca |
|---|---|
| Plano errado (entendeu mal a spec) | Prompt do Planejador, critérios de aceite mais claros |
| Nível baixo demais | Rubrica de níveis (`RUBRIC`) ou regra de roteamento |
| Faltou contexto | AGENTS.md / CLAUDE.md, mapa de arquivos no prompt |
| Fora do padrão do repo | Exemplos no prompt, lint |
| Teto de gasto | `BUDGET_USD` ou plano com menos tarefas |
| Revisor aprovou quebrado | Rubrica do Revisor, mais checagens determinísticas |

Ciclo: **muda uma alavanca → roda o eval de ajuste → compara com o baseline → confirma na guardada →
mantém ou desfaz.** Uma alavanca por vez.

## Eval do Revisor (depois)

PRs com **bugs plantados** (mutações conhecidas em diffs bons) e PRs bons. Mede quantos bugs o
Revisor pega e quantos PRs bons ele reprova à toa. É o eval que diz se dá para confiar no "Aprovar".

## Custo

Cada rodada gasta de verdade. A CLI informa `total_cost_usd` (já usado por `card_runs`); o harness
soma e para no teto `KANBAGENT_EVAL_BUDGET_USD`. O relatório mostra custo total e por tarefa.

## Roadmap (uma issue por vez)

1. Harness + 5 tarefas + relatório em texto (taxa, custo, tempo, níveis).
2. Baseline rodado 2x + comparação pareada com piso de ruído.
3. 20 tarefas (15 ajuste / 5 guardada) + página `/kanbagent/evals` com o placar e o histórico.
4. Eval do Revisor com bugs plantados.
5. Check de regressão: PR que mexe em `kanbagent_exec.py` / prompts / perfis roda o eval de ajuste.
