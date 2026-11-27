import { NextResponse } from "next/server";

function configuration() {
  return { url: process.env.AGENT_URL, token: process.env.AGENT_INTERNAL_TOKEN };
}

async function proxy(method: "GET" | "POST", request?: Request) {
  const { url, token } = configuration();
  if (!url || !token) return NextResponse.json({ detail: "Agent service is not configured" }, { status: 503 });
  const upstream = await fetch(`${url.replace(/\/$/, "")}/v1/providers`, {
    method,
    headers: { "Content-Type": "application/json", "X-Internal-Token": token },
    body: request ? JSON.stringify(await request.json()) : undefined,
    cache: "no-store",
  });
  return new NextResponse(await upstream.text(), {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
  });
}

export async function GET() {
  return proxy("GET");
}

export async function POST(request: Request) {
  return proxy("POST", request);
}
