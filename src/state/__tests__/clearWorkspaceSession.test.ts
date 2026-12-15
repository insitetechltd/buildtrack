import { clearWorkspaceSessionState } from "@/state/clearWorkspaceSession";

const mockClearEvidenceFileCache = jest.fn(async () => undefined);

jest.mock("@/api/evidenceFileCache", () => ({
  clearEvidenceFileCache: () => mockClearEvidenceFileCache(),
}));

const mockProjectFilterSetState = jest.fn();
const mockProjectSetState = jest.fn();
const mockTaskSetState = jest.fn();
const mockClearTaskStorage = jest.fn(async () => undefined);

jest.mock("@/state/projectFilterStore", () => ({
  useProjectFilterStore: {
    setState: (...args: unknown[]) => mockProjectFilterSetState(...args),
  },
}));

jest.mock("@/state/projectStore.supabase", () => ({
  useProjectStore: {
    setState: (...args: unknown[]) => mockProjectSetState(...args),
  },
}));

jest.mock("@/state/taskStore.supabase", () => ({
  useTaskStore: {
    setState: (...args: unknown[]) => mockTaskSetState(...args),
    persist: {
      clearStorage: () => mockClearTaskStorage(),
    },
  },
}));

describe("clearWorkspaceSessionState", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("clears selected project, memberships, and in-memory tasks", () => {
    clearWorkspaceSessionState("test");

    expect(mockProjectFilterSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        selectedProjectId: null,
        workspaceReady: false,
        workspaceReadyUserId: null,
      }),
    );
    expect(mockProjectSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        projects: [],
        userAssignments: [],
        projectIdsByUser: {},
      }),
    );
    expect(mockTaskSetState).toHaveBeenCalledWith(
      expect.objectContaining({
        tasks: [],
        archivedTasks: [],
        tasksById: {},
        companySnapshotLoaded: false,
        taskChangeCursor: null,
        activityChangeCursor: null,
        taskCursorAppliedIds: [],
        activityCursorAppliedIds: [],
        savedForUserId: null,
      }),
    );
    expect(mockClearEvidenceFileCache).toHaveBeenCalled();
    expect(mockClearTaskStorage).toHaveBeenCalled();
  });
});
