"""Rankings of the home mini games (ADR 0024).

Open to visitors, without login: a player claims a name and receives a
secret token (kept in the browser) that is required to post under that name.
Each game round asks the server for a run first; a score is accepted once
per run, from the same IP, only if the round lasted as long as the game says
and the score is possible for that time. Every table lives in its own SQLite
file, apart from the chat queue.
"""
import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
import unicodedata
from contextlib import contextmanager
from pathlib import Path

from . import auth, config

DB_PATH = Path(os.getenv("HERMES_GAMES_DB", str(config.HERMES_HOME / "games.sqlite3")))

# Per game: shortest and longest accepted round, highest score per second of
# play, the absolute cap, and the details kept with a score.
GAMES = {
    "archery": {"min_seconds": 55, "max_seconds": 900, "per_second": 500, "max_score": 60000,
                "detail": {"hits": 400, "shots": 600, "best_streak": 400, "bullseyes": 400}},
    # Lab combat lasts until the robot falls: a round can be short, and later
    # waves are worth much more than early ones.
    "combat": {"min_seconds": 10, "max_seconds": 3600, "per_second": 3000, "max_score": 10_000_000,
               "detail": {"kills": 5000, "wave": 500, "hits": 20000, "best_combo": 5000}},
    # The book's story ranks by distinct endings found, not by points: each
    # run records one ending (its number is the score), at least a few
    # seconds of reading after the run started.
    "story": {"min_seconds": 3, "max_seconds": 7200, "endings": 8, "detail": {"ending": 7}},
}
NAME_MIN, NAME_MAX = 3, 16
NAME_RE = re.compile(r"^[\w][\w .\-]*[\w.]$")
# Per IP and per hour.
LIMITS = {"player": 10, "run": 90, "score": 90}
WINDOW_SECONDS = 3600
LEADERBOARD_MAX = 50


class GameError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def _connection():
    DB_PATH.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=10000")
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("""CREATE TABLE IF NOT EXISTS players (
        name_key TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL,
        client TEXT NOT NULL, created_at REAL NOT NULL
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY, game TEXT NOT NULL, client TEXT NOT NULL,
        started_at REAL NOT NULL, finished_at REAL
    )""")
    conn.execute("""CREATE TABLE IF NOT EXISTS scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, name_key TEXT NOT NULL,
        run_id TEXT NOT NULL UNIQUE, score INTEGER NOT NULL, seconds REAL NOT NULL,
        detail TEXT NOT NULL, client TEXT NOT NULL, created_at REAL NOT NULL
    )""")
    conn.execute("CREATE INDEX IF NOT EXISTS scores_board ON scores(game, score DESC, created_at)")
    conn.execute("CREATE INDEX IF NOT EXISTS scores_client ON scores(client, created_at)")
    conn.execute("CREATE INDEX IF NOT EXISTS runs_client ON runs(client, started_at)")
    conn.execute("CREATE INDEX IF NOT EXISTS players_client ON players(client, created_at)")
    conn.commit()
    if DB_PATH.exists():
        os.chmod(DB_PATH, 0o600)
    return conn


@contextmanager
def _transaction(write=True):
    conn = _connection()
    try:
        if write:
            conn.execute("BEGIN IMMEDIATE")
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def _token_hash(token):
    return hashlib.sha256(f"{auth.SESSION_SECRET}:game:{token}".encode()).hexdigest()


def clean_name(value):
    """Visible name: letters, digits, spaces, dot, dash and underscore."""
    if not isinstance(value, str):
        raise GameError("Escolha um nome.")
    name = " ".join(unicodedata.normalize("NFC", value).split())
    if not NAME_MIN <= len(name) <= NAME_MAX or not NAME_RE.match(name):
        raise GameError(f"O nome precisa ter de {NAME_MIN} a {NAME_MAX} letras ou números.")
    return name


def _name_key(name):
    return name.casefold()


def _game(game):
    if game not in GAMES:
        raise GameError("Jogo desconhecido.", 404)
    return GAMES[game]


def _limit(conn, table, column, kind, client, now):
    count = conn.execute(f"SELECT COUNT(*) FROM {table} WHERE client=? AND {column}>?",
                         (client, now - WINDOW_SECONDS)).fetchone()[0]
    if count >= LIMITS[kind]:
        raise GameError("Muitas tentativas. Tente de novo mais tarde.", 429)


def _player(conn, name, token):
    row = conn.execute("SELECT * FROM players WHERE name_key=?", (_name_key(name),)).fetchone()
    if not row or not isinstance(token, str) or not secrets.compare_digest(row["token_hash"], _token_hash(token)):
        raise GameError("Esse nome pertence a outro jogador.", 403)
    return row


def claim(name, token=None, client="", now=None):
    """Claims a free name, or confirms one already owned by this token."""
    name, now = clean_name(name), now or time.time()
    with _transaction() as conn:
        row = conn.execute("SELECT * FROM players WHERE name_key=?", (_name_key(name),)).fetchone()
        if row:
            if isinstance(token, str) and secrets.compare_digest(row["token_hash"], _token_hash(token)):
                return {"name": row["name"], "token": token}
            raise GameError("Esse nome já está em uso. Escolha outro.", 409)
        _limit(conn, "players", "created_at", "player", client, now)
        token = secrets.token_urlsafe(24)
        conn.execute("INSERT INTO players (name_key,name,token_hash,client,created_at) VALUES (?,?,?,?,?)",
                     (_name_key(name), name, _token_hash(token), client, now))
        return {"name": name, "token": token}


