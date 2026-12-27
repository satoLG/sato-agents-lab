"""Base vetorial: leitura do catálogo e busca semântica nos repositórios."""
from . import config
import json

TABLE = "github_docs"
_EMBED_MODEL = None


def sync_status():
    path = config.HERMES_HOME / "rag_commit_state" / "sync.json"
    try:
        state = json.loads(path.read_text())
        return {"last_full_coverage_confirmed": bool(state.get("complete")),
                "last_completed_sync_started_at": state.get("completed_at"),
                "repository_count": len(state.get("coverage", {})),
                "branch_count": len(state.get("heads", {})),
                "scope": "all accessible owned repositories, including forks; all branches; all dates and authors"}
    except (OSError, ValueError):
        return {"last_full_coverage_confirmed": False,
                "detail": "Historical sync has not produced a completed checkpoint yet"}


def _get_embed_model():
    global _EMBED_MODEL
    if _EMBED_MODEL is None:
        from fastembed import TextEmbedding
        _EMBED_MODEL = TextEmbedding(
            model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
            max_length=512,
        )
    return _EMBED_MODEL


def _open_table():
    """Abre a tabela do lancedb. Levanta RuntimeError com motivo legivel."""
    if not config.RAG_PATH.exists():
        raise RuntimeError(f"base vetorial nao encontrada em {config.RAG_PATH}")
    try:
        import lancedb
    except ImportError as e:
        raise RuntimeError("lancedb nao instalado") from e
    db = lancedb.connect(str(config.RAG_PATH))
    tables = db.list_tables()
    table_list = tables.tables if hasattr(tables, "tables") else tables
    if TABLE not in table_list:
        raise RuntimeError(f"tabela {TABLE} nao existe na base vetorial")
    return db.open_table(TABLE)


def _records(df, preview=200):
    """DataFrame do lancedb -> lista de dicts, sem o vetor (que e enorme)."""
    keep = [c for c in ("id", "title", "repo", "type", "state", "url", "category",
                        "parent_id", "number", "author", "created_at", "updated")
            if c in df.columns]
    out = []
    for _, row in df.iterrows():
        item = {k: (None if _isnan(row[k]) else row[k]) for k in keep}
        content = row["content"] if "content" in df.columns else ""
        content = "" if _isnan(content) else str(content)
        item["size"] = len(content)
        item["preview"] = content[:preview]
        if item.get("type") == "repository_metadata":
            try:
                metadata = json.loads(content)
                if isinstance(metadata, dict):
                    item["repository_metadata"] = metadata
            except ValueError:
                pass
        if "_distance" in df.columns and not _isnan(row["_distance"]):
            item["distance"] = float(row["_distance"])
        out.append(item)
    return out


def _isnan(v):
    try:
        return v != v  # NaN e o unico valor diferente de si mesmo
    except Exception:
        return False


def documents(preview=200):
    tbl = _open_table()
    df = tbl.to_pandas()
    return _records(df, preview)


def _describe_failure(e):
    """Mensagem legivel para qualquer falha da base vetorial.

    lancedb/pyarrow/pandas levantam de tudo (ImportError, OSError, KeyError,
    ValueError, ate MemoryError numa tabela grande). Nenhuma dessas pode virar
    500: a aba mostra o motivo e as outras seis seguem funcionando.
    """
    if isinstance(e, RuntimeError):
        return str(e)
    return f"falha ao ler a base vetorial ({type(e).__name__}): {e}"


def catalog(preview=200):
    """Lista completa + contagens por repo e por tipo."""
    try:
        docs = documents(preview=preview)
    except Exception as e:
        return {"docs": [], "by_repo": {}, "by_type": {}, "total": 0,
                "error": _describe_failure(e)}
    by_repo, by_type = {}, {}
    for d in docs:
        repo = d.get("repo") or "sem repo"
        kind = d.get("type") or "doc"
        entry = by_repo.setdefault(repo, {"repo": repo, "count": 0, "types": {}})
        entry["count"] += 1
        entry["types"][kind] = entry["types"].get(kind, 0) + 1
        by_type[kind] = by_type.get(kind, 0) + 1
    return {
        "docs": docs,
        "by_repo": sorted(by_repo.values(), key=lambda r: -r["count"]),
        "by_type": by_type,
        "total": len(docs),
        "sync": sync_status(),
    }


def search(query_text, limit=12):
    """Busca semantica. Levanta RuntimeError com motivo legivel."""
    if not query_text:
        return []
    tbl = _open_table()
    model = _get_embed_model()
    raw = next(iter(model.embed([query_text[:4000]])))
    # o fastembed devolve ndarray, mas nem toda versao/backend devolve - aceitar
    # os dois evita um AttributeError no meio da busca
    vector = raw.tolist() if hasattr(raw, "tolist") else list(raw)
    df = tbl.search(vector).limit(limit).to_pandas()
    return _records(df, preview=400)
