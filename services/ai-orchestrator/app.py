"""Local read-only assistant. Only public fixtures are available to tools."""
import asyncio
import json
import os
import secrets
import sqlite3
import threading
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Literal, TypedDict
from uuid import uuid4

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from langsmith import tracing_context
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator
from policy import answer, tokens
from observability import AssistantBodyLimit, AssistantLimiter, AssistantTelemetry, audit_record, client_key, request_id, trusted_gateway

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")

class Preview(Strict):
    to: str = Field(pattern=r"^0x[0-9a-fA-F]{40}$")
    data: str = Field(pattern=r"^0x[0-9a-fA-F]*$", max_length=8194)

class KycChecklist(Strict):
    form: bool = Field(strict=True)
    address: bool = Field(strict=True)
    funds: bool = Field(strict=True)


class Turn(Strict):
    question: str = Field(min_length=1, max_length=500)
    screen: str = Field(max_length=40)
    locale: Literal["pt","en"] = "pt"
    asOf: date = Field(default_factory=date.today)
    concept: Literal["cota","token","wallet","record","risk"] = "cota"
    audience: Literal["adult","teen","parent"] = "adult"
    exercise: bool = Field(False, strict=True)
    observations: list[StrictBool] = Field(default_factory=list, max_length=20)
    profile: Literal["ana","bruno","clara"] | None = None
    period: str | None = Field(None, pattern=r"^20\d\d-(0[1-9]|1[0-2])$")
    preview: Preview | None = None
    kycChecklist: KycChecklist | None = None
    requestReview: bool = Field(False, strict=True)

    @field_validator("question")
    @classmethod
    def question_has_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Pergunta vazia")
        return value

    @field_validator("asOf", mode="before")
    @classmethod
    def calendar_date(cls, value):
        if isinstance(value, str):
            parsed = date.fromisoformat(value)
            if parsed.isoformat() == value:
                return parsed
        raise ValueError("Data inválida")


class State(TypedDict, total=False):
    turn: Turn
    route: Literal["education", "document", "compliance", "portfolio", "web3", "trust", "incident", "clarify"]
    response: dict

def abstain(text, status="insufficient_evidence"):
    return dict(status=status, claims=[], sources=[], abstention=text)

SCREENS = dict(education="education", onboarding="document", succession="document",
               compliance="compliance", statement="portfolio", token="web3", market="web3",
               trust="trust", incident="incident")

def supervisor(s):
    t = s["turn"]
    route = SCREENS.get(t.screen, "clarify")
    if route in {"education","clarify"} and not t.exercise and tokens(t.question) & {"carencia","regulamento","regulation","tributacao","imposto","resgatar","resgate"}:
        route = "compliance"
    return {"route":route}

QUESTIONS = dict(cota="Se o fundo perder valor, o que acontece à sua fração?",
                 token="Que documento define o direito representado pelo token?",
                 wallet="Quem pode assinar com a chave da carteira?",
                 record="O que o histórico de transferências permite conferir?",
                 risk="O que acontece se dois ativos caírem juntos?")
ANALOGIES = {"adult":["compra em grupo","ingresso digital","chave de casa","recibo","fontes de renda"],
             "teen":["pizza dividida","bilhete de jogo","senha do jogo","placar de partidas","equipes diferentes"],
             "parent":["compra compartilhada","bilhete de passeio","chave da família","histórico de entregas","orçamento familiar"]}

# Distinct ideas required by each open-ended exercise. An unsupported or
# ambiguous response is a prompt for another question, never a financial score.
RUBRIC = {
    "cota": ("parte fatia fracao participacao portion part fraction", "fundo estrutura fund structure", "perda perder risco loss lose risk"),
    "token": ("token digital", "registro direito record right", "documento documentos regras documents rules"),
    "wallet": ("carteira chave wallet key", "assinar assina assinatura sign access acesso", "proteger protegeria conferir protect check"),
    "record": ("registro rede blockchain record network", "transferencia emissao evento transfer event", "documentos conferir qualidade documents check quality"),
    "risk": ("ativo cambio perda asset currency loss", "diversificar diversificacao concentracao diversify concentration", "cair perder risco lose fall risk"),
}

