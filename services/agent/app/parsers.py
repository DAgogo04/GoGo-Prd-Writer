from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Literal
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile


ParserKind = Literal["local", "llm", "company_api"]


@dataclass(frozen=True)
class ParserConfig:
    kind: ParserKind
    model: str | None = None
    endpoint: str | None = None
    api_key: str | None = None


@dataclass(frozen=True)
class ParsedDocument:
    title: str
    text: str
    metadata: dict[str, str]


class LocalTextParser:
    def parse(self, source: Path) -> ParsedDocument:
        if source.suffix.lower() == ".docx":
            return self._parse_docx(source)
        raw = source.read_text(encoding="utf-8")
        if source.suffix.lower() == ".md":
            lines = raw.splitlines()
            first_heading = next((line for line in lines if line.startswith("# ")), None)
            title = first_heading[2:].strip() if first_heading else source.stem
            body = "\n".join(line for line in lines if not line.startswith("# ")).strip()
        else:
            title, body = source.stem, raw.strip()
        return ParsedDocument(
            title=title,
            text=body,
            metadata={"parser": "local", "source_format": source.suffix.lower().removeprefix(".")},
        )

    def _parse_docx(self, source: Path) -> ParsedDocument:
        try:
            with ZipFile(source) as archive:
                root = ElementTree.fromstring(archive.read("word/document.xml"))
        except (BadZipFile, KeyError, ElementTree.ParseError) as error:
            raise ValueError("Invalid DOCX document") from error
        namespace = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        paragraphs = []
        for paragraph in root.findall(".//w:p", namespace):
            text = "".join(node.text or "" for node in paragraph.findall(".//w:t", namespace)).strip()
            if text:
                paragraphs.append(text)
        if not paragraphs:
            raise ValueError("DOCX document contains no readable text")
        return ParsedDocument(
            title=paragraphs[0],
            text="\n".join(paragraphs),
            metadata={"parser": "local", "source_format": "docx"},
        )


RequestFn = Callable[[str, dict[str, str], dict[str, object]], dict[str, str]]


class CompanyApiParser:
    def __init__(self, config: ParserConfig, requester: RequestFn) -> None:
        if not config.endpoint:
            raise ValueError("company API parser requires an endpoint")
        self._config = config
        self._requester = requester

    def parse(self, source: Path) -> ParsedDocument:
        raw = source.read_text(encoding="utf-8")
        response = self._requester(
            self._config.endpoint or "",
            {"Authorization": f"Bearer {self._config.api_key}"} if self._config.api_key else {},
            {"model": self._config.model, "filename": source.name, "content": raw},
        )
        return ParsedDocument(
            title=response["title"],
            text=response["text"],
            metadata={
                "parser": "company_api",
                "model": self._config.model or "",
                "source_format": source.suffix.lower().removeprefix("."),
            },
        )


class LlmParser(CompanyApiParser):
    """OpenAI-compatible parser for a user-selected model or company gateway."""

    def parse(self, source: Path) -> ParsedDocument:
        raw = source.read_text(encoding="utf-8")
        response = self._requester(
            self._config.endpoint or "",
            {"Authorization": f"Bearer {self._config.api_key}"} if self._config.api_key else {},
            {
                "model": self._config.model,
                "messages": [
                    {
                        "role": "system",
                        "content": "Extract a factual title and normalized product requirement text.",
                    },
                    {"role": "user", "content": raw},
                ],
                "response_format": {"type": "json_object"},
            },
        )
        return ParsedDocument(
            title=response["title"],
            text=response["text"],
            metadata={
                "parser": "llm",
                "model": self._config.model or "",
                "source_format": source.suffix.lower().removeprefix("."),
            },
        )


def parser_for(config: ParserConfig, requester: RequestFn | None = None) -> LocalTextParser | CompanyApiParser | LlmParser:
    if config.kind == "local":
        return LocalTextParser()
    if config.kind == "company_api":
        if not config.endpoint:
            raise ValueError("company API parser requires an endpoint")
        if requester is None:
            raise ValueError("company API parser requires a requester")
        return CompanyApiParser(config, requester)
    if config.kind == "llm":
        if not config.endpoint:
            raise ValueError("LLM parser requires an endpoint")
        if not config.model:
            raise ValueError("LLM parser requires a model")
        if requester is None:
            raise ValueError("LLM parser requires a requester")
        return LlmParser(config, requester)
    raise ValueError(f"unsupported parser kind: {config.kind}")
