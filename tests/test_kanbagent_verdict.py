"""O Revisor revê o veredito do card na conversa com o Sato (ADR 0026)."""
import pytest

from hermes_dashboard import kanbagent as kb
from hermes_dashboard import kanbagent_chat as chat

SPEC = ("**Objetivo** — CSV.\n\n**Critérios de aceite**\n- C1: baixa o CSV — verificar: teste\n"
        "- C2: tem cabeçalho — verificar: teste\n")
FIRST = "VEREDITO: AJUSTAR\n\n- C1: ok — baixa\n- C2: ok — cabeçalho\n- falta import unicodedata"
APPROVE = "VEREDITO: APROVAR\n- C1: ok — baixa o CSV\n- C2: ok — cabeçalho testado\nO import vira comentário."


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(kb, "DB_PATH", tmp_path / "kanbagent.sqlite3")
    monkeypatch.setattr(chat, "LOCK_PATH", tmp_path / "chat.lock")
    posted = []
    monkeypatch.setattr(chat, "_post_on_pr", lambda repo, number, body: posted.append((repo, number, body)))
    return posted


def _card_in_review():
    card = kb.create_card("Exportar CSV", "quero CSV", "sato", repo="o/csv-tool")
    kb.change_stage(card, "proposta", "sato")
    kb.update_proposal(card, SPEC, "requisitos")
    kb.change_stage(card, "revisao", "requisitos")
    kb.change_stage(card, "aprovado", "sato")
    kb.change_stage(card, "execucao", "sato")
    kb.add_link(card, "https://github.com/o/csv-tool/pull/9", "programador")
    kb.change_stage(card, "revisao_codigo", "programador", text="PR pronto")
    job = kb.claim_job("revisao_codigo")
    kb.add_comment(card, "revisor", FIRST)
    kb.finish_job(job["id"], result=FIRST)
    return card


def test_reviewer_rewrites_the_card_verdict_from_the_chat_and_keeps_the_old_one(db):
    card = _card_in_review()
    assert kb.review(kb.card(card))["aprovar"] is False
    chat.send("revisor", "então reescreve o veredito do card mesmo")
    chat.drain({"hermes": lambda a, p: (0, f"Feito.\n<novo_veredito card=\"{card}\">{APPROVE}</novo_veredito>", 0.0),
                "claude": None})
    reply = chat.messages("revisor")[-1]["texto"]
    assert "<novo_veredito" not in reply and f"Veredito do card #{card} atualizado: **APROVAR**" in reply
    review = kb.review(kb.card(card))
    assert review["aprovar"] is True and "O import vira comentário." in review["texto"]
    verdicts = [e["text"] for e in kb.card(card)["events"] if e["author"] == "revisor" and e["kind"] == "comment"]
    assert verdicts[0] == FIRST and verdicts[1].startswith("VEREDITO: APROVAR") and kb.REVISED_NOTE in verdicts[1]
    assert db == [("o/csv-tool", 9, f"Revisão do kanbagent (revista no chat)\n\n{APPROVE}")]


def test_approve_needs_ok_on_every_criterion_and_the_card_in_code_review(db):
    card = _card_in_review()
    bad = "VEREDITO: APROVAR\n- C1: ok\n- C2: falha — sem cabeçalho"
    out = chat.revise_verdict_from_reply(f"x <novo_veredito card=\"{card}\">{bad}</novo_veredito>")
    assert "Não troquei o veredito: APROVAR sem `ok`" in out and "C2" in out
    assert kb.review(kb.card(card))["texto"] == FIRST and db == []
    out = chat.revise_verdict_from_reply(f"<novo_veredito card=\"{card}\">acho que tá bom</novo_veredito>")
    assert "Não troquei" in out
    out = chat.revise_verdict_from_reply(f"<novo_veredito card=\"{card}\">{APPROVE}</novo_veredito>", conv="card-99")
    assert "grupo do card #99" in out
    other = kb.create_card("Outro", "x", "sato")
    assert "Só cards em Revisão de código" in chat.revise_verdict_from_reply(
        f"<novo_veredito card=\"{other}\">{APPROVE}</novo_veredito>")


def test_only_the_reviewer_revises_and_never_while_a_review_runs(db):
    card = _card_in_review()
    with pytest.raises(kb.InvalidTransition, match="Só o Revisor"):
        kb.revise_review(card, APPROVE, "programador")
    with kb.closing(kb._connection()) as conn, kb._transaction(conn):
        kb._queue_job(conn, card, kind="revisao_codigo")
    with pytest.raises(kb.InvalidTransition):
        kb.revise_review(card, APPROVE)


def test_a_failed_pr_comment_does_not_undo_the_new_verdict(db, monkeypatch):
    card = _card_in_review()

    def boom(*args):
        raise RuntimeError("gh fora")

    monkeypatch.setattr(chat, "_post_on_pr", boom)
    out = chat.revise_verdict_from_reply(f"ok <novo_veredito card=\"#{card}\">{APPROVE}</novo_veredito>",
                                         conv=f"card-{card}")
    assert "Não consegui comentar no PR." in out and kb.review(kb.card(card))["aprovar"] is True


def test_only_the_reviewer_learns_the_block(db):
    assert "<novo_veredito" in chat.build_prompt("revisor", [], "revisor")
    assert "<novo_veredito" in chat.build_prompt("revisor", [], f"card-{_card_in_review()}")
    assert "<novo_veredito" not in chat.build_prompt("requisitos", [], "requisitos")
    assert "<novo_veredito" not in chat.build_prompt("hermes", [], "hermes")
