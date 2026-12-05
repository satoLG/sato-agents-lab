"""Chat direto com os agentes do time: mensagem pendente, worker que responde por motor, página."""
import re

import pytest

from hermes_dashboard import kanbagent as kb
from hermes_dashboard import kanbagent_chat as chat


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(kb, "DB_PATH", tmp_path / "kanbagent.sqlite3")
    monkeypatch.setattr(chat, "LOCK_PATH", tmp_path / "chat.lock")


def test_send_queues_a_pending_reply_and_blocks_a_second_one(db):
    sato, reply = chat.send("revisor", "  oi  ")
    assert (sato["autor"], sato["texto"], sato["status"]) == ("sato", "oi", "done")
    assert (reply["autor"], reply["status"]) == ("revisor", "pending")
    with pytest.raises(kb.InvalidTransition, match="ainda está respondendo"):
        chat.send("revisor", "e aí?")
    chat.send("planejador", "outra conversa")                    # cada agente tem a sua fila
    with pytest.raises(kb.NotFound):
        chat.send("fulano", "x")
    with pytest.raises(ValueError):
        chat.send("revisor", " ")


def test_leader_and_seller_talk_but_only_the_leader_joins_card_groups(db):
    chat.send("hermes", "como está o time?")
    chat.send("vendedor", "quem é o Léo?")
    seen = {}

    def hermes(agent, prompt):
        seen[agent] = prompt
        return 0, "Tudo andando.", 0.0

    def persona(agent, prompt):
        seen[agent] = prompt
        return 0, "O Léo é engenheiro de software.", 0.0

    assert chat.drain({"hermes": hermes, "claude": None, "persona": persona}) == 2
    assert "Líder" in seen["hermes"] and "Hermes (núcleo)" in seen["hermes"]
    assert "Sato Agent" in seen["vendedor"] and "falando com o próprio Léo" in seen["vendedor"]
    assert [m["texto"] for m in chat.messages("vendedor")][-1] == "O Léo é engenheiro de software."
    assert chat.mentions("@Líder @Vendedor @Revisor") == ["hermes", "revisor"]


def test_seller_gets_the_whole_home_context(db, monkeypatch):
    big = {"rag": "x" * 20000, "owner_profile": {"name": "Léo Sato"}}
    monkeypatch.setattr(chat.sato_agent, "context", lambda question, previous=(): big)
    prompt = chat.build_prompt("vendedor", [{"autor": "sato", "texto": "quem é?", "id": 1, "status": "done",
                                             "criado_em": "x"}])
    assert '"owner_profile": {"name": "Léo Sato"}' in prompt


def test_worker_answers_with_the_agent_engine_and_role_prompt(db):
    card = kb.create_card("Exportar CSV", "quero CSV", "sato")
    chat.send("requisitos", f"o que falta no #{card}? e no #999")
    chat.send("programador", "qual o plano?")
    seen = []

    def hermes(agent, prompt):
        seen.append((agent, prompt))
        return 0, "Faltam critérios.", 0.0

    def claude(agent, prompt):
        seen.append((agent, prompt))
        return 0, "Ainda sem plano.", 0.04

    assert chat.drain({"hermes": hermes, "claude": claude}) == 2
    (who1, p1), (who2, p2) = seen
    assert who1 == "requisitos" and "agente Mapeador" in p1 and "Exportar CSV" in p1 and "#999: não existe" in p1
    assert "Sato: o que falta" in p1 and "kanbagent.sh card N" in p1
    assert who2 == "programador" and "não tem acesso a repositório" in p2
    assert chat.messages("requisitos")[-1]["texto"] == "Faltam critérios."
    assert chat.chat_cost()["programador"] == pytest.approx(0.04)
    # a próxima pergunta leva a conversa anterior
    chat.send("requisitos", "e agora?")
    chat.drain({"hermes": hermes, "claude": claude})
    assert "Mapeador: Faltam critérios." in seen[-1][1] and "Sato: e agora?" in seen[-1][1]


