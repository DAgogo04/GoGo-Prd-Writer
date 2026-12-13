import { agentUnavailable } from "../../proxy";

export async function POST(request: Request) {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) {
    return agentUnavailable();
  }
  const body = JSON.stringify(await request.json());
  try {
    const upstream = await fetch(`${agentUrl.replace(/\/$/, "")}/v1/runs/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Token": agentToken },
      body,
      cache: "no-store",
    });
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "Content-Type": upstream.headers.get("Content-Type") ?? "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch {
    return agentUnavailable();
  }
}
