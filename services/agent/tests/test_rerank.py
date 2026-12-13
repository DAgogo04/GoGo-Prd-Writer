from app.providers import ProviderConfig
from app.rerank import TongyiRerankClient


def test_rerank_posts_query_and_candidate_documents_to_tongyi():
    captured = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"output": {"results": [{"index": 1, "relevance_score": 0.9}, {"index": 0, "relevance_score": 0.4}]}}

    def post(url, **kwargs):
        captured.update({"url": url, **kwargs})
        return FakeResponse()

    documents = [{"id": "a", "text": "不相关"}, {"id": "b", "text": "结账 PRD"}]
    ranked = TongyiRerankClient(post=post).rerank(
        ProviderConfig("tongyi", "qwen3-rerank", "key", "https://dashscope.aliyuncs.com/api/v1/services/rerank/text-rerank", "rerank"),
        "结账", documents, 5,
    )

    assert captured["json"]["model"] == "qwen3-rerank"
    assert captured["json"]["input"]["query"] == "结账"
    assert captured["json"]["input"]["documents"] == ["不相关", "结账 PRD"]
    assert ranked[0]["id"] == "b"
