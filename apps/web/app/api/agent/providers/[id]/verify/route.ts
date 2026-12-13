import { agentUnavailable, forwardAgent } from "../../../proxy";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return agentUnavailable();
  const { id } = await params;
  return forwardAgent(() => fetch(`${url.replace(/\/$/, "")}/v1/providers/${encodeURIComponent(id)}/verify`, {
    method: "POST",
    headers: { "X-Internal-Token": token },
    cache: "no-store",
  }));
}
