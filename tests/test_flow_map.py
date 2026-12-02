"""Mapa vivo dos fluxos (/fluxos, ADR 0018)."""
import re
import sqlite3
import time

from hermes_dashboard import flow_map, kanbagent, persona_evals, web_chat

SECRET = "pergunta secreta do visitante"


def test_every_code_reference_still_exists():
    """O mapa é documentação viva: se um arquivo ou símbolo citado mudar de nome ou
    sumir, este teste quebra e o PR que mudou o mecanismo atualiza o flow_map.py."""
    missing = [ref for flow in flow_map.FLOWS for step in flow['passos'] for ref in step['codigo']
               if not flow_map.code_ref(ref)['existe']]
    assert not missing, "Atualize hermes_dashboard/flow_map.py: " + ", ".join(missing)


def test_event_mappings_point_to_real_steps():
    targets = [t for pairs in flow_map.CHAT_KIND.values() for t in pairs]
    targets += [t for _, pair in flow_map.CRON_JOBS for t in pair if t]
    assert all(t in flow_map.STEP for t in targets)
    # Toda etapa do caminho principal do kanbagent tem um passo no mapa.
    assert all(('ideia', stage) in flow_map.STEP for stage in kanbagent.MAIN_PATH)


def test_ids_are_unique():
    flows = [f['id'] for f in flow_map.FLOWS]
    assert len(flows) == len(set(flows))
    for flow in flow_map.FLOWS:
        steps = [s['id'] for s in flow['passos']]
        assert len(steps) == len(set(steps)), flow['id']


def _state_db(vm, now):
    conn = sqlite3.connect(vm.hermes / 'state.db')
    conn.executescript("""
        CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT, model TEXT, started_at REAL);
        CREATE TABLE messages (id INTEGER PRIMARY KEY, session_id TEXT, role TEXT, content TEXT,
                               tool_calls TEXT, tool_name TEXT, timestamp REAL);""")
    conn.execute("INSERT INTO sessions VALUES ('s1','telegram','openrouter/some-model',?)", (now,))
    rows = [(1, 'user', SECRET, None, None), (2, 'assistant', '', '[{"function":{"name":"terminal"}}]', None),
            (3, 'tool', 'saida com /home/x e 10.0.0.1', None, 'terminal'), (4, 'assistant', 'resposta', None, None)]
    for i, (mid, role, content, calls, tool) in enumerate(rows):
        conn.execute("INSERT INTO messages VALUES (?,?,?,?,?,?,?)", (mid, 's1', role, content, calls, tool, now - 10 + i))
    conn.commit()
    conn.close()


def _chat_db(vm, monkeypatch, now):
    path = vm.root / 'web-chat.sqlite3'
    monkeypatch.setattr(web_chat, 'DB_PATH', path)
    conn = sqlite3.connect(path)
    conn.execute("CREATE TABLE progress (id INTEGER PRIMARY KEY, job_id TEXT, kind TEXT, text TEXT, created_at REAL)")
    for i, kind in enumerate(('queued', 'context', 'model', 'done')):
        conn.execute("INSERT INTO progress (job_id, kind, text, created_at) VALUES (?,?,?,?)",
                     ('a' * 32, kind, SECRET, now - 5 + i))
    conn.execute("INSERT INTO progress (job_id, kind, text, created_at) VALUES (?,?,?,?)",
                 ('b' * 32, 'queued', SECRET, now - 2 * flow_map.WINDOW))
    conn.commit()
    conn.close()


