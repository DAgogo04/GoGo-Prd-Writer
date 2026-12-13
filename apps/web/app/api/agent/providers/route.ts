import { agentUnavailable, forwardAgent } from "../proxy";

function configuration() {
  return { url: process.env.AGENT_URL, token: process.env.AGENT_INTERNAL_TOKEN };
}

async function proxy(method: "GET" | "POST", request?: Request) {
  const { url, token } = configuration();
  if (!url || !token) return agentUnavailable();
  const body = request ? JSON.stringify(await request.json()) : undefined;
  return forwardAgent(() => fetch(`${url.replace(/\/$/, "")}/v1/providers`, {
    method,
    headers: { "Content-Type": "application/json", "X-Internal-Token": token },
    body,
    cache: "no-store",
  }));
}

export async function GET() {
  return proxy("GET");
}

export async function POST(request: Request) {
  return proxy("POST", request);
}
