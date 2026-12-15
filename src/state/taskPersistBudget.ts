import type { Task, TaskActivity } from "@/types/buildtrack";

/**
 * The login crash was JSON.stringify of the live task objects (and a second
 * Object.entries copy of query meta) while the screen was changing.
 * 150 task records are only a few hundred KB. This budget is a rail against
 * a runaway field, not a limit of the phone. 8 MB is a small slice of the
 * JavaScript heap and is enough for thousands of open tasks.
 */
export const TASK_PERSIST_BUDGET_BYTES = 8 * 1024 * 1024;

const ACTIVITIES_PER_TASK = 20;
const DESCRIPTION_CAP_WHEN_TIGHT = 500;

export interface PersistedTaskSlice {
  tasks: Task[];
  archivedTasks: Task[];
  companySnapshotLoaded: boolean;
  taskChangeCursor: string | null;
  activityChangeCursor: string | null;
  taskCursorAppliedIds: string[];
  activityCursorAppliedIds: string[];
  taskQueryMeta: Record<string, never>;
  savedForUserId: string | null;
}

interface SnapshotSource {
  tasks: Task[];
  companySnapshotLoaded: boolean;
  taskChangeCursor: string | null;
  activityChangeCursor: string | null;
  taskCursorAppliedIds: string[];
  activityCursorAppliedIds: string[];
}

function emptySlice(): PersistedTaskSlice {
  return {
    tasks: [],
    archivedTasks: [],
    companySnapshotLoaded: false,
    taskChangeCursor: null,
    activityChangeCursor: null,
    taskCursorAppliedIds: [],
    activityCursorAppliedIds: [],
    taskQueryMeta: {},
    savedForUserId: null,
  };
}

export function savedTasksBelongToUser(
  savedForUserId: string | null | undefined,
  currentUserId: string | null | undefined,
): boolean {
  if (!currentUserId) return true;
  return savedForUserId === currentUserId;
}

function photoPaths(activity: TaskActivity): string[] | undefined {
  const photos = (activity.data as { photos?: unknown } | undefined)?.photos;
  if (!Array.isArray(photos)) return undefined;
  const paths = photos.filter((photo): photo is string => typeof photo === "string");
  return paths.length > 0 ? paths : undefined;
}

function slimActivity(activity: TaskActivity): TaskActivity {
  const photos = photoPaths(activity);
  return {
    id: activity.id,
    taskId: activity.taskId,
    userId: activity.userId,
    activityType: activity.activityType,
    timestamp: activity.timestamp,
    description: activity.description ?? "",
    completionPercentage: activity.completionPercentage,
    status: activity.status,
    createdAt: activity.createdAt ?? activity.timestamp,
    data: {
      ...(activity.data && typeof activity.data === "object" ? activity.data : {}),
      photos: photos ?? [],
    } as TaskActivity["data"],
  };
}

function slimTask(task: Task, options: { activities: boolean; descriptionCap: number | null }): Task {
  const activities = options.activities
    ? (task.activities ?? []).slice(-ACTIVITIES_PER_TASK).map(slimActivity)
    : [];
  const description = task.description ?? "";
  return {
    id: task.id,
    projectId: task.projectId,
    parentTaskId: task.parentTaskId,
    nestingLevel: task.nestingLevel,
    rootTaskId: task.rootTaskId,
    title: task.title,
    description:
      options.descriptionCap == null ? description : description.slice(0, options.descriptionCap),
    taskReference: task.taskReference,
    billingStatus: task.billingStatus,
    priority: task.priority,
    dueDate: task.dueDate,
    category: task.category,
    attachments: (task.attachments ?? []).filter((item): item is string => typeof item === "string"),
    locationOnSite: task.locationOnSite,
    location: task.location,
    assignedTo: task.assignedTo ?? [],
    primaryAssigneeId: task.primaryAssigneeId,
    delegatedUserIds: task.delegatedUserIds,
    assignedBy: task.assignedBy,
    originalAssignedBy: task.originalAssignedBy,
    containerId: task.containerId,
    subContainerId: task.subContainerId,
    tags: task.tags,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    status: task.status,
    completionPercentage: task.completionPercentage,
    projectWeight: task.projectWeight ?? null,
    acceptedBy: task.acceptedBy,
    acceptedAt: task.acceptedAt,
    declinedReason: task.declinedReason,
    reviewedBy: task.reviewedBy,
    reviewedAt: task.reviewedAt,
    cancelledAt: task.cancelledAt,
    cancelledBy: task.cancelledBy,
    deletedAt: task.deletedAt,
    deletedBy: task.deletedBy,
    archivedAt: task.archivedAt,
    archivedBy: task.archivedBy,
    starredByUsers: task.starredByUsers,
    hasUnreadChanges: task.hasUnreadChanges,
    lastEditedAt: task.lastEditedAt,
    activities,
    updates: [],
  };
}

function pack(source: SnapshotSource, tasks: Task[]): { slice: PersistedTaskSlice; bytes: number } {
  const slice: PersistedTaskSlice = {
    tasks,
    archivedTasks: [],
    companySnapshotLoaded: true,
    taskChangeCursor: source.taskChangeCursor,
    activityChangeCursor: source.activityChangeCursor,
    taskCursorAppliedIds: source.taskCursorAppliedIds,
    activityCursorAppliedIds: source.activityCursorAppliedIds,
    taskQueryMeta: {},
    savedForUserId: null,
  };
  const encoded = new TextEncoder().encode(JSON.stringify(slice));
  return { slice, bytes: encoded.length };
}

/**
 * Build the value written to storage. Never stringifies the live store.
 * Keeps every open task when the copy fits. Drops note history before it
 * drops the rows. If the rows alone cannot fit, saves nothing and the next
 * open does one full fetch.
 */
export function buildPersistedTaskSlice(
  source: SnapshotSource,
  budgetBytes = TASK_PERSIST_BUDGET_BYTES,
): PersistedTaskSlice {
  if (!source.companySnapshotLoaded) {
    return emptySlice();
  }

  const withNotes = pack(
    source,
    source.tasks.map((task) => slimTask(task, { activities: true, descriptionCap: null })),
  );
  if (withNotes.bytes <= budgetBytes) {
    return withNotes.slice;
  }

  const rowsOnly = pack(
    source,
    source.tasks.map((task) =>
      slimTask(task, { activities: false, descriptionCap: DESCRIPTION_CAP_WHEN_TIGHT }),
    ),
  );
  if (rowsOnly.bytes <= budgetBytes) {
    return rowsOnly.slice;
  }

  return emptySlice();
}
