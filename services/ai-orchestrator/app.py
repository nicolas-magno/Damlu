"""Local read-only assistant. Only public fixtures are available to tools."""
import asyncio
import os
import secrets
import time
from datetime import date
from typing import Literal, TypedDict
from uuid import uuid4

import httpx
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from langsmith import tracing_context
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt
from pydantic import BaseModel, ConfigDict, Field
from policy import answer, instruction_override, tokens
from security import IncidentTriage, SlidingWindow, audit

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")

class Preview(Strict):
    to: str = Field(pattern=r"^0x[0-9a-fA-F]{40}$")
    data: str = Field(pattern=r"^0x[0-9a-fA-F]*$", max_length=8194)

class Turn(Strict):
    question: str = Field(min_length=1, max_length=500)
    screen: str = Field(max_length=40)
    locale: Literal["pt","en"] = "pt"
    asOf: date = Field(default_factory=date.today)
    concept: Literal["cota","token","wallet","record","risk"] = "cota"
    audience: Literal["adult","teen","parent"] = "adult"
    exercise: bool = False
    observations: list[bool] = Field(default_factory=list, max_length=20)
    profile: Literal["ana","bruno","clara"] | None = None
    period: str | None = Field(None, pattern=r"^20\d\d-(0[1-9]|1[0-2])$")
    preview: Preview | None = None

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
        response = answer(t.question,t.asOf)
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

app = FastAPI()
graph = build()
pending = {}
turn_limit = SlidingWindow(limit=60)
triage = IncidentTriage()


@app.middleware("http")
async def assistant_limits(request: Request, call_next):
    if request.url.path != "/v1/assistant/turn" or request.method != "POST":
        return await call_next(request)
    retry = turn_limit.check(request.client.host if request.client else "unknown")
    if not retry:
        response = await call_next(request)
        if response.status_code != 429:
            if response.status_code >= 400:
                audit("assistant_response", status=response.status_code, sources=[])
            return response
        retry = int(response.headers.get("retry-after", 60))
    audit("assistant_response", status=429, sources=[])
    triage.record(429)
    return JSONResponse(abstain("Aguarde antes de tentar novamente.", "rate_limited"),
                        status_code=429, headers={"Retry-After": str(retry)})

@app.post("/v1/assistant/turn")
async def turn(t: Turn):
    started = time.monotonic()
    if instruction_override(t.question):
        response = abstain("Respondo apenas com base nos documentos do cenário.", "injection_attempt")
    else:
        with tracing_context(enabled=False):
            response = await execute_turn(t, started)
    status = response["status"]
    audit("assistant_response", status=status, route=SCREENS.get(t.screen, "clarify"),
          sources=response.get("sources", []), milliseconds=int((time.monotonic() - started) * 1000))
    triage.record(status)
    return response

async def execute_turn(t, started):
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
                    return {**abstain("Aguarde revisão humana explícita.","human_review"),"reviewId":key}
            else:
                result = await graph.ainvoke({"turn":t})
            return result["response"]
    except (TimeoutError,httpx.HTTPError):
        return abstain("O serviço de evidências está indisponível.")

class Decision(Strict):
    decision: Literal["aprovada","rejeitada"]

@app.post("/internal/review/{key}")
async def resume(key: str, decision: Decision, authorization: str = Header("")):
    token = os.getenv("DAMLU_REVIEW_TOKEN")
    if not token or not secrets.compare_digest(authorization.encode(), ("Bearer "+token).encode()):
        raise HTTPException(403)
    record = pending.pop(key,None)
    if not record or record[0] < time.monotonic():
        raise HTTPException(404)
    _, g, config = record
    with tracing_context(enabled=False):
        result = await g.ainvoke(Command(resume=decision.decision),config)
    return result["response"]
