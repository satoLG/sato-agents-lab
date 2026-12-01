"""Imagem de perfil de quem aparece no histórico dos cards (sato, hermes, claude, github-sync).

Cada autor tem um padrão em `static/avatars/`. O Sato pode trocar por uma foto (PNG, JPEG ou WebP, até
2 MB) na página Ajustes; o arquivo fica ao lado do banco, em `kanbagent-avatars/<autor>.<ext>`. SVG não
é aceito no upload: pode carregar script.
"""
from pathlib import Path

from . import kanbagent as kb

MAX_SIZE = 2 * 1024 * 1024
STATIC = Path(__file__).resolve().parent.parent / "static"
DEFAULTS = {"sato": "avatars/sato.png",   # a cabeça 3D parada (tools/render_avatars.cjs)
             "hermes": "avatars/hermes.png",   # o Líder: robô de carcaça preta e olhos vermelhos
            "claude": "avatars/claude.svg", "github-sync": "avatars/github-sync.svg",
            # o time (ADR 0014): o robô da home nas cores do agente (imagem parada; a página Time anima em 3D)
            "requisitos": "avatars/requisitos.png", "planejador": "avatars/planejador.png",
            "programador": "avatars/programador.png", "revisor": "avatars/revisor.png",
            "vendedor": "avatars/vendedor.png"}
NAMES = {"sato": "Sato", "hermes": "Líder (núcleo do Hermes)", "claude": "Claude (antes do time)",
         "github-sync": "GitHub (sync)", "requisitos": "Mapeador", "planejador": "Planejador",
         "programador": "Programador", "revisor": "Revisor", "vendedor": "Vendedor"}
# Na página Ajustes: só quem ainda age. "claude" (o executor de antes do time) segue em DEFAULTS
# porque aparece nos eventos antigos, mas não tem mais o que trocar.
SETTINGS = ("sato", "hermes", "requisitos", "planejador", "programador", "revisor", "vendedor", "github-sync")
SATO_3D = {"slug": "sato", "cor": "#5b6fd8", "led": ""}   # o Sato no palco 3D (static/js/sato-head.js)
TYPES = {"png": "image/png", "jpg": "image/jpeg", "webp": "image/webp", "svg": "image/svg+xml"}


def _dir():
    return kb.DB_PATH.parent / "kanbagent-avatars"   # ao lado do banco (os testes trocam o DB_PATH)


def _check(author):
    if author not in DEFAULTS:
        raise kb.NotFound(f"autor desconhecido: {author}")


def sniff(data):
    """Extensão pelo conteúdo, não pelo nome do arquivo."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


def custom(author):
    _check(author)
    for ext in ("png", "jpg", "webp"):
        path = _dir() / f"{author}.{ext}"
        if path.is_file():
            return path
    return None


def path(author):
    """(arquivo, mimetype) da imagem atual: a enviada ou a padrão."""
    found = custom(author)
    if found is None:
        found = STATIC / DEFAULTS[author]
    return found, TYPES[found.suffix[1:]]


def version(author):
    """Muda quando a imagem muda, para a URL furar o cache."""
    found = custom(author)
    if found:
        return int(found.stat().st_mtime)
    return sum(DEFAULTS[author].encode()) % 1000   # padrão novo (ex.: .svg → .png) também fura o cache


def save(author, data):
    _check(author)
    if not data:
        raise ValueError("Escolha uma imagem.")
    if len(data) > MAX_SIZE:
        raise ValueError("A imagem passa de 2 MB.")
    ext = sniff(data)
    if ext is None:
        raise ValueError("Use PNG, JPEG ou WebP.")
    folder = _dir()
    folder.mkdir(parents=True, exist_ok=True)
    reset(author)
    (folder / f"{author}.{ext}").write_bytes(data)


def reset(author):
    """Volta para a imagem padrão."""
    while (found := custom(author)) is not None:
        found.unlink()
