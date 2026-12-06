"""Mapeador reescreve a proposta e Planejador combina o plano pelo chat (ADR 0027)."""
import json

import pytest

from hermes_dashboard import kanbagent as kb
from hermes_dashboard import kanbagent_chat as chat

OLD = "**Problema** — CSV.\n\n**Critérios de aceite**\n- C1: baixa o CSV — verificar: teste\n"
NEW = ("**Problema** — CSV com cabeçalho.\n\n**Proposta**\n- botão\n\n**Critérios de aceite**\n"
       "- C1: baixa o CSV — verificar: teste\n- C2: tem cabeçalho — verificar: teste\n\n**Dúvidas** — nenhuma")
PLAN = {"tasks": [{"title": "CSV com cabeçalho", "tier": "haiku", "why": "simples", "criteria": ["C1", "C2"],
                   "instructions": "gerar o CSV com cabeçalho e testar", "check": ""}], "final_check": ""}


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(kb, "DB_PATH", tmp_path / "kanbagent.sqlite3")
    monkeypatch.setattr(chat, "LOCK_PATH", tmp_path / "chat.lock")


def _card(stage):
    card = kb.create_card("Exportar CSV", "quero CSV", "sato", repo="o/csv-tool")
    path = ["proposta", "revisao", "aprovado"]
    for target in path[:path.index(stage) + 1] if stage in path else []:
        if target == "revisao":
            kb.update_proposal(card, OLD, "requisitos")
        kb.change_stage(card, target, "requisitos" if target == "revisao" else "sato")
    with kb.closing(kb._connection()) as conn, kb._transaction(conn):    # sem o Hermes rodando a proposta
        conn.execute("UPDATE agent_jobs SET status='done' WHERE card_id=?", (card,))
    return card


def _block(tag, card, body):
    return f"Combinado.\n<{tag} card=\"{card}\">{body}</{tag}>"


@pytest.mark.parametrize("stage", ["ideia", "proposta", "revisao"])
def test_mapper_rewrites_the_proposal_and_sends_the_card_to_review(db, stage):
    card = _card(stage)
    chat.send("requisitos", "reescreve a proposta com o cabeçalho")
    chat.drain({"hermes": lambda a, p: (0, _block("nova_proposta", card, NEW), 0.0), "claude": None})
    reply = chat.messages("requisitos")[-1]["texto"]
    assert "<nova_proposta" not in reply and f"Proposta do card #{card} reescrita com 2 critério(s)" in reply
    item = kb.card(card)
    assert item["proposta"] == NEW and item["etapa_atual"] == "revisao"
    notes = [e["text"] for e in item["events"] if e["author"] == "requisitos" and e["kind"] == "comment"]
    assert notes[-1].startswith(kb.PROPOSAL_NOTE)
    assert ("A anterior era:" in notes[-1] and "C1: baixa o CSV" in notes[-1]) == (stage == "revisao")   # só lá já havia proposta


def test_mapper_cannot_rewrite_an_approved_spec_or_skip_the_criteria(db):
    card = _card("aprovado")
    out = chat.rewrite_proposal_from_reply(_block("nova_proposta", card, NEW))
    assert "Não troquei a proposta: a spec já foi aprovada" in out and kb.card(card)["proposta"] == OLD.strip()
    other = _card("revisao")
    out = chat.rewrite_proposal_from_reply(_block("nova_proposta", other, "**Problema** — só texto"))
    assert "Não troquei a proposta: a proposta não tem critérios de aceite" in out
    assert kb.card(other)["proposta"] == OLD.strip()


def test_planner_agrees_a_plan_that_the_next_run_will_use(db):
    card = _card("aprovado")
    kb.update_proposal(card, NEW, "sato")
    chat.send("planejador", "faz em uma tarefa só, haiku")
    chat.drain({"hermes": None, "claude": lambda a, p: (0, _block("novo_plano", card, json.dumps(PLAN)), 0.01)})
    reply = chat.messages("planejador")[-1]["texto"]
    assert f"Plano do card #{card} combinado (1 tarefa(s))" in reply and "<novo_plano" not in reply
    assert kb.pending_plan(card)["tasks"][0]["tier"] == "haiku"
    comment = [e["text"] for e in kb.card(card)["events"] if e["author"] == "planejador"][-1]
    assert comment.startswith(kb.PLAN_PREFIX) and "1. [haiku] CSV com cabeçalho (C1, C2)" in comment


def test_planner_plan_must_cover_the_spec_and_wait_for_approval(db):
    card = _card("aprovado")
    kb.update_proposal(card, NEW, "sato")
    short = dict(PLAN, tasks=[dict(PLAN["tasks"][0], criteria=["C1"])])
    out = chat.replan_from_reply(_block("novo_plano", card, json.dumps(short)))
    assert "Não gravei o plano: o plano não cobre a spec" in out and "C2" in out and kb.pending_plan(card) is None
    assert "não é JSON válido" in chat.replan_from_reply(_block("novo_plano", card, "uma tarefa só"))
    early = _card("revisao")
    assert "depois que o Sato aprova" in chat.replan_from_reply(_block("novo_plano", early, json.dumps(PLAN)))


def test_each_role_learns_only_its_own_block(db):
    prompts = {slug: chat.build_prompt(slug, [], slug) for slug in ("requisitos", "planejador", "revisor", "programador")}
    assert "<nova_proposta" in prompts["requisitos"] and "<novo_plano" not in prompts["requisitos"]
    assert "<novo_plano" in prompts["planejador"] and '"tasks"' in prompts["planejador"]
    assert "<novo_veredito" in prompts["revisor"] and "<nova_proposta" not in prompts["revisor"]
    assert not any(tag in prompts["programador"] for tag in ("<nova_proposta", "<novo_plano", "<novo_veredito"))
