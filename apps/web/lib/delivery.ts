export function uniqueSources(items: Record<string, unknown>[]) {
  return [...new Set(items.map(item => String(item.title ?? "历史 PRD").trim()))];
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

export async function wordDraft(draft: string, png: string) {
  const { Document, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, ImageRun, Packer, WidthType } = await import("docx");
  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];
  const lines = draft.split(/\r?\n/);
  const runs = (line: string) => line.replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").split(/(\*\*.+?\*\*)/g).map(t =>
    new TextRun({text:t.replace(/\*\*|`/g,""), bold:t.startsWith("**")}));
  for (let i=0;i<lines.length;i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.includes("|") && /^\|?\s*:?-{3,}/.test(lines[i+1]?.trim() ?? "")) {
      const rows = [line];
      i++;
      while (lines[i+1]?.includes("|")) rows.push(lines[++i]);
      children.push(new Table({width:{size:100,type:WidthType.PERCENTAGE},rows:rows.map((row,index)=>
        new TableRow({tableHeader:index===0, children:row.replace(/^\||\|$/g,"").split("|").map(cell=>
          new TableCell({children:[new Paragraph({children:runs(cell.trim())})],shading:index===0?{fill:"EAF0FF"}:undefined}))}))}));
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+/);
    children.push(new Paragraph({
      children:runs(line.replace(/^(#{1,6}|[-*])\s+/,"")),
      heading:heading ? [HeadingLevel.HEADING_1,HeadingLevel.HEADING_2,HeadingLevel.HEADING_3][Math.min(2,heading[1].length-1)] : undefined,
      bullet:/^[-*] /.test(line)?{level:0}:undefined,
      spacing:{after:140,line:340},
    }));
  }
  if (png) {
    const data = Uint8Array.from(atob(png.split(",")[1]),c=>c.charCodeAt(0));
    const header = new DataView(data.buffer);
    const ratio = header.getUint32(20)/header.getUint32(16);
    const width = Math.min(585, 790/ratio);
    children.push(new Paragraph({text:"产品原型",heading:HeadingLevel.HEADING_2,keepNext:true}),
      new Paragraph({children:[new ImageRun({type:"png",data,transformation:{width,height:width*ratio}})]}));
  }
  return Packer.toBlob(new Document({sections:[{children}]}));
}

export async function downloadDraft(draft:string, png:string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await wordDraft(draft,png));
  link.download = (draft.match(/^#\s+(.+)/m)?.[1] ?? "PRD").replace(/[\\/:*?"<>|]/g,"-").slice(0,75)+".docx";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
