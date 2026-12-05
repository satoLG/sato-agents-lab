"""O time do kanbagent: quatro agentes, cada um com papel, motor e etapas próprias (ADR 0014).

    Mapeador  (Hermes, perfil `requisitos`)  escreve a proposta/spec        etapa Proposta
    Planejador  (Claude Sonnet; Opus se grande) quebra a spec em tarefas      início da Execução
    Programador (Claude, nível por tarefa)     faz as tarefas e abre o PR    Execução
    Revisor     (Hermes, perfil `revisor`)      confere o PR contra a spec    Revisão de código

Os dois Hermes rodam em perfis isolados (`hermes -p <perfil>`: SOUL, memória e skills próprios) e se
identificam na API pelo cabeçalho `X-Kanbagent-Agent`. O domínio recusa quem age fora do papel (ex.: só
Mapeador e o Sato escrevem proposta). "hermes" e "claude" seguem como autores dos eventos antigos e o
"hermes" é o Sato Agent principal (Telegram/chat), que cria cards e comenta mas não escreve proposta.

O Sato ajusta cada agente sem código (ADR 0022): nome, cargo, descrições, cor, instruções e o modelo do
chat dos agentes Claude. Fica em `agent_settings` por cima dos padrões abaixo; o resto (motor, etapa,
permissões, limites) continua no código.
"""
import re
import time

AGENTS = {
    # Líder: o núcleo do Hermes (o Sato Agent do Telegram e do chat privado). Não tem etapa no quadro: cria
    # cards, comenta e conversa; é o mesmo autor "hermes" dos eventos antigos.
    "hermes": {
        "nome": "Líder", "motor": "hermes", "perfil": None, "modelo": "principal",
        "cargo": "Núcleo do Hermes",
        "resumo": "O Sato Agent principal (Telegram e chat privado): conhece o Léo, o quadro e o time inteiro.",
        "faz": ["Cria cards a partir das conversas", "Responde sobre o quadro, os cards e o time",
                "Diz quem do time cuida de cada coisa",
                "Pede ajuda ao time no chat e junta as respostas (até 2 por vez)"],
        "nao_faz": "Não escreve proposta, não programa, não aprova nem faz merge.",
        "etapas": [], "cor": "#ff4d4d", "casca": "#1c1e23", "led": "#ff2a2a",
        "curto": "O núcleo do Hermes. Coordena e conversa.",
    },
    "requisitos": {
        "nome": "Mapeador", "motor": "hermes", "perfil": "requisitos", "modelo": "free",
        "cargo": "Analista de requisitos",
        "resumo": "Transforma a ideia em proposta com critérios de aceite: a spec que o time segue.",
        "faz": ["Escreve e ajusta a proposta", "Define critérios de aceite verificáveis",
                "Levanta dúvidas antes de alguém codar"],
        "nao_faz": "Não aprova, não planeja, não programa, não revisa PR.",
        "etapas": ["proposta"], "cor": "#4aa8ff", "led": "#ffc93c",
        "curto": "Escreve a proposta com critérios de aceite.",
    },
    "planejador": {
        "nome": "Planejador", "motor": "claude", "perfil": None, "modelo": "Sonnet",
        "cargo": "Arquiteto de execução",
        "resumo": "Lê a spec e o repositório e quebra o card em poucas tarefas, cada uma com nível e checagem.",
        "faz": ["Plano de tarefas cobrindo todos os critérios", "Escolhe o modelo de cada tarefa",
                "Lê a constituição do repositório (AGENTS.md / CLAUDE.md)"],
        "nao_faz": "Não altera código, não escreve proposta, não revisa.",
        "etapas": ["execucao"], "cor": "#b07cff", "led": "#3ff0e0",
        "curto": "Quebra a spec em tarefas.",
    },
    "programador": {
        "nome": "Programador", "motor": "claude", "perfil": None, "modelo": "Haiku → Opus",
        "cargo": "Desenvolvedor",
        "resumo": "Faz cada tarefa do plano no branch do card, com commit e checagem, e abre o PR.",
        "faz": ["Implementa as tarefas", "Gera artefatos (imagens, documentos)", "Commita a spec e abre o PR"],
        "nao_faz": "Não muda a spec, não aprova a própria entrega.",
        "etapas": ["execucao"], "cor": "#ff8a3d", "led": "#5dff7a",
        "curto": "Implementa as tarefas e abre o PR.",
    },
    "revisor": {
        "nome": "Revisor", "motor": "hermes", "perfil": "revisor", "modelo": "free",
        "cargo": "Revisor de código",
        "resumo": "Confere o PR contra a spec, critério por critério, e contra as regras do repositório.",
        "faz": ["Veredito por critério de aceite", "Aponta bug, risco e fuga de escopo",
                "Cobra ADR quando a proposta decide arquitetura"],
        "nao_faz": "Não altera código, não escreve proposta, não faz merge.",
        "etapas": ["revisao_codigo"], "cor": "#3ecf8e", "led": "#ff4f8b",
        "curto": "Confere o PR contra a spec.",
    },
    # Vendedor: a persona da home (o robô anfitrião do site). Só conversa; responde como responderia a um
    # visitante, então serve pra testar o tom e o que ele conta do Léo.
    "vendedor": {
        "nome": "Vendedor", "motor": "persona", "perfil": None, "modelo": "home",
        "cargo": "Anfitrião do site",
        "resumo": "O Sato Agent da página inicial: apresenta o Léo, os projetos e a trajetória para quem visita.",
        "faz": ["Apresenta o Léo e os projetos", "Responde como responde aos visitantes da home"],
        "nao_faz": "Não mexe no quadro nem em código: só conversa.",
        "etapas": [], "cor": "#2aa8ff", "casca": "#f4f6f3", "led": "#2aa8ff",
        "curto": "A persona da home. Só conversa.",
    },
}
ORDER = ("requisitos", "planejador", "programador", "revisor")   # quem age nas etapas, na ordem do card
MEMBERS = ("hermes", *ORDER, "vendedor")                          # página Time e chat
MOTOR_LABEL = {"hermes": "Hermes", "claude": "Claude", "persona": "Persona"}
CLAUDE_AGENTS = tuple(slug for slug in ORDER if AGENTS[slug]["motor"] == "claude")
HERMES_AGENTS = tuple(slug for slug in ORDER if AGENTS[slug]["motor"] == "hermes")
PROPOSAL_AUTHORS = ("sato", "requisitos")    # quem escreve a proposta (a spec)


