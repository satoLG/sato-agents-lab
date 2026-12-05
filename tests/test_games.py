"""Rankings of the home mini games (ADR 0024): public, but names are owned and
scores must fit the round that produced them."""
import pytest

from hermes_dashboard import games


@pytest.fixture
def board(vm, anonymous, tmp_path, monkeypatch):
    monkeypatch.setattr(games, "DB_PATH", tmp_path / "games.sqlite3")
    clock = {"now": 1_000_000.0}
    monkeypatch.setattr(games.time, "time", lambda: clock["now"])
    anonymous.clock = clock
    return anonymous


def claim(client, name, token=None):
    return client.post("/api/games/player", json={"name": name, **({"token": token} if token else {})})


def play(client, seconds=60, score=900, name="Robô", token=None, detail=None, game="archery"):
    run = client.post(f"/api/games/{game}/runs", json={}).get_json()["run"]
    client.clock["now"] += seconds
    return client.post(f"/api/games/{game}/scores", json={
        "run": run, "name": name, "token": token, "score": score,
        "detail": detail or {"hits": 20, "shots": 30, "best_streak": 6, "bullseyes": 4}})


def test_a_name_belongs_to_whoever_claimed_it_first(board):
    first = claim(board, "  Robô   Azul ")
    assert first.status_code == 200
    token = first.get_json()["token"]
    assert first.get_json()["name"] == "Robô Azul"
    # The same token confirms it; anybody else, in any case, is refused.
    assert claim(board, "robô azul", token).get_json() == {"name": "Robô Azul", "token": token}
    assert claim(board, "ROBÔ AZUL").status_code == 409
    assert claim(board, "Robô Azul", "wrong").status_code == 409


@pytest.mark.parametrize("name", ["ab", "x" * 17, "<script>", "a\u0000b", "  ", 42, None, "-abc"])
def test_names_are_short_and_plain(board, name):
    assert claim(board, name).status_code == 400


def test_a_round_is_scored_once_and_ranked_by_best_score(board):
    a = claim(board, "Alpha").get_json()["token"]
    b = claim(board, "Bravo").get_json()["token"]
    assert play(board, score=900, name="Alpha", token=a).get_json() == {"score": 900, "best": 900, "rank": 1}
    assert play(board, score=1200, name="Bravo", token=b).get_json()["rank"] == 1
    # A worse round keeps the best one.
    assert play(board, score=300, name="Alpha", token=a).get_json() == {"score": 300, "best": 900, "rank": 2}
    board_json = board.get("/api/games/archery/leaderboard").get_json()
    assert board_json["entries"] == [{"rank": 1, "name": "Bravo", "score": 1200}, {"rank": 2, "name": "Alpha", "score": 900}]


def test_scores_need_the_owner_token_and_a_fresh_run(board):
    token = claim(board, "Alpha").get_json()["token"]
    assert play(board, name="Alpha", token="stolen").status_code == 403
    assert play(board, name="Nobody", token=token).status_code == 403
    run = board.post("/api/games/archery/runs", json={}).get_json()["run"]
    board.clock["now"] += 60
    body = {"run": run, "name": "Alpha", "token": token, "score": 10}
    assert board.post("/api/games/archery/scores", json=body).status_code == 200
    assert board.post("/api/games/archery/scores", json=body).status_code == 409
    assert board.post("/api/games/archery/scores", json={**body, "run": "nope"}).status_code == 404


def test_impossible_rounds_are_refused(board):
    token = claim(board, "Alpha").get_json()["token"]
    # Too short, too long, too many points for the time, bad numbers.
    assert play(board, seconds=20, token=token, name="Alpha").status_code == 422
    assert play(board, seconds=2000, token=token, name="Alpha").status_code == 422
    assert play(board, seconds=60, score=60 * 500 + 1, token=token, name="Alpha").status_code == 422
    for score in (-1, 1.5, "10", True):
        assert play(board, score=score, token=token, name="Alpha").status_code == 400
    assert play(board, detail={"hits": 10**6}, token=token, name="Alpha").status_code == 400
    assert board.get("/api/games/archery/leaderboard").get_json()["entries"] == []


def test_unknown_games_and_cross_site_writes_are_refused(board):
    assert board.post("/api/games/chess/runs", json={}).status_code == 404
    assert board.get("/api/games/chess/leaderboard").status_code == 404
    assert board.post("/api/games/archery/runs", json={}, headers={"Origin": "https://evil.example"}).status_code == 400
    assert board.post("/api/games/archery/runs", data="x").status_code == 400


def test_visitors_are_rate_limited_per_ip(board, monkeypatch):
    monkeypatch.setitem(games.LIMITS, "run", 3)
    for _ in range(3):
        assert board.post("/api/games/archery/runs", json={}).status_code == 200
    assert board.post("/api/games/archery/runs", json={}).status_code == 429
    # Another address is not affected.
    assert board.post("/api/games/archery/runs", json={}, environ_base={"REMOTE_ADDR": "10.0.0.9"}).status_code == 200
    board.clock["now"] += games.WINDOW_SECONDS + 1
    assert board.post("/api/games/archery/runs", json={}).status_code == 200


def test_each_game_has_its_own_board_and_rules(board):
    token = claim(board, "Espada").get_json()["token"]
    fight = {"kills": 7, "wave": 3, "hits": 25, "best_combo": 9}
    # A combat round ends when the robot falls, so a short one still counts.
    assert play(board, seconds=12, score=1800, name="Espada", token=token, detail=fight, game="combat").status_code == 200
    assert play(board, seconds=8, score=100, name="Espada", token=token, detail=fight, game="combat").status_code == 422
    # Archery keeps its 55-second minimum, and the boards stay apart.
    assert play(board, seconds=12, score=100, name="Espada", token=token).status_code == 422
    combat = board.get("/api/games/combat/leaderboard").get_json()["entries"]
    assert combat == [{"rank": 1, "name": "Espada", "score": 1800}]
    assert board.get("/api/games/archery/leaderboard").get_json()["entries"] == []


def test_the_story_ranks_by_distinct_endings_found(board):
    def ending(name, token, number, seconds=20):
        return play(board, seconds=seconds, score=number, name=name, token=token, detail={"ending": number}, game="story")

    ana = claim(board, "Leitora").get_json()["token"]
    bia = claim(board, "Leitor2").get_json()["token"]
    assert ending("Leitora", ana, 3).get_json() == {"score": 1, "best": 1, "rank": 1, "endings": 8}
    # The same ending again counts once; a new one adds to the collection.
    assert ending("Leitora", ana, 3).get_json()["score"] == 1
    assert ending("Leitora", ana, 6).get_json()["score"] == 2
    assert ending("Leitor2", bia, 0).get_json() == {"score": 1, "best": 1, "rank": 2, "endings": 8}
    assert ending("Leitor2", bia, 5).get_json()["rank"] == 1  # tied at 2: who got there first
    board_entries = board.get("/api/games/story/leaderboard").get_json()["entries"]
    assert board_entries == [{"rank": 1, "name": "Leitora", "score": 2}, {"rank": 2, "name": "Leitor2", "score": 2}]
    # An ending number must exist and match the score; reading takes a moment.
    assert ending("Leitora", ana, 8).status_code == 400
    assert play(board, seconds=20, score=2, name="Leitora", token=ana, detail={"ending": 1}, game="story").status_code == 400
    assert play(board, seconds=20, score=1, name="Leitora", token=ana, detail={}, game="story").status_code == 400
    assert ending("Leitora", ana, 1, seconds=1).status_code == 422
