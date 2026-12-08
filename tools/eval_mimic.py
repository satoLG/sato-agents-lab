"""Evals da imitação (/mimic): velocidade, validade e criatividade por modelo.

Usa o mesmo caminho de produção (`mimic.plan` + `mimic.planner_prompt` + validação +
`mimic.openrouter`), trocando só o modelo.
Só alvos FORA da biblioteca de presets: preset responde na hora, sem modelo.

    python tools/eval_mimic.py                         # todos os modelos, 1 repetição
    python tools/eval_mimic.py --models production    # a cadeia de produção inteira (mimic.MODELS + timeouts)
    python tools/eval_mimic.py --models openai/gpt-6-luna --reps 3
    python tools/eval_mimic.py --cases tubarao,cachorro

Critérios (meta do Sato, 2026-12-07):
- tempo total da imitação (inclui correção de schema) <= 10 s;
- recusar só o que é muito fora da realidade (cheiro, calor, teletransporte...);
- todo o resto vira plano válido.
Resultados em ~/.hermes/mimic-evals/<data>.json (planos incluídos, para olhar depois).
"""
import argparse
import json
import sys
import threading
import time
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hermes_dashboard import mimic  # noqa: E402

MODELS = (
    'anthropic/claude-haiku-5.5',
    'openai/gpt-6-luna',
    'deepseek/deepseek-v4.1-flash-1017',
    'qwen/qwen3.8-flash',
    'xiaomi/mimo-v2.6-flash',
    'nvidia/nemotron-3-ultra-550b-a55b',  # referência: o pago que hoje responde no fim da cadeia
)
LIMIT_SECONDS = 10
CALL_TIMEOUT = 40

# (alvo, idioma, esperado). 'possible' = tem aproximação teatral; 'impossible' = exige
# efeito físico real ou não tem forma reconhecível nem como mímica.
CASES = (
    ('cachorro', 'pt', 'possible'),
    ('dog', 'en', 'possible'),
    ('tubarão', 'pt', 'possible'),
    ('elefante', 'pt', 'possible'),
    ('cobra', 'pt', 'possible'),
    ('polvo', 'pt', 'possible'),
    ('borboleta', 'pt', 'possible'),
    ('caranguejo', 'pt', 'possible'),
    ('foguete', 'pt', 'possible'),
    ('moinho de vento', 'pt', 'possible'),
    ('farol', 'pt', 'possible'),
    ('robô bravo', 'pt', 'possible'),
    ('alguém com sono', 'pt', 'possible'),
    ('um maestro regendo', 'pt', 'possible'),
    ('fogo', 'pt', 'possible'),
    ('a dinosaur', 'en', 'possible'),
    ('o cheiro de pão quente', 'pt', 'impossible'),
    ('ficar invisível de verdade', 'pt', 'impossible'),
    ('esquentar a sala', 'pt', 'impossible'),
)

LOCAL = threading.local()


def call(model, prompt):
    """Same request as production (mimic.openrouter), only the model changes."""
    try:
        return mimic.openrouter(model, prompt, timeout=CALL_TIMEOUT, on_usage=LOCAL.calls.append)
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        LOCAL.calls.append({'model': model, 'error': type(exc).__name__ + ': ' + str(exc)[:160]})
        return ''


