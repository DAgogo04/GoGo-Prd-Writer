"use client";

import { ChangeEvent, ClipboardEvent, FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import { IntakeEvent, listProviders, listTemplates, runAgent, streamRun, Template, uploadDocument, UploadedDocument } from "../lib/agent-client";
import { clipboardImages, shouldSendOnKeyDown } from "../lib/composer-input";
import { demoRequirement, demoStages } from "../lib/demo-flow";
import { buildPrototype, reviewRequirement } from "../lib/product-flow";
import { ProductStage, progressForStage } from "../lib/workflow-progress";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };
type Brief = { problem: string; users: string; metric: string };
type Source = Record<string, unknown>;

const stageLabels = ["需求上传", "相似历史需求", "模板选择", "原型生成", "技术质疑", "PRD"];

export function Workbench() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [brief, setBrief] = useState<Brief>({ problem: "", users: "", metric: "" });
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState("standard");
  const [sections, setSections] = useState("");
  const [format, setFormat] = useState("");
  const [stage, setStage] = useState<ProductStage>("upload");
  const [draft, setDraft] = useState("");
  const [prototype, setPrototype] = useState("");
  const [providerId, setProviderId] = useState("");
  const [activity, setActivity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pastedImages, setPastedImages] = useState<File[]>([]);
  const [previewMode, setPreviewMode] = useState(false);
  const progress = useMemo(() => progressForStage(stage), [stage]);
  const selectedTemplate = templates.find((template) => template.id === templateId);

  useEffect(() => {
    listProviders().then((items) => setProviderId(items.find((item) => item.purpose === "chat" && item.active)?.id ?? "")).catch(() => undefined);
    listTemplates().then((items) => {
      setTemplates(items);
      const preferred = localStorage.getItem("prd-template");
      const selected = items.find((item) => item.id === preferred) ?? items[0];
      if (selected) { setTemplateId(selected.id); setSections(selected.sections); setFormat(selected.format); }
    }).catch((reason) => setError(reason instanceof Error ? reason.message : "Agent 服务未启动"));
  }, []);

  function addMessage(role: ChatMessage["role"], content: string) {
    setMessages((items) => [...items, { id: crypto.randomUUID(), role, content }]);
  }

  function applyEvent(event: IntakeEvent) {
    if (event.stage === "intake") { setActivity(event.message); return; }
    if (event.stage === "accept") {
      setBrief((current) => ({ problem: event.brief?.problem ?? current.problem, users: event.brief?.users ?? current.users, metric: event.brief?.metric ?? current.metric }));
      setActivity(""); addMessage("assistant", event.message); return;
    }
    if (event.stage === "retrieval") { setStage("history"); setActivity(event.message); return; }
    if (event.stage === "retrieval_complete") { setSources(event.sources ?? []); setActivity(""); setStage("template"); addMessage("assistant", event.message); return; }
    setActivity(""); addMessage("assistant", event.message);
  }

  async function submitMessage() {
    const value = input.trim();
    if (!value || busy) return;
    setPreviewMode(false);
    setInput(""); setBusy(true); setError("");
    const next = [...messages, { id: crypto.randomUUID(), role: "user" as const, content: value }];
    setMessages(next);
    try { await streamRun(next.map(({ role, content }) => ({ role, content })), applyEvent, documents.map((document) => document.id)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "处理失败"); }
    finally { setBusy(false); setActivity(""); }
  }

  function send(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void submitMessage(); }

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true); setError("");
    try { const uploaded = await uploadDocument(file); setDocuments((items) => [...items.filter((item) => item.id !== uploaded.id), uploaded]); addMessage("assistant", `已上传 ${uploaded.title}`); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "上传失败"); }
    finally { setBusy(false); event.target.value = ""; }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!shouldSendOnKeyDown({ key: event.key, shiftKey: event.shiftKey, isComposing: event.nativeEvent.isComposing })) return;
    event.preventDefault();
    void submitMessage();
  }

  function handleImagePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const images = clipboardImages(event.clipboardData.files);
    if (!images.length) return;
    event.preventDefault();
    setPastedImages((current) => [...current, ...images]);
    setInput((current) => `${current}${current ? "\n" : ""}${images.map((image) => `![${image.name}](图片附件)`).join("\n")}`);
  }

  function pasteImageMarker(event: ClipboardEvent<HTMLTextAreaElement>, update: (value: string) => void, value: string) {
    const images = clipboardImages(event.clipboardData.files);
    if (!images.length) return;
    event.preventDefault();
    update(`${value}${value ? "\n" : ""}${images.map((image) => `![${image.name}](图片附件)`).join("\n")}`);
  }

  function loadDemo() { setPreviewMode(false); setInput(demoRequirement); setError(""); }
  function viewFlow() { setPreviewMode(true); setStage("upload"); setMessages([{ id: "demo", role: "assistant", content: "示例流程" }]); setSources([{ id: "demo-source", title: "示例历史 PRD" }]); setSections("背景\n目标\n用户故事\n验收标准"); setFormat("简洁输出"); }

  function chooseTemplate(id: string) {
    const selected = templates.find((template) => template.id === id);
    if (!selected) return;
    setTemplateId(selected.id); setSections(selected.sections); setFormat(selected.format); localStorage.setItem("prd-template", selected.id);
  }

  async function generateDraft() {
    if (!providerId) { setError("请先在设置中测试连接 PRD 生成模型"); return; }
    setBusy(true); setError("");
    try {
      const result = await runAgent({ ...brief, problem: brief.problem || messages.filter((item) => item.role === "user").map((item) => item.content).join("\n"), evidence: sources, template: templateId, template_sections: [sections, format].filter(Boolean).join("\n"), provider_id: providerId, phase: "generate" });
      if (!result.draft) throw new Error("未生成 PRD");
      setDraft(result.draft); setStage("prd");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "生成失败"); }
    finally { setBusy(false); }
  }

  function generatePrototype() { setPrototype(buildPrototype(brief.problem || selectedTemplate?.name || "PRD")); }
  function technicalReview() { const issues = reviewRequirement(brief, sections, Boolean(prototype)); addMessage("assistant", issues.length > 0 ? issues.join("\n") : "未发现缺项"); }
  function downloadDraft() { const url = URL.createObjectURL(new Blob([draft], { type: "text/markdown;charset=utf-8" })); const link = document.createElement("a"); link.href = url; link.download = "product-requirements.md"; link.click(); URL.revokeObjectURL(url); }

  return <main className="chat-shell">
    <nav className="progress-shell" aria-label="PRD 生成进度"><ol className="progress-list">{stageLabels.map((label, index) => <li className={`progress-step progress-${progress[index]}${previewMode ? " previewable" : ""}`} aria-current={progress[index] === "current" ? "step" : undefined} key={label} onClick={() => previewMode && setStage(demoStages[index])}><span className="progress-node" aria-hidden="true">{progress[index] === "complete" ? "✓" : index + 1}</span><span>{label}</span></li>)}</ol></nav>
    <section className={messages.length === 0 ? "conversation empty" : "conversation"} aria-label="需求对话">
      <div className="message-list" aria-live="polite">{messages.map((message) => <div className={`message ${message.role}`} key={message.id}>{message.content.split("\n").map((line, index) => <p key={`${message.id}-${index}`}>{line}</p>)}</div>)}{activity && <div className="message assistant loading">{activity}</div>}</div>
      {(stage === "history" || stage === "template") && <div className="source-list">{sources.map((source, index) => <span key={String(source.id ?? index)}>{String(source.title ?? "历史 PRD")}</span>)}</div>}
      {stage === "template" && <section className="template-editor"><select aria-label="模板选择" value={templateId} onChange={(event) => chooseTemplate(event.target.value)}>{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select><textarea aria-label="模板字段" value={sections} onChange={(event) => setSections(event.target.value)} onPaste={(event) => pasteImageMarker(event, setSections, sections)} rows={8} /><textarea aria-label="格式要求" placeholder="格式要求" value={format} onChange={(event) => setFormat(event.target.value)} onPaste={(event) => pasteImageMarker(event, setFormat, format)} rows={3} /><div className="stage-actions"><button className="primary-button" type="button" onClick={() => setStage("prototype")}>下一步</button></div></section>}
      {stage === "prototype" && <div className="stage-actions"><button className="primary-button" type="button" onClick={generatePrototype}>生成原型</button><button className="quiet-button" type="button" onClick={() => setStage("technical_review")}>下一步</button></div>}
      {prototype && <iframe className="prototype-frame" title="生成的原型" srcDoc={prototype} sandbox="allow-forms" />}
      {stage === "technical_review" && <div className="stage-actions"><button className="quiet-button" type="button" onClick={technicalReview}>技术质疑</button><button className="primary-button" disabled={busy} type="button" onClick={generateDraft}>生成 PRD</button></div>}
      {stage === "prd" && <section className="prd-editor"><textarea aria-label="PRD" value={draft} onChange={(event) => setDraft(event.target.value)} rows={20} /><div className="stage-actions"><button className="quiet-button" type="button" onClick={downloadDraft}>导出 Markdown</button></div></section>}
      <form className="composer" onSubmit={send}>{messages.length === 0 && <div className="demo-actions"><button className="quiet-button" type="button" onClick={loadDemo}>加载示例</button><button className="quiet-button" type="button" onClick={viewFlow}>查看流程</button></div>}{(documents.length > 0 || pastedImages.length > 0) && <div className="attachment-list">{documents.map((item) => <span key={item.id}>{item.title}</span>)}{pastedImages.map((image, index) => <span key={`${image.name}-${index}`}>{image.name}</span>)}</div>}<textarea aria-label="描述需求或上传文档" placeholder="描述需求或上传文档" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={handleKeyDown} onPaste={handleImagePaste} rows={3} /><div className="composer-actions"><label className="attach-button" htmlFor="chat-upload">上传文档</label><input className="visually-hidden" id="chat-upload" type="file" accept=".md,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleUpload} disabled={busy} /><button className="send-button" disabled={busy || !input.trim()} type="submit">发送</button></div>{error && <p className="form-error" role="alert">{error}</p>}</form>
    </section>
  </main>;
}
