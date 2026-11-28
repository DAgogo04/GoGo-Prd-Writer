import { NextResponse } from "next/server";

export async function DELETE(_: Request, context: { params: Promise<{ id: string }> }) {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  const { id } = await context.params;
  const upstream = await fetch(`${url.replace(/\/$/, "")}/v1/preferences/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Internal-Token": token },
    cache: "no-store",
  });
  return new NextResponse(null, { status: upstream.status });
}
