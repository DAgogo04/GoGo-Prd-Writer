import { describe, expect, it } from "vitest";
import { deletePreference, listHistory, listPreferences, listProviders, runAgent, savePreference, saveProvider, uploadDocument, verifyProvider } from "./agent-client";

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

  it("uploads a source document through the same-origin secret proxy", async () => {
    const calls: Array<{ url: string; method?: string; body?: BodyInit | null }> = [];
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body });
      return new Response(JSON.stringify({ id: "doc-1", title: "SEO template", status: "indexed" }), { status: 201 });
    };
    const file = new File(["# SEO template\nNo value proposition."], "seo.md", { type: "text/markdown" });

    const result = await uploadDocument(file, fetcher);

    expect(calls[0].url).toBe("/api/agent/documents");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].body).toBeInstanceOf(FormData);
    expect(result).toEqual({ id: "doc-1", title: "SEO template", status: "indexed" });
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

  it("saves model credentials through the server-only proxy", async () => {
    const calls: Array<{ url: string; body?: BodyInit | null }> = [];
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), body: init?.body });
      return new Response(JSON.stringify({ id: "deepseek-main", kind: "deepseek", model: "deepseek-chat", base_url: "https://api.deepseek.com/v1" }), { status: 201 });
    };

    await saveProvider({ id: "deepseek-main", kind: "deepseek", model: "deepseek-chat", base_url: "https://api.deepseek.com/v1", api_key: "secret" }, fetcher);

    expect(calls[0].url).toBe("/api/agent/providers");
    expect(JSON.parse(String(calls[0].body)).api_key).toBe("secret");
  });

  it("lists only public model configuration", async () => {
    const fetcher: typeof fetch = async () => new Response(JSON.stringify([{ id: "custom", kind: "custom", model: "company-model", base_url: "https://ai.company.test/v1" }]));
    const providers = await listProviders(fetcher);
    expect(providers[0]).not.toHaveProperty("api_key");
  });

  it("verifies a saved provider through the same-origin proxy", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), method: init?.method });
      return new Response(JSON.stringify({ id: "deepseek-main", verified: true, active: true }), { status: 200 });
    };

    const provider = await verifyProvider("deepseek-main", fetcher);

    expect(calls).toEqual([{ url: "/api/agent/providers/deepseek-main/verify", method: "POST" }]);
    expect(provider.active).toBe(true);
  });

  it("saves and lists user-confirmed preferences", async () => {
    const fetcher: typeof fetch = async (_url, init) => new Response(JSON.stringify(init?.method === "POST" ? { id: "p1", text: "No selling points", scope: "seo", confirmed: true } : [{ id: "p1", text: "No selling points", scope: "seo", confirmed: true }]), { status: init?.method === "POST" ? 201 : 200 });
    expect((await savePreference("No selling points", "seo", fetcher)).confirmed).toBe(true);
    expect(await listPreferences(fetcher)).toHaveLength(1);
  });

  it("deletes a confirmed preference through the proxy", async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), method: init?.method });
      return new Response(null, { status: 204 });
    };

    await deletePreference("memory-1", fetcher);

    expect(calls).toEqual([{ url: "/api/agent/preferences/memory-1", method: "DELETE" }]);
  });

  it("lists persisted PRD history", async () => {
    const fetcher: typeof fetch = async () => new Response(JSON.stringify([{ id: "r1", problem: "Checkout", draft: "# PRD", status: "review_required", template: "standard", created_at: "2026-11-27T12:00:00Z" }]));
    expect((await listHistory(fetcher))[0].problem).toBe("Checkout");
  });
});
