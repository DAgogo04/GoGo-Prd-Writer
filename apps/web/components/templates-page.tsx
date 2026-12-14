"use client";

import { ClipboardEvent, FormEvent, useEffect, useState } from "react";
import { deleteTemplate, listTemplates, saveTemplate, Template, TemplateInput, updateTemplate } from "../lib/agent-client";
import { clipboardImages } from "../lib/composer-input";

const emptyTemplate: TemplateInput = { name: "", sections: "背景\n目标\n验收标准", format: "" };

export function TemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selected, setSelected] = useState("standard");
  const [editing, setEditing] = useState<(TemplateInput & { id?: string }) | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setSelected(localStorage.getItem("prd-template") ?? "standard");
    listTemplates().then(setTemplates).catch(() => setStatus("Agent 服务未启动"));
  }, []);

  function choose(id: string) { setSelected(id); localStorage.setItem("prd-template", id); }
  function pasteImageMarker(event: ClipboardEvent<HTMLTextAreaElement>, field: "sections" | "format") {
    const images = clipboardImages(event.clipboardData.files);
    if (!images.length || !editing) return;
    event.preventDefault();
    setEditing({ ...editing, [field]: `${editing[field]}${editing[field] ? "\n" : ""}${images.map((image) => `![${image.name}](图片附件)`).join("\n")}` });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    try {
      const saved = editing.id ? await updateTemplate(editing.id, editing) : await saveTemplate(editing);
      setTemplates((items) => editing.id ? items.map((item) => item.id === saved.id ? saved : item) : [...items, saved]);
      setEditing(null); choose(saved.id); setStatus("");
    } catch (error) { setStatus(error instanceof Error ? error.message : "保存失败"); }
  }
  async function remove(template: Template) {
    try { await deleteTemplate(template.id); setTemplates((items) => items.filter((item) => item.id !== template.id)); if (selected === template.id) choose("standard"); }
    catch (error) { setStatus(error instanceof Error ? error.message : "删除失败"); }
  }

  return <main className="page-shell"><div className="page-title"><h1>模板</h1></div>
    <div className="page-actions"><button className="primary-button" type="button" onClick={() => setEditing(emptyTemplate)}>新建模板</button><span className="form-status" aria-live="polite">{status}</span></div>
    {editing && <form className="template-form" onSubmit={submit}><input aria-label="模板名称" placeholder="模板名称" value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} required /><textarea aria-label="模板字段" value={editing.sections} onChange={(event) => setEditing({ ...editing, sections: event.target.value })} onPaste={(event) => pasteImageMarker(event, "sections")} rows={8} required /><textarea aria-label="格式要求" placeholder="格式要求" value={editing.format} onChange={(event) => setEditing({ ...editing, format: event.target.value })} onPaste={(event) => pasteImageMarker(event, "format")} rows={3} /><div className="stage-actions"><button className="primary-button" type="submit">保存</button><button className="quiet-button" type="button" onClick={() => setEditing(null)}>取消</button></div></form>}
    <div className="template-list">{templates.map((template) => <div className={selected === template.id ? "template-option selected" : "template-option"} key={template.id}><button type="button" onClick={() => choose(template.id)}><span>{template.name}</span><span>{selected === template.id ? "当前" : "选择"}</span></button>{!template.built_in && <><button className="quiet-button" type="button" onClick={() => setEditing(template)}>编辑</button><button className="delete-button" type="button" onClick={() => remove(template)}>删除</button></>}</div>)}</div>
  </main>;
}
