"""Bounded metadata-only telemetry for the local assistant."""
import json
import hmac
import ipaddress
import logging
import os
import re
import secrets
import time
from collections import defaultdict, OrderedDict
from math import ceil

LOGGER = logging.getLogger("uvicorn.error")
TAG_KEY = secrets.token_bytes(32)


def client_key(request):
    remote = request.client.host if request.client else "unknown"
    secret = os.getenv("DAMLU_ASSISTANT_PROXY_KEY", "")
    supplied = request.headers.get("x-damlu-proxy-key", "")
    try:
        if secret and ipaddress.ip_address(remote).is_loopback and hmac.compare_digest(secret.encode(), supplied.encode()):
            remote = str(ipaddress.ip_address(request.headers.get("x-damlu-client-ip", "")))
    except ValueError:
        pass
    return hmac.digest(TAG_KEY, remote.encode(), "sha256").hex()[:16]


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


def audit_record(response, status_code, client, elapsed_ms=None):
    answer_status = response.get("status", "unavailable")
    allowed_status = {"ok", "insufficient_evidence", "human_review", "injection_blocked"}
    sources = []
    for source in response.get("sources", [])[:12]:
        if all(isinstance(source.get(key), str) and re.fullmatch(pattern, source[key]) for key, pattern in
               (("documentId", r"[a-z0-9-]{1,45}"), ("version", r"\d+(?:\.\d+)*"), ("item", r"[0-9.\-–]{1,30}"))):
            sources.append({k: source[k] for k in ("documentId", "version", "item")})
    row = dict(event="assistant_response", mode="python", at=int(time.time()*1000), client=client,
               status=answer_status if answer_status in allowed_status else "unavailable", httpStatus=status_code, sources=sources)
    if elapsed_ms is not None:
        row["elapsedMs"] = elapsed_ms
    return row


def triage_logs(records, now):
    counts = defaultdict(lambda: dict(abstentions=0, injections=0, limits=0))
    for record in records:
        if not isinstance(record.get("at"), (float, int)) or not now - 300_000 <= record["at"] <= now:
            continue
        client = record.get("client", "")
        if not isinstance(client, str) or not re.fullmatch(r"[a-f0-9]{16}", client):
            continue
        count = counts[client]
        count["abstentions"] += record.get("status") in ("insufficient_evidence", "human_review")
        count["injections"] += record.get("status") == "injection_blocked"
        count["limits"] += record.get("httpStatus") == 429
    alerts = []
    for client, count in counts.items():
        reasons = [message for key, limit, message in (
            ("abstentions", 3, "abstenções repetidas"),
            ("injections", 2, "tentativas repetidas de alterar instruções"),
            ("limits", 3, "limites HTTP 429 recorrentes"),
        ) if count[key] >= limit]
        if reasons:
            alerts.append(dict(event="incident_alert", at=now, client=client, **count,
                               message="Revisar atividade recente: " + ", ".join(reasons) + "."))
    return alerts


class AssistantTelemetry:
    def __init__(self):
        self.clients = OrderedDict()

    def add(self, row):
        LOGGER.info(json.dumps(row, ensure_ascii=False))
        now = row["at"]
        records, until = self.clients.pop(row["client"], ([], 0))
        self.clients[row["client"]] = (records, until)
        if len(self.clients) > 4096:
            self.clients.popitem(last=False)
        if until > now or (row["httpStatus"] != 429 and
                           row["status"] not in ("insufficient_evidence", "human_review", "injection_blocked")):
            return
        records = ([record for record in records if now - record["at"] <= 300_000] + [row])[-16:]
        alerts = triage_logs(records, now)
        self.clients[row["client"]] = (records, now + 300_000 if alerts else 0)
        for alert in alerts:
            LOGGER.warning(json.dumps(alert, ensure_ascii=False))
