import { agentUnavailable, forwardAgent } from "../proxy";

function config() {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

export async function GET() {
  const agent = config();
  if (!agent) return agentUnavailable();
  return forwardAgent(() => fetch(`${agent.url}/v1/templates`, { headers: { "X-Internal-Token": agent.token }, cache: "no-store" }));
}

export async function POST(request: Request) {
  const agent = config();
  if (!agent) return agentUnavailable();
  const body = JSON.stringify(await request.json());
  return forwardAgent(() => fetch(`${agent.url}/v1/templates`, { method: "POST", headers: { "Content-Type": "application/json", "X-Internal-Token": agent.token }, body, cache: "no-store" }));
}
