"""Juiz de reconhecimento da imitação: o robô ficou parecido com o pedido?

Lê uma rodada de tools/eval_mimic.py, desenha cada plano com o robô de verdade
(tools/mimic-snapshots.mjs + tools/mimic-stage.html, dois momentos da imitação) e
pergunta a um modelo com visão, SEM dizer o pedido, o que o robô está imitando.
Depois o mesmo modelo, só com texto, compara os palpites com o pedido:

    2 = o primeiro palpite é o pedido (ou sinônimo/subtipo)
    1 = algum palpite bate, ou a categoria é próxima (peixe para tubarão)
    0 = nada a ver

    python tools/eval_mimic_judge.py ~/.hermes/mimic-evals/<rodada>.json
    python tools/eval_mimic_judge.py <rodada>.json --judge openai/gpt-6-luna
    python tools/eval_mimic_judge.py <rodada>.json --sheet    # página para rotular à mão

Custo: ~US$ 0,0005 por plano (duas imagens 512 px + duas respostas curtas). A rodada
para sozinha se passar de --budget (padrão US$ 0,50). Só roda quando chamado; o site
nunca chama o juiz. Resultado: <rodada>.judge-<modelo>.json ao lado da rodada.
"""
import argparse
import base64
import html
import json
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

BLIND = ('These pictures show a small robot doing a charades-style imitation, two moments of the same act. '
         'The robot is always a white floating sphere with a blue LED visor and two floating arms; '
         'ignore that and say what it is pretending to be, using the visor drawing and the arm poses. '
         'Reply ONLY JSON: {"guesses":["most likely","second","third"]} with short English noun phrases.')
MATCH = ('An imitation was requested as: {target}\nA viewer who did not know the request guessed, in order: {guesses}\n'
         'Score 2 if the FIRST guess names the request or a synonym/subtype of it; '
         '1 if any guess does, or the first guess is a close category or a clearly related reading '
         '(fish for shark, animal with a trunk for elephant, flames for fire); 0 otherwise. '
         'Reply ONLY JSON: {{"score":0|1|2}}')


class Budget(RuntimeError):
    pass


def ask(model, content, spent, budget):
    if spent['usd'] >= budget:
        raise Budget(f'budget US$ {budget} reached')
    raw = mimic.openrouter(model, content, timeout=40,
                           on_usage=lambda u: spent.__setitem__('usd', spent['usd'] + (u.get('cost') or 0)))
    match = re.search(r'\{.*\}', raw, re.S)
    return json.loads(match.group(0)) if match else {}


def render(plans, out):
    listing = out / 'plans.json'
    listing.write_text(json.dumps(plans, ensure_ascii=False))
    subprocess.run(['node', str(ROOT / 'tools/mimic-snapshots.mjs'), str(listing), str(out)], check=True)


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
            pictures = [image(shots / f'r{i:03d}-{n}.png') for n in (0, 1)]
            guesses = ask(args.judge, [{'type': 'text', 'text': BLIND}, *pictures], spent, args.budget).get('guesses') or []
            guesses = [str(g) for g in guesses][:3]
            score = ask(args.judge, MATCH.format(target=json.dumps(row['target'], ensure_ascii=False),
                                                 guesses=json.dumps(guesses, ensure_ascii=False)), spent, args.budget).get('score')
            results.append({'row': i, 'model': row['model'], 'target': row['target'], 'guesses': guesses,
                            'score': score if score in (0, 1, 2) else 0, 'shots': [str(shots / f'r{i:03d}-{n}.png') for n in (0, 1)]})
            print(f"{row['model'][:28]:28} {row['target'][:22]:22} {results[-1]['score']}  {', '.join(guesses)[:70]}", flush=True)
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
            f'<figcaption><b>{html.escape(r["target"])}</b> · juiz: {r["score"]} ({html.escape(", ".join(r["guesses"]))})'
            f'<br>#{r["row"]} parece? ____</figcaption></figure>' for r in results)
        sheet.write_text('<!DOCTYPE html><meta charset="utf-8"><title>Rotular imitações</title>'
                         '<style>body{font:14px system-ui;display:flex;flex-wrap:wrap;gap:12px}figure{width:256px;margin:0}'
                         'img{width:256px}</style>' + cards, encoding='utf-8')
        print(sheet)


if __name__ == '__main__':
    main()
