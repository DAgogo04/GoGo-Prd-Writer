export type ProductStage = "upload" | "history" | "template" | "prototype" | "technical_review" | "prd";
export type StepStatus = "complete" | "current" | "upcoming";

const stages: ProductStage[] = ["upload", "history", "template", "prd", "prototype", "technical_review"];

export function progressForStage(stage: ProductStage, hasPrototype = false, hasReview = false): StepStatus[] {
  const activeIndex = stages.indexOf(stage);
  return stages.map((item, index) => {
    if (index === activeIndex) return "current";
    if (item === "prototype") return hasPrototype ? "complete" : "upcoming";
    if (item === "technical_review") return hasReview ? "complete" : "upcoming";
    if (index < activeIndex) return "complete";
    return "upcoming";
  });
}
