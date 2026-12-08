import copy
import json
import pytest

from app import app
from hermes_dashboard import mimic



def planner(fn):
    """Answer the base-picking call with nothing (full library) and pass planner calls to fn."""
    return lambda prompt: '{}' if prompt.startswith('Sato Agent is a robot with ONLY') else fn(prompt)

def test_tool_catalog_matches_the_browser_contract_and_contains_only_robot_tools():
    response = app.test_client().get('/api/sato-agent/mimic/tools')
    assert response.status_code == 200
    assert {tool['name'] for tool in response.json['tools']} == {'visor_draw', 'arm_pose', 'body_pose'}
    assert all(tool['inputSchema']['type'] == 'object' for tool in response.json['tools'])
    assert response.json == mimic.CAPABILITIES
    assert mimic.valid_plan(mimic.PRESETS['rabbit'])


def test_intent_parity_for_commands_polite_requests_and_regular_chat():
    for prompt in ('Imite um coelho', '/mimic coelho', 'Sato, você consegue imitar um coelho?', 'Pode imitar um coelho pra mim?'):
        assert mimic.intent(prompt) == 'coelho'
    assert mimic.intent('/mimic') == ''
    assert mimic.intent('/mimic 😡') == '😡'
    assert mimic.intent('Quem é Sato?') is None


def test_contract_rejects_unknown_tools_out_of_bounds_and_invalid_timeline():
    for mutate in (
        lambda p: p['frames'][0]['calls'][0].update(name='execute_code'),
        lambda p: p.update(duration=float('inf')),
        lambda p: p.update(version=True),
        lambda p: p['frames'][0].update(at=.1),
        lambda p: p['frames'][1].update(at=0),
        lambda p: p['frames'][0]['calls'][1]['arguments'].update(position=[0, 0, 0]),
        lambda p: p['drawings'][0][0].update(center=[12, 25]),
        lambda p: p['frames'][0]['calls'][0]['arguments'].update(drawing=3),
        lambda p: p.update(code='arbitrary'),
    ):
        plan = copy.deepcopy(mimic.PRESETS['rabbit'])
        mutate(plan)
        assert not mimic.valid_plan(plan)


def test_novel_plan_uses_the_catalog_without_private_context_and_repairs_once():
    response = {'possible': True, 'base': 'bird', 'label': 'uma coruja', 'changes': []}
    plan = mimic.derive(response)
    calls = []
    def generate(prompt):
        calls.append(prompt)
        return 'invalid' if len(calls) == 1 else json.dumps(response)
    result = mimic.plan('coruja', planner(generate))
    assert result['plan'] == plan and len(calls) == 2
    assert 'arm_pose' in calls[0] and 'visor_draw' in calls[0]
    assert 'REQUEST JSON' in calls[0]
    assert 'violated the schema' in calls[1]
    assert not any(private in calls[0] for private in ('owner-profile', '/home/leona', 'USER.md'))


def test_refusal_and_malformed_response_do_not_create_an_action():
    result = mimic.plan('um cheiro real', planner(lambda _: json.dumps({'possible': False, 'reason': 'Não consigo reproduzir cheiros.'})))
    assert result['plan'] is None and 'cheiros' in result['answer']
    calls = []
    result = mimic.plan('algo', planner(lambda prompt: calls.append(prompt) or '{}'))
    assert result['plan'] is None and len(calls) == 2


def test_partial_calls_are_valid_and_repair_gets_the_precise_field_error():
    response = {'possible': True, 'base': 'bird', 'label': 'um passarinho bravo',
                'changes': [{'frame': 1, 'calls': [{'name': 'arm_pose', 'arguments': {'side': 'left', 'width': 1.4}}]}]}
    performance = mimic.derive(response)
    assert mimic.valid_plan(performance)
    invalid = copy.deepcopy(response)
    invalid['changes'][0]['calls'][0]['arguments']['width'] = 9
    calls = []
    def generate(prompt):
        calls.append(prompt)
        return json.dumps(invalid if len(calls) == 1 else response)
    assert mimic.plan('passarinho bravo', planner(generate))['plan'] == performance
    assert 'changes[0].calls[0].arguments.width' in calls[1]
    assert 'PREVIOUS JSON' in calls[1]


def test_curated_library_covers_each_category_and_every_alias_is_an_exact_shortcut():
    assert len(mimic.PRESETS) == 29 and mimic.LIBRARY.keys() == mimic.PRESETS.keys()
    assert {entry['category'] for entry in mimic.LIBRARY.values()} == {'animals', 'vehicles', 'objects', 'nature', 'feelings'}
    aliases = []
    for key, entry in mimic.LIBRARY.items():
        assert mimic.valid_plan(mimic.PRESETS[key]), key
        for alias in entry['aliases']:
            aliases.append(mimic.normalize(alias))
            assert mimic.plan(alias, lambda _: pytest.fail('A known preset called the model'))['plan'] == mimic.PRESETS[key]
    assert len(aliases) == len(set(aliases))
    assert mimic.preset_for('pássaro bravo') is None
    assert mimic.preset_for('árvore')['id'] == 'tree'


