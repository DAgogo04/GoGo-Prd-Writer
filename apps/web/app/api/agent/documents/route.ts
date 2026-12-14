import { agentUnavailable, forwardAgent } from "../proxy";

export async function POST(request: Request) {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) {
    return agentUnavailable();
  }
  const formData = await request.formData();
  return forwardAgent(() => fetch(`${agentUrl.replace(/\/$/, "")}/v1/documents/upload`, {
    method: "POST",
    headers: { "X-Internal-Token": agentToken },
    body: formData,
    cache: "no-store",
  }));
}

export async function GET() {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) {
    return agentUnavailable();
  }
  return forwardAgent(() => fetch(`${agentUrl.replace(/\/$/, "")}/v1/documents`, {
    headers: { "X-Internal-Token": agentToken },
    cache: "no-store",
  }));
}
