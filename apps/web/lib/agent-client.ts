export type AgentBrief = {
  problem: string;
  users: string;
  metric: string;
  evidence?: Array<Record<string, unknown>>;
  template?: string;
  provider_id?: string;
  phase?: "retrieve" | "generate" | "prototype" | "technical-review";
  template_sections?: string;
  prototype_png?: string;
};

export type AgentResult = {
  status: "awaiting_input" | "needs_evidence" | "retrieved" | "review_required";
  questions?: string[];
  next_step?: "collect_requirements" | "human_review";
  run_id?: string;
  draft?: string;
  artifact?: string;
  evidence_ids?: string[];
};

export type UploadedDocument = { id: string; title: string; status?: "indexed"; index_status: "vectorized" | "keyword" };
export type ProviderPublic = { id: string; kind: string; model: string; base_url: string; purpose?: "chat" | "embedding" | "rerank" | "memory"; verified?: boolean; active?: boolean };
export type ProviderInput = ProviderPublic & { api_key: string };
export type Preference = { id: string; text: string; scope: string; confirmed: boolean };
export type HistoryItem = { prototype_png?: string; id: string; problem: string; draft: string; status: string; template: string; created_at: string };
export type Template = { id: string; name: string; sections: string; format: string; built_in: boolean };
export type TemplateInput = Pick<Template, "name" | "sections" | "format">;
export type IntakeEvent = {
  stage: "memory" | "intake" | "accept" | "clarify" | "reject" | "retrieval" | "retrieval_complete" | "error";
  message: string;
  brief?: Record<string, string>;
  sources?: Array<Record<string, unknown>>;
};

async function agentError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => ({})) as { detail?: unknown };
  return new Error(typeof body.detail === "string" ? body.detail : `${fallback} (${response.status})`);
}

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
      ...(brief.prototype_png ? {prototype_png: brief.prototype_png} : {}),
      users: brief.users.trim(),
      metric: brief.metric.trim(),
      evidence: brief.evidence ?? [],
      ...(brief.template ? { template: brief.template } : {}),
      ...(brief.provider_id ? { provider_id: brief.provider_id } : {}),
      ...(brief.phase ? { phase: brief.phase } : {}),
      ...(brief.template_sections ? { template_sections: brief.template_sections } : {}),
    }),
  });
  if (!response.ok) throw await agentError(response, "Agent request failed");
  return (await response.json()) as AgentResult;
}

export async function streamRun(
  conversation: Array<{ role: "user" | "assistant"; content: string }>,
  onEvent: (event: IntakeEvent) => void,
  documentIds: string[] = [],
  fetcher: typeof fetch = fetch,
): Promise<void> {
  const response = await fetcher("/api/agent/run/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ conversation, document_ids: documentIds }),
  });
  if (!response.ok) throw await agentError(response, "Intake request failed");
  if (!response.body) throw new Error("Intake stream is unavailable");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const emit = (frame: string) => {
    const data = frame.split("\n").find((line) => line.startsWith("data: "))?.slice(6);
    if (data) onEvent(JSON.parse(data) as IntakeEvent);
  };

  while (true) {
    const next = await reader.read();
    buffer += decoder.decode(next.value ?? new Uint8Array(), { stream: !next.done });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    frames.filter(Boolean).forEach(emit);
    if (next.done) break;
  }
  if (buffer.trim()) emit(buffer);
}

export async function uploadDocument(
  file: File,
  fetcher: typeof fetch = fetch,
  endpoint = "/api/agent/documents",
): Promise<UploadedDocument> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetcher(endpoint, { method: "POST", body: formData });
  if (!response.ok) throw await agentError(response, "Document upload failed");
  return (await response.json()) as UploadedDocument;
}

export async function listDocuments(fetcher: typeof fetch = fetch): Promise<UploadedDocument[]> {
  const response = await fetcher("/api/agent/documents", { cache: "no-store" });
  if (!response.ok) throw await agentError(response, "Document request failed");
  return (await response.json()) as UploadedDocument[];
}

export async function listProviders(fetcher: typeof fetch = fetch): Promise<ProviderPublic[]> {
  const response = await fetcher("/api/agent/providers", { cache: "no-store" });
  if (!response.ok) throw await agentError(response, "Provider request failed");
  return (await response.json()) as ProviderPublic[];
}

export async function saveProvider(provider: ProviderInput, fetcher: typeof fetch = fetch): Promise<ProviderPublic> {
  const response = await fetcher("/api/agent/providers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(provider),
  });
  if (!response.ok) throw await agentError(response, "Provider save failed");
  return (await response.json()) as ProviderPublic;
}

export async function verifyProvider(id: string, fetcher: typeof fetch = fetch): Promise<ProviderPublic> {
  const response = await fetcher(`/api/agent/providers/${encodeURIComponent(id)}/verify`, { method: "POST" });
  if (!response.ok) throw await agentError(response, "Provider verification failed");
  return (await response.json()) as ProviderPublic;
}

export async function listPreferences(fetcher: typeof fetch = fetch): Promise<Preference[]> {
  const response = await fetcher("/api/agent/preferences", { cache: "no-store" });
  if (!response.ok) throw await agentError(response, "Memory request failed");
  return (await response.json()) as Preference[];
}

export async function savePreference(text: string, scope: string, fetcher: typeof fetch = fetch): Promise<Preference> {
  const response = await fetcher("/api/agent/preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, scope, confirmed: true }),
  });
  if (!response.ok) throw await agentError(response, "Memory save failed");
  return (await response.json()) as Preference;
}

export async function deletePreference(id: string, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher(`/api/agent/preferences/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) throw await agentError(response, "Memory delete failed");
}

export async function listHistory(fetcher: typeof fetch = fetch): Promise<HistoryItem[]> {
  const response = await fetcher("/api/agent/history", { cache: "no-store" });
  if (!response.ok) throw await agentError(response, "History request failed");
  return (await response.json()) as HistoryItem[];
}

export async function listTemplates(fetcher: typeof fetch = fetch): Promise<Template[]> {
  const response = await fetcher("/api/agent/templates", { cache: "no-store" });
  if (!response.ok) throw await agentError(response, "Template request failed");
  return (await response.json()) as Template[];
}

export async function saveTemplate(template: TemplateInput, fetcher: typeof fetch = fetch): Promise<Template> {
  const response = await fetcher("/api/agent/templates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(template) });
  if (!response.ok) throw await agentError(response, "Template save failed");
  return (await response.json()) as Template;
}

export async function updateTemplate(id: string, template: TemplateInput, fetcher: typeof fetch = fetch): Promise<Template> {
  const response = await fetcher(`/api/agent/templates/${encodeURIComponent(id)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(template) });
  if (!response.ok) throw await agentError(response, "Template update failed");
  return (await response.json()) as Template;
}

export async function deleteTemplate(id: string, fetcher: typeof fetch = fetch): Promise<void> {
  const response = await fetcher(`/api/agent/templates/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) throw await agentError(response, "Template delete failed");
}

export async function getIntakePrompt(fetcher: typeof fetch = fetch): Promise<string> {
  const response = await fetcher("/api/agent/settings/intake-prompt", { cache: "no-store" });
  if (!response.ok) throw await agentError(response, "Prompt request failed");
  return String((await response.json() as { prompt: string }).prompt);
}

export async function saveIntakePrompt(prompt: string, fetcher: typeof fetch = fetch): Promise<string> {
  const response = await fetcher("/api/agent/settings/intake-prompt", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt }),
  });
  if (!response.ok) throw await agentError(response, "Prompt save failed");
  return String((await response.json() as { prompt: string }).prompt);
}
