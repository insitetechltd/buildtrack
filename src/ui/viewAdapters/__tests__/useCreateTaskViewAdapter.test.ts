import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useCreateTaskViewAdapter } from "../useCreateTaskViewAdapter";

const mockCreateTask = jest.fn();
const mockCreateSubTask = jest.fn();
const mockUpdateTask = jest.fn();
const mockDeleteTaskById = jest.fn();
const mockFetchTaskById = jest.fn();
const mockFetchProjectLocations = jest.fn();
const mockEnsureProjectLocation = jest.fn();
const mockUploadFileWithVerification = jest.fn();
const mockGetAllUsers = jest.fn();
const mockGetProjectsByUser = jest.fn();
const mockGetProjectUserAssignments = jest.fn();
const mockFetchProjectUserAssignments = jest.fn();
const mockUseTaskStore = jest.fn();
const mockUseProjectFilterStore = jest.fn();

jest.mock("../../../state/taskStore.supabase", () => ({
  useTaskStore: () => mockUseTaskStore(),
}));

jest.mock("../../../state/authStore", () => ({
  useAuthStore: () => ({
    user: { id: "user-1", companyId: "company-1" },
  }),
}));

jest.mock("../../../state/projectStore.supabase", () => ({
  useProjectStoreWithCompanyInit: () => ({
    getProjectsByUser: mockGetProjectsByUser,
    getProjectUserAssignments: mockGetProjectUserAssignments,
    fetchProjectUserAssignments: mockFetchProjectUserAssignments,
  }),
}));

jest.mock("../../../state/userStore.supabase", () => ({
  useUserStoreWithInit: () => ({
    getUsersByRole: jest.fn().mockReturnValue([]),
    getAllUsers: mockGetAllUsers,
    fetchUsers: jest.fn().mockResolvedValue(undefined),
    fetchUsersByCompany: jest.fn().mockResolvedValue(undefined),
  }),
}));

jest.mock("../../../state/projectFilterStore", () => ({
  useProjectFilterStore: (selector?: (state: { selectedProjectId: string | null }) => unknown) => {
    const state = mockUseProjectFilterStore();
    return selector ? selector(state) : state;
  },
}));

jest.mock("../../../api/fileUploadService", () => ({
  uploadFileWithVerification: (...args: unknown[]) => mockUploadFileWithVerification(...args),
}));

jest.mock("../../../utils/useFileUpload", () => ({
  useFileUpload: () => ({
    isUploading: false,
  }),
}));

jest.mock("../../../utils/usePhotoSelection", () => ({
  usePhotoSelection: () => ({
    selectedPhotos: [],
  }),
}));

const mockGetLocalTaskDraft = jest.fn();
const mockSaveLocalTaskDraft = jest.fn();
const mockDeleteLocalTaskDraft = jest.fn();

jest.mock("../../../utils/localTaskDraftStore", () => {
  const actual = jest.requireActual("../../../utils/localTaskDraftStore");
  return {
    ...actual,
    getLocalTaskDraft: (...args: unknown[]) => mockGetLocalTaskDraft(...args),
    saveLocalTaskDraft: (...args: unknown[]) => mockSaveLocalTaskDraft(...args),
    deleteLocalTaskDraft: (...args: unknown[]) => mockDeleteLocalTaskDraft(...args),
  };
});

jest.mock("../../../hooks/useTaskLLMAssistant", () => ({
  useTaskLLMAssistant: () => ({
    suggestTaskFromText: jest.fn(),
    isLoading: false,
    lastSuggestion: null,
    clearSuggestion: jest.fn(),
  }),
}));

