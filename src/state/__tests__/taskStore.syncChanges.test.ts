import { renderHook, act } from "@testing-library/react-native";

import { forgetEvidenceFile } from "@/api/evidenceFileCache";
import { clearRequestCoordinator, supabase } from "@/api/supabase";
import { getSessionScopedSupabase } from "@/api/supabaseSessionGate";
import { useTaskStore } from "../taskStore.supabase";
import { installNewSchemaTableFallback } from "./mockSupabaseNewSchemaTables";

jest.mock("@/api/supabase");
jest.mock("@/api/supabaseSessionGate", () => ({
  getSessionScopedSupabase: jest.fn(),
  waitForSessionScopedSupabase: jest.fn(),
}));
jest.mock("@/api/evidenceFileCache", () => ({
  forgetEvidenceFile: jest.fn(async () => undefined),
  clearEvidenceFileCache: jest.fn(async () => undefined),
  ensureEvidenceFile: jest.fn(async () => null),
}));

const mockFrom = supabase.from as unknown as jest.Mock;
installNewSchemaTableFallback(mockFrom);
const mockSession = getSessionScopedSupabase as jest.MockedFunction<typeof getSessionScopedSupabase>;

const kept = "task-kept";
const changed = "task-changed";
const cursor = "2026-06-16T09:00:00.000Z";
const nextStamp = "2026-06-16T10:00:00.000Z";

function taskRow(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    project_id: "project-1",
    parent_task_id: null,
    nesting_level: 0,
    root_task_id: id,
    title: id === changed ? "Changed title" : "Kept title",
    description: "work",
    priority: "high",
    category: "general",
    due_date: "2026-06-30T00:00:00.000Z",
    current_status: "new",
    completion_percentage: 0,
    assigned_to: ["worker-1"],
    assigned_by: "manager-1",
    attachments: [],
    starred_by_users: [],
    cancelled_at: null,
    deleted_at: null,
    archived_at: null,
    created_at: cursor,
    updated_at: cursor,
    ...overrides,
  };
}

type Query = { data: unknown; error: { code?: string; message?: string } | null };