def start(game, client="", now=None):
    _game(game)
    now = now or time.time()
    with _transaction() as conn:
        _limit(conn, "runs", "started_at", "run", client, now)
        run_id = secrets.token_hex(16)
        conn.execute("INSERT INTO runs (id,game,client,started_at) VALUES (?,?,?,?)", (run_id, game, client, now))
        return {"run": run_id}


def _detail(rules, detail):
    clean = {}
    for key, cap in rules["detail"].items():
        value = (detail or {}).get(key, 0) if isinstance(detail, dict) else 0
        if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= cap:
            raise GameError("Resultado inválido.")
        clean[key] = value
    return clean


def submit(game, run_id, name, token, score, detail=None, client="", now=None):
    """Records a round's score once; returns the player's best and rank."""
    rules, now = _game(game), now or time.time()
    name = clean_name(name)
    if not isinstance(score, int) or isinstance(score, bool) or score < 0:
        raise GameError("Pontuação inválida.")
    if "endings" in rules and (not isinstance(detail, dict) or "ending" not in detail):
        raise GameError("Resultado inválido.")
    detail = _detail(rules, detail)
    if "endings" in rules and score != detail["ending"]:
        raise GameError("Resultado inválido.")
    with _transaction() as conn:
        player = _player(conn, name, token)
        run = conn.execute("SELECT * FROM runs WHERE id=?", (run_id if isinstance(run_id, str) else "",)).fetchone()
        if not run or run["game"] != game or run["client"] != client:
            raise GameError("Partida não encontrada.", 404)
        if run["finished_at"] is not None:
            raise GameError("Essa partida já foi registrada.", 409)
        seconds = now - run["started_at"]
        if not rules["min_seconds"] <= seconds <= rules["max_seconds"]:
            raise GameError("Tempo de partida inválido.", 422)
        if "endings" not in rules and score > min(rules["max_score"], rules["per_second"] * seconds):
            raise GameError("Pontuação impossível para essa partida.", 422)
        _limit(conn, "scores", "created_at", "score", client, now)
        conn.execute("UPDATE runs SET finished_at=? WHERE id=?", (now, run_id))
        conn.execute("""INSERT INTO scores (game,name_key,run_id,score,seconds,detail,client,created_at)
                        VALUES (?,?,?,?,?,?,?,?)""",
                     (game, player["name_key"], run_id, score, round(seconds, 2), json.dumps(detail), client, now))
        if "endings" in rules:
            found = conn.execute("SELECT COUNT(DISTINCT score) FROM scores WHERE game=? AND name_key=?",
                                 (game, player["name_key"])).fetchone()[0]
            rank = 1 + conn.execute("""SELECT COUNT(*) FROM (SELECT name_key, COUNT(DISTINCT score) AS found
                                       FROM scores WHERE game=? GROUP BY name_key) WHERE found>?""",
                                    (game, found)).fetchone()[0]
            return {"score": found, "best": found, "rank": rank, "endings": rules["endings"]}
        best = conn.execute("SELECT MAX(score) FROM scores WHERE game=? AND name_key=?",
                            (game, player["name_key"])).fetchone()[0]
        rank = 1 + conn.execute("""SELECT COUNT(*) FROM (SELECT name_key, MAX(score) AS best FROM scores
                                   WHERE game=? GROUP BY name_key) WHERE best>?""", (game, best)).fetchone()[0]
        return {"score": score, "best": best, "rank": rank}


def leaderboard(game, limit=10):
    """Best score per player, highest first (ties: who got there first)."""
    rules = _game(game)
    limit = max(1, min(LEADERBOARD_MAX, limit))
    if "endings" in rules:
        return _endings_board(game, limit)
    with _transaction(write=False) as conn:
        rows = conn.execute("""
            SELECT p.name, s.score, s.created_at FROM scores s JOIN players p ON p.name_key=s.name_key
            WHERE s.game=? AND s.id=(SELECT s2.id FROM scores s2 WHERE s2.game=s.game AND s2.name_key=s.name_key
                                     ORDER BY s2.score DESC, s2.created_at LIMIT 1)
            ORDER BY s.score DESC, s.created_at LIMIT ?""", (game, limit)).fetchall()
    return {"game": game, "entries": [{"rank": i + 1, "name": row["name"], "score": row["score"]}
                                      for i, row in enumerate(rows)]}


def _endings_board(game, limit):
    """Most distinct endings first; ties go to whoever completed that count first."""
    with _transaction(write=False) as conn:
        rows = conn.execute("""
            SELECT p.name, COUNT(*) AS found, MAX(f.first) AS reached FROM (
                SELECT name_key, score, MIN(created_at) AS first FROM scores WHERE game=? GROUP BY name_key, score
            ) f JOIN players p ON p.name_key=f.name_key
            GROUP BY f.name_key ORDER BY found DESC, reached LIMIT ?""", (game, limit)).fetchall()
    return {"game": game, "entries": [{"rank": i + 1, "name": row["name"], "score": row["found"]}
                                      for i, row in enumerate(rows)]}
