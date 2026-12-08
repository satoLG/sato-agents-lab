"""Curadoria de imitações prontas: gera candidatas, o juiz ordena, o Sato escolhe.

    python tools/mimic_curate.py generate curadoria-1      # candidatas + página de revisão
    python tools/mimic_curate.py apply curadoria-1 "curadoria-1 dog:A shark:B ..."

generate: para cada alvo de TARGETS, 4 planos (mimo x2, deepseek, gpt-6-luna-pro, com o
prompt de produção), nota do juiz de tools/eval_mimic_judge.py, as 2 melhores viram A e B
numa página com a imitação animada (6 quadros). Tudo em ~/.hermes/mimic-evals/<nome>/.
apply: grava as escolhidas em static/data/mimic-presets.json e mimic-library.json, com os
apelidos e as dicas de reconhecimento daqui. Custo de uma curadoria de 33 alvos: ~US$ 0,15.
"""
import base64
import html
import json
import random
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'tools'))

from hermes_dashboard import mimic  # noqa: E402
import eval_mimic_judge as judge  # noqa: E402

DATA = ROOT / 'static/data'
OUT = Path.home() / '.hermes/mimic-evals'
MODELS = ('xiaomi/mimo-v2.6-flash', 'xiaomi/mimo-v2.6-flash', 'deepseek/deepseek-v4.1-flash-1017', 'openai/gpt-6-luna-pro')

# key, category, PT label, EN label, aliases (accent-free, lower case), recognition cues for the planner.
TARGETS = [
    ('dog', 'animals', 'um cachorro', 'a dog', ['cachorro', 'cachorrinho', 'cao', 'dog', 'puppy'], 'Floppy ears hanging DOWN, a snout with tongue out, happy wagging. Hanging ears distinguish it from cat and rabbit.'),
    ('shark', 'animals', 'um tubarão', 'a shark', ['tubarao', 'shark'], 'A triangular dorsal fin raised straight above the head, toothy grin on the visor, side-to-side swimming sway.'),
    ('elephant', 'animals', 'um elefante', 'an elephant', ['elefante', 'elephant'], 'Big ears flapping out to both sides and a long trunk hanging forward from the face.'),
    ('snake', 'animals', 'uma cobra', 'a snake', ['cobra', 'serpente', 'snake'], 'S-shaped body with a forked tongue on the visor, slithering wave motion.'),
    ('octopus', 'animals', 'um polvo', 'an octopus', ['polvo', 'octopus'], 'Round head with wavy tentacles below, arms curling and waving.'),
    ('butterfly', 'animals', 'uma borboleta', 'a butterfly', ['borboleta', 'butterfly'], 'Two pairs of large wings opening and closing on both sides, light fluttering lift.'),
    ('crab', 'animals', 'um caranguejo', 'a crab', ['caranguejo', 'siri', 'crab'], 'Two raised pincers snapping in front, eyes on stalks, sideways shuffle.'),
    ('dinosaur', 'animals', 'um dinossauro', 'a dinosaur', ['dinossauro', 'tiranossauro', 'dinosaur', 't-rex'], 'Big open jaw with teeth, tiny arms held close to the chest, heavy stomping tilt.'),
    ('giraffe', 'animals', 'uma girafa', 'a giraffe', ['girafa', 'giraffe'], 'A very long neck held straight up with small horns on top, slow graceful sway.'),
    ('whale', 'animals', 'uma baleia', 'a whale', ['baleia', 'whale'], 'Big body with tail flukes flapping and a water spout above, slow rolling swim.'),
    ('monkey', 'animals', 'um macaco', 'a monkey', ['macaco', 'macaquinho', 'monkey'], 'Round ears to the sides, one arm scratching the head, playful bouncing.'),
    ('lion', 'animals', 'um leão', 'a lion', ['leao', 'lion'], 'A big mane around the face and a wide roaring mouth, paws raised.'),
    ('penguin', 'animals', 'um pinguim', 'a penguin', ['pinguim', 'penguin'], 'Short flippers held down at the sides, waddling side-to-side rock.'),
    ('turtle', 'animals', 'uma tartaruga', 'a turtle', ['tartaruga', 'turtle'], 'A domed shell, the head slowly poking out and back, very slow motion.'),
    ('bee', 'animals', 'uma abelha', 'a bee', ['abelha', 'bee'], 'Striped body and small fast-buzzing wings, zigzag hovering.'),
    ('frog', 'animals', 'um sapo', 'a frog', ['sapo', 'ra', 'frog'], 'Big eyes on top, wide mouth, crouch then hop.'),
    ('rocket', 'vehicles', 'um foguete', 'a rocket', ['foguete', 'rocket'], 'Pointed nose, side fins and a flickering flame below, rising lift.'),
    ('airplane', 'vehicles', 'um avião', 'an airplane', ['aviao', 'aviaozinho', 'airplane', 'plane'], 'Long straight wings spread wide to both sides, gentle banking tilt like gliding.'),
    ('windmill', 'objects', 'um moinho de vento', 'a windmill', ['moinho', 'moinho de vento', 'windmill'], 'Four crossed blades turning in front of a tower.'),
    ('lighthouse', 'objects', 'um farol', 'a lighthouse', ['farol', 'lighthouse'], 'A tall striped tower with a light beam sweeping side to side.'),
    ('ghost', 'objects', 'um fantasma', 'a ghost', ['fantasma', 'ghost'], 'A wavy sheet body with hollow eyes, arms raised for a spooky boo, floating.'),
    ('star', 'nature', 'uma estrela', 'a star', ['estrela', 'star'], 'A five-pointed star twinkling, arms spread like points.'),
    ('moon', 'nature', 'a lua', 'the moon', ['lua', 'moon'], 'A crescent shape glowing calmly, slow drift.'),
    ('sun', 'nature', 'o sol', 'the sun', ['sol', 'sun'], 'A circle with rays around it, arms spread wide like rays, shining pulse.'),
    ('fire', 'nature', 'o fogo', 'fire', ['fogo', 'chama', 'fogueira', 'fire', 'flame'], 'Flame tongues flickering upward, arms rising and wavering.'),
    ('music', 'objects', 'uma música', 'music', ['musica', 'nota musical', 'music', 'music note'], 'Music notes on the visor, swaying and conducting to the beat.'),
    ('happy', 'feelings', 'alguém feliz', 'someone happy', ['feliz', 'alegre', 'happy'], 'A big smile and arms raised celebrating, little hops.'),
    ('sad', 'feelings', 'alguém triste', 'someone sad', ['triste', 'sad'], 'A downturned mouth with a tear, drooping arms and head.'),
    ('angry', 'feelings', 'alguém bravo', 'someone angry', ['bravo', 'zangado', 'raiva', 'nervoso', 'angry'], 'Slanted eyebrows and a frown, fists shaking.'),
    ('surprised', 'feelings', 'alguém surpreso', 'someone surprised', ['surpreso', 'espantado', 'surprised'], 'Wide round eyes and an O mouth, hands thrown up.'),
    ('sleepy', 'feelings', 'alguém com sono', 'someone sleepy', ['sono', 'com sono', 'sonolento', 'sleepy', 'tired'], 'Half-closed eyes, a yawn and floating Z letters, head drooping.'),
    ('in-love', 'feelings', 'alguém apaixonado', 'someone in love', ['apaixonado', 'apaixonada', 'in love'], 'Heart-shaped eyes, hands clasped, dreamy sway.'),
    ('conductor', 'people', 'um maestro', 'a conductor', ['maestro', 'conductor'], 'One arm waving a baton in rhythm, the other guiding, music notes on the visor.'),
]


