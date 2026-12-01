"""Harness de evals do kanbagent (docs/evals.md, ADR 0015): rodada com sandbox falso, testes escondidos,
banco separado, relatório e teto de gasto."""
import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from hermes_dashboard import config
from hermes_dashboard import kanbagent as kb
from hermes_dashboard import kanbagent_eval as ev
from hermes_dashboard import kanbagent_exec as worker
from test_kanbagent_exec import FakeBox, task

ROOT = Path(__file__).resolve().parent.parent
PROPOSTA = "**Tamanho:** pequeno\n**Critérios de aceite**\n- C1: funciona — verificar: teste\n"
TASK = {"id": "pr-1-botao", "source_pr": 1, "repo": "sato/app", "base_commit": "a" * 40, "merge_commit": "b" * 40,
        "split": "ajuste", "titulo": "Botão", "proposta": PROPOSTA, "hidden_tests": ["tests/test_botao.py"],
        "grade": "pytest -q tests/test_botao.py"}
FIELDS = {"task", "rep", "passed", "cost_usd", "duration_s", "levels", "escalations", "failure", "log"}


@pytest.fixture
def evaldb(tmp_path, monkeypatch):
    path = tmp_path / "kanbagent-evals.sqlite3"
    monkeypatch.setattr(kb, "DB_PATH", path)
    monkeypatch.setattr(ev, "EVAL_DB", path)
    monkeypatch.setattr(config, "HERMES_HOME", tmp_path / ".hermes")
    monkeypatch.delenv("KANBAGENT_EVAL_BUDGET_USD", raising=False)
    return path


class EvalFake(FakeBox):
    def __init__(self, *args, grade=(True, "1 passed"), **kwargs):
        super().__init__(*args, **kwargs)
        self.grade_result = grade

    def grade(self):
        return self.grade_result


def factory(plan, **kwargs):
    boxes = []

    def make(job, task_, log):
        box = EvalFake(json.loads(json.dumps(plan)), **{k: (json.loads(json.dumps(v)) if k == "checks" else v)
                                                          for k, v in kwargs.items()})
        box.job = job
        boxes.append(box)
        return box
    return make, boxes


def lines(tmp_path, label):
    return [json.loads(line) for line in (tmp_path / f"{label}.jsonl").read_text().splitlines()]


def test_run_writes_one_full_line_per_execution_with_levels_and_cost(evaldb, tmp_path):
    checks = {"t": [(1, "erro a"), (1, "erro b"), (0, "ok")]}
    make, boxes = factory({"tasks": [task("t", "free", "t")]}, checks=checks, cost=0.1)
    rows = ev.run("base-1", [TASK], repeat=2, box_factory=make, results_dir=tmp_path)
    saved = lines(tmp_path, "base-1")
    assert saved == rows and [r["rep"] for r in saved] == [1, 2]
    for row in saved:
        assert FIELDS <= set(row) and row["task"] == "pr-1-botao" and row["passed"] is True
        assert row["failure"] is None and row["levels"] == {"1": ["free", "free", "haiku"]} and row["escalations"] == 1
        assert round(row["cost_usd"], 2) == 0.4                    # plano + 3 tentativas
        assert row["log"].endswith("kanbagent-evals/base-1/pr-1-botao-%d.log" % row["rep"])
    assert all(b.cleaned for b in boxes) and boxes[0].summary


def test_failures_are_classified(evaldb, tmp_path):
    make, _ = factory({"tasks": [task("t", "haiku")]}, grade=(False, "1 failed"))
    assert ev.run("g", [TASK], repeat=1, box_factory=make, results_dir=tmp_path)[0]["failure"] == "grade"
    make, _ = factory({"tasks": [task("t", "sonnet", "t")]}, checks={"t": [(1, "quebrou")] * 4})
    row = ev.run("t", [TASK], repeat=1, box_factory=make, results_dir=tmp_path)[0]
    assert row["failure"] == "task" and row["levels"] == {"1": ["sonnet", "sonnet", "opus"]} and not row["passed"]
    make, _ = factory({"tasks": [task("t", "haiku")], "final_check": "pytest"}, checks={"pytest": [(1, "x")]})
    assert ev.run("f", [TASK], repeat=1, box_factory=make, results_dir=tmp_path)[0]["failure"] == "final_check"
    make, _ = factory({"tasks": []})
    assert ev.run("p", [TASK], repeat=1, box_factory=make, results_dir=tmp_path)[0]["failure"] == "plan"
    assert ev.classify(RuntimeError("x")) == "error"


