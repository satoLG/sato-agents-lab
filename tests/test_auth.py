"""Login do dono e sessão do chat."""
from hermes_dashboard import auth


def test_repeated_login_renews_the_session(client, site_login):
    again = client.post("/api/lab/hermes-chat/login", json={"password": site_login})
    assert again.status_code == 200 and again.get_json()["csrf"] != client.csrf


def test_failed_login_is_logged_without_the_password(anonymous, caplog):
    caplog.set_level("WARNING", logger="hermes_dashboard.auth")
    response = anonymous.post("/api/lab/hermes-chat/login", json={"password": "senha-secreta-errada"})
    assert response.status_code == 401
    assert "login falhou" in caplog.text
    assert "senha-secreta-errada" not in caplog.text


def test_login_rate_limit_is_kept(anonymous):
    for _ in range(auth.MAX_LOGIN_ATTEMPTS):
        assert anonymous.post("/api/lab/hermes-chat/login", json={"password": "x"}).status_code == 401
    assert anonymous.post("/api/lab/hermes-chat/login", json={"password": "x"}).status_code == 429
    assert auth.MAX_LOGIN_ATTEMPTS == 12 and auth.LOGIN_WINDOW_SECONDS == 900


def test_session_cookie_flags_follow_configure(monkeypatch):
    from flask import Flask
    monkeypatch.setattr(auth, "PASSWORD_HASH", "hash")
    monkeypatch.setattr(auth, "SESSION_SECRET", "segredo")
    probe = Flask("probe")
    auth.configure(probe)
    assert probe.config["SESSION_COOKIE_HTTPONLY"] is True
    assert probe.config["SESSION_COOKIE_SECURE"] is True
    assert probe.config["SESSION_COOKIE_SAMESITE"] == "Strict"