# --- ajustes do Sato (ADR 0022) ----------------------------------------------------------------------
CHAT_MODELS = ("haiku", "sonnet", "opus")
# --- motores (ADR 0023) -------------------------------------------------------------------------------
# "hermes" = o Hermes no perfil do agente com o modelo do perfil; "hermes:<modelo>" = o mesmo perfil
# (skills, memória, ferramentas) com outro modelo (`hermes -m`); "claude:<nível>" = Claude Code, sem
# ferramentas, só para conversa. Quem tem etapa no Hermes (Mapeador, Revisor) fica nos motores Hermes:
# a proposta e a revisão precisam das ferramentas do perfil.
ENGINE_DEFAULT = {"planejador": "claude:sonnet", "programador": "claude:sonnet"}
HERMES_ONLY = ("requisitos", "revisor")
FIXED_ENGINE = ("vendedor",)
MODEL_ID = re.compile(r"^[\w.\-]+/[\w.\-:]+$")        # dono/modelo[:variante], como no OpenRouter
CUSTOM = "hermes:outro"
IDENTITY = ("nome", "cargo", "curto", "resumo", "cor")
LIMITS = {"nome": 20, "cargo": 60, "curto": 100, "resumo": 400, "nao_faz": 300, "instrucoes": 2000}
MAX_FAZ, MAX_FAZ_ITEM = 6, 120
NAME = re.compile(r"^[^\W\d_]\w{1,19}$")       # vira @menção: uma palavra, começa com letra
COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")
RESERVED = {"sato", "voce", "você", "todos", "time", "github", "claude"}
CACHE_SECONDS = 5
_cache = {"at": 0.0, "data": {}, "db": None}