def test_failures_are_shown_and_old_pending_replies_expire(db):
    chat.send("revisor", "oi", now="2026-11-01T10:00:00+00:00")
    assert chat.messages("revisor", now="2026-11-01T10:30:00+00:00")[-1]["status"] == "failed"
    chat.drain({"hermes": lambda a, p: (1, "rate limit", 0.0), "claude": None})
    last = chat.messages("revisor")[-1]
    assert last["status"] == "failed" and "rate limit" in last["erro"]
    chat.send("revisor", "de novo?")                           # falha libera mandar de novo


SPEC = "**Objetivo** — CSV.\n\n**Critérios de aceite**\n- C1: baixa o CSV — verificar: teste\n- C2: tem cabeçalho — verificar: teste\n"


def _card_through_review():
    card = kb.create_card("Exportar CSV", "quero CSV", "sato")
    kb.change_stage(card, "proposta", "sato")
    kb.update_proposal(card, SPEC, "requisitos")
    kb.change_stage(card, "revisao", "requisitos")
    kb.change_stage(card, "aprovado", "sato")
    kb.add_comment(card, "planejador", "Plano de execução (planejado pelo sonnet):\n1. [haiku] CSV (C1, C2)")
    kb.add_comment(card, "revisor", "VEREDITO: AJUSTAR\n\n- C2: falta cabeçalho")
    return card


def test_card_group_is_built_from_the_card_history_without_any_model(db):
    card = _card_through_review()
    convo = chat.conversation(f"card-{card}")
    said = [(m["autor"], m["texto"].split("\n")[0]) for m in convo]
    assert said == [
        ("sato", "@Mapeador, card na Proposta: é contigo."),
        ("requisitos", "@Sato, proposta pronta com 2 critérios de aceite. Revisa e aprova?"),
        ("sato", "Aprovado."),
        ("requisitos", "@Planejador, spec aprovada com 2 critérios de aceite. É contigo na execução."),
        ("planejador", "@Programador, plano pronto:"),
        ("revisor", "@Programador, precisa ajustar."),
    ]
    assert all(m["custo"] == 0 for m in convo) and "C2: falta cabeçalho" in convo[-1]["texto"]
    groups = chat.groups()
    assert [g["conv"] for g in groups] == [f"card-{card}"]
    assert groups[0]["members"] == ["requisitos", "planejador", "revisor"]
    assert chat.last_messages() == {}                               # grupo não entra na lista de DMs


def test_in_a_group_only_mentioned_agents_reply(db):
    card = _card_through_review()
    conv = f"card-{card}"
    assert [m["autor"] for m in chat.send(conv, "anotado, sigo amanhã")] == ["sato"]      # ninguém citado: zero token
    sent = chat.send(conv, "@revisor e @Programador, o C2 é só o cabeçalho? @Mapeador")
    assert [(m["autor"], m["status"]) for m in sent] == [("sato", "done"), ("revisor", "pending"),
                                                          ("programador", "pending")]   # no máximo dois
    with pytest.raises(kb.InvalidTransition, match="Revisor ainda está respondendo"):
        chat.send(conv, "@Revisor?")
    seen = []
    chat.drain({"hermes": lambda a, p: (seen.append((a, p)), (0, "Sim, só o cabeçalho.", 0.0))[1],
                "claude": lambda a, p: (seen.append((a, p)), (0, "Ajusto.", 0.02))[1]})
    (who1, p1), (who2, p2) = seen
    assert who1 == "revisor" and "grupo do card" in p1 and "Revisor: @Programador, precisa ajustar." in p1
    assert "Exportar CSV" in p1 and "Sato: @revisor e @Programador" in p1
    assert who2 == "programador" and "Revisor: Sim, só o cabeçalho." in p2     # vê a resposta do colega
    assert [m["texto"] for m in chat.conversation(conv)[-2:]] == ["Sim, só o cabeçalho.", "Ajusto."]
    assert chat.chat_cost()["programador"] == pytest.approx(0.02)
    with pytest.raises(kb.NotFound):
        chat.send("card-999", "@Revisor oi")