def candidates(target):
    key, *_ = target
    pt = target[4][0]
    out = []
    for model in MODELS:
        try:
            result = mimic.plan(pt, mimic.generator((model,)), 'pt')
        except mimic.Unavailable:
            continue
        if result['plan']:
            plan = result['plan']
            plan['label'] = target[2]
            out.append({'model': model, 'plan': plan})
    return key, out


def generate(name):
    folder = OUT / name
    folder.mkdir(parents=True, exist_ok=True)
    existing = set(mimic.PRESETS)
    targets = [t for t in TARGETS if t[0] not in existing]
    with ThreadPoolExecutor(8) as pool:
        found = dict(pool.map(candidates, targets))
    flat = [{'key': f'{k}-{i}', 'target': k, **c} for k, cs in found.items() for i, c in enumerate(cs)]
    shots = Path(tempfile.mkdtemp(prefix='curate-'))
    judge.render([{'key': c['key'], 'plan': c['plan']} for c in flat], shots)
    spent = {'usd': 0.0}
    english = {t[0]: t[3].removeprefix('a ').removeprefix('an ').removeprefix('the ').removeprefix('someone ') for t in TARGETS}
    for c in flat:
        en = english[c['target']]
        rng = random.Random(c['key'])
        options = rng.sample([p for p in judge.POOL if p not in en and en not in p], 4) + [en]
        rng.shuffle(options)
        pictures = [judge.image(shots / f"{c['key']}-{n}.png") for n in (0, 1)]
        ranking = [str(o).lower() for o in judge.ask(judge.JUDGE, [{'type': 'text', 'text': judge.ROBOT + judge.CHOICE.format(options=json.dumps(options))}, *pictures], spent, 2.0).get('ranking') or []]
        place = ranking.index(en) if en in ranking else 9
        c['score'] = 2 if place == 0 else 1 if place == 1 else 0
    chosen = []
    for key in found:
        group = sorted([c for c in flat if c['target'] == key], key=lambda c: (-c['score'], random.Random(c['key']).random()))[:2]
        for letter, c in zip('AB', group):
            c['letter'] = letter
            chosen.append(c)
    # Six moments across one cycle, so the review page can animate the act.
    anim = Path(tempfile.mkdtemp(prefix='curate-anim-'))
    listing = anim / 'plans.json'
    listing.write_text(json.dumps([{'key': c['key'], 'plan': c['plan'],
                                    'small': True, 'times': [round(max(.5, c['plan']['duration'] / c['plan']['cycles'] * f), 2) for f in (.08, .25, .42, .58, .75, .92)]} for c in chosen]))
    subprocess.run(['node', str(ROOT / 'tools/mimic-snapshots.mjs'), str(listing), str(anim)], check=True, timeout=900)
    (folder / 'candidates.json').write_text(json.dumps(chosen, ensure_ascii=False, indent=1))
    labels = {t[0]: t[2] for t in TARGETS}
    cards = []
    for key in found:
        options = [c for c in chosen if c['target'] == key]
        if not options:
            continue
        blocks = ''.join(
            '<figure class="cand"><div class="anim">%s</div><figcaption>%s · juiz %s</figcaption></figure>' % (
                ''.join('<img alt="" src="data:image/jpeg;base64,%s">' % base64.b64encode(
                    (anim / f"{c['key']}-{n}.jpg").read_bytes()).decode() for n in range(6)), c['letter'], c['score'])
            for c in options)
        buttons = ''.join(f'<button data-v="{c["letter"]}">{c["letter"]}</button>' for c in options) + '<button data-v="-">Nenhuma</button>'
        cards.append(f'<article class="card" data-id="{key}"><h2>{html.escape(labels[key])}</h2><div class="pair">{blocks}</div>'
                     f'<div class="opts" role="group" aria-label="Escolha">{buttons}</div></article>')
    (folder / 'cards.html').write_text('\n'.join(cards), encoding='utf-8')
    print(f"{len(cards)} alvos, {len(flat)} candidatas, juiz US$ {spent['usd']:.4f}", folder)


