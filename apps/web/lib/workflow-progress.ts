export type ProductStage = "requirements" | "retrieval" | "technical_review" | "prototype" | "prd";
export type StepStatus = "complete" | "current" | "upcoming" | "skipped";

const stages: ProductStage[] = ["requirements", "retrieval", "technical_review", "prototype", "prd"];

export function progressForStage(stage: ProductStage, skipped: ReadonlySet<ProductStage>): StepStatus[] {
  const activeIndex = stages.indexOf(stage);
  return stages.map((item, index) => {
    if (skipped.has(item)) return "skipped";
    if (index < activeIndex) return "complete";
    if (index === activeIndex) return "current";
    return "upcoming";
  });
}
