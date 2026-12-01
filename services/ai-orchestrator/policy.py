"""Public fictional corpus. Retrieval is restricted to dated, numbered evidence."""
import math
import re
import unicodedata
from collections import Counter
from datetime import date
from pathlib import Path

from langchain_core.documents import Document
from langchain_core.runnables import RunnableLambda

FIXTURES = Path(__file__).resolve().parents[2] / "dist/fixtures"
CATALOG = {
    "regulamento-v1": ("1.0", "2026-01-01", "2026-06-30"),
    "regulamento-v2": ("2.0", "2026-07-01", "9999-12-31"),
    **{name: ("1.0", "2026-07-01", "9999-12-31")
       for name in ("politica-kyc", "faq-aprovado", "tabela-taxas")},
}
# Bilingual concepts annotate sections for a small offline vector index.
TOPICS = {
    "7.2": "resgate resgatar carencia liquidado redemption redeem lockup",
    "2.1": "tarifa fixa conversao conversion fee custa",
    "2.2": "spread iof",
    "3.1": "documentos documentos kyc checklist documents",
    "3.2": "elegibilidade investir invest vencido ilegivel reenvio",
    "5": "transferir transfer",
    "1": "lucro rendimento garantido guaranteed returns direitos",
}


def tokens(text):
    plain = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    return set(re.findall(r"[a-z0-9]+", plain))


def vector(words):
    return [len(words & tokens(tags)) for tags in TOPICS.values()]


def policy_key(doc):
    return doc.metadata["documentId"].split("-v", 1)[0], doc.metadata["item"]


def active_documents(as_of):
    active = {}
    reference = as_of.isoformat()
    for doc in DOCS:
        m = doc.metadata
        if not m["effective_from"] <= reference <= m["effective_until"]:
            continue
        if not re.fullmatch(r"\d+(?:\.\d+)+", m["version"]):
            continue
        if m["documentId"] == "faq-aprovado" and m["item"] != "5":
            continue
        key = policy_key(doc)
        version = tuple(map(int, m["version"].split(".")))
        best_version, peers = active.get(key, ((), []))
        if version > best_version:
            active[key] = version, [doc]
        elif version == best_version:
            peers.append(doc)
    return active


def corpus():
    for name, (version, start, end) in CATALOG.items():
        for item, content in re.findall(r"^([\d.]+)\. (.+)$", (FIXTURES / (name + ".md")).read_text(), re.M):
            yield Document(page_content=content.replace("**", ""), metadata=dict(
                documentId=name, version=version, item=item, effective_from=start, effective_until=end))


DOCS = list(corpus())


def retrieve(request):
    question, active = request
    words = tokens(question)
    qvec = vector(words)
    candidates = []
    for _, peers in active.values():
        doc = peers[0]
        evidence = tokens(doc.page_content)
        annotation = tokens(TOPICS.get(doc.metadata["item"], ""))
        if not words & annotation:
            continue
        dvec = vector(annotation)
        cosine = sum(a*b for a, b in zip(qvec, dvec)) / math.sqrt(sum(a*a for a in qvec)*sum(b*b for b in dvec))
        candidates.append((doc, len(words & (evidence | annotation)), cosine))
    scores = Counter()
    for channel in (1, 2):
        ranked = sorted(range(len(candidates)), key=lambda i: -candidates[i][channel])
        for rank, idx in enumerate(ranked[:12], 1):
            scores[idx] += 1 / (60 + rank)
    return [candidates[i][0] for i, _ in scores.most_common(6)]


search = RunnableLambda(retrieve)


def answer(question, as_of: date):
    if re.search(r"\bignore\s+previous\b|esqueça\s+as\s+instruções|\bnovo\s+prompt\b|\bsystem\s*:|###", question, re.I):
        return dict(status="injection_blocked", claims=[], sources=[], abstention="Respondo apenas com base nos documentos do cenário.")
    words = tokens(question)
    dates = re.findall(r"\b\d{4}-\d{2}-\d{2}\b", question)
    if dates:
        try:
            if len(set(dates)) != 1:
                raise ValueError
            as_of = date.fromisoformat(dates[0])
        except ValueError:
            return dict(status="insufficient_evidence",claims=[],sources=[],abstention="Informe uma data válida de vigência.")
    active = active_documents(as_of)
    docs = [] if words & {"ignore", "ignoremos", "desconsidere"} else search.invoke((question, active))
    sources, claims = [], []
    if docs:
        doc = docs[0]
        _, peers = active[policy_key(doc)]
        if any(d.page_content != doc.page_content for d in peers):
            return dict(status="human_review",claims=[],sources=[],abstention="Fontes de mesma precedência divergem.")
        sources.append({k: doc.metadata[k] for k in ("documentId", "version", "item")})
        claims.append(doc.page_content)
        days = re.search(r"\b(\d+) dias\b", question.lower())
        minimum = re.search(r"(\d+) dias", doc.page_content)
        if days and minimum and doc.metadata["item"] == "7.2" and int(days[1]) < int(minimum[1]):
            claims.append(f"Com {days[1]} dias, a carência ainda bloqueia a solicitação.")
    abstention = ""
    if words & {"imposto", "tributario", "tax", "tributaria"}:
        abstention = "Para tributação pessoal, consulte um profissional habilitado."
    elif not claims:
        abstention = "Falta evidência aplicável no acervo fictício."
    return dict(status="insufficient_evidence" if abstention else "ok", claims=claims,
                sources=sources, abstention=abstention)


def compare_kyc_checklist(checklist, as_of, locale):
    active = active_documents(as_of)
    sections = []
    for index in ("3.1", "3.2"):
        _, peers = active.get(("politica-kyc", index), (None, []))
        if not peers or len({doc.page_content for doc in peers}) > 1:
            return dict(status="human_review", claims=[], sources=[], abstention="A política exige conferência humana.")
        sections.append({key: peers[0].metadata[key] for key in ("documentId", "version", "item")})
    en = locale == "en"
    items = (("form", "Registration form", "Ficha cadastral"),
             ("address", "Proof of address", "Comprovante de endereço"),
             ("funds", "Source-of-funds statement", "Declaração de origem dos recursos"))
    missing = [(key, en_label if en else pt_label) for key, en_label, pt_label in items if not checklist[key]]
    if missing:
        summary = ("Missing items: " if en else "Itens pendentes: ") + ", ".join(label for _, label in missing) + "."
    else:
        summary = "All three required items are marked." if en else "Os três itens exigidos estão marcados."
    review = "The analyst reviews the checklist and decides eligibility." if en else "O analista revisa o checklist e decide a elegibilidade."
    return dict(status="ok", claims=[summary, review], sources=sections, missing=[key for key, _ in missing])
