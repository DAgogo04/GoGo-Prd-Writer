import { it, expect } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { packageDraft, uniqueSources } from "./delivery";
it("packages edited markdown and relative prototype file",()=>{
 const files=unzipSync(packageDraft("# 修改后",new Uint8Array([137,80])));
 expect(strFromU8(files["PRD.md"])).toContain("# 修改后");
 expect(strFromU8(files["PRD.md"])).toContain("](assets/prototype.png)");
 expect([...files["assets/prototype.png"]]).toEqual([137,80]);
});
it("groups repeated retrieval titles",()=>{
 expect(uniqueSources([{title:" A"},{title:"A"},{title:"B"}])).toEqual(["A","B"]);
});
