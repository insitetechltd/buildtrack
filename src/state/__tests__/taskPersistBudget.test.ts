import type { Task, TaskActivity, TaskCategory, TaskStatus } from "@/types/buildtrack";
import {
  buildPersistedTaskSlice,
  savedTasksBelongToUser,
  TASK_PERSIST_BUDGET_BYTES,
} from "../taskPersistBudget";
import { useTaskStore } from "../taskStore.supabase";

function activity(index: number): TaskActivity {
  return {
    id: `activity-${index}`,
    taskId: "task",
    userId: "worker-1",
    activityType: "progress_update",
    timestamp: `2026-06-16T09:${String(index).padStart(2, "0")}:00.000Z`,
    description: `Note ${index} about the slab pour on level 3`,
    completionPercentage: index,
    status: "in_progress",
    createdAt: `2026-06-16T09:${String(index).padStart(2, "0")}:00.000Z`,
    data: { photos: [`company/tasks/task/photo-${index}.jpg`] },
  };
}

function task(id: string, extras: Partial<Task> = {}): Task {
  return {
    id,
    projectId: "project-1",
    title: `Install ${id}`,
    description: "Install the duct on level 3 and leave the access panel clear.",
    priority: "high",
    category: "general" as TaskCategory,
    dueDate: "2026-06-30T00:00:00.000Z",
    attachments: [`company/tasks/${id}/drawing.pdf`],
    assignedTo: ["worker-1"],
    assignedBy: "manager-1",
    createdAt: "2026-06-16T09:00:00.000Z",
    updatedAt: "2026-06-16T09:00:00.000Z",
    updates: [],
    status: "in_progress" as TaskStatus,
    completionPercentage: 10,
    activities: [activity(1), activity(2)],
    ...extras,
  };
}

describe("persisted task list", () => {
  it("keeps 150 ordinary tasks, notes included, well under the memory rail", () => {
    const tasks = Array.from({ length: 150 }, (_, index) => task(`task-${index}`));
    const slice = buildPersistedTaskSlice({
      tasks,
      companySnapshotLoaded: true,
      taskChangeCursor: "2026-06-16T09:00:00.000Z",
      activityChangeCursor: "2026-06-16T09:00:00.000Z",
      taskCursorAppliedIds: ["task-0"],
      activityCursorAppliedIds: [],
    });

    const bytes = JSON.stringify(slice).length;

    expect(slice.companySnapshotLoaded).toBe(true);
    expect(slice.tasks).toHaveLength(150);
    expect(slice.tasks[0].activities).toHaveLength(2);
    expect(slice.tasks[0].updates).toEqual([]);
    expect(slice.tasks[0].description).toContain("access panel");
    expect(slice.taskQueryMeta).toEqual({});
    expect(bytes).toBeLessThan(500_000);
    expect(bytes).toBeGreaterThan(10_000);
    expect(bytes).toBeLessThan(TASK_PERSIST_BUDGET_BYTES);
  });

  it("drops note history before it drops task rows when the copy is tight", () => {
    const tasks = [task("keep-me", { description: "x".repeat(5_000), activities: [activity(1)] })];
    const slice = buildPersistedTaskSlice(
      {
        tasks,
        companySnapshotLoaded: true,
        taskChangeCursor: "2026-06-16T09:00:00.000Z",
        activityChangeCursor: null,
        taskCursorAppliedIds: [],
        activityCursorAppliedIds: [],
      },
      2_000,
    );

    expect(slice.companySnapshotLoaded).toBe(true);
    expect(slice.tasks.map((item) => item.id)).toEqual(["keep-me"]);
    expect(slice.tasks[0].activities).toEqual([]);
    expect(slice.tasks[0].description.length).toBeLessThanOrEqual(500);
  });

  it("saves nothing when the rows alone cannot fit, so the next open does a full fetch", () => {
    const tasks = Array.from({ length: 30 }, (_, index) =>
      task(`task-${index}`, { title: "y".repeat(400) }),
    );
    const slice = buildPersistedTaskSlice(
      {
        tasks,
        companySnapshotLoaded: true,
        taskChangeCursor: "2026-06-16T09:00:00.000Z",
        activityChangeCursor: null,
        taskCursorAppliedIds: ["task-0"],
        activityCursorAppliedIds: [],
      },
      500,
    );

    expect(slice.tasks).toEqual([]);
    expect(slice.companySnapshotLoaded).toBe(false);
    expect(slice.taskChangeCursor).toBeNull();
  });

  it("rejects a saved list that belongs to someone else", () => {
    expect(savedTasksBelongToUser("user-a", "user-b")).toBe(false);
    expect(savedTasksBelongToUser("user-a", "user-a")).toBe(true);
    expect(savedTasksBelongToUser(null, "user-b")).toBe(false);
    expect(savedTasksBelongToUser(null, null)).toBe(true);
  });

  it("does not write the open list until a company snapshot exists", () => {
    const slice = buildPersistedTaskSlice({
      tasks: [task("task-1")],
      companySnapshotLoaded: false,
      taskChangeCursor: null,
      activityChangeCursor: null,
      taskCursorAppliedIds: [],
      activityCursorAppliedIds: [],
    });

    expect(slice.tasks).toEqual([]);
    expect(slice.companySnapshotLoaded).toBe(false);
  });

  it("stores the bounded list through the task store persist hook", () => {
    useTaskStore.setState({
      tasks: [task("task-live")],
      companySnapshotLoaded: true,
      taskChangeCursor: "2026-06-16T09:00:00.000Z",
      activityChangeCursor: "2026-06-16T09:00:00.000Z",
      taskCursorAppliedIds: ["task-live"],
      activityCursorAppliedIds: [],
    });

    const partial = useTaskStore.persist.getOptions().partialize?.(useTaskStore.getState()) as {
      tasks: Task[];
      companySnapshotLoaded: boolean;
      taskQueryMeta: Record<string, unknown>;
    };

    expect(partial.companySnapshotLoaded).toBe(true);
    expect(partial.tasks).toHaveLength(1);
    expect(partial.tasks[0].title).toBe("Install task-live");
    expect(partial.tasks[0].updates).toEqual([]);
    expect(partial.taskQueryMeta).toEqual({});
  });
});
