"use client";

import { ChangeEvent, ClipboardEvent, FormEvent, KeyboardEvent, useEffect, useState } from "react";
import { IntakeEvent, listProviders, listTemplates, runAgent, streamRun, Template, uploadDocument, UploadedDocument } from "../lib/agent-client";
import { clipboardImages, shouldSendOnKeyDown } from "../lib/composer-input";
import { demoRequirement, demoStages } from "../lib/demo-flow";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { uniqueSources, renderPng, downloadDraft } from "../lib/delivery";
import { buildPrototype } from "../lib/product-flow";
import { ProductStage, progressForStage } from "../lib/workflow-progress";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };
type Brief = { problem: string; users: string; metric: string };
type Source = Record<string, unknown>;

const stageLabels: Record<ProductStage, string> = { upload:"需求上传", history:"相似历史需求", template:"模板选择", prototype:"原型生成", technical_review:"技术质疑", prd:"PRD" };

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
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState("");
  const [runId,setRunId] = useState("");
  const [saved,setSaved] = useState("");
  const [showDraft, setShowDraft] = useState(false);
  const progress = progressForStage(stage);
  const titles = uniqueSources(sources);
  const context = { ...brief, template: templateId, template_sections: [sections,format].join("\n"), provider_id: providerId };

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
    if (event.stage === "retrieval_complete") { setSources(event.sources ?? []); setActivity(""); setStage("template"); return; }
    setActivity(""); addMessage("assistant", event.message);
  }

  async function submitMessage() {
    const value = input.trim() || (documents.length ? "请根据上传文档梳理需求" : "");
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
  function viewFlow() {
    setPreviewMode(true);
    setBrief({problem:demoRequirement, users:"设计师", metric:"试用点击率"});
    setSources([{title:"人像精修功能页"},{title:"AI 调色落地页"}]);
    setMessages([{id:"demo",role:"user",content:demoRequirement}]);
    setTemplateId("seo-feature");
    setSections("背景\n目标关键词\n页面结构\n验收标准");
    setFormat("不写卖点");
    setReview("对比图加载失败时是否展示原图？试用按钮如何区分访问来源？");
    setDraft("# Evoto · AI 修图前后对比\n\n## 页面结构\n\n首屏展示同一张照片的处理前后效果，提供免费试用入口。\n\n## 验收标准\n\n- 支持拖动滑杆对比原图\n- FAQ 可展开\n- 试用点击记录来源");
    void renderPng(buildPrototype("Evoto")).then(setPrototype).catch(()=>setError("示例加载失败"));
  }

  function chooseTemplate(id: string) {
    const selected = templates.find((template) => template.id === id);
    if (!selected) return;
    setTemplateId(selected.id); setSections(selected.sections); setFormat(selected.format); if (!previewMode) localStorage.setItem("prd-template", selected.id);
  }

  async function generateDraft() {
    if (previewMode) { setShowDraft(true); return; }
    if (!providerId) { setError("请先在设置中测试连接 PRD 生成模型"); return; }
    setBusy(true); setError("");
    try {
      const result = await runAgent({ ...brief, problem: brief.problem || messages.filter((item) => item.role === "user").map((item) => item.content).join("\n"), evidence: [...sources, ...(review ? [{id:"review",title:"待确认的技术问题",text:review}] : [])], template: templateId, template_sections: [sections, format].filter(Boolean).join("\n"), provider_id: providerId, phase: "generate", prototype_png: prototype });
      if (!result.draft) throw new Error("未生成 PRD");
      setRunId(result.run_id ?? ""); setDraft(result.draft); setShowDraft(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "生成失败"); }
    finally { setBusy(false); }
  }


  async function persist(png = prototype) {
    if (!runId || previewMode) return;
    const response = await fetch("/api/agent/history",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:runId,draft,prototype_png:png})});
    if (!response.ok) throw Error("保存失败，请重试");
    setSaved(draft);
  }

  async function finishEditing() {
    setBusy(true); setError("");
    try { await persist(); setEditing(false); }
    catch { setError("保存失败，请重试"); }
    finally { setBusy(false); }
  }

  async function generateStage(phase: "prototype" | "technical-review") {
    if (previewMode) return;
    setBusy(true); setError("");
    try {
      const {artifact} = await runAgent({...context, problem:"以以下已编辑的 PRD 为准：\n"+draft, phase});
      if (!artifact) throw Error("未收到结果，请重试");
      if (phase === "prototype") { const png=await renderPng(artifact); setPrototype(png); await persist(png); }
      else setReview(artifact);
    } catch (e) { setError(e instanceof Error ? e.message : "生成失败"); }
    finally { setBusy(false); }
  }

  const chat = stage === "upload" || stage === "history";
  const picture = prototype && <figure><img src={prototype} alt="产品原型" /></figure>;
  return <main className="chat-shell">
    <nav className="progress-shell" aria-label="PRD 生成进度"><ol className="progress-list">
      {demoStages.map((step,i)=><li key={step} className={"progress-step progress-"+progress[i]} aria-current={stage===step?"step":undefined}>
        <button disabled={busy || editing || (!previewMode && (progress[i]!=="complete" || (showDraft ? i<2 : i!==0)))} onClick={()=>{setStage(step); if(previewMode) setShowDraft(false);}}>
          <span aria-hidden="true" className="progress-node">{progress[i]==="complete"?"✓":i+1}</span>{stageLabels[step]}
        </button></li>)}
    </ol></nav>
    {previewMode && <div className="bar">示例预览<button className="quiet-button" onClick={()=>location.reload()}>退出预览</button></div>}
    <section className="conversation" aria-label="需求对话">
      {chat && <>
        <div className="message-list" aria-live="polite">{messages.map(m=><div key={m.id} className={"message "+m.role}>{m.content}</div>)}{activity && <div role="status">{activity}…</div>}</div>
        {previewMode ? <div className="stage-actions">{stage==="history" && titles.join(" · ")}<button className="primary-button" onClick={()=>setStage(stage==="upload"?"history":"template")}>下一步</button></div> : <form className="composer" onSubmit={send}>{messages.length === 0 && <div className="demo-actions"><button className="quiet-button" type="button" onClick={loadDemo}>加载示例</button><button className="quiet-button" type="button" onClick={viewFlow}>查看流程</button></div>}{(documents.length > 0 || pastedImages.length > 0) && <div className="attachment-list">{documents.map((item) => <span key={item.id}>{item.title}</span>)}{pastedImages.map((image, index) => <span key={`${image.name}-${index}`}>{image.name}</span>)}</div>}<textarea aria-label="描述需求或上传文档" placeholder="描述需求或上传文档" value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={handleKeyDown} onPaste={handleImagePaste} rows={3} /><div className="composer-actions"><label className="attach-button" htmlFor="chat-upload">上传文档</label><input className="visually-hidden" id="chat-upload" type="file" accept=".md,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleUpload} disabled={busy} /><button className="send-button" disabled={busy || (!input.trim() && !documents.length)} type="submit">发送</button></div></form>}
      </>}
      {!chat && stage!=="prd" && <details className="summary"><summary>原始需求 · {brief.problem.slice(0,32)}{brief.problem.length>32?"…":""}</summary><p>{messages.filter(m=>m.role==="user").map(m=>m.content).join("\n")}</p></details>}
      {stage==="template" && !showDraft && <section className="template-editor">
        <div className="bar"><h2>选择模板</h2><a href="/templates" target="_blank" rel="noreferrer">管理模板 ↗</a></div>
        <details><summary>相似历史需求（{titles.length}）</summary>{titles.map(t=><p key={t}>{t}</p>)}</details>
        <div className="choices">{templates.map(t=><button key={t.id} aria-pressed={templateId===t.id} onClick={()=>chooseTemplate(t.id)}>{t.name}</button>)}</div>
        <label>章节结构<textarea value={sections} onChange={e=>setSections(e.target.value)} onPaste={e=>pasteImageMarker(e,setSections,sections)} rows={6}/></label>
        <label>格式要求<textarea value={format} onChange={e=>setFormat(e.target.value)} onPaste={e=>pasteImageMarker(e,setFormat,format)} placeholder="例如，不写卖点，验收标准用表格" rows={2}/></label>
        <div className="stage-actions"><button className="primary-button" disabled={busy || !sections.trim()} onClick={generateDraft}>{busy?"生成中…":"生成 PRD"}</button></div>
      </section>}
      {stage==="prototype" && <section className="panel"><h2>产品原型</h2>{picture}
        <div className="stage-actions">{!previewMode && <button className="quiet-button" disabled={busy} onClick={()=>generateStage("prototype")}>{busy?"绘制中…":prototype?"重新生成":"生成原型"}</button>}
        <button className="primary-button" disabled={busy} onClick={()=>setStage("technical_review")}>下一步</button></div></section>}
      {stage==="technical_review" && <section className="panel"><h2>技术质疑</h2>
        {review && <Markdown skipHtml>{review}</Markdown>}
        <div className="stage-actions">{!previewMode && <button className="quiet-button" disabled={busy} onClick={()=>generateStage("technical-review")}>发起质疑</button>}
        <button className="primary-button" disabled={busy} onClick={()=>setStage("prd")}>下一步</button></div></section>}
      {(stage==="prd" || (stage==="template" && showDraft)) && <section className="prd-editor">
        <div className="bar">
          <strong>{stage==="template" ? "PRD 草稿" : "PRD"}</strong>
          <div style={{display:"flex", alignItems:"center", gap:8, flexWrap:"wrap"}}>
          <button className="quiet-button" disabled={busy || !draft.trim()} onClick={()=>editing ? finishEditing() : setEditing(true)}>{editing?"保存修改":"编辑"}</button>
          {saved===draft && !editing && !previewMode && <span className="form-status">已保存</span>}
          {stage==="template" ? <button className="primary-button" disabled={editing || busy} onClick={()=>setStage("prototype")}>下一步</button> :
          <button className="primary-button" disabled={editing || !draft.trim()} onClick={()=>downloadDraft(draft,prototype).catch(()=>setError("Word 导出失败"))}>导出 Word</button>}
          </div>
        </div>
        {editing ? <textarea aria-label="PRD" value={draft} onChange={e=>{setDraft(e.target.value);if(!previewMode) setReview("");}} rows={20}/> :
        <article><Markdown skipHtml remarkPlugins={[remarkGfm]} components={{img:()=>null}}>{draft}</Markdown>{stage==="prd" && prototype && <><h2>产品原型</h2>{picture}</>}</article>}
      </section>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  </main>;
}
