export type AgentBrief = {
  problem: string;
  users: string;
  metric: string;
  template?: string;
  provider_id?: string;
};

export type AgentResult = {
  status: "awaiting_input" | "needs_evidence" | "review_required";
  questions?: string[];
  next_step?: "collect_requirements" | "human_review";
  draft?: string;
  evidence_ids?: string[];
};

export type UploadedDocument = { id: string; title: string; status: "indexed" };
export type ProviderPublic = { id: string; kind: string; model: string; base_url: string; purpose?: "chat" | "embedding"; verified?: boolean; active?: boolean };
export type ProviderInput = ProviderPublic & { api_key: string };
export type Preference = { id: string; text: string; scope: string; confirmed: boolean };
export type HistoryItem = { id: string; problem: string; draft: string; status: string; template: string; created_at: string };

export async function runAgent(
  brief: AgentBrief,
  fetcher: typeof fetch = fetch,
  endpoint = "/api/agent/run",
): Promise<AgentResult> {
  const url = endpoint.startsWith("/") ? endpoint : `${endpoint.replace(/\/$/, "")}/v1/runs`;
  const response = await fetcher(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      problem: brief.problem.trim(),
      users: brief.users.trim(),
      metric: brief.metric.trim(),
      evidence: [],
      ...(brief.template ? { template: brief.template } : {}),
      ...(brief.provider_id ? { provider_id: brief.provider_id } : {}),
    }),
  });
  if (!response.ok) throw new Error(`Agent request failed (${response.status})`);
  return (await response.json()) as AgentResult;
}

export async function uploadDocument(
  file: File,
  fetcher: typeof fetch = fetch,
  endpoint = "/api/agent/documents",
): Promise<UploadedDocument> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetcher(endpoint, { method: "POST", body: formData });
  if (!response.ok) throw new Error(`Document upload failed (${response.status})`);
  return (await response.json()) as UploadedDocument;
}

export async function listProviders(fetcher: typeof fetch = fetch): Promise<ProviderPublic[]> {
  const response = await fetcher("/api/agent/providers", { cache: "no-store" });
  if (!response.ok) throw new Error(`Provider request failed (${response.status})`);
  return (await response.json()) as ProviderPublic[];
}

export async function saveProvider(provider: ProviderInput, fetcher: typeof fetch = fetch): Promise<ProviderPublic> {
  const response = await fetcher("/api/agent/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(provider),
  });
  if (!response.ok) throw new Error(`Provider save failed (${response.status})`);
  return (await response.json()) as ProviderPublic;
}

export async function verifyProvider(id: string, fetcher: typeof fetch = fetch): Promise<ProviderPublic> {
  const response = await fetcher(`/api/agent/providers/${encodeURIComponent(id)}/verify`, { method: "POST" });
  if (!response.ok) throw new Error(`Provider verification failed (${response.status})`);
  return (await response.json()) as ProviderPublic;
}

export async function listPreferences(fetcher: typeof fetch = fetch): Promise<Preference[]> {
  const response = await fetcher("/api/agent/preferences", { cache: "no-store" });
  if (!response.ok) throw new Error(`Memory request failed (${response.status})`);
  return (await response.json()) as Preference[];
}

export async function savePreference(text: string, scope: string, fetcher: typeof fetch = fetch): Promise<Preference> {
  const response = await fetcher("/api/agent/preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, scope, confirmed: true }),
  });
  if (!response.ok) throw new Error(`Memory save failed (${response.status})`);
  return (await response.json()) as Preference;
}

export async function deletePreference(id: string, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher(`/api/agent/preferences/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`Memory delete failed (${response.status})`);
}

export async function listHistory(fetcher: typeof fetch = fetch): Promise<HistoryItem[]> {
  const response = await fetcher("/api/agent/history", { cache: "no-store" });
  if (!response.ok) throw new Error(`History request failed (${response.status})`);
  return (await response.json()) as HistoryItem[];
}