def test_budget_stops_the_round_and_records_it(evaldb, tmp_path, monkeypatch):
    monkeypatch.setenv("KANBAGENT_EVAL_BUDGET_USD", "5")
    before = worker.BUDGET_USD
    make, boxes = factory({"tasks": [task("a", "haiku"), task("b", "haiku")]}, cost=3.0)
    other = dict(TASK, id="pr-2-outro")
    rows = ev.run("teto", [TASK, other], repeat=2, box_factory=make, results_dir=tmp_path)
    assert [r["failure"] for r in rows] == ["budget", "budget"] and len(boxes) == 1
    assert rows[0]["cost_usd"] == 6.0 and "Teto de gasto" in rows[0]["error"]     # o teto da rodada vale no card
    assert rows[1]["skipped"] and rows[1]["rep"] == 2 and lines(tmp_path, "teto") == rows
    assert worker.BUDGET_USD == before                                          # o teto do card volta ao normal


def test_report_computes_rate_cost_and_escalation(tmp_path):
    rows = [
        {"task": "a", "rep": 1, "passed": True, "cost_usd": 1.0, "duration_s": 100, "escalations": 0, "failure": None},
        {"task": "a", "rep": 2, "passed": True, "cost_usd": 2.0, "duration_s": 200, "escalations": 1, "failure": None},
        {"task": "b", "rep": 1, "passed": False, "cost_usd": 3.0, "duration_s": 300, "escalations": 2, "failure": "grade"},
        {"task": "b", "rep": 2, "passed": False, "cost_usd": 0.0, "duration_s": 0, "escalations": 0, "failure": "budget",
         "skipped": True},
    ]
    path = tmp_path / "x.jsonl"
    path.write_text("".join(json.dumps(r) + "\n" for r in rows))
    s = ev.summarize(ev.read_results(path))
    assert (s["runs"], s["passed"], s["skipped"]) == (3, 2, 1)
    assert round(s["pass_rate"], 3) == 0.667 and s["cost_usd"] == 6.0 and s["cost_mean_usd"] == 2.0
    assert s["duration_mean_s"] == 200 and round(s["escalation_rate"], 3) == 0.667
    assert s["per_task"]["a"]["passed"] == 2 and s["per_task"]["b"]["failures"] == {"grade": 1}
    text = ev.report_text("x", ev.read_results(path))
    assert "2/2 passou" in text and "0/1 passou" in text and "Total: 2/3 (67%)" in text
    assert "US$ 6.00" in text and "Com escalonamento: 67%" in text and "teto de gasto): 1" in text


def git(repo, *args):
    return subprocess.run(["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@t", *args],
                          capture_output=True, text=True, timeout=60, check=True).stdout.strip()


