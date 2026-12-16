import { agentUnavailable, forwardAgent } from "../proxy";

export async function GET() {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return agentUnavailable();
  return forwardAgent(() => fetch(`${url.replace(/\/$/, "")}/v1/history`, {
    headers: { "X-Internal-Token": token },
    cache: "no-store",
  }));
}

export async function PUT(request: Request) {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return agentUnavailable();
  const body = await request.text();
  return forwardAgent(() => fetch(`${url.replace(/\/$/, "")}/v1/history`, {
    method: "PUT", headers: { "X-Internal-Token": token, "Content-Type": "application/json" }, body,
  }));
}
