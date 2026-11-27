from typing import Any


def advance_run(state: dict[str, Any]) -> dict[str, Any]:
    questions: list[str] = []
    if not str(state.get("users", "")).strip():
        questions.append("Who is the primary user for this requirement?")
    if not str(state.get("metric", "")).strip():
        questions.append("Which measurable success metric should this requirement improve?")

    if questions:
        return {"status": "awaiting_input", "questions": questions}

    evidence = state.get("evidence", [])
    if not evidence:
        return {"status": "needs_evidence", "evidence_ids": [], "draft": ""}

    evidence_ids = [item["id"] for item in evidence]
    source_summary = evidence[0]["text"] if evidence else "No source evidence was retrieved."
    draft = "\n".join(
        [
            "# Product Requirements Document",
            "## Background",
            str(state["problem"]),
            "## Primary user",
            str(state["users"]),
            "## Success metric",
            str(state["metric"]),
            "## Evidence",
            source_summary,
        ]
    )
    return {"status": "review_required", "evidence_ids": evidence_ids, "draft": draft}
