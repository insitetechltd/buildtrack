import React from "react";
import { Alert } from "react-native";
import { fireEvent, render, waitFor, act } from "@testing-library/react-native";

import TaskDetailScreen from "../TaskDetailScreen";
import { uploadFileWithVerification } from "../../api/fileUploadService";
import { navigateReportTriageAction } from "../../navigation/taskDetailBackNavigation";
import { useTaskDetailViewAdapter } from "../../ui/viewAdapters/useTaskDetailViewAdapter";

const mockReportDialExpanded = { current: false };

jest.mock("../../ui/viewAdapters/useTaskDetailViewAdapter", () => ({
  useTaskDetailViewAdapter: jest.fn(),
}));

jest.mock("../../components/primitives/container/ContainerCard", () => ({
  __esModule: true,
  default: function MockContainerCard() {
    const ReactNative = require("react-native");
    const MockView = ReactNative.View;
    return <MockView testID="task-detail__detail_section_card" />;
  },
}));

jest.mock("../../state/authStore", () => ({
  useAuthStore: (selector?: (state: { user: { id: string; companyId: string } }) => unknown) => {
    const state = { user: { id: "user-1", companyId: "company-1", name: "Casey" } };
    return typeof selector === "function" ? selector(state) : state;
  },
}));

const mockDispatch = jest.fn();
const mockAddListener = jest.fn();

jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({
    navigate: jest.fn(),
    push: jest.fn(),
    dispatch: mockDispatch,
    addListener: mockAddListener,
    getParent: () => ({
      getState: () => ({
        index: 2,
        routes: [
          { name: "Activity" },
          { name: "Camera" },
          {
            name: "Tasks",
            state: {
              index: 1,
              routes: [
                { name: "TasksList" },
                { name: "TaskDetail", params: { taskId: "task-1" } },
              ],
            },
          },
        ],
      }),
    }),
  }),
}));

jest.mock("../../navigation/reportTriageSpeedDialStore", () => ({
  useReportTriageDialExpanded: () => mockReportDialExpanded.current,
  setReportTriageDialExpanded: jest.fn((next: boolean) => {
    mockReportDialExpanded.current = next;
  }),
  toggleReportTriageDialExpanded: jest.fn(),
}));

jest.mock("../../navigation/taskDetailBackNavigation", () => ({
  navigateReportTriageAction: jest.fn(),
}));

const mockNavigateToAddPhotosCaptureSession = jest.fn();
jest.mock("../../navigation/captureFirstCameraFlow", () => ({
  navigateToAddPhotosCaptureSession: (...args: unknown[]) =>
    mockNavigateToAddPhotosCaptureSession(...args),
}));

jest.mock("../../api/fileUploadService", () => ({
  ...jest.requireActual("../../api/fileUploadService"),
  uploadFileWithVerification: jest.fn(),
}));

jest.mock("../../utils/ensureCappedLocalPhoto", () => ({
  ensureCappedLocalPhoto: jest.fn(async (photo: { uri: string }) => photo.uri),
}));

jest.mock("expo-file-system/legacy", () => ({
  getInfoAsync: jest.fn(async () => ({ exists: true })),
}));

jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("expo-status-bar", () => ({
  StatusBar: () => null,
}));

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

jest.mock("react-native/Libraries/Modal/Modal", () => {
  const MockModal = ({
    visible,
    children,
  }: {
    visible?: boolean;
    children?: React.ReactNode;
  }) => (visible ? children : null);
  return { __esModule: true, default: MockModal };
});

