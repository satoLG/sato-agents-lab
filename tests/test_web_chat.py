import sqlite3
import subprocess
import os
import time
import io
import json
from collections import defaultdict, deque

import pytest
from werkzeug.security import generate_password_hash

from app import app
from hermes_dashboard import auth, web_chat


@pytest.fixture
def private_chat(vm, tmp_path, monkeypatch):
    monkeypatch.setattr(auth, "LOGIN_ATTEMPTS", defaultdict(deque))
    monkeypatch.setattr(auth, "SESSION_SECRET", "test-session-secret")
    monkeypatch.setattr(auth, "PASSWORD_HASH", generate_password_hash("senha-forte-de-teste"))
    monkeypatch.setattr(web_chat, "DB_PATH", tmp_path / "private" / "queue.db")
    monkeypatch.setattr(web_chat.chat_context.vm, "snapshot", lambda **_: {"cpu": {"total": 42}})
    monkeypatch.setattr(web_chat.chat_context.memory, "catalog", lambda: {"documents": [], "skills": []})
    monkeypatch.setattr(web_chat.chat_context.rag, "catalog", lambda: {"docs": [], "total": 0})
    monkeypatch.setattr(web_chat.lab, "snapshot", lambda: {
        "now": "2026-09-23T12:00:00Z", "metrics": {"cpu": 42, "memory": 61, "processes": 3},
        "workers": [{"id": "guide:hermes", "name": "Hermes", "sector": "hermes", "kind": "guide", "status": "observed", "description": "Núcleo", "facts": ["CPU real"]}],
    })
    app.secret_key = "test-session-secret"
    app.config.update(TESTING=True, SESSION_COOKIE_SECURE=False)
    with app.test_client() as client:
        yield client


def authorize(client):
    response = client.post("/api/lab/hermes-chat/login", json={"password": "senha-forte-de-teste"})
    assert response.status_code == 200
    return {"X-Chat-CSRF": response.get_json()["csrf"]}


def test_private_queue_requires_login_csrf_and_informational_question(private_chat):
    url = "/api/lab/hermes-chat/jobs"
    body = {"robot_id": "guide:hermes", "question": "Me explique a formação das estrelas"}
    assert private_chat.post(url, json=body).status_code == 401
    assert private_chat.post("/api/lab/hermes-chat/login", json={"password": "errada"}).status_code == 401
    headers = authorize(private_chat)
    assert private_chat.post(url, json=body).status_code == 403
    assert private_chat.post(url, json=body, headers={**headers, "Origin": "https://evil.test"}).status_code == 403
    assert private_chat.post(url, json={**body, "robot_id": "guide:vm"}, headers=headers).status_code == 400
    assert private_chat.post(url, json={**body, "question": ""}, headers=headers).status_code == 400
    accepted = private_chat.post(url, json=body, headers=headers)
    assert accepted.status_code == 202
    item = private_chat.get(f"{url}/{accepted.get_json()['id']}").get_json()
    assert item["status"] == "queued" and item["question"] == body["question"]
    if os.name != "nt":
        assert web_chat.DB_PATH.stat().st_mode & 0o777 == 0o600


def test_queue_recovers_a_crashed_worker_and_keeps_history(private_chat, monkeypatch):
    headers = authorize(private_chat)
    created = private_chat.post("/api/lab/hermes-chat/jobs", json={"robot_id": "guide:hermes", "question": "O que a VM faz?"}, headers=headers).get_json()["id"]
    row = web_chat._claim()
    assert row["id"] == created
    conn = sqlite3.connect(web_chat.DB_PATH)
    conn.execute("UPDATE jobs SET lease_until=? WHERE id=?", (time.time() - 1, created))
    conn.commit(); conn.close()
    recovered = web_chat._claim()
    assert recovered["id"] == created
    web_chat._finish(recovered, answer="A VM usa CPU e RAM.")
    jobs = private_chat.get("/api/lab/hermes-chat/history?robot_id=guide:hermes").get_json()["jobs"]
    assert jobs[0]["status"] == "done" and jobs[0]["answer"] == "A VM usa CPU e RAM."


