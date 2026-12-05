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
CHAT_MODEL_DEFAULT = {"planejador": "sonnet", "programador": "sonnet"}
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
    if slug == "vendedor":
        return IDENTITY
    fields = IDENTITY + ("faz", "nao_faz", "instrucoes")
    return fields + ("modelo_chat",) if AGENTS[slug]["motor"] == "claude" else fields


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
    data = {**base, "instrucoes": "", "modelo_chat": CHAT_MODEL_DEFAULT.get(slug),
            **{k: v for k, v in mine.items() if k in editable(slug)}}
    motor = ("Hermes · perfil " + data["perfil"] if data["perfil"] else "Hermes · núcleo") \
        if data["motor"] == "hermes" else "Claude Code" if data["motor"] == "claude" else "Persona da home (Hermes)"
    return {"slug": slug, "motor_label": MOTOR_LABEL[data["motor"]], "motor_desc": motor, "personalizado": bool(mine),
            "padrao": base, **data}


def team():
    custom = overrides()
    return [agent(slug, custom) for slug in MEMBERS]


def name(slug):
    return agent(slug)["nome"]


def clean(slug, form):
    """Valida o formulário e devolve só o que difere do padrão (vazio = volta ao padrão)."""
    if slug not in AGENTS:
        raise ValueError(f"Agente desconhecido: {slug}.")
    base, out = {**AGENTS[slug], "instrucoes": "", "modelo_chat": CHAT_MODEL_DEFAULT.get(slug)}, {}
    for field in editable(slug):
        raw = form.get(field)
        if raw is None:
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
        if field == "modelo_chat" and value not in CHAT_MODELS:
            raise ValueError(f"Modelo do chat: {', '.join(CHAT_MODELS)}.")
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
