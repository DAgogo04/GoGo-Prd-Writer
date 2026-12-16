"use client";

import { downloadDraft } from "../lib/delivery";
import { ChangeEvent, useEffect, useState } from "react";
import { HistoryItem, listDocuments, listHistory, uploadDocument, UploadedDocument } from "../lib/agent-client";

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    Promise.allSettled([listHistory(), listDocuments()]).then(([history, uploaded]) => {
      if (history.status === "fulfilled") setItems(history.value);
      if (uploaded.status === "fulfilled") setDocuments(uploaded.value);
      if (history.status === "rejected" || uploaded.status === "rejected") setStatus("部分内容暂时无法加载");
    }).finally(() => setLoading(false));
  }, []);
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true); setStatus("");
    try { const result = await uploadDocument(file); setDocuments((current) => [...current.filter((item) => item.id !== result.id), result]); setStatus(`已上传 ${result.title}`); }
    catch (error) { setStatus(error instanceof Error ? error.message : "上传失败"); }
    finally { setUploading(false); event.target.value = ""; }
  }
  return <main className="page-shell"><div className="page-title"><h1>历史 PRD</h1></div><section className="settings-section"><label className="attach-button" htmlFor="history-upload">上传 PRD</label><input className="visually-hidden" id="history-upload" type="file" accept=".md,.txt,.docx,text/markdown,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={upload} disabled={uploading} /><span className="form-status" aria-live="polite">{status}</span></section>{loading ? <p className="empty-copy">加载中</p> : <><section className="document-list" aria-label="已上传文档">{documents.map((item) => <div key={item.id}><strong>{item.title}</strong><span>{item.index_status === "vectorized" ? "已解析 · 已向量化" : "已解析 · 关键词检索"}</span></div>)}</section>{items.length === 0 ? <p className="empty-copy">暂无历史 PRD</p> : <ol className="history-list">{items.map((item) => <li key={item.id}><h2>{item.problem}</h2><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("zh-CN")}</time><details><summary>查看 PRD</summary><pre>{item.draft}</pre>{item.prototype_png && <figure><img loading="lazy" alt="产品原型" src={item.prototype_png}/></figure>}<button className="quiet-button" onClick={()=>downloadDraft(item.draft,item.prototype_png ?? "")}>{item.prototype_png?"导出图文包 (.zip)":"导出 Markdown"}</button></details></li>)}</ol>}</>}</main>;
}
