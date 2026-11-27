import { describe, expect, it } from "vitest";
import { runAgent } from "./agent-client";

describe("runAgent", () => {
  it("posts a normalized brief to the configured agent endpoint", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return new Response(
        JSON.stringify({
          status: "awaiting_input",
          questions: ["Who is the primary user for this requirement?"],
          next_step: "collect_requirements",
        }),
        { status: 200 },
      );
    };

    const result = await runAgent(
      { problem: "  Improve checkout conversion  ", users: "", metric: "" },
      fetcher,
      "http://localhost:8000/",
    );

    expect(calls[0].url).toBe("http://localhost:8000/v1/runs");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      problem: "Improve checkout conversion",
      users: "",
      metric: "",
      evidence: [],
    });
    expect(result.status).toBe("awaiting_input");
  });

  it("surfaces agent failures instead of treating them as an empty draft", async () => {
    const fetcher: typeof fetch = async () => new Response("Unavailable", { status: 503 });

    await expect(runAgent({ problem: "A", users: "B", metric: "C" }, fetcher, "http://agent")).rejects.toThrow(
      "Agent request failed (503)",
    );
  });

  it("uses the same-origin proxy by default so browser code never receives an agent secret", async () => {
    const calls: string[] = [];
    const fetcher: typeof fetch = async (url) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ status: "needs_evidence" }), { status: 200 });
    };

    await runAgent({ problem: "A", users: "B", metric: "C" }, fetcher);

    expect(calls).toEqual(["/api/agent/run"]);
  });
});
