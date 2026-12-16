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

  it("keeps prototype and technical review as explicit stages", () => {
    expect(progressForStage("prd")).toEqual([
      "complete", "complete", "complete", "current", "upcoming", "upcoming",
    ]);
    expect(progressForStage("technical_review")).toEqual([
      "complete", "complete", "complete", "complete", "upcoming", "current",
    ]);
  });

  it("marks completed primary stages before the PRD", () => {
    expect(progressForStage("technical_review")).toEqual([
      "complete", "complete", "complete", "complete", "upcoming", "current",
    ]);
  });
});
