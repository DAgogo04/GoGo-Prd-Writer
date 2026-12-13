import { describe, expect, it } from "vitest";
import { forwardAgent } from "../app/api/agent/proxy";

describe("forwardAgent", () => {
  it("keeps an empty successful deletion as 204", async () => {
    const response = await forwardAgent(async () => new Response(null, { status: 204 }));

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
  });

  it("reports a Chinese 503 when the Agent request throws", async () => {
    const response = await forwardAgent(async () => { throw new Error("connection refused"); });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ detail: "Agent 服务未启动" });
  });
});
