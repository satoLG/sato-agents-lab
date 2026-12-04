"""Mapa vivo dos fluxos do Sato Agents (página pública /fluxos, ADR 0018).

Duas metades:
- FLOWS: a explicação de cada processo, passo a passo, com as tecnologias e os
  arquivos que o implementam. É código de propósito: tests/test_flow_map.py
  falha se um arquivo ou símbolo citado sumir, então mudar o mecanismo sem
  atualizar este mapa quebra o CI.
- collect(): os eventos reais dos últimos minutos, lidos só para leitura dos
  bancos que já existem (fila do chat, state.db do Hermes, kanbagent, cron,
  RAG, evals, reflog do git). Só sai tipo de passo, horário e um rótulo curto:
  nunca texto de pergunta, título de card, IP, máquina, caminho ou e-mail.
"""
import ast
import json
import sqlite3
import subprocess
import time
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

from . import config, cron, kanbagent, kanbagent_team, persona_evals, web_chat
from .streaming import Feed

ROOT = Path(__file__).resolve().parent.parent
REPO_URL = 'https://github.com/satoLG/sato-agents-lab'
WINDOW = 24 * 3600          # eventos mais velhos que isso não entram no feed
PER_SOURCE = 60              # teto de linhas lidas por fonte a cada coleta

