"""Página principal do site: o chat público do Sato Agent.

Aqui ficam só as rotas; a lógica mora no pacote hermes_dashboard/.
Rodar com: python3 app.py  (ou gunicorn app:app)
"""
import hashlib
import os
from pathlib import Path

from flask import Flask, Response, abort, jsonify, render_template, request

from hermes_dashboard import auth, web_chat, sato_agent, mimic, games, public_profile

app = Flask(__name__)


def _icon(name, label=None):
    """Ícone do sprite Lucide (ADR 0011). Decorativo por padrão; com `label` vira imagem com nome."""
    from flask import url_for
    from markupsafe import Markup, escape
    href = f"{url_for('static', filename='icons/lucide.svg')}#{escape(name)}"
    role = f' role="img" aria-label="{escape(label)}"' if label else ' aria-hidden="true"'
    return Markup(f'<svg class="i" viewBox="0 0 24 24"{role}><use href="{href}"/></svg>')


app.jinja_env.globals["icon"] = _icon
web_chat.configure(app)

# A version in the path also versions relative ES-module imports and assets.
# Reusing an unversioned module can pair cached JavaScript with today's HTML.
_static_root = Path(app.static_folder)
_asset_files = sorted(path for path in _static_root.rglob('*') if path.is_file())
_asset_digest = hashlib.sha256()
for _path in [Path(app.root_path) / 'templates/home.html', *_asset_files]:
    _asset_digest.update(str(_path.relative_to(app.root_path)).replace('\\', '/').encode())
    _asset_digest.update(b'\0')
    _asset_digest.update(_path.read_bytes())
ASSET_VERSION = _asset_digest.hexdigest()[:16]
app.config["ASSET_VERSION"] = ASSET_VERSION

@app.after_request
def add_header(response):
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "-1"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.errorhandler(Exception)
def handle_unexpected(error):
    """Erro inesperado vira uma resposta curta; o detalhe fica só no log."""
    from werkzeug.exceptions import HTTPException
    if isinstance(error, HTTPException):
        return error
    app.logger.exception("erro nao tratado em %s", request.path)
    if request.path.startswith("/api/"):
        return jsonify({"error": "Serviço indisponível. Tente novamente."}), 500
    return Response("Algo deu errado. Tente novamente.", status=500, mimetype="text/plain")


# --- companion ---

@app.route("/")
def home():
    p = public_profile.profile()
    return render_template("home.html", asset_version=ASSET_VERSION, site=public_profile.SITE,
                           description=public_profile.description(p), json_ld=public_profile.json_ld(p),
                           p=p, role_line=public_profile.role_line(p), links=public_profile.links(p),
                           when=public_profile.when)


# --- perfil público para buscadores e agentes de IA (ADR 0028) ---

def _text(body, mimetype):
    response = Response(body, mimetype=mimetype)
    response.headers["Cache-Control"] = "public, max-age=3600"
    return response


@app.route("/llms.txt")
def llms_txt():
    return _text(public_profile.llms_txt(), "text/markdown")


@app.route("/llms-full.txt")
def llms_full_txt():
    return _text(public_profile.llms_full_txt(), "text/markdown")


@app.route("/robots.txt")
def robots_txt():
    return _text(public_profile.ROBOTS, "text/plain")


@app.route("/sitemap.xml")
def sitemap_xml():
    return _text(public_profile.sitemap(public_profile.profile().get("updated")), "application/xml")


# --- ícones (ADR 0052) ---

@app.route("/favicon.ico")
@app.route("/apple-touch-icon.png")
def root_icon():
    """Navegadores e apps pedem estes na raiz, sem ler o HTML."""
    return app.send_static_file("icons/site" + request.path)


@app.route("/site.webmanifest")
def web_manifest():
    icons = [("icon-192.png", "192x192", "any"), ("icon-512.png", "512x512", "any"),
             ("icon-maskable-512.png", "512x512", "maskable")]
    response = jsonify({
        "name": "Sato Agents", "short_name": "Sato Agents", "lang": "pt-BR",
        "start_url": "/", "display": "browser",
        "background_color": "#5b97ad", "theme_color": "#5b97ad",
        "icons": [{"src": f"/static/icons/site/{name}", "sizes": sizes, "type": "image/png", "purpose": purpose}
                  for name, sizes, purpose in icons]})
    response.mimetype = "application/manifest+json"
    return response


# --- assets e chat ---

@app.route("/assets/<version>/<path:filename>")
def versioned_asset(version, filename):
    if version != ASSET_VERSION:
        abort(404)
    return app.send_static_file(filename)


@app.get("/api/lab/hermes-chat/stream")
def api_hermes_chat_stream():
    return web_chat.stream()


# --- minigames e sugestões ---

def _game_call(action):
    """Rankings are written by visitors: same-site JSON only, errors as plain messages."""
    if request.method == "POST" and (not auth.origin_ok() or not request.is_json):
        return jsonify({"error": "Requisição inválida."}), 400
    try:
        return jsonify(action(request.get_json(silent=True) or {}))
    except games.GameError as error:
        return jsonify({"error": str(error)}), error.status


@app.post("/api/games/player")
def api_game_player():
    return _game_call(lambda body: games.claim(body.get("name"), body.get("token"), client=auth.client_key()))


@app.post("/api/games/<game>/runs")
def api_game_run(game):
    return _game_call(lambda body: games.start(game, client=auth.client_key()))


@app.post("/api/games/<game>/scores")
def api_game_score(game):
    return _game_call(lambda body: games.submit(game, body.get("run"), body.get("name"), body.get("token"),
                                                body.get("score"), body.get("detail"), client=auth.client_key()))


@app.get("/api/games/<game>/leaderboard")
def api_game_leaderboard(game):
    return _game_call(lambda body: games.leaderboard(game, request.args.get("limit", 10, type=int)))


@app.get("/api/sato-agent/suggestions")
def api_sato_agent_suggestions():
    return jsonify(sato_agent.suggestions('en' if request.args.get('lang') == 'en' else 'pt'))


@app.get("/api/sato-agent/mimic/tools")
def api_sato_mimic_tools():
    return jsonify(mimic.CAPABILITIES)


@app.post("/api/lab/hermes-chat/jobs/<job_id>/mimic-result")
def api_sato_mimic_result(job_id):
    return web_chat.mimic_result(job_id)


@app.get("/api/lab/hermes-chat/session")
def api_hermes_chat_session():
    return web_chat.session_status()


@app.post("/api/lab/hermes-chat/login")
def api_hermes_chat_login():
    return web_chat.login()


@app.post("/api/lab/hermes-chat/jobs")
def api_hermes_chat_submit():
    return web_chat.submit()


@app.get("/api/lab/hermes-chat/jobs/<job_id>")
def api_hermes_chat_job(job_id):
    return web_chat.job(job_id)


@app.get("/api/lab/hermes-chat/history")
def api_hermes_chat_history():
    return web_chat.history()


@app.get("/api/lab/hermes-chat/conversations")
def api_hermes_chat_conversations():
    return web_chat.conversations()


web_chat.start_worker()


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", 8080)))