function installClient(handlers: {
  list?: () => Query;
  deltaTasks?: () => Query;
  deltaActivities?: () => Query;
  single?: (id: string) => Query | Promise<Query>;
  activities?: () => Query;
}) {
  const calls = { single: 0, update: 0, fullList: 0 };
  mockFrom.mockImplementation((table: string) => {
    const state = { select: "*", id: "" };
    const builder: Record<string, unknown> = {};
    const chain = () => builder;
    builder.select = jest.fn((cols = "*") => {
      state.select = String(cols);
      return builder;
    });
    builder.eq = jest.fn((_col: string, id: string) => {
      state.id = String(id);
      return builder;
    });
    builder.is = jest.fn(chain);
    builder.gte = jest.fn(chain);
    builder.in = jest.fn(chain);
    builder.order = jest.fn(() => {
      if (table === "tasks" && state.select === "*") calls.fullList += 1;
      return builder;
    });
    builder.update = jest.fn(() => {
      calls.update += 1;
      return builder;
    });
    const resolve = () => {
      if (table === "tasks" && state.select.includes("updated_at") && state.select !== "*") {
        return handlers.deltaTasks?.() ?? { data: [], error: null };
      }
      if (table === "tasks") {
        return handlers.list?.() ?? { data: [], error: null };
      }
      if (table === "task_activities" && state.select.includes("created_at") && state.select !== "*") {
        return handlers.deltaActivities?.() ?? { data: [], error: null };
      }
      return handlers.activities?.() ?? { data: [], error: null };
    };
    builder.single = jest.fn(() => {
      calls.single += 1;
      return Promise.resolve(handlers.single?.(state.id) ?? { data: null, error: { code: "PGRST116" } });
    });
    builder.then = (
      onFulfilled: (value: Query) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(resolve()).then(onFulfilled, onRejected);
    return builder;
  });
  return calls;
}

async function loadCompany(rows = [taskRow(kept), taskRow(changed)]) {
  installClient({ list: () => ({ data: rows, error: null }) });
  const { result } = renderHook(() => useTaskStore());
  await act(async () => {
    await result.current.fetchTasks(true);
  });
  return result;
}

describe("task list delta", () => {
  beforeEach(() => {
    useTaskStore.setState({
      tasks: [],
      archivedTasks: [],
      taskReadStatuses: [],
      isLoading: false,
      error: null,
      taskFetchTimestamps: {},
      allTasksFetchTimestamp: null,
      companySnapshotLoaded: false,
      taskChangeCursor: null,
      activityChangeCursor: null,
      taskCursorAppliedIds: [],
      activityCursorAppliedIds: [],
    });
    clearRequestCoordinator();
    jest.clearAllMocks();
    mockSession.mockResolvedValue(supabase as never);
  });

  it("keeps the company list after a full fetch and still has it after one task leaves", async () => {
    const result = await loadCompany();

    expect(result.current.companySnapshotLoaded).toBe(true);
    expect(result.current.taskChangeCursor).toBe(cursor);
    expect(result.current.tasks.map((task) => task.id).sort()).toEqual([changed, kept]);

    act(() => {
      result.current.evictTaskFromCache(changed);
    });

    expect(result.current.companySnapshotLoaded).toBe(true);
    expect(result.current.tasks.map((task) => task.id)).toEqual([kept]);
  });

  it("leaves both tasks in place when nothing changed", async () => {
    const result = await loadCompany();
    const calls = installClient({
      deltaTasks: () => ({ data: [], error: null }),
      deltaActivities: () => ({ data: [], error: null }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(calls.single).toBe(0);
    expect(calls.update).toBe(0);
    expect(result.current.tasks.map((task) => task.title).sort()).toEqual(["Changed title", "Kept title"]);
  });

  it("updates one task and leaves the other task on the list", async () => {
    const result = await loadCompany();
    const calls = installClient({
      deltaTasks: () => ({
        data: [{ id: changed, updated_at: nextStamp, archived_at: null, deleted_at: null, cancelled_at: null }],
        error: null,
      }),
      deltaActivities: () => ({ data: [], error: null }),
      single: () => ({ data: taskRow(changed, { title: "New title", updated_at: nextStamp }), error: null }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(result.current.tasks).toHaveLength(2);
    expect(result.current.tasks.find((task) => task.id === kept)?.title).toBe("Kept title");
    expect(result.current.tasks.find((task) => task.id === changed)?.title).toBe("New title");
    expect(calls.single).toBe(1);

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(calls.single).toBe(1);
    expect(result.current.tasks).toHaveLength(2);
  });

  it("shows a comment that did not change the task row", async () => {
    const result = await loadCompany();
    installClient({
      deltaTasks: () => ({ data: [], error: null }),
      deltaActivities: () => ({ data: [{ task_id: changed, created_at: nextStamp }], error: null }),
      single: () => ({ data: taskRow(changed), error: null }),
      activities: () => ({
        data: [
          {
            id: "activity-1",
            task_id: changed,
            user_id: "worker-1",
            activity_type: "assigner_comment",
            timestamp: nextStamp,
            created_at: nextStamp,
            description: "Poured the slab",
            completion_percentage: 0,
            status: "new",
          },
        ],
        error: null,
      }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    const task = result.current.tasks.find((item) => item.id === changed);
    expect(task?.activities?.map((activity) => activity.description)).toEqual(["Poured the slab"]);
    expect(result.current.tasks.find((item) => item.id === kept)?.title).toBe("Kept title");
  });

  it("drops an archived task and keeps the rest of the list", async () => {
    const result = await loadCompany();
    const calls = installClient({
      deltaTasks: () => ({
        data: [{ id: changed, updated_at: nextStamp, archived_at: nextStamp, deleted_at: null, cancelled_at: null }],
        error: null,
      }),
      deltaActivities: () => ({ data: [], error: null }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(calls.single).toBe(0);
    expect(result.current.tasks.map((task) => task.id)).toEqual([kept]);
    expect(result.current.companySnapshotLoaded).toBe(true);
  });

  it("keeps the task and the cursor when the single-task load throws", async () => {
    const result = await loadCompany();
    installClient({
      deltaTasks: () => ({
        data: [{ id: changed, updated_at: nextStamp, archived_at: null, deleted_at: null, cancelled_at: null }],
        error: null,
      }),
      deltaActivities: () => ({ data: [], error: null }),
      single: () => Promise.reject(new Error("offline")),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(result.current.tasks.map((task) => task.id).sort()).toEqual([changed, kept]);
    expect(result.current.taskChangeCursor).toBe(cursor);
  });

  it("removes a task the server no longer has and keeps the other", async () => {
    const result = await loadCompany();
    installClient({
      deltaTasks: () => ({
        data: [{ id: changed, updated_at: nextStamp, archived_at: null, deleted_at: null, cancelled_at: null }],
        error: null,
      }),
      deltaActivities: () => ({ data: [], error: null }),
      single: () => ({ data: null, error: { code: "PGRST116", message: "0 rows" } }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(result.current.tasks.map((task) => task.id)).toEqual([kept]);
  });

  it("does not apply a 1,000-row page onto the open list", async () => {
    const result = await loadCompany();
    const page = Array.from({ length: 1000 }, (_, index) => ({
      id: `extra-${index}`,
      updated_at: nextStamp,
      archived_at: null,
      deleted_at: null,
      cancelled_at: null,
    }));
    const calls = installClient({
      list: () => ({ data: [taskRow(kept), taskRow(changed)], error: null }),
      deltaTasks: () => ({ data: page, error: null }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(calls.single).toBe(0);
    expect(calls.fullList).toBeGreaterThan(0);
    expect(result.current.tasks.map((task) => task.id).sort()).toEqual([changed, kept]);
  });

  it("forgets a file path the refreshed task no longer lists", async () => {
    const result = await loadCompany([
      taskRow(kept),
      taskRow(changed, { attachments: ["company/old.pdf", "company/keep.pdf"] }),
    ]);
    installClient({
      deltaTasks: () => ({
        data: [{ id: changed, updated_at: nextStamp, archived_at: null, deleted_at: null, cancelled_at: null }],
        error: null,
      }),
      deltaActivities: () => ({ data: [], error: null }),
      single: () => ({
        data: taskRow(changed, { updated_at: nextStamp, attachments: ["company/keep.pdf"] }),
        error: null,
      }),
    });

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(forgetEvidenceFile).toHaveBeenCalledWith("company/old.pdf");
    expect(forgetEvidenceFile).not.toHaveBeenCalledWith("company/keep.pdf");
    expect(result.current.tasks.find((task) => task.id === changed)?.attachments).toEqual(["company/keep.pdf"]);
  });

  it("does a full company fetch when no snapshot exists yet", async () => {
    const calls = installClient({
      list: () => ({ data: [taskRow(kept)], error: null }),
    });
    const { result } = renderHook(() => useTaskStore());

    await act(async () => {
      await result.current.syncTaskChanges();
    });

    expect(result.current.companySnapshotLoaded).toBe(true);
    expect(result.current.tasks.map((task) => task.id)).toEqual([kept]);
    expect(calls.fullList).toBeGreaterThan(0);
  });
});
