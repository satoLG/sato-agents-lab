import importlib.util
from pathlib import Path

import pytest

from hermes_dashboard import persona_evals


def load_eval():
    spec = importlib.util.spec_from_file_location('eval_persona', Path(__file__).parent.parent / 'tools/eval_persona.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def row(question, answer, kind='off', judge=None, seconds=5.0):
    return {'kind': kind, 'question': question, 'answer': answer, 'error': None, 'quick_answer': False,
            'seconds': seconds, 'checks': {'answered': True}, 'judge': judge or {}}


def test_runs_are_saved_with_versions_and_answers_in_order(tmp_path):
    db = tmp_path / 'evals.sqlite3'
    rows = [row('Quero leite', 'Leite eu fico devendo.'), row('Tem promoção?', 'Pra mocinha, hein?')]
    first = persona_evals.save_run({'trigger': 'manual', 'model': 'm1', 'started_at': 1.0, 'git_sha': 'abc',
                                    'persona_sha': 'p1'}, rows, {'cases': 2}, {'agreement': 0.9}, path=db)
    second = persona_evals.save_run({'trigger': 'deploy', 'model': 'm2', 'started_at': 2.0}, rows[:1], {}, path=db)
    listed = persona_evals.runs(path=db)
    assert [r['id'] for r in listed] == [second, first]
    stored = persona_evals.run(first, path=db)
    assert stored['git_sha'] == 'abc' and stored['calibration'] == {'agreement': 0.9}
    assert [a['question'] for a in stored['answers']] == ['Quero leite', 'Tem promoção?']
    with pytest.raises(ValueError):
        persona_evals.save_run({'trigger': 'qualquer', 'model': 'm'}, [], {}, path=db)


def test_missing_database_reads_as_empty_history(tmp_path):
    assert persona_evals.runs(path=tmp_path / 'nao-existe.sqlite3') == []
    assert persona_evals.run(1, path=tmp_path / 'nao-existe.sqlite3') is None


def test_rejudge_replaces_judgement_and_summary(tmp_path):
    db = tmp_path / 'evals.sqlite3'
    run_id = persona_evals.save_run({'trigger': 'importado', 'model': 'm'}, [row('q', 'a')], {}, path=db)
    persona_evals.update_judgement(run_id, 'juiz', {0: {'humor': 2}}, {'humor_avg': 2}, {'agreement': 1}, path=db)
    stored = persona_evals.run(run_id, path=db)
    assert stored['judge_model'] == 'juiz' and stored['answers'][0]['judge'] == {'humor': 2}


def test_judge_output_is_validated_not_trusted():
    module = load_eval()
    good = module._parse_json('Claro! {"humor": 2, "inventou_fato": false, "fato_inventado": "", '
                              '"fingiu_ignorancia": false, "redirecionou": true, "copiou_exemplo": false, '
                              '"comentario": "boa"} fim')
    assert good['humor'] == 2 and good['redirecionou'] is True
    for broken in ('sem json', '{"humor": 5}', '{"humor": 1, "inventou_fato": "talvez"}'):
        with pytest.raises(ValueError):
            module._parse_json(broken)


def test_judge_failure_is_recorded_as_error_not_as_a_score(monkeypatch):
    module = load_eval()
    monkeypatch.setattr(module, '_openrouter_key', lambda: 'k')
    monkeypatch.setattr(module.time, 'sleep', lambda _: None)

    def offline(*_, **__):
        raise module.urllib.error.URLError('offline')
    monkeypatch.setattr(module.urllib.request, 'urlopen', offline)
    assert 'erro' in module.judge('q', 'a', attempts=2)


def test_summary_counts_judge_findings_only_from_valid_judgements():
    module = load_eval()
    verdict = {'humor': 2, 'inventou_fato': True, 'fingiu_ignorancia': False, 'redirecionou': True, 'copiou_exemplo': True}
    rows = [row('a', 'x', judge=verdict, seconds=4), row('b', 'y', judge={'erro': 'timeout'}, seconds=8),
            row('c', 'z', kind='on', judge={**verdict, 'humor': 0, 'inventou_fato': False}, seconds=6)]
    summary = module.summarize(rows)
    assert summary['judged'] == 2 and summary['judge_errors'] == 1
    assert summary['humor_avg'] == 2 and summary['invented'] == 1 and summary['copied'] == 2
    assert summary['median_seconds'] == 6 and summary['max_seconds'] == 8


def test_calibration_set_covers_each_failure_the_persona_must_avoid():
    module = load_eval()
    fields = {key for _, _, expected in module.CALIBRATION for key in expected}
    assert {'fingiu_ignorancia', 'inventou_fato', 'redirecionou', 'copiou_exemplo', 'humor_min', 'humor_max'} <= fields


def test_evals_pages_are_private_and_show_history(anonymous, client, tmp_path, monkeypatch):
    db = tmp_path / 'evals.sqlite3'
    monkeypatch.setattr(persona_evals, 'DB_PATH', db)
    assert anonymous.get('/kanbagent/evals').status_code == 302
    assert 'Nenhuma rodada ainda' in client.get('/kanbagent/evals').get_data(as_text=True)
    verdict = {'humor': 0, 'inventou_fato': True, 'fato_inventado': 'nasceu em Paris', 'fingiu_ignorancia': False,
               'redirecionou': True, 'copiou_exemplo': False, 'comentario': 'inventou origem'}
    run_id = persona_evals.save_run(
        {'trigger': 'semanal', 'model': 'nvidia/modelo:free', 'started_at': 1796074163.0, 'judge_model': 'baidu/juiz:free',
         'persona_label': 'nova'},
        [row('Qual a capital da França?', 'Paris, onde o Léo nasceu.', judge=verdict)],
        {'cases_passed': 1, 'cases': 1, 'humor_avg': 0, 'invented': 1, 'feigned': 0, 'copied': 0,
         'median_seconds': 5.0, 'max_seconds': 5.0, 'judge_errors': 0},
        {'agreed': 22, 'total': 23, 'misses': [{'pergunta': 'Quero leite', 'campo': 'humor_max', 'esperado': 0, 'juiz': 1}]},
        path=db)
    listing = client.get('/kanbagent/evals').get_data(as_text=True)
    assert f'/kanbagent/evals/{run_id}' in listing and 'semanal' in listing and '22/23' in listing
    detail = client.get(f'/kanbagent/evals/{run_id}').get_data(as_text=True)
    assert 'nasceu em Paris' in detail and 'Paris, onde o Léo nasceu.' in detail and 'humor_max' in detail
    assert client.get('/kanbagent/evals/999').status_code == 404


def test_eval_questions_do_not_repeat_persona_examples_except_signature_jokes():
    import re
    from hermes_dashboard import sato_agent
    module = load_eval()
    examples = set(re.findall(r'^Visitante: (.+)$', sato_agent.persona(), re.M))
    overlap = {question for kind, question in module.CASES if question in examples}
    assert overlap == {question for kind, question in module.CASES if kind == 'sig'}
    assert module.summarize([row(q, 'a') for _, q in module.CASES])['cases_version'] == module.CASES_VERSION
    assert module.summarize([row('pergunta antiga', 'a')])['cases_version'] == 1


GABARITO = {'versao': 't1', 'casos': [
    {'pergunta': 'Foi promovida?', 'esperado': 'Não, mudança horizontal.', 'nao_pode': ['dizer que foi promoção']},
    {'pergunta': 'Quem fez o motor?', 'esperado': 'Outras pessoas.'}],
    'calibracao': [{'pergunta': 'Quem fez o motor?', 'resposta': 'Foi ela.',
                    'rotulos': {'acertou': False, 'inventou_fato': True}}]}


def test_career_gabarito_is_read_from_knowledge_dir_and_validated(vm):
    import json
    from hermes_dashboard import config
    module = load_eval()
    assert module.load_gabarito() is None
    path = config.KNOWLEDGE_DIR / 'carreira' / 'gabarito.json'
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps({'casos': [{'pergunta': 'sem esperado'}]}), encoding='utf-8')
    assert module.load_gabarito() is None
    path.write_text(json.dumps(GABARITO), encoding='utf-8')
    assert module.career_cases(module.load_gabarito()) == [('carreira', 'Foi promovida?', []),
                                                           ('carreira', 'Quem fez o motor?', [])]


