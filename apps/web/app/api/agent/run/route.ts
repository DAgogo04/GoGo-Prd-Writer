import { agentUnavailable, forwardAgent } from "../proxy";

export async function POST(request: Request) {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) {
    return agentUnavailable();
  }
  const body = JSON.stringify(await request.json());
  return forwardAgent(() => fetch(`${agentUrl.replace(/\/$/, "")}/v1/runs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Internal-Token": agentToken },
    body,
    cache: "no-store",
  }));
}
