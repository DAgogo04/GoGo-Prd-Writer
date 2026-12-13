import json
from dataclasses import dataclass
from typing import Any, Literal


DEFAULT_INTAKE_PROMPT = """You are a product requirement analyst. Read the conversation and return JSON only.
Use status accept only when the conversation provides a coherent product requirement with problem, users, and metric. Use clarify when it is related but any one of those fields is missing. Use reject when it is unrelated, casual, or does not answer the active requirement. Never treat unrelated text as a target user, metric, or requirement detail.
The JSON object has status, message, and brief. brief has concise problem, users, and metric strings for accept and is empty for reject."""

REQUIRED_BRIEF_FIELDS = ("problem", "users", "metric")


@dataclass(frozen=True)
class IntakeDecision:
    status: Literal["accept", "clarify", "reject"]
    message: str
    brief: dict[str, str]


def parse_intake_decision(value: str) -> IntakeDecision:
    payload: Any = json.loads(value)
    status = payload.get("status") if isinstance(payload, dict) else None
    message = payload.get("message") if isinstance(payload, dict) else None
    brief = payload.get("brief", {}) if isinstance(payload, dict) else {}
    if status not in {"accept", "clarify", "reject"} or not isinstance(message, str) or not isinstance(brief, dict):
        raise ValueError("Intake response must contain status, message, and brief")
    if not all(isinstance(key, str) and isinstance(item, str) for key, item in brief.items()):
        raise ValueError("Intake brief must contain string fields")
    if status == "accept" and any(not brief.get(field, "").strip() for field in REQUIRED_BRIEF_FIELDS):
        raise ValueError("Accepted intake must contain problem, users, and metric")
    return IntakeDecision(status=status, message=message.strip(), brief=brief)