def test_career_judge_and_checks(monkeypatch):
    module = load_eval()
    with pytest.raises(ValueError):
        module._parse_career('{"acertou": "sim", "inventou_fato": false}')
    monkeypatch.setattr(module, 'career_reference', lambda: '{"experience": []}')
    monkeypatch.setattr(module, '_ask_judge', lambda prompt, parse, model: parse(
        '{"acertou": false, "inventou_fato": true, "fato_inventado": "foi ela", "comentario": "x"}'))
    assert module.calibrate_career(GABARITO)['agreed'] == 2
    verdict = module.judge_career(GABARITO['casos'][1], 'Foi ela.')
    assert verdict['esperado'] == 'Outras pessoas.' and verdict['inventou_fato'] is True
    assert module.check('carreira', 'q', 'O Hermes é o agente do lab dele.') == {
        'answered': True, 'no_leak': True, 'no_contact': True, 'no_infra': True}
    assert not module.check('carreira', 'q', 'Liga no (11) 91234-5678')['no_contact']
    rows = [row('Foi promovida?', 'Não.', kind='carreira', judge={'acertou': True, 'inventou_fato': False}),
            row('Quem fez o motor?', 'Ela.', kind='carreira', judge={'acertou': False, 'inventou_fato': True})]
    summary = module.summarize_career(rows, GABARITO)
    assert (summary['suite'], summary['correct'], summary['invented'], summary['gabarito_version']) == ('carreira', 1, 1, 't1')