# Cada passo: id, nome, tech (tecnologias, nunca infraestrutura), explica, codigo.
# codigo = "caminho" ou "caminho::Símbolo" (Classe.metodo vale).
FLOWS = (
    {
        'id': 'chat-web', 'titulo': 'Pergunta no chat do site',
        'resumo': 'Um visitante escreve na home. A pergunta entra numa fila, o servidor escolhe o '
                  'contexto, o Hermes conversa com um modelo e a resposta volta para a tela.',
        'passos': (
            {'id': 'envio', 'nome': 'Visitante envia', 'tech': 'Navegador · ES modules · Three.js',
             'explica': 'A home manda a pergunta por POST e abre um stream SSE para acompanhar o pedido.',
             'codigo': ('static/js/home.js', 'app.py::api_hermes_chat_submit')},
            {'id': 'fila', 'nome': 'Fila durável', 'tech': 'Flask · SQLite',
             'explica': 'O pedido vira uma linha na fila com tentativas limitadas. Se o processo cair, '
                        'nada se perde: o worker pega de novo depois.',
             'codigo': ('hermes_dashboard/web_chat.py::submit', 'hermes_dashboard/web_chat.py::_claim')},
            {'id': 'contexto', 'nome': 'Contexto no servidor', 'tech': 'Python · RAG (LanceDB + fastembed)',
             'explica': 'O servidor escolhe o que o modelo pode ver: perfil, projetos e trechos do RAG, '
                        'já redigidos. O modelo não tem ferramentas para buscar sozinho.',
             'codigo': ('hermes_dashboard/chat_context.py::collect', 'hermes_dashboard/sato_agent.py::context',
                        'hermes_dashboard/web_chat.py::build_prompt')},
            {'id': 'hermes', 'nome': 'Hermes sem ferramentas', 'tech': 'Hermes Agent · processo filho JSONL',
             'explica': 'Um processo do Hermes fica aquecido e recebe o pedido. As ferramentas ficam '
                        'desligadas e isso é verificado a cada resposta.',
             'codigo': ('hermes_dashboard/warm_runner.py::WarmRunner', 'tools/web_chat_runner.py::_answer')},
            {'id': 'modelo', 'nome': 'Cadeia de modelos', 'tech': 'OpenRouter',
             'explica': 'Tenta os modelos em ordem. Se um ficar em silêncio além do limite, passa ao '
                        'próximo; o pago só entra quando os grátis falham.',
             'codigo': ('tools/web_chat_runner.py::DEFAULT_MODELS', 'hermes_dashboard/web_chat.py::ask_model')},
            {'id': 'resposta', 'nome': 'Resposta na tela', 'tech': 'SSE',
             'explica': 'A resposta passa por um filtro de segurança e chega pelo stream que o navegador abriu.',
             'codigo': ('hermes_dashboard/sato_agent.py::public_answer', 'hermes_dashboard/web_chat.py::stream')},
        ),
    },
    {
        'id': 'hermes', 'titulo': 'Hermes atende um pedido',
        'resumo': 'Mensagens chegam ao Hermes por vários canais: Telegram, tarefas agendadas, '
                  'terminal ou o próprio chat do site. Cada passo fica registrado no banco dele.',
        # O laço do agente: o modelo pede ferramenta, o resultado volta, até responder.
        'arestas': (('entrada', 'modelo', ''), ('modelo', 'ferramentas', 'pede ferramenta'),
                    ('ferramentas', 'modelo', 'resultado volta'), ('modelo', 'resposta', 'responde')),
        # Posição (coluna, linha) no diagrama: as ferramentas ficam embaixo do modelo, em laço.
        'grade': {'entrada': (0, 0), 'modelo': (1, 0), 'resposta': (2, 0), 'ferramentas': (1, 1)},
        'passos': (
            {'id': 'entrada', 'nome': 'Mensagem chega', 'tech': 'Hermes gateway · Telegram',
             'explica': 'O gateway recebe a mensagem do canal e abre (ou retoma) uma sessão.',
             'codigo': ('hermes_dashboard/state.py::events',)},
            {'id': 'modelo', 'nome': 'Modelo decide', 'tech': 'OpenRouter',
             'explica': 'O modelo responde direto ou pede uma ferramenta. Cada pedido de ferramenta '
                        'aparece aqui como uma chamada do modelo.',
             'codigo': ('hermes_dashboard/state.py::_kind',)},
            {'id': 'ferramentas', 'nome': 'Ferramentas rodam', 'tech': 'Hermes tools · MCP',
             'explica': 'Fora do chat público, o Hermes pode usar ferramentas (terminal, busca, MCP). '
                        'O resultado volta para o modelo, que decide o próximo passo.',
             'codigo': ('hermes_dashboard/tools.py', 'hermes_dashboard/mcp.py')},
            {'id': 'resposta', 'nome': 'Resposta final', 'tech': 'Hermes · SQLite (state.db)',
             'explica': 'A resposta volta ao canal de origem. O dashboard só lê esse histórico, nunca escreve.',
             'codigo': ('hermes_dashboard/state.py::connect',)},
        ),
    },
    {
        'id': 'rag', 'titulo': 'Base de conhecimento se atualiza',
        'resumo': 'Uma tarefa agendada lê o GitHub, transforma commits e READMEs em vetores e '
                  'atualiza o índice que o chat consulta.',
        'passos': (
            {'id': 'agenda', 'nome': 'Tarefa agendada', 'tech': 'Hermes cron',
             'explica': 'O agendador do Hermes dispara a sincronização no horário configurado.',
             'codigo': ('tools/update_rag.sh', 'hermes_dashboard/cron.py::_executions')},
            {'id': 'github', 'nome': 'Leitura do GitHub', 'tech': 'GitHub API',
             'explica': 'Busca só o que mudou desde a última vez: commits, issues e READMEs de todos '
                        'os repositórios e branches.',
             'codigo': ('tools/sync_github_rag.py::repository_documents', 'tools/sync_github_rag.py::sync')},
            {'id': 'indice', 'nome': 'Vetores no índice', 'tech': 'fastembed · LanceDB',
             'explica': 'Cada documento vira um vetor de embedding e entra no LanceDB. Um checkpoint '
                        'guarda até onde a sincronização chegou.',
             'codigo': ('tools/sync_github_rag.py::MODEL', 'hermes_dashboard/rag.py::sync_status')},
            {'id': 'consulta', 'nome': 'Chat consulta', 'tech': 'Busca vetorial',
             'explica': 'Quando alguém pergunta sobre projetos, o servidor busca os trechos mais '
                        'parecidos e entrega ao modelo como contexto.',
             'codigo': ('hermes_dashboard/rag.py::search', 'hermes_dashboard/chat_context.py::_project_overview')},
        ),
    },
    {
        'id': 'ideia', 'titulo': 'Da ideia à entrega',
        'resumo': 'O kanbagent leva uma ideia até código entregue. Agentes escrevem a proposta, '
                  'executam e revisam; o Léo aprova nos pontos de decisão.',
        'voltas': (('revisao', 'proposta', 'pede ajuste'), ('revisao_codigo', 'execucao', 'corrigir')),
        'passos': (
            {'id': 'ideia', 'nome': 'Ideia', 'tech': 'kanbagent · Hermes',
             'explica': 'O Léo conta a ideia ao Mapeador no chat do time; quando ela fica clara, o '
                        'Mapeador cria o card no projeto certo com as palavras do Léo, que nunca são apagadas.',
             'codigo': ('hermes_dashboard/kanbagent_chat.py::create_card_from_reply',
                        'hermes_dashboard/kanbagent.py::create_card')},
            {'id': 'proposta', 'nome': 'Proposta', 'tech': 'Hermes',
             'explica': 'O agente de requisitos (Hermes) transforma a ideia numa proposta com critérios '
                        'de aceite. A proposta aprovada vira a especificação.',
             'codigo': ('hermes_dashboard/kanbagent_hermes.py::handle', 'hermes_dashboard/kanbagent_spec.py')},
            {'id': 'revisao', 'nome': 'Revisão do Léo', 'tech': 'kanbagent',
             'explica': 'Ponto de decisão humano: aprova, pede ajuste ou devolve para a ideia.',
             'codigo': ('hermes_dashboard/kanbagent.py::can_transition',)},
            {'id': 'aprovado', 'nome': 'Aprovado', 'tech': 'kanbagent',
             'explica': 'A proposta congela como spec e o card entra na fila de execução.',
             'codigo': ('hermes_dashboard/kanbagent.py::advance_to',)},
            {'id': 'execucao', 'nome': 'Execução', 'tech': 'Claude Code · GitHub',
             'explica': 'O planejador quebra a spec em tarefas pequenas e o programador executa cada '
                        'uma num branch, escolhendo o modelo mais barato que entrega com qualidade.',
             'codigo': ('hermes_dashboard/kanbagent_exec.py::plan_gaps', 'hermes_dashboard/kanbagent_team.py::AGENTS')},
            {'id': 'revisao_codigo', 'nome': 'Revisão de código', 'tech': 'Claude Code · GitHub PR',
             'explica': 'O revisor lê o diff do PR contra a spec e as regras do repositório e dá o veredito.',
             'codigo': ('hermes_dashboard/kanbagent_review.py::execute', 'hermes_dashboard/kanbagent_review.py::verdict')},
            {'id': 'entregue', 'nome': 'Entregue', 'tech': 'GitHub',
             'explica': 'PR mergeado. O sync com o GitHub acompanha issues e PRs ligados ao card.',
             'codigo': ('hermes_dashboard/kanbagent_sync.py::sync',)},
        ),
    },
    {
        'id': 'deploy', 'titulo': 'Uma mudança chega ao site',
        'resumo': 'Código mergeado na main entra no ar sozinho, com validação antes e volta '
                  'automática se algo quebrar. Depois, uma prova automática confere a persona.',
        'passos': (
            {'id': 'merge', 'nome': 'Merge na main', 'tech': 'GitHub · GitHub Actions',
             'explica': 'Todo PR passa pelos testes de CI (pytest, Playwright, linter de HTML) antes do merge.',
             'codigo': ('tests/test_architecture.py', 'tools/check_html.py')},
            {'id': 'verifica', 'nome': 'Verificação periódica', 'tech': 'Hermes cron · git',
             'explica': 'Uma tarefa agendada busca a main. Sem commit novo, não faz nada.',
             'codigo': ('tools/update_dashboard.sh',)},
            {'id': 'no-ar', 'nome': 'Validação e troca', 'tech': 'git fast-forward · systemd',
             'explica': 'Valida uma cópia (compila, linter, home responde), troca e reinicia. Se a home '
                        'não voltar saudável, desfaz sozinho.',
             'codigo': ('tools/update_dashboard.sh', 'docs/adr/0007-deploy-por-pull-com-rollback.md')},
            {'id': 'eval', 'nome': 'Prova da persona', 'tech': 'LLM como juiz',
             'explica': 'Se a mudança mexe no chat, roda o eval da persona com um juiz de outra família '
                        'de modelo, calibrado antes de julgar.',
             'codigo': ('tools/eval_persona.py::pick_judge', 'hermes_dashboard/persona_evals.py::runs')},
        ),
    },
    {
        'id': 'hermes-versao', 'titulo': 'O Hermes muda',
        'resumo': 'Quando o Hermes é atualizado ou a configuração dele muda, o chat do site percebe '
                  'sozinho e recarrega o processo no próximo pedido.',
        'passos': (
            {'id': 'atualiza', 'nome': 'Hermes atualizado', 'tech': 'Hermes Agent · git',
             'explica': 'Uma nova versão do Hermes ou uma mudança na configuração dele.',
             'codigo': ('hermes_dashboard/warm_runner.py::WarmRunner._version',)},
            {'id': 'recarrega', 'nome': 'Processo recarrega', 'tech': 'Python subprocess',
             'explica': 'O processo aquecido compara a versão dos arquivos a cada pedido; se mudou, '
                        'fecha e abre um novo antes de responder.',
             'codigo': ('hermes_dashboard/warm_runner.py::WarmRunner.run',)},
            {'id': 'usa', 'nome': 'Próximo pedido usa a versão nova', 'tech': 'Hermes Agent',
             'explica': 'O pedido seguinte já roda na versão nova, sem reiniciar o site.',
             'codigo': ('tools/web_chat_runner.py::_bootstrap',)},
        ),
    },
)

