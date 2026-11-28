import { NextResponse } from "next/server";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  const { id } = await params;
  const upstream = await fetch(`${url.replace(/\/$/, "")}/v1/providers/${encodeURIComponent(id)}/verify`, {
    method: "POST",
    headers: { "X-Internal-Token": token },
    cache: "no-store",
  });
  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
  });
}
