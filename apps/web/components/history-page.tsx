"use client";

import { ChangeEvent, useEffect, useState } from "react";
import { HistoryItem, listHistory, uploadDocument } from "../lib/agent-client";

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => { listHistory().then(setItems).finally(() => setLoading(false)); }, []);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true); setStatus("");
    try { const result = await uploadDocument(file); setStatus(`已上传 ${result.title}`); }
    catch (error) { setStatus(error instanceof Error ? error.message : "上传失败"); }
    finally { setUploading(false); event.target.value = ""; }
  }
  return <main className="page-shell"><div className="page-title"><h1>历史 PRD</h1></div><section className="settings-section"><label className="attach-button" htmlFor="history-upload">上传 PRD</label><input className="visually-hidden" id="history-upload" type="file" accept=".md,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={upload} disabled={uploading} /><span className="form-status" aria-live="polite">{status}</span></section>{loading ? <p className="empty-copy">加载中</p> : items.length === 0 ? <p className="empty-copy">暂无历史 PRD</p> : <ol className="history-list">{items.map((item) => <li key={item.id}><h2>{item.problem}</h2><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("zh-CN")}</time><pre>{item.draft}</pre></li>)}</ol>}</main>;
}
