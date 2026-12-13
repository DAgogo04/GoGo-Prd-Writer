import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) {
    return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  }

  const upstream = await fetch(`${agentUrl.replace(/\/$/, "")}/v1/runs/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Internal-Token": agentToken },
    body: JSON.stringify(await request.json()),
    cache: "no-store",
  });

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("Content-Type") ?? "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
