import { strToU8, zipSync } from "fflate";

export function uniqueSources(items: Record<string, unknown>[]) {
  return [...new Set(items.map(item => String(item.title ?? "历史 PRD").trim()))];
}

export function packageDraft(draft: string, png: Uint8Array) {
  return zipSync({
    "PRD.md": strToU8(draft + "\n\n## 产品原型\n\n![产品原型](assets/prototype.png)\n"),
    "assets/prototype.png": png,
  });
}

export async function renderPng(result: string) {
  const svg = result.match(/<svg\b[\s\S]*?<\/svg>/i)?.[0];
  if (!svg || svg.length > 500000) throw Error("原型格式无效，请重新生成");
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  const root = doc.documentElement;
  if (root.localName !== "svg" || doc.querySelector("script,foreignObject,iframe,animate,set")) throw Error("无法解析原型，请重新生成");
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = Math.min(6000, Math.round(1600 * image.naturalHeight / image.naturalWidth));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/png");
}

export function downloadDraft(draft: string, png: string) {
  const data = png ? packageDraft(draft, Uint8Array.from(atob(png.split(",")[1]), c => c.charCodeAt(0))).slice() : draft;
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], {type: png ? "application/zip" : "text/markdown;charset=utf-8"}));
  link.download = png ? "PRD.zip" : "PRD.md";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
