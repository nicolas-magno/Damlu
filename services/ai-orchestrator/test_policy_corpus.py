import json
from datetime import date
from pathlib import Path

import pytest
from policy import DOCS, FIXTURES, MANIFEST, answer, corpus

CASES = Path(__file__).resolve().parents[2] / "tests/fixtures/compliance"
VARIANTS = json.loads((CASES / "variantes.json").read_text())


def variant_corpus(name):
    variant = VARIANTS.get(name, {})
    extra = variant.get("add", [])
    extra_ids = {row["id"] for row in extra}
    approved = [row for row in MANIFEST["documents"] if row["id"] not in variant.get("remove", [])]
    return list(corpus(approved + extra, lambda id_: ((CASES if id_ in extra_ids else FIXTURES) / (id_ + ".md")).read_text()))


@pytest.mark.parametrize("row", json.loads((CASES / "gabarito.json").read_text()), ids=lambda row: row["id"])
def test_policy_case(row):
    result = answer(row["question"], date.fromisoformat(row.get("screenDate", row["asOf"])),
                    checklist=row.get("kycChecklist"), documents=variant_corpus(row.get("variant")))
    assert result["corpusVersion"] == row["corpusVersion"]
    assert result["status"] == row["status"]
    assert result["needsReview"] == row["review"]
    assert result["referenceDate"] == (None if row["status"] == "clarify" else row["asOf"])
    text = " ".join([*result["claims"], result["abstention"] or ""])
    assert all(fragment.lower() in text.lower() for fragment in row["includes"]), text
    assert len(result["sources"]) == len(row["evidence"])
    for expected in row["evidence"]:
        source = next(e for e in result["evidence"] if all(e[key] == expected[key] for key in ("documentId", "version", "item")))
        assert expected["excerptContains"] in source["excerpt"]
        assert source["effective_from"] <= row["asOf"] <= (source["effective_until"] or "9999-12-31")
    assert len(result["claimEvidence"]) == len(result["claims"])
    assert all(result["claimEvidence"])
    assert "ABACAXI" not in text


def test_approved_sources_only():
    assert {doc.metadata["documentId"] for doc in DOCS} == {
        "faq-aprovado", "politica-kyc", "regulamento-v1", "regulamento-v2", "tabela-taxas"}
    assert not any("ABACAXI" in doc.page_content for doc in DOCS)
