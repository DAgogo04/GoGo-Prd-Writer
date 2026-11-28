"use client";

import { useEffect, useState } from "react";
import { HistoryItem, listHistory } from "../lib/agent-client";

export function HistoryPage() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => { listHistory().then(setItems).finally(() => setLoading(false)); }, []);
  return <main className="page-shell"><div className="page-title"><h1>历史需求</h1></div>{loading ? <p className="empty-copy">加载中</p> : items.length === 0 ? <p className="empty-copy">暂无历史需求</p> : <ol className="history-list">{items.map((item) => <li key={item.id}><h2>{item.problem}</h2><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("zh-CN")}</time><pre>{item.draft}</pre></li>)}</ol>}</main>;
}
