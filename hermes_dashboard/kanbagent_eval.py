"""Harness de evals do kanbagent (docs/evals.md, ADR 0015).

Roda o executor de verdade (`kanbagent_exec.execute`) em tarefas tiradas de PRs já mergeados e julga com
os testes desses PRs, que o agente nunca vê. Uma linha JSONL por execução em `evals/results/<rótulo>.jsonl`.

    python -m hermes_dashboard.kanbagent_eval run --label baseline-1 [--tasks id,id] [--split ajuste] [--repeat 3]
    python -m hermes_dashboard.kanbagent_eval report baseline-1
    python -m hermes_dashboard.kanbagent_eval validate [--tasks id,id]

Banco SÓ de eval: `KANBAGENT_DB_PATH` aponta para `~/.hermes/kanbagent-evals.sqlite3` antes de o domínio ser
importado, e `KANBAGENT_HERMES_WORKER=0` (a entrega não chama o Revisor). Card de eval nunca aparece no quadro.
"""
import argparse
import json
import os
import re
import shlex
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

from . import config

EVAL_DB = Path(os.getenv("KANBAGENT_EVAL_DB_PATH", str(config.HERMES_HOME / "kanbagent-evals.sqlite3")))
os.environ["KANBAGENT_DB_PATH"] = str(EVAL_DB)     # antes de importar o domínio: o banco de produção fica intocado
os.environ["KANBAGENT_HERMES_WORKER"] = "0"        # entrega de eval não dispara o Revisor

from . import kanbagent as kb  # noqa: E402
from . import kanbagent_exec as worker  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TASKS_DIR = ROOT / "evals" / "tasks"
RESULTS_DIR = ROOT / "evals" / "results"
SPLITS = ("ajuste", "guardada")
FAILURES = ("plan", "task", "final_check", "budget", "grade", "error")
GRADE_TIMEOUT = 15 * 60
GIT_TIMEOUT = 600
PROJECT_SLUG = "evals"


def budget_usd():
    return float(os.getenv("KANBAGENT_EVAL_BUDGET_USD", "10"))


# --- tarefas ---------------------------------------------------------------------------------------

def load_tasks(ids=None, split=None, folder=None):
    """Tarefas de `evals/tasks/<id>/task.yaml`, em ordem de id, filtradas por id e split."""
    import yaml
    folder = Path(folder or TASKS_DIR)
    tasks = [yaml.safe_load(path.read_text(encoding="utf-8")) for path in sorted(folder.glob("*/task.yaml"))]
    if ids:
        known = {t["id"] for t in tasks}
        missing = [i for i in ids if i not in known]
        if missing:
            raise SystemExit(f"tarefa(s) desconhecida(s): {', '.join(missing)}")
        tasks = [t for t in tasks if t["id"] in ids]
    if split:
        tasks = [t for t in tasks if t.get("split") == split]
    return tasks


def task_problems(task):
    """O que falta ou vaza numa task.yaml (sem rodar nada)."""
    problems = [f"sem {key}" for key in ("id", "source_pr", "repo", "base_commit", "merge_commit", "split",
                                          "proposta", "hidden_tests", "grade") if not task.get(key)]
    if task.get("split") and task["split"] not in SPLITS:
        problems.append(f"split {task['split']!r} não é {' nem '.join(SPLITS)}")
    proposta = task.get("proposta") or ""
    if "Critérios de aceite" not in proposta:
        problems.append("proposta sem **Critérios de aceite** (ADR 0013)")
    for path in task.get("hidden_tests") or []:
        if path in proposta or Path(path).name in proposta:
            problems.append(f"proposta cita o teste escondido {path}")
    return problems


# --- sandbox de eval -------------------------------------------------------------------------------

def _git(repo, *args, timeout=GIT_TIMEOUT, **options):
    return subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, timeout=timeout, **options)