# --- o Mapeador cria o card pela conversa (ADR 0019) -------------------------------------------------

def test_mapper_turns_the_conversation_into_a_card_in_the_right_project(db):
    project = kb.create_project("lab", "Sato Agents")
    chat.send("requisitos", "quero exportar os cards em CSV")
    seen = []

    def hermes(agent, prompt):
        seen.append(prompt)
        return 0, 'Fechado, anotei.\n<novo_card>{"titulo": "Exportar CSV", "projeto": "lab", "repo": null}</novo_card>', 0.0

    chat.drain({"hermes": hermes})
    assert "<novo_card>" in seen[0] and "`lab`: Sato Agents" in seen[0]
    reply = chat.messages("requisitos")[-1]["texto"]
    assert "<novo_card>" not in reply and reply.startswith("Fechado, anotei.")
    (card,) = kb.cards()
    assert re.search(rf"Card #{card['id']} criado em \*\*Sato Agents\*\*", reply)
    assert (card["titulo"], card["project_id"], card["etapa_atual"]) == ("Exportar CSV", project, "ideia")
    assert kb.card(card["id"])["ideia_original"] == "quero exportar os cards em CSV"   # as palavras do Sato

    # a próxima ideia começa do zero: o que veio antes do card criado não entra nela
    chat.send("requisitos", "e um modo escuro no satoLG/portfolio")
    reply_with = 'Ok.\n<novo_card>{"titulo": "Modo escuro", "projeto": null, "repo": "satoLG/portfolio"}</novo_card>'
    chat.drain({"hermes": lambda agent, prompt: (0, reply_with, 0.0)})
    new = kb.card(max(c["id"] for c in kb.cards()))
    assert new["ideia_original"] == "e um modo escuro no satoLG/portfolio"
    assert new["repo"] == "satoLG/portfolio" and new["projeto"] == "portfolio"     # projeto do repo, criado sozinho


def test_mapper_card_errors_stay_in_the_chat_and_other_agents_cannot_create(db):
    chat.send("requisitos", "uma ideia")
    chat.drain({"hermes": lambda a, p: (0, 'Vamos.\n<novo_card>{"titulo": ""}</novo_card>', 0.0)})
    assert "Não consegui criar o card" in chat.messages("requisitos")[-1]["texto"]
    chat.send("hermes", "cria aí")
    chat.drain({"hermes": lambda a, p: (0, '<novo_card>{"titulo": "x"}</novo_card> feito', 0.0)})
    assert kb.cards() == [] and "<novo_card>" in chat.messages("hermes")[-1]["texto"]
    assert "<novo_card>" not in chat.build_prompt("hermes", [])


# --- o Líder delega ao time (ADR 0020) ---------------------------------------------------------------

