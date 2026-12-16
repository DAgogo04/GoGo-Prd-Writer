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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540">
<title>${safeTitle}</title><rect width="960" height="540" fill="#10141c"/>
<g fill="#fff" font-family="sans-serif"><text x="44" y="46" font-size="26" font-weight="700">Evoto</text>
<text x="690" y="43" font-size="16">功能　　教程　　下载</text>
<text x="44" y="181" font-size="38" font-weight="bold">AI 修图，细节可见</text>
<text x="44" y="228" font-size="18">拖动滑杆，对比修图前后的光影。</text>
<rect x="44" y="277" rx="23" width="164" height="46" fill="#9775ff"/><text x="91" y="307" font-size="17">免费试用</text>
<rect x="459" y="88" width="460" height="300" rx="14" fill="#f0ab80"/><circle cx="773" cy="181" r="58" fill="#ffe6a0"/>
<path d="M459 335L600 170L695 256L790 210L919 330V388H459Z" fill="#674660"/>
<path d="M459 357L560 289L695 330L827 273L919 311V388H459Z" fill="#302e49"/>
<rect x="459" y="88" width="230" height="300" fill="#49596d" opacity=".68"/>
<path d="M689 88V388" stroke="white" stroke-width="3"/><circle cx="689" cy="238" r="16"/>
<text x="480" y="119">原图</text><text x="850" y="119">修图后</text>
<text x="44" y="463" font-size="22">常见问题</text><text x="44" y="506">可以保留原始照片吗？</text><text x="889" y="506">＋</text></g></svg>`;
}