def test_sato_invocation_uses_visitor_identity_without_vm_telemetry(private_chat, monkeypatch):
    calls = []
    def run(payload, on_event):
        calls.append(payload)
        on_event('search', 'Buscando informações na web')
        on_event('model', 'Consultando modelo')
        return 'CPU em 42%.'
    monkeypatch.setattr(web_chat.RUNNER, 'run', run)
    headers=authorize(private_chat)
    created=private_chat.post('/api/lab/hermes-chat/jobs',json={'robot_id':'guide:hermes','question':'Qual a CPU?'},headers=headers).get_json()['id']
    assert web_chat._answer(web_chat._claim()) == 'CPU em 42%.'
    assert calls[0]['id'] == created and 'Sato Agent' in calls[0]['prompt']
    assert '42' not in calls[0]['prompt']
    assert calls[0]['history'] == []
    job=private_chat.get('/api/lab/hermes-chat/jobs/'+created).get_json()
    assert any(event['kind']=='context' for event in job['progress'])
    assert any(event['kind']=='search' for event in job['progress'])
    assert any(event['kind']=='model' for event in job['progress'])

def test_model_chain_falls_back_in_order_and_fails_fast(private_chat, monkeypatch):
    from hermes_dashboard.warm_runner import ModelUnavailable
    tried = []
    monkeypatch.setattr(web_chat.RUNNER, 'models', ['free/a:free', 'free/b:free', 'paid/c'])
    def run(payload, on_event):
        tried.append(payload['model'])
        if payload['model'] != 'paid/c':
            raise ModelUnavailable('Hermes worker timed out')
        return 'Resposta do pago.'
    monkeypatch.setattr(web_chat.RUNNER, 'run', run)
    assert web_chat.ask_model({'id': 'x', 'prompt': 'p'}, lambda *_: None) == 'Resposta do pago.'
    assert tried == ['free/a:free', 'free/b:free', 'paid/c']
    # Isolamento de tools nunca cai para o próximo modelo.
    monkeypatch.setattr(web_chat.RUNNER, 'run', lambda *_: (_ for _ in ()).throw(RuntimeError('isolation failed')))
    with pytest.raises(RuntimeError, match='isolation'):
        web_chat.ask_model({'id': 'x', 'prompt': 'p'}, lambda *_: None)
    # Nenhum modelo respondeu: o job falha na hora, com mensagem clara, sem nova tentativa.
    monkeypatch.setattr(web_chat.RUNNER, 'run', lambda *_: (_ for _ in ()).throw(ModelUnavailable('timed out')))
    headers = authorize(private_chat)
    created = private_chat.post('/api/lab/hermes-chat/jobs', json={'robot_id': 'guide:hermes', 'question': 'Qual a CPU?'},
                                headers=headers).get_json()['id']
    row = web_chat._claim()
    try:
        web_chat._finish(row, answer=web_chat._answer(row))
    except ModelUnavailable:
        web_chat._finish(row, error=web_chat.UNAVAILABLE, retry=False)
    job = private_chat.get('/api/lab/hermes-chat/jobs/' + created).get_json()
    assert job['status'] == 'failed' and job['error'] == web_chat.UNAVAILABLE


def test_prompt_is_compact_and_history_is_trimmed(private_chat, monkeypatch):
    context = {'vm_context': {'owner_profile': {'name': 'Leonardo Sato', 'end': '', 'ressalvas': [], 'x': None,
                                                'experience': [{'role': 'Dev', 'frentes': []}]}}}
    prompt = web_chat.build_prompt('Oi?', context)
    sent = prompt.split('Contexto JSON:\n')[1].split('\nPergunta JSON:')[0]
    assert sent == '{"vm_context":{"owner_profile":{"name":"Leonardo Sato","experience":[{"role":"Dev"}]}}}'
    assert '<sugestao>' in prompt  # o eval usa este mesmo prompt
    payloads = []
    monkeypatch.setattr(web_chat.RUNNER, 'run', lambda payload, _: payloads.append(payload) or 'ok')
    headers = authorize(private_chat)
    for index in range(6):
        private_chat.post('/api/lab/hermes-chat/jobs', headers=headers, json={
            'robot_id': 'guide:hermes', 'question': f'Pergunta {index}?', 'conversation_id': 'd' * 32})
        row = web_chat._claim()
        answer = 'x' * 900 if index == 0 else 'ok'
        web_chat._answer(row)
        web_chat._finish(row, answer=answer)
    last = payloads[-1]['history']
    assert len(last) == 2 * web_chat.HISTORY_TURNS
    assert [turn['content'] for turn in last if turn['role'] == 'user'][0] == 'Pergunta 1?'
    first = payloads[-1 - 4]['history']  # 2ª pergunta vê a resposta longa da 1ª, encurtada
    assert len(first[1]['content']) <= web_chat.HISTORY_ANSWER_CHARS + 1 and first[1]['content'].endswith('…')


