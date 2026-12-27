"""O site é só a página principal com o chat; nenhuma rota pública responde 500."""
import pytest

from conftest import ROUTES


@pytest.mark.parametrize("route", ROUTES)
def test_public_route_answers(anonymous, route):
    assert anonymous.get(route).status_code == 200


@pytest.mark.parametrize("route", [
    "/dashboard", "/kanbagent", "/fluxos", "/login", "/logout", "/api/stats", "/api/memory",
    "/api/rag/list", "/api/lab/state", "/api/lab/chat", "/api/cronjobs", "/api/vmstats",
])
def test_removed_pages_are_gone(client, route):
    assert client.get(route).status_code == 404


def test_unexpected_error_does_not_leak_details(anonymous, monkeypatch):
    from hermes_dashboard import public_profile

    def boom():
        raise RuntimeError("/home/segredo")
    monkeypatch.setattr(public_profile, "profile", boom)
    response = anonymous.get("/")
    assert response.status_code == 500
    assert "segredo" not in response.get_data(as_text=True)
