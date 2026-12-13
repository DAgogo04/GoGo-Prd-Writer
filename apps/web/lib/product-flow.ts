const requiredSections = [
  { patterns: ["异常", "error", "edge case"], issue: "缺少异常场景" },
  { patterns: ["埋点", "analytics", "tracking"], issue: "缺少数据埋点" },
  { patterns: ["验收", "acceptance"], issue: "缺少验收标准" },
];

export function reviewDraft(draft: string): string[] {
  const normalized = draft.toLowerCase();
  return requiredSections
    .filter(({ patterns }) => !patterns.some((pattern) => normalized.includes(pattern)))
    .map(({ issue }) => issue);
}

export function reviewRequirement(
  brief: { problem: string; users: string; metric: string },
  sections: string,
  hasPrototype: boolean,
): string[] {
  const normalized = sections.toLowerCase();
  const issues = requiredSections
    .filter(({ patterns }) => !patterns.some((pattern) => normalized.includes(pattern)))
    .map(({ issue }) => `确认${issue.replace("缺少", "")}`);
  if (!brief.problem || !brief.users || !brief.metric) issues.unshift("确认需求摘要");
  if (hasPrototype && !normalized.includes("原型")) issues.push("确认原型与交互一致");
  return issues;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export function buildPrototype(title: string): string {
  const safeTitle = escapeHtml(title.trim() || "产品原型");
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;padding:32px;font:15px/1.5 Arial,sans-serif;color:#171717;background:#f5f5f3}
    main{max-width:680px;margin:auto;padding:32px;background:white;border:1px solid #deded9;border-radius:16px}
    h1{margin:0 0 24px;font-size:26px}label{display:block;margin:16px 0 6px;font-weight:600}
    input,textarea{width:100%;padding:12px;border:1px solid #c8c8c2;border-radius:8px;font:inherit}textarea{min-height:120px}
    button{margin-top:20px;padding:11px 18px;border:0;border-radius:8px;background:#171717;color:white;font-weight:600}
  </style></head><body><main><h1>${safeTitle}</h1><label>需求</label><textarea placeholder="填写内容"></textarea><label>负责人</label><input placeholder="选择负责人"><button>提交</button></main></body></html>`;
}