def run_case(model, case):
    target, lang, expected = case
    LOCAL.calls = []
    started = time.monotonic()
    generate = (mimic.generator(on_usage=LOCAL.calls.append) if model == 'production'
                else lambda prompt: call(model, prompt))
    try:
        result = mimic.plan(target, generate, lang)
    except mimic.Unavailable:
        result = {'answer': '', 'plan': None}
    seconds = time.monotonic() - started
    if result['plan']:
        status = 'possible'
    elif result['answer'].startswith(mimic.REPLIES[lang]['impossible']):
        status = 'impossible'
    else:
        status = 'failed'
    calls = LOCAL.calls
    plan = result['plan'] or {}
    base = plan.get('id', '').removesuffix('-variation')
    reshaped = bool(plan) and base in mimic.PRESETS and plan.get('drawings') != mimic.PRESETS[base]['drawings']
    return {'base': base if plan else None, 'reshaped': reshaped,'model': model, 'target': target, 'lang': lang, 'expected': expected, 'status': status,
            'seconds': round(seconds, 2), 'attempts': len(calls), 'cost': sum(c.get('cost', 0) for c in calls),
            'out_tokens': sum(c.get('out') or 0 for c in calls), 'answer': result['answer'],
            'plan': result['plan'], 'calls': calls,
            'label': (result['plan'] or {}).get('label'),
            'correct': status == expected, 'fast': seconds <= LIMIT_SECONDS}


def summary(rows):
    by_model = {}
    for row in rows:
        by_model.setdefault(row['model'], []).append(row)
    lines = ['%-36s %5s %5s %6s %6s %6s %5s %6s %6s %8s' % ('modelo', 'certo', '<=10s', 'p50 s', 'p90 s', 'max s', 'falha', 'visor', 'tent.', 'US$/100')]
    for model, items in by_model.items():
        times = sorted(r['seconds'] for r in items)
        p = lambda q: times[min(len(times) - 1, int(q * len(times)))]
        planned = [r for r in items if r['status'] == 'possible']
        lines.append('%-36s %2d/%-2d %2d/%-2d %6.1f %6.1f %6.1f %5d %5d%% %6.2f %8.3f' % (
            model, sum(r['correct'] for r in items), len(items), sum(r['fast'] for r in items), len(items),
            p(.5), p(.9), times[-1], sum(r['status'] == 'failed' for r in items),
            100 * sum(r['reshaped'] for r in planned) // max(1, len(planned)),
            sum(r['attempts'] for r in items) / len(items),
            100 * sum(r['cost'] for r in items) / len(items)))
    misses = [r for r in rows if not r['correct']]
    if misses:
        lines.append('\nerros de decisão:')
        lines += ['  %-34s %-28s esperado=%s veio=%s  %s' % (r['model'], r['target'], r['expected'], r['status'], r['answer'][:90])
                  for r in misses]
    return '\n'.join(lines)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--models', default=','.join(MODELS))
    parser.add_argument('--cases', default='')
    parser.add_argument('--reps', type=int, default=1)
    parser.add_argument('--workers', type=int, default=8)
    parser.add_argument('--label', default='')
    parser.add_argument('--prompt-extra', default='', help='file with text appended to the planner prompt (prompt experiments)')
    args = parser.parse_args()
    models = [m for m in args.models.split(',') if m]
    if args.prompt_extra:
        extra, original = Path(args.prompt_extra).read_text(encoding='utf-8').strip(), mimic.planner_prompt
        mimic.planner_prompt = lambda *a, **k: original(*a, **k).replace(
            chr(10) + 'CATALOG JSON:', chr(10) + extra + chr(10) + 'CATALOG JSON:', 1)
    wanted = {mimic.normalize(c) for c in args.cases.split(',') if c}
    cases = [c for c in CASES if not wanted or mimic.normalize(c[0]) in wanted]
    jobs = [(m, c) for m in models for c in cases for _ in range(args.reps)]
    with ThreadPoolExecutor(args.workers) as pool:
        rows = list(pool.map(lambda job: run_case(job[0], job[1]), jobs))
    out = Path.home() / '.hermes/mimic-evals'
    out.mkdir(parents=True, exist_ok=True)
    path = out / (datetime.now().strftime('%Y-%m-%d-%H%M%S') + (('-' + args.label) if args.label else '') + '.json')
    path.write_text(json.dumps({'label': args.label, 'prompt_extra': args.prompt_extra, 'limit_seconds': LIMIT_SECONDS, 'rows': rows}, ensure_ascii=False, indent=1))
    print(summary(rows))
    print('\n' + str(path))


if __name__ == '__main__':
    main()