def test_progress_stream_is_private_and_preserves_intermediate_events(private_chat):
    assert private_chat.get('/api/lab/hermes-chat/stream?robot_id=guide:hermes').status_code==401
    headers=authorize(private_chat)
    created=private_chat.post('/api/lab/hermes-chat/jobs',json={'robot_id':'guide:hermes','question':'Olá'},headers=headers).get_json()['id']
    web_chat._progress(created,'model','Consultando modelo')
    response=private_chat.get('/api/lab/hermes-chat/stream?robot_id=guide:hermes',buffered=False)
    event=next(response.response).decode()
    response.close()
    assert 'event: history' in event and 'Consultando modelo' in event


def test_submit_does_not_prepare_or_capture_stale_vm_context(private_chat,monkeypatch):
    def unavailable(*args,**kwargs):raise AssertionError('Context must be collected by the worker')
    monkeypatch.setattr(web_chat,'_context',unavailable)
    headers=authorize(private_chat)
    result=private_chat.post('/api/lab/hermes-chat/jobs',json={'robot_id':'guide:hermes','question':'CPU agora?'},headers=headers)
    assert result.status_code==202
    row=web_chat._claim()
    assert json.loads(row['context'])['prepared_at'] is None
    monkeypatch.setattr(web_chat,'_context',lambda *args,**kwargs:None)
    with pytest.raises(RuntimeError,match='Current VM context unavailable'):web_chat._answer(row)


def test_repository_question_uses_oldest_indexed_commit_without_vm_telemetry(private_chat, monkeypatch):
    def unexpected(*args, **kwargs):
        pytest.fail("A repository question must not collect VM telemetry or the local skills catalog")

    monkeypatch.setattr(web_chat.lab, 'snapshot', unexpected)
    monkeypatch.setattr(web_chat.chat_context.vm, 'snapshot', unexpected)
    monkeypatch.setattr(web_chat.chat_context.memory, 'catalog', unexpected)
    docs = [
        {'type': 'commit', 'repo': 'satoLG/newer', 'title': 'Newer', 'updated': '2024-02-01',
         'url': 'https://github.com/satoLG/newer/commit/new'},
        {'type': 'commit', 'repo': 'satoLG/older', 'title': 'First indexed commit', 'updated': '2019-08-01',
         'url': 'https://github.com/satoLG/older/commit/old'},
        {'type': 'readme', 'repo': 'satoLG/older', 'title': 'README'},
    ]
    monkeypatch.setattr(web_chat.chat_context.rag, 'catalog', lambda **_: {'docs': docs, 'total': len(docs)})
    monkeypatch.setattr(web_chat.chat_context, 'CACHE', web_chat.chat_context.SourceCache())

    context = web_chat._context('guide:hermes', question='Olhando o repositório mais antigo do sato, quais melhorias faria?')
    assert set(context) == {'vm_context'}
    rag = context['vm_context']['rag']
    assert set(context['vm_context']) == {'rag', 'freshness', 'limits', 'portfolio'}
    assert rag['commit_summary']['earliest_indexed_commit']['repo'] == 'satoLG/older'
    assert {d['repo'] for d in rag['documents']} == {'satoLG/older'}
    assert web_chat._context('guide:hermes', question='Oi, tudo bem?') == {'vm_context': {}}


