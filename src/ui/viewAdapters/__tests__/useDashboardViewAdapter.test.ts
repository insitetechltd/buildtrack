import { renderHook, waitFor } from "@testing-library/react-native";
import { useDashboardViewAdapter } from "../useDashboardViewAdapter";

const mockListLocalTaskDrafts = jest.fn().mockResolvedValue([]);
const mockPurgeExpiredLocalTaskDrafts = jest.fn().mockResolvedValue(0);
const mockDeleteLocalTaskDraft = jest.fn().mockResolvedValue(undefined);

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void | (() => void)) => {
    callback();
  },
}));

jest.mock("@/utils/localTaskDraftStore", () => ({
  listLocalTaskDrafts: (...args: unknown[]) => mockListLocalTaskDrafts(...args),
  purgeExpiredLocalTaskDrafts: (...args: unknown[]) =>
    mockPurgeExpiredLocalTaskDrafts(...args),
  deleteLocalTaskDraft: (...args: unknown[]) => mockDeleteLocalTaskDraft(...args),
  LOCAL_TASK_DRAFT_TTL_MS: 604800000,
}));

jest.mock("@/utils/reconcileUnrecoverableWipTasks", () => ({
  reconcileUnrecoverableWipTasks: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/state/authStore", () => ({
  useAuthStore: jest.fn(),
}));

jest.mock("@/state/projectStore.supabase", () => ({
  useProjectStoreWithInit: jest.fn(),
}));

jest.mock("@/state/taskStore.supabase", () => ({
  useTaskStore: jest.fn(),
}));

jest.mock("@/state/projectFilterStore", () => ({
  useProjectFilterStore: jest.fn(),
}));

jest.mock("@/state/userStore.supabase", () => ({
  useUserStore: jest.fn(),
}));

const mockGetBatchesForProject = jest.fn().mockReturnValue([]);
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

jest.mock("@/state/unattachedPhotoBatchStore", () => ({
  useUnattachedPhotoBatchStore: (selector?: (state: unknown) => unknown) => {
    const state = {
      batches: [],
      addBatch: jest.fn(),
      dismissBatch: jest.fn(),
      getBatchesForProject: (projectId: string) => {
        const mocked = mockGetBatchesForProject(projectId) ?? [];
        const now = Date.now();
        return mocked.filter(
          (b: any) =>
            b.projectId === projectId && now - b.savedAt <= FIVE_DAYS_MS,
        );
      },
    };
    return selector ? selector(state) : state;
  },
}));

jest.mock("@/api/fileUploadService", () => ({
  getFileUrl: jest.fn((value: string) => `https://cdn.example.com/${value}`),
  extractBuildtrackStoragePath: jest.fn((value: string) =>
    /^https?:|^file:|^content:|^data:|^asset:/i.test(value) ? null : value
  ),
  prefetchSignedUrls: jest.fn(() => Promise.resolve()),
  subscribeSignedUrlCache: jest.fn(() => () => {}),
}));