jest.mock("../../components/ProfileMenu", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("../../components/ModernScreenHeader", () => ({
  __esModule: true,
  default: ({
    title,
    titleNode,
    onBackPress,
  }: {
    title: string;
    titleNode?: React.ReactNode;
    onBackPress?: () => void;
  }) => {
    const ReactNative = require("react-native");
    const { Text, View, Pressable } = ReactNative;
    return (
      <View>
        {onBackPress ? (
          <Pressable testID="task-detail__header_back" onPress={onBackPress} />
        ) : null}
        {titleNode ? titleNode : <Text>{title}</Text>}
      </View>
    );
  },
}));

jest.mock("../../api/supabase", () => ({
  checkSupabaseConnection: jest.fn().mockResolvedValue(true),
}));

jest.mock("../../utils/environmentDetector", () => ({
  detectEnvironment: () => ({ mode: "test" }),
  getEnvironmentStyles: () => ({}),
}));

describe("TaskDetailScreen sticky layout", () => {
  const mockUseTaskDetailViewAdapter = useTaskDetailViewAdapter as jest.MockedFunction<
    typeof useTaskDetailViewAdapter
  >;
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    mockReportDialExpanded.current = false;
    mockAddListener.mockReset();
    mockDispatch.mockReset();
    mockAddListener.mockImplementation(() => jest.fn());
    alertSpy = jest.spyOn(Alert, "alert").mockImplementation(jest.fn());
    (uploadFileWithVerification as jest.Mock).mockReset();
    (navigateReportTriageAction as jest.Mock).mockClear();
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  const createAdapterOutput = (overrides: Record<string, unknown> = {}) => ({
    readiness: {
      hasUsableData: true,
    },
    header: {
      title: "Task Details",
    },
    taskHero: {
      id: "task-hero",
      density: "standard",
      structuralState: "ready",
      title: "Replace ceiling tiles",
      statusLabel: "In Progress",
      projectLabel: "Project Alpha",
      completionLabel: "50% complete",
      dueDateLabel: "Jul 10, 2026",
      nextStepLabel: "Update progress and add photo evidence.",
      isCritical: false,
      criticalLabel: undefined,
    },
    delegationSummary: {
      id: "delegation-summary",
      density: "standard",
      structuralState: "ready",
      assignedByLabel: "Casey",
      assignedToLabel: "Sam",
      primaryOwnerLabel: "Sam",
      teamSummaryLabel: "1 assignee",
    },
    infoCard: {
      id: "task-info-card",
      density: "standard",
      structuralState: "ready",
      descriptionLabel: "Confirm supplier lead times before final delivery.",
      assignedByLabel: "Casey",
      assignedToLabel: "Sam",
      primaryOwnerLabel: "Sam",
      detailRows: [
        {
          id: "row-due",
          label: "Due",
          value: "Jul 10, 2026",
        },
      ],
    },
    activeStage: {
      id: "active-stage",
      density: "standard",
      structuralState: "ready",
      stageMode: "photo",
      title: "Submitted task for review",
      summary: "Marked 100% complete",
      actorLabel: "Sam",
      timestampLabel: "Jul 5, 09:30",
      photos: ["https://example.com/photo-1.jpg", "https://example.com/photo-2.jpg"],
      activePhotoIndex: 0,
    },
    activityThread: [
      {
        id: "activity-1",
        actorLabel: "Sam",
        eventLabel: "Submitted task for review",
        timestampLabel: "Jul 5, 09:30",
        progressLabel: "100%",
        detailLabel: "Marked 100% complete",
        photoUrls: ["https://example.com/activity-photo.jpg"],
        density: "standard",
        structuralState: "ready",
      },
    ],
    subtaskSummary: {
      id: "subtask-summary",
      density: "standard",
      structuralState: "ready",
      title: "Subtasks",
      totalCount: 0,
    },
    banners: [],
    detailSections: [],
    assigners: [],
    assignees: [],
    activities: [],
    childTasks: [],
    canEditDelegation: true,
    quickActions: undefined,
    actionItems: [],
    ...overrides,
  });

  const createAdapterActions = () => ({
    acceptTask: jest.fn(),
    declineTask: jest.fn(),
    submitForReview: jest.fn(),
    approveTask: jest.fn(),
    toggleCriticalThisWeek: jest.fn(),
    archiveTask: jest.fn(),
    cancelTask: jest.fn(),
    replyToReport: jest.fn().mockResolvedValue(undefined),
    resolveReport: jest.fn().mockResolvedValue(undefined),
    resolveReportWithReply: jest.fn().mockResolvedValue(undefined),
    submitDockProgress: jest.fn().mockResolvedValue(undefined),
    cancelDockReview: jest.fn().mockResolvedValue(undefined),
    fetchTask: jest.fn(),
  });

  const findNodeByTestId = (
    node: any,
    testID: string,
  ): any | null => {
    if (!node) {
      return null;
    }

    if (Array.isArray(node)) {
      for (const child of node) {
        const match = findNodeByTestId(child, testID);
        if (match) {
          return match;
        }
      }
      return null;
    }

    if (node?.props?.testID === testID) {
      return node;
    }

    return findNodeByTestId(node?.children, testID);
  };

  const collectTestIds = (node: any): string[] => {
    if (!node) {
      return [];
    }

    if (Array.isArray(node)) {
      return node.flatMap((child) => collectTestIds(child));
    }

    const ownTestId = typeof node?.props?.testID === "string" ? [node.props.testID] : [];
    return ownTestId.concat(collectTestIds(node?.children));
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput(),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);
  });

  it("keeps the screen bounded without rendering a separate hero above the scroll region", () => {
    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    const workThreadScroll = screen.getByTestId("task-detail__workthread_scroll");
    const tree = screen.toJSON();
    const scrollRegionNode = findNodeByTestId(tree, "task-detail__scroll_region");
    const workThreadScrollNode = findNodeByTestId(tree, "task-detail__workthread_scroll");
    const scrollRegionIds = collectTestIds(scrollRegionNode);
    const workThreadIds = collectTestIds(workThreadScrollNode);

    expect(screen.queryByTestId("task-detail__hero_shell")).toBeNull();
    expect(screen.queryByTestId("task-detail__hero")).toBeNull();
    expect(screen.queryByTestId("task-detail__header_badges")).toBeNull();
    expect(screen.getByTestId("task-detail__status_chips")).toBeTruthy();
    expect(screen.getByTestId("task-detail__scroll_region")).toBeTruthy();
    expect(screen.getByTestId("task-detail__info_card")).toBeTruthy();
    // Info card is pinned above the work thread — not a scroll child.
    expect(scrollRegionIds).toContain("task-detail__info_card");
    expect(workThreadIds).not.toContain("task-detail__info_card");
    expect(workThreadIds).toContain("task-detail__activity_thread");
    expect(screen.queryByTestId("task-detail__evidence_pinned_region")).toBeNull();
    expect(screen.queryByTestId("task-detail__active_entry_stage")).toBeNull();
    expect(workThreadScroll).toBeTruthy();
    expect(screen.getByTestId("task-detail__activity_thread")).toBeTruthy();
    expect(screen.getByTestId("task-activity-timeline__outer-header-activity-1")).toBeTruthy();
    expect(screen.getByTestId("task-activity-timeline__photo_stack-activity-1")).toBeTruthy();
    expect(workThreadScroll.props.scrollEnabled).not.toBe(false);
    expect(workThreadScroll.props.stickyHeaderIndices).toBeUndefined();
    expect(workThreadScroll.props.contentContainerStyle).toEqual(
      expect.objectContaining({ flexGrow: 1 }),
    );
  });

  it("omits Other actions card and keeps location/tags editors out of the work thread", () => {
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        actionItems: [
          {
            id: "secondary-action-edit",
            actionId: "edit_task",
            label: "Edit Task Details",
            icon: "create-outline",
            isDisabled: false,
            density: "standard",
            structuralState: "ready",
          },
        ],
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    expect(screen.queryByTestId("task-detail__quick-actions")).toBeNull();
    expect(screen.getByTestId("task-detail__activity_thread")).toBeTruthy();
    expect(screen.queryByTestId("task-detail__secondary-actions")).toBeNull();
    expect(screen.queryByText("Other actions")).toBeNull();
    expect(screen.queryByText("Edit Task Details")).toBeNull();
    expect(screen.getByTestId("task-detail__info_card")).toBeTruthy();
    expect(screen.queryByTestId("task-detail__location_editor")).toBeNull();
    expect(screen.queryByTestId("task-detail__tags_primary_editor")).toBeNull();
    expect(screen.queryByText("Location on Site")).toBeNull();
    expect(screen.queryByText("Tags, Primary & Delegates")).toBeNull();
  });

  it("keeps accept and decline in the scroll region instead of a competing bottom action bar", () => {
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        quickActions: {
          id: "task-quick-actions",
          density: "standard",
          structuralState: "ready",
          actions: [
            {
              id: "quick-action-accept",
              actionId: "accept_task",
              label: "Accept",
              icon: "checkmark-circle-outline",
              isDisabled: false,
              density: "standard",
              structuralState: "ready",
            },
            {
              id: "quick-action-decline",
              actionId: "decline_task",
              label: "Reject",
              icon: "close-circle-outline",
              isDisabled: false,
              density: "standard",
              structuralState: "ready",
            },
          ],
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    const tree = screen.toJSON();
    const scrollRegionNode = findNodeByTestId(tree, "task-detail__scroll_region");

    expect(screen.getByTestId("task-detail__quick-actions")).toBeTruthy();
    expect(findNodeByTestId(tree, "task-detail__bottom_action_bar")).toBeNull();
    expect(collectTestIds(scrollRegionNode)).toContain("task-detail__quick-actions");
  });

  it("does not render separate subtasks or detail cards once info is merged into the new layout", () => {
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        subtaskSummary: {
          id: "subtask-summary",
          density: "standard",
          structuralState: "ready",
          title: "Subtasks",
          totalCount: 2,
        },
        detailSections: [
          {
            id: "task-details",
            title: "Details",
            rows: [
              {
                id: "detail-row-1",
                label: "Due",
                value: "Jul 10, 2026",
              },
            ],
            density: "standard",
            structuralState: "ready",
          },
        ],
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    expect(screen.getByTestId("task-detail__info_card")).toBeTruthy();
    expect(screen.queryByTestId("task-detail__delegation_summary")).toBeNull();
    expect(screen.queryByText("Delegation details")).toBeNull();
    expect(screen.queryByTestId("task-detail__subtasks")).toBeNull();
    expect(screen.queryByText("Subtasks")).toBeNull();
    expect(screen.queryByTestId("task-detail__detail_section_card")).toBeNull();
  });

  it("shows bottom report reply composer for PM triage on reported tasks", async () => {
    const replyToReport = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        reportTriage: {
          defaultAssigneeId: "worker-1",
          title: "Leak under sink",
          availableUsers: [],
        },
        detailDock: {
          mode: "report_reply",
          completionPercentage: 0,
        },
        taskHero: {
          id: "task-hero",
          density: "standard",
          structuralState: "ready",
          title: "Leak under sink",
          statusLabel: "Reported",
          projectLabel: "Insite Office",
          completionLabel: undefined,
          dueDateLabel: undefined,
          nextStepLabel: undefined,
          isCritical: false,
          criticalLabel: undefined,
        },
      }),
      actions: {
        ...createAdapterActions(),
        replyToReport,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    expect(screen.getByTestId("report-reply-composer")).toBeTruthy();
    expect(screen.getByTestId("report-reply-composer__input")).toBeTruthy();
    expect(screen.getByTestId("report-reply-composer__send")).toBeTruthy();
    expect(screen.queryByTestId("report-reply-composer__completion")).toBeNull();

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Thanks — looking into it",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(replyToReport).toHaveBeenCalledWith({
        description: "Thanks — looking into it",
        photos: [],
      });
    });
  });

  const reportDockOutput = (reportTriage?: Record<string, unknown>) =>
    createAdapterOutput({
      reportTriage,
      detailDock: {
        mode: "report_reply",
        completionPercentage: 0,
      },
    });

  it("PM empty draft requires a note and keeps staged photos unsent", () => {
    mockReportDialExpanded.current = true;
    const actions = createAdapterActions();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: reportDockOutput({
        defaultAssigneeId: "worker-1",
        title: "Leak under sink",
        availableUsers: [],
      }),
      actions,
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        inboundSelectedPhotos={[
          { uri: "file://staged.jpg", fileName: "staged.jpg", isAnnotated: false },
        ]}
      />,
    );

    fireEvent.press(screen.getByTestId("report-triage-speed-dial__resolve"));

    expect(alertSpy).toHaveBeenCalledWith("Comment required", expect.any(String));
    expect(navigateReportTriageAction).not.toHaveBeenCalled();
    expect(uploadFileWithVerification).not.toHaveBeenCalled();
    expect(actions.resolveReportWithReply).not.toHaveBeenCalled();
    expect(actions.resolveReport).not.toHaveBeenCalled();
    expect(screen.getByTestId("report-reply-composer__input")).toBeTruthy();
  });

  it("PM non-empty draft uploads storage paths and does not take the without-reply path", async () => {
    mockReportDialExpanded.current = true;
    (uploadFileWithVerification as jest.Mock).mockImplementation(
      async (options: { file: { name: string; uri: string } }) => ({
        success: true,
        file: { public_url: `company-1/tasks/task-1/${options.file.name}` },
      }),
    );
    const actions = createAdapterActions();
    const onNavigateBack = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: reportDockOutput({
        defaultAssigneeId: "worker-1",
        title: "Leak under sink",
        availableUsers: [],
      }),
      actions,
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={onNavigateBack}
        inboundSelectedPhotos={[
          { uri: "file://a.jpg", fileName: "a.jpg", isAnnotated: false },
          { uri: "file://b.jpg", fileName: "b.jpg", isAnnotated: false },
        ]}
      />,
    );

    fireEvent.changeText(screen.getByTestId("report-reply-composer__input"), "  Sealed the leak  ");
    fireEvent.press(screen.getByTestId("report-triage-speed-dial__resolve"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Resolve with reply?",
      expect.any(String),
      expect.any(Array),
    );
    expect(navigateReportTriageAction).not.toHaveBeenCalled();
    expect(uploadFileWithVerification).not.toHaveBeenCalled();

    const buttons = alertSpy.mock.calls[0][2] as Array<{ text: string; onPress?: () => void }>;
    await act(async () => {
      buttons.find((button) => button.text === "Resolve with reply")?.onPress?.();
    });

    await waitFor(() => {
      expect(actions.resolveReportWithReply).toHaveBeenCalledWith({
        description: "Sealed the leak",
        photos: ["company-1/tasks/task-1/a.jpg", "company-1/tasks/task-1/b.jpg"],
      });
    });
    expect(actions.resolveReport).not.toHaveBeenCalled();
    expect(actions.replyToReport).not.toHaveBeenCalled();
    expect(navigateReportTriageAction).not.toHaveBeenCalled();
    expect(onNavigateBack).not.toHaveBeenCalled();
    const uploadedUris = (uploadFileWithVerification as jest.Mock).mock.calls.map(
      (call) => call[0].file.uri,
    );
    expect(uploadedUris).toEqual(["file://a.jpg", "file://b.jpg"]);
    expect(
      (uploadFileWithVerification as jest.Mock).mock.invocationCallOrder[0],
    ).toBeLessThan((actions.resolveReportWithReply as jest.Mock).mock.invocationCallOrder[0]);
    const savedPhotos = (actions.resolveReportWithReply as jest.Mock).mock.calls[0][0]
      .photos as string[];
    expect(savedPhotos.every((path) => !path.startsWith("file://") && !path.startsWith("https://"))).toBe(
      true,
    );
  });

  it("puts filer Archive inside the report plus menu", () => {
    mockReportDialExpanded.current = true;
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "report_reply",
          completionPercentage: 0,
        },
        actionItems: [
          {
            id: "secondary-action-archive",
            actionId: "archive_task",
            label: "Archive",
            icon: "archive-outline",
            isDisabled: false,
            density: "standard",
            structuralState: "ready",
          },
        ],
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    expect(screen.queryByTestId("report-reply-composer__archive")).toBeNull();
    expect(screen.getByTestId("report-triage-speed-dial__archive")).toBeTruthy();
    expect(screen.getByTestId("report-triage-speed-dial__resolve")).toBeTruthy();

    fireEvent.press(screen.getByTestId("report-triage-speed-dial__archive"));
    expect(screen.getByTestId("task-detail__archive-confirm")).toBeTruthy();
  });

  it("worker resolve requires text before upload", () => {
    mockReportDialExpanded.current = true;
    const actions = createAdapterActions();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: reportDockOutput(undefined),
      actions,
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />,
    );

    fireEvent.press(screen.getByTestId("report-triage-speed-dial__resolve"));
    expect(alertSpy).toHaveBeenCalledWith("Comment required", expect.any(String));
    expect(actions.resolveReportWithReply).not.toHaveBeenCalled();
    expect(actions.resolveReport).not.toHaveBeenCalled();
    expect(uploadFileWithVerification).not.toHaveBeenCalled();
  });

  it("worker resolve uploads photos then calls resolveReportWithReply", async () => {
    mockReportDialExpanded.current = true;
    (uploadFileWithVerification as jest.Mock).mockResolvedValue({
      success: true,
      file: { public_url: "company-1/tasks/task-1/note.jpg" },
    });
    const actions = createAdapterActions();
    const onNavigateBack = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: reportDockOutput(undefined),
      actions,
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={onNavigateBack}
        inboundSelectedPhotos={[
          { uri: "file://note.jpg", fileName: "note.jpg", isAnnotated: false },
        ]}
      />,
    );

    fireEvent.changeText(screen.getByTestId("report-reply-composer__input"), "Replaced the valve");
    fireEvent.press(screen.getByTestId("report-triage-speed-dial__resolve"));

    await waitFor(() => {
      expect(actions.resolveReportWithReply).toHaveBeenCalledWith({
        description: "Replaced the valve",
        photos: ["company-1/tasks/task-1/note.jpg"],
        closeLine: "acknowledgement",
      });
    });
    expect(actions.resolveReport).not.toHaveBeenCalled();
    expect(navigateReportTriageAction).not.toHaveBeenCalled();
    expect(onNavigateBack).toHaveBeenCalled();
    expect((uploadFileWithVerification as jest.Mock).mock.calls[0][0].file.uri).toBe(
      "file://note.jpg",
    );
    expect(
      (uploadFileWithVerification as jest.Mock).mock.invocationCallOrder[0],
    ).toBeLessThan((actions.resolveReportWithReply as jest.Mock).mock.invocationCallOrder[0]);
  });

  it("opens CaptureSession add-photos flow from report reply camera button", () => {
    mockNavigateToAddPhotosCaptureSession.mockClear();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        reportTriage: {
          defaultAssigneeId: "worker-1",
          title: "Leak under sink",
          availableUsers: [],
        },
        detailDock: {
          mode: "report_reply",
          completionPercentage: 0,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    fireEvent.press(screen.getByTestId("report-reply-composer__photo"));

    expect(mockNavigateToAddPhotosCaptureSession).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        returnScreen: "TaskDetail",
        taskId: "task-1",
        uploadImmediately: false,
        entityType: "task-update",
      }),
    );
    expect(screen.getByTestId("report-reply-composer__triage_action")).toBeTruthy();
  });

  it("hydrates progress dock chips from inbound selected photos", () => {
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        inboundSelectedPhotos={[
          { uri: "file://swipe.jpg", fileName: "swipe.jpg", isAnnotated: false },
        ]}
      />,
    );

    expect(screen.getByTestId("report-reply-composer__photo_0")).toBeTruthy();
    expect(screen.getByTestId("report-reply-composer__photos")).toBeTruthy();
  });

  it("does not persist dock progress when a chosen photo fails to upload", async () => {
    (uploadFileWithVerification as jest.Mock).mockResolvedValue({
      success: false,
      error: "Photo upload failed",
    });
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        inboundSelectedPhotos={[
          { uri: "file://swipe.jpg", fileName: "swipe.jpg", isAnnotated: false },
        ]}
      />,
    );

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Tied rebar at grid B",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        "Photos did not upload",
        expect.stringContaining("still here"),
      );
    });
    expect(submitDockProgress).not.toHaveBeenCalled();
    expect(screen.getByTestId("report-reply-composer__photo_0")).toBeTruthy();
    expect(screen.getByTestId("report-reply-composer__input").props.value).toBe(
      "Tied rebar at grid B",
    );
  });

  it("uploads dock reply photos concurrently and keeps URL order", async () => {
    const resolvers: Array<() => void> = [];
    let inFlight = 0;
    let maxInFlight = 0;
    (uploadFileWithVerification as jest.Mock).mockImplementation(
      (options: { file: { name: string } }) => {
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
      },
    );
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        inboundSelectedPhotos={[
          { uri: "file://a.jpg", fileName: "a.jpg", isAnnotated: false },
          { uri: "file://b.jpg", fileName: "b.jpg", isAnnotated: false },
          { uri: "file://c.jpg", fileName: "c.jpg", isAnnotated: false },
        ]}
      />,
    );

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Tied rebar at grid B",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(uploadFileWithVerification).toHaveBeenCalledTimes(3);
    });
    expect(maxInFlight).toBe(3);

    resolvers[2]();
    resolvers[0]();
    resolvers[1]();

    await waitFor(() => {
      expect(submitDockProgress).toHaveBeenCalledWith({
        description: "Tied rebar at grid B",
        photos: [
          "https://cdn.example.com/a.jpg",
          "https://cdn.example.com/b.jpg",
          "https://cdn.example.com/c.jpg",
        ],
        completionPercentage: 40,
      });
    });
  });

  it("does not persist dock progress when one of several reply photos fails", async () => {
    (uploadFileWithVerification as jest.Mock).mockImplementation(
      async (options: { file: { name: string } }) => {
        if (options.file.name === "b.jpg") {
          return { success: false, error: "Photo upload failed" };
        }
        return {
          success: true,
          file: { public_url: `https://cdn.example.com/${options.file.name}` },
        };
      },
    );
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        inboundSelectedPhotos={[
          { uri: "file://a.jpg", fileName: "a.jpg", isAnnotated: false },
          { uri: "file://b.jpg", fileName: "b.jpg", isAnnotated: false },
        ]}
      />,
    );

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Tied rebar at grid B",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        "Photos did not upload",
        expect.stringContaining("still here"),
      );
    });
    expect(submitDockProgress).not.toHaveBeenCalled();
  });

  it("shows progress dock green submit affordance at 100% and posts via submitDockProgress", async () => {
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 100,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    expect(screen.queryByTestId("report-reply-composer__send")).toBeNull();

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Ready for PM review",
    );
    expect(screen.getByTestId("report-reply-composer__send").props.accessibilityLabel).toBe(
      "Submit for review",
    );

    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(submitDockProgress).toHaveBeenCalledWith({
        description: "Ready for PM review",
        photos: [],
        completionPercentage: 100,
      });
    });
  });

  it("shows progress dock armed send at 40% and posts via submitDockProgress", async () => {
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Tied rebar at grid B",
    );
    expect(screen.getByTestId("report-reply-composer__completion")).toBeTruthy();
    expect(screen.getByTestId("report-reply-composer__send").props.accessibilityLabel).toBe(
      "Submit update, 40 percent",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(submitDockProgress).toHaveBeenCalledWith({
        description: "Tied rebar at grid B",
        photos: [],
        completionPercentage: 40,
      });
    });
  });

  it("leave-guard on header back: Stay / Discard / Submit when draft is dirty", () => {
    const onNavigateBack = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={onNavigateBack} />,
    );
    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "unsaved note",
    );
    fireEvent.press(screen.getByTestId("task-detail__header_back"));

    expect(onNavigateBack).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalled();
    const buttons = alertSpy.mock.calls[0][2] as Array<{ text: string; onPress?: () => void }>;
    expect(buttons.map((b) => b.text)).toEqual(["Stay", "Discard", "Submit"]);
  });

  it("leave-guard omits Submit when dirty without a description", () => {
    const onNavigateBack = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={onNavigateBack}
        inboundSelectedPhotos={[{ uri: "file://a.jpg", fileName: "a.jpg" }]}
      />,
    );
    fireEvent.press(screen.getByTestId("task-detail__header_back"));

    expect(onNavigateBack).not.toHaveBeenCalled();
    const buttons = alertSpy.mock.calls[0][2] as Array<{ text: string }>;
    expect(buttons.map((b) => b.text)).toEqual(["Stay", "Discard"]);
  });

  it("leave-guard Discard leaves and Stay does not", () => {
    const onNavigateBack = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={onNavigateBack} />,
    );
    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "unsaved note",
    );
    fireEvent.press(screen.getByTestId("task-detail__header_back"));
    const buttons = alertSpy.mock.calls[0][2] as Array<{ text: string; onPress?: () => void }>;
    buttons.find((b) => b.text === "Stay")?.onPress?.();
    expect(onNavigateBack).not.toHaveBeenCalled();
    act(() => {
      buttons.find((b) => b.text === "Discard")?.onPress?.();
    });
    expect(onNavigateBack).toHaveBeenCalledTimes(1);
  });

  it("leave-guard beforeRemove preventDefault when dirty", () => {
    let beforeRemove: ((event: {
      preventDefault: () => void;
      data: { action: unknown };
    }) => void) | undefined;
    mockAddListener.mockImplementation((event: string, cb: (e: unknown) => void) => {
      if (event === "beforeRemove") {
        beforeRemove = cb as typeof beforeRemove;
      }
      return jest.fn();
    });
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />,
    );
    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "unsaved note",
    );
    const preventDefault = jest.fn();
    beforeRemove?.({ preventDefault, data: { action: { type: "GO_BACK" } } });
    expect(preventDefault).toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalled();
  });

  it("leave-guard beforeRemove does not block CaptureSession push", () => {
    let beforeRemove: ((event: {
      preventDefault: () => void;
      data: { action: unknown };
    }) => void) | undefined;
    mockAddListener.mockImplementation((event: string, cb: (e: unknown) => void) => {
      if (event === "beforeRemove") {
        beforeRemove = cb as typeof beforeRemove;
      }
      return jest.fn();
    });
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />,
    );
    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "unsaved note",
    );
    const preventDefault = jest.fn();
    beforeRemove?.({ preventDefault, data: { action: { type: "PUSH" } } });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();

    beforeRemove?.({
      preventDefault,
      data: { action: { type: "NAVIGATE", payload: { name: "CaptureSession" } } },
    });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it("leave-guard Submit posts and stays on Task Detail", async () => {
    const onNavigateBack = jest.fn();
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={onNavigateBack} />,
    );
    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "unsaved note",
    );
    fireEvent.press(screen.getByTestId("task-detail__header_back"));
    const buttons = alertSpy.mock.calls[0][2] as Array<{
      text: string;
      onPress?: () => void;
    }>;
    await act(async () => {
      buttons.find((b) => b.text === "Submit")?.onPress?.();
    });
    await waitFor(() => {
      expect(submitDockProgress).toHaveBeenCalledWith({
        description: "unsaved note",
        photos: [],
        completionPercentage: 40,
      });
    });
    expect(onNavigateBack).not.toHaveBeenCalled();
  });

  it("leave-guard does not stack a second alert while submit is in flight", async () => {
    const onNavigateBack = jest.fn();
    let resolveSubmit: (() => void) | undefined;
    const submitDockProgress = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        }),
    );
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen taskId="task-1" onNavigateBack={onNavigateBack} />,
    );
    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "in flight note",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));
    await waitFor(() => {
      expect(submitDockProgress).toHaveBeenCalled();
    });
    alertSpy.mockClear();
    fireEvent.press(screen.getByTestId("task-detail__header_back"));
    expect(alertSpy).not.toHaveBeenCalled();
    expect(onNavigateBack).not.toHaveBeenCalled();
    await act(async () => {
      resolveSubmit?.();
    });
  });

  it("shows Cancel review dock when awaiting review and locks other controls", async () => {
    const cancelDockReview = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "awaiting_review",
          completionPercentage: 100,
        },
      }),
      actions: {
        ...createAdapterActions(),
        cancelDockReview,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    expect(screen.getByTestId("report-reply-composer__cancel_review")).toBeTruthy();
    expect(screen.queryByTestId("report-reply-composer__input")).toBeNull();
    expect(screen.getByTestId("report-reply-composer__photo")).toBeDisabled();
    expect(screen.getByTestId("report-reply-composer__send")).toBeDisabled();
    expect(screen.getByText("100%")).toBeTruthy();

    fireEvent.press(screen.getByTestId("report-reply-composer__cancel_review"));
    await waitFor(() => {
      expect(cancelDockReview).toHaveBeenCalledTimes(1);
    });
  });

  it("shows Accept / Reject dock for creator review_decision mode", async () => {
    const approveTask = jest.fn().mockResolvedValue(undefined);
    const onNavigateToRejectTask = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "review_decision",
          completionPercentage: 100,
        },
      }),
      actions: {
        ...createAdapterActions(),
        approveTask,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        onNavigateToRejectTask={onNavigateToRejectTask}
      />,
    );

    expect(screen.getByTestId("report-reply-composer__approve")).toBeTruthy();
    expect(screen.getByTestId("report-reply-composer__reject")).toBeTruthy();
    expect(screen.queryByTestId("report-reply-composer__input")).toBeNull();
    expect(screen.getByText("100%")).toBeTruthy();

    fireEvent.press(screen.getByTestId("report-reply-composer__reject"));
    expect(onNavigateToRejectTask).toHaveBeenCalledWith("task-1", undefined);

    fireEvent.press(screen.getByTestId("report-reply-composer__approve"));
    await waitFor(() => {
      expect(approveTask).toHaveBeenCalledTimes(1);
    });
  });

  it("shows Archive dock after approval", () => {
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "archive",
          completionPercentage: 100,
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    expect(screen.getByTestId("report-reply-composer__archive")).toBeTruthy();
    fireEvent.press(screen.getByTestId("report-reply-composer__archive"));
    expect(screen.getByTestId("task-detail__archive-confirm")).toBeTruthy();
  });

  it("shows Reassign dock after decline", () => {
    const onNavigateToCreateTask = jest.fn();
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "reassign",
          completionPercentage: 0,
        },
        infoCard: {
          ...createAdapterOutput().infoCard!,
          showReassignAction: true,
          reassignActionLabel: "Reassign",
        },
        actionItems: [
          {
            id: "action-reassign_task",
            actionId: "reassign_task",
            density: "standard",
            structuralState: "stale",
            label: "Reassign",
            icon: "people-outline",
          },
        ],
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(
      <TaskDetailScreen
        taskId="task-1"
        onNavigateBack={jest.fn()}
        onNavigateToCreateTask={onNavigateToCreateTask}
      />,
    );
    expect(screen.getByTestId("report-reply-composer__reassign")).toBeTruthy();
    fireEvent.press(screen.getByTestId("report-reply-composer__reassign"));
    expect(onNavigateToCreateTask).toHaveBeenCalled();
  });

  it("shows unavailable state instead of endless loading when task is missing", () => {
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        readiness: {
          hasUsableData: false,
        },
        continuity: {
          shouldRenderEmptyState: true,
          isInitialLoading: false,
          shouldRenderSkeletonShell: false,
        },
        header: {
          title: "Unavailable",
        },
      }),
      actions: createAdapterActions(),
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const onNavigateBack = jest.fn();
    const screen = render(
      <TaskDetailScreen taskId="task-gone" onNavigateBack={onNavigateBack} />,
    );

    expect(screen.getByTestId("task-detail__unavailable")).toBeTruthy();
    expect(screen.queryByText("Loading task details...")).toBeNull();
    fireEvent.press(screen.getByTestId("task-detail__unavailable_back"));
    expect(onNavigateBack).toHaveBeenCalledTimes(1);
  });

  it("hides report reply composer when not in triage mode", () => {
    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    expect(screen.queryByTestId("report-reply-composer")).toBeNull();
  });

  it("keeps the info card stacked on iPad portrait and splits it left in landscape", () => {
    const reactNative = require("react-native");
    const originalIsPad = reactNative.Platform.isPad;
    const useWindowDimensionsSpy = jest.spyOn(reactNative, "useWindowDimensions");

    Object.defineProperty(reactNative.Platform, "isPad", {
      configurable: true,
      get: () => true,
    });
    useWindowDimensionsSpy.mockReturnValue({
      width: 834,
      height: 1194,
      scale: 2,
      fontScale: 1,
    });

    const portrait = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    expect(portrait.queryByTestId("task-detail__meta_column")).toBeNull();
    expect(portrait.queryByTestId("task-detail__thread_column")).toBeNull();
    expect(portrait.getByTestId("task-detail__info_card")).toBeTruthy();
    portrait.unmount();

    useWindowDimensionsSpy.mockReturnValue({
      width: 1194,
      height: 834,
      scale: 2,
      fontScale: 1,
    });

    const landscape = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);
    const tree = landscape.toJSON();
    const metaIds = collectTestIds(findNodeByTestId(tree, "task-detail__meta_column"));
    const threadIds = collectTestIds(findNodeByTestId(tree, "task-detail__thread_column"));
    const workThreadIds = collectTestIds(findNodeByTestId(tree, "task-detail__workthread_scroll"));

    expect(landscape.getByTestId("task-detail__scroll_region").props.style).toEqual(
      expect.objectContaining({ flexDirection: "row" }),
    );
    expect(landscape.getByTestId("task-detail__meta_column").props.style).toEqual(
      expect.objectContaining({ flex: 1 }),
    );
    expect(landscape.getByTestId("task-detail__thread_column").props.style).toEqual(
      expect.objectContaining({ flex: 2 }),
    );
    expect(metaIds).toContain("task-detail__info_card");
    expect(threadIds).toContain("task-detail__activity_thread");
    expect(workThreadIds).not.toContain("task-detail__info_card");
    landscape.unmount();

    useWindowDimensionsSpy.mockRestore();
    Object.defineProperty(reactNative.Platform, "isPad", {
      configurable: true,
      get: () => originalIsPad,
    });
  });

  it("sends a picked file with the progress note and keeps the camera", async () => {
    (uploadFileWithVerification as jest.Mock).mockResolvedValue({
      success: true,
      file: { public_url: "company-1/task-updates/task-1/test-document.pdf" },
    });
    const submitDockProgress = jest.fn().mockResolvedValue(undefined);
    mockUseTaskDetailViewAdapter.mockReturnValue({
      output: createAdapterOutput({
        detailDock: {
          mode: "progress",
          completionPercentage: 40,
        },
      }),
      actions: {
        ...createAdapterActions(),
        submitDockProgress,
      },
    } as ReturnType<typeof useTaskDetailViewAdapter>);

    const screen = render(<TaskDetailScreen taskId="task-1" onNavigateBack={jest.fn()} />);

    expect(screen.getByTestId("report-reply-composer__photo")).toBeTruthy();
    fireEvent.press(screen.getByTestId("report-reply-composer__file"));

    await waitFor(() => {
      expect(screen.getByText("test-document.pdf")).toBeTruthy();
    });

    fireEvent.changeText(
      screen.getByTestId("report-reply-composer__input"),
      "Attached the spec",
    );
    fireEvent.press(screen.getByTestId("report-reply-composer__send"));

    await waitFor(() => {
      expect(submitDockProgress).toHaveBeenCalledWith({
        description: "Attached the spec",
        photos: [],
        completionPercentage: 40,
        files: [
          {
            url: "company-1/task-updates/task-1/test-document.pdf",
            name: "test-document.pdf",
          },
        ],
      });
    });
    expect(uploadFileWithVerification).toHaveBeenCalledWith(
      expect.objectContaining({
        file: expect.objectContaining({
          name: "test-document.pdf",
          type: "application/pdf",
        }),
        entityType: "task-update",
      }),
    );
  });
});