def test_leader_delegates_then_wraps_up_for_sato_in_one_round(db):
    chat.send("hermes", "o card do CSV está bem especificado?")
    prompts = []

    def hermes(agent, prompt):
        prompts.append((agent, prompt))
        if agent == "hermes" and "## Fechamento" in prompt:
            return 0, 'Resumo: faltam critérios. <delegar para="revisor">de novo</delegar>', 0.0
        if agent == "hermes":
            return 0, ('Vou perguntar.\n<delegar para="requisitos">o card do CSV tem critérios de aceite?</delegar>\n'
                       '<delegar para="vendedor">oi</delegar>'), 0.0
        return 0, "Faltam critérios de aceite.", 0.0

    def claude(agent, prompt):
        prompts.append((agent, prompt))
        return 0, "Sem plano ainda.", 0.01

    assert chat.drain({"hermes": hermes, "claude": claude}) == 3     # Líder, Mapeador, fechamento do Líder
    convo = chat.messages("hermes")
    assert [m["autor"] for m in convo] == ["sato", "hermes", "requisitos", "hermes"]
    leader, mapper, wrap = convo[1:]
    assert "<delegar" not in leader["texto"] and "@Mapeador, o card do CSV tem critérios" in leader["texto"]
    assert "Pedido ignorado: vendedor" in leader["texto"]
    assert "## Delegar ao time" in prompts[0][1] and "requisitos (Mapeador)" in prompts[0][1]
    assert prompts[1][0] == "requisitos" and "## Pedido do Líder para você" in prompts[1][1]
    assert "Responda à última mensagem do Sato" not in prompts[1][1]
    assert "## Fechamento" in prompts[2][1] and "Mapeador: Faltam critérios" in prompts[2][1]
    assert wrap["texto"] == "Resumo: faltam critérios." and "<delegar" not in wrap["texto"]   # sem 2ª rodada
    assert (mapper["tipo"], mapper["origem"]) == ("delegado", leader["id"])
    assert chat.messages("requisitos") == []              # o pedido fica na conversa do Líder, não na DM dele


def test_delegation_limits_per_reply_per_day_and_failures_still_close(db, monkeypatch):
    monkeypatch.setattr(chat, "DELEGATIONS_PER_DAY", 1)
    chat.send("hermes", "pergunta ao time")
    asks = "".join(f'<delegar para="{s}">p {s}</delegar>' for s in ("planejador", "programador", "revisor"))

    def hermes(agent, prompt):
        if agent == "hermes":
            return (0, "Fechei.", 0.0) if "## Fechamento" in prompt else (0, "Vou ver." + asks, 0.0)
        return 0, "ok", 0.0

    def claude(agent, prompt):
        return 1, "limite do Claude", 0.0                    # o agente falha: o Líder fecha mesmo assim

    chat.drain({"hermes": hermes, "claude": claude})
    convo = chat.messages("hermes")
    leader = convo[1]["texto"]
    assert "no máximo 2 agentes por vez" in leader and "Limite de 1 pedidos ao time em 24 h" in leader
    assert [(m["autor"], m["status"]) for m in convo[2:]] == [("planejador", "failed"), ("hermes", "done")]
    assert convo[-1]["texto"] == "Fechei."


def test_leader_delegates_inside_a_card_group_too(db):
    card = kb.create_card("CSV", "quero CSV", "sato")
    chat.send(f"card-{card}", "@Líder como está?")
    replies = iter([(0, 'Pergunto.<delegar para="planejador">tem plano?</delegar>', 0.0), (0, "Tem.", 0.0)])
    chat.drain({"hermes": lambda a, p: next(replies), "claude": lambda a, p: (0, "Ainda não.", 0.0)})
    stored = [(m["autor"], m["texto"]) for m in chat.messages(f"card-{card}")]
    assert stored[1:] == [("hermes", "Pergunto.\n@Planejador, tem plano?"), ("planejador", "Ainda não."), ("hermes", "Tem.")]


def test_only_the_leader_can_delegate(db):
    chat.send("requisitos", "pede pro revisor")
    chat.drain({"hermes": lambda a, p: (0, 'Ok <delegar para="revisor">x</delegar>', 0.0)})
    assert [m["autor"] for m in chat.messages("requisitos")] == ["sato", "requisitos"]
    assert "## Delegar ao time" not in chat.build_prompt("requisitos", [])


def test_mapper_card_follows_the_project_flow(db):
    lab = kb.create_project("lab", "Sato Agents")
    kb.set_flow(lab, auto_propor=True)
    chat.send("requisitos", "quero CSV")
    chat.drain({"hermes": lambda a, p: (0, 'Ok.<novo_card>{"titulo": "CSV", "projeto": "lab"}</novo_card>', 0.0)})
    assert "a proposta já começou" in chat.messages("requisitos")[-1]["texto"]
    assert kb.cards()[0]["etapa_atual"] == "proposta"


# --- agentes ajustados sem código (ADR 0022) ------------------------------------------------------------

