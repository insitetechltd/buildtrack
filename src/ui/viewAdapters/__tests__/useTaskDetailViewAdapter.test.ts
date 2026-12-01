import { act, renderHook } from "@testing-library/react-native";

import { useTaskDetailViewAdapter } from "../useTaskDetailViewAdapter";

jest.mock("@/state/taskStore.supabase", () => ({
  useTaskStore: jest.fn(),
}));

jest.mock("@/state/authStore", () => ({
  useAuthStore: jest.fn(),
}));

jest.mock("@/state/userStore.supabase", () => ({
  useUserStore: jest.fn(),
}));

jest.mock("@/state/projectStore.supabase", () => ({
  useProjectStoreWithInit: jest.fn(),
}));

jest.mock("@/utils/dateFormatter", () => ({
  useDateFormatter: jest.fn(),
}));

jest.mock("@/utils/useTranslation", () => ({
  useTranslation: jest.fn(),
}));

jest.mock("@/api/fileUploadService", () => ({
  getFileUrl: jest.fn((value: string) => `https://cdn.example.com/${value}`),
  extractBuildtrackStoragePath: jest.fn((value: string) =>
    /^https?:|^file:|^content:|^data:|^asset:/i.test(value) ? null : value
  ),
  prefetchSignedUrls: jest.fn(() => Promise.resolve()),
  subscribeSignedUrlCache: jest.fn(() => () => {}),
}));

