from app.graph import build_prd_graph


def test_langgraph_interrupts_for_missing_brief_information():
    graph = build_prd_graph()

    result = graph.invoke({"problem": "Improve conversion", "users": "", "metric": "", "evidence": []})

    assert result["status"] == "awaiting_input"
    assert result["next_step"] == "collect_requirements"


def test_langgraph_produces_reviewable_draft_after_retrieval():
    graph = build_prd_graph()

    result = graph.invoke(
        {
            "problem": "Improve conversion",
            "users": "Returning customers",
            "metric": "Checkout conversion",
            "evidence": [{"id": "chunk-1", "text": "One-click checkout lifted conversion."}],
        }
    )

    assert result["status"] == "review_required"
    assert result["next_step"] == "human_review"
    assert result["evidence_ids"] == ["chunk-1"]
