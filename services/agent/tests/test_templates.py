from app.templates import TemplateStore


def test_template_store_creates_lists_and_deletes_user_template(tmp_path):
    store = TemplateStore(tmp_path / "templates.db")

    created = store.save("落地页", "目标\n验收", "不要写卖点")

    assert created["name"] == "落地页"
    assert created in store.list()
    assert store.delete(str(created["id"])) is True
    assert created not in store.list()


def test_template_store_keeps_built_in_templates_when_user_template_is_deleted(tmp_path):
    store = TemplateStore(tmp_path / "templates.db")

    assert {template["id"] for template in store.list()} >= {"standard", "seo-feature", "experiment"}
    assert store.delete("standard") is False


def test_template_store_rejects_whitespace_only_required_fields(tmp_path):
    store = TemplateStore(tmp_path / "templates.db")

    try:
        store.save("  ", "\n", "")
    except ValueError as error:
        assert str(error) == "Template name and sections are required"
    else:
        raise AssertionError("expected validation error")