def hidden_files(source, task):
    """[(caminho, conteúdo)] dos testes escondidos no commit de merge."""
    files = []
    for path in task["hidden_tests"]:
        shown = subprocess.run(["git", "-C", str(source), "show", f"{task['merge_commit']}:{path}"],
                               capture_output=True, timeout=120)
        if shown.returncode:
            raise worker.ExecFailed(f"Teste escondido {path} não existe em {task['merge_commit'][:10]}.")
        files.append((path, shown.stdout))
    return files


def isolated_clone(source, base_commit, target, branch):
    """Repositório em `target` com SÓ a história até `base_commit` (nada do merge nem do futuro), no `branch`.

    O ref `origin/eval-base` marca o ponto de partida (é a base de `has_commits` do Sandbox)."""
    target = Path(target)
    _git(target.parent, "init", "-q", str(target))
    fetched = _git(target, "fetch", "-q", "--no-tags", str(source), f"{base_commit}:refs/remotes/origin/eval-base")
    if fetched.returncode:
        raise worker.ExecFailed(f"Não consegui buscar {base_commit[:10]}: {fetched.stderr.strip()[-300:]}")
    _git(target, "checkout", "-q", "-b", branch, "origin/eval-base")
    return target


class EvalSandbox(worker.Sandbox):
    """O `Sandbox` real, trocando só onde o repositório começa e o fim: `prepare` faz checkout do `base_commit`
    (sem buscar branch remoto, sem token) e `publish` não publica. O Claude roda igual à produção."""

    def __init__(self, job, task, source, log):
        self.job, self.task, self.source, self.log = job, task, str(source), Path(log)
        self.token = ""                 # o eval nunca fala com o GitHub autenticado
        self.tmp = Path(tempfile.mkdtemp(prefix="kanbagent-eval-"))
        self.dir = None
        self.calls = []                 # (kind, tier, prompt): níveis usados e escalonamentos

    def log_path(self):
        return self.log

    def run_claude(self, kind, tier, prompt):
        self.calls.append((kind, tier, prompt))
        return super().run_claude(kind, tier, prompt)

    def prepare(self, item):
        self.src = self.tmp / "src"     # cópia completa: só o juiz lê dela (testes do merge)
        if _git(self.tmp, "clone", "-q", "--no-checkout", self.source, str(self.src)).returncode:
            raise worker.ExecFailed(f"Não consegui clonar {self.source}.")
        self.repo, self.base, self.branch = item["repo"], "eval-base", f"eval/{self.task['id']}"
        clone = isolated_clone(self.src, self.task["base_commit"], self.tmp / "repo", self.branch)
        return self._stage(item, clone, bool(self.task.get("public", True)))

    def create_repo(self, full_name, public):
        raise worker.ExecFailed("Eval não cria repositório.")

    def publish(self, item, summary):
        self.summary = summary
        return eval_marker(item)

    def grade(self):
        """Copia os testes escondidos do merge por cima de um clone limpo do trabalho do agente e roda `grade`."""
        repo, grade = shlex.quote(str(self.dir / "repo")), self.dir / "grade"
        made = self._agent(f"rm -rf {shlex.quote(str(grade))} && git clone -q {repo} {shlex.quote(str(grade))}")
        if made.returncode:
            return False, f"clone do trabalho falhou: {made.stderr[-500:]}"
        for path, data in hidden_files(self.src, self.task):
            target = grade / path
            wrote = subprocess.run(["sudo", "-n", "-u", "agent", "-H", "bash", "-c",
                                    f"mkdir -p {shlex.quote(str(target.parent))} && cat > {shlex.quote(str(target))}"],
                                   input=data, capture_output=True, timeout=120)
            if wrote.returncode:
                return False, f"não consegui copiar {path}"
        result = self._agent(f"cd {shlex.quote(str(grade))} && timeout {GRADE_TIMEOUT} bash -c \"$0\"",
                             GRADE_TIMEOUT + 60, self.task["grade"])
        return result.returncode == 0, (result.stdout + result.stderr)[-4000:]