jest.mock("../../../utils/useTranslation", () => ({
  useTranslation: () => ({
    createTask: {
      editTask: "Edit Task",
      createSubTask: "Create Sub-Task",
      nestedSubTask: "Nested Sub-Task",
      createNewTask: "Create New Task",
      report: "Report",
      newTask: "New Task",
      assign: "Assign",
      reportIssue: "Report Issue",
      nestedUnder: "Nested under:",
      subTaskOf: "Sub-task of:",
      addNewLocation: "Add new location",
    },
    validation: {
      assigneeRequired: "Please select at least one person to assign this task",
    },
  }),
  getNestedTranslation: (translations: Record<string, unknown>, path: string) =>
    path.split(".").reduce<unknown>((obj, key) => {
      if (obj && typeof obj === "object" && key in obj) {
        return (obj as Record<string, unknown>)[key];
      }
      return undefined;
    }, translations) ?? path,
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

describe("useCreateTaskViewAdapter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateTask.mockResolvedValue("task-1");
    mockCreateSubTask.mockResolvedValue("subtask-1");
    mockUpdateTask.mockResolvedValue(undefined);
    mockDeleteTaskById.mockResolvedValue(undefined);
    mockUploadFileWithVerification.mockResolvedValue({
      success: true,
      file: {
        public_url: "https://cdn.example.com/company-1/tasks/task-1/uploaded-photo.jpg",
      },
    });
    mockFetchTaskById.mockResolvedValue(undefined);
    mockFetchProjectLocations.mockResolvedValue([]);
    mockEnsureProjectLocation.mockResolvedValue(undefined);
    mockGetProjectsByUser.mockReturnValue([]);
    mockGetProjectUserAssignments.mockReturnValue([]);
    mockFetchProjectUserAssignments.mockResolvedValue(undefined);
    mockGetAllUsers.mockReturnValue([]);
    mockUseProjectFilterStore.mockReturnValue({
      selectedProjectId: null,
      setSelectedProject: jest.fn().mockResolvedValue(undefined),
    });
    mockUseTaskStore.mockReturnValue({
      tasks: [],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      deleteTaskById: mockDeleteTaskById,
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });
  });

  it("does not auto-restore legacy createTask form data from AsyncStorage", async () => {
    const AsyncStorage = require("@react-native-async-storage/async-storage");
    AsyncStorage.getItem.mockResolvedValueOnce(
      JSON.stringify({
        title: "Draft title",
        description: "Draft description",
      }),
    );

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("");
    });
  });

  it("treats clearFormTimestamp as a one-shot reset trigger", async () => {
    const { result, rerender } = renderHook(
      ({
        clearForm,
        clearFormTimestamp,
      }: {
        clearForm?: boolean;
        clearFormTimestamp?: number;
      }) =>
        useCreateTaskViewAdapter({
          clearForm,
          clearFormTimestamp,
        }),
      {
        initialProps: {
          clearForm: false,
          clearFormTimestamp: undefined,
        },
      },
    );

    act(() => {
      result.current.actions.updateField("title", "First draft");
      result.current.actions.updateField("attachments", ["https://example.com/a.jpg"]);
    });

    rerender({ clearForm: true, clearFormTimestamp: 111 });

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("");
    });
    expect(result.current.output.formData.attachments).toEqual([]);

    act(() => {
      result.current.actions.updateField("title", "Second draft");
    });

    rerender({ clearForm: false, clearFormTimestamp: undefined });
    rerender({ clearForm: true, clearFormTimestamp: 111 });

    expect(result.current.output.formData.title).toBe("Second draft");

    rerender({ clearForm: true, clearFormTimestamp: 222 });

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("");
    });
  });

  it("derives location options from shared project locations instead of task history", async () => {
    mockUseProjectFilterStore.mockReturnValue({
      selectedProjectId: "project-1",
      setSelectedProject: jest.fn().mockResolvedValue(undefined),
    });
    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          title: "Project 1 roof task",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "Roof plant room",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          status: "new",
        },
        {
          id: "task-2",
          title: "Project 1 duplicate location",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-02T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "Roof plant room",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          status: "new",
        },
        {
          id: "task-3",
          title: "Project 1 level task",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-03T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "Level 1 - Lobby",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          status: "new",
        },
        {
          id: "task-4",
          title: "Project 2 foreign task",
          description: "",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-04T00:00:00.000Z",
          projectId: "project-2",
          locationOnSite: "Basement switch room",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          status: "new",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Project Alpha", location: "Tower A" },
      { id: "project-2", name: "Project Beta", location: "Tower B" },
    ]);
    mockFetchProjectLocations.mockResolvedValue([
      {
        id: "location-1",
        projectId: "project-1",
        label: "Roof plant room",
      },
      {
        id: "location-2",
        projectId: "project-1",
        label: "Level 7 riser",
      },
    ]);

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    await waitFor(() => {
      expect(result.current.output.locationPicker).toEqual(
        expect.objectContaining({
          projectId: "project-1",
        }),
      );
    });
    await waitFor(() => {
      expect(mockFetchProjectLocations).toHaveBeenCalledWith("project-1");
    });

    expect(result.current.output.locationPicker.options).toEqual([
      {
        id: "location-option-add-new",
        label: "Add new location",
        value: "__add_new_location__",
        isAddNew: true,
      },
      {
        id: "location-option-Roof plant room",
        label: "Roof plant room",
        value: "Roof plant room",
      },
      {
        id: "location-option-Level 7 riser",
        label: "Level 7 riser",
        value: "Level 7 riser",
      },
    ]);
  });

  it("derives nested subtask context and assignable users from project state", async () => {
    mockUseProjectFilterStore.mockReturnValue({
      selectedProjectId: "project-1",
      setSelectedProject: jest.fn().mockResolvedValue(undefined),
    });
    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "parent-1",
          title: "Top level task",
          parentTaskId: null,
          projectId: "project-1",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          dueDate: "2099-01-01T00:00:00.000Z",
          priority: "medium",
          category: "general",
          description: "",
          status: "new",
        },
        {
          id: "subtask-parent-1",
          title: "Nested parent task",
          parentTaskId: "parent-1",
          projectId: "project-1",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          dueDate: "2099-01-01T00:00:00.000Z",
          priority: "medium",
          category: "general",
          description: "",
          status: "new",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Project Alpha", location: "Tower A" },
    ]);
    mockGetProjectUserAssignments.mockReturnValue([
      { userId: "user-2", projectId: "project-1", isActive: true },
      { userId: "user-3", projectId: "project-1", isActive: true },
    ]);
    mockGetAllUsers.mockReturnValue([
      { id: "user-2", name: "Alice Worker", email: "alice@example.com" },
      { id: "user-3", name: "Bob Electrician", email: "bob@example.com" },
      { id: "user-4", name: "Off Project User", email: "off@example.com" },
    ]);

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        parentTaskId: "parent-1",
        parentSubTaskId: "subtask-parent-1",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.context.headerTitle).toBe("Nested Sub-Task");
    });

    expect(result.current.output.context.parentBanner).toEqual({
      label: "Nested under:",
      title: "Nested parent task",
    });
    expect(result.current.output.context.activeProjectName).toBe("Project Alpha");
    expect(result.current.output.context.requiresEditReason).toBe(false);
    expect(result.current.output.assigneePicker.filteredUsers.map((user) => user.id)).toEqual([
      "user-2",
      "user-3",
    ]);

    act(() => {
      result.current.actions.setUserSearchQuery("bob");
    });

    expect(result.current.output.assigneePicker.filteredUsers.map((user) => user.id)).toEqual([
      "user-3",
    ]);
  });

  it("refreshes the assignee picker after project roster fetch returns teammates", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "App Review Site", location: "Site" },
    ]);
    mockUseProjectFilterStore.mockReturnValue({
      selectedProjectId: "project-1",
      setSelectedProject: jest.fn().mockResolvedValue(undefined),
    });
    mockGetAllUsers.mockReturnValue([
      { id: "user-1", name: "Joe", email: "joe@example.com", role: "worker" },
    ]);
    mockGetProjectUserAssignments.mockReturnValue([
      { userId: "user-1", projectId: "project-1", isActive: true },
    ]);

    const { result, rerender } = renderHook(() =>
      useCreateTaskViewAdapter({ intent: "create" }),
    );

    await waitFor(() => {
      expect(result.current.output.context.activeProjectName).toBe("App Review Site");
    });
    expect(result.current.output.assigneePicker.availableUsers.map((user) => user.id)).toEqual([
      "user-1",
    ]);

    mockGetAllUsers.mockReturnValue([
      { id: "user-1", name: "Joe", email: "joe@example.com", role: "worker" },
      {
        id: "user-2",
        name: "Sara",
        email: "sara@example.com",
        role: "admin",
        systemPermission: "admin",
      },
      { id: "user-3", name: "Crew", email: "crew@example.com", role: "worker" },
    ]);
    mockGetProjectUserAssignments.mockReturnValue([
      { userId: "user-1", projectId: "project-1", isActive: true },
      { userId: "user-2", projectId: "project-1", isActive: true },
      { userId: "user-3", projectId: "project-1", isActive: true },
    ]);

    rerender({});

    await waitFor(() => {
      expect(result.current.output.assigneePicker.availableUsers.map((user) => user.id)).toEqual([
        "user-1",
        "user-2",
        "user-3",
      ]);
    });
  });

  it("hydrates edit mode fields and locks assignees from status-derived context", async () => {
    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          title: "Submitted task",
          description: "Ready for review",
          taskReference: "REF-1",
          billingStatus: "billable",
          priority: "high",
          category: "electrical",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "Roof plant room",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: ["https://example.com/photo.jpg"],
          status: "submitted_for_review",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
    });
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Project Alpha", location: "Tower A" },
    ]);

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        editTaskId: "task-1",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("Submitted task");
    });

    expect(result.current.output.formData.description).toBe("Ready for review");
    expect(result.current.output.formData.taskReference).toBe("REF-1");
    expect(result.current.output.formData.locationOnSite).toBe("Roof plant room");
    expect(result.current.output.context.headerTitle).toBe("Edit Task");
    expect(result.current.output.context.assigneesLocked).toBe(true);
    expect(result.current.output.context.requiresEditReason).toBe(true);
    expect(result.current.output.context.activeProjectName).toBe("Project Alpha");
  });

  it("loads a saved local draft and creates a task on submit (not update)", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Project Alpha", location: "Tower A" },
    ]);
    mockGetLocalTaskDraft.mockResolvedValue({
      id: "local-draft-1",
      savedAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2099-01-01T00:00:00.000Z",
      titlePreview: "Draft inspection",
      projectId: "project-1",
      form: {
        title: "Draft inspection",
        description: "Unfinished notes",
        taskReference: "REF-DRAFT",
        billingStatus: "non_billable",
        priority: "medium",
        category: "general",
        dueDate: "2099-01-01T00:00:00.000Z",
        projectId: "project-1",
        locationOnSite: "Level 2",
        assignedTo: ["user-2"],
        attachments: [],
        customTags: [],
        isCriticalThisWeek: false,
        primaryAssigneeId: "user-2",
        containerId: "",
        subContainerId: "",
      },
    });
    mockUseTaskStore.mockReturnValue({
      tasks: [],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });
    mockCreateTask.mockClear();

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        localDraftId: "local-draft-1",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("Draft inspection");
    });

    expect(result.current.output.context.headerTitle).toBe("Assign");
    expect(result.current.output.context.isLocalDraft).toBe(true);
    expect(result.current.output.context.assigneesLocked).toBe(false);
    expect(result.current.output.context.requiresEditReason).toBe(false);

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockCreateTask).toHaveBeenCalled();
    expect(mockUpdateTask).not.toHaveBeenCalled();
    expect(mockDeleteLocalTaskDraft).toHaveBeenCalledWith("local-draft-1");
  });

  it("requires a title before saveDraft persists locally", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Project Alpha", location: "Tower A" },
    ]);

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    await act(async () => {
      const saved = await result.current.actions.saveDraft();
      expect(saved).toBe(false);
    });

    expect(mockSaveLocalTaskDraft).not.toHaveBeenCalled();
    expect(result.current.output.errors.title).toBe("Title is required to save a draft");
  });

  it("deletes the persisted local draft when clearDraftPayloads runs", async () => {
    mockGetLocalTaskDraft.mockResolvedValue({
      id: "local-draft-1",
      savedAt: "2026-08-22T00:00:00.000Z",
      expiresAt: "2026-08-29T00:00:00.000Z",
      titlePreview: "Draft inspection",
      projectId: "project-1",
      form: {
        title: "Draft inspection",
        description: "",
        taskReference: "",
        projectId: "project-1",
        priority: "medium",
        category: "general",
        billingStatus: "non_billable",
        dueDate: "2026-08-23T00:00:00.000Z",
        locationOnSite: "",
        assignedTo: ["user-2"],
        attachments: [],
        customTags: [],
        isCriticalThisWeek: false,
        primaryAssigneeId: "user-2",
        containerId: "",
        subContainerId: "",
      },
    });

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        localDraftId: "local-draft-1",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("Draft inspection");
    });

    await act(async () => {
      await result.current.actions.clearDraftPayloads();
    });

    expect(mockDeleteLocalTaskDraft).toHaveBeenCalledWith("local-draft-1");
  });

  it("supports worker report intent: submits status reported to the chosen PM", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Site", companyId: "company-1" },
    ]);
    mockGetProjectUserAssignments.mockReturnValue([
      { projectId: "project-1", userId: "user-1", isActive: true },
      { projectId: "project-1", userId: "pm-1", isActive: true },
      { projectId: "project-1", userId: "ca-1", isActive: true },
      { projectId: "project-1", userId: "worker-2", isActive: true },
    ]);
    mockGetAllUsers.mockReturnValue([
      { id: "user-1", name: "Alice", role: "worker", companyId: "company-1" },
      { id: "pm-1", name: "Carol", role: "supervisor", companyId: "company-1" },
      { id: "ca-1", name: "Dana", role: "company_admin", companyId: "company-1" },
      { id: "worker-2", name: "Bob", role: "worker", companyId: "company-1" },
    ]);

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({ intent: "report" }),
    );

    expect(result.current.output.intentSelector.visible).toBe(false);
    expect(result.current.output.intentSelector.activeMode).toBe("report_issue");
    expect(result.current.output.context.headerTitle).toMatch(/Report/i);

    act(() => {
      result.current.actions.updateField("title", "Broken conduit pipe");
      result.current.actions.updateField("description", "Water leak above conduit");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("locationOnSite", "Basement level B2");
    });

    expect(result.current.output.assigneePicker.availableUsers.map((user) => user.id)).toEqual([
      "pm-1",
    ]);

    await act(async () => {
      await result.current.actions.submit();
    });
    expect(mockCreateTask).not.toHaveBeenCalled();

    act(() => {
      result.current.actions.toggleUserSelection("worker-2");
      result.current.actions.toggleUserSelection("pm-1");
    });

    expect(result.current.output.formData.assignedTo).toEqual(["pm-1"]);

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Broken conduit pipe",
        description: "Water leak above conduit",
        projectId: "project-1",
        locationOnSite: "Basement level B2",
        assignedTo: ["pm-1"],
        status: "reported",
        billingStatus: "non_billable",
        assignedBy: "user-1",
      }),
    );
  });

  it("supports worker create intent: self-assignment and status in_progress", async () => {
    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({ intent: "create" }),
    );

    expect(result.current.output.intentSelector.visible).toBe(false);
    expect(result.current.output.intentSelector.activeMode).toBe("my_task");
    expect(result.current.output.formData.assignedTo).toEqual(["user-1"]);

    act(() => {
      result.current.actions.updateField("title", "Install terminal boxes");
      result.current.actions.updateField("description", "Direct work today");
      result.current.actions.updateField("projectId", "project-1");
    });

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Install terminal boxes",
        description: "Direct work today",
        projectId: "project-1",
        assignedTo: ["user-1"],
        status: "in_progress",
        assignedBy: "user-1",
      }),
    );
  });

  it("submits create and edit modes with stable payloads", async () => {
    const { result: createResult } = renderHook(() =>
      useCreateTaskViewAdapter({}),
    );

    act(() => {
      createResult.current.actions.setIntentMode("full_task");
      createResult.current.actions.updateField("title", "New Task");
      createResult.current.actions.updateField("description", "Install rails");
      createResult.current.actions.updateField("projectId", "project-1");
      createResult.current.actions.updateField("locationOnSite", "Lift lobby");
      createResult.current.actions.updateField("assignedTo", ["user-2"]);
    });

    await act(async () => {
      await createResult.current.actions.submit();
    });

    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "New Task",
        description: "Install rails",
        projectId: "project-1",
        locationOnSite: "Lift lobby",
        assignedTo: ["user-2"],
        primaryAssigneeId: "user-2",
        delegatedUserIds: [],
        tags: [],
        assignedBy: "user-1",
      }),
    );
    expect(mockCreateTask.mock.calls[0][0]).not.toHaveProperty("location");
    expect(mockEnsureProjectLocation).toHaveBeenCalledWith("project-1", "Lift lobby", "user-1");

    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          title: "Existing task",
          description: "Existing description",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          locationOnSite: "Roof plant room",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          status: "new",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });

    const { result: editResult } = renderHook(() =>
      useCreateTaskViewAdapter({
        editTaskId: "task-1",
      }),
    );

    await waitFor(() => {
      expect(editResult.current.output.formData.title).toBe("Existing task");
    });

    act(() => {
      editResult.current.actions.updateField("title", "Existing task updated");
      editResult.current.actions.updateField("taskReference", "REF-UPDATED");
      editResult.current.actions.updateField("locationOnSite", "Level 2 riser");
    });

    await act(async () => {
      await editResult.current.actions.submit();
    });

    expect(mockUpdateTask).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({
        title: "Existing task updated",
        taskReference: "REF-UPDATED",
        projectId: "project-1",
        locationOnSite: "Level 2 riser",
        assignedTo: ["user-2"],
        primaryAssigneeId: "user-2",
        delegatedUserIds: [],
        tags: [],
      }),
    );
    expect(mockUpdateTask.mock.calls[0][1]).not.toHaveProperty("location");
    expect(mockEnsureProjectLocation).toHaveBeenLastCalledWith("project-1", "Level 2 riser", "user-1");
  });

  it("persists critical tag and explicit primary assignee on create", async () => {
    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    act(() => {
      result.current.actions.setIntentMode("full_task");
      result.current.actions.updateField("title", "Critical rail work");
      result.current.actions.updateField("description", "Edge protection");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("assignedTo", ["user-2", "user-3"]);
      result.current.actions.setPrimaryAssignee("user-3");
      result.current.actions.updateField("isCriticalThisWeek", true);
      result.current.actions.addCustomTag("hvac");
    });

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        assignedTo: ["user-2", "user-3"],
        primaryAssigneeId: "user-3",
        delegatedUserIds: ["user-2"],
        tags: ["hvac", "critical_this_week"],
      }),
    );
  });

  it("does not create a shared project location when the optional field is blank", async () => {
    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({}),
    );

    act(() => {
      result.current.actions.updateField("title", "Task without site location");
      result.current.actions.updateField("description", "No location required");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("locationOnSite", "   ");
      result.current.actions.updateField("assignedTo", ["user-2"]);
    });

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockEnsureProjectLocation).not.toHaveBeenCalled();
    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Task without site location",
        projectId: "project-1",
        locationOnSite: undefined,
      }),
    );
  });

  it("uploads local photo attachments after task creation and patches the task with durable URLs", async () => {
    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({}),
    );

    act(() => {
      result.current.actions.updateField("title", "Photo task");
      result.current.actions.updateField("description", "Install tagged item");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("assignedTo", ["user-2"]);
      result.current.actions.updateField("attachments", [
        {
          uri: "file:///draft-photo.jpg",
          fileName: "draft-photo.jpg",
          isAnnotated: false,
        },
      ]);
    });

    const submitResult = await result.current.actions.submit();
    expect(submitResult).toBe(true);

    expect(mockCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        attachments: [],
      }),
    );
    expect(mockUploadFileWithVerification).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: "task",
        entityId: "task-1",
        companyId: "company-1",
        userId: "user-1",
        file: expect.objectContaining({
          uri: "file:///draft-photo.jpg",
          name: "draft-photo.jpg",
        }),
      }),
    );
    expect(mockUpdateTask).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({
        attachments: ["https://cdn.example.com/company-1/tasks/task-1/uploaded-photo.jpg"],
      }),
    );
    expect(mockDeleteTaskById).not.toHaveBeenCalled();
  });

  it("uploads chosen photos concurrently and keeps attachment order", async () => {
    const resolvers: Array<() => void> = [];
    let inFlight = 0;
    let maxInFlight = 0;
    mockUploadFileWithVerification.mockImplementation((options: { file: { name: string } }) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      return new Promise((resolve) => {
        resolvers.push(() => {
          inFlight -= 1;
          resolve({
            success: true,
            file: { public_url: `https://cdn.example.com/${options.file.name}` },
          });
        });
      });
    });

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    act(() => {
      result.current.actions.updateField("title", "Photo task");
      result.current.actions.updateField("description", "Install tagged item");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("assignedTo", ["user-2"]);
      result.current.actions.updateField("attachments", [
        { uri: "file:///a.jpg", fileName: "a.jpg", isAnnotated: false },
        { uri: "file:///b.jpg", fileName: "b.jpg", isAnnotated: false },
        { uri: "file:///c.jpg", fileName: "c.jpg", isAnnotated: false },
      ]);
    });

    let submitResult: Promise<boolean> | undefined;
    act(() => {
      submitResult = result.current.actions.submit();
    });

    await waitFor(() => {
      expect(mockUploadFileWithVerification).toHaveBeenCalledTimes(3);
    });
    expect(maxInFlight).toBe(3);

    resolvers[2]();
    resolvers[0]();
    resolvers[1]();

    await act(async () => {
      expect(await submitResult).toBe(true);
    });

    expect(mockUpdateTask).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({
        attachments: [
          "https://cdn.example.com/a.jpg",
          "https://cdn.example.com/b.jpg",
          "https://cdn.example.com/c.jpg",
        ],
      }),
    );
    expect(mockDeleteTaskById).not.toHaveBeenCalled();
  });

  it("uploads a picked document without treating it as a photo", async () => {
    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    act(() => {
      result.current.actions.updateField("title", "Spec task");
      result.current.actions.updateField("description", "Attach the drawing");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("assignedTo", ["user-2"]);
      result.current.actions.updateField("attachments", [
        {
          uri: "file:///spec.pdf",
          fileName: "spec.pdf",
          mimeType: "application/pdf",
          kind: "file",
        },
      ]);
    });

    await act(async () => {
      expect(await result.current.actions.submit()).toBe(true);
    });

    expect(mockUploadFileWithVerification).toHaveBeenCalledWith(
      expect.objectContaining({
        file: {
          uri: "file:///spec.pdf",
          name: "spec.pdf",
          type: "application/pdf",
        },
      }),
    );
    expect(mockUpdateTask).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({
        attachments: ["https://cdn.example.com/company-1/tasks/task-1/uploaded-photo.jpg"],
      }),
    );
  });

  it("rolls back the created task when a chosen photo fails to upload", async () => {
    mockUploadFileWithVerification.mockResolvedValue({
      success: false,
      error: "Photo upload failed",
    });

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    act(() => {
      result.current.actions.updateField("title", "Photo task");
      result.current.actions.updateField("description", "Install tagged item");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("assignedTo", ["user-2"]);
      result.current.actions.updateField("attachments", [
        {
          uri: "file:///draft-photo.jpg",
          fileName: "draft-photo.jpg",
          isAnnotated: false,
        },
      ]);
    });

    const submitResult = await result.current.actions.submit();

    expect(submitResult).toBe(false);
    expect(mockCreateTask).toHaveBeenCalled();
    expect(mockUpdateTask).not.toHaveBeenCalled();
    expect(mockDeleteTaskById).toHaveBeenCalledWith("task-1", "user-1");
    expect(result.current.output.formData.title).toBe("Photo task");
    expect(result.current.output.formData.attachments).toHaveLength(1);
  });

  it("persists a new location immediately when saved from the picker and keeps it in the options list", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-1", name: "Project Alpha", location: "Tower A" },
    ]);

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    act(() => {
      result.current.actions.updateField("projectId", "project-1");
    });

    await act(async () => {
      await result.current.actions.saveLocationOnSiteSelection("  Level 9 Rooftop  ");
    });

    expect(mockEnsureProjectLocation).toHaveBeenCalledWith("project-1", "Level 9 Rooftop", "user-1");
    expect(result.current.output.formData.locationOnSite).toBe("Level 9 Rooftop");
    expect(result.current.output.locationPicker.options).toEqual([
      {
        id: "location-option-add-new",
        label: "Add new location",
        value: "__add_new_location__",
        isAddNew: true,
      },
      {
        id: "location-option-Level 9 Rooftop",
        label: "Level 9 Rooftop",
        value: "Level 9 Rooftop",
      },
    ]);
  });

  it("edits an open report in place and does not promote it", async () => {
    mockGetAllUsers.mockReturnValue([
      { id: "user-1", name: "Alice", role: "worker", companyId: "company-1" },
      { id: "pm-1", name: "Pat", role: "supervisor", companyId: "company-1" },
    ]);
    mockGetProjectUserAssignments.mockReturnValue([
      { userId: "user-1", projectId: "project-1", projectRole: "worker" },
      { userId: "pm-1", projectId: "project-1", projectRole: "project_manager" },
    ]);
    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "report-1",
          title: "Leak",
          description: "Water leak above conduit",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          assignedTo: ["pm-1"],
          assignedBy: "user-1",
          attachments: [],
          status: "reported",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      triageTask: jest.fn(),
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        editTaskId: "report-1",
        actionType: "edit",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.formData.intentMode).toBe("report_issue");
    });
    expect(result.current.output.formData.assignedTo).toEqual(["pm-1"]);
    expect(result.current.output.context.headerTitle).not.toMatch(/create task/i);

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockUpdateTask).toHaveBeenCalledWith(
      "report-1",
      expect.objectContaining({
        status: "reported",
        assignedTo: ["pm-1"],
        description: "Water leak above conduit",
      }),
    );
    expect(mockUseTaskStore().triageTask).not.toHaveBeenCalled();
  });

  it("prefills reporter as assignee and submits via triageTask for actionType triage", async () => {
    const mockTriageTask = jest.fn().mockResolvedValue(undefined);
    mockGetAllUsers.mockReturnValue([
      {
        id: "worker-reporter",
        name: "Worker",
        email: "worker@example.com",
        systemPermission: "member",
      },
      {
        id: "user-1",
        name: "Pat",
        email: "pat@example.com",
        systemPermission: "manager",
      },
    ]);
    mockGetProjectUserAssignments.mockReturnValue([
      { userId: "worker-reporter", projectId: "project-1", projectRole: "worker" },
      { userId: "user-1", projectId: "project-1", projectRole: "project_manager" },
    ]);
    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "report-1",
          title: "Needs triage report",
          description: "Leak on level 3",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          assignedTo: [],
          assignedBy: "worker-reporter",
          attachments: [],
          status: "reported",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
      triageTask: mockTriageTask,
      fetchProjectLocations: mockFetchProjectLocations,
      ensureProjectLocation: mockEnsureProjectLocation,
    });

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        editTaskId: "report-1",
        actionType: "triage",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("Needs triage report");
    });
    expect(result.current.output.formData.assignedTo).toEqual(["worker-reporter"]);
    expect(result.current.output.formData.primaryAssigneeId).toBe("worker-reporter");
    expect(result.current.output.context.headerTitle).toMatch(/create task/i);
    expect(result.current.output.context.assigneesLocked).toBe(false);

    let submitResult: boolean | undefined;
    await act(async () => {
      submitResult = await result.current.actions.submit();
    });

    expect(submitResult).toBe(true);
    expect(mockCreateTask).not.toHaveBeenCalled();
    expect(mockUpdateTask).toHaveBeenCalledWith(
      "report-1",
      expect.objectContaining({
        title: "Needs triage report",
        description: "Leak on level 3",
      }),
    );
    expect(mockUpdateTask.mock.calls[0][1]).not.toHaveProperty("assignedTo");
    expect(mockTriageTask).toHaveBeenCalledWith(
      "report-1",
      expect.objectContaining({
        assignedTo: ["worker-reporter"],
        primaryAssigneeId: "worker-reporter",
      }),
      "user-1",
    );
  });

  it("returns false and does not submit when validation fails", async () => {
    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({}),
    );

    let submitResult: boolean | undefined;

    await act(async () => {
      submitResult = await result.current.actions.submit();
    });

    expect(submitResult).toBe(false);
    expect(mockCreateTask).not.toHaveBeenCalled();
    expect(mockUpdateTask).not.toHaveBeenCalled();
    expect(result.current.output.errors.title).toBeTruthy();
  });

  it("forwards edit reasons for locked edit flows", async () => {
    mockUseTaskStore.mockReturnValue({
      tasks: [
        {
          id: "task-1",
          title: "Locked task",
          description: "Ready for review",
          taskReference: "",
          billingStatus: "non_billable",
          priority: "medium",
          category: "general",
          dueDate: "2099-01-01T00:00:00.000Z",
          projectId: "project-1",
          assignedTo: ["user-2"],
          assignedBy: "user-1",
          attachments: [],
          status: "submitted_for_review",
        },
      ],
      fetchTaskById: mockFetchTaskById,
      createTask: mockCreateTask,
      createSubTask: mockCreateSubTask,
      updateTask: mockUpdateTask,
    });

    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        editTaskId: "task-1",
      }),
    );

    await waitFor(() => {
      expect(result.current.output.formData.title).toBe("Locked task");
    });

    await act(async () => {
      await result.current.actions.submit({ editReason: "Clarified scope" });
    });

    expect(mockUpdateTask).toHaveBeenCalledWith(
      "task-1",
      expect.objectContaining({
        _editReason: "Clarified scope",
      }),
    );
  });

  it("creates subtasks without requiring a legacy updates payload", async () => {
    const { result } = renderHook(() =>
      useCreateTaskViewAdapter({
        parentTaskId: "parent-1",
      }),
    );

    act(() => {
      result.current.actions.updateField("title", "Subtask");
      result.current.actions.updateField("description", "Install brackets");
      result.current.actions.updateField("projectId", "project-1");
      result.current.actions.updateField("assignedTo", ["user-2"]);
    });

    await act(async () => {
      await result.current.actions.submit();
    });

    expect(mockCreateSubTask).toHaveBeenCalledWith(
      "parent-1",
      expect.objectContaining({
        title: "Subtask",
        description: "Install brackets",
        projectId: "project-1",
        assignedTo: ["user-2"],
        assignedBy: "user-1",
      }),
    );
    expect(mockCreateSubTask.mock.calls[0][1]).not.toHaveProperty("updates");
  });

  it("inherits Activity workspace project into location picker and form projectId", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "project-west", name: "West Wing", companyId: "company-1" },
      { id: "project-east", name: "East Wing", companyId: "company-1" },
    ]);
    mockUseProjectFilterStore.mockReturnValue({
      selectedProjectId: "project-west",
      setSelectedProject: jest.fn().mockResolvedValue(undefined),
    });
    mockFetchProjectLocations.mockResolvedValue([{ label: "Roof" }]);

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    await waitFor(() => {
      expect(result.current.output.formData.projectId).toBe("project-west");
    });
    expect(result.current.output.locationPicker.projectId).toBe("project-west");
    expect(result.current.output.context.activeProjectId).toBe("project-west");
  });

  it("falls back to the sole available project when Activity has no selection", async () => {
    mockGetProjectsByUser.mockReturnValue([
      { id: "only-project", name: "Skylight", companyId: "company-1" },
    ]);
    mockUseProjectFilterStore.mockReturnValue({
      selectedProjectId: null,
      setSelectedProject: jest.fn().mockResolvedValue(undefined),
    });

    const { result } = renderHook(() => useCreateTaskViewAdapter({}));

    await waitFor(() => {
      expect(result.current.output.locationPicker.projectId).toBe("only-project");
    });
    await waitFor(() => {
      expect(result.current.output.formData.projectId).toBe("only-project");
    });
  });
});
