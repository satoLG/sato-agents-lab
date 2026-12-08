"""Juiz de reconhecimento da imitação: o robô ficou parecido com o pedido?

Lê uma rodada de tools/eval_mimic.py, desenha cada plano com o robô de verdade
(tools/mimic-snapshots.mjs + tools/mimic-stage.html, dois momentos da imitação) e faz
uma pergunta de múltipla escolha a um modelo com visão: o pedido (traduzido para inglês)
no meio de 4 alternativas sorteadas. O juiz ordena as opções:

    2 = o pedido em 1º lugar;  1 = em 2º;  0 = mais abaixo

Calibração 1 (2026-12-08, 25 imitações rotuladas pelo Sato): esta forma com claude-haiku-5.5
concordou em 17/25 (reconhece ou não). Perguntar às cegas ("o que é?") deu 14/25 (duro demais);
dizer o pedido e pedir nota deu 16/25; nemotron-3.5-super-vl e qwen3.8-omni-flash, 13-15/25.
Item a item o juiz ainda erra; no agregado bate com o Sato (planos do modelo: 11/17 vs 9/17;
presets: 7/8 vs 7/8). Use para comparar rodadas, com 3 repetições, não para julgar um plano.

    python tools/eval_mimic_judge.py ~/.hermes/mimic-evals/<rodada>.json
    python tools/eval_mimic_judge.py <rodada>.json --judge qwen/qwen3.8-omni-flash
    python tools/eval_mimic_judge.py <rodada>.json --sheet    # página para rotular à mão

Custo: ~US$ 0,0001 por plano. A rodada para sozinha se passar de --budget (padrão
US$ 0,50). Só roda quando chamado; o site nunca chama o juiz. Resultado:
<rodada>.judge-<modelo>.json ao lado da rodada.
"""
import argparse
import base64
import html
import json
import random
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from hermes_dashboard import mimic  # noqa: E402

# Outra família que os modelos de produção (xiaomi, deepseek): o juiz não pode
# reconhecer o próprio estilo.
JUDGE = 'anthropic/claude-haiku-5.5'

ROBOT = ('These pictures show a small robot doing a charades-style imitation, two moments of the same act. The robot is always '
         'a white floating sphere with a blue LED visor and two floating arms; it can only suggest things with the visor drawing, '
         'the arm poses and small body tilts, like a mime. ')
# Distractors: other eval targets and the preset library, in English.
POOL = ('dog', 'shark', 'elephant', 'snake', 'octopus', 'butterfly', 'crab', 'rocket', 'windmill', 'lighthouse',
        'angry robot', 'sleepy person', 'conductor', 'fire', 'dinosaur', 'cat', 'rabbit', 'bird', 'fish', 'car',
        'train', 'helicopter', 'sailboat', 'clock', 'umbrella', 'camera', 'heart', 'tree', 'rain', 'wave', 'flower')
TRANSLATE = 'Translate to a short English noun phrase, reply ONLY JSON {{"en":"..."}}: {target}'
CHOICE = ('Which of these is it imitating? Options: {options}. Rank ALL options from most to least likely. '
          'Reply ONLY JSON {{"ranking":[...]}} using the option texts exactly.')


class Budget(RuntimeError):
    pass


def ask(model, content, spent, budget):
    if spent['usd'] >= budget:
        raise Budget(f'budget US$ {budget} reached')
    for attempt in (1, 2):
        try:
            raw = mimic.openrouter(model, content, timeout=40,
                                   on_usage=lambda u: spent.__setitem__('usd', spent['usd'] + (u.get('cost') or 0)))
            break
        except (OSError, ValueError):  # timeout, HTTP error, bad JSON: retry once, then count as no answer
            if attempt == 2:
                return {}
    match = re.search(r'\{.*\}', raw, re.S)
    return json.loads(match.group(0)) if match else {}


