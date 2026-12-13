import { NextResponse } from "next/server";

function agentConfig() {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) return null;
  return { agentUrl: agentUrl.replace(/\/$/, ""), agentToken };
}

export async function GET() {
  const config = agentConfig();
  if (!config) return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  const upstream = await fetch(`${config.agentUrl}/v1/settings/intake-prompt`, {
    headers: { "X-Internal-Token": config.agentToken }, cache: "no-store",
  });
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "Content-Type": "application/json" } });
}

export async function PUT(request: Request) {
  const config = agentConfig();
  if (!config) return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  const upstream = await fetch(`${config.agentUrl}/v1/settings/intake-prompt`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Internal-Token": config.agentToken },
    body: JSON.stringify(await request.json()),
    cache: "no-store",
  });
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "Content-Type": "application/json" } });
}
