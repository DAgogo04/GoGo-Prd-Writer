import { describe, expect, it } from "vitest";
import { progressForStage } from "./workflow-progress";

describe("progressForStage", () => {
  it("starts at requirement discovery", () => {
    expect(progressForStage("requirements", new Set())).toEqual([
      "current", "upcoming", "upcoming", "upcoming", "upcoming",
    ]);
  });

  it("moves to technical review after retrieval", () => {
    expect(progressForStage("technical_review", new Set())).toEqual([
      "complete", "complete", "current", "upcoming", "upcoming",
    ]);
  });

  it("keeps skipped optional stages visible", () => {
    expect(progressForStage("prd", new Set(["technical_review", "prototype"]))).toEqual([
      "complete", "complete", "skipped", "skipped", "current",
    ]);
  });
});
