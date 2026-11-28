"use client";

import { useState } from "react";

const templates = [
  { id: "standard", name: "标准功能 PRD" },
  { id: "seo-feature", name: "SEO Feature 页面" },
  { id: "experiment", name: "实验与增长需求" },
];

export function TemplatesPage() {
  const [selected, setSelected] = useState(() => typeof window === "undefined" ? "standard" : localStorage.getItem("prd-template") ?? "standard");
  function choose(id: string) { setSelected(id); localStorage.setItem("prd-template", id); }
  return <main className="page-shell"><div className="page-title"><h1>模板</h1></div><div className="template-list">{templates.map((template) => <button className={selected === template.id ? "template-option selected" : "template-option"} type="button" onClick={() => choose(template.id)} key={template.id}><span>{template.name}</span><span>{selected === template.id ? "当前" : "选择"}</span></button>)}</div></main>;
}
