import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workbench = readFileSync(new URL("../components/workbench.tsx", import.meta.url), "utf8");
const header = readFileSync(new URL("../components/app-header.tsx", import.meta.url), "utf8");

describe("chat-first UI contract", () => {
  it("keeps the header short and routes secondary tasks", () => {
    expect(header).toContain("PRD Writer");
    expect(header).toContain("历史需求");
    expect(header).toContain("模板");
    expect(header).toContain("设置");
  });

  it("contains one chat composer and optional workflow actions", () => {
    expect(workbench).toContain("描述需求或上传文档");
    expect(workbench).toContain("跳过技术拷问");
    expect(workbench).toContain("跳过原型");
  });

  it("removes implementation copy and legacy dashboard panels", () => {
    for (const banned of ["TEAM KNOWLEDGE TO PRD", "BYOK", "支持 DeepSeek", "证据与草稿", "工作区", "STEP 01"]) {
      expect(workbench).not.toContain(banned);
    }
  });
});