def test_language_follow_up_reuses_verified_target_only_in_same_conversation(private_chat, monkeypatch):
    docs = [
        {"type": "commit", "repo": "satoLG/first", "url": f"first/{i}"}
        for i in range(2)
    ] + [
        {"type": "commit", "repo": "satoLG/game", "url": "game/1"},
        {"type": "readme", "repo": "satoLG/game", "preview": "Tower defense 3D"},
        {"type": "repository_metadata", "repo": "satoLG/game",
         "repository_metadata": {"primary_language": "JavaScript"}},
    ]
    monkeypatch.setattr(web_chat.chat_context.rag, "catalog", lambda **_: {"docs": docs, "total": len(docs)})
    monkeypatch.setattr(web_chat.chat_context, "CACHE", web_chat.chat_context.SourceCache())
    prompts = []
    def run(payload, _):
        prompts.append(payload["prompt"])
        return "Resposta de teste sem nome de repositório."
    monkeypatch.setattr(web_chat.RUNNER, "run", run)
    headers = authorize(private_chat)
    def send(question, conversation_id):
        response = private_chat.post("/api/lab/hermes-chat/jobs", headers=headers, json={
            "robot_id": "guide:hermes", "question": question, "conversation_id": conversation_id,
        })
        assert response.status_code == 202
        row = web_chat._claim()
        web_chat._finish(row, answer=web_chat._answer(row))
    send("Me fala sobre o segundo repositório mais commitado", "a" * 32)
    send("Qual a linguagem desse repositório aí?", "a" * 32)
    send("Qual a linguagem desse repositório aí?", "b" * 32)
    def rag_context(prompt):
        return json.loads(prompt.split("Contexto JSON:\n")[1].split("\nPergunta JSON:")[0])["vm_context"]["rag"]
    assert rag_context(prompts[1])["repository_metadata"] == [
        {"repo": "satoLG/game", "primary_language": "JavaScript"}
    ]
    assert "repository_metadata" not in rag_context(prompts[2])


def test_owner_and_project_evidence_reach_runner_in_conversation(private_chat, monkeypatch):
    directory = web_chat.config.HERMES_HOME / 'private'
    directory.mkdir()
    (directory / 'owner-profile.json').write_text(json.dumps({
        'name': 'Leonardo Sato', 'bio': 'Desenvolvedor de software.',
        'experience': [{'organization': 'Empresa', 'role': 'Dev Python'}],
        'birth_date': '1996-06-05',
    }))
    docs = [
        {'type': 'readme', 'repo': 'satoLG/game', 'preview': 'Jogo de defesa 3D',
         'url': 'https://github.com/satoLG/game'},
        {'type': 'repository_metadata', 'repo': 'satoLG/game',
         'repository_metadata': {'primary_language': 'JavaScript'}},
        {'type': 'commit', 'repo': 'satoLG/game', 'title': 'Ajusta controles',
         'updated': '2026-11-12', 'url': 'https://github.com/satoLG/game/commit/abc'},
    ]
    monkeypatch.setattr(web_chat.chat_context.rag, 'catalog', lambda **_: {'docs': docs})
    payloads = []
    def run(payload, _):
        payloads.append(payload)
        return 'Resposta apoiada no contexto.'
    monkeypatch.setattr(web_chat.RUNNER, 'run', run)
    headers = authorize(private_chat)
    for question in ('Quem é o dono desse site?', 'E a experiência dele?', 'Quais trabalhos ele fez até então?'):
        response = private_chat.post('/api/lab/hermes-chat/jobs', headers=headers, json={
            'robot_id': 'guide:hermes', 'question': question, 'conversation_id': 'c' * 32,
        })
        assert response.status_code == 202
        row = web_chat._claim()
        web_chat._finish(row, answer=web_chat._answer(row))
    contexts = [json.loads(payload['prompt'].split('Contexto JSON:\n')[1].split('\nPergunta JSON:')[0])['vm_context']
                for payload in payloads]
    assert all(context['owner_profile']['name'] == 'Leonardo Sato' for context in contexts)
    assert all('birth_date' not in context['owner_profile'] for context in contexts)
    assert contexts[1]['owner_profile']['experience'][0]['role'] == 'Dev Python'
    project = contexts[2]['rag']['project_overview'][0]
    assert project['readme']['preview'] == 'Jogo de defesa 3D'
    assert project['repository_metadata']['primary_language'] == 'JavaScript'
    assert project['recent_changes'][0]['url'].endswith('/commit/abc')
    assert len(payloads[2]['history']) == 4

