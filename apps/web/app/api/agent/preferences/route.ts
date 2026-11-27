import { NextResponse } from "next/server";

async function proxy(method: "GET" | "POST", request?: Request) {
  const url = process.env.AGENT_URL;
  const token = process.env.AGENT_INTERNAL_TOKEN;
  if (!url || !token) return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  const upstream = await fetch(`${url.replace(/\/$/, "")}/v1/preferences`, {
    method,
    headers: { "Content-Type": "application/json", "X-Internal-Token": token },
    body: request ? JSON.stringify(await request.json()) : undefined,
    cache: "no-store",
  });
  return new NextResponse(await upstream.text(), { status: upstream.status, headers: { "Content-Type": "application/json" } });
}

export async function GET() { return proxy("GET"); }
export async function POST(request: Request) { return proxy("POST", request); }
