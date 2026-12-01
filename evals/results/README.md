# Resultados dos evals do kanbagent

Cada rodada grava aqui `<rótulo>.jsonl`, uma linha por execução (tarefa × repetição). Os arquivos ficam
fora do git (`.gitignore`): gastam de verdade e são da máquina que rodou. Método em
[`docs/evals.md`](../../docs/evals.md).

```
python -m hermes_dashboard.kanbagent_eval run --label baseline-1 [--tasks id,id] [--split ajuste] [--repeat 3]
python -m hermes_dashboard.kanbagent_eval report baseline-1
```

Campos de cada linha:

| Campo | O que é |
|---|---|
| `task`, `split`, `rep` | tarefa (`evals/tasks/<id>`), ajuste/guardada e número da repetição |
| `passed` | os testes escondidos passaram |
| `cost_usd` | soma de `card_runs` do pedido (equivalente em API) |
| `duration_s`, `grade_s` | tempo do `execute` e do juiz |
| `levels` | por tarefa do plano, os níveis tentados em ordem (ex.: `{"1": ["haiku", "haiku", "sonnet"]}`) |
| `escalations` | degraus subidos somando as tarefas |
| `failure` | `null` ou `plan`, `task`, `final_check`, `budget`, `grade`, `error` |
| `error` | o motivo (cortado) |
| `log` | log das chamadas do Claude (`~/.hermes/logs/kanbagent-evals/<rótulo>/<tarefa>-<rep>.log`) |
| `skipped` | `true` na linha que marca a parada pelo teto `KANBAGENT_EVAL_BUDGET_USD` |

Rodar de novo com o mesmo rótulo acrescenta linhas e conta o que já foi gasto no teto.