NL = chr(10)


def _compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def _preset_text(key, plan):
    """Same layout as the hand-written entries: one shape or call per line."""
    head = ''.join(f'    {json.dumps(field)}: {json.dumps(plan[field], ensure_ascii=False)},' + NL
                   for field in ('version', 'id', 'label', 'duration', 'cycles'))
    drawings = (',' + NL).join(
        '      [' + NL + (',' + NL).join('        ' + _compact(shape) for shape in drawing) + NL + '      ]'
        for drawing in plan['drawings'])
    frames = (',' + NL).join(
        f'      {{"at": {json.dumps(frame["at"])}, "calls": [' + NL
        + (',' + NL).join('        ' + _compact(call) for call in frame['calls']) + NL + '      ]}'
        for frame in plan['frames'])
    return (f'  {json.dumps(key)}: {{' + NL + head + '    "drawings": [' + NL + drawings + NL + '    ],' + NL
            + '    "frames": [' + NL + frames + NL + '    ]' + NL + '  }')


def _append(path, entries):
    """Add entries at the end of a JSON object file without reformatting what is there."""
    text = path.read_text(encoding='utf-8').rstrip()
    assert text.endswith('}')
    path.write_text(text[:-1].rstrip() + ',' + NL + (',' + NL).join(entries) + NL + '}' + NL, encoding='utf-8')


def apply(name, answer):
    chosen = json.loads((OUT / name / 'candidates.json').read_text())
    picks = dict(part.split(':', 1) for part in answer.split()[1:])
    presets = json.loads((DATA / 'mimic-presets.json').read_text(encoding='utf-8'))
    library = json.loads((DATA / 'mimic-library.json').read_text(encoding='utf-8'))
    info = {t[0]: t for t in TARGETS}
    taken = {mimic.normalize(a) for entry in library.values() for a in entry['aliases']}
    preset_texts, library_texts, added = [], [], []
    for key, letter in picks.items():
        pick = next((c for c in chosen if c['target'] == key and c['letter'] == letter), None)
        if not pick or key in presets:
            continue
        _, category, label, label_en, aliases, recognition = info[key]
        plan = {'version': 1, 'id': key, 'label': label, 'duration': pick['plan']['duration'],
                'cycles': pick['plan']['cycles'], 'drawings': pick['plan']['drawings'], 'frames': pick['plan']['frames']}
        assert mimic.valid_plan(plan), key
        entry = {'category': category, 'aliases': [a for a in aliases if mimic.normalize(a) not in taken],
                 'label_en': label_en, 'recognition': recognition}
        taken.update(mimic.normalize(a) for a in entry['aliases'])
        preset_texts.append(_preset_text(key, plan))
        library_texts.append(json.dumps({key: entry}, ensure_ascii=False, indent=2)[2:-2])
        added.append(key)
    if added:
        _append(DATA / 'mimic-presets.json', preset_texts)
        _append(DATA / 'mimic-library.json', library_texts)
    print('adicionadas:', ', '.join(added), f'({len(presets) + len(added)} prontas)')


if __name__ == '__main__':
    command, name, *rest = sys.argv[1:]
    generate(name) if command == 'generate' else apply(name, rest[0])
