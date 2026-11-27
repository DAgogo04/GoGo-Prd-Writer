export type StepStatus = "complete" | "current" | "upcoming";

export type WorkflowSignals = {
  hasBrief: boolean;
  hasContext: boolean;
  hasTemplate: boolean;
  hasDraft: boolean;
};

export function resolveWorkflowProgress(signals: WorkflowSignals): StepStatus[] {
  const completed = [signals.hasBrief, signals.hasContext, signals.hasTemplate, signals.hasDraft];
  const currentIndex = completed.findIndex((value) => !value);
  const activeIndex = currentIndex === -1 ? 4 : currentIndex;
  return Array.from({ length: 5 }, (_, index) => {
    if (index < activeIndex) return "complete";
    if (index === activeIndex) return "current";
    return "upcoming";
  });
}