def eval_marker(item):
    """O que o `publish` do eval devolve no lugar do PR. O card exige link do GitHub; o PR 0 não existe."""
    return f"https://github.com/{item['repo']}/pull/0"


# --- rodada ----------------------------------------------------------------------------------------

def classify(error):
    """Motivo da falha do `execute` a partir da exceção."""
    text = str(error)
    if not isinstance(error, worker.ExecFailed):
        return "error"
    if "Teto de gasto" in text:
        return "budget"
    if "plano" in text.lower() or "PLAN.json" in text:
        return "plan"
    if text.startswith("A tarefa"):
        return "task"
    if text.startswith("Testes finais"):
        return "final_check"
    return "error"


def levels_from_calls(calls):
    """({tarefa: [níveis tentados]}, escalonamentos): subir de nível numa tarefa conta 1 por degrau."""
    levels = {}
    for kind, tier, prompt in calls:
        if kind == "plan":
            continue
        match = re.search(r"Tarefa (\d+)/\d+", prompt or "")
        levels.setdefault(match.group(1) if match else "?", []).append(tier)
    escalations = sum(len(dict.fromkeys(tiers)) - 1 for tiers in levels.values())
    return levels, escalations


def _project_repo(repo):
    try:
        project_id = kb.project_by_slug(PROJECT_SLUG)
    except kb.NotFound:
        project_id = kb.create_project(PROJECT_SLUG, "Evals do kanbagent")
    return project_id, kb.add_repo_to_project(project_id, repo)


def approved_card(task, label, rep):
    """Card já aprovado com a proposta da tarefa, em `execucao`, e o pedido de execução dele (rodando)."""
    project_id, repo_id = _project_repo(task["repo"])
    card = kb.create_card(f"[eval {label}] {task['id']} #{rep}", task.get("titulo") or task["proposta"][:200], "sato",
                          project_id=project_id, repo_id=repo_id)
    kb.change_stage(card, "proposta", "sato")
    kb.update_proposal(card, task["proposta"], "requisitos")
    kb.change_stage(card, "revisao", "requisitos")
    kb.change_stage(card, "aprovado", "sato")
    job_id = kb.change_stage(card, "execucao", "sato")
    while (job := kb.claim_job("execucao")) is not None and job["id"] != job_id:
        kb.finish_job(job["id"], error="eval: pedido órfão de rodada anterior")
    return card, job


def read_results(path):
    path = Path(path)
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def _append(path, row):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "a", encoding="utf-8") as handle:
        handle.write(json.dumps(row, ensure_ascii=False) + "\n")


def log_for(label, task_id, rep):
    return config.HERMES_HOME / "logs" / "kanbagent-evals" / label / f"{task_id}-{rep}.log"