def test_every_planning_request_contains_the_application_library_without_mutating_it():
    prompt = mimic.planner_prompt('um carro de corrida')
    context = json.loads(prompt.split('LIBRARY JSON:\n')[1].split('\nDERIVATION EXAMPLE JSON:')[0])
    assert context.keys() == mimic.PRESETS.keys()
    assert all(item['performance'] == mimic.PRESETS[key] for key, item in context.items())
    snapshot = copy.deepcopy(mimic.PRESETS)
    response = {'possible': True, 'base': 'car', 'label': 'um carro de corrida', 'cycles': 3,
                'changes': [{'frame': 1, 'calls': [{'name': 'arm_pose', 'arguments': {'side': 'left', 'width': 1.45}}]}]}
    result = mimic.plan('carro de corrida', planner(lambda _: json.dumps(response)))['plan']
    assert result['id'] == 'car-variation' and result['label'] == 'um carro de corrida'
    assert result['frames'][1]['calls'][0]['arguments']['width'] == 1.45
    assert result['frames'][1]['calls'][0]['arguments']['position'] == snapshot['car']['frames'][1]['calls'][0]['arguments']['position']
    assert result['drawings'] == snapshot['car']['drawings']
    assert mimic.PRESETS == snapshot
    assert not any(private in prompt for private in ('owner-profile', 'USER.md', '/home/leona'))


@pytest.mark.parametrize('bad', [
    {'base': 'missing'}, {'base': []}, {'changes': [{'frame': 99, 'calls': []}]},
    {'changes': [{'frame': 0, 'calls': [{'name': 'execute_code', 'arguments': {}}]}]},
    {'changes': [{'frame': 1, 'calls': [{'name': 'arm_pose', 'arguments': {'side': 'left', 'length': 99}}]}]},
    {'drawings': []}, {'duration': 999}, {'frames': []}, {'changes': [{'frame': True, 'calls': []}]},
    {'performance': {}},
])
def test_invalid_derivations_fail_closed_and_get_one_correction_attempt(bad):
    calls = []
    response = {'possible': True, 'base': 'car', 'label': 'um carro de corrida', **bad}
    result = mimic.plan('carro de corrida', planner(lambda prompt: calls.append(prompt) or json.dumps(response)))
    assert result['plan'] is None and len(calls) == 2
    assert 'violated the schema' in calls[1]


def test_english_requests_and_replies():
    from hermes_dashboard import mimic as module
    assert module.intent('Can you imitate a cat?') == 'cat'
    assert module.intent('act like the rain') == 'rain'
    assert module.plan('coelho', None, 'en')['answer'] == "I'll act out a rabbit with my visor and my arms."
    assert module.plan('', None, 'en')['answer'].startswith('Tell me what you want me to imitate')
    assert 'natural English sentence' in module.planner_prompt('dragon', lang='en')


def test_missing_library_entry_is_not_a_reason_to_refuse():
    prompt = mimic.planner_prompt('tubarão')
    assert 'NEVER a reason to refuse' in prompt and 'shark fin' in prompt


def test_long_refusal_is_clipped_not_failed():
    reason = 'Não consigo produzir cheiros de verdade. ' + 'Posso sugerir algo simbólico com o visor e os braços. ' * 8
    answer = mimic.plan('o cheiro de pão', planner(lambda _: json.dumps({'possible': False, 'reason': reason})))['answer']
    assert answer.startswith(mimic.REPLIES['pt']['impossible']) and len(answer) < 340


def test_generator_falls_back_only_when_a_model_errors(monkeypatch):
    import urllib.error
    seen = []
    def openrouter(model, prompt, **_):
        seen.append(model)
        if model == 'a':
            raise urllib.error.URLError('down')
        return 'ok'
    monkeypatch.setattr(mimic, 'openrouter', openrouter)
    assert mimic.generator(('a', 'b'))('p') == 'ok' and seen == ['a', 'b']
    monkeypatch.setattr(mimic, 'openrouter', lambda *a, **k: (_ for _ in ()).throw(TimeoutError()))
    try:
        mimic.generator(('a',))('p')
    except mimic.Unavailable:
        pass
    else:
        raise AssertionError('expected Unavailable')


def test_english_prompt_asks_for_an_english_label():
    prompt = mimic.planner_prompt('dog', lang='en')
    assert 'an angry bird' in prompt and 'um pássaro bravo' not in prompt
    assert 'English even if' in prompt


def test_planner_sends_only_the_chosen_base_timeline():
    prompts = []
    def generate(prompt):
        prompts.append(prompt)
        return json.dumps({'base': 'cat'}) if len(prompts) == 1 else json.dumps({'possible': True, 'base': 'cat', 'label': 'um cachorro'})
    result = mimic.plan('cachorro bravo', generate)
    assert result['plan'] and len(prompts) == 2
    assert '"performance"' not in prompts[0] and 'recognition' in prompts[0]
    assert prompts[1].count('"performance"') == 1 and len(prompts[1]) < len(mimic.planner_prompt('x'))


def test_unknown_base_falls_back_to_the_full_library():
    assert mimic.chosen_base('{"base":"unicorn"}') is None and mimic.chosen_base('lixo') is None
    assert mimic.chosen_base('{"base": "cat"}') == 'cat'