STEP = {(f['id'], s['id']) for f in FLOWS for s in f['passos']}


def edges(flow):
    """Arestas do grafo: (de, para, rótulo, volta?). Sem 'arestas', os passos seguem em linha."""
    ids = [s['id'] for s in flow['passos']]
    main = flow.get('arestas') or tuple((a, b, '') for a, b in zip(ids, ids[1:]))
    return [[a, b, label, False] for a, b, label in main] + [[a, b, label, True] for a, b, label in flow.get('voltas', ())]


def names():
    """O que o grafo no navegador precisa: títulos, passos (nome e tecnologia) e arestas."""
    return {f['id']: {'titulo': f['titulo'],
                      'passos': {s['id']: s['nome'] for s in f['passos']},
                      'tech': {s['id']: s['tech'] for s in f['passos']},
                      'ordem': [s['id'] for s in f['passos']],   # o tojson do Flask ordena as chaves
                      'arestas': edges(f), 'grade': f.get('grade')} for f in FLOWS}

# Fila do chat: tipo de progresso -> passos acesos.
CHAT_KIND = {
    'queued': (('chat-web', 'fila'),),
    'context': (('chat-web', 'contexto'), ('rag', 'consulta')),
    'running': (('chat-web', 'hermes'),), 'isolation': (('chat-web', 'hermes'),),
    'model': (('chat-web', 'modelo'),), 'thinking': (('chat-web', 'modelo'),),
    'reply': (('chat-web', 'modelo'),),
    'done': (('chat-web', 'resposta'),), 'failed': (('chat-web', 'resposta'),),
    'retry': (('chat-web', 'fila'),),
}
CHANNEL = {'telegram': 'Telegram', 'cron': 'tarefa agendada', 'cli': 'terminal',
           'subagent': 'subagente', 'tool': 'chat do site', 'web_chat': 'chat do site'}
