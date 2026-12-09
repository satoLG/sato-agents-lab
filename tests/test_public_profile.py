"""Perfil público para buscadores e agentes de IA (ADR 0028)."""
import json
import re

from test_knowledge import career, install

PUBLIC = ("/sobre", "/llms.txt", "/llms-full.txt", "/robots.txt", "/sitemap.xml")


def _json_ld(html):
    return json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S).group(1))


def test_public_files_open_without_login_and_even_without_career(anonymous):
    for path in PUBLIC:
        response = anonymous.get(path)
        assert response.status_code == 200, path
    assert anonymous.get("/llms.txt").mimetype == "text/markdown"
    assert "Sitemap: https://satoagents.dev.br/sitemap.xml" in anonymous.get("/robots.txt").get_data(as_text=True)
    assert "Disallow: /kanbagent" in anonymous.get("/robots.txt").get_data(as_text=True)
    assert "<loc>https://satoagents.dev.br/sobre</loc>" in anonymous.get("/sitemap.xml").get_data(as_text=True)


def test_profile_pages_carry_public_career_and_never_private_data(anonymous):
    install(career())
    pages = {path: anonymous.get(path).get_data(as_text=True) for path in ("/", "/sobre", "/llms.txt", "/llms-full.txt")}
    for path, body in pages.items():
        assert "Pessoa Teste" in body, path
        for private in ("2000-01-01", "0000-0000", "a@b.c", "Não invente", "promoção"):
            assert private not in body, (path, private)
    full = pages["/llms-full.txt"]
    assert "Dev II, Empresa (2022-01 – atual)" in full and "Feito pelo Léo: Back-end" in full
    assert "Motor" not in full  # o que outras pessoas fizeram não vira mérito do Léo
    assert "Certificado, Curso" in full and "atualizada em 2026-01-02" in full
    assert "[Perfil completo](https://satoagents.dev.br/llms-full.txt)" in pages["/llms.txt"]
    sobre = pages["/sobre"]
    assert "<h1>Pessoa Teste</h1>" in sobre and 'rel="me"' in sobre
    person = _json_ld(sobre)["mainEntity"]
    assert person["@type"] == "Person" and person["jobTitle"] == "Dev II"
    assert person["sameAs"] == ["https://github.com/exemplo"] and person["worksFor"]["name"] == "Empresa"
    home = pages["/"]
    assert '<link rel="author" href="/sobre">' in home and 'rel="alternate" type="text/markdown" href="/llms.txt"' in home
    assert _json_ld(home)["mainEntity"]["name"] == "Pessoa Teste"
    assert 'name="description" content="Pessoa Teste: Dev II, Empresa, Cidade/UF.' in home
