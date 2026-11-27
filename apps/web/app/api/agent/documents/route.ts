import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const agentUrl = process.env.AGENT_URL;
  const agentToken = process.env.AGENT_INTERNAL_TOKEN;
  if (!agentUrl || !agentToken) {
    return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  }
  const upstream = await fetch(`${agentUrl.replace(/\/$/, "")}/v1/documents/upload`, {
    method: "POST",
    headers: { "X-Internal-Token": agentToken },
    body: await request.formData(),
    cache: "no-store",
  });
  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
  });
}
