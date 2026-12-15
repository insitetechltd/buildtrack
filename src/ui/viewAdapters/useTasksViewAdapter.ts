import { useEffect, useMemo, useRef, useState } from "react";
import { useAuthStore } from "@/state/authStore";
import { isPlatformSuperuser } from "@/config/platformSuperusers";
import { useProjectStoreWithInit } from "@/state/projectStore.supabase";
import { useProjectFilterStore } from "@/state/projectFilterStore";
import { useTaskStore } from "@/state/taskStore.supabase";
import { type Priority, type Task, type TaskStatus } from "@/types/buildtrack";
import { getResponsibilityToken, isTaskOverdue } from "@/utils/accountabilityEngine";
import {
  canFilerArchiveOpenReport,
  isArchivableLifecycleStatus,
} from "@/utils/taskLifecycleStatus";
import { formatVisibleTaskStatus } from "@/utils/taskStatusLabel";
import { mergeAssignedToIds } from "@/ui/contracts/taskDelegation";
import {
  filterTasksForViewer,
  filterViewerProjectIdsForCompany,
  isProjectScopeReady,
  resolveTaskSelectRoleBand,
} from "@/ui/contracts/taskVisibilityPermissions";
import { resolveWorkspaceProjectId } from "@/ui/contracts/workspaceProject";
import { isPdfPointer } from "@/utils/storedFileName";
import {
  extractBuildtrackStoragePath,
  getFileUrl,
  prefetchSignedUrls,
  subscribeSignedUrlCache,
} from "@/api/fileUploadService";
import type {
  TasksActiveFilterChipModel,
  TasksOverdueWindowValue,
  TasksQueueBucketId,
  TasksQueueFilterValue,
  TasksQueueId,
  TasksSortDirection,
  TasksSortField,
  TasksSortOrderValue,
  TasksStatusFilterValue,
  TasksScreenRowItem,
  TasksScreenViewAdapterOutput,
} from "@/ui/contracts/viewAdapters";
import type { StatusSemanticToken } from "@/ui/contracts/primitives";
import type { TasksSearchInputData } from "@/ui/mappers/tasksMappers";
import { getTranslations, useTranslation } from "@/utils/useTranslation";

type AppliedTasksFilters = {
  queue: TasksQueueFilterValue;
  status: TasksStatusFilterValue;
  overdueWindow: TasksOverdueWindowValue;
  sortOrder: TasksSortOrderValue;
};

type StagedFiltersUpdater =
  | AppliedTasksFilters
  | ((current: AppliedTasksFilters) => AppliedTasksFilters);

const DEFAULT_FILTERS: AppliedTasksFilters = {
  queue: "all_queues",
  status: "any_status",
  overdueWindow: "show_all",
  sortOrder: "newest_created",
};

function resolveSortFieldAndDirection(
  sortOrder: TasksSortOrderValue,
): { field: TasksSortField; direction: TasksSortDirection } {
  switch (sortOrder) {
    case "oldest_created":
      return { field: "created_at", direction: "asc" };
    case "due_soonest":
      return { field: "due_date", direction: "asc" };
    case "due_latest":
      return { field: "due_date", direction: "desc" };
    case "recently_updated":
      return { field: "modified_at", direction: "desc" };
    case "newest_created":
    default:
      return { field: "created_at", direction: "desc" };
  }
}

function getSortOrderLabel(sortOrder: TasksSortOrderValue): string {
  switch (sortOrder) {
    case "oldest_created":
      return "Oldest created";
    case "due_soonest":
      return "Due soonest";
    case "due_latest":
      return "Due latest";
    case "recently_updated":
      return "Recently updated";
    case "newest_created":
    default:
      return "Newest created";
  }
}

function getSortSummaryLabel(sortOrder: TasksSortOrderValue): string {
  switch (sortOrder) {
    case "oldest_created":
      return "Created · Oldest first";
    case "due_soonest":
      return "Due date · Earliest first";
    case "due_latest":
      return "Due date · Latest first";
    case "recently_updated":
      return "Updated · Newest first";
    case "newest_created":
    default:
      return "Created · Newest first";
  }
}

const LEGACY_QUEUE_CYCLE: TasksQueueFilterValue[] = ["inbox", "outbox"];
const LEGACY_STATUS_CYCLE: TasksStatusFilterValue[] = ["new", "doing", "review"];

function formatTaskStatusLabel(status: TaskStatus): string {
  return formatVisibleTaskStatus(status);
}

function mapTaskStatusToToken(status: TaskStatus): StatusSemanticToken {
  switch (status) {
    case "reported":
    case "new":
    case "assigned":
    case "received":
    case "not_started":
      return "task_new";
    case "accepted":
      return "task_accepted";
    case "in_progress":
    case "wip":
      return "task_in_progress";
    case "submitted_for_review":
    case "reviewing":
      return "task_submitted_for_review";
    case "approved":
    case "completed":
    case "done":
      return "task_approved";
    case "declined":
    case "rejected":
      return "task_rejected";
    case "cancelled":
    case "dismissed":
    case "resolved":
      return "task_cancelled";
    default:
      return "custom";
  }
}

