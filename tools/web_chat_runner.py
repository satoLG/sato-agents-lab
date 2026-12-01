"""Hermes with server-provided context in a persistent JSONL child."""
import argparse
import contextlib
import gc
import json
import os
import re
import sys
from functools import wraps
from threading import Lock


WEB_PROVIDER = 'openrouter'
# Fixed models keep the persona consistent; the openrouter/free router picked a
# different (often tiny) model every call. Free models have no uptime promise
# (2026-12-01: the Nemotron free SKU hung for hours), so the site tries them in
# order and only then the paid SKU. Léo's choice: Ernie first, Nemotron free,
# Nemotron paid. The site reads this list from the ready event (warm_runner).
DEFAULT_MODELS = ('baidu/ernie-5.5-flash-preview:free', 'nvidia/nemotron-3-ultra-550b-a55b:free',
                  'nvidia/nemotron-3-ultra-550b-a55b')


def _models():
    # HERMES_WEB_CHAT_MODEL pins one model (the persona eval compares models with it).
    if os.getenv('HERMES_WEB_CHAT_MODEL'):
        return (os.environ['HERMES_WEB_CHAT_MODEL'],)
    listed = tuple(m.strip() for m in os.getenv('HERMES_WEB_CHAT_MODELS', '').split(',') if m.strip())
    return listed or DEFAULT_MODELS


WEB_MODELS = _models()
WEB_MODEL = WEB_MODELS[0]
# Model of the request being answered; auxiliary calls stay on it.
CURRENT = {'model': WEB_MODEL}


def _without_tools(execute):
    @wraps(execute)
    def guarded(agent, assistant_message, *args, **kwargs):
        if assistant_message.tool_calls:
            raise RuntimeError('Tools are disabled in the dashboard chat')
        return execute(agent, assistant_message, *args, **kwargs)
    return guarded


def _restrict_auxiliary_routing(auxiliary):
    resolve = auxiliary.resolve_provider_client

    @wraps(resolve)
    def free_client(provider, model=None, *args, **kwargs):
        if provider != WEB_PROVIDER or model not in WEB_MODELS:
            return None, None
        return resolve(provider, model, *args, **kwargs)

    # The child is private to the dashboard. Pin even auxiliary calls which
    # would otherwise use the shared profile's provider discovery and reserves.
    auxiliary._resolve_task_provider_model = lambda *args, **kwargs: (
        WEB_PROVIDER, CURRENT['model'], None, None, 'chat_completions'
    )
    auxiliary.resolve_provider_client = free_client
    auxiliary._get_provider_chain = lambda: []
    # This Hermes version recognises :free SKUs but not the free router alias;
    # the paid fallback is not free.
    auxiliary._is_free_model = lambda model: model in WEB_MODELS and (':free' in model or model.endswith('/free'))


def _bootstrap(root):
    # The Hermes gateway only accepts its own session sources; 'tool' keeps
    # these sessions out of the owner's pickers (a 'web_chat' label is refused
    # with invalid_params since the 2026-11-24 Hermes update).
    os.environ['HERMES_SESSION_SOURCE'] = 'tool'
    sys.path.insert(0, root)
    import cli
    from model_tools import get_tool_definitions
    from agent import auxiliary_client
    import agent.tool_executor as executor

    _restrict_auxiliary_routing(auxiliary_client)

    if get_tool_definitions(enabled_toolsets=[], quiet_mode=True):
        raise RuntimeError('Hermes tool isolation failed at startup')
    for name in ('execute_tool_calls_concurrent', 'execute_tool_calls_sequential', 'execute_tool_calls_segmented'):
        setattr(executor, name, _without_tools(getattr(executor, name)))
    return cli


def _answer(request, cli_module, emit):
    # Fresh agents receive only explicit, conversation-scoped history. No /resume.
    model = request.get('model') or WEB_MODEL
    if model not in WEB_MODELS:
        raise RuntimeError('Unexpected Hermes dashboard model route')
    CURRENT['model'] = model
    cli = cli_module.HermesCLI(
        provider=WEB_PROVIDER, model=model, toolsets=[],
        max_turns=6, run_budget=180, ignore_rules=True,
    )
    # The CLI uses this chain both for credential resolution and agent setup.
    cli._fallback_model = []
    conversation = request.get('conversation_id', '')
    if re.fullmatch(r'[0-9a-f]{32}', conversation):
        cli.session_id = 'web-' + conversation
    if not cli._ensure_runtime_credentials() or not cli._init_agent():
        raise RuntimeError('Hermes initialization failed')
    agent = cli.agent
    # Since the 2026-11-24 Hermes update the agent is a GatewayAgent proxy: the
    # turn runs in the gateway, which enforces the empty toolsets of
    # session.create. Local attributes only exist on an in-process AIAgent;
    # tool events are still refused while streaming (warm_runner).
    if ((agent.provider, agent.model) != (WEB_PROVIDER, model)
            or getattr(agent, '_fallback_chain', None)):
        raise RuntimeError('Unexpected Hermes dashboard model route')
    if getattr(agent, 'tools', None):
        raise RuntimeError('Hermes tool isolation failed')
    agent.quiet_mode = True
    agent.suppress_status_output = True
    for name in ('tool_start_callback', 'tool_complete_callback', 'reasoning_callback', 'stream_delta_callback', 'tool_gen_callback'):
        setattr(agent, name, None)
    def model_step(step, _tools):
        if step == 1:
            emit('model', 'Analisando a pergunta e o contexto disponível.')
        else:
            emit('model', 'Cruzando os resultados para preparar a resposta.')

    agent.step_callback = model_step
    def thinking(active=True, *args, **kwargs):
        if active:
            emit('thinking', 'O modelo está preparando a resposta.')
    agent.thinking_callback = thinking
    agent.tool_progress_callback = None
    result = agent.run_conversation(user_message=request['prompt'], conversation_history=request.get('history', []))
    if not isinstance(result, dict) or result.get('failed') or not result.get('final_response'):
        raise RuntimeError('Hermes returned no answer')
    answer = result['final_response']
    if not isinstance(answer, str) or len(answer) > 10000:
        raise RuntimeError('Hermes returned no usable response')
    emit('reply', 'Resposta recebida do modelo.')
    emit('answer', answer)


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument('--serve', action='store_true')
    parser.add_argument('--root')
    args = parser.parse_args(argv)
    transport = sys.stdout
    output_lock = Lock()

    def write(event):
        with output_lock:
            transport.write(json.dumps(event, ensure_ascii=False) + '\n')
            transport.flush()
    if not args.serve:
        request = json.load(sys.stdin)
        with contextlib.redirect_stdout(sys.stderr):
            module = _bootstrap(request['root'])
            _answer(request, module, lambda kind, text: write({'kind': kind, 'text': text}))
        return
    if not args.root:
        parser.error('--root is required with --serve')
    with contextlib.redirect_stdout(sys.stderr):
        module = _bootstrap(args.root)
    write({'kind': 'ready', 'protocol': 3, 'allowed_tools': [], 'models': list(WEB_MODELS)})
    for line in sys.stdin:
        request = json.loads(line)
        request_id = request['id']
        def emit(kind, text):
            write({'request_id': request_id, 'kind': kind, 'text': text})
        try:
            with contextlib.redirect_stdout(sys.stderr):
                _answer(request, module, emit)
            emit('done', '')
        except Exception:
            emit('error', 'Hermes indisponível')
            return
        finally:
            gc.collect()


if __name__ == '__main__':
    main()
