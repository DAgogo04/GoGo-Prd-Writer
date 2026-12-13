export type ProductStage = "upload" | "history" | "template" | "prd";
export type StepStatus = "complete" | "current" | "upcoming";

const stages: ProductStage[] = ["upload", "history", "template"];

export function progressForStage(stage: ProductStage): StepStatus[] {
  const activeIndex = stages.indexOf(stage);
  return stages.map((item, index) => {
    if (stage === "prd") return "complete";
    if (index < activeIndex) return "complete";
    if (index === activeIndex) return "current";
    return "upcoming";
  });
}
