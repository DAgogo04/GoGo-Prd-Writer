import json
from typing import Any, Callable

import httpx

from app.providers import ProviderConfig
from app.intake import IntakeDecision, parse_intake_decision


TEMPLATE_RULES = {
    "standard": "说明背景、目标、范围、用户故事、验收标准、指标、风险与待确认项。",
    "seo-feature": "撰写 SEO 功能页需求，默认不写卖点，除非本次明确要求。",
    "experiment": "写明假设、分组、护栏指标、样本假设和上线判定条件。",
}


class OpenAICompatibleClient:
    def __init__(self, post: Callable[..., Any] = httpx.post) -> None:
        self._post = post

    def generate(self, provider: ProviderConfig, state: dict[str, Any], template: str) -> str:
        instruction = TEMPLATE_RULES.get(template, TEMPLATE_RULES["standard"])
        sections = str(state.get("template_sections", "")).strip()
        if sections:
            instruction = f"{instruction} 章节和格式以用户编辑内容为准： {sections}"
        evidence = json.dumps(state.get("evidence", []), ensure_ascii=False)
        response = self._post(
            f"{provider.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={
                "model": provider.model,
                "temperature": 0.2,
                "messages": [
                    {"role": "system", "content": f"你是资深产品经理。用简体中文撰写 Markdown 需求文档，首行用简短一级标题。{instruction} 逐项描述触发条件、用户操作、系统反馈和可验证的验收结果。优先遵循本次明确要求。历史文档仅作参考，不要照搬其他业务的指标、数据表或承诺。未知项标为待确认。只输出正文。"},
                    {"role": "user", "content": f"需求：{state.get('problem', '')}\n使用者：{state.get('users', '')}\n验收目标：{state.get('metric', '')}\n参考资料：{evidence}"},
                ],
            },
            timeout=60,
        )
        response.raise_for_status()
        return str(response.json()["choices"][0]["message"]["content"])

    def verify(self, provider: ProviderConfig) -> None:
        response = self._post(
            f"{provider.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={"model": provider.model, "messages": [{"role": "user", "content": "ping"}], "max_tokens": 1},
            timeout=20,
        )
        response.raise_for_status()

    def assess_intake(
        self,
        provider: ProviderConfig,
        conversation: list[dict[str, str]],
        prompt: str,
        source_context: str = "",
    ) -> IntakeDecision:
        messages = [{"role": "system", "content": prompt}]
        if source_context:
            messages.append({"role": "system", "content": f"需求资料：\n{source_context}"})
        messages.extend(conversation)
        response = self._post(
            f"{provider.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={"model": provider.model, "temperature": 0, "messages": messages},
            timeout=60,
        )
        response.raise_for_status()
        return parse_intake_decision(str(response.json()["choices"][0]["message"]["content"]))

    def render_stage(self, provider: ProviderConfig, instruction: str, context: str) -> str:
        response = self._post(
            f"{provider.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {provider.api_key}"},
            json={"model": provider.model, "temperature": 0.2, "messages": [
                {"role": "system", "content": instruction},
                {"role": "user", "content": context},
            ]}, timeout=90,
        )
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"].strip()
