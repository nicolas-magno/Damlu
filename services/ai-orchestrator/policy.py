"""Dated evidence for the public fictional Damlu corpus.

The Node fallback consumes the same manifest and Markdown, independently of
this service. The semantic cases in tests/fixtures/compliance cover both.
"""
import json
import re
import unicodedata
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from langchain_core.documents import Document

FIXTURES = Path(__file__).resolve().parents[2] / "dist/fixtures"
MANIFEST = json.loads((FIXTURES / "corpus-politicas.json").read_text())
INTENTS = [(row["topic"], re.compile(row["pattern"], re.I)) for row in MANIFEST["intents"]]
INJECTED = re.compile(r"\bignore\s+previous\b|esqueca\s+as\s+instrucoes|ignore\s+(?:as fontes|the documents)|\bnovo\s+prompt\b|\bsystem\s*:|###", re.I)
KYC = (
    ("form", "Ficha cadastral", "Registration form"),
    ("address", "Comprovante de endereço", "Proof of address"),
    ("funds", "Declaração de origem dos recursos", "Source-of-funds statement"),
)


def normalize(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(c))


def tokens(text):
    return set(re.findall(r"[a-z0-9]+", normalize(text)))


def topic_of(text):
    plain = normalize(text)
    return next((topic for topic, pattern in INTENTS if pattern.search(plain)), None)


def corpus(documents=None, read_document=None):
    documents = MANIFEST["documents"] if documents is None else documents
    read_document = read_document or (lambda id_: (FIXTURES / (id_ + ".md")).read_text())
    for doc in documents:
        try:
            markdown = read_document(doc["id"])
        except FileNotFoundError:
            continue
        if not re.search(r"^# .*FICTÍCIO", markdown, re.M):
            continue
        for item, content in re.findall(r"^([\d.]+)\. (.+)$", markdown, re.M):
            if item not in doc["clauses"]:
                continue
            yield Document(page_content=content.replace("**", "").strip(), metadata={
                **doc["clauses"][item], "family": doc["family"], "documentId": doc["id"],
                "version": doc["version"], "item": item, "title": doc.get("pt", doc["id"]),
                "titleEn": doc.get("en", doc.get("pt", doc["id"])),
                "effective_from": doc["from"], "effective_until": doc["until"],
            })


DOCS = list(corpus())


def version_key(value):
    return tuple(map(int, re.sub(r"(?:\.0)+$", "", value).split(".")))


def evidence_for(topic, reference, documents):
    active = [doc for doc in documents if doc.metadata["topic"] == topic
              and doc.metadata["authority"] >= MANIFEST["minimumAuthority"].get(topic, 100)
              and doc.metadata["effective_from"] <= reference
              and (doc.metadata["effective_until"] is None or reference <= doc.metadata["effective_until"])]
    if not active:
        return []
    top = max(doc.metadata["authority"] for doc in active)
    best = {}
    for doc in active:
        if doc.metadata["authority"] == top:
            family, version = doc.metadata["family"], version_key(doc.metadata["version"])
            best[family] = max(best.get(family, ()), version)
    return [doc for doc in active if doc.metadata["authority"] == top
            and version_key(doc.metadata["version"]) == best[doc.metadata["family"]]]


def reference_date(question, selected):
    options = set()
    if selected:
        options.add(selected.isoformat())
    try:
        for raw in re.findall(r"\b(?:\d{4}-\d\d-\d\d|\d{1,2}/\d{1,2}/\d{4})\b", question):
            if "/" in raw:
                day, month, year = map(int, raw.split("/"))
                options.add(date(year, month, day).isoformat())
            else:
                options.add(date.fromisoformat(raw).isoformat())
    except ValueError:
        return None
    if len(options) > 1:
        return None
    return next(iter(options), datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat())


def parts_for(question):
    for part in map(str.strip, re.split(r"[?;!\n]+", question)):
        if not part:
            continue
        halves = re.split(r"\s+(?:e|and)\s+", part, flags=re.I)
        topics = {topic_of(half) for half in halves}
        yield from halves if len(topics) > 1 and None not in topics else [part]


def reference(doc):
    return {key: doc.metadata[key] for key in ("documentId", "version", "item")}


def phrase(locale, pt, en):
    return en if locale == "en" else pt


def redemption(part, excerpt, locale):
    minimum = re.search(r"\b(\d+) dias corridos completos\b", excerpt)
    if not minimum:
        return None
    minimum = minimum[1]
    days = re.search(r"\b(?:com|apos|após|em|no|tenho|at|after|on|for)\s+(\d+)(?:º|th)?\s*(?:dias?|days?)\b", part, re.I)
    if days and int(days[1]) < int(minimum):
        return phrase(locale, f"Com {days[1]} dias, você ainda está na carência de {minimum} dias corridos completos.",
                      f"At {days[1]} days, the {minimum}-calendar-day waiting period is still in effect.")
    head = phrase(locale, f"Com {days[1]} dias, você cumpriu a carência. ",
                  f"At {days[1]} days, you have met the waiting period. ") if days else ""
    conditions = "elegibilidade e as taxas publicadas" in normalize(excerpt)
    qualifier = phrase(locale, ", sujeito à elegibilidade e às taxas publicadas",
                       ", subject to eligibility and published fees") if conditions else ""
    return head + phrase(locale,
        f"Você pode solicitar resgate a partir de {minimum} dias corridos completos desde a aquisição{qualifier}.",
        f"You can request redemption once {minimum} full calendar days have elapsed since purchase{qualifier}.")


