"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { listProviders, runAgent, savePreference, uploadDocument, UploadedDocument } from "../lib/agent-client";
import { buildPrototype, reviewDraft } from "../lib/product-flow";
import { ProductStage, progressForStage } from "../lib/workflow-progress";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };
type Brief = { problem: string; users: string; metric: string };
type MissingField = "users" | "metric";

const stageLabels = ["需求梳理", "知识检索", "技术拷问", "原型生成", "PRD"];

export function Workbench() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [brief, setBrief] = useState<Brief>({ problem: "", users: "", metric: "" });
  const [missingFields, setMissingFields] = useState<MissingField[]>([]);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [stage, setStage] = useState<ProductStage>("requirements");
  const [skipped, setSkipped] = useState<Set<ProductStage>>(new Set());
  const [draft, setDraft] = useState("");
  const [prototype, setPrototype] = useState("");
  const [providerId, setProviderId] = useState("");
  const [template, setTemplate] = useState("standard");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [memoryCandidate, setMemoryCandidate] = useState("");
  const progress = useMemo(() => progressForStage(stage, skipped), [stage, skipped]);

  useEffect(() => {
    listProviders().then((items) => setProviderId(items.find((item) => item.purpose !== "embedding" && item.active)?.id ?? "")).catch(() => undefined);
    setTemplate(localStorage.getItem("prd-template") ?? "standard");
  }, []);

  function addMessage(role: ChatMessage["role"], content: string) {
    setMessages((items) => [...items, { id: crypto.randomUUID(), role, content }]);
  }

  async function generate(nextBrief: Brief) {
    if (!providerId) {
      setError("请先在设置中测试连接模型");
      return;
    }
    setBusy(true);
    setError("");
    setStage("retrieval");
    try {
      const result = await runAgent({ ...nextBrief, template, provider_id: providerId });
      if (result.status === "awaiting_input") {
        const fields: MissingField[] = [];
        if (!nextBrief.users) fields.push("users");
        if (!nextBrief.metric) fields.push("metric");
        setMissingFields(fields);
        setStage("requirements");
        addMessage("assistant", questionFor(fields[0]));
        return;
      }
      if (!result.draft) throw new Error("未生成 PRD");
      setDraft(result.draft);
      setStage("technical_review");
      addMessage("assistant", "初稿已生成。是否进行技术拷问？");
    } catch (reason) {
      setStage("requirements");
      setError(reason instanceof Error ? reason.message : "生成失败");
    } finally {
      setBusy(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = input.trim();
    if (!value || busy) return;
    setInput("");
    addMessage("user", value);
    if (looksLikePreference(value)) setMemoryCandidate(value);

    if (missingFields.length > 0) {
      const [field, ...remaining] = missingFields;
      const nextBrief = { ...brief, [field]: value };
      setBrief(nextBrief);
      setMissingFields(remaining);
      if (remaining.length > 0) addMessage("assistant", questionFor(remaining[0]));
      else await generate(nextBrief);
      return;
    }

    const nextBrief = brief.problem ? { ...brief, problem: `${brief.problem}\n${value}` } : { ...brief, problem: value };
    setBrief(nextBrief);
    await generate(nextBrief);
  }

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const uploaded = await uploadDocument(file);
      setDocuments((items) => [...items.filter((item) => item.id !== uploaded.id), uploaded]);
      addMessage("assistant", `已添加 ${uploaded.title}`);
    } catch {
      setError("上传失败");
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  function runTechnicalReview() {
    const issues = reviewDraft(draft);
    addMessage("assistant", issues.length > 0 ? issues.join("\n") : "未发现缺项");
    setStage("prototype");
  }

  function skipTechnicalReview() {
    setSkipped((items) => new Set(items).add("technical_review"));
    setStage("prototype");
  }

  function generatePrototype() {
    setPrototype(buildPrototype(brief.problem.split("\n")[0]));
    setStage("prd");
  }

  function skipPrototype() {
    setSkipped((items) => new Set(items).add("prototype"));
    setStage("prd");
  }

  async function confirmMemory() {
    await savePreference(memoryCandidate, template === "seo-feature" ? "seo" : "global");
    setMemoryCandidate("");
    addMessage("assistant", "已记住");
  }

  function downloadDraft() {
    const url = URL.createObjectURL(new Blob([draft], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "product-requirements.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="chat-shell">
      <nav className="progress-shell" aria-label="PRD 生成进度">
        <ol className="progress-list">{stageLabels.map((label, index) => <li className={`progress-step progress-${progress[index]}`} aria-current={progress[index] === "current" ? "step" : undefined} key={label}><span className="progress-node" aria-hidden="true">{progress[index] === "complete" ? "✓" : index + 1}</span><span>{label}{index === 2 || index === 3 ? <small>可跳过</small> : null}</span></li>)}</ol>
      </nav>

      <section className={messages.length === 0 ? "conversation empty" : "conversation"} aria-label="需求对话">
        <div className="message-list" aria-live="polite">
          {messages.map((message) => <div className={`message ${message.role}`} key={message.id}>{message.content.split("\n").map((line) => <p key={line}>{line}</p>)}</div>)}
          {busy && <div className="message assistant loading">处理中</div>}
        </div>

        {stage === "technical_review" && <div className="stage-actions"><button className="primary-button" type="button" onClick={runTechnicalReview}>技术拷问</button><button className="quiet-button" type="button" onClick={skipTechnicalReview}>跳过技术拷问</button></div>}
        {stage === "prototype" && <div className="stage-actions"><button className="primary-button" type="button" onClick={generatePrototype}>生成原型</button><button className="quiet-button" type="button" onClick={skipPrototype}>跳过原型</button></div>}
        {prototype && <iframe className="prototype-frame" title="生成的原型" srcDoc={prototype} sandbox="allow-forms" />}
        {stage === "prd" && <section className="prd-editor"><textarea aria-label="PRD" value={draft} onChange={(event) => setDraft(event.target.value)} rows={20} /><button className="quiet-button" type="button" onClick={downloadDraft}>导出 Markdown</button></section>}
        {memoryCandidate && <div className="memory-prompt"><span>记住这条偏好？</span><button type="button" onClick={confirmMemory}>记住</button><button type="button" onClick={() => setMemoryCandidate("")}>不用</button></div>}

        <form className="composer" onSubmit={send}>
          {documents.length > 0 && <div className="attachment-list">{documents.map((item) => <span key={item.id}>{item.title}</span>)}</div>}
          <textarea aria-label="描述需求或上传文档" placeholder="描述需求或上传文档" value={input} onChange={(event) => setInput(event.target.value)} rows={3} />
          <div className="composer-actions"><label className="attach-button" htmlFor="chat-upload">上传文档</label><input className="visually-hidden" id="chat-upload" type="file" accept=".md,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleUpload} disabled={busy} /><button className="send-button" disabled={busy || !input.trim()} type="submit">发送</button></div>
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
      </section>
    </main>
  );
}

function questionFor(field?: MissingField): string {
  return field === "users" ? "目标用户是谁？" : "成功指标是什么？";
}

function looksLikePreference(value: string): boolean {
  return /(不要|不用|默认|以后|按照之前|偏好)/.test(value);
}
