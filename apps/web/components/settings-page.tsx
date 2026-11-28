"use client";

import { FormEvent, useEffect, useState } from "react";
import { deletePreference, listPreferences, listProviders, Preference, ProviderPublic, saveProvider, verifyProvider } from "../lib/agent-client";

export function SettingsPage() {
  const [providers, setProviders] = useState<ProviderPublic[]>([]);
  const [memories, setMemories] = useState<Preference[]>([]);
  const [kind, setKind] = useState("deepseek");
  const [model, setModel] = useState("deepseek-chat");
  const [baseUrl, setBaseUrl] = useState("https://api.deepseek.com/v1");
  const [apiKey, setApiKey] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedProviderId, setSavedProviderId] = useState("");

  useEffect(() => {
    Promise.all([listProviders(), listPreferences()])
      .then(([providerItems, memoryItems]) => { setProviders(providerItems); setMemories(memoryItems); })
      .catch(() => setStatus("无法读取设置"));
  }, []);

  function changeKind(value: string) {
    setKind(value);
    if (value === "deepseek") { setModel("deepseek-chat"); setBaseUrl("https://api.deepseek.com/v1"); }
    if (value === "openai") { setModel("gpt-5-mini"); setBaseUrl("https://api.openai.com/v1"); }
    if (value === "custom") { setModel(""); setBaseUrl(""); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const saved = await saveProvider({ id: `${kind}-main`, kind, model, base_url: baseUrl, api_key: apiKey });
      setProviders((items) => [...items.filter((item) => item.id !== saved.id), saved]);
      setApiKey("");
      setSavedProviderId(saved.id);
      setStatus("已保存");
    } catch {
      setStatus("保存失败，请检查服务是否已更新并重新启动");
    } finally {
      setSaving(false);
    }
  }

  async function verify() {
    if (!savedProviderId) return;
    setSaving(true);
    setStatus("");
    try {
      const verified = await verifyProvider(savedProviderId);
      setProviders((items) => [...items.filter((item) => item.id !== verified.id), verified]);
      setStatus("已连接");
    } catch {
      setStatus("连接失败");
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

  return (
    <main className="page-shell">
      <AppPageTitle title="设置" />
      <section className="settings-section" aria-labelledby="model-heading">
        <h2 id="model-heading">模型</h2>
        <form className="settings-form" onSubmit={submit}>
          <label htmlFor="provider-kind">类型</label>
          <select id="provider-kind" value={kind} onChange={(event) => changeKind(event.target.value)}>
            <option value="deepseek">DeepSeek</option><option value="openai">OpenAI</option><option value="custom">自定义</option>
          </select>
          <label htmlFor="provider-url">API 地址</label>
          <input id="provider-url" type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} required />
          <label htmlFor="provider-model">模型</label>
          <input id="provider-model" value={model} onChange={(event) => setModel(event.target.value)} required />
          <label htmlFor="provider-key">API Key</label>
          <input id="provider-key" type="password" autoComplete="new-password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} required />
          <div className="form-actions"><button className="primary-button" disabled={saving} type="submit">{saving ? "保存中" : "保存"}</button>{savedProviderId && <button className="quiet-button" disabled={saving} type="button" onClick={verify}>测试连接</button>}<span className="form-status" aria-live="polite">{status}</span></div>
        </form>
        {providers.length > 0 && <ul className="plain-list">{providers.map((provider) => <li key={provider.id}><span>{provider.model}</span><span>{provider.active ? "当前模型" : provider.verified ? "已连接" : "未验证"}</span></li>)}</ul>}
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
