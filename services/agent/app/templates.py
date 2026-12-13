import sqlite3
from pathlib import Path
from uuid import uuid4


BUILT_IN_TEMPLATES = (
    {"id": "standard", "name": "通用", "sections": "背景\n目标\n范围\n用户故事\n验收标准\n指标\n风险", "format": "", "built_in": True},
    {"id": "seo-feature", "name": "SEO 功能页", "sections": "背景\n目标关键词\n页面结构\n内容要求\n验收标准\n指标", "format": "", "built_in": True},
    {"id": "experiment", "name": "实验", "sections": "背景\n假设\n实验分组\n护栏指标\n结果判定\n发布条件", "format": "", "built_in": True},
)


class TemplateStore:
    def __init__(self, database: str | Path) -> None:
        self._database = Path(database)
        self._database.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                "CREATE TABLE IF NOT EXISTS templates (id TEXT PRIMARY KEY, name TEXT NOT NULL, sections TEXT NOT NULL, format TEXT NOT NULL)"
            )

    def list(self) -> list[dict[str, object]]:
        with self._connect() as connection:
            rows = connection.execute("SELECT id, name, sections, format FROM templates ORDER BY rowid").fetchall()
        return [*BUILT_IN_TEMPLATES, *[{"id": row[0], "name": row[1], "sections": row[2], "format": row[3], "built_in": False} for row in rows]]

    def save(self, name: str, sections: str, format: str) -> dict[str, object]:
        cleaned_name, cleaned_sections, cleaned_format = self._clean(name, sections, format)
        template = {"id": str(uuid4()), "name": cleaned_name, "sections": cleaned_sections, "format": cleaned_format, "built_in": False}
        with self._connect() as connection:
            connection.execute("INSERT INTO templates(id, name, sections, format) VALUES (?, ?, ?, ?)", (template["id"], template["name"], template["sections"], template["format"]))
        return template

    def update(self, template_id: str, name: str, sections: str, format: str) -> dict[str, object]:
        if template_id in {item["id"] for item in BUILT_IN_TEMPLATES}:
            raise ValueError("Built-in templates cannot be changed")
        cleaned_name, cleaned_sections, cleaned_format = self._clean(name, sections, format)
        with self._connect() as connection:
            updated = connection.execute("UPDATE templates SET name = ?, sections = ?, format = ? WHERE id = ?", (cleaned_name, cleaned_sections, cleaned_format, template_id)).rowcount
        if not updated:
            raise KeyError(template_id)
        return {"id": template_id, "name": cleaned_name, "sections": cleaned_sections, "format": cleaned_format, "built_in": False}

    def delete(self, template_id: str) -> bool:
        if template_id in {item["id"] for item in BUILT_IN_TEMPLATES}:
            return False
        with self._connect() as connection:
            return bool(connection.execute("DELETE FROM templates WHERE id = ?", (template_id,)).rowcount)

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self._database)

    @staticmethod
    def _clean(name: str, sections: str, format: str) -> tuple[str, str, str]:
        cleaned_name, cleaned_sections, cleaned_format = name.strip(), sections.strip(), format.strip()
        if not cleaned_name or not cleaned_sections:
            raise ValueError("Template name and sections are required")
        return cleaned_name, cleaned_sections, cleaned_format