def test_sato_renames_and_instructs_agents_within_limits(db):
    from hermes_dashboard import kanbagent_team as team
    saved = team.save("revisor", {"nome": "Cético", "cargo": "Revisor chato", "cor": "#112233",
                                  "faz": "Confere PR\n\nCobra teste", "instrucoes": "Seja duro.", "motor": "hermes"})
    assert saved == {"nome": "Cético", "cargo": "Revisor chato", "cor": "#112233", "faz": ["Confere PR", "Cobra teste"],
                     "instrucoes": "Seja duro."}                    # modelo do chat só existe nos agentes Claude
    assert team.agent("revisor")["nome"] == "Cético" and team.agent("revisor")["personalizado"]
    assert chat.mentions("@cético e @Revisor") == ["revisor"]         # nome novo e o antigo funcionam
    prompt = chat.build_prompt("revisor", [])
    assert "agente Cético (Revisor chato)" in prompt and "## Preferências do Sato para você\nSeja duro." in prompt
    assert "Cético (revisor chato)" in chat.build_prompt("hermes", [])  # os colegas conhecem o nome novo

    for bad, message in (({"nome": "Mapeador"}, "já é de outro agente"), ({"nome": "sato"}, "reservado"),
                         ({"nome": "dois nomes"}, "uma palavra"), ({"cor": "vermelho"}, "#rrggbb"),
                         ({"instrucoes": "x" * 2001}, "2000"), ({"faz": "\n".join("abcdefg")}, "até 6 linhas")):
        with pytest.raises(ValueError, match=message):
            team.save("revisor", bad)
    with pytest.raises(ValueError):
        team.save("planejador", {"motor": "claude:gpt-5"})
    team.save("planejador", {"motor": "claude:opus"})
    seen = {}
    chat.send("planejador", "oi")
    chat.drain({"claude": lambda agent, prompt: (seen.update(p=prompt), (0, "oi", 0.0))[1]})
    assert "Motor: Claude Opus" in seen["p"]

    assert team.save("vendedor", {"instrucoes": "fale de mim", "nome": "Anfitrião"}) == {"nome": "Anfitrião"}
    assert team.instructions_block("vendedor") == ""                  # a persona pública não muda por aqui
    team.save("revisor", {"nome": "", "cargo": "", "faz": "", "cor": "", "instrucoes": ""})
    assert not team.agent("revisor")["personalizado"]                 # tudo apagado = padrão
    team.reset("vendedor")
    assert team.name("vendedor") == "Vendedor"


def test_mentions_inside_send_do_not_wait_for_their_own_lock(db):
    import time
    from hermes_dashboard import kanbagent_team as team
    team.save("planejador", {"nome": "Arquiteto"})
    card = kb.create_card("CSV", "x", "sato")
    team.overrides(force=True)
    team._cache["at"] = 0                          # força a leitura do banco durante o send
    started = time.monotonic()
    sent = chat.send(f"card-{card}", "@Arquiteto quanto custa?")
    assert time.monotonic() - started < 2 and sent[-1]["autor"] == "planejador"


# --- motor e reserva por agente (ADR 0023) --------------------------------------------------------------

