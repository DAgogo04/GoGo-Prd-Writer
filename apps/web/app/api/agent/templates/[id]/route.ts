import { agentUnavailable, forwardAgent } from "../../proxy";

function config() {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

async function forward(request: Request, method: "PUT" | "DELETE", params: Promise<{ id: string }>) {
  const agent = config();
  if (!agent) return agentUnavailable();
  const { id } = await params;
  const body = method === "PUT" ? JSON.stringify(await request.json()) : undefined;
  return forwardAgent(() => fetch(`${agent.url}/v1/templates/${encodeURIComponent(id)}`, {
    method,
    headers: { ...(method === "PUT" ? { "Content-Type": "application/json" } : {}), "X-Internal-Token": agent.token },
    ...(body ? { body } : {}), cache: "no-store",
  }));
}

export function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) { return forward(request, "PUT", params); }
export function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) { return forward(request, "DELETE", params); }
