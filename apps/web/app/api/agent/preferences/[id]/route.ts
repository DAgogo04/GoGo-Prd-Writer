import { agentUnavailable } from "../../proxy";

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return agentUnavailable();
  const { id } = await context.params;
  try {
    const upstream = await fetch(`${url.replace(/\/$/, "")}/v1/preferences/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: { "X-Internal-Token": token },
      cache: "no-store",
    });
    return new Response(null, { status: upstream.status });
  } catch {
    return agentUnavailable();
  }
}
