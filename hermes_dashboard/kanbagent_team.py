"""O time do kanbagent: quatro agentes, cada um com papel, motor e etapas próprias (ADR 0014).

    Mapeador  (Hermes, perfil `requisitos`)  escreve a proposta/spec        etapa Proposta
    Planejador  (Claude Sonnet; Opus se grande) quebra a spec em tarefas      início da Execução
    Programador (Claude, nível por tarefa)     faz as tarefas e abre o PR    Execução
    Revisor     (Hermes, perfil `revisor`)      confere o PR contra a spec    Revisão de código

Os dois Hermes rodam em perfis isolados (`hermes -p <perfil>`: SOUL, memória e skills próprios) e se
identificam na API pelo cabeçalho `X-Kanbagent-Agent`. O domínio recusa quem age fora do papel (ex.: só
Mapeador e o Sato escrevem proposta). "hermes" e "claude" seguem como autores dos eventos antigos e o
"hermes" é o Sato Agent principal (Telegram/chat), que cria cards e comenta mas não escreve proposta.
"""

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


def agent(slug):
    data = AGENTS.get(slug)
    if not data:
        return None
    motor = ("Hermes · perfil " + data["perfil"] if data["perfil"] else "Hermes · núcleo")         if data["motor"] == "hermes" else "Claude Code" if data["motor"] == "claude" else "Persona da home (Hermes)"
    return {"slug": slug, "motor_label": MOTOR_LABEL[data["motor"]], "motor_desc": motor, **data}


def team():
    return [agent(slug) for slug in MEMBERS]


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