def test_engine_choices_respect_each_role(db):
    from hermes_dashboard import kanbagent_team as team
    assert team.agent("planejador")["motor"] == "claude:sonnet" and team.engines("planejador") == ["claude:sonnet"]
    with pytest.raises(ValueError, match="não usa"):
        team.save("revisor", {"motor": "claude:opus"})              # a revisão precisa das ferramentas do perfil
    with pytest.raises(ValueError, match="dono/modelo"):
        team.save("revisor", {"motor": "hermes:outro", "motor_modelo": "rm -rf /"})
    with pytest.raises(ValueError, match="outro motor"):
        team.save("hermes", {"motor": "hermes", "reserva": "1", "motor_reserva": "hermes"})
    team.save("revisor", {"motor": "hermes:outro", "motor_modelo": "deepseek/deepseek-chat:free",
                          "reserva": "1", "motor_reserva": "hermes"})
    assert team.engines("revisor") == ["hermes:deepseek/deepseek-chat:free", "hermes"]
    assert "reserva: Hermes (perfil revisor)" in team.agent("revisor")["motor_desc"]
    team.save("revisor", {"motor": "hermes:outro", "motor_modelo": "deepseek/deepseek-chat:free",
                          "motor_reserva": "hermes"})               # reserva desligada: só o principal
    assert team.engines("revisor") == ["hermes:deepseek/deepseek-chat:free"]
    assert team.save("vendedor", {"motor": "claude:opus"}) == {}    # a persona da home não troca de motor
    assert team.engines("vendedor") == ["persona"]


def test_chat_falls_back_to_the_reserve_engine_and_says_so(db):
    from hermes_dashboard import kanbagent_team as team
    team.save("hermes", {"motor": "hermes", "reserva": "1", "motor_reserva": "claude:haiku"})
    calls = []

    def hermes(agent, prompt, model=None):
        calls.append(("hermes", model))
        return 1, "429 rate limit", 0.0

    def claude(agent, prompt, model=None):
        calls.append(("claude", model))
        return 0, "Respondi.", 0.01

    chat.send("hermes", "oi")
    chat.drain({"hermes": hermes, "claude": claude})
    reply = chat.messages("hermes")[-1]
    assert calls == [("hermes", None), ("claude", "haiku")]
    assert reply["status"] == "done" and reply["texto"] == "Respondi." and reply["motor"] == "Claude Haiku"
    assert "pela reserva" in reply["aviso"] and "429 rate limit" in reply["aviso"]

    team.save("hermes", {"motor": "hermes"})                          # sem reserva: a falha aparece
    calls.clear()
    chat.send("hermes", "oi de novo")
    chat.drain({"hermes": hermes, "claude": claude})
    assert calls == [("hermes", None)] and chat.messages("hermes")[-1]["status"] == "failed"


def test_empty_answer_counts_as_failure_and_both_errors_show(db):
    from hermes_dashboard import kanbagent_team as team
    team.save("planejador", {"motor": "claude:opus", "reserva": "1", "motor_reserva": "hermes"})
    chat.send("planejador", "oi")
    chat.drain({"claude": lambda a, p, model=None: (0, "  ", 0.0), "hermes": lambda a, p: (1, "fora do ar", 0.0)})
    reply = chat.messages("planejador")[-1]
    assert reply["status"] == "failed" and "Claude Opus" in reply["erro"] and "fora do ar" in reply["erro"]


def test_proposal_and_review_try_the_reserve_hermes_model(db, monkeypatch):
    from hermes_dashboard import kanbagent_hermes as worker, kanbagent_team as team
    team.save("requisitos", {"motor": "hermes", "reserva": "1", "motor_reserva": "hermes:outro",
                             "motor_reserva_modelo": "qwen/qwen3-coder:free"})
    seen = []

    def fake(prompt, on_event, skill=None, profile=None, model=None):
        seen.append((profile, model, skill))
        return (1, "limite") if model is None else (0, "proposta")

    code, text, used, failed = worker.run_chain("requisitos", "p", lambda e: None, skill="kanbagent-proposta",
                                                runner=fake)
    assert (code, text, used) == (0, "proposta", "hermes:qwen/qwen3-coder:free") and "limite" in failed[0]
    assert seen == [("requisitos", None, "kanbagent-proposta"), ("requisitos", "qwen/qwen3-coder:free", "kanbagent-proposta")]
    monkeypatch.setattr(worker, "run_hermes", fake)
    seen.clear()
    assert worker.run_requisitos("p", lambda e: None) == (0, "proposta")
    team.reset("requisitos")
    seen.clear()
    assert worker.run_requisitos("p", lambda e: None) == (1, "limite") and len(seen) == 1