def run_one(task, rep, label, box_factory, remaining):
    card, job = approved_card(task, label, rep)
    log = log_for(label, task["id"], rep)
    row = {"label": label, "task": task["id"], "split": task.get("split"), "rep": rep, "passed": False,
           "cost_usd": 0.0, "duration_s": 0.0, "grade_s": 0.0, "levels": {}, "escalations": 0,
           "failure": None, "error": None, "log": str(log), "card_id": card,
           "started_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    box, card_budget = None, worker.BUDGET_USD
    worker.BUDGET_USD = min(card_budget, remaining)     # o teto da rodada vale também dentro da execução
    started = time.monotonic()
    try:
        box = box_factory(job, task, log)
        worker.execute(job, box)
        row["duration_s"] = round(time.monotonic() - started, 1)
        graded = time.monotonic()
        passed, output = box.grade()
        row["grade_s"] = round(time.monotonic() - graded, 1)
        row["passed"] = bool(passed)
        if not passed:
            row["failure"], row["error"] = "grade", output[-1500:]
    except Exception as error:      # a rodada segue: o motivo vai para a linha
        row["duration_s"] = round(time.monotonic() - started, 1)
        row["failure"], row["error"] = classify(error), (str(error) or error.__class__.__name__)[:1500]
        if kb.job(job["id"])["status"] in ("queued", "running"):
            kb.finish_job(job["id"], error=row["error"])
    finally:
        worker.BUDGET_USD = card_budget
        if box is not None:
            row["levels"], row["escalations"] = levels_from_calls(getattr(box, "calls", []))
            box.cleanup()
    row["cost_usd"] = round(kb.job_cost(job["id"]), 6)
    return row


def run(label, tasks, repeat=3, box_factory=None, results_dir=None, source=None):
    """Roda cada tarefa `repeat` vezes e grava as linhas; para no teto `KANBAGENT_EVAL_BUDGET_USD`."""
    if Path(kb.DB_PATH).resolve() != Path(EVAL_DB).resolve():
        raise RuntimeError(f"O domínio do kanbagent está no banco {kb.DB_PATH}, não no de eval ({EVAL_DB}).")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,80}", label or ""):
        raise ValueError("Rótulo só com letras, números, ponto, hífen e sublinhado.")
    source = source or ROOT
    box_factory = box_factory or (lambda job, task, log: EvalSandbox(job, task, source, log))
    path = Path(results_dir or RESULTS_DIR) / f"{label}.jsonl"
    limit = budget_usd()
    spent = sum(r.get("cost_usd") or 0 for r in read_results(path))    # rodada retomada conta o que já gastou
    rows = []
    for task in tasks:
        for rep in range(1, repeat + 1):
            if spent >= limit:
                row = {"label": label, "task": task["id"], "split": task.get("split"), "rep": rep, "passed": False,
                       "cost_usd": 0.0, "duration_s": 0.0, "grade_s": 0.0, "levels": {}, "escalations": 0,
                       "failure": "budget", "skipped": True, "log": None,
                       "error": f"Teto da rodada atingido (US$ {spent:.2f} de US$ {limit:.2f}).",
                       "started_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
                _append(path, row)
                rows.append(row)
                return rows
            row = run_one(task, rep, label, box_factory, limit - spent)
            spent += row["cost_usd"]
            _append(path, row)
            rows.append(row)
    return rows


# --- relatório -------------------------------------------------------------------------------------

def summarize(rows):
    """Por tarefa (passou/execuções) e total: taxa, custo total e médio, tempo médio, % com escalonamento."""
    done = [r for r in rows if not r.get("skipped")]
    per_task = {}
    for r in done:
        entry = per_task.setdefault(r["task"], {"passed": 0, "runs": 0, "cost_usd": 0.0, "failures": {}})
        entry["runs"] += 1
        entry["passed"] += bool(r["passed"])
        entry["cost_usd"] += r.get("cost_usd") or 0
        if r.get("failure"):
            entry["failures"][r["failure"]] = entry["failures"].get(r["failure"], 0) + 1
    runs = len(done)
    cost = sum(r.get("cost_usd") or 0 for r in done)
    return {"per_task": per_task, "runs": runs, "passed": sum(bool(r["passed"]) for r in done),
            "pass_rate": (sum(bool(r["passed"]) for r in done) / runs) if runs else 0.0,
            "cost_usd": cost, "cost_mean_usd": cost / runs if runs else 0.0,
            "duration_mean_s": sum(r.get("duration_s") or 0 for r in done) / runs if runs else 0.0,
            "escalation_rate": sum(1 for r in done if r.get("escalations")) / runs if runs else 0.0,
            "skipped": len(rows) - runs}


def report_text(label, rows):
    s = summarize(rows)
    lines = [f"Eval do kanbagent: {label}", ""]
    for task_id, t in sorted(s["per_task"].items()):
        fails = ", ".join(f"{k} {v}" for k, v in sorted(t["failures"].items()))
        lines.append(f"  {task_id:<28} {t['passed']}/{t['runs']} passou   US$ {t['cost_usd']:.2f}"
                     + (f"   falhas: {fails}" if fails else ""))
    lines += ["", f"Total: {s['passed']}/{s['runs']} ({s['pass_rate']:.0%})",
              f"Custo: US$ {s['cost_usd']:.2f} (média US$ {s['cost_mean_usd']:.2f} por execução)",
              f"Tempo médio: {s['duration_mean_s']:.0f} s",
              f"Com escalonamento: {s['escalation_rate']:.0%}"]
    if s["skipped"]:
        lines.append(f"Não rodaram (teto de gasto): {s['skipped']}")
    return "\n".join(lines)


# --- validação das tarefas -------------------------------------------------------------------------

def _grade_at(work, task, commit, files):
    _git(work, "checkout", "-q", "-f", commit)
    _git(work, "clean", "-q", "-fd")
    for path, data in files:
        target = work / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    result = subprocess.run(["bash", "-c", task["grade"]], cwd=work, capture_output=True, text=True,
                            timeout=GRADE_TIMEOUT)
    return result.returncode, (result.stdout + result.stderr)[-1500:]


def validate(tasks, source=None):
    """Cada task.yaml está completa e o `grade` FALHA no base_commit e PASSA no merge (com os testes do merge)."""
    source = Path(source or ROOT)
    ok = True
    with tempfile.TemporaryDirectory(prefix="kanbagent-eval-validate-") as tmp:
        work = Path(tmp) / "repo"
        if _git(tmp, "clone", "-q", "--no-checkout", str(source), str(work)).returncode:
            raise SystemExit(f"não consegui clonar {source}")
        for task in tasks:
            problems = task_problems(task)
            if not problems:
                parent = _git(work, "rev-parse", f"{task['merge_commit']}^").stdout.strip()
                if parent != _git(work, "rev-parse", task["base_commit"]).stdout.strip() or not parent:
                    problems.append("base_commit não é o pai do merge_commit")
            if not problems:
                files = hidden_files(work, task)
                code, output = _grade_at(work, task, task["base_commit"], files)
                if code == 0:
                    problems.append("grade passa no base_commit (a tarefa não testa nada)")
                code, output = _grade_at(work, task, task["merge_commit"], files)
                if code != 0:
                    problems.append(f"grade falha no merge_commit:\n{output}")
            ok = ok and not problems
            print(f"{'ok  ' if not problems else 'FALHA'} {task.get('id')} [{task.get('split')}]")
            for problem in problems:
                print(f"      {problem}")
    return ok


def main(argv=None):
    parser = argparse.ArgumentParser(prog="python -m hermes_dashboard.kanbagent_eval")
    sub = parser.add_subparsers(dest="command", required=True)
    run_cmd = sub.add_parser("run", help="roda o eval (gasta de verdade)")
    run_cmd.add_argument("--label", required=True)
    run_cmd.add_argument("--tasks", default="")
    run_cmd.add_argument("--split", choices=SPLITS)
    run_cmd.add_argument("--repeat", type=int, default=3)
    run_cmd.add_argument("--source", help="clone de onde partir (padrão: este repositório)")
    report_cmd = sub.add_parser("report", help="relatório em texto de uma rodada")
    report_cmd.add_argument("label")
    validate_cmd = sub.add_parser("validate", help="confere as task.yaml (grade falha na base e passa no merge)")
    validate_cmd.add_argument("--tasks", default="")
    validate_cmd.add_argument("--source")
    args = parser.parse_args(argv)
    ids = [i for i in getattr(args, "tasks", "").split(",") if i]
    if args.command == "run":
        rows = run(args.label, load_tasks(ids, args.split), max(1, args.repeat), source=args.source)
        print(report_text(args.label, rows))
        return 0
    if args.command == "report":
        rows = read_results(RESULTS_DIR / f"{args.label}.jsonl")
        if not rows:
            print(f"sem resultados em {RESULTS_DIR / (args.label + '.jsonl')}", file=sys.stderr)
            return 1
        print(report_text(args.label, rows))
        return 0
    return 0 if validate(load_tasks(ids), args.source) else 1


if __name__ == "__main__":
    sys.exit(main())