def test_agent_never_sees_the_hidden_tests(tmp_path, monkeypatch):
    source = tmp_path / "source"
    git(tmp_path, "init", "-q", str(source))
    (source / "tests").mkdir()
    (source / "tests/test_velho.py").write_text("velho\n")
    git(source, "add", "-A")
    git(source, "commit", "-qm", "base")
    base = git(source, "rev-parse", "HEAD")
    (source / "tests/test_velho.py").write_text("mudado no merge\n")
    (source / "tests/test_novo.py").write_text("novo\n")
    git(source, "add", "-A")
    git(source, "commit", "-qm", "merge")
    merge = git(source, "rev-parse", "HEAD")
    item = {"id": 7, "repo": "sato/app"}
    task_ = dict(TASK, base_commit=base, merge_commit=merge, hidden_tests=["tests/test_velho.py", "tests/test_novo.py"])
    staged = {}
    monkeypatch.setattr(ev.EvalSandbox, "_stage",
                        lambda self, item, clone, public: staged.update(clone=clone, public=public) or {"repo": item["repo"]})
    box = ev.EvalSandbox({"id": 1, "card_id": 7}, task_, source, tmp_path / "log")
    try:
        box.prepare(item)
        clone = staged["clone"]
        assert (clone / "tests/test_velho.py").read_text() == "velho\n" and not (clone / "tests/test_novo.py").exists()
        assert git(clone, "rev-list", "--all", "--count") == "1"          # nem o merge nem o futuro estão no repo
        assert subprocess.run(["git", "-C", str(clone), "cat-file", "-e", merge], timeout=30).returncode != 0
        assert git(clone, "rev-parse", "origin/eval-base") == base and box.base == "eval-base"
        assert git(clone, "symbolic-ref", "--short", "HEAD") == "eval/pr-1-botao"
        assert dict(ev.hidden_files(box.src, task_)) == {"tests/test_velho.py": b"mudado no merge\n",
                                                          "tests/test_novo.py": b"novo\n"}
        with pytest.raises(worker.ExecFailed):
            box.create_repo("sato/novo", True)
        assert box.publish(item, "resumo") == "https://github.com/sato/app/pull/0" and box.summary == "resumo"
        assert box.log_path() == tmp_path / "log" and box.token == ""
    finally:
        box.cleanup()


def test_eval_never_touches_the_production_database(tmp_path):
    """Num processo novo, como na CLI: o banco de eval recebe o card e o de produção nem é criado."""
    hermes = tmp_path / ".hermes"
    env = {k: v for k, v in os.environ.items() if k not in ("KANBAGENT_DB_PATH", "KANBAGENT_EVAL_DB_PATH",
                                                             "KANBAGENT_HERMES_WORKER")}
    env.update(HERMES_HOME=str(hermes), PYTHONPATH=os.pathsep.join([str(ROOT), str(ROOT / "tests")]))
    script = f"""
import json, os
from hermes_dashboard import kanbagent_eval as ev
from hermes_dashboard import kanbagent as kb
from test_kanbagent_eval import EvalFake, TASK
from test_kanbagent_exec import task

def make(job, task_, log):
    box = EvalFake({{"tasks": [task("t", "haiku")]}})
    box.job = job
    return box

rows = ev.run("isolado", [TASK], repeat=1, box_factory=make, results_dir={str(tmp_path)!r})
print(json.dumps([str(kb.DB_PATH), os.environ["KANBAGENT_HERMES_WORKER"], rows[0]["passed"],
                  [c["titulo"] for c in kb.cards()]]))
"""
    result = subprocess.run([sys.executable, "-c", script], env=env, capture_output=True, text=True, timeout=120)
    assert result.returncode == 0, result.stderr
    db_path, hermes_worker, passed, titles = json.loads(result.stdout.strip().splitlines()[-1])
    assert db_path == str(hermes / "kanbagent-evals.sqlite3") and hermes_worker == "0" and passed
    assert titles == ["[eval isolado] pr-1-botao #1"]
    assert not (hermes / "kanbagent.sqlite3").exists()


def test_run_refuses_when_the_domain_points_to_another_database(evaldb, tmp_path, monkeypatch):
    monkeypatch.setattr(kb, "DB_PATH", tmp_path / "kanbagent.sqlite3")
    with pytest.raises(RuntimeError, match="banco"):
        ev.run("x", [TASK], repeat=1, box_factory=lambda *a: None, results_dir=tmp_path)
    assert not (tmp_path / "kanbagent.sqlite3").exists() and not (tmp_path / "x.jsonl").exists()


def test_the_five_tasks_are_well_formed():
    """A checagem completa (grade falha na base e passa no merge) é `python -m hermes_dashboard.kanbagent_eval validate`."""
    tasks = ev.load_tasks()
    assert len(tasks) == 5 and [t["split"] for t in tasks].count("guardada") == 1
    assert {t["source_pr"] for t in tasks} == {103, 118, 119, 120, 121}
    for t in tasks:
        assert ev.task_problems(t) == [], t["id"]
        assert worker.spec.criteria(t["proposta"]), t["id"]
    assert ev.task_problems(dict(TASK, proposta=PROPOSTA + "veja tests/test_botao.py")) == [
        "proposta cita o teste escondido tests/test_botao.py"]
