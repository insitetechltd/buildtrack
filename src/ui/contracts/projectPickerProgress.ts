import { normalizeProjectStatus } from "@/ui/contracts/projectStatus";
import { projectShareSummary, type ProjectShareInput } from "@/utils/projectShare";

/** Display status on Select Project. Overdue is not stored on the project. */
export type PickerStatusKey = "planning" | "active" | "completed" | "cancelled" | "overdue";

/**
 * On-going and Planning become Overdue once the project end date has passed.
 * Completed and Cancelled stay as stored.
 */
export function pickerStatusKey(
  status: string,
  endDate: string | null | undefined,
  now: number,
): PickerStatusKey {
  const normalized = normalizeProjectStatus(status);
  if (normalized === "completed" || normalized === "cancelled") {
    return normalized;
  }
  if (endDate) {
    const end = Date.parse(endDate);
    if (Number.isFinite(end) && end < now) {
      return "overdue";
    }
  }
  return normalized;
}

/**
 * Share sum against a fixed 100. Tasks with no share split the remainder equally. No tasks is 0.
 * A completed project is a full bar.
 */
export function pickerProgressPercent(statusKey: PickerStatusKey, tasks: ProjectShareInput[], projectId: string): number {
  if (statusKey === "completed") return 100;
  const summary = projectShareSummary(tasks, projectId);
  return Math.min(100, Math.max(0, summary.projectPercent));
}