def render(plans, out):
    listing = out / 'plans.json'
    listing.write_text(json.dumps(plans, ensure_ascii=False))
    subprocess.run(['node', str(ROOT / 'tools/mimic-snapshots.mjs'), str(listing), str(out)], check=True, timeout=900)


def image(path):
    return {'type': 'image_url', 'image_url': {'url': 'data:image/png;base64,' + base64.b64encode(path.read_bytes()).decode()}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('run')
    parser.add_argument('--judge', default=JUDGE)
    parser.add_argument('--budget', type=float, default=0.5)
    parser.add_argument('--sheet', action='store_true', help='write an HTML sheet to label by hand')
    args = parser.parse_args()
    run = Path(args.run).expanduser()
    rows = json.loads(run.read_text())['rows']
    planned = [(i, row) for i, row in enumerate(rows) if row.get('plan')]
    shots = Path(tempfile.mkdtemp(prefix='mimic-judge-'))
    render([{'key': f'r{i:03d}', 'plan': row['plan']} for i, row in planned], shots)

    spent, results = {'usd': 0.0}, []
    try:
        for i, row in planned:
            target = json.dumps(row['target'], ensure_ascii=False)
            english = str(ask(args.judge, TRANSLATE.format(target=target), spent, args.budget).get('en') or row['target'])
            rng = random.Random(f'{row["target"]}:{i}')
            options = rng.sample([p for p in POOL if p not in english.lower() and english.lower() not in p], 4) + [english]
            rng.shuffle(options)
            pictures = [image(shots / f'r{i:03d}-{n}.png') for n in (0, 1)]
            ranking = ask(args.judge, [{'type': 'text', 'text': ROBOT + CHOICE.format(options=json.dumps(options))}, *pictures],
                          spent, args.budget).get('ranking') or []
            ranking = [str(option).lower() for option in ranking]
            place = ranking.index(english.lower()) if english.lower() in ranking else len(options)
            results.append({'row': i, 'model': row['model'], 'target': row['target'], 'options': options, 'ranking': ranking,
                            'score': 2 if place == 0 else 1 if place == 1 else 0,
                            'shots': [str(shots / f'r{i:03d}-{n}.png') for n in (0, 1)]})
            print(f"{row['model'][:28]:28} {row['target'][:22]:22} {results[-1]['score']}  {', '.join(ranking[:2])[:70]}", flush=True)
    except Budget as exc:
        print('STOP:', exc)

    by_model = {}
    for r in results:
        by_model.setdefault(r['model'], []).append(r['score'])
    print('\n%-36s %6s %6s %6s' % ('modelo', 'n', 'reconh', 'nota'))
    for model, scores in by_model.items():
        print('%-36s %6d %5d%% %6.2f' % (model, len(scores), 100 * sum(s >= 1 for s in scores) // len(scores), sum(scores) / len(scores)))
    print(f"\njuiz {args.judge}: US$ {spent['usd']:.4f}")
    out = run.with_name(run.stem + '.judge-' + args.judge.split('/')[-1] + '.json')
    out.write_text(json.dumps({'judge': args.judge, 'cost': spent['usd'], 'results': results}, ensure_ascii=False, indent=1))
    print(out)
    if args.sheet:
        sheet = out.with_suffix('.html')
        cards = ''.join(
            f'<figure><img src="data:image/png;base64,{base64.b64encode(Path(r["shots"][1]).read_bytes()).decode()}">'
            f'<figcaption><b>{html.escape(r["target"])}</b> · juiz: {r["score"]} ({html.escape(", ".join(r["ranking"][:2]))})'
            f'<br>#{r["row"]} parece? ____</figcaption></figure>' for r in results)
        sheet.write_text('<!DOCTYPE html><meta charset="utf-8"><title>Rotular imitações</title>'
                         '<style>body{font:14px system-ui;display:flex;flex-wrap:wrap;gap:12px}figure{width:256px;margin:0}'
                         'img{width:256px}</style>' + cards, encoding='utf-8')
        print(sheet)


if __name__ == '__main__':
    main()