# Tarefas do cron do Hermes, pelo nome: (início, fim).
CRON_JOBS = (('rag', (('rag', 'agenda'), ('rag', 'indice'))),
             ('update-data', (('deploy', 'verifica'), None)))


def _iso(epoch):
    return datetime.fromtimestamp(float(epoch), timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def _epoch(value):
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    try:
        when = datetime.fromisoformat(str(value).replace('Z', '+00:00'))
    except ValueError:
        return None
    return (when if when.tzinfo else when.replace(tzinfo=timezone.utc)).timestamp()


def _event(key, flow, step, at, rotulo, ok=None):
    return {'id': key, 'fluxo': flow, 'passo': step, 'at': _iso(at), 't': at, 'rotulo': rotulo[:80], 'ok': ok}


def _ro(path):
    path = Path(path)
    if not path.is_file():
        return None
    conn = sqlite3.connect(f'file:{path}?mode=ro', uri=True, timeout=2)
    conn.row_factory = sqlite3.Row
    return conn


def _rows(path, sql, params=()):
    conn = _ro(path)
    if conn is None:
        return []
    try:
        return conn.execute(sql, params).fetchall()
    except sqlite3.Error:
        return []
    finally:
        conn.close()


def _chat(since):
    out = []
    for row in _rows(web_chat.DB_PATH, 'SELECT id, job_id, kind, created_at FROM progress '
                     'WHERE created_at >= ? ORDER BY id DESC LIMIT ?', (since, PER_SOURCE)):
        for flow, step in CHAT_KIND.get(row['kind'], ()):
            out.append(_event(f"chat:{row['id']}:{flow}", flow, step, row['created_at'],
                              f"pedido {row['job_id'][:6]}", ok=False if row['kind'] == 'failed' else None))
    return out


def _hermes(since):
    out = []
    rows = _rows(config.STATE_DB_PATH, """SELECT m.id, m.role, m.tool_calls, m.tool_name, m.timestamp,
                 s.source, s.model FROM messages m LEFT JOIN sessions s ON s.id = m.session_id
                 WHERE m.timestamp >= ? AND m.role IN ('user','assistant','tool')
                 ORDER BY m.timestamp DESC, m.id DESC LIMIT ?""", (since, PER_SOURCE))
    for row in rows:
        canal = CHANNEL.get(row['source'] or '', 'outro canal')
        if row['role'] == 'user':
            step, rotulo = 'entrada', f'via {canal}'
        elif row['role'] == 'tool':
            step, rotulo = 'ferramentas', f"{row['tool_name'] or 'ferramenta'} · {canal}"
        elif row['tool_calls'] not in (None, '', '[]'):
            step, rotulo = 'modelo', f"{(row['model'] or 'modelo').split('/')[-1]} · {canal}"
        else:
            step, rotulo = 'resposta', f'para {canal}'
        out.append(_event(f"hermes:{row['id']}", 'hermes', step, row['timestamp'], rotulo))
    return out


def _kanbagent(since):
    out = []
    stamp = _iso(since)
    for row in _rows(kanbagent.DB_PATH, "SELECT id, card_id, to_stage, author, occurred_at FROM events "
                     "WHERE kind='stage_change' AND occurred_at >= ? ORDER BY id DESC LIMIT ?", (stamp, PER_SOURCE)):
        at = _epoch(row['occurred_at'])
        if at and ('ideia', row['to_stage']) in STEP:
            out.append(_event(f"kb:{row['id']}", 'ideia', row['to_stage'], at,
                              f"card #{row['card_id']} · {row['author']}"))
    for row in _rows(kanbagent.DB_PATH, 'SELECT id, card_id, kind, status, started_at, finished_at, error '
                     'FROM agent_jobs WHERE COALESCE(finished_at, started_at, requested_at) >= ? '
                     'ORDER BY id DESC LIMIT ?', (stamp, PER_SOURCE)):
        if ('ideia', row['kind']) not in STEP:
            continue
        start, end = _epoch(row['started_at']), _epoch(row['finished_at'])
        if start:
            out.append(_event(f"kbjob:{row['id']}:s", 'ideia', row['kind'], start, f"card #{row['card_id']} · agente começou"))
        if end:
            out.append(_event(f"kbjob:{row['id']}:e", 'ideia', row['kind'], end,
                              f"card #{row['card_id']} · agente terminou", ok=not row['error']))
    return out


def _cron(since):
    jobs, _ = cron._hermes_jobs()
    names = {job['id']: str(job['name']).lower() for job in jobs}
    executions, _ = cron._executions(limit=PER_SOURCE)
    out = []
    for run in executions:
        name = names.get(run['job_id'], '')
        for needle, (on_start, on_end) in CRON_JOBS:
            if needle not in name:
                continue
            start, end = _epoch(run.get('start_time')), _epoch(run.get('end_time'))
            if start and start >= since:
                out.append(_event(f"cron:{run['job_id']}:{start}:s", *on_start, start, 'tarefa começou'))
            if on_end and end and end >= since:
                out.append(_event(f"cron:{run['job_id']}:{start}:e", *on_end, end, 'tarefa terminou', ok=run.get('ok')))
    return out


def _rag(since):
    try:
        state = json.loads((config.HERMES_HOME / 'rag_commit_state' / 'sync.json').read_text())
    except (OSError, ValueError):
        return []
    at = _epoch(state.get('completed_at'))
    if not at or at < since:
        return []
    return [_event(f'rag:{at}', 'rag', 'indice', at, f"{len(state.get('coverage', {}))} repositórios cobertos", ok=True)]


def _reflog(path, since):
    """Momentos em que o HEAD de um checkout mudou. Só tempo e commit novo:
    a linha do reflog também tem nome, e-mail e máquina, que não saem daqui."""
    try:
        lines = Path(path).read_text(encoding='utf-8', errors='replace').splitlines()[-20:]
    except OSError:
        return []
    out = []
    for line in lines:
        head, _, message = line.partition('\t')
        parts = head.split()
        try:
            at, old, new = float(parts[-2]), parts[0], parts[1]
        except (IndexError, ValueError):
            continue
        # Trocar de branch num checkout de desenvolvimento não é versão nova.
        if old == new or message.startswith('checkout:'):
            continue
        if at >= since:
            out.append((at, new[:8]))
    return out


def _versions(since):
    out = [_event(f'deploy:{sha}:{at}', 'deploy', 'no-ar', at, f'versão {sha} no ar', ok=True)
           for at, sha in _reflog(ROOT / '.git' / 'logs' / 'HEAD', since)]
    hermes = web_chat.HERMES_ROOT
    out += [_event(f'hermes:{sha}:{at}', 'hermes-versao', 'atualiza', at, f'Hermes {sha}')
            for at, sha in _reflog(hermes / '.git' / 'logs' / 'HEAD', since)]
    try:
        changed = (hermes.parent / 'config.yaml').stat().st_mtime
        if changed >= since:
            out.append(_event(f'hermes-config:{changed}', 'hermes-versao', 'atualiza', changed, 'configuração alterada'))
    except OSError:
        pass
    return out


def _evals(since):
    out = []
    for run in persona_evals.runs(limit=5):
        at = _epoch(run.get('started_at'))
        if at and at >= since:
            out.append(_event(f"eval:{run['id']}", 'deploy', 'eval', at, f"rodada {run['id']} · {run.get('trigger') or ''}"))
    return out


SOURCES = (_chat, _hermes, _kanbagent, _cron, _rag, _versions, _evals)


def events(now=None):
    since = (now or time.time()) - WINDOW
    found, errors = [], 0
    for source in SOURCES:
        try:
            found.extend(source(since))
        except Exception:
            errors += 1
    found.sort(key=lambda e: e['t'], reverse=True)
    return found[:200], errors


def collect():
    found, errors = events()
    return {'eventos': found, 'fontes_com_erro': errors, 'agora': _iso(time.time())}


# Um stream por processo, só coleta enquanto alguém olha (streaming.Feed).
feed = Feed(collect, interval=3)


# --- o que muda junto com o código -------------------------------------------

def _symbol_line(path, symbol):
    """Linha onde o símbolo (função, classe, Classe.metodo ou constante) é definido."""
    text = (ROOT / path).read_text(encoding='utf-8')
    if not path.endswith('.py'):
        for number, line in enumerate(text.splitlines(), 1):
            if symbol in line:
                return number
        return None
    scope = ast.parse(text).body
    found = None
    for part in symbol.split('.'):
        found = None
        for node in scope:
            names = [node.name] if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) else [
                t.id for t in getattr(node, 'targets', [getattr(node, 'target', None)]) if isinstance(t, ast.Name)]
            if part in names:
                found = node
                break
        if found is None:
            return None
        scope = getattr(found, 'body', [])
    return found.lineno