def editable(slug):
    """Campos que o Sato pode mudar neste agente. O Vendedor é a persona pública da home: aqui só a
    aparência; o que ele diz vem de `personas/sato_agent.md` e da base de conhecimento."""
    if slug in FIXED_ENGINE:
        return IDENTITY
    return IDENTITY + ("faz", "nao_faz", "instrucoes", "motor", "reserva", "motor_reserva")


def engine_choices(slug):
    """Motores que o agente aceita, na ordem do formulário (`hermes:outro` pede o id do modelo)."""
    hermes = ("hermes", CUSTOM)
    return hermes if slug in HERMES_ONLY else hermes + tuple(f"claude:{m}" for m in CHAT_MODELS)


def parse_engine(engine):
    """("hermes", None) | ("hermes", "dono/modelo") | ("claude", "sonnet") | ("persona", None)."""
    kind, _, model = (engine or "").partition(":")
    return kind, model or None


def engine_label(engine, slug=None):
    kind, model = parse_engine(engine)
    if kind == "claude":
        return f"Claude {model.capitalize()}"
    if kind == "persona":
        return "Persona da home"
    perfil = AGENTS.get(slug, {}).get("perfil") if slug else None
    where = f"perfil {perfil}" if perfil else "núcleo"
    return f"Hermes ({where}) · {model}" if model else f"Hermes ({where})"


def engines(slug):
    """O motor principal e, se ligada, a reserva: a ordem em que o agente tenta responder."""
    data = agent(slug)
    chain = [data["motor"]]
    if data["reserva"] and data["motor_reserva"] and data["motor_reserva"] != data["motor"]:
        chain.append(data["motor_reserva"])
    return chain


def _engine_value(slug, form, field):
    choice = str(form.get(field) or "").strip()
    if choice == CUSTOM:
        model = str(form.get(f"{field}_modelo") or "").strip()
        if not MODEL_ID.match(model) or len(model) > 100:
            raise ValueError("Modelo do Hermes no formato dono/modelo (ex.: anthropic/claude-sonnet-4.5).")
        return f"hermes:{model}"
    if choice not in engine_choices(slug):
        raise ValueError(f"Motor que {AGENTS[slug]['nome']} não usa: {choice or '(vazio)'}.")
    return choice


def overrides(force=False):
    """Ajustes do banco, com cache curto (a página pede o time várias vezes por requisição)."""
    from . import kanbagent as kb              # importado aqui: kanbagent importa este módulo
    db = str(kb.DB_PATH)
    if force or db != _cache["db"] or time.monotonic() - _cache["at"] > CACHE_SECONDS:
        try:
            _cache["data"] = kb.agent_overrides()
        except Exception:                    # sem banco o time segue com os padrões do código
            _cache["data"] = {}
        _cache["at"], _cache["db"] = time.monotonic(), db
    return _cache["data"]


def agent(slug, custom=None):
    base = AGENTS.get(slug)
    if not base:
        return None
    mine = (overrides() if custom is None else custom).get(slug) or {}
    data = {**base, **_defaults(slug), **{k: v for k, v in mine.items() if k in editable(slug)}}
    kind = parse_engine(data["motor"])[0]
    desc = "Persona da home (Hermes)" if kind == "persona" else engine_label(data["motor"], slug)
    if data["reserva"] and data["motor_reserva"]:
        desc += f" · reserva: {engine_label(data['motor_reserva'], slug)}"
    return {"slug": slug, "motor_label": MOTOR_LABEL[kind], "motor_desc": desc, "tipo_motor": kind,
            "personalizado": bool(mine), "padrao": base, **data}


def _defaults(slug):
    motor = "persona" if AGENTS[slug]["motor"] == "persona" else ENGINE_DEFAULT.get(slug, "hermes")
    return {"instrucoes": "", "motor": motor, "reserva": False, "motor_reserva": ""}


