import { describe, expect, it } from "vitest";
import { demoRequirement, demoStages } from "./demo-flow";

describe("demo flow", () => {
  it("provides a complete SEO sample requirement", () => {
    expect(demoRequirement).toContain("SEO");
    expect(demoRequirement).toContain("验收标准");
  });

  it("lets the preview visit every product stage", () => {
    expect(demoStages).toEqual(["upload", "history", "template", "prototype", "technical_review", "prd"]);
  });
});
