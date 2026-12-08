# Evals da imitação (/mimic)

`tools/eval_mimic.py` mede o planner da imitação: tempo, decisão (imitar ou recusar) e se o
visor ganhou desenho novo. Usa o mesmo caminho de produção (`mimic.plan`, `planner_prompt`,
validação e `mimic.openrouter`), trocando só o modelo. Só alvos fora da biblioteca de presets
(preset responde na hora, sem modelo).

```bash
venv/bin/python tools/eval_mimic.py                                 # 6 modelos, 1 repetição
venv/bin/python tools/eval_mimic.py --models production --reps 3    # cadeia de produção inteira
venv/bin/python tools/eval_mimic.py --cases tubarao,cachorro
```

Resultados (com os planos) em `~/.hermes/mimic-evals/<data>-<rótulo>.json`.

## Meta

- até 10 s por imitação, contando a correção de schema;
- recusar só o que é muito fora da realidade (cheiro, esquentar a sala, ficar invisível de verdade);
- todo o resto vira plano válido.

## Por que mudou (2026-12-07)

Um `/mimic dog` levou 2 min 24 s no servidor: o Ernie `:free` saiu do plano grátis (404), o
fallback do Hermes caía em modelos grátis que ficavam 30 s calados, e a correção de schema
refazia a cadeia inteira. O trabalho útil eram 12 s.

1. **Modelos pagos baratos, direto no OpenRouter.** A imitação é uma tarefa de JSON, não um
   turno de agente: sem gateway do Hermes, sem cadeia de grátis. `mimic.MODELS` (env
   `MIMIC_MODELS`) = mimo-v2.6-flash, deepseek-v4.1-flash de reserva.
2. **Raciocínio desligado.** Com ele ligado, qwen, deepseek e nemotron gastavam os 3000
   tokens pensando e não entregavam JSON.
3. **`provider.sort=latency` e timeout de 8 s por modelo.** Sem isso, 4 de 57 chamadas do
   mimo travaram mais de 40 s num provedor; com isso, o pior caso caiu para 4,2 s.
4. **Prompt v2.** O prompt tratava a biblioteca como a lista do que se pode imitar: "não há
   tubarão na biblioteca" virava recusa. Agora diz que ausência na biblioteca nunca é motivo,
   dá analogias (barbatana de tubarão, tentáculos, tromba) e só permite recusar efeito físico real.
5. **Recusa longa não vira falha.** Motivo acima de 240 caracteres fazia o planner tentar de
   novo e cair em "Não consegui transformar"; agora é cortado numa frase.

## Rodadas

19 alvos (16 imitáveis, 3 recusas esperadas). "visor" = planos com desenho diferente da base.

| rodada | modelo | certo | ≤10 s | p50 | p90 | máx | US$/imitação |
|---|---|---|---|---|---|---|---|
| prompt v1 | claude-haiku-5.5 | 8/19 | 19/19 | 3,5 | 4,8 | 5,1 | 0,0032 |
| prompt v1 | gpt-6-luna | 6/19 | 19/19 | 1,0 | 2,0 | 4,1 | 0,0015 |
| prompt v1 | deepseek-v4.1-flash | 12/19 | 19/19 | 1,5 | 2,4 | 3,5 | 0,0011 |
| prompt v1 | qwen3.8-flash | 15/19 | 18/19 | 4,1 | 7,4 | 17,7 | 0,0012 |
| prompt v1 | mimo-v2.6-flash | 19/19 | 19/19 | 2,8 | 7,4 | 8,2 | 0,0005 |
| prompt v1 | nemotron-3-ultra (pago) | 10/19 | 19/19 | 1,8 | 4,5 | 5,8 | 0,0056 |
| v2 ×3 | claude-haiku-5.5 | 57/57 | 57/57 | 2,6 | 4,8 | 7,9 | 0,0021 (visor 41%) |
| v2 ×3 | gpt-6-luna | 51/57 | 57/57 | 3,1 | 6,8 | 9,4 | 0,0008 |
| v2 ×3 | deepseek-v4.1-flash | 55/57 | 57/57 | 2,6 | 4,2 | 8,9 | 0,0007 |
| v2 ×3 | qwen3.8-flash | 56/57 | 47/57 | 6,9 | 11,2 | 19,2 | 0,0013 |
| v2 ×3 | mimo-v2.6-flash | 57/57 | 57/57 | 3,0 | 4,2 | 5,7 | 0,0003 |
| v2 ×3 | nemotron-3-ultra (pago) | 55/57 | 51/57 | 3,0 | 11,5 | 25,6 | 0,0051 |
| produção ×3 (latency + 8 s) | mimo → deepseek | 56/57 | 57/57 | 1,8 | 2,4 | 4,2 | 0,0004 |

O único erro da última rodada: "o cheiro de pão quente" virou "cheirando pão quente" (mímica
de cheirar), o que é aceitável.

## Imitações prontas por curadoria (2026-12-08)

Trocar prompt ou modelo não mexeu na nota do juiz (62–73% reconhecível, dentro do ruído; prontas
feitas à mão 75%). Em vez disso, as imitações boas viram prontas: `tools/mimic_curate.py generate`
gera 4 candidatas por pedido comum (mimo ×2, deepseek, gpt-6-luna-pro), o juiz ordena, as duas
melhores aparecem animadas numa página e o Sato escolhe; `apply` grava as escolhidas em
`static/data/mimic-presets.json` e `mimic-library.json` sem reformatar o que já existe.

Curadoria 1: 33 pedidos, 127 candidatas, 13 aprovadas (cobra, polvo, borboleta, caranguejo,
tartaruga, farol, fantasma, estrela, lua, sol, surpreso, com sono, apaixonado). Biblioteca: 16 → 29.
Pedido que bate num apelido responde na hora, sem modelo, inclusive no navegador.

Como a biblioteca inteira ia no prompt, o planner cresceu de 35k para 58k caracteres (p50 7 s).
Agora são duas chamadas: a primeira vê só o resumo de cada pronta (5k) e escolhe a base; a segunda
leva a linha do tempo só dessa base (17k). Rodada `duas-chamadas` (13 pedidos sem pronta × 3):
35/36 certos, p50 3,8 s, p90 5,5 s, máx 9,6 s (com uma correção de schema), ~US$ 0,0006 por
imitação, juiz 62% / 1,17 (igual a antes).

## Próximo passo

Próximas curadorias para os 20 pedidos sem candidata aprovada (cachorro, tubarão, elefante...), com novas candidatas; guardar automaticamente planos que o juiz reconhece para pedidos repetidos.