def test_mimic_queue_passes_only_robot_tools_and_persists_a_valid_plan(private_chat, monkeypatch):
    import copy
    plan = copy.deepcopy(web_chat.mimic.PRESETS['bird'])
    plan.update(id='bird-variation', label='um pássaro bravo')
    plan['frames'][1]['calls'][-1]['arguments']['pitch'] = -.12
    calls = []
    def run(model, prompt, **_):
        if prompt.startswith('Sato Agent is a robot with ONLY'):
            return '{"base":"bird"}'
        calls.append({'model': model, 'prompt': prompt})
        return json.dumps({'possible': True, 'base': 'bird', 'label': 'um pássaro bravo',
                           'changes': [{'frame': 1, 'calls': [{'name': 'body_pose', 'arguments': {'pitch': -.12}}]}]})
    monkeypatch.setattr(web_chat.RUNNER, 'run', lambda *a: (_ for _ in ()).throw(AssertionError('Hermes gateway used')))
    monkeypatch.setattr(web_chat.mimic, 'openrouter', run)
    monkeypatch.setattr(web_chat, '_context', lambda *a, **k: (_ for _ in ()).throw(AssertionError('Private context read')))
    headers = authorize(private_chat)
    created = private_chat.post('/api/lab/hermes-chat/jobs', json={'robot_id': 'guide:hermes', 'question': '/mimic um pássaro bravo'}, headers=headers).json
    row = web_chat._claim()
    answer = web_chat._answer(row)
    assert 'Vou tentar' in answer and len(calls) == 1
    assert calls[0]['model'] == web_chat.mimic.MODELS[0] and 'arm_pose' in calls[0]['prompt']
    assert 'owner-profile' not in calls[0]['prompt'] and 'USER.md' not in calls[0]['prompt']
    web_chat._finish(row, answer=answer)
    job = private_chat.get('/api/lab/hermes-chat/jobs/' + created['id']).json
    assert job['mimic_plan'] == plan and job['mimic_result']['status'] == 'planned'
    endpoint = '/api/lab/hermes-chat/jobs/' + created['id'] + '/mimic-result'
    assert private_chat.post(endpoint, json={'status': 'started'}).status_code == 403
    assert private_chat.post(endpoint, json={'status': []}, headers=headers).status_code == 400
    started = private_chat.post(endpoint, json={'status': 'started'}, headers=headers)
    assert started.status_code == 200 and started.json['job']['mimic_result']['status'] == 'started'
    completed = private_chat.post(endpoint, json={'status': 'completed'}, headers=headers)
    assert completed.json['job']['mimic_result']['status'] == 'completed'
    assert 'Representei' in completed.json['job']['answer']
    late = private_chat.post(endpoint, json={'status': 'cancelled'}, headers=headers)
    assert late.json['job']['mimic_result'] == completed.json['job']['mimic_result']
    assert late.json['job']['mimic_plan'] == plan


def test_invalid_mimic_plan_is_not_delivered_as_an_executable_action(private_chat, monkeypatch):
    monkeypatch.setattr(web_chat.mimic, 'openrouter', lambda *args, **_: '{"possible":true,"performance":{"code":"run anything"}}')
    headers = authorize(private_chat)
    created = private_chat.post('/api/lab/hermes-chat/jobs', json={'robot_id': 'guide:hermes', 'question': '/mimic um moinho'}, headers=headers).json
    row = web_chat._claim()
    answer = web_chat._answer(row)
    web_chat._finish(row, answer=answer)
    job = private_chat.get('/api/lab/hermes-chat/jobs/' + created['id']).json
    assert 'mimic_plan' not in job and 'Não consegui transformar' in answer
    assert private_chat.post('/api/lab/hermes-chat/jobs/' + created['id'] + '/mimic-result', json={'status': 'completed'}, headers=headers).status_code == 409


def visit(client):
    response = client.get("/api/lab/hermes-chat/session")
    data = response.get_json()
    assert response.status_code == 200 and data["authenticated"] is True and data["owner"] is False
    return {"X-Chat-CSRF": data["csrf"]}


def visitor_message(conversation, question="Quem é o Léo?"):
    return {"robot_id": "guide:hermes", "question": question, "conversation_id": conversation,
            "request_id": os.urandom(16).hex()}