function formatPriority(priority: Priority): string {
  return priority.replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildAssigneeSummary(task: Task): string {
  const assignees = task.assignedTo ?? [];
  if (assignees.length === 0) {
    return "Unassigned";
  }

  if (assignees.length === 1) {
    return "1 assignee";
  }

  return `${assignees.length} assignees`;
}

function collectTaskPhotoUris(task: Task): string[] {
  const activityPhotos =
    task.activities?.flatMap((activity) => {
      const photos = (activity.data as { photos?: string[] } | undefined)?.photos;
      return Array.isArray(photos) ? photos : [];
    }) ?? [];
  const updatePhotos = task.updates?.flatMap((update) => update.photos ?? []) ?? [];

  return [...(task.attachments ?? []), ...updatePhotos, ...activityPhotos]
    .map(resolveImageUri)
    .filter(
    (value, index, collection): value is string => Boolean(value) && collection.indexOf(value) === index,
  );
}

function keepPaintableImage(uri: string | null | undefined): string | undefined {
  if (!uri || isPdfPointer(uri)) {
    return undefined;
  }
  return uri;
}

function resolveImageUri(uri?: unknown): string | undefined {
  if (!uri) {
    return undefined;
  }

  if (typeof uri === "object") {
    const attachment = uri as {
      uri?: string;
      annotatedUri?: string;
      public_url?: string;
      publicUrl?: string;
      storage_path?: string;
      storagePath?: string;
    };
    return (
      resolveImageUri(attachment.public_url) ??
      resolveImageUri(attachment.publicUrl) ??
      resolveImageUri(attachment.annotatedUri) ??
      resolveImageUri(attachment.uri) ??
      resolveImageUri(attachment.storage_path) ??
      resolveImageUri(attachment.storagePath)
    );
  }

  if (typeof uri !== "string") {
    return undefined;
  }

  if (/^(file:|content:|data:|asset:)/i.test(uri)) {
    return keepPaintableImage(uri);
  }

  if (/^https?:/i.test(uri)) {
    // Legacy public / expired signed URLs must be re-signed for the private bucket.
    if (extractBuildtrackStoragePath(uri)) {
      return keepPaintableImage(getFileUrl(uri));
    }
    return keepPaintableImage(uri);
  }

  return keepPaintableImage(getFileUrl(uri));
}

function stringRefsFromUnknown(values: unknown[]): string[] {
  return values.flatMap((value) => {
    if (typeof value === "string" && value.length > 0) {
      return [value];
    }
    if (!value || typeof value !== "object") {
      return [];
    }
    const attachment = value as {
      uri?: string;
      public_url?: string;
      publicUrl?: string;
      storage_path?: string;
      storagePath?: string;
    };
    return [
      attachment.public_url,
      attachment.publicUrl,
      attachment.storage_path,
      attachment.storagePath,
      attachment.uri,
    ].filter((candidate): candidate is string => typeof candidate === "string" && candidate.length > 0);
  });
}

function buildContextLine(task: Task): string | undefined {
  const locationParts = [task.location?.address, task.containerId, task.subContainerId].filter(Boolean);
  const locationLine = locationParts.join(", ");

  if (locationLine) {
    return locationLine;
  }

  const description = task.description?.trim();

  if (description) {
    return description;
  }

  return undefined;
}

function matchesNewStatusFilter(status: TaskStatus): boolean {
  return (
    status === "new" ||
    status === "not_started" ||
    status === "assigned" ||
    status === "received"
  );
}

function matchesWipStatusFilter(status: TaskStatus): boolean {
  return (
    status === "accepted" ||
    status === "in_progress" ||
    status === "wip" ||
    status === "rejected" ||
    status === "reported"
  );
}

function matchesReviewingStatusFilter(status: TaskStatus): boolean {
  return status === "submitted_for_review" || status === "reviewing" || status === "declined";
}

function matchesOutboxReviewingStatusFilter(status: TaskStatus): boolean {
  return status === "submitted_for_review" || status === "reviewing";
}

function isOverdueFilter(statusFilter: string): boolean {
  return (
    statusFilter === "received-overdue" ||
    statusFilter === "assigned-overdue" ||
    statusFilter === "wip-overdue" ||
    statusFilter === "reviewing-overdue"
  );
}

function matchesStatusFilter(status: TaskStatus, statusFilter: string): boolean {
  switch (statusFilter) {
    case "new":
    case "received":
    case "assigned":
    case "received-overdue":
    case "assigned-overdue":
      return matchesNewStatusFilter(status);
    case "wip":
    case "wip-overdue":
      return matchesWipStatusFilter(status);
    case "reviewing":
    case "reviewing-overdue":
      return matchesReviewingStatusFilter(status);
    default:
      return true;
  }
}

function getQueueTitle(queue: TasksQueueId): string {
  const t = getTranslations();
  return queue === "my_queue" ? t.activity.myQueue : t.activity.teamQueue;
}

function getBucketTitle(bucket: TasksQueueBucketId): string {
  const t = getTranslations();
  switch (bucket) {
    case "new":
      return t.activity.bucketNew;
    case "wip":
      return t.activity.bucketDoing;
    case "review":
      return t.activity.bucketReview;
    case "overdue":
      return t.dashboard.overdue;
  }

  return t.activity.bucketNew;
}

function getLatestMeaningfulTimestamp(task: Task): string {
  const activityTimestamps =
    task.activities?.flatMap((activity) => [activity.timestamp, activity.createdAt].filter(Boolean)) ?? [];
  const updateTimestamps = task.updates?.map((update) => update.timestamp).filter(Boolean) ?? [];

  const timestamps = [
    task.updatedAt,
    task.lastEditedAt,
    task.reviewedAt,
    task.acceptedAt,
    task.createdAt,
    ...activityTimestamps,
    ...updateTimestamps,
  ].filter((value): value is string => Boolean(value));

  return timestamps.sort((left, right) => right.localeCompare(left))[0] ?? "";
}

function formatTaskDateLabel(prefix: string, timestamp?: string): string | undefined {
  if (!timestamp) {
    return undefined;
  }

  return `${prefix}: ${timestamp.slice(0, 10)}`;
}

function buildSortAwareDateLabel(task: Task, field: TasksSortField): string | undefined {
  const modifiedAt = getLatestMeaningfulTimestamp(task) || undefined;
  const createdAt = task.createdAt || undefined;
  const dueDate = task.dueDate || undefined;

  if (field === "due_date") {
    return (
      formatTaskDateLabel("Due", dueDate) ??
      formatTaskDateLabel("Modified", modifiedAt) ??
      formatTaskDateLabel("Created on", createdAt)
    );
  }

  if (field === "modified_at") {
    return (
      formatTaskDateLabel("Modified", modifiedAt) ??
      formatTaskDateLabel("Created on", createdAt) ??
      formatTaskDateLabel("Due", dueDate)
    );
  }

  return (
    formatTaskDateLabel("Created on", createdAt) ??
    formatTaskDateLabel("Modified", modifiedAt) ??
    formatTaskDateLabel("Due", dueDate)
  );
}

function getPriorityRank(priority: Priority): number {
  switch (priority) {
    case "critical":
      return 0;
    case "high":
      return 1;
    case "medium":
      return 2;
    case "low":
      return 3;
    default:
      return 4;
  }
}

function getStatusFlowRank(status: TaskStatus): number {
  if (matchesNewStatusFilter(status)) return 0;
  if (matchesWipStatusFilter(status)) return 1;
  if (matchesReviewingStatusFilter(status)) return 2;
  return 3;
}

function compareTasksForSearchFirstList(left: Task, right: Task): number {
  const priorityDelta = getPriorityRank(left.priority) - getPriorityRank(right.priority);
  if (priorityDelta !== 0) {
    return priorityDelta;
  }

  const recencyDelta = getLatestMeaningfulTimestamp(right).localeCompare(
    getLatestMeaningfulTimestamp(left),
  );
  if (recencyDelta !== 0) {
    return recencyDelta;
  }

  return getStatusFlowRank(left.status) - getStatusFlowRank(right.status);
}

function getNextCycleValue<TValue extends string>(cycle: TValue[], current: TValue): TValue {
  const currentIndex = cycle.indexOf(current);

  if (currentIndex === -1) {
    return cycle[0];
  }

  return cycle[(currentIndex + 1) % cycle.length];
}

function getComparableTimestamp(value?: string): number | null {
  if (!value) {
    return null;
  }

  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function getSortTimestamp(task: Task, field: TasksSortField): number | null {
  if (field === "created_at") {
    return getComparableTimestamp(task.createdAt);
  }

  if (field === "due_date") {
    return getComparableTimestamp(task.dueDate);
  }

  return getComparableTimestamp(getLatestMeaningfulTimestamp(task));
}

function compareTasksBySortField(
  left: Task,
  right: Task,
  field: TasksSortField,
  direction: TasksSortDirection,
): number {
  const leftTimestamp = getSortTimestamp(left, field);
  const rightTimestamp = getSortTimestamp(right, field);

  if (leftTimestamp === null && rightTimestamp === null) {
    return compareTasksForSearchFirstList(left, right);
  }

  if (leftTimestamp === null) {
    return 1;
  }

  if (rightTimestamp === null) {
    return -1;
  }

  const delta = direction === "asc" ? leftTimestamp - rightTimestamp : rightTimestamp - leftTimestamp;
  if (delta !== 0) {
    return delta;
  }

  return compareTasksForSearchFirstList(left, right);
}

function resolveQueueForTask(
  task: Task,
  currentUserId: string,
  options?: { includeVisibleProjectPeers?: boolean },
): TasksQueueId | null {
  const assignedIds = mergeAssignedToIds({
    assignedTo: task.assignedTo || [],
    primaryAssigneeId: task.primaryAssigneeId,
    delegatedUserIds: task.delegatedUserIds || [],
  });
  const isAssignedToUser = assignedIds.some((id) => String(id) === String(currentUserId));
  const isAssignedByUser = String(task.assignedBy ?? "") === String(currentUserId);

  if (isAssignedToUser) {
    return "my_queue";
  }

  if (isAssignedByUser) {
    return "team_queue";
  }

  // Admin/manager (and PA via that band) already passed filterTasksForViewer.
  // Peer job tasks must still appear in Tasks — Activity already lists them.
  if (options?.includeVisibleProjectPeers) {
    return "team_queue";
  }

  return null;
}

function resolveBucketForTask(task: Task): TasksQueueBucketId | null {
  if (matchesNewStatusFilter(task.status)) {
    return "new";
  }

  if (matchesWipStatusFilter(task.status)) {
    return "wip";
  }

  if (matchesReviewingStatusFilter(task.status)) {
    return "review";
  }

  return null;
}

function matchesSearchQuery(task: Task, projectName: string, normalizedQuery: string): boolean {
  if (normalizedQuery.length === 0) {
    return true;
  }

  const haystack = [
    task.title,
    task.description,
    task.taskReference,
    task.containerId,
    task.subContainerId,
    projectName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return haystack.includes(normalizedQuery);
}

function getQueueFilterLabel(queue: TasksQueueFilterValue): string {
  switch (queue) {
    case "inbox":
      return "Inbox";
    case "outbox":
      return "Outbox";
    case "archived":
      return "Archived";
    case "all_queues":
    default:
      return "All queues";
  }
}

function getStatusFilterLabel(status: TasksStatusFilterValue): string {
  switch (status) {
    case "new":
      return "New";
    case "doing":
      return "Active";
    case "review":
      return "Review";
    case "overdue":
      return "Overdue";
    case "any_status":
    default:
      return "Any status";
  }
}

function getOverdueWindowLabel(value: TasksOverdueWindowValue): string {
  switch (value) {
    case "three_active":
      return "3 active";
    case "one_week":
      return "1 week";
    case "one_month":
      return "1 month";
    case "show_all":
    default:
      return "Show all";
  }
}

function getFiltersFromLaunchPreset(
  bucket?: "new" | "wip" | "review" | "overdue",
  queue?: TasksQueueId,
): AppliedTasksFilters {
  if (!bucket || !queue) {
    return DEFAULT_FILTERS;
  }

  let status: TasksStatusFilterValue = "any_status";
  if (bucket === "wip") {
    status = "doing";
  } else if (bucket === "review") {
    status = "review";
  } else if (bucket === "overdue") {
    status = "overdue";
  } else if (bucket === "new") {
    status = "new";
  }

  return {
    queue: queue === "team_queue" ? "outbox" : "inbox",
    status,
    overdueWindow: "show_all",
    sortOrder: DEFAULT_FILTERS.sortOrder,
  };
}

function isWithinOverdueWindow(task: Task, overdueWindow: TasksOverdueWindowValue): boolean {
  if (overdueWindow === "show_all") {
    return true;
  }

  if (!isTaskOverdue(task) || !task.dueDate) {
    return false;
  }

  const dueDate = new Date(task.dueDate).getTime();
  const now = Date.now();
  if (!Number.isFinite(dueDate) || dueDate > now) {
    return false;
  }

  const daysOverdue = (now - dueDate) / (1000 * 60 * 60 * 24);
  switch (overdueWindow) {
    case "three_active":
      return daysOverdue <= 3;
    case "one_week":
      return daysOverdue <= 7;
    case "one_month":
      return daysOverdue <= 30;
    default:
      return true;
  }
}

function buildActiveFilterChips(filters: AppliedTasksFilters): TasksActiveFilterChipModel[] {
  const chips: TasksActiveFilterChipModel[] = [];

  if (filters.queue !== "all_queues") {
    chips.push({
      id: "queue",
      label: `Queue: ${getQueueFilterLabel(filters.queue)}`,
    });
  }

  if (filters.status !== "any_status") {
    chips.push({
      id: "status",
      label: `Status: ${getStatusFilterLabel(filters.status)}`,
    });
  }

  if (filters.overdueWindow !== "show_all") {
    chips.push({
      id: "overdueWindow",
      label: `Overdue: ${getOverdueWindowLabel(filters.overdueWindow)}`,
    });
  }

  if (filters.sortOrder !== DEFAULT_FILTERS.sortOrder) {
    chips.push({
      id: "sortOrder",
      label: `Order: ${getSortOrderLabel(filters.sortOrder)}`,
    });
  }

  return chips;
}

function getLegacyQueueValue(queue: TasksQueueFilterValue): TasksQueueId {
  return queue === "outbox" ? "team_queue" : "my_queue";
}

function getLegacyStatusValue(status: TasksStatusFilterValue): "new" | "wip" | "review" {
  if (status === "doing") {
    return "wip";
  }

  if (status === "review") {
    return "review";
  }

  return "new";
}

export interface TasksViewAdapterProps {
  onNavigateToTaskDetail?: (taskId: string) => void;
}

export interface TasksViewAdapterHookResult {
  output: TasksScreenViewAdapterOutput;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  searchInput: TasksSearchInputData;
  visibility: {
    showCreateTaskFab: boolean;
    showProfileShortcut: boolean;
    showProjectPickerShortcut: boolean;
    showDeveloperSettingsShortcut: boolean;
    showResetFiltersShortcut: boolean;
  };
  actions: {
    resetFilters: () => void;
    openFiltersSheet: () => void;
    closeFiltersSheet: () => void;
    stageQueueFilter: (value: TasksQueueFilterValue) => void;
    stageStatusFilter: (value: TasksStatusFilterValue) => void;
    stageOverdueWindowFilter: (value: TasksOverdueWindowValue) => void;
    stageSortOrderFilter: (value: TasksSortOrderValue) => void;
    applyStagedFilters: () => void;
    resetStagedFilters: () => void;
    removeAppliedFilterChip: (
      chipId: TasksActiveFilterChipModel["id"],
    ) => void;
    cycleQueue: () => void;
    cycleStatus: () => void;
    selectAllMode: () => void;
    selectOverdueOnly: () => void;
    toggleTaskExpansion: (taskId: string) => void;
    archiveTask: (taskId: string) => Promise<void>;
  };
}

export function useTasksViewAdapter(props?: TasksViewAdapterProps): TasksViewAdapterHookResult {
  const t = useTranslation();
  const { user } = useAuthStore();
  const taskStore = useTaskStore();
  const projectStore = useProjectStoreWithInit();
  const projectFilterStore = useProjectFilterStore();
  const currentUserId = user?.id ?? "";
  const launchPresetFilters = useMemo(
    () =>
      getFiltersFromLaunchPreset(
        projectFilterStore.tasksLaunchPreset?.bucket,
        projectFilterStore.tasksLaunchPreset?.queue,
      ),
    [projectFilterStore.tasksLaunchPreset?.bucket, projectFilterStore.tasksLaunchPreset?.queue],
  );
  const projectsById = useMemo(() => {
    const byId: Record<string, { id: string; companyId?: string | null }> = {};
    for (const project of projectStore.projects ?? []) {
      byId[project.id] = { id: project.id, companyId: project.companyId };
    }
    return byId;
  }, [projectStore.projects]);
  const viewerProjectIds = useMemo(() => {
    const raw = user ? projectStore.projectIdsByUser?.[user.id] ?? [] : [];
    return filterViewerProjectIdsForCompany({
      viewerCompanyId: user?.companyId,
      projectIds: raw,
      projectsById,
    });
  }, [projectStore.projectIdsByUser, projectsById, user]);
  const projectScopeReady = useMemo(
    () =>
      isProjectScopeReady({
        projectCount: projectStore.projects?.length ?? 0,
        hasFetchedProjectsOnce: Boolean(
          projectStore.projectQueryMeta?.["projects:all"]?.hasFetchedOnce,
        ),
      }),
    [projectStore.projectQueryMeta, projectStore.projects],
  );
  const awaitingProjectScope = useMemo(() => {
    if (!user) {
      return false;
    }
    const band = resolveTaskSelectRoleBand(user);
    return (band === "admin" || band === "manager") && !projectScopeReady;
  }, [projectScopeReady, user]);
  const tasks = useMemo(
    () =>
      filterTasksForViewer({
        viewer: user,
        tasks: taskStore.tasks ?? [],
        projectsById,
        viewerProjectIds,
      }),
    [projectsById, taskStore.tasks, user, viewerProjectIds],
  );
  const archivedTasks = useMemo(
    () =>
      filterTasksForViewer({
        viewer: user,
        tasks: taskStore.archivedTasks ?? [],
        projectsById,
        viewerProjectIds,
      }),
    [projectsById, taskStore.archivedTasks, user, viewerProjectIds],
  );
  const fetchArchivedTasks = taskStore.fetchArchivedTasks;
  const archiveTaskInStore = taskStore.archiveTask;
  const isLoadingTasks = Boolean(taskStore.isLoading);
  const taskFetchError = taskStore.error;
  const selectedProjectId = projectFilterStore.selectedProjectId ?? null;
  const setSelectedProject = projectFilterStore.setSelectedProject;
  // Same sole-project auto-select as Activity — keeps Tasks list from silently mixing jobs.
  useEffect(() => {
    if (!currentUserId || selectedProjectId || viewerProjectIds.length !== 1) {
      return;
    }
    const onlyProjectId = viewerProjectIds[0];
    if (!onlyProjectId) {
      return;
    }
    void setSelectedProject(onlyProjectId, currentUserId);
  }, [currentUserId, selectedProjectId, setSelectedProject, viewerProjectIds]);

  const workspaceProjectId = useMemo(
    () => resolveWorkspaceProjectId(selectedProjectId, viewerProjectIds),
    [selectedProjectId, viewerProjectIds],
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [isFiltersSheetOpen, setIsFiltersSheetOpen] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState<AppliedTasksFilters>(launchPresetFilters);
  const [stagedFilters, setStagedFilters] = useState<AppliedTasksFilters>(launchPresetFilters);
  const [expandedTaskIds, setExpandedTaskIds] = useState<string[]>([]);
  const [signedUrlEpoch, bumpSignedUrlEpoch] = useState(0);
  const stagedFiltersRef = useRef<AppliedTasksFilters>(launchPresetFilters);
  const archivedFetchRequestedRef = useRef(false);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();

  const tasksLaunchPreset = projectFilterStore.tasksLaunchPreset;
  const clearTasksLaunchPreset = projectFilterStore.clearTasksLaunchPreset;

  useEffect(() => subscribeSignedUrlCache(() => bumpSignedUrlEpoch((n) => n + 1)), []);
  void signedUrlEpoch;

  // Prefetch signed thumbs so Tasks cards don't paint empty grey while minting.
  useEffect(() => {
    const refs = tasks.flatMap((task) => {
      const activityPhotos =
        task.activities?.flatMap((activity) => {
          const photos = (activity.data as { photos?: string[] } | undefined)?.photos;
          return Array.isArray(photos) ? photos : [];
        }) ?? [];
      const updatePhotos =
        task.updates?.flatMap((update) => update.photos ?? []) ?? [];
      return stringRefsFromUnknown([...(task.attachments ?? []), ...updatePhotos, ...activityPhotos]);
    });
    if (refs.length === 0) {
      return;
    }
    void prefetchSignedUrls(refs);
  }, [tasks]);

  useEffect(() => {
    if (!tasksLaunchPreset) {
      return;
    }

    const nextFilters = getFiltersFromLaunchPreset(tasksLaunchPreset.bucket, tasksLaunchPreset.queue);
    stagedFiltersRef.current = nextFilters;
    setAppliedFilters(nextFilters);
    setStagedFilters(nextFilters);
    clearTasksLaunchPreset?.();
  }, [clearTasksLaunchPreset, tasksLaunchPreset]);

  useEffect(() => {
    const needsArchivedTasks =
      appliedFilters.queue === "archived" || stagedFilters.queue === "archived";

    if (!needsArchivedTasks) {
      archivedFetchRequestedRef.current = false;
      return;
    }

    if (archivedTasks.length > 0) {
      archivedFetchRequestedRef.current = false;
      return;
    }

    if (typeof fetchArchivedTasks !== "function" || archivedFetchRequestedRef.current) {
      return;
    }

    archivedFetchRequestedRef.current = true;
    void fetchArchivedTasks();
  }, [appliedFilters.queue, archivedTasks.length, fetchArchivedTasks, stagedFilters.queue]);

  const syncAppliedAndStagedFilters = (nextFilters: AppliedTasksFilters) => {
    stagedFiltersRef.current = nextFilters;
    setAppliedFilters(nextFilters);
    setStagedFilters(nextFilters);
  };

  const updateAppliedFilters = (
    updater: (current: AppliedTasksFilters) => AppliedTasksFilters,
  ) => {
    setAppliedFilters((current) => {
      const next = updater(current);
      stagedFiltersRef.current = next;
      setStagedFilters(next);
      return next;
    });
  };

  const updateStagedFilters = (updater: StagedFiltersUpdater) => {
    const next =
      typeof updater === "function"
        ? (updater as (current: AppliedTasksFilters) => AppliedTasksFilters)(stagedFiltersRef.current)
        : updater;
    stagedFiltersRef.current = next;
    setStagedFilters(next);
  };

  const {
    activeFilterChips,
    filterButton,
    filterControls,
    filterSheet,
    resultSummaryLabel,
    searchResults,
    taskRowItems,
    scalarMetrics,
    continuity,
    listFetchFailed,
    structuralState,
  } = useMemo(() => {
    const activeTasks = tasks.filter((task) => !task.archivedAt);
    const allKnownTasks = [...activeTasks, ...archivedTasks];
    const hasTasks = allKnownTasks.length > 0;
    // Hold loading for admin/manager until projects hydrate — never claim empty
    // and never fail-open the visibility filter.
    const isInitialLoading = awaitingProjectScope || (isLoadingTasks && !hasTasks);
    const isBackgroundRefreshing = !awaitingProjectScope && isLoadingTasks && hasTasks;
    const structuralState: TasksSearchInputData["structuralState"] = isInitialLoading
      ? "loading"
      : hasTasks
        ? "stale"
        : "empty";

    const viewerBand = user ? resolveTaskSelectRoleBand(user) : "worker";
    const includeVisibleProjectPeers = viewerBand === "admin" || viewerBand === "manager";
    const resolveQueue = (task: Task) =>
      resolveQueueForTask(task, currentUserId, { includeVisibleProjectPeers });

    const candidateTasks = allKnownTasks.filter((task) => {
      if (workspaceProjectId && task.projectId !== workspaceProjectId) {
        return false;
      }

      return Boolean(resolveQueue(task));
    });

    const visibleQueueTasks = candidateTasks.filter((task) => {
      switch (appliedFilters.queue) {
        case "inbox":
          return !task.archivedAt && resolveQueue(task) === "my_queue";
        case "outbox":
          return !task.archivedAt && resolveQueue(task) === "team_queue";
        case "archived":
          return Boolean(task.archivedAt);
        case "all_queues":
        default:
          return !task.archivedAt;
      }
    });

    const statusScopedTasks = visibleQueueTasks.filter((task) => {
      switch (appliedFilters.status) {
        case "new":
          return matchesNewStatusFilter(task.status);
        case "doing":
          return matchesWipStatusFilter(task.status);
        case "review":
          return matchesReviewingStatusFilter(task.status);
        case "overdue":
          return isTaskOverdue(task);
        case "any_status":
        default:
          return true;
      }
    });

    const overdueWindowScopedTasks = statusScopedTasks.filter((task) =>
      isWithinOverdueWindow(task, appliedFilters.overdueWindow),
    );

    const myQueueTasks = candidateTasks.filter(
      (task) => resolveQueue(task) === "my_queue",
    );
    const teamQueueTasks = candidateTasks.filter(
      (task) => resolveQueue(task) === "team_queue",
    );

    const searchScopedTasks = overdueWindowScopedTasks.filter((task) => {
      const projectName = projectStore.getProjectById(task.projectId)?.name ?? "Project";
      return matchesSearchQuery(task, projectName, normalizedSearchQuery);
    });

    const { field: sortField, direction: sortDirection } = resolveSortFieldAndDirection(
      appliedFilters.sortOrder,
    );
    const sortedVisibleTasks = [...searchScopedTasks].sort((left, right) =>
      compareTasksBySortField(left, right, sortField, sortDirection),
    );
    const visibleTasksById = new Map(sortedVisibleTasks.map((task) => [task.id, task]));
    const getIndentationLevel = (task: Task): number => {
      let level = 0;
      let currentParentId = task.parentTaskId;

      while (currentParentId) {
        const parentTask = visibleTasksById.get(currentParentId);
        if (!parentTask) {
          break;
        }

        level += 1;
        currentParentId = parentTask.parentTaskId;
      }

      return level;
    };

    const taskRowItems = sortedVisibleTasks.map<TasksScreenRowItem>((task) => {
      const level = getIndentationLevel(task);
      const isTopLevelTask = !task.parentTaskId;
      const isArchivedTask = Boolean(task.archivedAt);
      const isArchivable = isArchivableLifecycleStatus(task.status);
      const assignedIds = mergeAssignedToIds({
        assignedTo: task.assignedTo || [],
        primaryAssigneeId: task.primaryAssigneeId,
        delegatedUserIds: task.delegatedUserIds || [],
      });
      const isAssignedToMe = assignedIds.some((id) => String(id) === String(currentUserId));
      const isTaskCreator = String(task.assignedBy) === String(currentUserId);
      const canArchiveOpenReport = canFilerArchiveOpenReport({
        status: task.status,
        assignedBy: task.assignedBy,
        viewerUserId: currentUserId,
        activities: task.activities,
      });
      const canShowArchiveAction =
        isTopLevelTask &&
        !isArchivedTask &&
        (canArchiveOpenReport || (isArchivable && (isAssignedToMe || isTaskCreator)));
      const canShowTaskUpdateAction =
        isTopLevelTask &&
        !isArchivedTask &&
        task.status !== "cancelled" &&
        !canArchiveOpenReport &&
        !isArchivable &&
        task.status !== "submitted_for_review";
      const queue = resolveQueue(task) ?? "my_queue";
      const bucket = resolveBucketForTask(task) ?? "new";
      const project = projectStore.getProjectById(task.projectId);
      const projectName = project?.name ?? "Project";
      const latestUpdateLabel = buildSortAwareDateLabel(task, sortField);
      const photoUris = collectTaskPhotoUris(task);
      const searchProvenanceLine = `${getQueueTitle(queue)} · ${getBucketTitle(bucket)} · ${projectName}`;
      const detailLine = buildContextLine(task);
      // All-projects view must show which job the card belongs to (description alone hides leakage).
      const contextLine =
        normalizedSearchQuery.length > 0
          ? searchProvenanceLine
          : workspaceProjectId
            ? detailLine ?? projectName
            : detailLine
              ? `${projectName} · ${detailLine}`
              : projectName;

      return {
        id: `tasks-row:${queue}:${bucket}:${task.id}`,
        taskId: task.id,
        title: task.title,
        onPress:
          !task.archivedAt && props?.onNavigateToTaskDetail
            ? () => props.onNavigateToTaskDetail?.(task.id)
            : undefined,
        cardPresentation: "thumbnail",
        statusToken: mapTaskStatusToToken(task.status),
        statusLabel: formatTaskStatusLabel(task.status),
        responsibilityToken: getResponsibilityToken(task, currentUserId),
        priorityLabel: formatPriority(task.priority),
        dueDateLabel: task.dueDate ? task.dueDate.slice(0, 10) : undefined,
        assigneeSummary: buildAssigneeSummary(task),
        projectName,
        isOverdue: isTaskOverdue(task),
        primaryPhotoUri: photoUris[0],
        attachmentUris: photoUris.slice(1),
        indentationLevel: level > 0 ? level : undefined,
        queue,
        queueLabel: getQueueTitle(queue),
        bucket,
        bucketLabel: getBucketTitle(bucket),
        contextLabel: normalizedSearchQuery.length > 0 ? searchProvenanceLine : projectName,
        contextLine,
        latestUpdateAt: getLatestMeaningfulTimestamp(task),
        latestUpdateLabel,
        isExpanded: expandedTaskIds.includes(task.id),
        canShowTaskUpdateAction,
        canShowArchiveAction,
        density: "compact",
        structuralState,
      };
    });

    const bucketCounts = {
      new: candidateTasks.filter((task) => matchesNewStatusFilter(task.status)).length,
      wip: candidateTasks.filter((task) => matchesWipStatusFilter(task.status)).length,
      review: candidateTasks.filter((task) => matchesReviewingStatusFilter(task.status)).length,
    };

    const activeFilterChips = buildActiveFilterChips(appliedFilters);
    const activeBottomSheetFilterCount = activeFilterChips.length;
    const overdueVisibleTaskCount = taskRowItems.filter((row) => row.isOverdue).length;

    return {
      activeFilterChips,
      filterButton: {
        label: "Filters" as const,
        isActive: activeBottomSheetFilterCount > 0,
        activeCount: activeBottomSheetFilterCount,
      },
      filterSheet: {
        isOpen: isFiltersSheetOpen,
        stagedQueue: stagedFilters.queue,
        stagedStatus: stagedFilters.status,
        stagedOverdueWindow: stagedFilters.overdueWindow,
        stagedSortOrder: stagedFilters.sortOrder,
      },
      filterControls: {
        mode: {
          id: "mode" as const,
          label: "Mode",
          selectedValue:
            appliedFilters.status === "overdue" || appliedFilters.overdueWindow !== "show_all"
              ? "overdue"
              : "all",
          options: [
            {
              id: "mode:all",
              value: "all" as const,
              label: "All",
              count: candidateTasks.filter((task) => !task.archivedAt).length,
              isSelected:
                appliedFilters.status !== "overdue" && appliedFilters.overdueWindow === "show_all",
            },
            {
              id: "mode:overdue",
              value: "overdue" as const,
              label: "Overdue",
              count: candidateTasks.filter((task) => isTaskOverdue(task)).length,
              isSelected:
                appliedFilters.status === "overdue" || appliedFilters.overdueWindow !== "show_all",
            },
          ],
        },
        queue: {
          id: "queue" as const,
          label: "Queue",
          selectedValue: getLegacyQueueValue(appliedFilters.queue),
          options: [
            {
              id: "queue:my_queue",
              value: "my_queue" as const,
              label: "Inbox",
              count: myQueueTasks.length,
              isSelected: appliedFilters.queue === "inbox",
            },
            {
              id: "queue:team_queue",
              value: "team_queue" as const,
              label: "Outbox",
              count: teamQueueTasks.length,
              isSelected: appliedFilters.queue === "outbox",
            },
          ],
        },
        status: {
          id: "status" as const,
          label: "Status",
          selectedValue: getLegacyStatusValue(appliedFilters.status),
          options: [
            {
              id: "status:new",
              value: "new" as const,
              label: "New",
              count: bucketCounts.new,
              isSelected: appliedFilters.status === "new",
            },
            {
              id: "status:wip",
              value: "wip" as const,
              label: "Active",
              count: bucketCounts.wip,
              isSelected: appliedFilters.status === "doing",
            },
            {
              id: "status:review",
              value: "review" as const,
              label: "Review",
              count: bucketCounts.review,
              isSelected: appliedFilters.status === "review",
            },
          ],
        },
      } as any,
      resultSummaryLabel: `${taskRowItems.length} task${taskRowItems.length === 1 ? "" : "s"}`,
      searchResults: normalizedSearchQuery.length > 0 ? taskRowItems : [],
      taskRowItems,
      scalarMetrics: {
        totalVisibleTaskCount: taskRowItems.length,
        overdueVisibleTaskCount,
        selectedProjectTaskCount: candidateTasks.length,
        hasActiveFilters: Boolean(
          workspaceProjectId ||
            normalizedSearchQuery.length > 0 ||
            activeBottomSheetFilterCount > 0,
        ),
      },
      continuity: {
        isInitialLoading,
        isBackgroundRefreshing,
        hasCachedFrame: candidateTasks.length > 0,
        shouldRenderSkeletonShell: isInitialLoading,
        shouldRenderEmptyState: !isInitialLoading && taskRowItems.length === 0,
        freshnessLabel: isBackgroundRefreshing ? "Refreshing" : isInitialLoading ? "Loading" : "Ready",
      },
      listFetchFailed: Boolean(taskFetchError) && !isInitialLoading && tasks.length === 0,
      structuralState,
    };
  }, [
    currentUserId,
    expandedTaskIds,
    appliedFilters,
    archivedTasks,
    awaitingProjectScope,
    isFiltersSheetOpen,
    isLoadingTasks,
    normalizedSearchQuery,
    projectStore,
    props,
    selectedProjectId,
    workspaceProjectId,
    signedUrlEpoch,
    stagedFilters,
    t,
    taskFetchError,
    tasks,
    user,
  ]);

  useEffect(() => {
    const refs = taskRowItems.flatMap((row) =>
      [row.primaryPhotoUri, ...(row.attachmentUris ?? [])].filter(
        (value): value is string => typeof value === "string" && value.length > 0,
      ),
    );
    if (refs.length === 0) {
      return;
    }
    void prefetchSignedUrls(refs);
  }, [taskRowItems]);

  const readiness = useMemo(() => {
    return {
      hasInitialFrame: true,
      hasUsableData: taskRowItems.length > 0,
      isBackgroundRefreshing: continuity.isBackgroundRefreshing,
      isNavigationTransitionActive: false,
    };
  }, [continuity.isBackgroundRefreshing, taskRowItems.length]);

  const output: TasksScreenViewAdapterOutput = {
    screenId: "TasksScreen",
    readiness,
    continuity,
    filterSummary: {
      selectedProjectId: workspaceProjectId,
      sectionFilterLabel: "Search-first list",
      statusFilterLabel: workspaceProjectId ? "Project scoped" : "All projects",
      sortLabel: getSortSummaryLabel(appliedFilters.sortOrder),
    },
    filterButton,
    filterSheet,
    activeFilterChips,
    resultSummaryLabel,
    filterControls,
    isSearchMode: normalizedSearchQuery.length > 0,
    queuePanels: [],
    searchResults,
    expandedTaskIds,
    taskRowItems,
    scalarMetrics,
    listFetchFailed,
  };

  const searchInput: TasksSearchInputData = {
    id: "tasks-search",
    label: "Search",
    value: searchQuery,
    placeholder: "Search tasks",
    density: "expanded",
    structuralState,
  };

  const resetFilters = () => {
    setSearchQuery("");
    setIsFiltersSheetOpen(false);
    syncAppliedAndStagedFilters(DEFAULT_FILTERS);
    setExpandedTaskIds([]);
    projectFilterStore.resetFilters();
  };

  const openFiltersSheet = () => {
    updateStagedFilters(appliedFilters);
    setIsFiltersSheetOpen(true);
  };

  const closeFiltersSheet = () => {
    setIsFiltersSheetOpen(false);
  };

  const stageQueueFilter = (value: TasksQueueFilterValue) => {
    updateStagedFilters((current) => ({ ...current, queue: value }));
  };

  const stageStatusFilter = (value: TasksStatusFilterValue) => {
    updateStagedFilters((current) => ({ ...current, status: value }));
  };

  const stageOverdueWindowFilter = (value: TasksOverdueWindowValue) => {
    updateStagedFilters((current) => ({ ...current, overdueWindow: value }));
  };

  const stageSortOrderFilter = (value: TasksSortOrderValue) => {
    updateStagedFilters((current) => ({ ...current, sortOrder: value }));
  };

  const applyStagedFilters = () => {
    setAppliedFilters(stagedFiltersRef.current);
    setIsFiltersSheetOpen(false);
  };

  const resetStagedFilters = () => {
    updateStagedFilters(DEFAULT_FILTERS);
  };

  const removeAppliedFilterChip = (chipId: TasksActiveFilterChipModel["id"]) => {
    updateAppliedFilters((current) => {
      if (chipId === "queue") {
        return { ...current, queue: "all_queues" };
      }
      if (chipId === "status") {
        return { ...current, status: "any_status" };
      }
      if (chipId === "overdueWindow") {
        return { ...current, overdueWindow: "show_all" };
      }
      return { ...current, sortOrder: DEFAULT_FILTERS.sortOrder };
    });
  };

  const cycleQueue = () => {
    updateAppliedFilters((current) => ({
      ...current,
      queue: getNextCycleValue(
        LEGACY_QUEUE_CYCLE,
        current.queue === "outbox" ? "outbox" : "inbox",
      ),
    }));
  };

  const cycleStatus = () => {
    updateAppliedFilters((current) => ({
      ...current,
      status: getNextCycleValue(
        LEGACY_STATUS_CYCLE,
        current.status === "doing" || current.status === "review" ? current.status : "new",
      ),
    }));
  };

  const selectAllMode = () => {
    updateAppliedFilters(() => ({
      ...DEFAULT_FILTERS,
    }));
  };

  const selectOverdueOnly = () => {
    updateAppliedFilters((current) => ({
      ...current,
      status: "overdue",
    }));
  };

  const toggleTaskExpansion = (taskId: string) => {
    setExpandedTaskIds((current) =>
      current.includes(taskId)
        ? current.filter((id) => id !== taskId)
        : [...current, taskId],
    );
  };

  const archiveTask = async (taskId: string) => {
    if (!currentUserId) {
      return;
    }

    await archiveTaskInStore(taskId, currentUserId);
    await fetchArchivedTasks();
  };

  return {
    output,
    searchQuery,
    setSearchQuery,
    searchInput,
    visibility: {
      showCreateTaskFab: Boolean(user),
      showProfileShortcut: Boolean(user),
      showProjectPickerShortcut: Boolean(user),
      showDeveloperSettingsShortcut: isPlatformSuperuser(user),
      showResetFiltersShortcut: Boolean(user),
    },
    actions: {
      resetFilters,
      openFiltersSheet,
      closeFiltersSheet,
      stageQueueFilter,
      stageStatusFilter,
      stageOverdueWindowFilter,
      stageSortOrderFilter,
      applyStagedFilters,
      resetStagedFilters,
      removeAppliedFilterChip,
      cycleQueue,
      cycleStatus,
      selectAllMode,
      selectOverdueOnly,
      toggleTaskExpansion,
      archiveTask,
    },
  };
}
