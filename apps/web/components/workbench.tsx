"use client";

import { FormEvent, useState } from "react";

import { AgentResult, runAgent } from "../lib/agent-client";

const savedMemories = [
  "SEO feature 页面默认不写卖点",
  "验收标准使用可量化的完成条件",
];

export function Workbench() {
  const [problem, setProblem] = useState("提升新用户的结账转化率");
  const [users, setUsers] = useState("");
  const [metric, setMetric] = useState("");
  const [result, setResult] = useState<AgentResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      setResult(await runAgent({ problem, users, metric }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Agent 请求失败，请稍后重试。");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">TEAM KNOWLEDGE TO PRD</p>
          <h1>PRD Writer</h1>
        </div>
        <button className="outline-button" type="button">管理知识库</button>
      </header>

      <section className="workspace" aria-label="PRD 写作工作台">
        <aside className="sidebar">
          <p className="section-label">工作区</p>
          <button className="nav-item nav-item-active" type="button">新需求</button>
          <button className="nav-item" type="button">历史 PRD</button>
          <button className="nav-item" type="button">模板</button>
          <div className="memory-card">
            <p className="section-label">已确认偏好</p>
            <ul>
              {savedMemories.map((memory) => <li key={memory}>{memory}</li>)}
            </ul>
            <button className="text-button" type="button">查看与编辑记忆</button>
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
          {result?.draft && <article className="draft"><pre>{result.draft}</pre></article>}
          {result?.evidence_ids && <div className="evidence-card"><strong>来源证据</strong><p>{result.evidence_ids.join(" · ")}</p></div>}
        </section>
      </section>
    </main>
  );
}