def test_visitor_chats_without_password_but_only_sees_own_conversations(private_chat):
    url = "/api/lab/hermes-chat/jobs"
    owner = authorize(private_chat)
    mine = private_chat.post(url, json=visitor_message("a" * 32, "pergunta do dono"), headers=owner)
    assert mine.status_code == 202
    private_chat.post("/logout", headers=owner)
    with app.test_client() as visitor:
        headers = visit(visitor)
        assert visitor.post(url, json=visitor_message("b" * 32)).status_code == 403
        assert visitor.post(url, json=visitor_message("b" * 32), headers=headers).status_code == 202
        listed = visitor.get("/api/lab/hermes-chat/conversations").get_json()["conversations"]
        assert [c["id"] for c in listed] == ["b" * 32]
        assert visitor.get(f"{url}/{mine.get_json()['id']}").status_code == 404
        history = visitor.get("/api/lab/hermes-chat/history?robot_id=guide:hermes").get_json()["jobs"]
        assert [j["question"] for j in history] == ["Quem é o Léo?"]
        # Não escreve na conversa de outro dono nem na conversa legada.
        assert visitor.post(url, json=visitor_message("a" * 32), headers=headers).status_code == 404
        legacy = visitor_message(web_chat.LEGACY_CONVERSATION)
        assert visitor.post(url, json=legacy, headers=headers).status_code == 400
        # Visitante não vira login do site.
        assert visitor.get("/dashboard").status_code == 302
        assert visitor.get("/kanbagent").status_code == 302
    with app.test_client() as other:
        visit(other)
        assert other.get("/api/lab/hermes-chat/conversations").get_json()["conversations"] == []
    headers = authorize(private_chat)
    listed = private_chat.get("/api/lab/hermes-chat/conversations").get_json()["conversations"]
    assert [c["id"] for c in listed] == ["a" * 32]


def test_visitors_share_a_daily_cap_and_owner_is_not_counted(private_chat, monkeypatch):
    monkeypatch.setattr(web_chat, "VISITOR_DAILY_LIMIT", 2)
    url = "/api/lab/hermes-chat/jobs"
    owner = authorize(private_chat)
    assert private_chat.post(url, json=visitor_message("f" * 32), headers=owner).status_code == 202
    with app.test_client() as visitor:
        headers = visit(visitor)
        for _ in range(2):
            assert visitor.post(url, json=visitor_message("a1" * 16), headers=headers).status_code == 202
        blocked = visitor.post(url, json=visitor_message("a1" * 16), headers=headers)
        assert blocked.status_code == 429 and "hoje" in blocked.get_json()["error"]
    assert private_chat.post(url, json=visitor_message("f" * 32), headers=owner).status_code == 202


def test_visitor_is_limited_per_ip_and_owner_is_not(private_chat, monkeypatch):
    monkeypatch.setattr(web_chat, "VISITOR_LIMIT", 2)
    url = "/api/lab/hermes-chat/jobs"
    with app.test_client() as visitor:
        headers = visit(visitor)
        for _ in range(2):
            assert visitor.post(url, json=visitor_message("c" * 32), headers=headers).status_code == 202
        blocked = visitor.post(url, json=visitor_message("c" * 32), headers=headers)
        assert blocked.status_code == 429 and "Limite" in blocked.get_json()["error"]
    with app.test_client() as same_ip_new_cookie:
        headers = visit(same_ip_new_cookie)
        assert same_ip_new_cookie.post(url, json=visitor_message("d" * 32), headers=headers).status_code == 429
    owner = authorize(private_chat)
    for _ in range(3):
        assert private_chat.post(url, json=visitor_message("e" * 32), headers=owner).status_code == 202


def test_client_key_trusts_cloudflare_header_only_from_loopback(private_chat):
    with app.test_request_context(headers={"CF-Connecting-IP": "203.0.113.7"}, environ_base={"REMOTE_ADDR": "127.0.0.1"}):
        tunneled = auth.client_key()
    with app.test_request_context(environ_base={"REMOTE_ADDR": "203.0.113.7"}):
        direct = auth.client_key()
    with app.test_request_context(headers={"CF-Connecting-IP": "198.51.100.1"}, environ_base={"REMOTE_ADDR": "203.0.113.7"}):
        spoofed = auth.client_key()
    assert tunneled == direct == spoofed


