export type ProductStage = "upload" | "history" | "template" | "prototype" | "technical_review" | "prd";
export type StepStatus = "complete" | "current" | "upcoming";

export const stages: ProductStage[] = ["upload", "history", "template", "prototype", "technical_review", "prd"];

export function progressForStage(stage: ProductStage): StepStatus[] {
  const activeIndex = stages.indexOf(stage);
  return stages.map((_, index) => index === activeIndex ? "current" : index < activeIndex ? "complete" : "upcoming");
}
