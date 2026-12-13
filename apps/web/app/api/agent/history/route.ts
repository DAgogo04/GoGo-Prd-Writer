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
