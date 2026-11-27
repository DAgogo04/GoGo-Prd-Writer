"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";

import { AgentResult, listPreferences, listProviders, Preference, ProviderPublic, runAgent, savePreference, saveProvider, uploadDocument, UploadedDocument } from "../lib/agent-client";
import { resolveWorkflowProgress } from "../lib/workflow-progress";

const workflowSteps = ["需求输入", "上下文", "模板选择", "PRD 生成", "编辑器"];

export function Workbench() {
  const [problem, setProblem] = useState("提升新用户的结账转化率");
  const [users, setUsers] = useState("");
  const [metric, setMetric] = useState("");
  const [result, setResult] = useState<AgentResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("standard");
  const [draft, setDraft] = useState("");
  const [providers, setProviders] = useState<ProviderPublic[]>([]);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [providerKind, setProviderKind] = useState("deepseek");
  const [providerModel, setProviderModel] = useState("deepseek-chat");
  const [providerUrl, setProviderUrl] = useState("https://api.deepseek.com/v1");
  const [providerKey, setProviderKey] = useState("");
  const [providerStatus, setProviderStatus] = useState("");
  const [memories, setMemories] = useState<Preference[]>([]);
  const [memoryText, setMemoryText] = useState("");
  const progress = useMemo(() => resolveWorkflowProgress({
    hasBrief: result !== null,
    hasContext: documents.length > 0 || memories.length > 0,
    hasTemplate: Boolean(selectedTemplate),
    hasDraft: Boolean(draft),
  }), [documents.length, draft, memories.length, result, selectedTemplate]);

  useEffect(() => {
    listProviders().then((items) => {
      setProviders(items);
      setSelectedProvider((current) => current || items[0]?.id || "");
    }).catch(() => undefined);
    listPreferences().then(setMemories).catch(() => undefined);
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      const nextResult = await runAgent({ problem, users, metric, template: selectedTemplate, provider_id: selectedProvider });
      setResult(nextResult);
      setDraft(nextResult.draft ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Agent 请求失败，请稍后重试。");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleProviderKind(kind: string) {
    setProviderKind(kind);
    if (kind === "deepseek") { setProviderModel("deepseek-chat"); setProviderUrl("https://api.deepseek.com/v1"); }
    if (kind === "openai") { setProviderModel("gpt-5-mini"); setProviderUrl("https://api.openai.com/v1"); }
    if (kind === "custom") { setProviderModel(""); setProviderUrl(""); }
  }

  async function handleProviderSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProviderStatus("正在加密保存…");
    try {
      const id = `${providerKind}-${Date.now()}`;
      const saved = await saveProvider({ id, kind: providerKind, model: providerModel, base_url: providerUrl, api_key: providerKey });
      setProviders((items) => [...items.filter((item) => item.id !== saved.id), saved]);
      setSelectedProvider(saved.id);
      setProviderKey("");
      setProviderStatus("已加密保存，可用于生成");
    } catch (reason) {
      setProviderStatus(reason instanceof Error ? reason.message : "保存失败");
    }
  }

  async function handleMemorySave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!memoryText.trim()) return;
    try {
      const saved = await savePreference(memoryText, selectedTemplate === "seo-feature" ? "seo" : "global");
      setMemories((items) => [...items, saved]);
      setMemoryText("");
    } catch (reason) {
      setUploadError(reason instanceof Error ? reason.message : "偏好保存失败");
    }
  }

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setUploadError("");
    try {
      const uploaded = await uploadDocument(file);
      setDocuments((current) => [...current.filter((item) => item.id !== uploaded.id), uploaded]);
    } catch (reason) {
      setUploadError(reason instanceof Error ? reason.message : "文档上传失败，请重试。");
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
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
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">TEAM KNOWLEDGE TO PRD</p>
          <h1>PRD Writer</h1>
        </div>
        <button className="outline-button" type="button" onClick={() => setShowSettings((value) => !value)} aria-expanded={showSettings}>模型设置</button>
      </header>

      {showSettings && <section className="settings-panel" aria-labelledby="model-settings-title">
        <div><p className="eyebrow">BYOK · 密钥仅服务端可见</p><h2 id="model-settings-title">连接你的模型或公司 API</h2><p>支持 DeepSeek、OpenAI 与任意 OpenAI-compatible HTTPS 接口。</p></div>
        <form className="settings-form" onSubmit={handleProviderSave}>
          <label htmlFor="provider-kind">类型</label><select id="provider-kind" value={providerKind} onChange={(event) => handleProviderKind(event.target.value)}><option value="deepseek">DeepSeek</option><option value="openai">OpenAI</option><option value="custom">公司 / 自定义 API</option></select>
          <label htmlFor="provider-url">API 地址</label><input id="provider-url" type="url" value={providerUrl} onChange={(event) => setProviderUrl(event.target.value)} required />
          <label htmlFor="provider-model">模型名称</label><input id="provider-model" value={providerModel} onChange={(event) => setProviderModel(event.target.value)} required />
          <label htmlFor="provider-key">API Key</label><input id="provider-key" type="password" autoComplete="new-password" value={providerKey} onChange={(event) => setProviderKey(event.target.value)} required />
          <button className="primary-button" type="submit">保存模型</button><p className="status" aria-live="polite">{providerStatus}</p>
        </form>
      </section>}

      <nav className="progress-shell" aria-label="PRD 生成进度">
        <ol className="progress-list">
          {workflowSteps.map((label, index) => {
            const status = progress[index];
            return (
              <li className={`progress-step progress-${status}`} key={label} aria-current={status === "current" ? "step" : undefined}>
                <span className="progress-node" aria-hidden="true">{status === "complete" ? "✓" : index + 1}</span>
                <span className="progress-label">{label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="workspace" aria-label="PRD 写作工作台">
        <aside className="sidebar">
          <p className="section-label">工作区</p>
          <button className="nav-item nav-item-active" type="button">新需求</button>
          <button className="nav-item" type="button">历史 PRD</button>
          <button className="nav-item" type="button">模板</button>
          <div className="source-card">
            <p className="section-label">上下文文档</p>
            <label className="upload-button" htmlFor="source-upload">{isUploading ? "正在解析…" : "上传 MD / TXT / DOCX"}</label>
            <input id="source-upload" className="visually-hidden" type="file" accept=".md,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={handleUpload} disabled={isUploading} />
            {documents.map((item) => <p className="source-name" key={item.id}>{item.title}</p>)}
            <p className="inline-error" aria-live="polite">{uploadError}</p>
          </div>
          <div className="memory-card">
            <p className="section-label">已确认偏好</p>
            <ul>
              {memories.map((memory) => <li key={memory.id}>{memory.text}</li>)}
            </ul>
            <form className="memory-form" onSubmit={handleMemorySave}>
              <label className="visually-hidden" htmlFor="memory-text">新增确认偏好</label>
              <input id="memory-text" value={memoryText} onChange={(event) => setMemoryText(event.target.value)} placeholder="例如：SEO 页面不写卖点" />
              <button className="text-button" type="submit">确认并记住</button>
            </form>
          </div>
        </aside>

        <section className="brief-panel" aria-labelledby="brief-title">
          <div className="panel-heading">
            <p className="eyebrow">STEP 01</p>
            <h2 id="brief-title">描述这次需求</h2>
            <p>Agent 会先补齐缺失信息，再检索团队知识库。</p>
          </div>
          <form onSubmit={handleSubmit} className="brief-form">
            <label htmlFor="problem">要解决的问题</label>
            <textarea id="problem" value={problem} onChange={(event) => setProblem(event.target.value)} rows={4} required />
            <label htmlFor="users">目标用户</label>
            <input id="users" value={users} onChange={(event) => setUsers(event.target.value)} placeholder="例如：回访的移动端用户" />
            <label htmlFor="metric">成功指标</label>
            <input id="metric" value={metric} onChange={(event) => setMetric(event.target.value)} placeholder="例如：结账转化率" />
            <label htmlFor="template">PRD 模板</label>
            <select id="template" value={selectedTemplate} onChange={(event) => setSelectedTemplate(event.target.value)}>
              <option value="standard">标准功能 PRD</option>
              <option value="seo-feature">SEO Feature 页面</option>
              <option value="experiment">实验与增长需求</option>
            </select>
            <label htmlFor="provider">生成模型</label>
            <select id="provider" value={selectedProvider} onChange={(event) => setSelectedProvider(event.target.value)}>
              <option value="">内置规则草稿（无需 API）</option>
              {providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.model} · {provider.kind}</option>)}
            </select>
            <button className="primary-button" disabled={isSubmitting} type="submit">
              {isSubmitting ? "正在分析…" : "开始 Agent 分析"}
            </button>
            <p className="status" aria-live="polite">{error || (result ? `当前状态：${result.status}` : "")}</p>
          </form>
        </section>

        <section className="output-panel" aria-labelledby="output-title">
          <div className="panel-heading">
            <p className="eyebrow">STEP 02</p>
            <h2 id="output-title">证据与草稿</h2>
          </div>
          {!result && <p className="empty-state">提交需求后，这里会展示追问、知识来源与可编辑 PRD 草稿。</p>}
          {result?.questions && <div className="question-card"><strong>Agent 需要确认</strong><ul>{result.questions.map((question) => <li key={question}>{question}</li>)}</ul></div>}
          {draft && <article className="draft-editor"><label htmlFor="prd-draft">可编辑 PRD 草稿</label><textarea id="prd-draft" value={draft} onChange={(event) => setDraft(event.target.value)} rows={20} /><button className="outline-button" type="button" onClick={downloadDraft}>导出 Markdown</button></article>}
          {result?.evidence_ids && <div className="evidence-card"><strong>来源证据</strong><p>{result.evidence_ids.join(" · ")}</p></div>}
        </section>
      </section>
    </main>
  );
}
