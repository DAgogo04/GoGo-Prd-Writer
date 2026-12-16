from fastapi.testclient import TestClient
from app.api import create_app
from app.preferences import PreferenceStore
from app.provider_registry import ProviderRegistry
from app.providers import provider_from_payload

headers = {"X-Internal-Token": "test"}

def test_chat_memory_across_sessions(tmp_path):
    def ask(text):
        client = TestClient(create_app(agent_token="test", preference_store=PreferenceStore(tmp_path/"prefs.db")))
        return client.post("/v1/runs/stream", headers=headers, json={"conversation":[{"role":"user","content":text}]}).text
    assert "已记住" in ask("记住我是evoto的产品经理")
    assert "evoto" in ask("我是什么产品的产品经理？")
    assert "evoto" in ask("还记得我在哪家公司工作吗？")
    assert "已记住" in ask("以后 SEO 功能页默认不写卖点")
    assert "卖点" in ask("你记住了哪些偏好？")
    assert "retrieval" not in ask("我是谁")

def test_product_ui_uses_model_and_skill(tmp_path):
    registry = ProviderRegistry(tmp_path/"p.db","secret")
    registry.save_verified("chat",provider_from_payload({"kind":"deepseek","model":"chat","api_key":"key"}))
    class Model:
        def render_stage(self, provider, instruction, context):
            assert "SVG" in instruction and "结账" in context
            return '<svg width="800" height="600"><text>付款</text></svg>'
    client = TestClient(create_app(agent_token="test",provider_registry=registry,model_client=Model()))
    result = client.post("/v1/runs", headers=headers, json={"phase":"prototype","problem":"结账"})
    assert "付款" in result.json()["artifact"]