def observation(concept, text):
    words = tokens(text)
    groups = RUBRIC[concept]
    hits = [bool(words & tokens(group)) for group in groups]
    if concept in ("cota","risk") and words & {"nao","not","no"} and words & {"garante","garantia","guarantee","guaranteed"}:
        hits[-1] = True
    if ("garante lucro" in text.lower() and "não garante lucro" not in text.lower()) or "sem risco" in text.lower():
        return False
    return all(hits)

def tutor(s):
    t = s["turn"]
    mastery = 0.25
    history = list(t.observations)
    if t.exercise:
        history.append(observation(t.concept,t.question))
    for correct in history:
        hit, guess = (0.9, 0.2) if correct else (0.1, 0.8)
        posterior = mastery * hit / (mastery * hit + (1-mastery)*guess)
        mastery = posterior + (1-posterior)*0.12
    analogy = ANALOGIES[t.audience][list(QUESTIONS).index(t.concept)]
    claim = ("Explique usando outro exemplo. " if mastery > .8 else f"Pense em {analogy}. ") + QUESTIONS[t.concept]
    return {"response":dict(status="ok", claims=[claim], sources=[{"sourceId":"lesson:"+t.concept}],
                            mastery=mastery, observed=history[-1] if history else None, concept=t.concept)}

async def fixture(name, payload):
    port = int(os.getenv("DAMLU_CORE_PORT", "4173"))
    async with httpx.AsyncClient(trust_env=False, timeout=2) as client:
        r = await client.post(f"http://127.0.0.1:{port}/api/fixtures/{name}", json=payload)
        return r.json() if r.status_code == 200 else None

async def specialist(s):
    t, route = s["turn"], s["route"]
    response = abstain("Qual tela ou exemplo fictício você quer consultar?")
    if route == "compliance":
        response = answer(t.question, t.asOf if "asOf" in t.model_fields_set else None, t.locale,
                          t.kycChecklist.model_dump() if t.kycChecklist else None)
    elif route == "portfolio" and t.profile and t.period:
        result = await fixture("statement", t.model_dump(include={"profile","period","question","locale"}))
        if result:
            response = dict(status="ok", claims=[result["text"]], sources=[{"sourceId":x} for x in result["sources"]],
                            period=result["period"], currency=result["currency"], valueCents=result["valueCents"],
                            sourceId=result["sourceId"])
    elif route in ("trust","web3") and t.preview:
        result = await fixture("decode", t.preview.model_dump())
        if result and result["sourceId"]:
            response = dict(status="ok", claims=[f"Chamada {result['functionName']}. Risco: {result['risk']}."],
                            sources=[{"sourceId":result["sourceId"]}], preview=result)
        elif result:
            response = {**abstain("Não foi possível confirmar o destino ou decodificar a chamada com a ABI. Revise os dados antes de autorizar."),
                        "preview": result}
    elif route == "incident":
        response = abstain("Encaminhe as evidências ao operador autorizado.", "human_review")
    return {"response":response}

def review(s):
    decision = interrupt({"case":s["turn"].screen})
    return {"response":dict(status="ok", claims=["Revisão humana registrada: " + decision], sources=[])}

def build(checkpointer=None):
    flow = StateGraph(State)
    flow.add_node("supervisor", supervisor)
    gate = StateGraph(State)
    gate.add_node("review", review)
    gate.add_edge(START,"review")
    gate.add_edge("review",END)
    flow.add_node("document",gate.compile())
    flow.add_node("education",tutor)
    for name in ("portfolio","compliance","trust","web3","incident","clarify"):
        flow.add_node(name,specialist)
    flow.add_edge(START,"supervisor")
    routes = set(SCREENS.values()) | {"clarify"}
    flow.add_conditional_edges("supervisor",lambda s:s["route"],{r:r for r in routes})
    for r in routes:
        flow.add_edge(r,END)
    return flow.compile(checkpointer=checkpointer)

DEFAULT_RULE_VERSIONS = {
    "onboarding": "politica-kyc@1.0",
    "succession": "sucessao-regras@1.0",
    "compliance": "regulamento-v2@2.0",
}

