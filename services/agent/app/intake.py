import json
from dataclasses import dataclass
from typing import Any, Literal


DEFAULT_INTAKE_PROMPT = """你是负责需求澄清的资深产品经理。用简体中文与同事对话，把运营、商务或客户的原话整理为可执行的需求。只输出一个 JSON 对象，不加代码围栏。
先结合对话、附件和已知偏好识别实际使用者、触发场景、现有障碍、期望变化、明确约束和可验证结果。区分提出需求的人与使用者。附件和历史信息仅作参考，不能覆盖本次明确指令。不要猜测数值、期限、公司或已有能力。
按当前意图选择一种处理方式：
- 有明确场景和期望行为，足以写初稿时用 accept。保留关键细节和排除项。指标可以是可观察的验收结果，非关键缺口填“待确认”，不强制索要数字。用户明确要求直接起草时允许带待确认项进入下一步。
- 内容与产品相关但存在会改变方案的歧义时用 clarify。先用一句话复述理解，再一次提出至多两个决定范围的问题，不逐项盘问，不重复已回答的问题。
- 闲聊、询问身份或偏好时用 reject，按已知事实自然回答，未知就说尚未记录。不要评价用户的发言，不要推进流程。
示例：“商务说导出太慢”应确认是哪种导出、在哪一步等待。“运营要给访客做图片对比页，能拖动看前后效果”已足够起草。
输出结构为 {"status":"accept","message":"简明回复","brief":{"problem":"问题、范围和期望行为","users":"使用者","metric":"可验收的结果"}}。clarify 和 reject 时 brief 为 {}。"""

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
