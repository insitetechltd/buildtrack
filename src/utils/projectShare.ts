/**
 * Share of a project (M-WEIGHT-01).
 * The project is always 100. A task with a share keeps that share.
 * Tasks with no share split the remaining percent equally.
 * A gap stays only when every counted task already has a share and those shares add up to less than 100.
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

function isEligibleTask(task: ProjectShareInput, projectId: string): boolean {
  if (task.projectId !== projectId) return false;
  if (task.parentTaskId) return false;
  if (task.cancelledAt || task.deletedAt) return false;
  if (task.status && EXCLUDED_STATUS.has(task.status)) return false;
  return true;
}

function explicitShare(task: ProjectShareInput): number | null {
  const share = task.projectWeight;
  if (typeof share === "number" && Number.isInteger(share) && share >= 1 && share <= 100) return share;
  return null;
}

function countsTowardPlan(task: ProjectShareInput, projectId: string): boolean {
  return isEligibleTask(task, projectId) && explicitShare(task) != null;
}

export function projectShareSummary(
  tasks: ProjectShareInput[],
  projectId: string,
): ProjectShareSummary {
  const specified: { share: number; completion: number }[] = [];
  const open: { completion: number }[] = [];
  for (const task of tasks) {
    if (!isEligibleTask(task, projectId)) continue;
    const completion = Math.min(100, Math.max(0, task.completionPercentage ?? 0));
    const share = explicitShare(task);
    if (share == null) open.push({ completion });
    else specified.push({ share, completion });
  }

  const explicitAssigned = specified.reduce((sum, task) => sum + task.share, 0);
  const remainder = Math.max(0, 100 - explicitAssigned);
  const implicitEach = open.length > 0 ? remainder / open.length : 0;
  const implicitAssigned = open.length > 0 ? remainder : 0;

  let points = 0;
  for (const task of specified) points += (task.share * task.completion) / 100;
  for (const task of open) points += (implicitEach * task.completion) / 100;

  return {
    show: specified.length + open.length > 0,
    projectPercent: Math.min(100, Math.round(points)),
    assignedPercent: Math.min(100, explicitAssigned + implicitAssigned),
    unassignedPercent: Math.max(0, 100 - explicitAssigned - implicitAssigned),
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
