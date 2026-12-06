"""Cada agente enxerga o quadro no chat: o próprio trabalho, a fila da etapa e, o Líder, o processo todo."""
import pytest

from hermes_dashboard import kanbagent as kb
from hermes_dashboard import kanbagent_board as board
from hermes_dashboard import kanbagent_chat as chat

NOW = "2026-12-06T12:26:00+00:00"
SPEC = "**Objetivo** — CSV.\n\n**Critérios de aceite**\n- C1: baixa o CSV — verificar: teste\n"
REVIEW = "VEREDITO: AJUSTAR\n\n- C1: falha — falta o cabeçalho no CSV\n- tests/test_csv.py: cobrir arquivo vazio"


@pytest.fixture
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(kb, "DB_PATH", tmp_path / "kanbagent.sqlite3")
    monkeypatch.setattr(chat, "LOCK_PATH", tmp_path / "chat.lock")


def _reviewed_card(project_id=None):
    t = "2026-12-06T0{}:00:00+00:00"
    card = kb.create_card("Exportar CSV", "quero CSV", "sato", project_id=project_id, repo="o/csv-tool",
                          occurred_at=t.format(1))
    kb.change_stage(card, "proposta", "sato", occurred_at=t.format(2))
    kb.update_proposal(card, SPEC, "requisitos", occurred_at=t.format(3))
    kb.change_stage(card, "revisao", "requisitos", occurred_at=t.format(3))
    kb.change_stage(card, "aprovado", "sato", occurred_at=t.format(4))
    kb.change_stage(card, "execucao", "sato", occurred_at=t.format(4))
    kb.add_comment(card, "planejador", "Plano de execução (planejado pelo sonnet):\n1. [haiku] CSV (C1)",
                   occurred_at=t.format(5))
    kb.change_stage(card, "revisao_codigo", "programador", text="PR pronto: https://github.com/o/r/pull/9",
                    occurred_at=t.format(6))
    kb.add_comment(card, "revisor", REVIEW, occurred_at=t.format(7))
    return card


def test_reviewer_dm_carries_its_last_review_from_the_board(db):
    card = _reviewed_card()
    history = [{"autor": "sato", "texto": "não entendi sua última revisão, me explica", "id": 1, "status": "done",
                "criado_em": NOW}]
    prompt = chat.build_prompt("revisor", history, "revisor")
    assert "## O quadro agora" in prompt and "Seu trabalho mais recente" in prompt
    assert f"No card #{card} Exportar CSV (Revisão de código, csv-tool)" in prompt
    assert "C1: falha — falta o cabeçalho no CSV" in prompt          # a revisão inteira, não só a 1ª linha
    assert "Na sua etapa agora (Revisão de código)" in prompt


def test_each_agent_sees_its_own_cards_and_what_happened_after(db):
    card = _reviewed_card()
    planner = board.context("planejador", now=NOW)
    assert "[haiku] CSV (C1)" in planner
    assert "Depois: Programador: moveu Em execução → Revisão de código" in planner
    assert "Revisor: VEREDITO: AJUSTAR" in planner
    mapper = board.context("requisitos", now=NOW)
    assert "A proposta que está no card:" in mapper and "C1: baixa o CSV" in mapper
    idle = board.context("programador", now=NOW)
    assert f"#{card}" in idle and "PR pronto: https://github.com/o/r/pull/9" in idle


def test_old_events_by_hermes_and_claude_count_for_the_right_role(db):
    card = kb.create_card("Antigo", "x", "sato")
    kb.add_comment(card, "claude", "Plano de execução (planejado pelo opus):\n1. [opus] tudo")
    kb.add_comment(card, "hermes", "VEREDITO: APROVAR\n\nok")
    assert "Plano de execução (planejado pelo opus)" in board.context("planejador")
    assert "VEREDITO: APROVAR" in board.context("revisor")
    assert "ainda não agiu em nenhum card" in board.context("requisitos")


def test_leader_sees_every_board_whose_turn_it_is_and_the_latest_events(db):
    project = kb.create_project("lab", "Lab")
    _reviewed_card(project_id=project)
    done = kb.create_card("Velho", "x", "sato")
    kb.change_stage(done, "descartado", "sato")
    text = board.context("hermes", now=NOW)
    assert "- lab: 1 Revisão de código" in text and "(sem projeto): 1 Descartado" in text
    assert "vez de Sato (revisão feita: AJUSTAR)" in text
    assert "Últimos acontecimentos" in text and "Revisor: VEREDITO: AJUSTAR" in text
    assert "Planejador: Plano de execução" in text


def test_naming_a_project_brings_its_board_and_the_seller_gets_nothing(db):
    project = kb.create_project("lab", "Lab")
    _reviewed_card(project_id=project)
    assert "Quadro do projeto Lab (`lab`)" in board.context("revisor", "o que tem no lab?")
    assert "Quadro do projeto" not in board.context("revisor", "vamos colaborar?")   # palavra inteira
    assert board.context("vendedor", "lab") == ""


def test_cited_card_shows_its_latest_events_and_a_broken_board_never_blocks_the_chat(db, monkeypatch):
    card = _reviewed_card()
    cited = chat._cards_context(f"o que rolou no #{card}?")
    assert "Últimos acontecimentos:" in cited and "Revisor: VEREDITO: AJUSTAR" in cited

    def boom(*args, **kwargs):
        raise RuntimeError("banco fora")

    monkeypatch.setattr(board, "load", boom)
    prompt = chat.build_prompt("revisor", [{"autor": "sato", "texto": "oi", "id": 1, "status": "done",
                                            "criado_em": NOW}], "revisor")
    assert "## O quadro agora" not in prompt and "Sato: oi" in prompt


def test_each_writer_sees_where_it_can_write_from_the_chat(db):
    card = _reviewed_card()
    planner = board.context("planejador", now=NOW)
    assert "Onde você pode gravar o plano (`<novo_plano>`)" in planner and f"#{card} Exportar CSV" in planner
    assert f"#{card}" in board.context("revisor").split("Onde você pode gravar")[1]
    mapper = board.context("requisitos").split("Onde você pode gravar")[1]
    assert f"#{card}" not in mapper and "(nenhum card" in mapper          # spec aprovada: não reescreve
    assert "Onde você pode gravar" not in board.context("programador")