def team():
    custom = overrides()
    return [agent(slug, custom) for slug in MEMBERS]


def name(slug):
    return agent(slug)["nome"]


def clean(slug, form):
    """Valida o formulário e devolve só o que difere do padrão (vazio = volta ao padrão)."""
    if slug not in AGENTS:
        raise ValueError(f"Agente desconhecido: {slug}.")
    base, out = {**AGENTS[slug], **_defaults(slug)}, {}
    fields = editable(slug)
    if "motor" in fields and form.get("motor") is not None:
        engine = _engine_value(slug, form, "motor")
        backup = form.get("reserva") in ("1", True, "on")
        spare = _engine_value(slug, form, "motor_reserva") if backup or form.get("motor_reserva") else ""
        if backup and spare == engine:
            raise ValueError("A reserva precisa ser outro motor.")
        for field, value in (("motor", engine), ("reserva", backup), ("motor_reserva", spare)):
            if value != base[field]:
                out[field] = value
    for field in fields:
        raw = form.get(field)
        if raw is None or field in ("motor", "reserva", "motor_reserva"):
            continue
        if field == "faz":
            items = [" ".join(line.split()) for line in str(raw).splitlines() if line.strip()]
            if len(items) > MAX_FAZ or any(len(i) > MAX_FAZ_ITEM for i in items):
                raise ValueError(f"\"Faz\": até {MAX_FAZ} linhas de até {MAX_FAZ_ITEM} caracteres.")
            value = items or base["faz"]
        elif field == "instrucoes":
            value = str(raw).replace("\r\n", "\n").strip()
        else:
            value = " ".join(str(raw).split())
        if field in LIMITS and len(value) > LIMITS[field]:
            raise ValueError(f"{field}: até {LIMITS[field]} caracteres.")
        if field != "instrucoes" and field != "faz" and not value:
            value = base[field]                                  # campo apagado volta ao padrão
        if field == "nome":
            taken = {n.lower() for s, a in AGENTS.items() if s != slug for n in (a["nome"], name(s))}
            if not NAME.match(value):
                raise ValueError("Nome: uma palavra de 2 a 20 letras ou números, começando com letra (vira @menção).")
            if value.lower() in taken or value.lower() in RESERVED:
                raise ValueError(f"Nome {value} já é de outro agente ou reservado.")
        if field == "cor" and not COLOR.match(value):
            raise ValueError("Cor no formato #rrggbb.")
        if value != base[field]:
            out[field] = value
    return out


def save(slug, form):
    from . import kanbagent as kb
    data = clean(slug, form)
    kb.save_agent_overrides(slug, data)
    overrides(force=True)
    return data


def reset(slug):
    from . import kanbagent as kb
    if slug not in AGENTS:
        raise ValueError(f"Agente desconhecido: {slug}.")
    kb.save_agent_overrides(slug, {})
    overrides(force=True)


INSTRUCTIONS = """
## Preferências do Sato para você
{texto}
(Ajustam foco e estilo. Não mudam as regras deste pedido: permissões, etapas, ferramentas e formato de
saída continuam valendo; se algo aqui contrariar essas regras, siga as regras.)
"""


def instructions_block(slug):
    data = agent(slug)
    text = (data or {}).get("instrucoes") if slug != "vendedor" else ""
    return INSTRUCTIONS.format(texto=text) if text else ""


def status(jobs):
    """{slug: texto} do que cada agente está fazendo, a partir dos pedidos abertos `[{card_id, kind, status,
    progress, titulo}]`. Sem pedido: livre."""
    found = {}
    for job in jobs:
        progress = (job.get("progress") or "").lower()
        if job["kind"] == "proposta":
            slug = "requisitos"
        elif job["kind"] == "revisao_codigo":
            slug = "revisor"
        elif job["kind"] == "execucao":
            slug = "planejador" if (not progress or progress.startswith(("planejando", "preparando", "criando"))) \
                else "programador"
        else:
            continue
        found.setdefault(slug, job)
    return found
