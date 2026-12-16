"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { downloadDraft } from "../lib/delivery";
import { ChangeEvent, useEffect, useState } from "react";
import { HistoryItem, listDocuments, listHistory, uploadDocument, UploadedDocument } from "../lib/agent-client";

export function HistoryPage() {
  const [library,setLibrary] = useState(false);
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
    try { const result = await uploadDocument(file); setLibrary(true); setDocuments((current) => [...current.filter((item) => item.id !== result.id), result]); setStatus(`已上传 ${result.title}`); }
    catch (error) { setStatus(error instanceof Error ? error.message : "上传失败"); }
    finally { setUploading(false); event.target.value = ""; }
  }
  return <main className="page-shell">
    <div className="page-title bar"><h1>历史 PRD</h1>
      <label className="quiet-button" htmlFor="history-upload">{uploading?"上传中…":"上传 PRD"}</label>
      <input id="history-upload" className="visually-hidden" type="file" accept=".md,.txt,.docx" onChange={upload} disabled={uploading}/>
    </div>
    <div className="history-tabs">
      <button aria-pressed={!library} onClick={()=>setLibrary(false)}>我的 PRD · {items.length}</button>
      <button aria-pressed={library} onClick={()=>setLibrary(true)}>上传的资料 · {documents.length}</button>
    </div>
    <span className="form-status" role="status">{status}</span>
    {loading ? <p>加载中…</p> : library ? <ul className="records">
      {!documents.length && <li>暂无上传资料</li>}
      {documents.map(doc=><li key={doc.id}><div className="record"><strong>{doc.title}</strong><small>{doc.index_status==="vectorized"?"已向量化":"关键词检索"}</small></div></li>)}
    </ul> : <ul className="records">
      {!items.length && <li>暂无生成的 PRD</li>}
      {items.map(item=><li key={item.id}><details>
        <summary className="record"><strong>{item.draft.match(/^# +(.+)/m)?.[1] || item.problem}</strong><small>{new Date(item.created_at).toLocaleString("zh-CN")}　⌄</small></summary>
        <button className="quiet-button" onClick={()=>downloadDraft(item.draft,item.prototype_png ?? "").catch(()=>setStatus("导出失败"))}>导出 Word</button>
        <article><Markdown skipHtml remarkPlugins={[remarkGfm]} components={{img:()=>null}}>{item.draft}</Markdown>
        {item.prototype_png && <figure><img loading="lazy" alt="产品原型" src={item.prototype_png}/></figure>}</article>
      </details></li>)}
    </ul>}
  </main>;
}