describe("useDashboardViewAdapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-07-04T09:00:00.000Z"));
    mockListLocalTaskDrafts.mockResolvedValue([]);
    mockPurgeExpiredLocalTaskDrafts.mockResolvedValue(0);
    mockDeleteLocalTaskDraft.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function setupBaseMocks(visibleProjects: Array<{
    id: string;
    name: string;
    location: string;
    status: "active" | "planning" | "completed" | "cancelled";
    startDate?: string;
  }>) {
    const { useAuthStore } = require("@/state/authStore");
    const { useProjectStoreWithInit } = require("@/state/projectStore.supabase");
    const { useProjectFilterStore } = require("@/state/projectFilterStore");
    const { useUserStore } = require("@/state/userStore.supabase");

    useUserStore.mockImplementation((selector: any) =>
      selector({
        getUserById: (id: string) => {
          const users: Record<string, { id: string; name: string }> = {
            "user-1": { id: "user-1", name: "Alex Chen" },
            "user-2": { id: "user-2", name: "Bob Worker" },
            "user-3": { id: "user-3", name: "Carol PM" },
          };
          return users[id];
        },
      }),
    );

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        role: "manager",
      },
    });

    useProjectStoreWithInit.mockReturnValue({
      isLoading: false,
      getProjectsByUser: jest.fn().mockReturnValue(visibleProjects),
      projectIdsByUser: {
        "user-1": visibleProjects.map((project) => project.id),
      },
      projects: visibleProjects.map((project) => ({
        ...project,
        companyId: "company-1",
      })),
    });

    useProjectFilterStore.mockImplementation((selector: any) =>
      selector({
        selectedProjectId: visibleProjects[0]?.id ?? null,
        setSelectedProject: jest.fn().mockResolvedValue(undefined),
      }),
    );
  }

  it("computes dashboard responsibility token counts and overdue distributions per project", () => {
    const { useAuthStore } = require("@/state/authStore");
    const { useProjectStoreWithInit } = require("@/state/projectStore.supabase");
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
        {
          id: "project-1",
          name: "North Tower",
          location: "Site A",
          status: "active",
        },
        {
          id: "project-2",
          name: "South Annex",
          location: "Site B",
          status: "planning",
        },
      ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-action-overdue",
          projectId: "project-1",
          title: "Accept work package",
          description: "",
          priority: "high",
          dueDate: "2000-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
        {
          id: "task-action-open",
          projectId: "project-1",
          title: "Rework install",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "rejected",
          completionPercentage: 40,
        },
        {
          id: "task-sent-overdue",
          projectId: "project-1",
          title: "Subcontractor in progress",
          description: "",
          priority: "medium",
          dueDate: "2000-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "accepted",
          completionPercentage: 50,
        },
        {
          id: "task-sent-open",
          projectId: "project-1",
          title: "Self-owned progress",
          description: "",
          priority: "medium",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "in_progress",
          completionPercentage: 25,
        },
        {
          id: "task-review-overdue",
          projectId: "project-1",
          title: "Pending review overdue",
          description: "",
          priority: "critical",
          dueDate: "2000-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "submitted_for_review",
          completionPercentage: 100,
        },
        {
          id: "task-review-open",
          projectId: "project-1",
          title: "Pending review current",
          description: "",
          priority: "critical",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "submitted_for_review",
          completionPercentage: 100,
        },
        {
          id: "task-archived",
          projectId: "project-1",
          title: "Archived complete",
          description: "",
          priority: "low",
          dueDate: "2000-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "approved",
          completionPercentage: 100,
        },
        {
          id: "task-second-project",
          projectId: "project-2",
          title: "Second project action",
          description: "",
          priority: "medium",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-3",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    const firstProject = result.current.output.projectSummaryItems[0];
    const secondProject = result.current.output.projectSummaryItems[1];

    expect(firstProject.projectId).toBe("project-1");
    expect(firstProject.openTaskCount).toBe(6);
    expect(firstProject.overdueTaskCount).toBe(3);

    expect(secondProject.projectId).toBe("project-2");
    expect(secondProject.openTaskCount).toBe(1);
    expect(secondProject.overdueTaskCount).toBe(0);

    expect(result.current.output.scalarMetrics).toMatchObject({
      openTaskCount: 7,
      overdueTaskCount: 3,
      projectCount: 2,
      hasSelectedProject: true,
      actionRequiredCount: 3,
      inProgressSentCount: 2,
      awaitingApprovalCount: 2,
      actionRequiredOverdueCount: 1,
      inProgressSentOverdueCount: 1,
      awaitingApprovalOverdueCount: 1,
    });
  });

  it("exposes an active-project summary card with week-based critical dates and a dense queue dashboard for the selected project", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
        startDate: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "project-2",
        name: "South Annex",
        location: "Site B",
        status: "planning",
        startDate: "2026-02-01T00:00:00.000Z",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-my-new",
          projectId: "project-1",
          title: "Review concrete delivery",
          description: "",
          priority: "high",
          dueDate: "2026-07-06T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-01T00:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
        {
          id: "task-my-wip",
          projectId: "project-1",
          title: "Coordinate crane access",
          description: "",
          priority: "medium",
          dueDate: "2026-07-07T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-01T00:00:00.000Z",
          updates: [],
          status: "in_progress",
          completionPercentage: 35,
        },
        {
          id: "task-team-review",
          projectId: "project-1",
          title: "Approve facade mockup",
          description: "",
          priority: "critical",
          dueDate: "2026-07-05T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          createdAt: "2026-07-01T00:00:00.000Z",
          updates: [],
          status: "submitted_for_review",
          completionPercentage: 100,
        },
        {
          id: "task-other-project",
          projectId: "project-2",
          title: "Hidden other project queue item",
          description: "",
          priority: "low",
          dueDate: "2026-07-06T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-3",
          createdAt: "2026-07-01T00:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.projectSummaryCard).toMatchObject({
      title: "North Tower",
      todayLabel: "Saturday · Jul 4",
      elapsedDayLabel: "Day 185",
      weatherIconLabel: "☁️",
      weatherTemperatureLabel: "28°C",
    });
    expect(result.current.output.projectSummaryCard?.criticalDates).toEqual([
      {
        id: "critical-date:task-team-review",
        taskId: "task-team-review",
        dateLabel: "Jul 5",
        title: "Approve facade mockup",
        subtitle: "Submitted For Review · Critical",
        imageUri: undefined,
      },
    ]);

    expect(result.current.output.queueDashboard?.groups).toEqual([
      {
        id: "dashboard-queue:my_queue",
        title: "My Queue",
        cells: [
          {
            id: "dashboard-queue:my_queue:new",
            queue: "my_queue",
            bucket: "new",
            title: "New",
            countLabel: "1",
          },
          {
            id: "dashboard-queue:my_queue:wip",
            queue: "my_queue",
            bucket: "wip",
            title: "Active",
            countLabel: "1",
          },
          {
            id: "dashboard-queue:my_queue:review",
            queue: "my_queue",
            bucket: "review",
            title: "Review",
            countLabel: "0",
          },
        ],
      },
      {
        id: "dashboard-queue:team_queue",
        title: "Team Queue",
        cells: [
          {
            id: "dashboard-queue:team_queue:new",
            queue: "team_queue",
            bucket: "new",
            title: "New",
            countLabel: "0",
          },
          {
            id: "dashboard-queue:team_queue:wip",
            queue: "team_queue",
            bucket: "wip",
            title: "Active",
            countLabel: "0",
          },
          {
            id: "dashboard-queue:team_queue:review",
            queue: "team_queue",
            bucket: "review",
            title: "Review",
            countLabel: "1",
          },
        ],
      },
    ]);
  });

  it("counts unassigned report-up into Team Queue New for the project PM", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "SG Demo",
        location: "Singapore",
        status: "active",
        startDate: "2026-01-01T00:00:00.000Z",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-report-up",
          projectId: "project-1",
          title: "Leak at riser",
          description: "Water on floor",
          priority: "medium",
          dueDate: "2026-07-10T00:00:00.000Z",
          category: "general",
          attachments: ["photo-1.jpg"],
          assignedTo: [],
          assignedBy: "user-2",
          createdAt: "2026-07-04T08:00:00.000Z",
          updates: [],
          status: "reported",
          completionPercentage: 0,
        },
      ],
      fetchTasks: jest.fn(),
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.queueDashboard?.groups).toEqual([
      {
        id: "dashboard-queue:my_queue",
        title: "My Queue",
        cells: [
          {
            id: "dashboard-queue:my_queue:new",
            queue: "my_queue",
            bucket: "new",
            title: "New",
            countLabel: "0",
          },
          {
            id: "dashboard-queue:my_queue:wip",
            queue: "my_queue",
            bucket: "wip",
            title: "Active",
            countLabel: "0",
          },
          {
            id: "dashboard-queue:my_queue:review",
            queue: "my_queue",
            bucket: "review",
            title: "Review",
            countLabel: "0",
          },
        ],
      },
      {
        id: "dashboard-queue:team_queue",
        title: "Team Queue",
        cells: [
          {
            id: "dashboard-queue:team_queue:new",
            queue: "team_queue",
            bucket: "new",
            title: "New",
            countLabel: "1",
          },
          {
            id: "dashboard-queue:team_queue:wip",
            queue: "team_queue",
            bucket: "wip",
            title: "Active",
            countLabel: "0",
          },
          {
            id: "dashboard-queue:team_queue:review",
            queue: "team_queue",
            bucket: "review",
            title: "Review",
            countLabel: "0",
          },
        ],
      },
    ]);
    expect(result.current.output.scalarMetrics.actionRequiredCount).toBe(1);
    expect(result.current.output.scalarMetrics.outboxNewCount).toBe(1);
  });

  it("ignores tasks from projects outside the current user's visible project set", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "visible-task",
          projectId: "project-1",
          title: "Visible action required",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
        {
          id: "hidden-task",
          projectId: "project-hidden",
          title: "Hidden action required",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-3",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.projectSummaryItems).toHaveLength(1);
    expect(result.current.output.projectSummaryItems[0]).toMatchObject({
      projectId: "project-1",
      openTaskCount: 1,
      overdueTaskCount: 0,
    });
    expect(result.current.output.scalarMetrics).toMatchObject({
      openTaskCount: 1,
      overdueTaskCount: 0,
      actionRequiredCount: 1,
      actionRequiredOverdueCount: 0,
    });
  });

  it("excludes overdue VOID_ARCHIVED tasks from both project and global overdue counters", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "declined-archived",
          projectId: "project-1",
          title: "Declined subcontractor work",
          description: "",
          priority: "high",
          dueDate: "2000-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "declined",
          declinedReason: "Cannot staff this scope",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.projectSummaryItems[0]).toMatchObject({
      projectId: "project-1",
      openTaskCount: 0,
      overdueTaskCount: 0,
    });
    expect(result.current.output.scalarMetrics).toMatchObject({
      openTaskCount: 0,
      overdueTaskCount: 0,
      actionRequiredCount: 0,
      actionRequiredOverdueCount: 0,
      inProgressSentCount: 0,
      inProgressSentOverdueCount: 0,
      awaitingApprovalCount: 0,
      awaitingApprovalOverdueCount: 0,
    });
  });

  it("treats legacy not_started tasks as new work in dashboard bucket metrics", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "executor-not-started",
          projectId: "project-1",
          title: "Legacy executor task",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "not_started",
          completionPercentage: 0,
        },
        {
          id: "originator-not-started",
          projectId: "project-1",
          title: "Legacy originator task",
          description: "",
          priority: "medium",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "not_started",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.scalarMetrics).toMatchObject({
      actionRequiredCount: 1,
      inProgressSentCount: 1,
      inboxNewCount: 1,
      outboxNewCount: 1,
      inboxWipCount: 0,
      outboxWipCount: 0,
    });
  });

  it("excludes legacy done tasks from dashboard open-task and bucket metrics", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "done-task",
          projectId: "project-1",
          title: "Legacy done task",
          description: "",
          priority: "medium",
          dueDate: "2000-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "done",
          completionPercentage: 100,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.projectSummaryItems[0]).toMatchObject({
      projectId: "project-1",
      openTaskCount: 0,
      overdueTaskCount: 0,
    });
    expect(result.current.output.scalarMetrics).toMatchObject({
      openTaskCount: 0,
      overdueTaskCount: 0,
      actionRequiredCount: 0,
      inProgressSentCount: 0,
      inboxNewCount: 0,
      outboxNewCount: 0,
    });
  });

  it("returns only recent activity items for the active project", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
      {
        id: "project-2",
        name: "South Annex",
        location: "Site B",
        status: "planning",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: ["https://example.com/photo-1.jpg"],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [
            {
              id: "update-1",
              description: "Pour completed for section A",
              photos: ["https://example.com/photo-1.jpg"],
              completionPercentage: 65,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 65,
        },
        {
          id: "task-2",
          projectId: "project-2",
          title: "Other project item",
          description: "",
          priority: "medium",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-3",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [
            {
              id: "update-2",
              description: "Should be hidden",
              photos: [],
              completionPercentage: 20,
              status: "in_progress",
              timestamp: "2026-07-04T07:00:00.000Z",
              userId: "user-3",
            },
          ],
          status: "in_progress",
          completionPercentage: 20,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems.map((item: any) => item.taskId)).toEqual([
      "task-1",
    ]);
    expect(result.current.output.activityItems[0]).toMatchObject({
      title: "Pour completed for section A",
      subtitle: "Concrete pour",
      previewPhotoUri: "https://example.com/photo-1.jpg",
    });
  });

  it("limits recent activity to the last 120 hours for the active project", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-fresh-update",
          projectId: "project-1",
          title: "Fresh update task",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-01T08:00:00.000Z",
          updates: [
            {
              id: "update-fresh",
              description: "Fresh update inside the window",
              photos: [],
              completionPercentage: 40,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 40,
        },
        {
          id: "task-stale-update",
          projectId: "project-1",
          title: "Stale update task",
          description: "",
          priority: "medium",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-06-28T08:00:00.000Z",
          updates: [
            {
              id: "update-stale",
              description: "Stale update outside the window",
              photos: [],
              completionPercentage: 20,
              status: "in_progress",
              timestamp: "2026-06-29T08:59:59.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 20,
        },
        {
          id: "task-fresh-fallback",
          projectId: "project-1",
          title: "Fresh fallback task",
          description: "Uses createdAt fallback",
          priority: "low",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-02T12:00:00.000Z",
          updates: [],
          status: "new",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems.map((item: any) => item.taskId)).toEqual([
      "task-fresh-update",
      "task-fresh-fallback",
    ]);
    expect(result.current.output.activityItems.map((item: any) => item.title)).toEqual([
      "Fresh update inside the window",
      "New Task",
    ]);
  });

  it("does not invent an active project when the workspace has no selected project", () => {
    const { useProjectFilterStore } = require("@/state/projectFilterStore");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
      {
        id: "project-2",
        name: "South Annex",
        location: "Site B",
        status: "active",
      },
    ]);

    useProjectFilterStore.mockImplementation((selector: any) =>
      selector({
        selectedProjectId: null,
        setSelectedProject: jest.fn().mockResolvedValue(undefined),
      }),
    );

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activeProject).toBeNull();
    expect(result.current.output.summaryPills).toEqual([]);
    expect(result.current.output.taskShortcut).toBeNull();
    expect(result.current.output.activityItems).toEqual([]);
    expect(result.current.output.scalarMetrics.hasSelectedProject).toBe(false);
  });

  it("auto-selects the sole available project when Activity has no selection", async () => {
    const { useProjectFilterStore } = require("@/state/projectFilterStore");
    const setSelectedProject = jest.fn().mockResolvedValue(undefined);

    setupBaseMocks([
      {
        id: "only-project",
        name: "Skylight Renovation",
        location: "Roof",
        status: "active",
      },
    ]);

    useProjectFilterStore.mockImplementation((selector: any) =>
      selector({
        selectedProjectId: null,
        setSelectedProject,
      }),
    );

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activeProject?.id).toBe("only-project");
    await waitFor(() => {
      expect(setSelectedProject).toHaveBeenCalledWith("only-project", "user-1");
    });
  });

  it("resolves storage paths into public preview-photo URLs for activity cards", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: ["company-123/tasks/task-1/photo-1.jpg"],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [
            {
              id: "update-1",
              description: "Pour completed for section A",
              photos: ["company-123/tasks/task-1/photo-1.jpg"],
              completionPercentage: 65,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 65,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems[0].previewPhotoUri).toBe(
      "https://cdn.example.com/company-123/tasks/task-1/photo-1.jpg",
    );
  });

  it("shows create-time attachments on the synthetic create activity row", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [
            {
              uri: "file:///activity-photo-object.jpg",
              fileName: "activity-photo-object.jpg",
              isAnnotated: false,
            },
          ],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-04T08:00:00.000Z",
          updates: [],
          status: "in_progress",
          completionPercentage: 65,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems[0].previewPhotoUri).toBe(
      "file:///activity-photo-object.jpg",
    );
    expect(result.current.output.activityItems[0].previewPhotoUris).toEqual([
      "file:///activity-photo-object.jpg",
    ]);
  });

  it("does not use task attachments on a status update that has no photo upload", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [
            {
              uri: "file:///create-only.jpg",
              fileName: "create-only.jpg",
              isAnnotated: false,
            },
          ],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-04T08:00:00.000Z",
          updates: [
            {
              id: "update-accept",
              description: "Task accepted by Tristan",
              photos: [],
              completionPercentage: 0,
              status: "in_progress",
              timestamp: "2026-07-04T08:01:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());
    const group = result.current.output.activityItems.find(
      (item: { taskId?: string }) => item.taskId === "task-1",
    );

    expect(group?.id).toBe("activity-group:task-1");
    expect(group?.previewPhotoUri).toBeUndefined();
    expect(group?.events?.[0]).toMatchObject({
      id: "update-accept",
      photoUris: undefined,
    });
    expect(group?.events?.[1]).toMatchObject({
      id: "activity-task:task-1",
      photoUris: ["file:///create-only.jpg"],
    });
  });

  it("exposes all update photos for horizontal swipe on activity cards", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-04T08:00:00.000Z",
          updates: [
            {
              id: "update-1",
              description: "Pour completed for section A",
              photos: [
                "company-123/tasks/task-1/photo-1.jpg",
                "company-123/tasks/task-1/photo-2.jpg",
              ],
              completionPercentage: 65,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 65,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());
    const group = result.current.output.activityItems.find(
      (item: { taskId?: string }) => item.taskId === "task-1",
    );

    expect(group?.previewPhotoUri).toBe(
      "https://cdn.example.com/company-123/tasks/task-1/photo-1.jpg",
    );
    expect(group?.previewPhotoUris).toEqual([
      "https://cdn.example.com/company-123/tasks/task-1/photo-1.jpg",
      "https://cdn.example.com/company-123/tasks/task-1/photo-2.jpg",
    ]);
  });

  it("resolves object-shaped photos on the update event for activity cards", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-04T08:00:00.000Z",
          updates: [
            {
              id: "update-1",
              description: "Pour completed for section A",
              photos: [
                {
                  uri: "file:///activity-photo-object.jpg",
                  fileName: "activity-photo-object.jpg",
                  isAnnotated: false,
                },
              ],
              completionPercentage: 65,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 65,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems[0].previewPhotoUri).toBe(
      "file:///activity-photo-object.jpg",
    );
  });

  it("resolves JSON-stringified photos on the update event for activity cards", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-07-04T08:00:00.000Z",
          updates: [
            {
              id: "update-1",
              description: "Pour completed for section A",
              photos: [
                JSON.stringify({
                  uri: "file:///activity-photo-stringified.jpg",
                  fileName: "activity-photo-stringified.jpg",
                  isAnnotated: false,
                }),
              ],
              completionPercentage: 65,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 65,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems[0].previewPhotoUri).toBe(
      "file:///activity-photo-stringified.jpg",
    );
  });

  it("excludes declined and archived tasks from activity-home counts", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-open",
          projectId: "project-1",
          title: "Open task",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "in_progress",
          completionPercentage: 30,
        },
        {
          id: "task-declined",
          projectId: "project-1",
          title: "Declined task",
          description: "",
          priority: "medium",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-3"],
          assignedBy: "user-2",
          createdAt: "2026-01-02T00:00:00.000Z",
          updates: [],
          status: "declined",
          declinedReason: "Needs rework",
          completionPercentage: 0,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.summaryPills).toEqual([
      { id: "open", label: "Open", value: "1" },
      { id: "overdue", label: "Overdue", value: "0" },
      { id: "review", label: "Review", value: "0" },
    ]);
    expect(result.current.output.taskShortcut?.countLabel).toBe("1 active");
  });

  it("sorts recent activity by timestamp instead of lexical id order", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          projectId: "project-1",
          title: "Older update",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [
            {
              id: "zzz-older",
              description: "First update",
              photos: [],
              completionPercentage: 25,
              status: "in_progress",
              timestamp: "2026-07-04T08:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 25,
        },
        {
          id: "task-2",
          projectId: "project-1",
          title: "Newer update",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-2",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [
            {
              id: "aaa-newer",
              description: "Most recent update",
              photos: [],
              completionPercentage: 75,
              status: "in_progress",
              timestamp: "2026-07-04T09:00:00.000Z",
              userId: "user-1",
            },
          ],
          status: "in_progress",
          completionPercentage: 75,
        },
      ],
    });

    const { result } = renderHook(() => useDashboardViewAdapter());

    expect(result.current.output.activityItems.map((item: any) => item.title)).toEqual([
      "Most recent update",
      "First update",
    ]);
  });

  it("builds draft items from local drafts only (not in_progress tasks)", async () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-current",
          projectId: "project-1",
          title: "Concrete pour",
          description: "",
          priority: "high",
          dueDate: "2099-01-01T00:00:00.000Z",
          category: "general",
          attachments: [],
          assignedTo: ["user-1"],
          assignedBy: "user-1",
          createdAt: "2026-01-01T00:00:00.000Z",
          updates: [],
          status: "in_progress",
          completionPercentage: 60,
        },
      ],
      cancelTask: jest.fn(),
    });

    mockListLocalTaskDrafts.mockResolvedValue([
      {
        id: "local-draft-1",
        savedAt: "2026-07-04T09:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
        titlePreview: "Saved local draft",
        projectId: "project-1",
        form: {
          title: "Saved local draft",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "",
          assignedTo: [],
          attachments: [],
          tags: [],
          primaryAssigneeId: undefined,
          delegatedUserIds: [],
          containerId: undefined,
          subContainerId: undefined,
        },
      },
    ]);

    const { result } = renderHook(() => useDashboardViewAdapter());

    await waitFor(() => {
      expect(result.current.output.draftItems).toHaveLength(1);
    });

    expect(result.current.output.draftItems[0]).toMatchObject({
      localDraftId: "local-draft-1",
      title: "Saved local draft",
      subtitle: "Draft — not submitted",
      statusLabel: "Draft",
    });
  });

  it("deletes a local draft through deleteLocalTaskDraft", async () => {
    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    const { useTaskStore } = require("@/state/taskStore.supabase");
    useTaskStore.mockReturnValue({
      tasks: [],
      cancelTask: jest.fn(),
    });

    mockListLocalTaskDrafts.mockResolvedValue([
      {
        id: "local-draft-1",
        savedAt: "2026-07-04T08:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
        titlePreview: "My draft",
        form: {
          title: "My draft",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "",
          assignedTo: [],
          attachments: [],
          tags: [],
          primaryAssigneeId: undefined,
          delegatedUserIds: [],
          containerId: undefined,
          subContainerId: undefined,
        },
      },
    ]);

    const { result } = renderHook(() => useDashboardViewAdapter());
    await waitFor(() => {
      expect(result.current.output.draftItems).toHaveLength(1);
    });

    await result.current.actions.deleteDraftTask("local-draft-1");

    expect(mockDeleteLocalTaskDraft).toHaveBeenCalledWith("local-draft-1");
  });

  it("sorts local draft items by newest savedAt first", async () => {
    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    const { useTaskStore } = require("@/state/taskStore.supabase");
    useTaskStore.mockReturnValue({
      tasks: [],
      cancelTask: jest.fn(),
    });

    mockListLocalTaskDrafts.mockResolvedValue([
      {
        id: "draft-newer",
        savedAt: "2026-07-04T09:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
        titlePreview: "Newer draft",
        form: {
          title: "Newer draft",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "",
          assignedTo: [],
          attachments: [],
          tags: [],
          primaryAssigneeId: undefined,
          delegatedUserIds: [],
          containerId: undefined,
          subContainerId: undefined,
        },
      },
      {
        id: "draft-older",
        savedAt: "2026-07-04T08:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
        titlePreview: "Older draft",
        form: {
          title: "Older draft",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "",
          assignedTo: [],
          attachments: [],
          tags: [],
          primaryAssigneeId: undefined,
          delegatedUserIds: [],
          containerId: undefined,
          subContainerId: undefined,
        },
      },
    ]);

    const { result } = renderHook(() => useDashboardViewAdapter());

    await waitFor(() => {
      expect(result.current.output.draftItems).toHaveLength(2);
    });

    expect(result.current.output.draftItems.map((item: { title: string }) => item.title)).toEqual([
      "Newer draft",
      "Older draft",
    ]);
  });

  it("prepends synthetic activity rows from unattached photo batches (within 5 days) for the selected project", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({ tasks: [] });
    mockGetBatchesForProject.mockImplementation((projectId: string) =>
      projectId === "project-1"
        ? [
            {
              id: "batch-fresh",
              projectId: "project-1",
              companyId: "co-1",
              userId: "user-1",
              photoUrls: [
                "https://cdn.example.com/fresh-1.jpg",
                "https://cdn.example.com/fresh-2.jpg",
              ],
              captions: ["Main entry progress"],
              savedAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
            },
          ]
        : [],
    );

    const { result } = renderHook(() => useDashboardViewAdapter());

    const synthetic = result.current.output.activityItems.find(
      (item: any) => item.id === "unattached-batch-batch-fresh",
    );
    expect(synthetic).toBeTruthy();
    expect(synthetic.taskId).toBe("project:project-1");
    expect(synthetic.title).toContain("2 photos captured");
    expect(synthetic.subtitle).toBe("Main entry progress");
    expect(synthetic.statusLabel).toBe("Saved to project");
    expect(synthetic.previewPhotoUri).toBe("https://cdn.example.com/fresh-1.jpg");
    expect(synthetic.previewPhotoUris).toEqual([
      "https://cdn.example.com/fresh-1.jpg",
      "https://cdn.example.com/fresh-2.jpg",
    ]);
  });

  it("refetches tasks on Activity mount when the user is signed in", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const fetchTasks = jest.fn().mockResolvedValue(undefined);

    setupBaseMocks([
      {
        id: "project-1",
        name: "North Tower",
        location: "Site A",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({ tasks: [], fetchTasks });

    renderHook(() => useDashboardViewAdapter());

    expect(fetchTasks).toHaveBeenCalledWith(true);
  });

  it("excludes unattached batches older than 5 days from activity items", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    setupBaseMocks([
      {
        id: "project-old",
        name: "Old Works",
        location: "Site Z",
        status: "active",
      },
    ]);

    useTaskStore.mockReturnValue({ tasks: [] });
    const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
    mockGetBatchesForProject.mockImplementation((projectId: string) =>
      projectId === "project-old"
        ? [
            {
              id: "batch-expired",
              projectId: "project-old",
              companyId: "co-1",
              userId: "user-1",
              photoUrls: ["https://cdn.example.com/old-1.jpg"],
              captions: [],
              savedAt: Date.now() - (FIVE_DAYS_MS + 5 * 60 * 1000),
            },
          ]
        : [],
    );

    const { result } = renderHook(() => useDashboardViewAdapter());
    const expired = result.current.output.activityItems.find(
      (item: any) => item.id === "unattached-batch-batch-expired",
    );
    expect(expired).toBeUndefined();
  });
});
