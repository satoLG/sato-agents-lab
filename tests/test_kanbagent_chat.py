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
    assert "Líder" in seen["hermes"] and "Hermes · núcleo" in seen["hermes"]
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