describe("useTaskDetailViewAdapter", () => {
  const mockUpdateTask = jest.fn();
  const dueDate = "2026-10-10T08:00:00.000Z";
  const mergedInfoCardDueDate = "2026-10-12T08:00:00.000Z";
  const childActivityTimestamp = "2026-10-10T16:15:00.000Z";
  const activityTimestampOlder = "2026-10-09T09:30:00.000Z";
  const activityTimestampLatest = "2026-10-10T14:45:00.000Z";

  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateTask.mockReset();
    mockUpdateTask.mockResolvedValue(undefined);

    const { useAuthStore } = require("@/state/authStore");
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useUserStore } = require("@/state/userStore.supabase");
    const { useProjectStoreWithInit } = require("@/state/projectStore.supabase");
    const { useDateFormatter } = require("@/utils/dateFormatter");
    const { useTranslation } = require("@/utils/useTranslation");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Test User",
        role: "manager",
      },
    });

    useProjectStoreWithInit.mockReturnValue({
      projectIdsByUser: {
        "user-1": ["project-1", "project-2", "project-a"],
      },
      projects: [
        { id: "project-1", companyId: "company-1" },
        { id: "project-2", companyId: "company-1" },
        { id: "project-a", companyId: "company-1" },
      ],
      getProjectUserAssignments: jest.fn().mockReturnValue([]),
    });

    useDateFormatter.mockReturnValue({
      formatDateShort: jest.fn((date: string) => {
        if (date === dueDate) {
          return "Oct 10, 2026";
        }

        if (date === mergedInfoCardDueDate) {
          return "Oct 12, 2026";
        }

        if (date === childActivityTimestamp) {
          return "Oct 8, 2026";
        }

        if (date === activityTimestampOlder) {
          return "Oct 9, 2026";
        }

        if (date === activityTimestampLatest) {
          return "Oct 10, 2026";
        }

        return "Oct 10, 2026";
      }),
      formatDateTime: jest.fn((date: string) => {
        if (date === childActivityTimestamp) {
          return "Oct 10, 2026, 4:15 PM";
        }

        if (date === activityTimestampOlder) {
          return "Oct 9, 2026, 9:30 AM";
        }

        if (date === activityTimestampLatest) {
          return "Oct 10, 2026, 2:45 PM";
        }

        return "Oct 10, 2026, 8:00 AM";
      }),
    });

    useTranslation.mockReturnValue({
      tasks: {
        taskDetails: "Task Details",
      },
      taskDetail: {
        submittedForReview: "Submitted for Review",
        taskApproved: "Task Approved",
        reviewedAndApproved: "Reviewed and approved by",
        taskDeclined: "Task Declined",
        taskRejected: "Task Rejected",
        completionRejected: "Completion rejected",
        reason: "Reason:",
        editTaskDetails: "Edit Task Details",
        accept: "Accept",
        decline: "Decline",
        updateTask: "Update Progress",
        photosUpdates: "Photos & Updates",
        due: "Due",
      },
      projects: {
        unknown: "Unknown",
      },
    });

    useUserStore.mockReturnValue({
      getUserById: jest.fn((id: string) => ({
        id,
        name: `User ${id}`,
      })),
      getAllUsers: jest.fn(() => []),
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1", "user-2"],
          primaryAssigneeId: "user-2",
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Install the final light fixtures in the lobby.",
          attachments: [
            "https://example.com/task-attachment-1.jpg",
          ],
          tags: [],
          updates: [],
          activities: [
            {
              id: "activity-1",
              taskId: "task-parent",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: activityTimestampOlder,
              data: {
                description: "Installed conduit and verified the wiring path.",
                photos: ["https://example.com/progress-photo-1.jpg"],
                completionPercentage: 40,
                status: "in_progress",
              },
              description: "Installed conduit and verified the wiring path.",
              completionPercentage: 40,
              status: "in_progress",
              createdAt: activityTimestampOlder,
            },
            {
              id: "activity-2",
              taskId: "task-parent",
              userId: "user-2",
              activityType: "review_submission",
              timestamp: activityTimestampLatest,
              data: {
                completionPercentage: 100,
              },
              description: "Submitted the completed installation for review.",
              completionPercentage: 100,
              status: "submitted_for_review",
              createdAt: activityTimestampLatest,
            },
          ],
          completionPercentage: 50,
          createdAt: new Date().toISOString(),
        },
        {
          id: "task-child-completed",
          title: "Install ceiling grid",
          projectId: "project-1",
          parentTaskId: "task-parent",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate: "2000-01-01T00:00:00.000Z",
          status: "completed",
          priority: "medium",
          category: "general",
          description: "",
          attachments: [],
          updates: [],
          activities: [
            {
              id: "activity-child-1",
              taskId: "task-child-completed",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: childActivityTimestamp,
              data: {
                description: "Installed the suspended ceiling grid.",
                completionPercentage: 80,
              },
              description: "Installed the suspended ceiling grid.",
              completionPercentage: 80,
              status: "completed",
              createdAt: childActivityTimestamp,
            },
          ],
          completionPercentage: 80,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });
  });

  it("surfaces critical state as compact hero metadata when the task is critical", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1", "user-2"],
          primaryAssigneeId: "user-2",
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Install the final light fixtures in the lobby.",
          attachments: ["https://example.com/task-attachment-1.jpg"],
          tags: ["critical_this_week"],
          updates: [],
          activities: [],
          completionPercentage: 50,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.taskHero).toMatchObject({
      isCritical: true,
      criticalLabel: "Critical this week",
    });
    expect(result.current.output.actionItems.map((item) => item.actionId)).not.toContain(
      "toggle_critical_this_week",
    );
  });

  it("still updates task tags when critical state is toggled", async () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    await act(async () => {
      await result.current.actions.toggleCriticalThisWeek();
    });

    expect(mockUpdateTask).toHaveBeenCalledWith(
      "task-parent",
      expect.objectContaining({
        tags: ["critical_this_week"],
      }),
    );
  });


  it("does not mark legacy completed child tasks as overdue", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.childTasks[0]).toMatchObject({
      taskId: "task-child-completed",
      isOverdue: false,
    });
  });

  it("treats assigned and received tasks as pre-acceptance work", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate: new Date().toISOString(),
          status: "assigned",
          priority: "medium",
          category: "general",
          description: "",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.quickActions?.actions.map((item) => item.actionId)).toEqual([
      "accept_task",
      "decline_task",
    ]);
  });

  it("does not offer accept/decline for a self-assigned task still marked new", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "user-1",
          dueDate: new Date().toISOString(),
          status: "new",
          priority: "medium",
          category: "general",
          description: "",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.quickActions?.actions.map((item) => item.actionId) ?? []).not.toContain(
      "accept_task",
    );
    expect(result.current.output.quickActions?.actions.map((item) => item.actionId) ?? []).not.toContain(
      "decline_task",
    );
  });

  it("does not offer accept/decline when acceptedBy is set but status stayed new", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          acceptedBy: "user-1",
          dueDate: new Date().toISOString(),
          status: "new",
          priority: "medium",
          category: "general",
          description: "",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.quickActions?.actions.map((item) => item.actionId) ?? []).not.toContain(
      "accept_task",
    );
    expect(result.current.output.quickActions?.actions.map((item) => item.actionId) ?? []).not.toContain(
      "decline_task",
    );
  });

  it("returns explicit task-detail redesign groups for the visual work-thread surface", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.taskHero).toBeDefined();
    expect(result.current.output.delegationSummary).toBeDefined();
    expect(result.current.output.evidenceSummary).toBeDefined();
    expect(Array.isArray(result.current.output.activityThread)).toBe(true);
    expect(result.current.output.subtaskSummary).toBeDefined();
  });

  it("keeps legacy actionItems while exposing redesigned task-detail groups", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(Array.isArray(result.current.output.actionItems)).toBe(true);
    expect(result.current.output.taskHero.title).toBeTruthy();
  });

  it("builds quick actions for active work on parent task detail", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.quickActions).toBeUndefined();
  });

  it("does not produce nextStepLabel for the task-detail hero", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.taskHero.nextStepLabel).toBeUndefined();
  });

  it("builds one merged info card that combines description, delegation, and compact details", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-2", "user-3"],
          primaryAssigneeId: "user-2",
          assignedBy: "user-1",
          dueDate: mergedInfoCardDueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Confirm supplier lead times before final delivery.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 50,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.infoCard).toMatchObject({
      title: "Parent Task",
      descriptionLabel: "Confirm supplier lead times before final delivery.",
      assignedByLabel: "User user-1",
      assignedToLabel: "User user-2, User user-3",
      showEditAction: true,
    });
    expect(result.current.output.infoCard?.primaryOwnerLabel).toBeUndefined();
    expect(result.current.output.infoCard?.detailRows).toEqual([]);
    expect(result.current.output.banners).toEqual([]);
  });

  it("omits delegation from the hero model and keeps delegation only in the info card", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.taskHero).not.toHaveProperty("assignedByLabel");
    expect(result.current.output.taskHero).not.toHaveProperty("assignedToLabel");
    expect(result.current.output.taskHero).not.toHaveProperty("primaryOwnerLabel");
    expect(result.current.output.taskHero).not.toHaveProperty("teamSummaryLabel");
    expect(result.current.output.infoCard?.assignedToLabel).toBe("User user-1, User user-2");
  });

  it("builds quick actions for reviewer approval state", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-pending-review",
          title: "Pending Review Task",
          projectId: "project-1",
          assignedTo: ["user-2"],
          primaryAssigneeId: "user-2",
          assignedBy: "user-1",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "Review the work package.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-pending-review",
      }),
    );

    expect(result.current.output.quickActions).toBeUndefined();
  });

  it("builds quick actions for contributor review state", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-ready-for-review",
          title: "Ready for Review Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          primaryAssigneeId: "user-1",
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Wrap up the remaining work.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-ready-for-review",
      }),
    );

    expect(result.current.output.quickActions).toBeUndefined();
    expect(
      result.current.output.actionItems.find((action) => action.actionId === "update_progress")?.isDisabled,
    ).toBe(false);
    expect(
      result.current.output.actionItems.find((action) => action.actionId === "submit_review"),
    ).toBeUndefined();
  });

  it("emits awaiting_review detailDock for assignee after submit", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Worker Assignee",
        role: "worker",
        systemPermission: "member",
      },
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-submitted-for-review",
          title: "Submitted for Review Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          primaryAssigneeId: "user-1",
          assignedBy: "manager-1",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "Waiting on reviewer decision.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-submitted-for-review",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "awaiting_review",
      completionPercentage: 100,
    });
  });

  it("emits review_decision detailDock for PM who is not the task creator", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Sam PM",
        role: "manager",
        systemPermission: "manager",
      },
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-pm-review",
          title: "Submitted by other creator",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "other-pm",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "PM should still Accept / Reject.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-pm-review",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "review_decision",
      completionPercentage: 100,
    });
  });

  it("emits review_decision even when completionPercentage is missing for PM", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Sam PM",
        role: "manager",
        systemPermission: "manager",
      },
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-pm-review-no-pct",
          title: "Submitted without pct",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "other-pm",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "Legacy row.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-pm-review-no-pct",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "review_decision",
      completionPercentage: 100,
    });
  });

  it("emits review_decision detailDock for creator after assignee submits", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-ready-for-creator-review",
          title: "Ready for creator review",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "user-1",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "Waiting on creator Accept / Reject.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-ready-for-creator-review",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "review_decision",
      completionPercentage: 100,
    });
    expect(
      result.current.output.actionItems.some((action) => action.actionId === "approve_task"),
    ).toBe(true);
    expect(
      result.current.output.actionItems.some((action) => action.actionId === "reject_task"),
    ).toBe(true);
  });

  it("emits report_reply detailDock for worker reporter without PM reportTriage", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Worker Reporter",
        role: "worker",
        systemPermission: "member",
      },
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-worker-report",
          title: "Worker filed report",
          projectId: "project-1",
          assignedTo: [],
          assignedBy: "user-1",
          dueDate,
          status: "reported",
          priority: "medium",
          category: "general",
          description: "Leak near loading bay.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-worker-report",
      }),
    );

    expect(result.current.output.reportTriage).toBeUndefined();
    expect(result.current.output.detailDock).toEqual({
      mode: "report_reply",
      completionPercentage: 0,
    });
    expect(result.current.output.infoCard?.showEditAction).toBe(true);
    expect(result.current.output.actionItems.map((item) => item.actionId)).toEqual(
      expect.arrayContaining(["edit_task", "archive_task"]),
    );
  });

  it("emits archive detailDock after approval for creator", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-approved",
          title: "Approved work",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "user-1",
          dueDate,
          status: "approved",
          priority: "medium",
          category: "general",
          description: "Done.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-approved",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "archive",
      completionPercentage: 100,
    });
  });

  it("emits archive detailDock after report is resolved", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-resolved",
          title: "Resolved report",
          projectId: "project-1",
          assignedTo: ["user-1"],
          primaryAssigneeId: "user-1",
          assignedBy: "user-1",
          dueDate,
          status: "resolved",
          priority: "medium",
          category: "general",
          description: "Closed with note.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-resolved",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "archive",
      completionPercentage: 100,
    });
  });

  it("marks due date critical when due falls in the local week (dashboard critical list rule)", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    // Fixed "today" week: due next few days from a mid-week reference via real calendar.
    const now = new Date();
    const dueThisWeek = new Date(now);
    dueThisWeek.setHours(12, 0, 0, 0);

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-due-week",
          title: "Due this week work",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "user-1",
          dueDate: dueThisWeek.toISOString(),
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Should show red due.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 40,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-due-week",
      }),
    );

    expect(result.current.output.infoCard?.isCritical).toBe(true);
    expect(result.current.output.infoCard?.dueDateLabel).toBeTruthy();
  });

  it("emits archive detailDock after decline (reassign remains in Team)", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Sam PM",
        role: "manager",
        systemPermission: "manager",
      },
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-declined",
          title: "Declined work",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "creator-1",
          dueDate,
          status: "declined",
          priority: "medium",
          category: "general",
          description: "No capacity.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-declined",
      }),
    );

    expect(result.current.output.infoCard?.showReassignAction).toBe(true);
    expect(result.current.output.detailDock).toEqual({
      mode: "archive",
      completionPercentage: 100,
    });
    expect(
      result.current.output.actionItems.some(
        (action: { actionId: string }) => action.actionId === "reassign_task",
      ),
    ).toBe(true);
  });

  it("shows Owner from originalAssignedBy after report→task triage", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useUserStore } = require("@/state/userStore.supabase");

    useUserStore.mockReturnValue({
      getUserById: jest.fn((id: string) => {
        const users: Record<string, { id: string; name: string }> = {
          "user-1": { id: "user-1", name: "Sam PM" },
          "worker-9": { id: "worker-9", name: "Worker Nine" },
        };
        return users[id] ?? { id, name: `User ${id}` };
      }),
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-triaged",
          title: "Promoted report",
          projectId: "project-1",
          assignedTo: ["worker-9"],
          primaryAssigneeId: "worker-9",
          assignedBy: "user-1",
          originalAssignedBy: "worker-9",
          dueDate,
          status: "new",
          priority: "medium",
          category: "general",
          description: "Was a report.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-triaged",
      }),
    );

    expect(result.current.output.infoCard?.assignedByLabel).toBe("Sam PM");
    expect(result.current.output.infoCard?.primaryOwnerLabel).toBe("Worker Nine");
  });

  it("emits awaiting_review even when completionPercentage is missing on submitted tasks", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Worker Assignee",
        role: "worker",
        systemPermission: "member",
      },
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-submitted-legacy",
          title: "Legacy Submitted Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          primaryAssigneeId: "user-1",
          assignedBy: "manager-1",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "Older row without synced completion.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn(),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      cancelTaskReviewSubmission: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      cancelSubTaskReviewSubmission: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      archiveTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: jest.fn(),
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      addTaskUpdate: jest.fn(),
      addSubTaskUpdate: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-submitted-legacy",
      }),
    );

    expect(result.current.output.detailDock).toEqual({
      mode: "awaiting_review",
      completionPercentage: 100,
    });
  });

  it("disables assignee update once a task is submitted for review", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-submitted-for-review",
          title: "Submitted for Review Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          primaryAssigneeId: "user-1",
          assignedBy: "manager-1",
          dueDate,
          status: "submitted_for_review",
          priority: "medium",
          category: "general",
          description: "Waiting on reviewer decision.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 100,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-submitted-for-review",
      }),
    );

    expect(result.current.output.quickActions).toBeUndefined();
    expect(
      result.current.output.actionItems.find((action) => action.actionId === "update_progress")?.isDisabled,
    ).toBe(true);
    expect(
      result.current.output.actionItems.find((action) => action.actionId === "submit_review"),
    ).toBeUndefined();
  });

  it("does not emit add_subtask while subtask create UI is deferred", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          primaryAssigneeId: "user-1",
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Parent task shell.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 50,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(
      result.current.output.actionItems.find((action) => action.actionId === "add_subtask"),
    ).toBeUndefined();
  });

  it("shows edit_task for the task creator", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-2"],
          primaryAssigneeId: "user-2",
          assignedBy: "user-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Install the final light fixtures in the lobby.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 50,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.actionItems.map((item) => item.actionId)).toContain("edit_task");
    expect(result.current.output.detailDock).toEqual({
      mode: "progress",
      completionPercentage: 50,
    });
  });

  it("allows edit_task for PM who is not the creator", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    // beforeEach: auth user-1 is manager; assignedBy is manager-1
    expect(result.current.output.actionItems.map((item) => item.actionId)).toContain(
      "edit_task",
    );
    expect(result.current.output.infoCard?.showEditAction).toBe(true);
  });

  it("hides edit_task for worker non-creators", () => {
    const { useAuthStore } = require("@/state/authStore");

    useAuthStore.mockReturnValue({
      user: {
        id: "user-1",
        name: "Worker",
        role: "worker",
        systemPermission: "member",
      },
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.actionItems.map((item) => item.actionId)).not.toContain(
      "edit_task",
    );
    expect(result.current.output.infoCard?.showEditAction).toBe(false);
  });

  it("maps task activities into readable work-thread events", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    const submittedForReviewRow = result.current.output.activityThread.find(
      (activity) => activity.id === "activity-2",
    );
    const progressUpdateRow = result.current.output.activityThread.find(
      (activity) => activity.id === "activity-1",
    );

    expect(submittedForReviewRow).toMatchObject({
      actorLabel: "User user-2",
      eventLabel: "Submitted the completed installation for review.",
      timestampLabel: "Oct 10, 2026, 2:45 PM",
      detailLabel: undefined,
      statusLabel: "Submitted For Review",
    });

    expect(progressUpdateRow).toMatchObject({
      actorLabel: "User user-1",
      eventLabel: "Installed conduit and verified the wiring path.",
      timestampLabel: "Oct 9, 2026, 9:30 AM",
      detailLabel: undefined,
      photoUrls: ["https://example.com/progress-photo-1.jpg"],
      statusLabel: "Active",
    });
  });

  it("keeps the task file list off the created timeline row", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-created-photos",
          title: "Creation Photos Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Track creation-time photos in the thread.",
          attachments: [
            "https://example.com/create-photo-1.jpg",
            "https://example.com/create-photo-2.jpg",
            "https://example.com/create-photo-3.jpg",
          ],
          tags: [],
          updates: [],
          activities: [
            {
              id: "created-1",
              taskId: "task-created-photos",
              userId: "manager-1",
              activityType: "creation",
              timestamp: activityTimestampOlder,
              description: "Task created.",
              createdAt: activityTimestampOlder,
            },
            {
              id: "progress-1",
              taskId: "task-created-photos",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: activityTimestampLatest,
              data: {
                description: "Added progress photos from site.",
                photos: ["https://example.com/progress-photo-1.jpg"],
                completionPercentage: 35,
                status: "in_progress",
              },
              description: "Added progress photos from site.",
              completionPercentage: 35,
              status: "in_progress",
              createdAt: activityTimestampLatest,
            },
          ],
          completionPercentage: 35,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-created-photos",
      }),
    );

    expect(result.current.output.activityThread).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "created-1",
          photoUrls: [],
        }),
        expect.objectContaining({
          id: "progress-1",
          photoUrls: ["https://example.com/progress-photo-1.jpg"],
        }),
      ]),
    );
    expect(result.current.output.files.map((file) => file.uri)).toEqual([
      "https://example.com/create-photo-1.jpg",
      "https://example.com/create-photo-2.jpg",
      "https://example.com/create-photo-3.jpg",
    ]);
  });

  it("normalizes object-shaped creation attachments into renderable photo URLs", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-object-attachments",
          title: "Object Attachment Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Render attachment objects safely.",
          attachments: [
            {
              uri: "file:///create-photo-object.jpg",
              fileName: "create-photo-object.jpg",
              isAnnotated: false,
            },
          ],
          tags: [],
          updates: [],
          activities: [
            {
              id: "created-object-1",
              taskId: "task-object-attachments",
              userId: "manager-1",
              activityType: "creation",
              timestamp: activityTimestampOlder,
              description: "Task created.",
              createdAt: activityTimestampOlder,
            },
          ],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-object-attachments",
      }),
    );

    expect(result.current.output.activityThread).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "created-object-1",
          photoUrls: [],
        }),
      ]),
    );
    expect(result.current.output.files[0]).toMatchObject({
      uri: "file:///create-photo-object.jpg",
      name: "create-photo-object.jpg",
      kind: "image",
    });
  });

  it("normalizes JSON-stringified creation attachments into renderable photo URLs", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-stringified-attachments",
          title: "Stringified Attachment Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Render serialized attachment payloads safely.",
          attachments: [
            JSON.stringify({
              uri: "file:///create-photo-stringified.jpg",
              fileName: "create-photo-stringified.jpg",
              isAnnotated: false,
            }),
          ],
          tags: [],
          updates: [],
          activities: [
            {
              id: "created-stringified-1",
              taskId: "task-stringified-attachments",
              userId: "manager-1",
              activityType: "creation",
              timestamp: activityTimestampOlder,
              description: "Task created.",
              createdAt: activityTimestampOlder,
            },
          ],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-stringified-attachments",
      }),
    );

    expect(result.current.output.activityThread).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "created-stringified-1",
          photoUrls: [],
        }),
      ]),
    );
    expect(result.current.output.files[0]).toMatchObject({
      uri: "file:///create-photo-stringified.jpg",
      name: "create-photo-stringified.jpg",
      kind: "image",
    });
  });

  it("shows the original file name in the Files section, not the storage pointer", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-file-pointer",
          title: "File pointer",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "A stored document.",
          attachments: [
            "company-1/tasks/task-file-pointer/1718524800000-Site%20Plan.pdf",
          ],
          tags: [],
          updates: [],
          activities: [],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-file-pointer",
      }),
    );

    expect(result.current.output.files[0]).toMatchObject({
      name: "Site Plan.pdf",
      kind: "pdf",
    });
  });

  it("marks child-task activity rows with lightweight subtask context inside the main activity thread", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.activityThread).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "activity-child-1",
          subtaskTitleLabel: "Install ceiling grid",
          subtaskBadgeLabel: "Subtask",
        }),
      ]),
    );
  });

  it("merges parent-task and child-task activities into one newest-first activity thread", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.activityThread[0]).toMatchObject({
      id: "activity-child-1",
      timestampLabel: "Oct 10, 2026, 4:15 PM",
      subtaskTitleLabel: "Install ceiling grid",
      subtaskBadgeLabel: "Subtask",
    });
    expect(result.current.output.activityThread.map((activity) => activity.id)).toEqual([
      "activity-child-1",
      "activity-2",
      "activity-1",
    ]);
  });

  it("builds thread rows with a dedicated progress label from the activity completion percentage", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    const submittedForReviewRow = result.current.output.activityThread.find(
      (activity) => activity.id === "activity-2",
    );

    expect(submittedForReviewRow).toMatchObject({
      timestampLabel: "Oct 10, 2026, 2:45 PM",
      actorLabel: "User user-2",
      progressLabel: "100%",
    });
  });

  it("uses a photo-update headline for legacy photo-only updates without a meaningful progress change", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-photo-only",
          title: "Photo-only Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Capture site conditions.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [
            {
              id: "activity-photo-only",
              taskId: "task-photo-only",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: activityTimestampLatest,
              data: {
                photos: ["https://example.com/photo-only-update.jpg"],
                completionPercentage: 0,
                status: "in_progress",
              },
              completionPercentage: 0,
              status: "in_progress",
              createdAt: activityTimestampLatest,
            },
          ],
          completionPercentage: 0,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-photo-only",
      }),
    );

    expect(result.current.output.activityThread[0]).toMatchObject({
      actorLabel: "User user-1",
      eventLabel: "Added photo update",
      progressLabel: "0%",
      detailLabel: undefined,
      photoUrls: ["https://example.com/photo-only-update.jpg"],
    });
  });

  it("keeps a progress headline when the update actually changes progress", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-progress-change",
          title: "Progress Change Task",
          projectId: "project-1",
          assignedTo: ["user-1"],
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Advance the install.",
          attachments: [],
          tags: [],
          updates: [],
          activities: [
            {
              id: "activity-progress-new",
              taskId: "task-progress-change",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: activityTimestampLatest,
              data: {
                completionPercentage: 40,
                status: "in_progress",
              },
              completionPercentage: 40,
              status: "in_progress",
              createdAt: activityTimestampLatest,
            },
            {
              id: "activity-progress-old",
              taskId: "task-progress-change",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: activityTimestampOlder,
              data: {
                completionPercentage: 10,
                status: "in_progress",
              },
              completionPercentage: 10,
              status: "in_progress",
              createdAt: activityTimestampOlder,
            },
          ],
          completionPercentage: 40,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-progress-change",
      }),
    );

    expect(result.current.output.activityThread[0]).toMatchObject({
      actorLabel: "User user-1",
      eventLabel: "Updated progress to 40%",
      progressLabel: "40%",
      detailLabel: undefined,
    });
  });

  it("falls back to the task completion percentage when an activity does not include one", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-parent",
          title: "Parent Task",
          projectId: "project-1",
          assignedTo: ["user-1", "user-2"],
          primaryAssigneeId: "user-2",
          assignedBy: "manager-1",
          dueDate,
          status: "in_progress",
          priority: "medium",
          category: "general",
          description: "Install the final light fixtures in the lobby.",
          attachments: [
            "https://example.com/task-attachment-1.jpg",
          ],
          tags: [],
          updates: [],
          activities: [
            {
              id: "activity-1",
              taskId: "task-parent",
              userId: "user-1",
              activityType: "progress_update",
              timestamp: activityTimestampLatest,
              data: {
                description: "Installed conduit and verified the wiring path.",
                photos: ["https://example.com/progress-photo-1.jpg"],
                status: "in_progress",
              },
              description: "Installed conduit and verified the wiring path.",
              status: "in_progress",
              createdAt: activityTimestampLatest,
            },
          ],
          completionPercentage: 50,
          createdAt: new Date().toISOString(),
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.activityThread[0]).toMatchObject({
      actorLabel: "User user-1",
      progressLabel: "50%",
    });
  });

  it("surfaces latest photo evidence in the redesigned evidence summary", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.evidenceSummary).toMatchObject({
      latestPhotoUrls: [
        "https://example.com/progress-photo-1.jpg",
        "https://example.com/task-attachment-1.jpg",
      ],
      totalPhotoCount: 2,
      emptyLabel: "No photo evidence yet.",
    });
  });

  it("maps task hero and delegation summary from existing task details", () => {
    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    expect(result.current.output.taskHero).toMatchObject({
      title: "Parent Task",
      statusLabel: "Active",
      categoryLabel: "General",
      projectLabel: "project-1",
      completionLabel: "50% complete",
      dueDateLabel: "Oct 10, 2026",
    });
    expect(result.current.output.taskHero.nextStepLabel).toBeUndefined();
    expect(result.current.output.taskHero).not.toHaveProperty("assignedByLabel");

    expect(result.current.output.delegationSummary).toMatchObject({
      assignedByLabel: "User manager-1",
      assignedToLabel: "User user-1, User user-2",
      teamSummaryLabel: "1 delegate: User user-1",
    });
    expect(result.current.output.delegationSummary?.primaryOwnerLabel).toBeUndefined();

    expect(result.current.output.infoCard).toMatchObject({
      title: "Parent Task",
      statusLabel: "Active",
      categoryLabel: "General",
      completionLabel: "50% complete",
      dueDateLabel: "Oct 10, 2026",
      isAssignedToCurrentUser: true,
    });
    expect(result.current.output.header.title).toBe("Task Details");
  });

  it("keeps report file attachments in Files and hides 0% progress", () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const { useAuthStore } = require("@/state/authStore");
    const { useProjectStoreWithInit } = require("@/state/projectStore.supabase");

    useAuthStore.mockReturnValue({
      user: {
        id: "manager-1",
        name: "Sam",
        role: "manager",
        systemPermission: "manager",
      },
    });

    useProjectStoreWithInit.mockReturnValue({
      projectIdsByUser: {
        "manager-1": ["project-1"],
      },
      projects: [{ id: "project-1", companyId: "company-1" }],
      getProjectUserAssignments: jest.fn().mockReturnValue([]),
      fetchProjectUserAssignments: jest.fn(),
    });

    const { useUserStore } = require("@/state/userStore.supabase");
    useUserStore.mockReturnValue({
      getUserById: jest.fn((id: string) => ({
        id,
        name: `User ${id}`,
      })),
      getAllUsers: jest.fn(() => [
        { id: "manager-1", name: "Sam", systemPermission: "manager" },
        { id: "worker-1", name: "John", systemPermission: "member" },
      ]),
      fetchUsersByCompany: jest.fn(),
      fetchUsers: jest.fn(),
    });

    useTaskStore.mockReturnValue({
      tasks: [
        {
          id: "report-1",
          title: "Test Report Up",
          projectId: "project-1",
          assignedTo: ["manager-1"],
          assignedBy: "worker-1",
          dueDate,
          status: "reported",
          priority: "medium",
          category: "general",
          description: "Leak on level 3",
          attachments: ["company-1/tasks/report-1/site-photo.jpg"],
          tags: [],
          updates: [],
          activities: [
            {
              id: "activity-reply",
              taskId: "report-1",
              userId: "manager-1",
              activityType: "assigner_comment",
              timestamp: activityTimestampLatest,
              description: "Test reply",
              data: {
                description: "Test reply",
                photos: ["https://example.com/reply-photo.jpg"],
              },
              completionPercentage: 0,
              status: "reported",
            },
            {
              id: "activity-report",
              taskId: "report-1",
              userId: "worker-1",
              activityType: "issue_reported",
              timestamp: activityTimestampOlder,
              description: "Issue reported by John",
              data: {
                title: "Test Report Up",
                assignedBy: "worker-1",
                photos: [],
              },
              completionPercentage: 0,
              status: "reported",
            },
          ],
          completionPercentage: 0,
          createdAt: activityTimestampOlder,
          updatedAt: activityTimestampLatest,
        },
      ],
      fetchTaskById: jest.fn().mockResolvedValue(undefined),
      acceptTask: jest.fn(),
      declineTask: jest.fn(),
      submitTaskForReview: jest.fn(),
      acceptTaskCompletion: jest.fn(),
      acceptSubTaskCompletion: jest.fn(),
      submitSubTaskForReview: jest.fn(),
      acceptSubTask: jest.fn(),
      declineSubTask: jest.fn(),
      cancelTask: jest.fn(),
      archiveTask: jest.fn(),
      updateTask: mockUpdateTask,
      ensureProjectLocation: jest.fn(),
      fetchArchivedTasks: jest.fn(),
      addAssignerComment: jest.fn(),
      triageTask: jest.fn(),
      resolveReport: jest.fn(),
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "report-1",
      }),
    );

    const reportRow = result.current.output.activityThread.find(
      (row) => row.id === "activity-report",
    );
    const replyRow = result.current.output.activityThread.find(
      (row) => row.id === "activity-reply",
    );

    expect(reportRow?.photoUrls).toEqual([]);
    expect(result.current.output.files.map((file) => file.uri)).toEqual([
      "https://cdn.example.com/company-1/tasks/report-1/site-photo.jpg",
    ]);
    expect(reportRow?.progressLabel).toBe("—");
    expect(replyRow?.photoUrls).toEqual(["https://example.com/reply-photo.jpg"]);
    expect(replyRow?.progressLabel).toBe("—");
    expect(result.current.output.infoCard?.reportedByLabel).toBe("User worker-1");
    expect(result.current.output.infoCard?.assignedToLabel).toBe("User manager-1");
  });

  it("resolveReportWithReply closes through the store then refreshes the task once", async () => {
    const { useTaskStore } = require("@/state/taskStore.supabase");
    const baseline = useTaskStore();
    const resolveReportWithReply = jest.fn().mockResolvedValue(undefined);
    const fetchTaskById = jest.fn().mockResolvedValue(undefined);
    useTaskStore.mockReturnValue({
      ...baseline,
      resolveReportWithReply,
      fetchTaskById,
    });

    const { result } = renderHook(() =>
      useTaskDetailViewAdapter({
        taskId: "task-parent",
      }),
    );

    fetchTaskById.mockClear();

    await act(async () => {
      await result.current.actions.resolveReportWithReply({
        description: "Fixed it",
        photos: ["company-1/tasks/task-parent/a.jpg"],
      });
    });

    expect(resolveReportWithReply).toHaveBeenCalledWith("task-parent", "user-1", {
      description: "Fixed it",
      photos: ["company-1/tasks/task-parent/a.jpg"],
    });
    expect(fetchTaskById).toHaveBeenCalledTimes(1);
    expect(fetchTaskById).toHaveBeenCalledWith("task-parent", true);
    expect(resolveReportWithReply.mock.invocationCallOrder[0]).toBeLessThan(
      fetchTaskById.mock.invocationCallOrder[0],
    );
  });
});
