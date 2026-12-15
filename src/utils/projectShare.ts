/**
 * Share of a project (M-WEIGHT-01).
 * The project is always 100. A task contributes share × its own completion / 100.
 * Unassigned share is unfinished work with no task.
 */

export type ProjectShareInput = {
  projectId: string;
  parentTaskId?: string | null;
  projectWeight?: number | null;
  completionPercentage?: number | null;
  status?: string | null;
  cancelledAt?: string | null;
  deletedAt?: string | null;
};

export type ProjectShareSummary = {
  show: boolean;
  projectPercent: number;
  assignedPercent: number;
  unassignedPercent: number;
};

const EXCLUDED_STATUS = new Set(["reported", "resolved", "dismissed", "cancelled"]);

/** Integer 1–100, or null when the column is empty or not a share. */
export function readProjectWeight(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 100) return null;
  return n;
}

function countsTowardPlan(task: ProjectShareInput, projectId: string): boolean {
  if (task.projectId !== projectId) return false;
  if (task.parentTaskId) return false;
  if (task.cancelledAt || task.deletedAt) return false;
  if (task.status && EXCLUDED_STATUS.has(task.status)) return false;
  const share = task.projectWeight;
  return typeof share === "number" && Number.isInteger(share) && share >= 1 && share <= 100;
}

export function projectShareSummary(
  tasks: ProjectShareInput[],
  projectId: string,
): ProjectShareSummary {
  let assigned = 0;
  let points = 0;
  for (const task of tasks) {
    if (!countsTowardPlan(task, projectId)) continue;
    const share = task.projectWeight as number;
    const completion = Math.min(100, Math.max(0, task.completionPercentage ?? 0));
    assigned += share;
    points += (share * completion) / 100;
  }
  const assignedPercent = Math.min(100, assigned);
  return {
    show: assigned > 0,
    projectPercent: Math.round(points),
    assignedPercent,
    unassignedPercent: Math.max(0, 100 - assigned),
  };
}

/** True when saving this share would put the project over 100. */
export function shareExceedsPlan(
  tasks: ProjectShareInput[],
  projectId: string,
  nextShare: number | null,
  editingTaskId?: string,
  taskIds?: Map<ProjectShareInput, string>,
): boolean {
  if (nextShare == null) return false;
  let assigned = 0;
  for (const task of tasks) {
    if (editingTaskId && taskIds?.get(task) === editingTaskId) continue;
    if (!countsTowardPlan(task, projectId)) continue;
    assigned += task.projectWeight as number;
  }
  return assigned + nextShare > 100;
}

export function assignedShareLine(summary: ProjectShareSummary): string {
  return `${summary.assignedPercent}% assigned · ${summary.unassignedPercent}% still has no task`;
}

export function projectPercentLine(summary: ProjectShareSummary): string {
  return `${summary.projectPercent}% of this project · ${summary.unassignedPercent}% still has no task`;
}
