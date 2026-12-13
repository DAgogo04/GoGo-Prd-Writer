import { describe, expect, it } from "vitest";
import { progressForStage } from "./workflow-progress";

describe("progressForStage", () => {
  it("starts at requirement upload", () => {
    expect(progressForStage("upload")).toEqual([
      "current", "upcoming", "upcoming",
    ]);
  });

  it("moves to template selection after historical retrieval", () => {
    expect(progressForStage("template")).toEqual([
      "complete", "complete", "current",
    ]);
  });

  it("marks completed primary stages before the PRD", () => {
    expect(progressForStage("prd")).toEqual([
      "complete", "complete", "complete",
    ]);
  });
});
