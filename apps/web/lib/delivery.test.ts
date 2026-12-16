import { it, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { wordDraft, uniqueSources } from "./delivery";
it("embeds the edited text and PNG inside Word", async()=>{
 const files=unzipSync(new Uint8Array(await (await wordDraft("# 修改后\n\n- 列表","data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB")).arrayBuffer()));
 expect(strFromU8(files["word/document.xml"])).toContain("修改后");
 expect(Object.keys(files).some(path=>path.startsWith("word/media/") && path.endsWith(".png"))).toBe(true);
});
it("groups repeated retrieval titles",()=>{
 expect(uniqueSources([{title:" A"},{title:"A"},{title:"B"}])).toEqual(["A","B"]);
});
