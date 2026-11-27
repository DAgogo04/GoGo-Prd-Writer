export type AgentBrief = {
  problem: string;
  users: string;
  metric: string;
};

export type AgentResult = {
  status: "awaiting_input" | "needs_evidence" | "review_required";
  questions?: string[];
  next_step?: "collect_requirements" | "human_review";
  draft?: string;
  evidence_ids?: string[];
};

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
    }),
  });
  if (!response.ok) throw new Error(`Agent request failed (${response.status})`);
  return (await response.json()) as AgentResult;
}