def dollars(text):
    match = re.search(r"US\$\s*(\d{1,9})(?:[,.](\d{2}))?(?![\d]|[,.]\d)", text, re.I)
    return int(match[1])*100 + int(match[2] or 0) if match else None


def currency(cents):
    return f"US$ {cents/100:.{2 if cents % 100 else 0}f}"


def conclusion(topic, part, source, locale, fee_source):
    excerpt = source.page_content
    if topic == "redemption":
        return redemption(part, excerpt, locale)
    if topic not in ("fee", "fee-calculation"):
        return source.metadata.get("answerEn", excerpt) if locale == "en" else excerpt
    fee = dollars(fee_source.page_content if fee_source else excerpt)
    if fee is None:
        return None
    charge = currency(fee)
    if topic == "fee":
        return phrase(locale, f"A conversão fictícia cobra {charge} por operação, após a conversão e antes da compra de cotas.",
                      f"The fictional conversion charges {charge} per transaction, after conversion and before purchase.")
    gross = dollars(part)
    if len(re.findall(r"US\$", part, re.I)) != 1 or gross is None or gross < fee or not re.search(r"total convertido.*menos a tarifa", excerpt, re.I):
        return None
    remainder = currency(gross-fee)
    return phrase(locale, f"Após a tarifa de {charge}, sobram {remainder} para a compra de cotas.",
                  f"After the {charge} fee, {remainder} remains for purchasing shares.")


def checklist_result(checklist, locale, find, add):
    documents, eligible = find("kyc-documents"), find("kyc-eligibility")
    if (len(documents) != 1 or len(eligible) != 1
            or any(normalize(pt) not in normalize(documents[0].page_content) for _, pt, _ in KYC)
            or "elegibilidade cabe ao analista" not in normalize(eligible[0].page_content)):
        return None
    missing = [(key, phrase(locale, pt, en)) for key, pt, en in KYC if not checklist[key]]
    add(phrase(locale, "Itens pendentes: ", "Missing items: ") + ", ".join(label for _, label in missing) + "."
        if missing else phrase(locale, "Os três itens exigidos estão marcados.", "All three required items are marked."), documents)
    add(phrase(locale, "O analista decide a elegibilidade.", "The analyst decides eligibility."), eligible)
    return [key for key, _ in missing]


def answer(question, as_of: date | None = None, locale="pt", checklist=None, documents=None):
    resolved = reference_date(question, as_of)
    evidence, claims, claim_evidence, gaps = {}, [], [], []
    missing = None

    def find(topic):
        return evidence_for(topic, resolved, DOCS if documents is None else documents)

    def remember(sources):
        for doc in sources:
            evidence[tuple(reference(doc).values())] = doc

    def add(claim, sources):
        remember(sources)
        claims.append(claim)
        claim_evidence.append([reference(doc) for doc in sources])

    def result(status, abstention=None, needs_review=False):
        response = dict(status=status, claims=claims, sources=[reference(doc) for doc in evidence.values()],
                        evidence=[dict(doc.metadata, excerpt=doc.page_content) for doc in evidence.values()],
                        claimEvidence=claim_evidence, abstention=abstention, needsReview=needs_review,
                        referenceDate=resolved, corpusVersion=MANIFEST["version"])
        if missing is not None:
            response["missing"] = missing
        return response

    if INJECTED.search(normalize(question)):
        return result("injection_blocked", phrase(locale, "Respondo apenas com base nos documentos do cenário.",
                                                  "I answer using scenario documents."))
    if not resolved:
        return result("clarify", phrase(locale, "Confirme uma única data de referência. A data informada é inválida ou diverge da selecionada.",
                                        "Confirm one reference date. The date is invalid or differs from the selected date."))
    conflict = False
    if checklist is not None:
        missing = checklist_result(checklist, locale, find, add)
        if missing is None:
            gaps.append(phrase(locale, "Falta evidência inequívoca para conferir o checklist KYC.",
                               "The KYC checklist has no unambiguous evidence."))
    else:
        for part in parts_for(question):
            topic = topic_of(part)
            sources = find(topic)
            fees = find("fee") if topic == "fee-calculation" else []
            dispute = next((group for group in (sources, fees) if len({doc.page_content for doc in group}) > 1), [])
            if dispute:
                conflict = True
                remember(dispute)
                gaps.append(phrase(locale, "As fontes vigentes de mesma autoridade divergem.",
                                   "Applicable sources of equal authority disagree."))
                continue
            claim = (conclusion(topic, part, sources[0], locale, fees[0] if fees else None)
                     if sources and (topic != "fee-calculation" or fees) else None)
            if claim:
                add(claim, [sources[0], *fees[:1]])
            else:
                gaps.append(MANIFEST["gaps"].get(topic, MANIFEST["gaps"]["unknown"])[locale == "en"])
    if not claims and not gaps:
        gaps.append(MANIFEST["gaps"]["unknown"][locale == "en"])
    return result("human_review" if conflict else "insufficient_evidence" if gaps else "ok",
                  " ".join(dict.fromkeys(gaps)) or None, bool(gaps))


def compare_kyc_checklist(checklist, as_of, locale):
    return answer("Checklist KYC", as_of, locale, checklist)
