import { describe, expect, it } from "vitest";
import { shouldSendOnKeyDown, clipboardImages } from "./composer-input";

describe("composer input", () => {
  it("sends on Enter but preserves a newline for Shift+Enter", () => {
    expect(shouldSendOnKeyDown({ key: "Enter", shiftKey: false, isComposing: false })).toBe(true);
    expect(shouldSendOnKeyDown({ key: "Enter", shiftKey: true, isComposing: false })).toBe(false);
  });

  it("keeps image files pasted from the clipboard", () => {
    const image = new File(["image"], "brief.png", { type: "image/png" });
    const text = new File(["text"], "brief.txt", { type: "text/plain" });

    expect(clipboardImages([text, image])).toEqual([image]);
  });
});
