"use client";

import { FormEvent, useEffect, useState } from "react";
import { deletePreference, getIntakePrompt, listPreferences, listProviders, Preference, ProviderPublic, saveIntakePrompt, saveProvider, verifyProvider } from "../lib/agent-client";

export function SettingsPage() {
  const [providers, setProviders] = useState<ProviderPublic[]>([]);
  const [memories, setMemories] = useState<Preference[]>([]);
  const [kind, setKind] = useState("deepseek");
  const [purpose, setPurpose] = useState<"chat" | "embedding" | "rerank">("chat");
  const [model, setModel] = useState("deepseek-chat");
  const [baseUrl, setBaseUrl] = useState("https://api.deepseek.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const current = providers.find(p=>p.purpose===purpose && p.kind===kind && p.model===model && p.base_url===baseUrl);
  const memoryProvider = providers.find(p=>p.purpose==="memory");
  const [mem0Key, setMem0Key] = useState("");
  const [mem0Status, setMem0Status] = useState("");
  const [intakePrompt, setIntakePrompt] = useState("");
  const [promptStatus, setPromptStatus] = useState("");

  useEffect(() => {
    Promise.all([listProviders(), listPreferences(), getIntakePrompt()])
      .then(([providerItems, memoryItems, prompt]) => { setProviders(providerItems); const active=providerItems.find(p=>p.purpose==="chat" && p.active); if(active){setModel(active.model);setKind(active.kind);setBaseUrl(active.base_url);} setMemories(memoryItems); setIntakePrompt(prompt); })
      .catch(() => setStatus("无法读取设置"));
  }, []);

  function changeKind(value: string) {
    setStatus(""); setApiKey(""); setKind(value);
    const saved = providers.find(p=>p.kind===value && p.purpose===purpose);
    if(saved){setModel(saved.model);setBaseUrl(saved.base_url);return;}
    if (value === "deepseek") { setModel("deepseek-chat"); setBaseUrl("https://api.deepseek.com/v1"); }
    if (value === "openai") { setModel("gpt-5-mini"); setBaseUrl("https://api.openai.com/v1"); }
    if (value === "custom") { setModel(""); setBaseUrl(""); }
    if (value === "tongyi") {
      if (purpose === "rerank") { setModel("qwen3-rerank"); setBaseUrl("https://dashscope.aliyuncs.com/api/v1/services/rerank/text-rerank"); }
      else if (purpose === "embedding") { setModel("text-embedding-v4"); setBaseUrl("https://dashscope.aliyuncs.com/compatible-mode/v1"); }
      else { setModel("qwen3-flash"); setBaseUrl("https://dashscope.aliyuncs.com/compatible-mode/v1"); }
    }
  }

  function changePurpose(value: "chat" | "embedding" | "rerank") {
    setStatus(""); setApiKey(""); setPurpose(value);
    const saved = providers.find(p=>p.purpose===value && p.active);
    if(saved){setModel(saved.model);setBaseUrl(saved.base_url);setKind(saved.kind);return;}
    if (value === "embedding") {
      setKind("tongyi"); setModel("text-embedding-v4"); setBaseUrl("https://dashscope.aliyuncs.com/compatible-mode/v1");
    } else if (value === "rerank") {
      setKind("tongyi"); setModel("qwen3-rerank"); setBaseUrl("https://dashscope.aliyuncs.com/api/v1/services/rerank/text-rerank");
    } else {
      setKind("deepseek");
      setModel("deepseek-chat");
      setBaseUrl("https://api.deepseek.com/v1");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const saved = await saveProvider({ id: `${purpose}-${kind}-main`, kind, model, base_url: baseUrl, api_key: apiKey, purpose });
      setProviders((items) => [...items.filter((item) => item.id !== saved.id), saved]);
      setApiKey("");
      await verify(saved.id);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function verify(id:string) {
    if (!id) return;
    setSaving(true);
    setStatus("");
    try {
      const verified = await verifyProvider(id);
      setProviders(await listProviders());
      setStatus("已连接");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "连接失败");
    } finally {
      setSaving(false);
    }
  }

  async function removeMemory(id: string) {
    try {
      await deletePreference(id);
      setMemories((items) => items.filter((item) => item.id !== id));
    } catch {
      setStatus("删除失败");
    }
  }

  async function testMem0(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMem0Status("");
    try {
      const saved = !mem0Key && memoryProvider ? memoryProvider : await saveProvider({ id: "mem0-main", kind: "mem0", model: "mem0", base_url: "https://api.mem0.ai", api_key: mem0Key, purpose: "memory" });
      const verified = await verifyProvider(saved.id);
      setProviders((items) => [...items.filter((item) => item.id !== verified.id), verified]);
      setMem0Key("");
      setMem0Status("已连接");
    } catch (error) {
      setMem0Status(error instanceof Error ? error.message : "连接失败");
    } finally {
      setSaving(false);
    }
  }

  async function submitPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setPromptStatus("");
    try {
      const saved = await saveIntakePrompt(intakePrompt);
      setIntakePrompt(saved); setPromptStatus("已保存");
    } catch {
      setPromptStatus("保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page-shell">
      <AppPageTitle title="设置" />
      <section className="settings-section" aria-labelledby="model-heading">
        <h2 id="model-heading">模型</h2>
        <form className="settings-form" onSubmit={submit}>
          <label htmlFor="provider-purpose">用途</label>
          <select id="provider-purpose" value={purpose} onChange={(event) => changePurpose(event.target.value as "chat" | "embedding" | "rerank")}>
            <option value="chat">PRD 生成</option><option value="embedding">知识检索</option><option value="rerank">重排序</option>
          </select>
          <label htmlFor="provider-kind">类型</label>
          <select id="provider-kind" value={kind} onChange={(event) => changeKind(event.target.value)}>
            <option value="deepseek">DeepSeek</option><option value="openai">OpenAI</option><option value="tongyi">通义千问</option><option value="custom">自定义</option>
          </select>
          <label htmlFor="provider-url">API 地址</label>
          <input id="provider-url" type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} required />
          <label htmlFor="provider-model">模型</label>
          <input id="provider-model" value={model} onChange={(event) => setModel(event.target.value)} required />
          <label htmlFor="provider-key">API Key</label>
          <input id="provider-key" type="password" autoComplete="new-password" placeholder={current?"已保存密钥":""} value={apiKey} onChange={(event) => {setApiKey(event.target.value);setStatus("");}} required />
          <div className="form-actions"><button className="primary-button" disabled={saving || !apiKey} type="submit">保存并验证</button>
          {current && !apiKey && <button className="inline-test" disabled={saving} type="button" onClick={()=>verify(current.id)}>测试连接</button>}
          <span className="form-status" aria-live="polite">{status || (current?.active && !apiKey ? "已连接" : "")}</span></div>
        </form>
      </section>
      <section className="settings-section" aria-labelledby="mem0-heading">
        <h2 id="mem0-heading">Mem0</h2>
        <form className="settings-form" onSubmit={testMem0}>
          <label htmlFor="mem0-key">Mem0 API Key</label>
          <input id="mem0-key" type="password" autoComplete="new-password" placeholder={memoryProvider?"已保存密钥":""} value={mem0Key} onChange={(event) => setMem0Key(event.target.value)} required={!memoryProvider} />
          <div className="form-actions"><button className="primary-button" disabled={saving} type="submit">测试 Mem0</button><span className="form-status" aria-live="polite">{mem0Status || (memoryProvider?.active?"已连接":"")}</span></div>
        </form>
      </section>
      <section className="settings-section" aria-labelledby="intake-prompt-heading">
        <h2 id="intake-prompt-heading">需求梳理 Prompt</h2>
        <form className="settings-form" onSubmit={submitPrompt}>
          <label htmlFor="intake-prompt">Prompt</label>
          <textarea id="intake-prompt" value={intakePrompt} onChange={(event) => setIntakePrompt(event.target.value)} rows={10} required />
          <div className="form-actions"><button className="primary-button" disabled={saving} type="submit">保存</button><span className="form-status" aria-live="polite">{promptStatus}</span></div>
        </form>
      </section>
      <section className="settings-section" aria-labelledby="memory-heading">
        <h2 id="memory-heading">记忆</h2>
        {memories.length === 0 ? <p className="empty-copy">暂无已确认偏好</p> : <ul className="plain-list">{memories.map((memory) => <li key={memory.id}><span>{memory.text}</span><span>{memory.scope}</span><button className="delete-button" type="button" onClick={() => removeMemory(memory.id)}>删除</button></li>)}</ul>}
      </section>
    </main>
  );
}

function AppPageTitle({ title }: { title: string }) {
  return <div className="page-title"><h1>{title}</h1></div>;
}