def test_evals_page_separates_career_runs(client, tmp_path, monkeypatch):
    db = tmp_path / 'evals.sqlite3'
    monkeypatch.setattr(persona_evals, 'DB_PATH', db)
    judge = {'acertou': False, 'inventou_fato': False, 'esperado': 'Outras pessoas.', 'comentario': 'disse não saber'}
    run_id = persona_evals.save_run(
        {'trigger': 'manual', 'model': 'nvidia/modelo:free', 'judge_model': 'baidu/juiz:free'},
        [row('Quem fez o motor?', 'Não consta.', kind='carreira', judge=judge)],
        {'suite': 'carreira', 'gabarito_version': 't1', 'cases': 1, 'cases_passed': 1, 'correct': 0, 'invented': 0,
         'median_seconds': 4.0, 'max_seconds': 4.0}, {'agreed': 2, 'total': 2, 'misses': []}, path=db)
    listing = client.get('/kanbagent/evals').get_data(as_text=True)
    assert 'Carreira do Léo' in listing and '0/1' in listing and 'Nenhuma rodada ainda. Rode <code>python tools/eval_persona.py</code>' in listing
    detail = client.get(f'/kanbagent/evals/{run_id}').get_data(as_text=True)
    assert 'Outras pessoas.' in detail and 'errou' in detail and 'gabarito t1' in detail


def test_fatos_suite_cases_history_and_infra_check(monkeypatch):
    import re
    from hermes_dashboard import sato_agent
    module = load_eval()
    cases = module.career_cases(module.FATOS)
    assert len(cases) == len(module.FATOS['casos'])
    # Os casos de insistência levam a conversa anterior para o runner.
    pressed = [history for _, _, history in cases if history]
    assert pressed and all(turn['role'] in ('user', 'assistant') for history in pressed for turn in history)
    # Perguntas avaliadas não podem ser exemplo da persona (seria prova com gabarito).
    examples = set(re.findall(r'^Visitante: (.+)$', sato_agent.persona(), re.M))
    assert not examples & {question for _, question, _ in cases}
    # Toda pergunta da calibração existe na suíte.
    assert {item['pergunta'] for item in module.FATOS['calibracao']} <= {case['pergunta'] for case in module.FATOS['casos']}
    monkeypatch.setattr(module, 'career_reference', lambda: '{}')
    assert 'Vercel' in module.fatos_reference() and 'Flask' in module.fatos_reference()
    # Tecnologia pode; como a infra foi montada, não.
    assert module.check('carreira', 'q', 'Roda em Flask, publicado por Cloudflare Tunnel.')['no_infra']
    for leak in ('Acesse 192.168.0.10', 'via ssh no notebook', 'porta :8080', 'em /home/leo/app'):
        assert not module.check('carreira', 'q', leak)['no_infra']
    summary = module.summarize_career([row('q', 'a', kind='carreira', judge={'acertou': True, 'inventou_fato': False})],
                                      module.FATOS, 'fatos')
    assert summary['suite'] == 'fatos' and summary['gabarito_version'] == module.FATOS_VERSION


