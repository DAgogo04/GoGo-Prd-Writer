import { describe, expect, it } from "vitest";
import { resolveWorkflowProgress } from "./workflow-progress";

describe("resolveWorkflowProgress", () => {
  it("marks only requirements as current before a brief is submitted", () => {
    expect(resolveWorkflowProgress({ hasBrief: false, hasContext: false, hasTemplate: false, hasDraft: false })).toEqual([
      "current", "upcoming", "upcoming", "upcoming", "upcoming",
    ]);
  });

  it("moves to template selection after a brief and source context exist", () => {
    expect(resolveWorkflowProgress({ hasBrief: true, hasContext: true, hasTemplate: false, hasDraft: false })).toEqual([
      "complete", "complete", "current", "upcoming", "upcoming",
    ]);
  });

  it("marks the editor current after a draft is produced", () => {
    expect(resolveWorkflowProgress({ hasBrief: true, hasContext: true, hasTemplate: true, hasDraft: true })).toEqual([
      "complete", "complete", "complete", "complete", "current",
    ]);
  });
});
