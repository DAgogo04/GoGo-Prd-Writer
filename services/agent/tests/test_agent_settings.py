from app.agent_settings import AgentSettingsStore
from app.intake import DEFAULT_INTAKE_PROMPT


def test_intake_prompt_uses_default_then_persists_user_configuration(tmp_path):
    store = AgentSettingsStore(tmp_path / "settings.db")

    assert store.intake_prompt() == DEFAULT_INTAKE_PROMPT
    assert store.set_intake_prompt("只接受可以形成产品需求的内容") == "只接受可以形成产品需求的内容"
    assert store.intake_prompt() == "只接受可以形成产品需求的内容"