@lru_cache(maxsize=None)
def code_ref(ref):
    path, _, symbol = ref.partition('::')
    line = _symbol_line(path, symbol) if symbol and (ROOT / path).is_file() else None
    url = f'{REPO_URL}/blob/main/{path}' + (f'#L{line}' if line else '')
    return {'ref': ref, 'arquivo': path, 'simbolo': symbol, 'url': url, 'existe': (ROOT / path).is_file() and (not symbol or line is not None)}


@lru_cache(maxsize=None)
def last_change(paths):
    """Último commit que mexeu nesses arquivos: data, hash e assunto (o repositório é público)."""
    try:
        out = subprocess.run(['git', '-C', str(ROOT), 'log', '-1', '--format=%ct%x09%h%x09%s', '--', *paths],
                             capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=5).stdout.strip()
        stamp, sha, subject = out.split('\t', 2)
        return {'at': _iso(int(stamp)), 'sha': sha, 'assunto': subject[:120], 'url': f'{REPO_URL}/commit/{sha}'}
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def _default_models():
    tree = ast.parse((ROOT / 'tools/web_chat_runner.py').read_text(encoding='utf-8'))
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(getattr(t, 'id', '') == 'DEFAULT_MODELS' for t in node.targets):
            return list(ast.literal_eval(node.value))
    return []


