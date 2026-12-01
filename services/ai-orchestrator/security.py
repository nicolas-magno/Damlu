"""In-process request limits and deterministic incident triage."""
import json
import logging
import math
import time
from collections import Counter
from threading import Lock

logger = logging.getLogger("uvicorn.error.damlu.security")
logger.setLevel(logging.INFO)


def audit(event, **fields):
    logger.info(json.dumps({"event": event, **fields}, ensure_ascii=False))


class SlidingWindow:
    def __init__(self, limit, seconds=60, max_clients=4096, clock=time.monotonic):
        self.limit = limit
        self.seconds = seconds
        self.max_clients = max_clients
        self.clock = clock
        self.clients = {}
        self.last_sweep = -math.inf
        self.lock = Lock()

    def check(self, ip):
        with self.lock:
            now = self.clock()
            window = int(now // self.seconds)
            if now - self.last_sweep >= self.seconds:
                self.clients = {key: record for key, record in self.clients.items()
                                if record[0] >= window - 1}
                self.last_sweep = now
            if ip not in self.clients and len(self.clients) >= self.max_clients:
                return self.seconds
            old_window, current, previous = self.clients.get(ip, (window, 0, 0))
            if old_window != window:
                current, previous = 0, current if old_window == window - 1 else 0
            remaining = 1 - (now % self.seconds / self.seconds)
            if current + previous * remaining + 1 > self.limit:
                capacity = self.limit - current - 1
                wait = (remaining + 1 / self.limit if capacity < 0
                        else remaining - capacity / previous)
                return max(1, math.ceil(self.seconds * wait))
            self.clients[ip] = (window, current + 1, previous)
            return 0


class IncidentTriage:
    events = {
        "insufficient_evidence": ("abstention", 3, "Abstenções repetidas do assistente."),
        "human_review": ("abstention", 3, "Revisões humanas repetidas."),
        "injection_attempt": ("prompt_injection", 2, "Tentativas repetidas de manipular as instruções."),
        429: ("rate_limit", 2, "Limites de requisição atingidos repetidamente."),
    }

    def __init__(self):
        self.window = None
        self.counts = Counter()
        self.lock = Lock()

    def record(self, status):
        if status not in self.events:
            return
        kind, threshold, message = self.events[status]
        with self.lock:
            window = int(time.monotonic() // 60)
            if window != self.window:
                self.counts.clear()
                self.window = window
            self.counts[kind] += 1
            if self.counts[kind] == threshold:
                audit("incident_alert", kind=kind, count=threshold, message=message)