def test_answer_keeps_continuation_hint_out_of_the_reply(private_chat, monkeypatch):
    calls = []
    def run(payload, on_event):
        calls.append(payload)
        return 'Léo cria agentes.\n<sugestao>Quais agentes ele criou?</sugestao>'
    monkeypatch.setattr(web_chat.RUNNER, 'run', run)
    headers = authorize(private_chat)
    created = private_chat.post('/api/lab/hermes-chat/jobs', json={'robot_id': 'guide:hermes', 'question': 'O que o Léo faz?'}, headers=headers).get_json()['id']
    row = web_chat._claim()
    web_chat._finish(row, answer=web_chat._answer(row))
    assert '<sugestao>' in calls[0]['prompt']
    job = private_chat.get('/api/lab/hermes-chat/jobs/' + created).get_json()
    assert job['answer'] == 'Léo cria agentes.'
    assert job['hint'] == 'Quais agentes ele criou?'


def test_english_visitor_gets_english_prompt_and_mimic_reply(private_chat, monkeypatch):
    calls = []
    def run(payload, on_event):
        calls.append(payload)
        return "Léo builds agents.\n<sugestao>Which agents did he build?</sugestao>"
    monkeypatch.setattr(web_chat.RUNNER, 'run', run)
    headers = authorize(private_chat)
    created = private_chat.post('/api/lab/hermes-chat/jobs', json={'robot_id': 'guide:hermes', 'question': 'Who is Léo?', 'lang': 'en'}, headers=headers).get_json()['id']
    row = web_chat._claim()
    web_chat._finish(row, answer=web_chat._answer(row))
    assert 'always reply in English' in calls[0]['prompt'] and 'keep the conversation going' in calls[0]['prompt']
    job = private_chat.get('/api/lab/hermes-chat/jobs/' + created).get_json()
    assert job['answer'] == 'Léo builds agents.' and job['hint'] == 'Which agents did he build?'
    private_chat.post('/api/lab/hermes-chat/jobs', json={'robot_id': 'guide:hermes', 'question': 'imitate a rabbit', 'lang': 'en'}, headers=headers)
    row = web_chat._claim()
    assert web_chat._answer(row) == "I'll act out a rabbit with my visor and my arms."


def test_home_job_prompt_carries_design_pattern_sources(private_chat, monkeypatch):
    from hermes_dashboard import chat_context
    hit = {'title': 'Strategy nos motores', 'repo': 'satoLG/x', 'type': 'pull_request',
           'preview': 'Aplica Strategy', 'url': 'https://github.com/satoLG/x/pull/1', 'updated': '2026-11-01'}
    monkeypatch.setattr(chat_context.rag, 'catalog', lambda **_: {'total': 0, 'docs': []})
    monkeypatch.setattr(chat_context.rag, 'search', lambda q, limit=8: [hit])
    payloads = []
    monkeypatch.setattr(web_chat.RUNNER, 'run', lambda payload, _: payloads.append(payload) or 'ok')
    headers = authorize(private_chat)
    private_chat.post('/api/lab/hermes-chat/jobs', headers=headers, json={
        'robot_id': 'guide:hermes', 'question': 'Quais design patterns o Léo usa?', 'conversation_id': 'e' * 32})
    row = web_chat._claim()
    web_chat._answer(row)
    prompt = payloads[-1]['prompt']
    assert hit['url'] in prompt
    assert 'cite como fonte ao menos um link público do GitHub' in prompt


def test_history_travels_inside_the_prompt(private_chat, monkeypatch):
    # O gateway do Hermes descarta conversation_history: o modelo só vê o prompt.
    payloads = []
    monkeypatch.setattr(web_chat.RUNNER, 'run', lambda payload, _: payloads.append(payload) or 'ok')
    headers = authorize(private_chat)
    for question, answer in (('Quais os projetos?', 'Tem o biscoidino e a ilha 3D.'), ('Me conta mais desse primeiro', None)):
        private_chat.post('/api/lab/hermes-chat/jobs', headers=headers, json={
            'robot_id': 'guide:hermes', 'question': question, 'conversation_id': 'e' * 32})
        row = web_chat._claim()
        web_chat._answer(row)
        web_chat._finish(row, answer=answer or 'ok')
    assert 'Histórico desta conversa' not in payloads[0]['prompt']
    prompt = payloads[1]['prompt']
    history = prompt.split('JSON:\n', 1)[1].split('\nContexto JSON:')[0]
    assert 'Tem o biscoidino e a ilha 3D.' in history and 'Quais os projetos?' in history
    assert prompt.index('Histórico desta conversa') < prompt.index('Contexto JSON:') < prompt.index('Pergunta JSON:')
