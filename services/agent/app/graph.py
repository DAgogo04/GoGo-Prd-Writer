from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from app.workflow import advance_run


class PRDState(TypedDict, total=False):
    problem: str
    users: str
    metric: str
    evidence: list[dict[str, str]]
    status: str
    questions: list[str]
    evidence_ids: list[str]
    draft: str
    next_step: str


def collect_requirements(state: PRDState) -> PRDState:
    result = advance_run(state)
    if result["status"] == "awaiting_input":
        return {**result, "next_step": "collect_requirements"}
    return state


def route_after_collection(state: PRDState) -> str:
    return END if state.get("status") == "awaiting_input" else "draft_prd"


def draft_prd(state: PRDState) -> PRDState:
    result = advance_run(state)
    return {**result, "next_step": "human_review"}


def build_prd_graph() -> Any:
    graph = StateGraph(PRDState)
    graph.add_node("collect_requirements", collect_requirements)
    graph.add_node("draft_prd", draft_prd)
    graph.add_edge(START, "collect_requirements")
    graph.add_conditional_edges("collect_requirements", route_after_collection)
    graph.add_edge("draft_prd", END)
    return graph.compile()