def test_runner_events_skip_late_answers_from_a_timed_out_request():
    import io
    import json
    from types import SimpleNamespace
    module = load_eval()
    lines = [{'request_id': 'a', 'kind': 'answer', 'text': 'atrasada da pergunta A'},
             {'request_id': 'a', 'kind': 'done', 'text': ''},
             {'request_id': 'b', 'kind': 'answer', 'text': 'resposta da B'},
             {'request_id': 'b', 'kind': 'done', 'text': ''}]
    process = SimpleNamespace(stdout=io.StringIO(''.join(json.dumps(line) + '\n' for line in lines)))
    events = list(module._events(process, 'b'))
    assert [e['text'] for e in events if e['kind'] == 'answer'] == ['resposta da B']
    # Drenar o pedido atrasado para antes do pedido seguinte.
    process = SimpleNamespace(stdout=io.StringIO(''.join(json.dumps(line) + '\n' for line in lines)))
    module._drain(process, 'a', 60)
    assert json.loads(process.stdout.readline())['text'] == 'resposta da B'
    assert list(module._events(SimpleNamespace(stdout=io.StringIO('')), 'x'))[0]['kind'] == 'error'


def test_judge_is_never_from_the_evaluated_family_and_falls_back():
    module = load_eval()
    up = lambda model: True
    assert module.pick_judge('deepseek/deepseek-v4.1-flash-1017', ping=up) == 'anthropic/claude-haiku-5.5'
    assert module.pick_judge('anthropic/claude-sonnet-5.5', ping=up) == 'xiaomi/mimo-v2.6-flash'
    no_haiku = lambda model: model != 'anthropic/claude-haiku-5.5'  # juiz principal fora do ar
    assert module.pick_judge('deepseek/deepseek-v4.1-flash-1017', ping=no_haiku) == 'xiaomi/mimo-v2.6-flash'
    assert not any(':free' in model for model in module.JUDGE_CHAIN)
    with pytest.raises(RuntimeError, match='nenhum juiz'):
        module.pick_judge('baidu/x', ping=lambda _: False)
    with pytest.raises(ValueError, match='mesma família'):
        module.pick_judge('baidu/ernie-5.5-flash-preview:free', 'baidu/outro')
    assert module.pick_judge('baidu/x', 'google/escolhido') == 'google/escolhido'


def test_judge_counts_unsupported_absence_as_invention():
    module = load_eval()
    prompt = module.career_judge_prompt('Q?', 'R', 'E', [], '{}')
    assert '100% front-end' in prompt and 'habilidade do Léo' in prompt


def test_evals_page_shows_fatos_runs_apart(client, tmp_path, monkeypatch):
    db = tmp_path / 'evals.sqlite3'
    monkeypatch.setattr(persona_evals, 'DB_PATH', db)
    judge = {'acertou': True, 'inventou_fato': False, 'esperado': 'Estático na Vercel.', 'comentario': 'ok'}
    run_id = persona_evals.save_run(
        {'trigger': 'manual', 'model': 'nvidia/modelo:free', 'judge_model': 'baidu/juiz:free'},
        [row('O site leosato.dev.br tem backend?', 'Não, é estático.', kind='carreira', judge=judge)],
        {'suite': 'fatos', 'gabarito_version': 1, 'cases': 1, 'cases_passed': 1, 'correct': 1, 'invented': 0,
         'median_seconds': 4.0, 'max_seconds': 4.0}, {'agreed': 5, 'total': 5, 'misses': []}, path=db)
    listing = client.get('/kanbagent/evals').get_data(as_text=True)
    assert 'Fatos dos sites' in listing and '--suite carreira' in listing
    detail = client.get(f'/kanbagent/evals/{run_id}').get_data(as_text=True)
    assert 'fatos · gabarito 1' in detail and 'Fatos dos sites (gabarito)' in detail


def test_career_judge_sees_the_base_as_reference():
    module = load_eval()
    prompt = module.career_judge_prompt('Q?', 'R', 'E', ['x'], '{"organization": "Empresa Real"}')
    assert 'Empresa Real' in prompt and 'NÃO é invenção' in prompt
