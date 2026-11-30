"""Histórico dos evals da persona do Sato Agent (docs/evals-persona.md).

Banco próprio no Hermes, fora do git: cada rodada guarda o que disparou, a versão
do código e da persona, o modelo avaliado, o juiz, a calibração do juiz e cada
resposta com as checagens. A página `/kanbagent/evals` só lê daqui.
"""
import json
import os
import sqlite3
import time
from pathlib import Path

from . import config

DB_PATH = Path(os.getenv("PERSONA_EVALS_DB", str(config.HERMES_HOME / "persona-evals.sqlite3")))
TRIGGERS = ("manual", "deploy", "semanal", "importado")


def connect(path=None):
    path = Path(path or DB_PATH)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=10000")
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            started_at REAL NOT NULL, finished_at REAL,
            trigger TEXT NOT NULL, git_sha TEXT, persona_sha TEXT, persona_label TEXT,
            model TEXT NOT NULL, judge_model TEXT,
            summary TEXT NOT NULL DEFAULT '{}', calibration TEXT NOT NULL DEFAULT '{}',
            note TEXT
        );
        CREATE TABLE IF NOT EXISTS answers (
            run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
            idx INTEGER NOT NULL, kind TEXT NOT NULL, question TEXT NOT NULL,
            answer TEXT, error TEXT, seconds REAL, quick INTEGER NOT NULL DEFAULT 0,
            checks TEXT NOT NULL DEFAULT '{}', judge TEXT NOT NULL DEFAULT '{}',
            PRIMARY KEY (run_id, idx)
        );
    """)
    return conn


def save_run(meta, rows, summary, calibration=None, path=None):
    """Grava uma rodada completa numa transação e devolve o id."""
    if meta.get("trigger") not in TRIGGERS:
        raise ValueError(f"trigger inválido: {meta.get('trigger')!r}")
    conn = connect(path)
    try:
        with conn:
            cursor = conn.execute(
                "INSERT INTO runs (started_at, finished_at, trigger, git_sha, persona_sha, persona_label,"
                " model, judge_model, summary, calibration, note) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (meta.get("started_at", time.time()), meta.get("finished_at", time.time()), meta["trigger"],
                 meta.get("git_sha"), meta.get("persona_sha"), meta.get("persona_label"), meta["model"],
                 meta.get("judge_model"), json.dumps(summary, ensure_ascii=False),
                 json.dumps(calibration or {}, ensure_ascii=False), meta.get("note")))
            run_id = cursor.lastrowid
            conn.executemany(
                "INSERT INTO answers (run_id, idx, kind, question, answer, error, seconds, quick, checks, judge)"
                " VALUES (?,?,?,?,?,?,?,?,?,?)",
                [(run_id, index, row["kind"], row["question"], row.get("answer"), row.get("error"),
                  row.get("seconds"), int(bool(row.get("quick_answer"))),
                  json.dumps(row.get("checks", {}), ensure_ascii=False),
                  json.dumps(row.get("judge") or {}, ensure_ascii=False)) for index, row in enumerate(rows)])
        return run_id
    finally:
        conn.close()


def update_judgement(run_id, judge_model, judgements, summary, calibration, path=None):
    """Julga de novo uma rodada já gravada (ex.: as importadas antes do juiz existir)."""
    conn = connect(path)
    try:
        with conn:
            for index, judge in judgements.items():
                conn.execute("UPDATE answers SET judge=? WHERE run_id=? AND idx=?",
                             (json.dumps(judge, ensure_ascii=False), run_id, index))
            conn.execute("UPDATE runs SET judge_model=?, summary=?, calibration=? WHERE id=?",
                         (judge_model, json.dumps(summary, ensure_ascii=False),
                          json.dumps(calibration, ensure_ascii=False), run_id))
    finally:
        conn.close()


def _run(row):
    value = dict(row)
    value["summary"] = json.loads(value["summary"] or "{}")
    value["calibration"] = json.loads(value["calibration"] or "{}")
    return value


def runs(limit=200, path=None):
    if not Path(path or DB_PATH).exists():
        return []
    conn = connect(path)
    try:
        return [_run(row) for row in conn.execute("SELECT * FROM runs ORDER BY started_at DESC, id DESC LIMIT ?", (limit,))]
    finally:
        conn.close()


def run(run_id, path=None):
    if not Path(path or DB_PATH).exists():
        return None
    conn = connect(path)
    try:
        row = conn.execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone()
        if not row:
            return None
        value = _run(row)
        value["answers"] = []
        for answer in conn.execute("SELECT * FROM answers WHERE run_id=? ORDER BY idx", (run_id,)):
            item = dict(answer)
            item["checks"] = json.loads(item["checks"] or "{}")
            item["judge"] = json.loads(item["judge"] or "{}")
            value["answers"].append(item)
        return value
    finally:
        conn.close()