def test_collect_maps_real_events_without_private_content(vm, monkeypatch):
    now = time.time()
    _state_db(vm, now)
    _chat_db(vm, monkeypatch, now)
    monkeypatch.setattr(persona_evals, 'DB_PATH', vm.root / 'evals.sqlite3')
    card = kanbagent.create_card("titulo privado do card", "ideia privada", "sato")
    live = flow_map.collect()
    steps = {(e['fluxo'], e['passo']) for e in live['eventos']}
    assert {('chat-web', 'fila'), ('chat-web', 'contexto'), ('rag', 'consulta'), ('chat-web', 'modelo'),
            ('chat-web', 'resposta'), ('hermes', 'entrada'), ('hermes', 'modelo'), ('hermes', 'ferramentas'),
            ('hermes', 'resposta'), ('ideia', 'ideia')} <= steps
    assert live['fontes_com_erro'] == 0
    text = repr(live)
    for private in (SECRET, 'titulo privado', 'ideia privada', '/home/', '10.0.0.1', 'b' * 6):
        assert private not in text
    assert any(e['rotulo'] == 'via Telegram' for e in live['eventos'])
    assert any(e['rotulo'] == f"card #{card} · sato" for e in live['eventos'])
    assert [e['t'] for e in live['eventos']] == sorted((e['t'] for e in live['eventos']), reverse=True)


def test_reflog_keeps_only_time_and_commit(tmp_path):
    now = time.time()
    log = tmp_path / 'HEAD'
    a, b = 'a' * 40, 'b' * 40
    log.write_text(
        f"{a} {b} leona <leona@maquina.interna> {int(now)} -0300\tmerge {b}\n"
        f"{b} {a} leona <leona@maquina.interna> {int(now)} -0300\tcheckout: moving from main to x\n"
        f"{b} {b} git stash <git@stash> {int(now)} -0300\treset: moving to HEAD\n"
        f"{a} {b} leona <leona@maquina.interna> {int(now) - 2 * flow_map.WINDOW} -0300\tmerge {b}\n")
    assert flow_map._reflog(log, now - flow_map.WINDOW) == [(int(now), 'b' * 8)]


def test_a_broken_source_does_not_break_the_feed(vm, monkeypatch):
    def boom(_since):
        raise sqlite3.DatabaseError('corrompido')
    monkeypatch.setattr(flow_map, 'SOURCES', (boom, flow_map._rag))
    live = flow_map.collect()
    assert live['eventos'] == [] and live['fontes_com_erro'] == 1


def test_page_is_public_and_exposes_no_infrastructure(vm, anonymous):
    response = anonymous.get('/fluxos')
    assert response.status_code == 200
    page = response.get_data(as_text=True)
    for flow in flow_map.FLOWS:
        assert f'id="{flow["id"]}"' in page
    assert 'Silêncio máximo por modelo' in page and f'{web_chat.MODEL_IDLE_TIMEOUT} s' in page
    assert not re.search(r'\b\d{1,3}(?:\.\d{1,3}){3}\b|/home/|\bssh\b|localhost|:8080', page, re.I)
    stream = anonymous.get('/api/fluxos/stream', buffered=False)
    assert stream.status_code == 200 and stream.mimetype == 'text/event-stream'
    stream.close()


def test_feed_waits_for_the_first_value_instead_of_spinning():
    from hermes_dashboard.streaming import Feed
    feed = Feed(lambda: {'x': 1})
    feed.started = True          # sem thread de coleta: o valor nunca chega
    feed.version = 1             # versão nova, mas ainda sem valor
    messages = feed.messages()
    assert next(messages) == ": heartbeat\n\n"
    started = time.monotonic()
    feed.condition.acquire(); feed.condition.release()
    import threading
    threading.Timer(0.3, lambda: (setattr(feed, 'value', {'x': 1}), setattr(feed, 'version', 2),
                                  feed.condition.acquire(), feed.condition.notify_all(), feed.condition.release())).start()
    assert next(messages).startswith('id: 2')
    assert time.monotonic() - started >= 0.25
    messages.close()


def test_graph_edges_and_layout_use_real_steps():
    for flow_id, flow in flow_map.names().items():
        steps = set(flow['passos'])
        assert flow['ordem'] and set(flow['ordem']) == steps, flow_id
        assert all(a in steps and b in steps for a, b, _, _ in flow['arestas']), flow_id
        assert not flow['grade'] or set(flow['grade']) == steps, flow_id
        # Todo passo além do primeiro recebe alguma aresta de ida: o pacote tem por onde chegar.
        targets = {b for _, b, _, back in flow['arestas'] if not back}
        assert set(flow['ordem'][1:]) <= targets, flow_id
