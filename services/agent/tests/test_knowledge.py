from app.knowledge import KnowledgeBase, KnowledgeDocument


def test_knowledge_base_returns_matching_chunks_with_document_provenance():
    knowledge = KnowledgeBase()
    knowledge.upsert(
        KnowledgeDocument(
            id="prd-1",
            title="Checkout simplification",
            text="One-click checkout reduced payment abandonment for returning customers.",
            metadata={"source_format": "md"},
        )
    )
    knowledge.upsert(
        KnowledgeDocument(
            id="prd-2",
            title="Search filters",
            text="Add filters to the product catalogue.",
            metadata={"source_format": "md"},
        )
    )

    evidence = knowledge.search("reduce checkout abandonment", limit=2)

    assert evidence[0]["id"] == "prd-1:0"
    assert evidence[0]["document_id"] == "prd-1"
    assert "One-click checkout" in evidence[0]["text"]


def test_knowledge_base_returns_no_evidence_for_an_unrelated_query():
    knowledge = KnowledgeBase()
    knowledge.upsert(KnowledgeDocument(id="prd-1", title="Checkout", text="Payment flow", metadata={}))

    assert knowledge.search("enterprise billing", limit=3) == []


def test_knowledge_search_matches_chinese_requirement_text():
    knowledge = KnowledgeBase()
    knowledge.upsert(KnowledgeDocument(id="seo", title="SEO 功能页", text="页面不写卖点并关注自然流量", metadata={}))

    results = knowledge.search("SEO 页面卖点")

    assert results[0]["document_id"] == "seo"
