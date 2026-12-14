export type ComposerKey = { key: string; shiftKey: boolean; isComposing: boolean };

export function shouldSendOnKeyDown(event: ComposerKey): boolean {
  return event.key === "Enter" && !event.shiftKey && !event.isComposing;
}

export function clipboardImages(files: Iterable<File>): File[] {
  return Array.from(files).filter((file) => file.type.startsWith("image/"));
}
