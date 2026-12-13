import { agentUnavailable, forwardAgent } from "../../proxy";

function agentConfig() {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) return null;
  return { agentUrl: agentUrl.replace(/\/$/, ""), agentToken };
}

export async function GET() {
  const config = agentConfig();
  if (!config) return agentUnavailable();
  return forwardAgent(() => fetch(`${config.agentUrl}/v1/settings/intake-prompt`, {
    headers: { "X-Internal-Token": config.agentToken }, cache: "no-store",
  }));
}

export async function PUT(request: Request) {
  const config = agentConfig();
  if (!config) return agentUnavailable();
  const body = JSON.stringify(await request.json());
  return forwardAgent(() => fetch(`${config.agentUrl}/v1/settings/intake-prompt`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Internal-Token": config.agentToken },
    body,
    cache: "no-store",
  }));
}
