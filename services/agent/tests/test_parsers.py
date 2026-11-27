import json
from pathlib import Path

from app.parsers import CompanyApiParser, LlmParser, LocalTextParser, ParserConfig, parser_for


def test_local_parser_preserves_heading_as_source_metadata(tmp_path: Path):
    source = tmp_path / "checkout.md"
    source.write_text("# Checkout\n\nRequire one-click payment.", encoding="utf-8")

    result = LocalTextParser().parse(source)

    assert result.title == "Checkout"
    assert result.text == "Require one-click payment."
    assert result.metadata == {"parser": "local", "source_format": "md"}


def test_company_api_parser_sends_selected_model_and_returns_traceable_text(tmp_path: Path):
    source = tmp_path / "requirement.txt"
    source.write_text("Raw requirement", encoding="utf-8")
    calls: list[dict[str, object]] = []

    def requester(url: str, headers: dict[str, str], body: dict[str, object]) -> dict[str, str]:
        calls.append({"url": url, "headers": headers, "body": body})
        return {"title": "Parsed requirement", "text": "Normalized requirement"}

    parser = CompanyApiParser(
        ParserConfig(kind="company_api", model="company-parser-v2", endpoint="https://api.example.test/parse"),
        requester=requester,
    )
    result = parser.parse(source)

    assert json.loads(json.dumps(calls[0]["body"]))["model"] == "company-parser-v2"
    assert result.title == "Parsed requirement"
    assert result.metadata["parser"] == "company_api"
    assert result.metadata["model"] == "company-parser-v2"


def test_parser_factory_rejects_unconfigured_company_api():
    config = ParserConfig(kind="company_api", model="company-parser-v2")

    try:
        parser_for(config)
    except ValueError as error:
        assert "endpoint" in str(error)
    else:
        raise AssertionError("company API parser must require an endpoint")


def test_llm_parser_uses_the_user_selected_model(tmp_path: Path):
    source = tmp_path / "brief.txt"
    source.write_text("Raw brief", encoding="utf-8")
    calls: list[dict[str, object]] = []

    def requester(url: str, headers: dict[str, str], body: dict[str, object]) -> dict[str, str]:
        calls.append({"url": url, "headers": headers, "body": body})
        return {"title": "Feature brief", "text": "Structured requirement"}

    parser = parser_for(
        ParserConfig(kind="llm", model="gpt-compatible-model", endpoint="https://llm.example.test/v1/chat/completions"),
        requester=requester,
    )
    result = parser.parse(source)

    assert isinstance(parser, LlmParser)
    assert calls[0]["body"]["model"] == "gpt-compatible-model"
    assert result.metadata["parser"] == "llm"