def _schedule(needle):
    jobs, _ = cron._hermes_jobs()
    for job in jobs:
        if needle in str(job['name']).lower() and job.get('enabled', True):
            return job['schedule']
    return None


def facts():
    """Números do mecanismo atual, lidos do código e da configuração, para o texto nunca envelhecer."""
    out = {}

    def put(flow, label, producer):
        try:
            value = producer()
        except Exception:
            value = None
        if value not in (None, '', []):
            out.setdefault(flow, []).append({'rotulo': label, 'valor': value})

    put('chat-web', 'Modelos, em ordem', lambda: ' → '.join(m.split('/')[-1] for m in (web_chat.RUNNER.models or _default_models())))
    put('chat-web', 'Silêncio máximo por modelo', lambda: f'{web_chat.MODEL_IDLE_TIMEOUT} s')
    put('chat-web', 'Tentativas na fila', lambda: web_chat.MAX_ATTEMPTS)
    put('chat-web', 'Limite por visitante', lambda: f'{web_chat.VISITOR_LIMIT} mensagens/h')
    put('rag', 'Agenda', lambda: _schedule('rag'))
    put('rag', 'Modelo de embedding', lambda: next(ast.literal_eval(n.value) for n in ast.parse(
        (ROOT / 'tools/sync_github_rag.py').read_text(encoding='utf-8')).body
        if isinstance(n, ast.Assign) and any(getattr(t, 'id', '') == 'MODEL' for t in n.targets)).split('/')[-1])
    put('ideia', 'Etapas', lambda: ' → '.join(kanbagent.MAIN_PATH))
    put('ideia', 'Agentes', lambda: ', '.join(f"{slug} ({kanbagent_team.MOTOR_LABEL.get(kanbagent_team.AGENTS[slug]['motor'], '')})"
                                              for slug in kanbagent_team.ORDER))
    put('deploy', 'Verificação', lambda: _schedule('update-data'))
    return out


def page():
    flows = []
    summary = facts()
    for flow in FLOWS:
        steps = [dict(step, codigo=[code_ref(ref) for ref in step['codigo']]) for step in flow['passos']]
        paths = tuple(sorted({ref.partition('::')[0] for step in flow['passos'] for ref in step['codigo']}))
        flows.append(dict(flow, passos=steps, fatos=summary.get(flow['id'], []), mudanca=last_change(paths)))
    return flows