ROLE_DIRECTORY = {
    "analista@damlu.example": {"role": "analyst", "review_domains": {"onboarding", "succession"}},
    "revisor@damlu.example": {"role": "analyst", "review_domains": {"onboarding", "succession"}},
    "compliance@damlu.example": {"role": "compliance", "review_domains": {"onboarding", "succession", "compliance"}},
    "assessor-a@damlu.example": {"role": "advisor", "review_domains": set()},
    "assessor-b@damlu.example": {"role": "advisor", "review_domains": set()},
    "gestor@damlu.example": {"role": "manager", "review_domains": set()},
}


def derive_actor_context(identity: str):
    normalized = (identity or "").strip().lower()
    entry = ROLE_DIRECTORY.get(normalized)
    if entry:
        return {
            "actor": normalized,
            "role": entry["role"],
            "review_domains": set(entry["review_domains"]),
        }
    return {
        "actor": normalized or "demo-investor@damlu.example",
        "role": "investor",
        "review_domains": set(),
    }


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


class ReviewStore:
    def __init__(self, db_path: str | Path | None = None):
        default_path = Path(__file__).resolve().parents[2] / "data" / "ai_reviews.sqlite"
        self.db_path = Path(db_path or os.getenv("DAMLU_REVIEW_DB") or default_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self):
        conn = sqlite3.connect(self.db_path, timeout=10, isolation_level=None)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_schema(self):
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS reviews (
                    case_id TEXT PRIMARY KEY,
                    domain TEXT NOT NULL,
                    screen TEXT NOT NULL,
                    owner_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    version INTEGER NOT NULL,
                    rule_version TEXT NOT NULL,
                    decision TEXT,
                    decided_by TEXT,
                    decided_at TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    expires_at REAL NOT NULL,
                    history_json TEXT NOT NULL
                )
                """
            )

    @staticmethod
    def _protocol(row: dict) -> dict:
        if row["status"] == "PENDING_REVIEW":
            return {
                "status": "confirmation_pending",
                "reason": "Caso persistido e aguardando decisão humana.",
                "nextAction": f"Um revisor autorizado para {row['domain']} deve decidir o caso {row['caseId']}.",
            }
        return {
            "status": "approved" if row["status"] == "APPROVED" else "rejected",
            "reason": row["history"][-1]["reason"] if row["history"] else "Decisão registrada.",
            "nextAction": "Consulte o histórico auditável do caso.",
        }

    @classmethod
    def _serialize(cls, row: sqlite3.Row) -> dict:
        history = json.loads(row["history_json"])
        payload = {
            "caseId": row["case_id"],
            "reviewId": row["case_id"],
            "domain": row["domain"],
            "screen": row["screen"],
            "ownerId": row["owner_id"],
            "status": row["status"],
            "version": row["version"],
            "ruleVersion": row["rule_version"],
            "decision": row["decision"],
            "decidedBy": row["decided_by"],
            "decidedAt": row["decided_at"],
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "history": history,
        }
        payload["protocol"] = cls._protocol(payload)
        return payload

    def create(self, case_id: str, domain: str, screen: str, owner_id: str, ttl_seconds: int = 900) -> dict:
        now_iso = utc_now_iso()
        rule_version = DEFAULT_RULE_VERSIONS.get(domain, "regulamento-v2@2.0")
        history = [{
            "caseId": case_id,
            "actor": owner_id,
            "actorRole": derive_actor_context(owner_id)["role"],
            "at": now_iso,
            "decision": "SUBMITTED",
            "ruleVersion": rule_version,
            "previousState": None,
            "nextState": "PENDING_REVIEW",
            "reason": "Caso persistido aguardando revisão humana.",
        }]
        expires_at = time.time() + ttl_seconds
        with self._lock, self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """
                INSERT INTO reviews (
                    case_id, domain, screen, owner_id, status, version, rule_version,
                    decision, decided_by, decided_at, created_at, updated_at, expires_at, history_json
                ) VALUES (?, ?, ?, ?, 'PENDING_REVIEW', 1, ?, NULL, NULL, NULL, ?, ?, ?, ?)
                """,
                (case_id, domain, screen, owner_id, rule_version, now_iso, now_iso, expires_at, json.dumps(history)),
            )
            row = conn.execute("SELECT * FROM reviews WHERE case_id = ?", (case_id,)).fetchone()
            conn.execute("COMMIT")
        return self._serialize(row)

    def get(self, case_id: str) -> dict | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM reviews WHERE case_id = ?", (case_id,)).fetchone()
        return self._serialize(row) if row else None

    def list_for_actor(self, actor_ctx: dict, domain: str | None = None) -> list[dict]:
        with self._lock, self._connect() as conn:
            if domain:
                rows = conn.execute("SELECT * FROM reviews WHERE domain = ? ORDER BY created_at DESC", (domain,)).fetchall()
            else:
                rows = conn.execute("SELECT * FROM reviews ORDER BY created_at DESC").fetchall()
        items = [self._serialize(row) for row in rows]
        # Filter before serializing response according to session role and ownership.
        return [
            item for item in items
            if item["ownerId"] == actor_ctx["actor"]
            or item["domain"] in actor_ctx["review_domains"]
            or actor_ctx["role"] == "manager"
        ]

    def decide(
        self,
        case_id: str,
        actor_ctx: dict,
        raw_decision: str,
        expected_version: int | None = None,
        reason: str | None = None,
        enforce_role: bool = True,
        conflict_on_resolved: bool = True,
    ) -> dict:
        decision_map = {"aprovada": "APPROVED", "rejeitada": "REJECTED", "APPROVED": "APPROVED", "REJECTED": "REJECTED"}
        normalized = decision_map.get(raw_decision)
        if not normalized:
            raise HTTPException(422, "Decisão inválida.")
        with self._lock, self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute("SELECT * FROM reviews WHERE case_id = ?", (case_id,)).fetchone()
            if not row:
                conn.execute("ROLLBACK")
                raise HTTPException(404, "Caso de revisão não encontrado.")
            if row["expires_at"] < time.time() and row["status"] == "PENDING_REVIEW":
                conn.execute("ROLLBACK")
                raise HTTPException(404, "Caso de revisão expirado.")
            if enforce_role:
                if row["domain"] not in actor_ctx["review_domains"]:
                    conn.execute("ROLLBACK")
                    raise HTTPException(
                        403,
                        {
                            "code": "AUTHORIZATION_DENIED",
                            "status": "authorization_denied",
                            "reason": f"O papel {actor_ctx['role']} não pode decidir casos de {row['domain']}.",
                            "nextAction": f"Autentique um revisor autorizado para {row['domain']}.",
                        },
                    )
                if row["owner_id"] == actor_ctx["actor"]:
                    conn.execute("ROLLBACK")
                    raise HTTPException(
                        403,
                        {
                            "code": "AUTHORIZATION_DENIED",
                            "status": "authorization_denied",
                            "reason": "Auto-aprovação não permitida.",
                            "nextAction": "Encaminhe a decisão para outro revisor autorizado.",
                        },
                    )
            if expected_version is not None and row["version"] != expected_version:
                conn.execute("ROLLBACK")
                raise HTTPException(
                    409,
                    {
                        "code": "REVIEW_CONFLICT",
                        "status": "conflict",
                        "reason": f"Conflito de versão: caso já está na versão {row['version']}.",
                        "nextAction": f"Consulte GET /v1/reviews/{case_id} antes de tentar novamente.",
                        "currentState": row["status"],
                        "version": row["version"],
                    },
                )
            if row["status"] != "PENDING_REVIEW":
                conn.execute("ROLLBACK")
                if not conflict_on_resolved:
                    raise HTTPException(404, "Caso já decidido.")
                raise HTTPException(
                    409,
                    {
                        "code": "REVIEW_CONFLICT",
                        "status": "conflict",
                        "reason": f"Decisão concorrente bloqueada: o caso já está em {row['status']}.",
                        "nextAction": f"Consulte GET /v1/reviews/{case_id} para verificar a decisão já registrada.",
                        "currentState": row["status"],
                        "version": row["version"],
                    },
                )
            previous_state = row["status"]
            at_iso = utc_now_iso()
            history = json.loads(row["history_json"])
            history.append({
                "caseId": case_id,
                "actor": actor_ctx["actor"],
                "actorRole": actor_ctx["role"],
                "at": at_iso,
                "decision": normalized,
                "ruleVersion": row["rule_version"],
                "previousState": previous_state,
                "nextState": normalized,
                "reason": (reason or "").strip() or f"Decisão {normalized} registrada.",
            })
            next_version = row["version"] + 1
            conn.execute(
                """
                UPDATE reviews
                SET status = ?, version = ?, decision = ?, decided_by = ?, decided_at = ?, updated_at = ?, history_json = ?
                WHERE case_id = ? AND version = ?
                """,
                (normalized, next_version, normalized, actor_ctx["actor"], at_iso, at_iso, json.dumps(history), case_id, row["version"]),
            )
            updated = conn.execute("SELECT * FROM reviews WHERE case_id = ?", (case_id,)).fetchone()
            conn.execute("COMMIT")
        return self._serialize(updated)


app = FastAPI()
app.add_middleware(AssistantBodyLimit)


@app.exception_handler(RequestValidationError)
async def validation_response(request: Request, exc: RequestValidationError):
    return JSONResponse({"status": "invalid_input"}, 422)
graph = build()
pending = {}
review_store = ReviewStore()
limiter = AssistantLimiter()
telemetry = AssistantTelemetry()

@app.middleware("http")
async def cap_assistant_requests(request: Request, call_next):
    if request.method != "POST" or request.url.path != "/v1/assistant/turn":
        return await call_next(request)
    started = time.monotonic()
    correlation = request_id(request)
    identity = client_key(request)
    request.state.proxy_authenticated = trusted_gateway(request)
    request.state.audit_result = {}
    try:
        if os.getenv("DAMLU_ASSISTANT_PROXY_KEY") and not request.state.proxy_authenticated:
            response = JSONResponse({"status": "invalid_input"}, 403)
        else:
            retry = limiter.retry_after(identity)
            if retry:
                response = JSONResponse({"status": "rate_limited"}, 429, {"Retry-After": str(retry)})
            else:
                response = await call_next(request)
    except Exception:
        response = JSONResponse({"status": "unavailable"}, 500)
    response.headers["X-Request-Id"] = correlation
    elapsed = round((time.monotonic()-started)*1000)
    telemetry.add(audit_record(request.state.audit_result,response.status_code,identity,elapsed,correlation))
    return response


@app.post("/v1/assistant/turn")
async def turn(t: Turn, request: Request):
    started = time.monotonic()
    actor = request.headers.get("x-damlu-identity", "") if request.state.proxy_authenticated else ""
    owner_id = derive_actor_context(actor)["actor"]
    with tracing_context(enabled=False):
        result = await execute_turn(t, started, owner_id=owner_id)
    request.state.audit_result = result
    return result


async def execute_turn(t, started, owner_id="demo-investor@damlu.example"):
    try:
        async with asyncio.timeout(8):
            if SCREENS.get(t.screen) == "document":
                # Each review owns its checkpoint. Discard free text before checkpointing.
                for key in list(pending):
                    if pending[key][0] < started:
                        del pending[key]
                if len(pending) >= 128:
                    raise HTTPException(429)
                key = str(uuid4())
                g = build(InMemorySaver())
                config = {"configurable":{"thread_id":key}}
                result = await g.ainvoke({"turn":Turn(screen=t.screen,question="revisão")},config)
                if result.get("__interrupt__"):
                    pending[key] = (started+900,g,config)
                    created = review_store.create(key, domain=t.screen, screen=t.screen, owner_id=owner_id)
                    return {
                        **abstain("Aguarde revisão humana explícita.","human_review"),
                        "reviewId": key,
                        "caseId": key,
                        "ruleVersion": created["ruleVersion"],
                        "reason": created["protocol"]["reason"],
                        "nextAction": created["protocol"]["nextAction"],
                    }
            else:
                result = await graph.ainvoke({"turn":t})
                response = result["response"]
                if t.screen == "compliance" and t.requestReview:
                    key = str(uuid4())
                    created = review_store.create(key, domain="compliance", screen="compliance", owner_id=owner_id)
                    return {
                        **response,
                        "status": "human_review",
                        "reviewId": key,
                        "caseId": key,
                        "ruleVersion": created["ruleVersion"],
                        "reason": response.get("abstention") or created["protocol"]["reason"],
                        "nextAction": created["protocol"]["nextAction"],
                    }
                return response
            return result["response"]
    except (TimeoutError,httpx.HTTPError):
        return abstain("O serviço de evidências está indisponível.")

class Decision(Strict):
    decision: Literal["aprovada","rejeitada"]


class ReviewDecisionInput(Strict):
    decision: Literal["aprovada", "rejeitada", "APPROVED", "REJECTED"]
    expectedVersion: int | None = None
    reason: str | None = Field(default=None, max_length=300)


def _require_review_token(request: Request, authorization: str):
    token = os.getenv("DAMLU_REVIEW_TOKEN")
    if not trusted_gateway(request) or not token or not secrets.compare_digest(authorization.encode(), ("Bearer "+token).encode()):
        raise HTTPException(403)


async def _resume_graph_for_case(key: str, screen: str, decision_label: str):
    record = pending.pop(key, None)
    if record and record[0] >= time.monotonic():
        _, g, config = record
    else:
        g = build(InMemorySaver())
        config = {"configurable": {"thread_id": key}}
        if screen in ("onboarding", "succession"):
            await g.ainvoke({"turn": Turn(screen=screen, question="revisão")}, config)
    if screen in ("onboarding", "succession"):
        with tracing_context(enabled=False):
            result = await g.ainvoke(Command(resume=decision_label), config)
        return result["response"]
    return {"status": "ok", "claims": ["Revisão humana registrada: " + decision_label], "sources": []}


@app.post("/internal/review/{key}")
async def resume(key: str, decision: Decision, request: Request, authorization: str = Header("")):
    _require_review_token(request, authorization)
    actor_ctx = {"actor": "internal-reviewer", "role": "compliance", "review_domains": {"onboarding", "succession", "compliance"}}
    saved = review_store.decide(
        key,
        actor_ctx,
        decision.decision,
        enforce_role=False,
        conflict_on_resolved=False,
    )
    return await _resume_graph_for_case(key, saved["screen"], decision.decision)


@app.get("/v1/reviews")
async def list_reviews(
    request: Request,
    domain: Literal["onboarding", "succession", "compliance"] | None = None,
    authorization: str = Header(""),
    x_damlu_identity: str = Header(""),
):
    _require_review_token(request, authorization)
    actor_ctx = derive_actor_context(x_damlu_identity)
    return {"reviews": review_store.list_for_actor(actor_ctx, domain=domain)}


@app.get("/v1/reviews/{key}")
async def get_review(
    key: str,
    request: Request,
    authorization: str = Header(""),
    x_damlu_identity: str = Header(""),
):
    _require_review_token(request, authorization)
    actor_ctx = derive_actor_context(x_damlu_identity)
    record = review_store.get(key)
    if not record:
        raise HTTPException(404, "Caso de revisão não encontrado.")
    if record["ownerId"] != actor_ctx["actor"] and record["domain"] not in actor_ctx["review_domains"] and actor_ctx["role"] != "manager":
        raise HTTPException(
            403,
            {
                "code": "AUTHORIZATION_DENIED",
                "status": "authorization_denied",
                "reason": "Sessão não autorizada para consultar este caso.",
                "nextAction": "Use o titular do caso ou um revisor autorizado.",
            },
        )
    return {"review": record}


@app.post("/v1/reviews/{key}/decision")
async def decide_review(
    key: str,
    body: ReviewDecisionInput,
    request: Request,
    authorization: str = Header(""),
    x_damlu_identity: str = Header(""),
):
    _require_review_token(request, authorization)
    actor_ctx = derive_actor_context(x_damlu_identity)
    saved = review_store.decide(
        key,
        actor_ctx,
        body.decision,
        expected_version=body.expectedVersion,
        reason=body.reason,
        enforce_role=True,
        conflict_on_resolved=True,
    )
    label = "aprovada" if saved["decision"] == "APPROVED" else "rejeitada"
    await _resume_graph_for_case(key, saved["screen"], label)
    return {"review": saved}
