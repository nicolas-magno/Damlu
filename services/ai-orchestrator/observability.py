"""Bounded metadata-only telemetry for the local assistant."""
import json
import hmac
import ipaddress
import logging
import os
import re
import secrets
import time
from math import ceil
from uuid import uuid4

from fastapi.responses import JSONResponse

LOGGER = logging.getLogger("uvicorn.error")
TAG_KEY = secrets.token_bytes(32)


def trusted_gateway(request):
    remote = request.client.host if request.client else ""
    secret = os.getenv("DAMLU_ASSISTANT_PROXY_KEY", "")
    supplied = request.headers.get("x-damlu-proxy-key", "")
    try:
        return bool(secret) and ipaddress.ip_address(remote).is_loopback and hmac.compare_digest(secret.encode(), supplied.encode())
    except ValueError:
        return False


def request_id(request):
    supplied = request.headers.get("x-request-id", "")
    if trusted_gateway(request) and re.fullmatch(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", supplied):
        return supplied
    return str(uuid4())


def client_key(request):
    remote = request.client.host if request.client else "unknown"
    if trusted_gateway(request):
        try:
            remote = str(ipaddress.ip_address(request.headers.get("x-damlu-client-ip", "")))
        except ValueError:
            pass
    return hmac.digest(TAG_KEY, remote.encode(), "sha256").hex()[:16]


class AssistantBodyLimit:
    def __init__(self, app, limit=40_000):
        self.app = app
        self.limit = limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST" or scope["path"] != "/v1/assistant/turn":
            return await self.app(scope, receive, send)
        body = b""
        while True:
            packet = await receive()
            if packet["type"] == "http.disconnect":
                return
            body += packet.get("body", b"")
            if len(body) > self.limit:
                return await JSONResponse({"status": "invalid_input"}, 413)(scope, receive, send)
            if not packet.get("more_body"):
                break

        async def replay():
            nonlocal body
            if body is None:
                return await receive()
            buffered, body = body, None
            return {"type": "http.request", "body": buffered, "more_body": False}

        return await self.app(scope, replay, send)


class AssistantLimiter:
    def __init__(self, limit=24, clock=time.monotonic, max_keys=4096):
        self.limit = limit
        self.clock = clock
        self.max_keys = max_keys
        self.buckets = {}
        self.swept = -1

    def retry_after(self, client):
        now = self.clock()
        bucket, seconds = divmod(now, 60)
        if bucket != self.swept:
            self.swept = bucket
            self.buckets = {key: row for key, row in self.buckets.items() if bucket - row[0] <= 1}
        row = self.buckets.get(client)
        if row is None and len(self.buckets) >= self.max_keys:
            return 60
        last, values, previous = row or (bucket, 0, 0)
        if last != bucket:
            previous, values = (values if last == bucket - 1 else 0), 0
        estimate = values + previous * (1 - seconds / 60)
        if estimate >= self.limit:
            if values >= self.limit:
                return ceil(60 - seconds + 60 * (values - self.limit + 1) / values)
            return max(1, ceil((estimate - self.limit + 1) * 60 / previous))
        self.buckets[client] = (bucket, values + 1, previous)
        return 0


def audit_record(response, status_code, client, elapsed_ms=0, correlation=None):
    answer_status = response.get("status", "unavailable")
    allowed_status = {"ok", "insufficient_evidence", "human_review", "injection_blocked", "clarify", "invalid_input", "unavailable"}
    sources = []
    for source in response.get("sources", [])[:12]:
        if all(isinstance(source.get(key), str) and re.fullmatch(pattern, source[key]) for key, pattern in
               (("documentId", r"[a-z0-9-]{1,45}"), ("version", r"\d+(?:\.\d+)*"), ("item", r"[0-9.\-–]{1,30}"))):
            sources.append({k: source[k] for k in ("documentId", "version", "item")})
        elif re.fullmatch(r"[a-zA-Z0-9.-]{1,70}", source.get("sourceId", "")):
            sources.append({"sourceId":source["sourceId"]})
    corpus = response.get("corpusVersion")
    status = ("rate_limited" if status_code == 429 else "invalid_input" if 400 <= status_code < 429
              else answer_status if answer_status in allowed_status else "unavailable")
    reason = {"rate_limited": "rate_limit", "invalid_input": "invalid_request", "unavailable": "service_unavailable",
              "clarify": "clarification_required", "human_review": "human_review", "injection_blocked": "instruction_override",
              "insufficient_evidence": "partial_evidence" if response.get("claims") else "missing_evidence"}.get(status)
    if status_code == 403:
        reason = "request_denied"
    elif status_code == 413:
        reason = "body_too_large"
    return dict(event="assistant_response", id=str(uuid4()), requestId=correlation or str(uuid4()), route="assistant.turn",
                mode="python", at=int(time.time()*1000), client=client, status=status, httpStatus=status_code,
                elapsedMs=elapsed_ms, reason=reason, sources=sources,
                corpusVersion=corpus if isinstance(corpus, str) and re.fullmatch(r"damlu-policy-[a-z0-9-]{1,50}", corpus) else None)


class AssistantTelemetry:
    def add(self, row):
        LOGGER.info(json.dumps(row, ensure_ascii=False))
