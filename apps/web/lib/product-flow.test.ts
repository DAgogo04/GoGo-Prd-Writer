import { describe, expect, it } from "vitest";
import { buildPrototype, reviewDraft, reviewRequirement } from "./product-flow";

describe("product flow helpers", () => {
  it("reports concrete missing PRD sections", () => {
    expect(reviewDraft("# PRD\n## Background\nCheckout")).toEqual([
      "缺少异常场景",
      "缺少数据埋点",
      "缺少验收标准",
    ]);
  });

  it("returns no issues when the required technical sections exist", () => {
    expect(reviewDraft("## 异常场景\n## 数据埋点\n## 验收标准")).toEqual([]);
  });

  it("escapes user text in generated prototype markup", () => {
    const html = buildPrototype('<script>alert("x")</script>');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>alert");
  });

  it("reviews the requirement before a PRD draft exists", () => {
    expect(reviewRequirement({ problem: "结账", users: "回访用户", metric: "转化率" }, "背景\n范围", false)).toEqual([
      "确认异常场景",
      "确认数据埋点",
      "确认验收标准",
    ]);
  });
});
