from app.memory import InMemoryPreferenceStore, Mem0PreferenceStore


def test_preference_memory_is_scoped_to_its_workspace_and_user():
    memory = InMemoryPreferenceStore()
    memory.remember(
        workspace_id="team-a",
        user_id="pm-1",
        project_id="checkout",
        fact="Prefer concise acceptance criteria.",
    )

    assert memory.recall("team-a", "pm-1", "checkout") == [
        "Prefer concise acceptance criteria."
    ]
    assert memory.recall("team-a", "pm-2", "checkout") == []
    assert memory.recall("team-b", "pm-1", "checkout") == []


def test_only_confirmed_preferences_are_applied_in_scope_order():
    memory = InMemoryPreferenceStore()
    memory.remember("team-a", "pm-1", "*", "Always include a value proposition.", status="confirmed")
    memory.remember("team-a", "pm-1", "seo-feature", "Do not include a value proposition.", status="confirmed")
    memory.remember("team-a", "pm-1", "seo-feature", "Use informal wording.", status="candidate")

    assert memory.instructions_for("team-a", "pm-1", "seo-feature") == [
        "Do not include a value proposition."
    ]


def test_mem0_adapter_scopes_writes_and_filters_search_by_project():
    class FakeMem0:
        def __init__(self) -> None:
            self.add_call: dict[str, object] | None = None

        def add(self, messages: list[dict[str, str]], **kwargs: object) -> None:
            self.add_call = {"messages": messages, **kwargs}

        def search(self, query: str, **kwargs: object) -> dict[str, object]:
            assert query == "previous requirement"
            assert kwargs["filters"] == {"user_id": "team-a:pm-1", "project_id": "seo-feature"}
            return {
                "results": [
                    {"memory": "Skip value propositions.", "metadata": {"project_id": "seo-feature"}},
                    {"memory": "Other project rule", "metadata": {"project_id": "checkout"}},
                ]
            }

    client = FakeMem0()
    memory = Mem0PreferenceStore(client)
    memory.remember("team-a", "pm-1", "seo-feature", "Skip value propositions.")

    assert client.add_call == {
        "messages": [{"role": "user", "content": "Skip value propositions."}],
        "user_id": "team-a:pm-1",
        "metadata": {"workspace_id": "team-a", "project_id": "seo-feature"},
    }
    assert memory.search("team-a", "pm-1", "seo-feature", "previous requirement") == [
        "Skip value propositions."
    ]
