export type Brief = {
  problem: string;
  users: string;
  successMetric: string;
  evidenceCount: number;
};

export type CompletionGate = {
  status: "needs-input" | "needs-evidence" | "ready";
  missing: Array<"problem" | "users" | "successMetric">;
};

export function getCompletionGate(brief: Brief): CompletionGate {
  const missing = (["problem", "users", "successMetric"] as const).filter(
    (field) => !brief[field].trim(),
  );

  if (missing.length > 0) return { status: "needs-input", missing };
  if (brief.evidenceCount === 0) return { status: "needs-evidence", missing: [] };
  return { status: "ready", missing: [] };
}
