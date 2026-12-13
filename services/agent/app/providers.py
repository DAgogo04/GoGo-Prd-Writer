from dataclasses import dataclass
from urllib.parse import urlparse


PRESET_BASE_URLS = {
    "deepseek": "https://api.deepseek.com/v1",
    "openai": "https://api.openai.com/v1",
    "tongyi": "https://dashscope.aliyuncs.com/compatible-mode/v1",
}


@dataclass(frozen=True)
class ProviderConfig:
    kind: str
    model: str
    api_key: str
    base_url: str
    purpose: str = "chat"

    def public_dict(self) -> dict[str, str]:
        return {"kind": self.kind, "model": self.model, "base_url": self.base_url, "purpose": self.purpose}


def _valid_base_url(value: str) -> bool:
    parsed = urlparse(value)
    return parsed.scheme == "https" or (parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"})


def provider_from_payload(payload: dict[str, str]) -> ProviderConfig:
    kind = payload.get("kind", "custom")
    base_url = payload.get("base_url") or PRESET_BASE_URLS.get(kind, "")
    if not _valid_base_url(base_url):
        raise ValueError("base_url must use HTTPS or point to localhost")
    model = payload.get("model", "").strip()
    api_key = payload.get("api_key", "").strip()
    purpose = payload.get("purpose", "chat")
    if purpose not in {"chat", "embedding", "rerank", "memory"}:
        raise ValueError("purpose must be chat, embedding, rerank, or memory")
    if not model or not api_key:
        raise ValueError("model and api_key are required")
    return ProviderConfig(kind=kind, model=model, api_key=api_key, base_url=base_url.rstrip("/"), purpose=purpose)
