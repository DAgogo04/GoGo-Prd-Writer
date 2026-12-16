import { describe, expect, it } from "vitest";
import { progressForStage } from "./workflow-progress";

describe("progressForStage", () => {
  it("starts at requirement upload", () => {
    expect(progressForStage("upload")).toEqual([
      "current", "upcoming", "upcoming", "upcoming", "upcoming", "upcoming",
    ]);
  });

  it("moves to template selection after historical retrieval", () => {
    expect(progressForStage("template")).toEqual([
      "complete", "complete", "current", "upcoming", "upcoming", "upcoming",
    ]);
  });

  it.each(["prototype", "technical_review", "prd"] as const)("places %s in sequence", stage => {
    const index = {prototype: 3, technical_review: 4, prd: 5}[stage];
    expect(progressForStage(stage)).toEqual([
      ...Array(index).fill("complete"), "current", ...Array(5-index).fill("upcoming"),
    ]);
  });
});
