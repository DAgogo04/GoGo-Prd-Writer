import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workbench = readFileSync(new URL("../components/workbench.tsx", import.meta.url), "utf8");
const header = readFileSync(new URL("../components/app-header.tsx", import.meta.url), "utf8");
const settings = readFileSync(new URL("../components/settings-page.tsx", import.meta.url), "utf8");
const templates = readFileSync(new URL("../components/templates-page.tsx", import.meta.url), "utf8");

describe("chat-first UI contract", () => {
  it("keeps the header short and routes secondary tasks", () => {
    expect(header).toContain("PRD Writer");
    expect(header).toContain("历史 PRD");
    expect(header).toContain("模板");
    expect(header).toContain("设置");
  });

  it("contains one chat composer and optional workflow actions", () => {
    expect(workbench).toContain("描述需求或上传文档");
    expect(workbench).toContain("生成原型");
    expect(workbench).toContain("技术质疑");
    expect(workbench).toContain("需求上传");
    expect(workbench).toContain("相似历史需求");
    expect(workbench).toContain("模板选择");
    expect(workbench).toContain("加载示例");
    expect(workbench).toContain("查看流程");
    expect(workbench).not.toContain("可跳过");
  });

  it("supports keyboard sending and pasted images in editable text fields", () => {
    expect(workbench).toContain("onKeyDown");
    expect(workbench).toContain("onPaste");
    expect(templates).toContain("onPaste");
  });

  it("removes implementation copy and legacy dashboard panels", () => {
    for (const banned of ["TEAM KNOWLEDGE TO PRD", "BYOK", "支持 DeepSeek", "证据与草稿", "工作区", "STEP 01"]) {
      expect(workbench).not.toContain(banned);
    }
  });

  it("offers a connection test for every saved provider", () => {
    expect(settings).toContain("verify(provider.id)");
    expect(settings).toContain("知识检索");
  });

  it("provides a dedicated Mem0 key and connection test", () => {
    expect(settings).toContain("Mem0 API Key");
    expect(settings).toContain("测试 Mem0");
  });

  it("offers Tongyi embedding and rerank configuration", () => {
    expect(settings).toContain("通义千问");
    expect(settings).toContain("重排序");
    expect(settings).toContain("text-embedding-v4");
    expect(settings).toContain("qwen3-rerank");
  });

  it("lets users create templates and exposes them to the workbench", () => {
    expect(templates).toContain("新建模板");
    expect(templates).toContain("saveTemplate");
    expect(workbench).toContain("listTemplates");
  });
});
