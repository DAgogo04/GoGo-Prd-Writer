export type ProductStage = "upload" | "history" | "template" | "prototype" | "technical_review" | "prd";
export type StepStatus = "complete" | "current" | "upcoming";

const stages: ProductStage[] = ["upload", "history", "template", "prototype", "technical_review", "prd"];

export function progressForStage(stage: ProductStage): StepStatus[] {
  const activeIndex = stages.indexOf(stage);
  return stages.map((item, index) => {
    if (index < activeIndex) return "complete";
    if (index === activeIndex) return "current";
    return "upcoming";
  });
}
