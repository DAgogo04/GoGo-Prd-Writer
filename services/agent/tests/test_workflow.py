from app.workflow import advance_run


def test_incomplete_brief_transitions_to_human_question():
    result = advance_run({"problem": "Improve conversion", "users": "", "metric": ""})

    assert result["status"] == "awaiting_input"
    assert result["questions"] == [
        "Who is the primary user for this requirement?",
        "Which measurable success metric should this requirement improve?",
    ]


def test_complete_brief_retrieves_evidence_before_drafting():
    result = advance_run(
        {
            "problem": "Improve conversion",
            "users": "Returning customers",
            "metric": "Checkout conversion",
            "evidence": [{"id": "chunk-1", "text": "One-click checkout lifted conversion."}],
        }
    )

    assert result["status"] == "review_required"
    assert result["evidence_ids"] == ["chunk-1"]
    assert "## Background" in result["draft"]


def test_complete_brief_without_evidence_cannot_be_approved():
    result = advance_run(
        {
            "problem": "Improve conversion",
            "users": "Returning customers",
            "metric": "Checkout conversion",
            "evidence": [],
        }
    )

    assert result["status"] == "needs_evidence"
