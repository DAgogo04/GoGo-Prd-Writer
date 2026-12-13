import { NextResponse } from "next/server";

export function agentUnavailable() {
  return NextResponse.json({ detail: "Agent 服务未启动" }, { status: 503 });
}

export async function forwardAgent(request: () => Promise<Response>) {
  try {
    const upstream = await request();
    if (upstream.status === 204 || upstream.status === 304) {
      return new NextResponse(null, { status: upstream.status });
    }
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
    });
  } catch {
    return agentUnavailable();
  }
}
