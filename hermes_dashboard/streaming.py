"""Resposta SSE do chat."""
from flask import Response


def response(messages):
    return Response(messages, mimetype="text/event-stream", headers={
        "X-Accel-Buffering": "no", "Cache-Control": "no-store",
    })
