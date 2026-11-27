import { describe, expect, it } from "vitest";
import { getCompletionGate } from "./prd-review";

describe("getCompletionGate", () => {
  it("requires answers for missing mandatory brief fields", () => {
    expect(
      getCompletionGate({
        problem: "Reduce checkout abandonment",
        users: "",
        successMetric: "",
        evidenceCount: 1,
      }),
    ).toEqual({ status: "needs-input", missing: ["users", "successMetric"] });
  });

  it("blocks approval when generated content has no source evidence", () => {
    expect(
      getCompletionGate({
        problem: "Reduce checkout abandonment",
        users: "Returning customers",
        successMetric: "Checkout conversion",
        evidenceCount: 0,
      }),
    ).toEqual({ status: "needs-evidence", missing: [] });
  });

  it("permits review only when the brief is complete and grounded", () => {
    expect(
      getCompletionGate({
        problem: "Reduce checkout abandonment",
        users: "Returning customers",
        successMetric: "Checkout conversion",
        evidenceCount: 2,
      }),
    ).toEqual({ status: "ready", missing: [] });
  });
});
